/**
 * 比喩の自動検出。語りに既知の比喩があれば、承認を待たずに対応するミニアニメを割り当てる。
 * このCLIの自動検出は下の既知語句だけが対象。新しい題材の比喩を考案してSVG実装する作業はClaude Codeが担当する。
 */
import type { Beat, MetaphorScene } from "../domain/beats";
import { METAPHOR_ACTIONS } from "../domain/beats";
import type { Script } from "../domain/schema";

interface Preset {
  scene: MetaphorScene;
  /** この比喩を含む文 */
  pattern: RegExp;
  caption: string;
  meaning: string;
  /** METAPHOR_ACTIONS の順に、動作を始める言葉。null はビートの冒頭から */
  triggers: (RegExp | null)[];
}

export const METAPHOR_CATALOG: Preset[] = [
  { scene: "barrel_sit", pattern: /火薬の樽/, caption: "火薬の樽の上に", meaning: "表面的な安定の背後にある危険", triggers: [null, /火薬の樽/, /座って/, /ようだ/] },
  { scene: "drop_bounce", pattern: /落とせば.*跳ね|落ちれば.*(跳ね|弾)/, caption: "一度だけ跳ねる", meaning: "跳ねても、元に戻ったわけではない", triggers: [null, /落とせば|落ちれば/, /でさえ|一度/] },
  { scene: "name_tag", pattern: /名札/, caption: "後から貼る名札", meaning: "名前は結末が見えてからつく", triggers: [null, /値動き|名前|同時に/, /後から|あとから|名札/] },
  { scene: "catch_ride", pattern: /乗り遅れ/, caption: "乗り遅れる?", meaning: "上昇に置いていかれる恐れと期待", triggers: [null, /急な|反発|上昇/, /乗り遅れ/, /希望|期待/] },
  { scene: "open_door", pattern: /入り口に見える|入口に見える/, caption: "入り口に見える", meaning: "反発が損を取り戻す機会に映る", triggers: [null, /反発/, /入り口|入口/] },
  { scene: "swan_arrives", pattern: /一羽の黒い|黒い一羽/, caption: "黒い一羽", meaning: "一度の観察が、積み上げた常識を覆す", triggers: [null, /白鳥/, /黒い一羽|一羽の黒い/] },
  { scene: "turkey_days", pattern: /七面鳥.*(えさ|餌)|(えさ|餌).*七面鳥/, caption: "七面鳥の毎日", meaning: "安心の根拠が増えても、まだ起きていない日は記録にない", triggers: [null, /えさ|餌/, /ある日|1001日目/] },
  { scene: "check_bottom", pattern: /底を打/, caption: "ここが底?", meaning: "底と信じる前に、何が変わったかを調べる", triggers: [null, /底を打/, /何が変わった|探し|確かめ|調べ/] },
];

export interface MetaphorCandidate {
  sceneId: string;
  sentence: number;
  text: string;
  preset: Preset;
}

export function metaphorCandidates(script: Script): MetaphorCandidate[] {
  return script.scenes.flatMap((scene) =>
    scene.narration.flatMap((n, sentence) => {
      const preset = METAPHOR_CATALOG.find((p) => p.pattern.test(n.text));
      return preset ? [{ sceneId: scene.id, sentence, text: n.text, preset }] : [];
    }),
  );
}

export function metaphorBeat(c: MetaphorCandidate): Beat {
  const actions = METAPHOR_ACTIONS[c.preset.scene].map((action, i) => {
    const on = c.preset.triggers[i]?.exec(c.text)?.[0];
    return on ? { action, on } : { action };
  });
  return {
    id: `auto-${c.preset.scene.replace(/_/g, "-")}`,
    from: c.sentence,
    understand: c.preset.meaning,
    reason: "語りの比喩を自動検出し、対応する動作で示す",
    visual: { type: "metaphor", scene: c.preset.scene, metaphor: c.text, meaning: c.preset.meaning, caption: c.preset.caption, actions },
  };
}

/**
 * 映像設計が無いシーンに、比喩のビートを自動で入れる。人や台本作成が設計したシーンは変えない。
 * 出現回数の上限や、同一アニメを動画全体で一度しか使えない制限は設けない。
 * 各台本シーンでは最初に見つかった既知の比喩を採用する。意味に合わない反復は映像設計とQAで検査する。
 */
export function autoMetaphorBeats(script: Script, designed: Record<string, Beat[]> = {}): Record<string, Beat[]> {
  const out: Record<string, Beat[]> = {};
  for (const c of metaphorCandidates(script)) {
    if (designed[c.sceneId] || out[c.sceneId]) continue;
    const scene = script.scenes.find((s) => s.id === c.sceneId)!;
    const base = (id: string, from: number): Beat => ({ id, from, understand: "語りの内容", reason: "台本の画面指定", visual: scene.visual });
    out[c.sceneId] = [
      ...(c.sentence > 0 ? [base("before", 0)] : []),
      metaphorBeat(c),
      ...(c.sentence + 1 < scene.narration.length ? [base("after", c.sentence + 1)] : []),
    ];
  }
  return out;
}
