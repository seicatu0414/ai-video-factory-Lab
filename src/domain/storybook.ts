/**
 * 飛び出す絵本(storybook)の場面。生成した背景(静止画・動画)の上で、紙人形と小物が語りの言葉に合わせて動く。
 * actions はこの順で指定し、各動作は語りの言葉(on)で始まる。描画は src/video/storybook/。
 * 背景・人物・小物の実ファイルは外部のアセット領域(AVF_ASSET_ROOT)にあり、ここでは ID だけを扱う。
 */
export interface StorybookSpec {
  /** 動作の順番。cues[i] が actions[i] の開始フレーム */
  actions: readonly string[];
  /** 何が何から何へ変わるか(映像計画に記録する) */
  meaning: string;
  /** 縦画面(Shorts)専用の場面 */
  portrait?: boolean;
}

const s = (actions: string[], meaning: string, portrait = false): StorybookSpec => ({ actions, meaning, portrait });

export const STORYBOOK_SCENES = {
  // 冒頭・結び: 音楽箱の舞踏会
  music_box: s(["open", "spin", "hesitate", "exit", "stop"], "音楽箱の上で踊る人々。一人が降りようとして引き戻され、トップが去り、音楽が止まって人形が倒れる"),
  new_venue: s(["notes", "reveal"], "止まった音楽が再び鳴り、ページの奥からデータセンターが立ち上がる"),
  // 2026年の会場
  bond_crane: s(["build", "bonds", "explain"], "クレーンがサーバーを積み、投資家が硬貨と引き換えに借用書(社債)を受け取る"),
  share_jar: s(["small", "grow"], "200枚の社債の札のうち巨大IT企業の札が1枚から20枚へ増える"),
  tightrope_line: s(["rise", "dip", "question"], "上り坂の綱を歩く人。綱が2割下がり、人がよろめく"),
  title_popup: s(["unfold", "swallow", "notyet", "book"], "題名が飛び出し、波が町を飲み込みかけるが、株価の矢だけでは町は崩れない。絵本が開く"),
  // ミンスキー
  economist_desk: s(["appear", "wonder"], "書斎の机に経済学者の肖像の額(シルエット)が現れ、疑問符が浮かぶ"),
  meteor_inside: s(["meteor", "inside"], "空からの隕石は消え、代わりに家の土台の内側からひびが育つ"),
  tightrope_bold: s(["words", "bolder", "risky", "name"], "順調な綱渡りの人が安全網を外し、皿を積み上げ、綱が細くなる"),
  name_tag: s(["tag", "pin", "spread", "candle"], "別人の手で名札が書かれ、1998年に貼られ、2007年に新聞で広がる。ろうそくはすでに消えている"),
  // 絵本の町
  book_opens: s(["open", "fiction"], "閉じた本が開き、紙の町が立ち上がる。作り話の札"),
  ben_bakery: s(["ben", "sell", "oven"], "ベンのパンが売れて硬貨が入り、小さなかまどが足りなくなる"),
  ben_loan: s(["borrow", "interest", "principal", "label", "safe"], "借用書と袋を受け取り、売り上げから利息と元本の硬貨を払い、借金の帯が短くなる"),
  hannah_expands: s(["smell", "walk", "triple"], "パンの香りが流れ、ハンナが銀行へ歩き、帽子屋が三倍に伸びる"),
  banker_thinks: s(["think", "approve"], "銀行家の考え事の吹き出しにベンの完済印が浮かび、承認の判を押す"),
  rollover_bridge: s(["interest", "rollover", "label", "name", "bet"], "ハンナは利息の硬貨だけ払い、元本は新しい借用書に取り替えられる。銀行家が置く借用書の板を渡って進む"),
  prices_rise: s(["rise", "paul"], "家の値札が積み上がり、不動産屋ポールが現れる"),
  paul_buys: s(["buy", "noincome", "borrow", "dream"], "借金で家を買い、家からの収入はない。利息を新しい借金で払うたび借金の風船が膨らむ"),
  ponzi_label: s(["only", "label", "origin", "profit"], "三人の支払いの出どころを並べ、ポールだけが次の借金から払う。後の人の硬貨が前の人へ渡る列"),
  all_good: s(["warn", "good", "years"], "三人とも笑顔で暦がめくれていく"),
  bank_loosens: s(["stamp", "loosen", "believe", "proof"], "銀行家の判が速くなり、審査の門が広がり、町の人の吹き出しに右肩上がりの家と店"),
  foundations: s(["tall", "shift", "swap", "label"], "建物が借用書の束と風船で高く伸び、土台の石が紙と風船に入れ替わる。借り手の札がヘッジ列から移る"),
  price_stops: s(["stop", "paul", "tilt", "sell"], "値札の上昇が止まり、ポールが固まり、銀行家が首をかしげ、売り札が立つ"),
  sale_chain: s(["signs", "down", "cantborrow", "loop", "shutter"], "売り札が並び、値札が下がり、借りられる帯が縮み、売りの輪が回り、銀行の窓が閉まる"),
  bridge_gone: s(["ask", "refuse", "dump"], "ハンナが次の板を頼むが銀行家は板を置かない。帽子を安く手放す"),
  town_folds: s(["collapse", "label", "ben", "empty"], "紙の町が折りたたまれて崩れ、題名が出て、ベンの店から客がいなくなる"),
  book_closes: s(["close", "real"], "絵本が閉じ、現実の話の札が付く"),
  teaser_stairs: s(["low", "jump", "refi", "premise"], "低い段の後に急な段がある階段。家族は値上がりの風船に乗って新しい低い階段へ飛び移る"),
  liar_loans: s(["stamp", "liar"], "収入欄が空の申込書に、見ずに承認印が押されていく"),
  subprime_crash: s(["stop", "chain", "name", "music", "tower"], "値上がりが止まり、差し押さえの札が連鎖し、音楽箱が止まり、紙の塔が倒れる"),
  two_balloons: s(["compare", "stock", "mild", "debt", "lesson"], "自分の硬貨で膨らんだ風船は割れても町は無事。借金の鎖でつながった風船は割れると家を引き倒す"),
  page_turn_ai: s(["turn", "dc", "capex"], "ページがめくれてデータセンターの町が立ち上がり、硬貨の山がクレーンに吊られる"),
  cash_to_debt: s(["own", "thin", "debt", "recall"], "会社の稼ぎの硬貨の流れが細り、代わりに社債の紙が流れ込む"),
  money_ring: s(["ring", "invest", "buy", "circular", "burn"], "半導体会社からAI企業へ硬貨が渡り、半導体になって戻る輪。AI企業の桶は出る量が入る量を上回る"),
  edge_map: s(["where", "center", "edges", "gauge", "meaning", "tilt"], "町の中心の石の塔は静かで、端の竹馬の小屋が揺れる。利回りの温度計が上がる"),
  three_lamps: s(["calm", "strong", "notalone", "lamps", "risk", "separate"], "株価の矢が落ちても町は立っている。三つのランプ(借り換え・貸し手・投げ売り)はまだ点いていない"),
  music_return: s(["lesson", "dance", "listen", "question"], "音楽箱で人々が踊り続け、耳を澄ますと、稼ぎの硬貨と借金の紙が天秤に載る"),
  // Shorts(縦)
  three_faces_v: s(["intro", "hedge", "spec", "ponzi"], "三人の借り手が順に、硬貨の出どころの違いで現れる", true),
  turn_v: s(["shift", "stop", "label", "link"], "ヘッジの人が減り、値上がりが止まって売りが連鎖する", true),
  dance_v: s(["quote", "spin", "meaning", "fragile"], "音楽箱の上で踊る人々と、借り換えの板の上の足元", true),
  after_v: s(["words", "exit", "collapse", "ai"], "音楽が止まり人形が倒れ、ページの奥でデータセンターが音楽を鳴らす", true),
} as const satisfies Record<string, StorybookSpec>;

export type StorybookScene = keyof typeof STORYBOOK_SCENES;
export const STORYBOOK_IDS = Object.keys(STORYBOOK_SCENES) as [StorybookScene, ...StorybookScene[]];

export const storybookSpec = (scene: StorybookScene): StorybookSpec => STORYBOOK_SCENES[scene];

/** 背景の指定。asset はアセット領域の backgrounds/<id>、video はその中の動画の役割名 */
export interface StorybookBackground {
  asset: string;
  video?: string;
}
