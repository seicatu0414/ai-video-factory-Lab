# AI雑学動画制作システム

「世界の奇妙な専門用語と、その言葉の裏にある人間と社会の物語」を扱う YouTube 動画を、ローカルで制作する CLI です。
用語を選んでコマンドを実行すると、長尺(16:9)1本と Shorts(9:16)2〜3本、サムネイル、概要欄、品質レポートを出力します。

題材の選定、完成動画の確認、公開の判断は人が行います。

## できること / できないこと

| 工程 | 状態 |
|---|---|
| 題材の候補収集・一覧化 | ✅ 初期リスト + Wikipedia カテゴリからの自動収集(仮評価) |
| 出典の取得・保存 | ✅ Wikipedia と指定URL(無料)。Claude Web検索(有料・実APIでは未検証) |
| 調査資料・台本の生成 | ✅ 手動モード(無料)。Claude API(有料・実APIでは未検証) |
| 事実確認の支援 | ✅ 引用の実在照合、主張IDの紐づけ、断定・煽り・数値の確認 |
| ナレーション | ✅ VOICEVOX 青山龍星(ノーマル、ローカル)。シーンの区分で話速を 0.80〜0.95 に切り替え(区分は台本で指定。試聴による自動選定は未実装) |
| 素材 | ✅ Wikimedia Commons(許可リスト方式)、手持ち画像。画像生成APIの呼び出しは未実装 |
| 図解・年表・グラフ・版画風イラスト | ✅ コードで描画 |
| 長尺の映像設計(意味の区切りごとの図解) | ✅ `long.beats.json` を描画・検査。ファイル自体の自動生成は未実装。設計がない長尺にはQA警告を出す |
| 自動演出(データ・段階図解・対比・分岐・資料フォーカス・年表) | ✅ 描画と `visual-plan.json` への記録。どの演出にするかは人(または台本作成時)が指定 |
| 比喩ミニアニメ | ✅ 既知8場面を自動検出。採用回数の固定上限・同一演出の作品全体での1回限り制限は無し。一覧にある比喩は、映像設計が無い長尺シーンへ自動で入る(`src/pipeline/director.ts`)。**新規SVGコードの自動作成はCLI単体では未実装**（Claude Codeによる制作時は必要に応じ実装） |
| 演出の採用状況の報告 | ✅ `qa-report.md` と `visual-plan.json` に、採用実績と使わない理由を出力 |
| 出来事アニメ(全画面) | ✅ 31場面。人物や物の状態が語りの言葉で変わる(`long.beats.json` の `type: "scene"`、一覧は `src/domain/stage.ts`)。どの場面を使うかは人(または台本作成時)が指定。新しい場面の自動生成は未実装 |
| グラフ横の人物の反応 | ✅ 棒・折れ線・模式図・マス図に指定でき、言葉に合わせて表情と姿勢が変わる |
| 余白の小物(長尺の図以外・Shorts) | ✅ 16種類を語りの言葉で自動選択。言葉の前は静止し、言葉で一度動いて止まる。長尺の図解とアニメには重ねない。付けない理由を記録 |
| 画面の大きさ・変化の確認 | ✅ `qa` が書き出した動画から主役の表示範囲と言葉の前後の変化を測り、箱型画面の連続と長いラベルを注意する。意味の伝わり方と読みやすさは人が確認する。長尺のみ |
| 作り直しの前後比較 | ✅ `review --before <slug>` で前後一覧、縮小表示、比較クリップ、測定値の表を `review/` に出力 |
| サムネイルのA/B | ✅ 長尺は極端にカジュアルな案と堅い案、比較シート、`thumbnail-experiment.json` を出力。結果は手入力(`thumbnail-result`)。公開とYouTube上のテストは人が行う。絵柄はコードで描く2種類(白鳥・値動き) |
| GPUの利用 | ✅ `benchmark` で描画・圧縮・並列数・VOICEVOXをCPUと比べ、画質を保って速い方式だけを `config/machine.json` に保存。失敗時はCPUで描き直す。測定はNVIDIAと Windows で確認。ローカルAIでの素材生成は未実装 |
| 聞き流し向けの原稿確認 | ✅ 日付・数値の密度、留保表現の連続、文の長さを注意として出す。書き直しは自動ではない |
| 章ごとのBGM(長尺。Shorts は個別指定) | ✅ `<動画名>.music.json` の感情に合う曲を、権利を記録した手元のライブラリから選び、重ねて切り替える。音量は語りより約13dB下(語りの間はさらに4dB下げる)。章の感情の自動付与と曲の自動入手は未実装 |
| 出典の控え | ✅ 画面には出さず、`source-notes.md` と `description-sources.md` を出力 |
| 字幕・BGM・音量調整・サムネイル・メタデータ | ✅ |
| 途中再開・部分再生成・キャッシュ | ✅ |
| YouTube 投稿 | ⚠️ 投稿内容の書き出し(ドライラン)のみ。アップロードは未実装 |

## Claude Codeで動画制作する場合（アニメーション優先）

`CLAUDE.md` を起点に、兄弟リポジトリ `../ai-trivia-video-factory` の最新制作仕様を読んでください。制作ではシンプルでコミカルなReact＋SVGアニメーションを第一候補とし、既存演出が意味に合わなければ新規実装します。CLIの自動正規表現検出はこの判断の代わりにはなりません。制作中のシーン単位承認は不要です。

Windowsでは2リポジトリを兄弟フォルダに配置して、**PowerShellまたはコマンドプロンプトから `./start-claude.cmd` を起動**することを推奨します。PowerShellのスクリプト実行制限に依存せず、仕様側の `CLAUDE.md` も読み込み対象にします。起動時には仕様リポジトリの存在・指示ファイルの空判定・Claude Code CLIの有無を確認し、オプションをそのままClaudeに渡します。

```powershell
cd "$HOME\\Documents\\GitHub\\ai-video-factory"
.\\start-claude.cmd --permission-mode plan
```

従来の `./start-claude.ps1` も残していますが、Windows PowerShellでは実行ポリシーによってブロックされることがあります。**実行ポリシーを変更してからCMDへフォールバックする方式ではなく、最初からCMDを入口にして二重起動を防止します。** 企業ポリシーによってはCMD自体やClaude Codeの実行が制限される場合があります。

仕様を最後まで読むことや、コードの追加・検証はClaude Code側の仕事です。起動後は `/context all` で指示ファイルを確認できます。ローカルの未コミット資産はGitHubに自動同期されません。

## 必要なもの

- Windows 10/11(macOS / Linux は未検証)
- Node.js 24 以降(開発は 26.13.1)
- VOICEVOX 本体(下記)
- 空き容量 約2GB
- FFmpeg と描画用ブラウザの追加インストールは不要(Remotion 同梱版と、初回描画時の自動ダウンロードを使います)

## セットアップ

```powershell
npm ci
```

### VOICEVOX

[VOICEVOX](https://voicevox.hiroshiba.jp/) をインストールします。起動中はエディターのエンジン(ポート 50021)に接続します。
停止している場合は `tts.engineDir` のエンジンを自動で起動します。エンジンの場所がインストール方法で違うときは `config\local.json` に書きます。

```json
{ "tts": { "engineDir": "%APPDATA%/voicevox/vvpp-engines/VOICEVOX_Engine+..." } }
```

声は `config\default.json` の指定(青山龍星・ノーマル、音高 -0.10、抑揚 1.19、音量 1.31、間 1.00、開始・終了無音 0.10秒)を、
長尺と Shorts の両方に使います。話速は基準が 0.80 で、台本のシーンに `pace` を書くと `tts.pace` の値(reflective 0.83 / normal 0.88 / brisk 0.91)になります。話者IDはエンジンの一覧から名前で確定し、見つからない場合は別の声に切り替えずに停止します。
自動で起動したエンジンは終了しません(止める場合はタスクマネージャーで `run.exe` を終了)。

### 確認

```powershell
npm run doctor
```

## まずサンプルを作る(無料・約3分)

```powershell
npm run generate -- --term "ブラック・スワン" --sample
```

`output\black-swan\` に `long.mp4`(約80秒)、`short-01.mp4`、`short-02.mp4`、`thumbnail.png`、`qa-report.md` などができます。
サンプルは動作確認用で、画面に「サンプル」と表示され、承認(公開)はできません。
所要時間の目安は、描画が動画の長さとほぼ同じです(i7-13700F で 11分の動画が全工程約13分)。

エンジンを入れる前に試すときは `--tts mock`(信号音の仮音声)を付けます。

## BGMライブラリ

章ごとのBGMは `assets\bgm\library.json` に載せた曲だけを使います。曲ごとに作者・入手元・ライセンス・確認した根拠・ファイルのハッシュを記録し、
使えるのは CC0 / パブリックドメイン / CC BY / 自作です。音声ファイル自体は Git の管理対象外です。
`scripts\<動画名>.music.json` の無い動画は、これまでどおり本ソフトウェアが合成する環境音を使います。
CC BY の曲を使った動画は、`description-sources.md` のクレジットを概要欄に載せてください。

## 普段の流れ

```powershell
npm run topics                                   # 候補を見る(--collect で追加収集)
npm run generate -- --term "デッド・キャット・バウンス" --dry-run   # 計画と概算費用
npm run generate -- --term "デッド・キャット・バウンス"             # 制作
# output\dead-cat-bounce\qa-report.md と動画を確認
npm run qa -- --term "デッド・キャット・バウンス"
npm run approve -- --term "デッド・キャット・バウンス" --yes
npm run upload -- --term "デッド・キャット・バウンス" --dry-run
```

### 台本の作り方: 手動モード(既定・API費用なし)

1. `generate` を実行すると `output\<slug>\llm\dossier.prompt.md` ができて停止します(終了コード 2)。
2. その内容を Claude(Claude Code や claude.ai など)に渡し、返ってきた JSON を同じフォルダの `dossier.response.json` に保存します。
3. 同じコマンドを再実行します。長尺台本、Shorts台本も同じ手順です。

Claude Code に任せる場合の例: 「`output/<slug>/llm/dossier.prompt.md` を読んで、指示どおりの JSON を `dossier.response.json` に保存して」。

### Claude API を使う(有料)

Claude Code のサブスクリプションとは別の課金です。

```powershell
Copy-Item .env.example .env      # ANTHROPIC_API_KEY を記入
npm run generate -- --term "..." --llm anthropic --dry-run
npm run generate -- --term "..." --llm anthropic --approve-paid
```

`--research claude-web` で Web 検索を追加できます。承認と予算の仕組みは [docs/cost-management.md](docs/cost-management.md)。

> **注意**: Claude API 経由の経路は偽クライアントによるテストのみで、実際の API 呼び出しは一度も行っていません。
> 初回は予算を小さくして確認してください。

### 出典を増やす

長尺には Wikipedia だけでは足りません。一次資料や事典の URL を追加します。

```powershell
npm run research -- --term "..." --url https://... --url https://...
npm run research -- --term "..." --force        # 調査資料を作り直す
```

JavaScript で本文を表示するページと PDF は取得できません。

## コマンド

| コマンド | 内容 |
|---|---|
| `topics` | 候補一覧。`--collect [--category 名]`, `--field 金融` |
| `research` | 出典取得と調査資料。`--url`, `--force` |
| `script` | 台本。`--only long\|shorts`, `--force` |
| `factcheck` | 事実確認レポート |
| `audio` | ナレーション。`--variant`, `--force` |
| `assets` | 画像素材。`--force`(次の候補に差し替え), `--offline` |
| `render` | 動画・サムネイル・メタデータ。`--variant`, `--force` |
| `generate` | 一括実行。`--term` 複数指定 / `--queue file.txt`, `--sample`, `--variant`, `--dry-run` |
| `regenerate` | `--scene 3 [--variant short-01] [--only audio,image,render,script] [--instruction "..."]` |
| `qa` | 品質チェックとコンタクトシート |
| `review` | 作り直し前後の比較(`--before <slug>`)。両方で `qa` が必要。比較クリップの対象は `output\<slug>\review-targets.json` でビートIDを指定 |
| `thumbnail` | サムネイルのA/B 2案と比較シートだけを作る。文言は `scripts\thumbnails.json`、画像の型は `config\thumbnail-styles.json` |
| `thumbnail-result` | YouTubeで確認した結果を記録(`--winner A\|B\|inconclusive --metric <指標>`) |
| `benchmark` | CPUとGPUを同じ入力で比べ、このPCの方式を `config\machine.json` に保存(長尺の音声ができた制作データが必要。約40分) |
| `approve` | 承認の記録(`--yes`)、公開済みの記録(`--published`) |
| `upload` | 投稿内容の書き出し(`--dry-run`、`--publish-at`) |
| `cost` | 利用量と推定費用 |
| `status` | 制作状態 |
| `voices` | 全話者の試聴ファイルを作成 |
| `doctor` | 環境確認 |

`npm run <コマンド> -- <オプション>` の形で実行します。

## 修正と部分再生成

- **台本**: `output\<slug>\scripts\*.json` を編集します(`long-script.md` は閲覧用で、上書きされます)。
  その後 `generate` を再実行すると、変更した文の音声と、影響するシーンの映像だけを作り直します。
- **読み間違い**: `config\pronunciation.json` に追加するか、文に `"reading"` を指定します。
- **長尺の画面**: `output\<slug>\scripts\long.beats.json` で、シーンを意味の区切り(ビート)に分けて図解を指定します
  (書式は [src/domain/beats.ts](src/domain/beats.ts))。要素の `on` に語りの言葉を書くと、その言葉に合わせて現れます。
  ファイルがなければ台本の `visual` を使います。確認結果は `qa-report.md`、時刻つきの計画は `visual-plan.json` に出ます。
- **画像**: `visual.commonsFile` で Commons のファイルを指定するか、
  `output\<slug>\images\manual\<variant>-<sceneId>.png` と権利情報の `.json` を置きます(書式は [docs/architecture.md](docs/architecture.md))。
- **1シーンだけ**: `npm run regenerate -- --term "..." --scene 3`

## 出力

```
output/<slug>/
  research.md  dossier.json  sources.json  sources/
  long-script.md  shorts/short-0N.md  scripts/*.json
  factcheck.md  qa-report.md  qa-report.json
  audio/<variant>/  (文ごとのWAV, mix.wav, timeline.json, subtitles.srt)
  images/  (assets.json に権利情報)
  metadata.json  thumbnail.png  cost-report.json
  thumbnail-casual.png  thumbnail-formal.png  thumbnail-comparison.png  thumbnail-experiment.json
  benchmark-report.json  (benchmark を実行した場合)
  long.mp4  short-0N.mp4  contact-sheet*.png
```

## 環境変数

| 名前 | 用途 |
|---|---|
| `ANTHROPIC_API_KEY` | 有料の Claude API を使う場合のみ |
| `FFMPEG_PATH` / `FFPROBE_PATH` | 同梱版以外を使う場合 |

設定は `config\default.json`。個人の上書きは `config\local.json` に同じ形で書きます。
PCごとの処理方式は `benchmark` が `config\machine.json`(Git管理外)に保存し、削除するとCPUの既定に戻ります。
優先順は default → machine → local です。GPUを使っても画質は上がりません。音声合成のGPU指定は、このソフトがエンジンを起動する場合だけ効きます。

## テスト

```powershell
npm run typecheck
npm test              # 単体・結合テスト(課金なし)
npm run test:render   # 実際に描画するテスト
```

## トラブルシューティング

| 症状 | 対処 |
|---|---|
| `VOICEVOX エンジンに接続できません` | 展開先と `tts.engineDir` を確認。ポートは 50021 |
| `node` が見つからない | Node.js を入れた後、ターミナルを開き直す |
| 権限エラーで書き込めない | プロジェクトが `C:\Windows\System32` 配下にあると管理者権限が必要です。`C:\Users\<名前>\` 配下へ移して `npm ci` |
| 初回描画で停止して見える | 描画用ブラウザ(約130MB)をダウンロード中です |
| `台本が音声生成後に変更されています` | `npm run audio` か `generate` を再実行 |
| 事実確認エラーで止まる | `factcheck.md` を見て台本か出典を修正。確認用に続けるなら `--allow-unverified`(公開不可) |
| 素材が版画風イラストになる | `images\assets.json` の `notes` に除外理由があります |
| `別のプロセスが実行中です` | 同じ用語の実行が終わるのを待つ |
| 描画が重い・メモリ不足 | `config\local.json` で `video.concurrency` を小さくする |

## ライセンスと利用条件(2026-11-25 確認)

公開前に各公式ページで最新の条件を確認してください。

| 対象 | 条件の要点 |
|---|---|
| [Remotion](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md) 4.0.547 | 個人と従業員3人以下の営利組織は無料。それを超えると有料ライセンス。5.0 で条件が変わる予定 |
| [VOICEVOX:青山龍星](https://www.virvoxproject.com/voicevoxの利用規約) | 個人は「VOICEVOX:青山龍星」のクレジット表記で商用・非商用利用可。**企業が携わる利用は事前確認が必要**(2026-11-26、エンジン同梱の利用条件で確認) |
| Remotion 同梱 FFmpeg | GPL 構成のビルド。本ソフトは再配布しません |
| Noto Sans/Serif JP (@fontsource) | SIL Open Font License 1.1 |
| @anthropic-ai/sdk / TypeScript | Apache-2.0 |
| React / Zod / tsx / Vitest | MIT |
| Wikimedia Commons の素材 | ファイルごと。PD・CC0・CC BY のみ使用(設定で BY-SA を許可可能) |
| Wikipedia の本文 | CC BY-SA 4.0。出典として参照し、台本に長文を転載しないこと。`samples/` の抜粋も同じ条件です |

別の話者に切り替える場合は、話者ごとに条件が異なるので確認してください。

## ドキュメント

- [要件](docs/requirements.md)
- [アーキテクチャ](docs/architecture.md)
- [実装計画と残課題](docs/implementation-plan.md)
- [制作方針](docs/content-guidelines.md)
- [費用管理](docs/cost-management.md)
