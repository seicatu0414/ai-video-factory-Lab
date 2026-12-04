/**
 * 余白の補助アニメの一覧と、語りに合わせた選び方。
 * 描画は src/video/accent/ にあるオリジナルの小さな絵だけを使う。
 */
export const ACCENT_IDS = [
  "swan",
  "turkey",
  "chicken",
  "ship",
  "book",
  "bills",
  "coins",
  "domino",
  "house",
  "oildrum",
  "umbrella",
  "magnifier",
  "talk",
  "hourglass",
  "thinker",
  "moon",
] as const;
export type AccentId = (typeof ACCENT_IDS)[number];
export const ACCENT_CHOICES = [...ACCENT_IDS, "none"] as const;
export type AccentChoice = (typeof ACCENT_CHOICES)[number];

/** 上にあるものほど具体的で、優先する */
export const ACCENT_CATALOG: { id: AccentId; label: string; pattern: RegExp }[] = [
  { id: "turkey", label: "えさをついばむ七面鳥", pattern: /七面鳥/ },
  { id: "chicken", label: "えさをついばむ鶏", pattern: /鶏|ニワトリ/ },
  { id: "ship", label: "波に揺れる帆船", pattern: /船|航海|探検/ },
  { id: "oildrum", label: "しずくが落ちる原油の缶", pattern: /原油|石油/ },
  { id: "house", label: "家と上下する値札", pattern: /住宅|ローン|家の値/ },
  { id: "domino", label: "順に倒れる札", pattern: /次々|さらに(下|売)|連鎖|波及|下げを呼/ },
  { id: "coins", label: "積み上がる硬貨", pattern: /借金|借り入れ|借入|元手|賭け|もうけ|利益|収益/ },
  { id: "bills", label: "舞い落ちるお札", pattern: /暴落|急落|下落|下が|失[いわ]|損/ },
  { id: "swan", label: "水に浮かぶ黒い白鳥", pattern: /白鳥|ブラック・スワン|黒い鳥/ },
  { id: "book", label: "ページがめくれる本", pattern: /本を|本の|著書|書いた|書きまし|論文|風刺詩|詩に|詩人/ },
  { id: "umbrella", label: "雨に傘をさす人", pattern: /備え|守り|守る|警告|抑え込/ },
  { id: "magnifier", label: "虫眼鏡で調べる", pattern: /調べ|実験|確かめ|指標|(?<!予)測[るりれっ]|物差し/ },
  { id: "talk", label: "交わされる吹き出し", pattern: /解説|講演|語[りるっ]|言葉を|聞[こい]/ },
  { id: "hourglass", label: "落ちる砂時計", pattern: /その後|数年|翌|やがて|時代|当時|のちに|あとから|後から/ },
  { id: "thinker", label: "考え込む人", pattern: /なぜ|分かって|予測|予想|考え|でしょうか|思い/ },
  { id: "moon", label: "月と星", pattern: /今夜|おやすみ|眠/ },
];

export const accentLabel = (id: AccentId) => ACCENT_CATALOG.find((a) => a.id === id)!.label;
