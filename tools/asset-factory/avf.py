#!/usr/bin/env python3
"""AI-Video-Factory asset tool: ComfyUI generation, experiment tracking, asset registry, cleanup.

Standard library only. Paths and endpoints come from environment variables or a local
config file (never hard-coded drive letters):

  AVF_ROOT       work root (assets/, experiments/, projects/, output/, temp/, logs/ ...)
  COMFYUI_URL    ComfyUI HTTP endpoint (default http://127.0.0.1:8188)
  COMFYUI_OUTPUT ComfyUI --output-directory (default <AVF_ROOT>/temp/comfy-output)
  COMFYUI_INPUT  ComfyUI --input-directory  (default <AVF_ROOT>/temp/comfy-input)

or tools/asset-factory/config.local.json (gitignored) with the same keys.

Commands (python avf.py <cmd> -h for options):
  status                 ComfyUI + GPU status
  image                  Z-Image Turbo text-to-image candidates into experiments/<exp>/candidates
  video                  MiniMax H3 (local) first/last-frame image-to-video into experiments/<exp>/candidates
  reject                 move a candidate to experiments/<exp>/rejected with a reason
  promote                move an approved candidate into assets/<kind>/<asset_id>/ with metadata.json
  use                    record that a project uses an asset (dependency tracking)
  index                  rebuild assets/index.json
  cleanup                list (default, dry run) or delete removable files: temp, cache, unreferenced experiments
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import shutil
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

HERE = Path(__file__).resolve().parent
NOW = lambda: dt.datetime.now().astimezone().isoformat(timespec="seconds")  # noqa: E731


# ---------------------------------------------------------------- config
def load_config() -> dict:
    cfg: dict = {}
    local = HERE / "config.local.json"
    if local.exists():
        cfg.update(json.loads(local.read_text(encoding="utf-8")))
    for k in ("AVF_ROOT", "COMFYUI_URL", "COMFYUI_OUTPUT", "COMFYUI_INPUT"):
        if os.environ.get(k):
            cfg[k] = os.environ[k]
    if "AVF_ROOT" not in cfg:
        sys.exit("AVF_ROOT is not set (env var or tools/asset-factory/config.local.json)")
    root = Path(cfg["AVF_ROOT"])
    cfg.setdefault("COMFYUI_URL", "http://127.0.0.1:8188")
    cfg.setdefault("COMFYUI_OUTPUT", str(root / "temp" / "comfy-output"))
    cfg.setdefault("COMFYUI_INPUT", str(root / "temp" / "comfy-input"))
    return cfg


CFG: dict = {}


def root() -> Path:
    return Path(CFG["AVF_ROOT"])


# ---------------------------------------------------------------- comfy api
def http_json(path: str, payload: dict | None = None, timeout: float = 30) -> dict:
    url = CFG["COMFYUI_URL"].rstrip("/") + path
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())


class GpuSampler(threading.Thread):
    """Samples nvidia-smi once per interval during a job (temperature, util, vram, power)."""

    def __init__(self, interval: float = 2.0):
        super().__init__(daemon=True)
        self.interval, self.samples, self._stop = interval, [], threading.Event()

    def run(self):
        while not self._stop.is_set():
            s = gpu_snapshot()
            if s:
                self.samples.append(s)
            self._stop.wait(self.interval)

    def stop(self) -> dict:
        self._stop.set()
        self.join(timeout=5)
        if not self.samples:
            return {"available": False}
        k = lambda f: [s[f] for s in self.samples]  # noqa: E731
        return {
            "available": True,
            "samples": len(self.samples),
            "temp_c_max": max(k("temp_c")),
            "util_pct_avg": round(sum(k("util_pct")) / len(self.samples), 1),
            "vram_mib_max": max(k("vram_mib")),
            "power_w_max": max(k("power_w")),
        }


def gpu_snapshot() -> dict | None:
    try:
        out = subprocess.run(
            ["nvidia-smi", "--query-gpu=temperature.gpu,utilization.gpu,memory.used,power.draw",
             "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=10).stdout.strip()
        t, u, m, p = [x.strip() for x in out.splitlines()[0].split(",")]
        return {"temp_c": int(t), "util_pct": int(u), "vram_mib": int(m), "power_w": float(p)}
    except Exception:
        return None


def run_prompt(graph: dict, max_temp_c: int = 85, timeout_s: int = 3600) -> tuple[list[dict], dict]:
    """Queue an API-format graph, wait for completion, return (output files, telemetry)."""
    client_id = uuid.uuid4().hex
    t0 = time.time()
    sampler = GpuSampler()
    sampler.start()
    pid = http_json("/prompt", {"prompt": graph, "client_id": client_id})["prompt_id"]
    hist = None
    try:
        while time.time() - t0 < timeout_s:
            time.sleep(2)
            h = http_json(f"/history/{pid}")
            if pid in h and h[pid].get("status", {}).get("completed") is not None:
                hist = h[pid]
                if hist["status"].get("status_str") != "success" or hist["status"].get("completed"):
                    break
            snap = sampler.samples[-1] if sampler.samples else None
            if snap and snap["temp_c"] >= max_temp_c:
                http_json("/interrupt", {})
                raise RuntimeError(f"GPU temperature {snap['temp_c']}C >= {max_temp_c}C, interrupted")
        else:
            http_json("/interrupt", {})
            raise TimeoutError(f"prompt {pid} exceeded {timeout_s}s")
    finally:
        tele = sampler.stop()
    tele["seconds"] = round(time.time() - t0, 1)
    tele["prompt_id"] = pid
    st = hist["status"]
    if st.get("status_str") != "success":
        msgs = [m for m in st.get("messages", []) if m[0] == "execution_error"]
        raise RuntimeError(f"ComfyUI error: {json.dumps(msgs, ensure_ascii=False)[:1500]}")
    files = []
    for node_out in hist.get("outputs", {}).values():
        for key in ("images", "gifs", "videos", "audio"):
            for f in node_out.get(key, []):
                if f.get("type") == "output":
                    files.append(f)
    return files, tele


def comfy_out_path(f: dict) -> Path:
    return Path(CFG["COMFYUI_OUTPUT"]) / f.get("subfolder", "") / f["filename"]


# ---------------------------------------------------------------- workflows
ZIMAGE_MODELS = {"unet": "z_image_turbo_bf16.safetensors", "clip": "qwen_3_4b.safetensors", "vae": "ae.safetensors"}


def zimage_graph(prompt: str, seed: int, w: int, h: int, steps: int, shift: float, prefix: str) -> dict:
    return {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": ZIMAGE_MODELS["unet"], "weight_dtype": "default"}},
        "2": {"class_type": "ModelSamplingAuraFlow", "inputs": {"model": ["1", 0], "shift": shift}},
        "3": {"class_type": "CLIPLoader", "inputs": {"clip_name": ZIMAGE_MODELS["clip"], "type": "lumina2", "device": "default"}},
        "4": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["3", 0], "text": prompt}},
        "5": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["4", 0]}},
        "6": {"class_type": "EmptySD3LatentImage", "inputs": {"width": w, "height": h, "batch_size": 1}},
        "7": {"class_type": "KSampler", "inputs": {"model": ["2", 0], "seed": seed, "steps": steps, "cfg": 1.0,
                                                   "sampler_name": "res_multistep", "scheduler": "simple", "denoise": 1.0,
                                                   "positive": ["4", 0], "negative": ["5", 0], "latent_image": ["6", 0]}},
        "8": {"class_type": "VAELoader", "inputs": {"vae_name": ZIMAGE_MODELS["vae"]}},
        "9": {"class_type": "VAEDecode", "inputs": {"samples": ["7", 0], "vae": ["8", 0]}},
        "10": {"class_type": "SaveImage", "inputs": {"images": ["9", 0], "filename_prefix": prefix}},
    }


def zimage_img2img_graph(prompt: str, image: str, denoise: float, seed: int, steps: int, shift: float, prefix: str) -> dict:
    g = zimage_graph(prompt, seed, 64, 64, steps, shift, prefix)
    del g["6"]
    g["11"] = {"class_type": "LoadImage", "inputs": {"image": image}}
    g["12"] = {"class_type": "VAEEncode", "inputs": {"pixels": ["11", 0], "vae": ["8", 0]}}
    g["7"]["inputs"].update(latent_image=["12", 0], denoise=denoise)
    return g


def cutout_graph(image: str, prefix: str) -> dict:
    return {
        "1": {"class_type": "LoadImage", "inputs": {"image": image}},
        "2": {"class_type": "LoadBackgroundRemovalModel", "inputs": {"bg_removal_name": "birefnet.safetensors"}},
        "3": {"class_type": "RemoveBackground", "inputs": {"bg_removal_model": ["2", 0], "image": ["1", 0]}},
        # JoinImageWithAlpha は「マスク=透明部分」として扱うため、前景マスクを反転して渡す
        "6": {"class_type": "InvertMask", "inputs": {"mask": ["3", 0]}},
        "4": {"class_type": "JoinImageWithAlpha", "inputs": {"image": ["1", 0], "alpha": ["6", 0]}},
        "5": {"class_type": "SaveImage", "inputs": {"images": ["4", 0], "filename_prefix": prefix}},
    }


H3_MODELS = {
    "unet": "minimax_h3_fl2va_pruned_int8_convrot.safetensors",
    "clip": "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors",
    "vae": "minimax_h3_video_vae_int8_convrot.safetensors",
    "lora": "minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors",
}


def h3_length(seconds: float) -> int:
    n = max(5, round(seconds * 24))
    return n + (5 - n % 17) % 17


def h3_graph(prompt: str, first: str, last: str | None, seed: int, w: int, h: int, seconds: float,
             steps: int, turbo: bool, prefix: str, anchor_mid: bool = False) -> dict:
    g = {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": H3_MODELS["unet"], "weight_dtype": "default"}},
        "2": {"class_type": "CLIPLoader", "inputs": {"clip_name": H3_MODELS["clip"], "type": "minimax", "device": "default"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": H3_MODELS["vae"]}},
        "4": {"class_type": "LoadImage", "inputs": {"image": first}},
        "6": {"class_type": "MiniMaxH3ImageToVideo", "inputs": {"clip": ["2", 0], "vae": ["3", 0], "prompt": prompt,
                                                               "width": w, "height": h, "length": h3_length(seconds),
                                                               "first_frame": ["4", 0]}},
        "7": {"class_type": "RandomNoise", "inputs": {"noise_seed": seed}},
        "8": {"class_type": "KSamplerSelect", "inputs": {"sampler_name": "res_multistep"}},
        "10": {"class_type": "BasicGuider", "inputs": {"model": ["11", 0], "conditioning": ["6", 0]}},
        "12": {"class_type": "SamplerCustomAdvanced", "inputs": {"noise": ["7", 0], "guider": ["10", 0], "sampler": ["8", 0],
                                                                "sigmas": ["9", 0], "latent_image": ["6", 1]}},
        "13": {"class_type": "VAEDecode", "inputs": {"samples": ["12", 0], "vae": ["3", 0]}},
        "14": {"class_type": "CreateVideo", "inputs": {"images": ["13", 0], "fps": 24}},
        "15": {"class_type": "SaveVideo", "inputs": {"video": ["14", 0], "filename_prefix": prefix, "format": "mp4", "codec": "h264"}},
    }
    if last:
        g["5"] = {"class_type": "LoadImage", "inputs": {"image": last}}
        g["6"]["inputs"]["last_frame"] = ["5", 0]
    if anchor_mid:  # pin the first image at the middle frame too: limits drift of camera, light and layout
        g["16"] = {"class_type": "MiniMaxH3AddGuide", "inputs": {"positive": ["6", 0], "vae": ["3", 0], "latent": ["6", 1],
                                                              "image": ["4", 0], "frame_idx": h3_length(seconds) // 2}}
        g["10"]["inputs"]["conditioning"] = ["16", 0]
    if not turbo:
        raise SystemExit("only the 8-step turbo LoRA path is implemented (BasicGuider, cfg-free)")
    g["11"] = {"class_type": "LoraLoaderModelOnly", "inputs": {"model": ["1", 0], "lora_name": H3_MODELS["lora"], "strength_model": 1.0}}
    g["9"] = {"class_type": "BasicScheduler", "inputs": {"model": ["11", 0], "scheduler": "simple", "steps": steps, "denoise": 1.0}}
    return g


# ---------------------------------------------------------------- experiment bookkeeping
def exp_dir(exp: str) -> Path:
    d = root() / "experiments" / exp
    for sub in ("candidates", "rejected", "previews", "workflows", "results"):
        (d / sub).mkdir(parents=True, exist_ok=True)
    return d


def log_job(exp: str, rec: dict) -> None:
    with open(exp_dir(exp) / "results" / "jobs.jsonl", "a", encoding="utf-8") as f:
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def cmd_image(a):
    d = exp_dir(a.exp)
    prompt = a.prompt
    if a.style_prompt:
        prompt = Path(a.style_prompt).read_text(encoding="utf-8").strip() + "\n\n" + prompt
    results = []
    for i in range(a.count):
        seed = a.seed + i
        name = f"{a.name}_s{seed}"
        if (d / "candidates" / f"{name}.png").exists() and not a.force:
            print(f"skip existing {name}")
            continue
        g = zimage_graph(prompt, seed, a.width, a.height, a.steps, a.shift, f"avf/{a.exp}/{name}")
        (d / "workflows" / f"{name}.api.json").write_text(json.dumps(g, ensure_ascii=False, indent=1), encoding="utf-8")
        rec = {"job": name, "kind": "image", "model": ZIMAGE_MODELS, "seed": seed, "width": a.width, "height": a.height,
               "steps": a.steps, "shift": a.shift, "cfg": 1.0, "sampler": "res_multistep/simple",
               "prompt": prompt, "negative_prompt": None, "negative_note": "cfg=1 (turbo) — negative conditioning is zeroed",
               "started": NOW()}
        try:
            files, tele = run_prompt(g, timeout_s=900)
            src = comfy_out_path(files[0])
            dst = d / "candidates" / f"{name}.png"
            shutil.move(str(src), dst)
            rec.update(status="ok", file=str(dst.relative_to(root())), telemetry=tele)
            (d / "candidates" / f"{name}.json").write_text(json.dumps(rec, ensure_ascii=False, indent=1), encoding="utf-8")
            print(f"ok {name} {tele['seconds']}s temp_max={tele.get('temp_c_max')}")
        except Exception as e:  # recorded, not retried automatically
            rec.update(status="error", error=str(e))
            print(f"ERROR {name}: {e}")
        log_job(a.exp, rec)
        results.append(rec)


def cmd_video(a):
    d = exp_dir(a.exp)
    inp = Path(CFG["COMFYUI_INPUT"])
    inp.mkdir(parents=True, exist_ok=True)

    def stage(p: str) -> str:
        src = Path(p)
        name = f"{sha256(src)[:16]}{src.suffix}"
        if not (inp / name).exists():
            shutil.copy2(src, inp / name)  # temp copy; ComfyUI only reads its input dir
        return name

    first = stage(a.first)
    last = stage(a.last) if a.last else (first if a.loop else None)
    prompt = a.prompt
    if a.prompt_file:
        prompt = Path(a.prompt_file).read_text(encoding="utf-8").strip()
    name = f"{a.name}_s{a.seed}"
    if (d / "candidates" / f"{name}.mp4").exists() and not a.force:
        print(f"skip existing {name}")
        return
    g = h3_graph(prompt, first, last, a.seed, a.width, a.height, a.seconds, a.steps, not a.no_turbo, f"avf/{a.exp}/{name}", a.anchor_mid)
    (d / "workflows" / f"{name}.api.json").write_text(json.dumps(g, ensure_ascii=False, indent=1), encoding="utf-8")
    rec = {"job": name, "kind": "video", "model": H3_MODELS, "backend": "comfyui-local (MiniMaxH3ImageToVideo core node, no API)",
           "seed": a.seed, "width": a.width, "height": a.height, "seconds": a.seconds, "frames": h3_length(a.seconds),
           "fps": 24, "steps": a.steps, "turbo_lora": not a.no_turbo, "first_frame": a.first,
           "last_frame": a.last or (a.first if a.loop else None), "loop_by_same_endpoints": bool(a.loop and not a.last), "anchor_mid": a.anchor_mid,
           "prompt": prompt, "started": NOW()}
    try:
        files, tele = run_prompt(g, max_temp_c=a.max_temp, timeout_s=a.timeout)
        vids = [f for f in files if f["filename"].lower().endswith((".mp4", ".webm", ".mov"))]
        src = comfy_out_path(vids[0])
        dst = d / "candidates" / f"{name}{src.suffix}"
        shutil.move(str(src), dst)
        rec.update(status="ok", file=str(dst.relative_to(root())), telemetry=tele)
        (d / "candidates" / f"{name}.json").write_text(json.dumps(rec, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"ok {name} {tele['seconds']}s temp_max={tele.get('temp_c_max')} vram_max={tele.get('vram_mib_max')}")
    except Exception as e:
        rec.update(status="error", error=str(e))
        print(f"ERROR {name}: {e}")
    log_job(a.exp, rec)


def cmd_reject(a):
    d = exp_dir(a.exp)
    for stem in a.names:
        moved = False
        for p in list((d / "candidates").glob(stem + ".*")):
            if p.suffix == ".json":
                rec = json.loads(p.read_text(encoding="utf-8"))
                rec["rejected"] = {"reason": a.reason, "at": NOW()}
                p.write_text(json.dumps(rec, ensure_ascii=False, indent=1), encoding="utf-8")
            shutil.move(str(p), d / "rejected" / p.name)
            moved = True
        log_job(a.exp, {"job": stem, "kind": "decision", "decision": "rejected", "reason": a.reason, "at": NOW()})
        print(("rejected " if moved else "not found ") + stem)


def cmd_promote(a):
    d = exp_dir(a.exp)
    src_files = sorted((d / "candidates").glob(a.candidate + ".*"))
    media = [p for p in src_files if p.suffix != ".json"]
    if not media:
        sys.exit(f"candidate {a.candidate} not found in {d / 'candidates'}")
    gen = json.loads((d / "candidates" / f"{a.candidate}.json").read_text(encoding="utf-8"))
    dest = root() / "assets" / a.kind / a.asset_id
    dest.mkdir(parents=True, exist_ok=True)
    meta_p = dest / "metadata.json"
    meta = json.loads(meta_p.read_text(encoding="utf-8")) if meta_p.exists() else {}
    role = a.role
    target = dest / f"{role}{media[0].suffix}"
    if target.exists() and not a.force:
        sys.exit(f"{target} exists (use --force to replace; the old file is moved to archive)")
    if target.exists():
        arch = root() / "archive" / "replaced" / a.kind / a.asset_id
        arch.mkdir(parents=True, exist_ok=True)
        shutil.move(str(target), arch / f"{role}-{int(time.time())}{target.suffix}")
    shutil.move(str(media[0]), target)  # move, never duplicate
    wf = d / "workflows" / f"{a.candidate}.api.json"
    if wf.exists():
        shutil.copy2(wf, dest / f"{role}.workflow.api.json")  # small json kept with the asset
    (d / "candidates" / f"{a.candidate}.json").unlink()
    files = meta.get("files", {})
    files[role] = {"file": target.name, "bytes": target.stat().st_size, "sha256": sha256(target),
                   "generation": gen, "promoted_from": f"experiments/{a.exp}/candidates/{a.candidate}",
                   "workflow": f"{role}.workflow.api.json" if wf.exists() else None, "promoted_at": NOW()}
    meta.update({
        "asset_id": a.asset_id, "kind": a.kind, "status": "approved",
        "name": a.title or meta.get("name") or a.asset_id,
        "purpose": a.purpose or meta.get("purpose"),
        "tags": sorted(set(meta.get("tags", []) + (a.tags.split(",") if a.tags else []))),
        "style_id": a.style_id or meta.get("style_id"),
        "files": files,
        "quality": {**meta.get("quality", {}), role: {"pass": True, "notes": a.quality, "checked_by": "Claude Code (visual review)", "checked_at": NOW()}},
        "rights": json.loads(a.rights) if a.rights else meta.get("rights"),
        "usage": meta.get("usage", {"projects": []}),
        "created_at": meta.get("created_at", NOW()), "updated_at": NOW(),
    })
    meta_p.write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    log_job(a.exp, {"job": a.candidate, "kind": "decision", "decision": "promoted", "asset": f"{a.kind}/{a.asset_id}/{target.name}", "at": NOW()})
    print(f"promoted -> {target}")
    rebuild_index()


def cmd_use(a):
    meta_p = root() / "assets" / a.kind / a.asset_id / "metadata.json"
    meta = json.loads(meta_p.read_text(encoding="utf-8"))
    projects = set(meta.setdefault("usage", {}).setdefault("projects", []))
    projects.add(a.project)
    meta["usage"]["projects"] = sorted(projects)
    meta_p.write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    rebuild_index()


def rebuild_index():
    items = []
    for meta_p in sorted((root() / "assets").glob("*/*/metadata.json")):
        m = json.loads(meta_p.read_text(encoding="utf-8"))
        size = sum(p.stat().st_size for p in meta_p.parent.iterdir() if p.is_file())
        items.append({"asset_id": m["asset_id"], "kind": m["kind"], "name": m.get("name"), "tags": m.get("tags", []),
                      "style_id": m.get("style_id"), "roles": sorted(m.get("files", {}).keys()),
                      "projects": m.get("usage", {}).get("projects", []), "bytes": size,
                      "path": str(meta_p.parent.relative_to(root())).replace("\\", "/")})
    (root() / "assets" / "index.json").write_text(json.dumps({"updated_at": NOW(), "assets": items}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"index: {len(items)} assets")


def dir_size(p: Path) -> int:
    return sum(f.stat().st_size for f in p.rglob("*") if f.is_file()) if p.exists() else 0


def referenced_experiments() -> set[str]:
    """Experiments that a project declares it still needs (projects/*/metadata/dependencies.json)."""
    refs = set()
    for dep in (root() / "projects").glob("*/metadata/dependencies.json"):
        refs.update(json.loads(dep.read_text(encoding="utf-8")).get("experiments", []))
    return refs


def cmd_cleanup(a):
    rows = []
    for name in ("temp", "cache"):
        for child in sorted((root() / name).glob("*")):
            rows.append((f"{name}/{child.name}", dir_size(child) if child.is_dir() else child.stat().st_size, "regenerable"))
    refs = referenced_experiments()
    for e in sorted((root() / "experiments").glob("*")):
        if e.is_dir():
            if e.name in refs:
                rows.append((f"experiments/{e.name}", dir_size(e), "KEEP (referenced by a project)"))
            else:
                rows.append((f"experiments/{e.name}/rejected", dir_size(e / "rejected"), "rejected candidates"))
                rows.append((f"experiments/{e.name} (whole)", dir_size(e), "experiment (no project dependency)"))
    total = 0
    for path, size, why in rows:
        print(f"{size / 1e6:10.1f} MB  {path}  [{why}]")
    if a.delete:
        targets = a.delete
        for t in targets:
            p = (root() / t).resolve()
            if root().resolve() not in p.parents:
                sys.exit(f"refuse: {t} is outside AVF_ROOT")
            top = p.relative_to(root().resolve()).parts[0]
            if top not in ("temp", "cache", "experiments"):
                sys.exit(f"refuse: {t} — only temp/, cache/, experiments/ can be deleted by this tool")
            if top == "experiments" and p.relative_to(root().resolve()).parts[1] in refs:
                sys.exit(f"refuse: {t} is referenced by a project")
            size = dir_size(p) if p.is_dir() else p.stat().st_size
            if a.yes:
                shutil.rmtree(p) if p.is_dir() else p.unlink()
                print(f"deleted {t} ({size / 1e6:.1f} MB)")
            else:
                print(f"[dry-run] would delete {t} ({size / 1e6:.1f} MB) — add --yes to delete")
            total += size
    print(f"assets total: {dir_size(root() / 'assets') / 1e9:.2f} GB, output total: {dir_size(root() / 'output') / 1e9:.2f} GB")


def stage_input(p: str) -> str:
    """Copy an input file into ComfyUI's input dir under a content-hash name (temp, regenerable)."""
    inp = Path(CFG["COMFYUI_INPUT"])
    inp.mkdir(parents=True, exist_ok=True)
    src = Path(p)
    name = f"{sha256(src)[:16]}{src.suffix}"
    if not (inp / name).exists():
        shutil.copy2(src, inp / name)
    return name


def cmd_img2img(a):
    d = exp_dir(a.exp)
    prompt = a.prompt
    if a.style_prompt:
        prompt = Path(a.style_prompt).read_text(encoding="utf-8").strip() + "\n\n" + prompt
    src = stage_input(a.image)
    for i in range(a.count):
        seed = a.seed + i
        name = f"{a.name}_s{seed}"
        if (d / "candidates" / f"{name}.png").exists() and not a.force:
            print(f"skip existing {name}"); continue
        g = zimage_img2img_graph(prompt, src, a.denoise, seed, a.steps, a.shift, f"avf/{a.exp}/{name}")
        (d / "workflows" / f"{name}.api.json").write_text(json.dumps(g, ensure_ascii=False, indent=1), encoding="utf-8")
        rec = {"job": name, "kind": "img2img", "model": ZIMAGE_MODELS, "seed": seed, "denoise": a.denoise, "steps": a.steps,
               "shift": a.shift, "init_image": a.image, "prompt": prompt, "negative_prompt": None, "started": NOW()}
        try:
            files, tele = run_prompt(g, timeout_s=900)
            dst = d / "candidates" / f"{name}.png"
            shutil.move(str(comfy_out_path(files[0])), dst)
            rec.update(status="ok", file=str(dst.relative_to(root())), telemetry=tele)
            (d / "candidates" / f"{name}.json").write_text(json.dumps(rec, ensure_ascii=False, indent=1), encoding="utf-8")
            print(f"ok {name} {tele['seconds']}s temp_max={tele.get('temp_c_max')}")
        except Exception as e:
            rec.update(status="error", error=str(e)); print(f"ERROR {name}: {e}")
        log_job(a.exp, rec)


def cmd_cutout(a):
    """BiRefNet background removal of candidates -> <stem>_cut.png (RGBA) next to them."""
    d = exp_dir(a.exp)
    for stem in a.names:
        srcp = d / "candidates" / f"{stem}.png"
        name = f"{stem}_cut"
        if (d / "candidates" / f"{name}.png").exists() and not a.force:
            print(f"skip existing {name}"); continue
        g = cutout_graph(stage_input(str(srcp)), f"avf/{a.exp}/{name}")
        try:
            files, tele = run_prompt(g, timeout_s=600)
            dst = d / "candidates" / f"{name}.png"
            shutil.move(str(comfy_out_path(files[0])), dst)
            base = json.loads((d / "candidates" / f"{stem}.json").read_text(encoding="utf-8"))
            rec = {**base, "job": name, "cutout": {"model": "birefnet.safetensors (Comfy-Org/BiRefNet, MIT)", "from": stem},
                   "file": str(dst.relative_to(root())), "cutout_telemetry": tele}
            (d / "candidates" / f"{name}.json").write_text(json.dumps(rec, ensure_ascii=False, indent=1), encoding="utf-8")
            (d / "workflows" / f"{name}.api.json").write_text(json.dumps(g, indent=1), encoding="utf-8")
            print(f"ok {name} {tele['seconds']}s")
            log_job(a.exp, {"job": name, "kind": "cutout", "status": "ok", "telemetry": tele})
        except Exception as e:
            print(f"ERROR {name}: {e}"); log_job(a.exp, {"job": name, "kind": "cutout", "status": "error", "error": str(e)})


def cmd_status(a):
    try:
        s = http_json("/system_stats", timeout=5)
        print(json.dumps({"comfyui": s["system"]["comfyui_version"], "devices": s["devices"]}, indent=1))
    except Exception as e:
        print(f"ComfyUI unreachable at {CFG['COMFYUI_URL']}: {e}")
    print(json.dumps(gpu_snapshot()))


def main():
    global CFG
    CFG = load_config()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("status"); s.set_defaults(fn=cmd_status)
    s = sub.add_parser("image")
    s.add_argument("--exp", required=True); s.add_argument("--name", required=True); s.add_argument("--prompt", required=True)
    s.add_argument("--style-prompt", help="file prepended to the prompt (style base prompt)")
    s.add_argument("--seed", type=int, default=1000); s.add_argument("--count", type=int, default=1)
    s.add_argument("--width", type=int, default=1920); s.add_argument("--height", type=int, default=1088)
    s.add_argument("--steps", type=int, default=8); s.add_argument("--shift", type=float, default=3.0)
    s.add_argument("--force", action="store_true"); s.set_defaults(fn=cmd_image)
    s = sub.add_parser("video")
    s.add_argument("--exp", required=True); s.add_argument("--name", required=True)
    s.add_argument("--first", required=True); s.add_argument("--last"); s.add_argument("--loop", action="store_true")
    s.add_argument("--prompt", default=""); s.add_argument("--prompt-file")
    s.add_argument("--seed", type=int, default=1); s.add_argument("--seconds", type=float, default=5)
    s.add_argument("--width", type=int, default=1344); s.add_argument("--height", type=int, default=768)
    s.add_argument("--steps", type=int, default=8); s.add_argument("--no-turbo", action="store_true")
    s.add_argument("--anchor-mid", action="store_true", help="also pin the first image at the middle frame")
    s.add_argument("--max-temp", type=int, default=85); s.add_argument("--timeout", type=int, default=3600)
    s.add_argument("--force", action="store_true"); s.set_defaults(fn=cmd_video)
    s = sub.add_parser("img2img")
    s.add_argument("--exp", required=True); s.add_argument("--name", required=True); s.add_argument("--image", required=True)
    s.add_argument("--prompt", required=True); s.add_argument("--style-prompt"); s.add_argument("--denoise", type=float, default=0.55)
    s.add_argument("--seed", type=int, default=1000); s.add_argument("--count", type=int, default=1)
    s.add_argument("--steps", type=int, default=8); s.add_argument("--shift", type=float, default=3.0)
    s.add_argument("--force", action="store_true"); s.set_defaults(fn=cmd_img2img)
    s = sub.add_parser("cutout"); s.add_argument("--exp", required=True); s.add_argument("names", nargs="+")
    s.add_argument("--force", action="store_true"); s.set_defaults(fn=cmd_cutout)
    s = sub.add_parser("reject"); s.add_argument("--exp", required=True); s.add_argument("--reason", required=True)
    s.add_argument("names", nargs="+"); s.set_defaults(fn=cmd_reject)
    s = sub.add_parser("promote")
    s.add_argument("--exp", required=True); s.add_argument("--candidate", required=True)
    s.add_argument("--kind", required=True, choices=["backgrounds", "characters", "objects", "effects", "audio"])
    s.add_argument("--asset-id", required=True); s.add_argument("--role", default="source")
    s.add_argument("--title"); s.add_argument("--purpose"); s.add_argument("--tags"); s.add_argument("--style-id")
    s.add_argument("--quality", default=""); s.add_argument("--rights", help="JSON")
    s.add_argument("--force", action="store_true"); s.set_defaults(fn=cmd_promote)
    s = sub.add_parser("use"); s.add_argument("--kind", required=True); s.add_argument("--asset-id", required=True)
    s.add_argument("--project", required=True); s.set_defaults(fn=cmd_use)
    s = sub.add_parser("index"); s.set_defaults(fn=lambda a: rebuild_index())
    s = sub.add_parser("cleanup"); s.add_argument("--delete", nargs="*", help="paths relative to AVF_ROOT (temp/, cache/, experiments/ only)")
    s.add_argument("--yes", action="store_true", help="actually delete (default is dry run)"); s.set_defaults(fn=cmd_cleanup)
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
