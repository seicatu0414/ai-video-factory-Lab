/**
 * 出来事アニメ(scene)の一覧。人物や物の状態が、語りの言葉に合わせて変わる全画面の演出。
 * actions の先頭は登場(前の状態)で、以降は言葉に合わせて起きる変化。
 * ここの before/after は映像計画の visualEvents にそのまま記録する。描画は src/video/stage/。
 */

export type StageLayout = "center-focus" | "split-left-right" | "horizontal-flow" | "two-perspectives" | "illustration-with-caption";

export interface StageChange {
  action: string;
  target: string;
  before: string;
  after: string;
}

export interface StageSpec {
  layout: StageLayout;
  /** 画面に出す短い言葉の初期値。1語は10字まで */
  labels: string[];
  changes: StageChange[];
  /** 実際の映像や数値ではないことを示す注記。省略時は概念の表現 */
  note?: string;
}

const c = (action: string, target: string, before: string, after: string): StageChange => ({ action, target, before, after });
const MODEL = "模式の表現です(実際の映像や値動きではありません)";

export const STAGE_SCENES = {
  crash_board: {
    layout: "split-left-right",
    labels: ["株価", "暴落"],
    note: MODEL,
    changes: [c("watch", "掲示板と人物", "何もない", "上がる線を落ち着いて見ている"), c("crash", "値動きの線", "高い位置", "一気に下へ落ちる"), c("shock", "人物", "落ち着き", "驚いて両手を上げ、紙が舞う")],
  },
  risk_gauge: {
    layout: "horizontal-flow",
    labels: ["過去の値動き", "危険の数字"],
    changes: [c("past", "過去の値動き", "空白", "線が描かれる"), c("feed", "値動きの点", "線の上", "計器へ送られる"), c("measure", "計器の針", "ゼロの側", "振れて危険の大きさを示す")],
  },
  fog_signs: {
    layout: "center-focus",
    labels: ["大事件", "原因", "兆し", "前の日"],
    changes: [c("event", "大事件", "道に何もない", "出来事が道に落ちる"), c("explain", "標識", "無い", "原因と兆しの標識が立つ"), c("rewind", "霧", "晴れて標識が見える", "前の日に戻り、霧で標識が見えない")],
  },
  block_tower: {
    layout: "illustration-with-caption",
    labels: ["夏", "過熱?", "秋"],
    note: MODEL,
    changes: [c("build", "積み木", "低い", "高く積み上がる"), c("worry", "人物", "うれしそう", "高さを心配する"), c("collapse", "積み木", "高い塔", "上から一気に崩れる")],
  },
  sell_slope: {
    layout: "horizontal-flow",
    labels: ["値段", "売り", "急な坂"],
    changes: [c("roll", "玉", "坂の上で静止", "坂を転がり始める"), c("sell", "売り手", "見ている", "売りの札が次々に投げ込まれる"), c("steeper", "坂", "ゆるやか", "急になり、玉が速くなる")],
  },
  breaker_stop: {
    layout: "split-left-right",
    labels: ["急落", "一時停止"],
    note: MODEL,
    changes: [c("fall", "値動き", "横ばい", "下がり続ける"), c("pull", "レバー", "上がっている", "人物が引き下げる"), c("stop", "遮断板", "開いている", "下りて値動きが止まる")],
  },
  domino_spare: {
    layout: "horizontal-flow",
    labels: ["急落", "景気", "銀行"],
    changes: [c("tip", "急落の札", "立っている", "倒れ始める"), c("spare_economy", "景気", "揺れる", "倒れずに残る"), c("spare_bank", "銀行", "揺れる", "倒れずに残る")],
  },
  domino_chain: {
    layout: "horizontal-flow",
    labels: ["投げ売り", "連鎖", "経済"],
    changes: [c("push", "最初の札", "立っている", "投げ売りで倒れる"), c("chain", "札の列", "立っている", "次々に倒れる"), c("reach", "経済", "無傷", "ひび割れの恐れが点線で現れる")],
  },
  rescue_pool: {
    layout: "center-focus",
    labels: ["LTCM", "金融機関", "食い止め"],
    changes: [c("tilt", "会社の建物", "立っている", "大きく傾く"), c("gather", "金融機関", "離れて立つ", "硬貨を出し合う"), c("hold", "建物", "傾いたまま", "支えが入り、傾きが止まる")],
  },
  floor_removed: {
    layout: "split-left-right",
    labels: ["下限", "撤廃", "株急落"],
    note: MODEL,
    changes: [c("hold", "下限の板", "無い", "中央銀行が板を支える"), c("remove", "板", "支えている", "引き抜かれる"), c("fall", "交換比率の玉", "板の上", "落ちて市場の人が驚く"), c("crash", "株の線", "横ばい", "急落する")],
  },
  leverage_tower: {
    layout: "split-left-right",
    labels: ["元手 1", "借金 約30"],
    note: "1マス=元手と同じ金額(1997年末)",
    changes: [c("shine", "成績の杯", "無い", "輝いて現れる"), c("reveal", "幕", "裏を隠す", "開いて元手の1マスが見える"), c("stack", "借金", "無い", "30マスが元手の上に積み上がり揺れる")],
  },
  spread_widen: {
    layout: "two-perspectives",
    labels: ["賭け:縮む", "実際:広がる"],
    note: MODEL,
    changes: [c("setup", "二本の価格線", "無い", "差を保って現れる"), c("bet", "予想の点線", "無い", "差が縮まる向きに伸びる"), c("widen", "実際の線", "点線の予想", "逆に開き、人物が引き裂かれる姿勢になる")],
  },
  house_balloon: {
    layout: "illustration-with-caption",
    labels: ["値上がり", "守られる", "需要"],
    changes: [c("rise", "家の気球", "地上", "ふくらんで上がる"), c("shield", "投資家", "無防備", "盾に守られる"), c("demand", "買い手", "いない", "次々に集まり、家がさらに上がる")],
  },
  ruler_gap: {
    layout: "horizontal-flow",
    labels: ["物差し", "新しい融資", "視野の外"],
    changes: [c("measure", "物差し", "置かれる", "そろった家にぴったり合う"), c("arrive", "新しい形の家", "無い", "現れて物差しが合わない"), c("outside", "照らす範囲", "全体が明るい", "新しい家だけ暗がりになり、危険が潜む")],
  },
  fog_factors: {
    layout: "center-focus",
    labels: ["心の癖", "測り方", "仕組み", "危険"],
    changes: [c("danger", "危険", "よく見える", "遠くに置かれる"), c("mind", "一枚目の霧", "無い", "心の癖がかかる"), c("measure", "二枚目の霧", "無い", "測り方がかかる"), c("system", "三枚目の霧", "無い", "仕組みがかかり、危険が見えなくなる")],
  },
  oil_tank: {
    layout: "split-left-right",
    labels: ["需要減", "満杯", "払って手放す"],
    changes: [c("pile", "貯蔵タンク", "少ない", "使われない原油がたまる"), c("full", "タンク", "空きがある", "満杯になりあふれそうになる"), c("pay", "売り手", "樽を抱える", "お金を添えて樽を引き取ってもらう")],
  },
  road_collapse: {
    layout: "center-focus",
    labels: ["未来", "結果", "知ってた"],
    changes: [c("branch", "道", "一本", "三つに分かれる"), c("outcome", "一つの道", "ほかと同じ", "結果として光る"), c("lookback", "分かれ道", "三つ", "ほかが消えて一本道に変わり、人物が納得する")],
  },
  memory_layers: {
    layout: "horizontal-flow",
    labels: ["記憶", "必然", "予測"],
    changes: [c("open", "三つの場面", "無い", "並んで現れる"), c("rewrite", "吹き出し", "?の記憶", "言ったはずに書き換わる"), c("inevitable", "三本の矢印", "別々", "一本にまとまる"), c("foresee", "水晶玉", "暗い", "光り、人物が胸を張る")],
  },
  result_reveal: {
    layout: "center-focus",
    labels: ["起こりうる結果", "知らせ", "当然", "忍び寄る決定論"],
    changes: [c("cards", "結果の札", "伏せてある", "四枚が同じ大きさで並ぶ"), c("told", "一枚の札", "ほかと同じ", "知らせとして表になる"), c("natural", "札の大きさ", "同じ", "一枚が大きくなり、ほかが消えかける"), c("name", "影", "無い", "足元から広がる")],
  },
  story_thread: {
    layout: "illustration-with-caption",
    labels: ["出来事", "筋書き", "予見できた"],
    changes: [c("dots", "出来事の点", "無い", "ばらばらに散らばる"), c("thread", "点の並び", "ばらばら", "糸で結ばれ、まっすぐ並ぶ"), c("believe", "人物", "眺めている", "予見できたと納得する")],
  },
  explain_build: {
    layout: "split-left-right",
    labels: ["賢い人", "もっともらしい"],
    changes: [c("think", "部品", "散らかる", "人物が手に取る"), c("build", "説明の塔", "無い", "部品がきれいに積み上がる"), c("shine", "塔", "ただの積み木", "輝き、本物らしく見える")],
  },
  walk_stop: {
    layout: "horizontal-flow",
    labels: ["知ってた", "学び"],
    changes: [c("walk", "人物", "立っている", "学びの灯りへ歩く"), c("knew", "吹き出し", "無い", "知ってたと思う"), c("stop", "足あと", "伸びていく", "手前で止まり、座り込む")],
  },
  chicken_days: {
    layout: "illustration-with-caption",
    labels: ["毎日えさ", "最後の日"],
    note: "比喩の表現です(実際の出来事の再現ではありません)",
    changes: [c("feed", "鶏と飼い主", "出会う", "毎日えさを食べて安心する"), c("change", "飼い主の手", "えさをまく", "えさが止まり、影が差して鶏が戸惑う")],
  },
  bridge_gap: {
    layout: "horizontal-flow",
    labels: ["毎日", "期待", "根拠?"],
    changes: [c("build", "橋の板", "無い", "一日ごとに増える"), c("expect", "点線の板", "無い", "先にも続くように見える"), c("gap", "点線の板", "続いて見える", "消えて、人物が端で立ち止まる")],
  },
  ledger_blank: {
    layout: "split-left-right",
    labels: ["記録", "まだの日"],
    changes: [c("pile", "記録の紙", "一枚", "何枚も積み上がる"), c("search", "虫眼鏡", "無い", "次の日を探す"), c("blank", "次の紙", "隠れている", "何も書かれていないと分かる")],
  },
  swan_taleb: {
    layout: "two-perspectives",
    labels: ["一部の声", "タレブ"],
    changes: [c("call_black", "鳥", "色が分からない", "黒い白鳥と呼ばれる"), c("foresaw", "望遠鏡", "下げている", "前から見ていたと示す"), c("turn_white", "鳥", "黒", "白に変わる")],
  },
  swan_society: {
    layout: "two-perspectives",
    labels: ["見えていた人", "驚いた人", "社会は?"],
    changes: [c("impact", "鳥と大きな波", "遠い", "大きな影響が届く"), c("seen_white", "見ていた側の鳥", "黒", "白く見える"), c("society", "社会の人々", "いない", "二つの色の間で考える")],
  },
  swan_scale: {
    layout: "horizontal-flow",
    labels: ["スイス", "感染症", "原油"],
    note: "位置は考え方を整理した目安です",
    changes: [c("scale", "黒から白の帯", "無い", "伸びる"), c("swiss", "一羽目", "無い", "黒の側に置かれる"), c("virus", "二羽目", "無い", "白の側に置かれる"), c("oil", "三羽目", "黒", "灰色になって中ほどに止まる")],
  },
  road_open: {
    layout: "center-focus",
    labels: ["実際の結果", "別の結果 A", "別の結果 B"],
    note: "概念図(実際の値動きではありません)",
    changes: [c("single", "道", "無い", "結果まで一本に伸びる"), c("redraw_a", "別の道A", "無い", "人物が上へ描き足す"), c("redraw_b", "別の道B", "無い", "さらに描き足して分かれ道に戻る")],
  },
  prepare_space: {
    layout: "split-left-right",
    labels: ["当てる?", "備える", "知らない場所"],
    changes: [c("guess", "暦", "無い", "人物が日付を当てようとする"), c("drop", "暦", "丸を付ける", "消されて下がる"), c("prepare", "傘", "閉じている", "開いて備える"), c("room", "空白の場所", "無い", "点線で心に残す")],
  },
  shore_swan: {
    layout: "illustration-with-caption",
    labels: ["ずっと前から", "出会い"],
    changes: [c("live", "黒い白鳥", "静かな水辺", "ゆっくり泳いで暮らす"), c("ship", "船", "いない", "遠くからやって来る"), c("surprise", "船の人々", "気づかない", "驚くが、鳥は変わらない")],
  },
} as const satisfies Record<string, StageSpec>;

export type StageScene = keyof typeof STAGE_SCENES;
export const STAGE_IDS = Object.keys(STAGE_SCENES) as [StageScene, ...StageScene[]];
export const stageSpec = (scene: StageScene): StageSpec => STAGE_SCENES[scene];
export const STAGE_NOTE = "概念の表現です(実際の出来事の再現ではありません)";
