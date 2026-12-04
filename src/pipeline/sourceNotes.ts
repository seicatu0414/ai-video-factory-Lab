/**
 * 画面に出さない出典と権利の記録。source-notes.md は制作側の控え、
 * description-sources.md は YouTube の概要欄に貼る参考資料。
 */
import path from "node:path";
import { readJsonIfExists, writeAtomic } from "../core/fsx";
import { projectPaths } from "../core/paths";
import { loadDossier, loadSources, type Variant } from "../domain/project";
import type { Source } from "../domain/schema";
import { loadAssetManifest, sceneKey } from "./assets";
import { musicLicensesFile, type Track } from "./music";
import { shotsOf } from "./shots";

const KIND = { primary: "一次資料", reference: "事典・学術機関", secondary: "報道・解説", tertiary: "百科事典サイト" } as const;
const flat = (text: string) => text.replace(/\s+/g, " ").trim();

export function creditLine(t: Track): string {
  return t.creditText || `${t.title} / ${t.author} / ${t.license} ${t.licenseUrl}`;
}

export function usedTracks(slug: string): Track[] {
  return readJsonIfExists<{ tracks: Track[] }>(musicLicensesFile(slug))?.tracks ?? [];
}

export function writeSourceNotes(slug: string, variants: Variant[], voiceCredit: string): void {
  const root = projectPaths(slug).root;
  const sources = loadSources(slug);
  const { claims, openQuestions } = loadDossier(slug);
  const assets = loadAssetManifest(slug);
  const tracks = usedTracks(slug);

  // 出典ごとに、使った場面を集める
  const places = new Map<string, Set<string>>();
  const spoken = new Set<string>();
  const use = (sourceId: string, where: string) => {
    if (!places.has(sourceId)) places.set(sourceId, new Set());
    places.get(sourceId)!.add(where);
  };
  const imageUse = new Map<string, Set<string>>();
  for (const v of variants) {
    for (const scene of v.script.scenes) {
      for (const id of scene.narration.flatMap((n) => n.claimIds)) {
        spoken.add(id);
        for (const e of claims.find((c) => c.id === id)?.evidence ?? []) use(e.sourceId, `${v.name}/${scene.id}`);
      }
    }
    for (const shot of shotsOf(v)) {
      if ("sourceId" in shot.visual && shot.visual.sourceId) use(shot.visual.sourceId, `${v.name}/${shot.sceneId}(画面)`);
      const asset = assets.scenes[sceneKey(v.name, shot.key)];
      if (!asset) continue;
      if (!imageUse.has(asset)) imageUse.set(asset, new Set());
      imageUse.get(asset)!.add(`${v.name}/${shot.key}`);
    }
  }
  const cited = sources.filter((s) => places.has(s.id));
  const images = assets.assets.filter((a) => imageUse.has(a.id));
  const unspoken = claims.filter((c) => !spoken.has(c.id));

  const entry = (s: Source) => [
    `### ${s.id} ${flat(s.title)}`,
    "",
    `- URL: ${s.url}`,
    `- 発行元: ${s.publisher} / 種類: ${KIND[s.kind]}`,
    `- 確認日: ${s.accessedAt.slice(0, 10)}`,
    `- 権利条件: ${s.license ?? "引用・参照のみ(本文や図版は転載しない)"}`,
    `- 使った場面: ${[...(places.get(s.id) ?? [])].join(", ")}`,
    "",
  ];
  writeAtomic(
    path.join(root, "source-notes.md"),
    [
      `# 出典と権利の控え: ${slug}`,
      "",
      "動画の画面には出典URLや管理番号を出さず、ここに記録する。",
      "",
      "## 参考資料",
      "",
      ...cited.flatMap(entry),
      "## 画像",
      "",
      ...images.flatMap((a) => [
        `### ${flat(a.title)}`,
        "",
        `- URL: ${a.sourceUrl}`,
        `- 作者: ${flat(a.author)} / ライセンス: ${a.license} ${a.licenseUrl}`,
        `- 取得日: ${a.retrievedAt.slice(0, 10)} / 表記義務: ${a.creditRequired ? "あり(画面と概要欄に表示)" : "なし"}`,
        `- 加工: 色調と表示範囲を調整`,
        `- 使った場面: ${[...imageUse.get(a.id)!].join(", ")}`,
        "",
      ]),
      "## BGM",
      "",
      ...(tracks.length
        ? tracks.flatMap((t) => [
            `### ${t.title}`,
            "",
            `- 作者: ${t.author} / ライセンス: ${t.license} ${t.licenseUrl}`,
            `- 入手元: ${t.pageUrl}`,
            `- 取得日: ${t.retrievedAt} / 表記義務: ${t.creditRequired ? "あり(概要欄に表示)" : "なし"}`,
            `- 確認した根拠: ${t.evidence.join(" / ")}`,
            "",
          ])
        : ["章ごとのBGMは使っていない。", ""]),
      "## 音声",
      "",
      `- ${voiceCredit || "仮音声"}`,
      "",
      "## 調査したが語りに使わなかった細部",
      "",
      ...(unspoken.length ? unspoken.map((c) => `- ${c.id}: ${c.text}`) : ["- なし"]),
      "",
      "## 確認が残る点",
      "",
      ...(openQuestions.length ? openQuestions.map((q) => `- ${q}`) : ["- なし"]),
      "",
    ].join("\n"),
  );

  const order = ["primary", "reference", "secondary", "tertiary"];
  const credited = images.filter((a) => a.creditRequired || a.kind !== "commons");
  writeAtomic(
    path.join(root, "description-sources.md"),
    [
      "■ 主な参考資料",
      ...[...cited].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).map((s) => `・${flat(s.title)}\n  ${s.url}`),
      "",
      ...(credited.length
        ? ["■ 画像", ...credited.map((a) => `・${flat(a.title)} / ${flat(a.author)} / ${a.license} ${a.licenseUrl}\n  ${a.sourceUrl}`), "画像は色調と表示範囲を調整しています。", ""]
        : []),
      ...(tracks.length ? ["■ BGM(音量と長さを調整)", ...tracks.map((t) => `・${creditLine(t).replace(/\n/g, "\n  ")}`), ""] : []),
      ...(voiceCredit ? ["■ 音声", voiceCredit, ""] : []),
    ].join("\n"),
  );
}
