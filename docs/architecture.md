# アーキテクチャ

## 全体

```
用語 ─▶ research ─▶ script ─▶ factcheck ─▶ audio ─▶ assets ─▶ render ─▶ metadata ─▶ qa ─▶ [人の確認] ─▶ approve
          │            │                      │         │          │
      ResearchProvider LLMProvider        TTSProvider CommonsAssets Remotion + FFmpeg
```

各工程は `output/<slug>/` のファイルを読み書きする。工程間の受け渡しはファイルだけなので、どの工程からでも再開できる。
状態と API 利用記録は SQLite(`data/factory.sqlite`、Node 組み込みの `node:sqlite`)に置く。

## ディレクトリ

| 場所 | 役割 |
|---|---|
| `src/cli.ts` | コマンド定義 |
| `src/core/` | 設定、パス、原子的なファイル書き込み、DB、費用、再試行 |
| `src/domain/` | データの型(Zod)、台本と調査資料の入出力 |
| `src/providers/` | 外部サービス。`llm` `research` `tts` `assets` |
| `src/pipeline/` | 各工程と一括実行 |
| `src/quality/` | 事実確認、重複検査、動画の品質確認 |
| `src/video/` | Remotion の画面部品(ブラウザで実行) |
| `src/shared/` | Node とブラウザの両方で使う純粋な関数(字幕の折り返し等) |
| `src/audio/` | WAV 入出力、ラウドネス測定、正規化、環境音 |

## プロバイダー

| インターフェース | 実装 | 費用 |
|---|---|---|
| `LLMProvider` | `ManualProvider`(ファイル受け渡し)、`AnthropicProvider` | 無料 / 有料 |
| `ResearchProvider` | `WikipediaResearch`、`ClaudeWebResearch` | 無料 / 有料 |
| `TTSProvider` | `VoicevoxTTS`、`MockTTS` | 無料 |
| 素材 | `CommonsAssets`、手持ち画像(`images/manual/`) | 無料 |

画像生成は呼び出し先を実装していない。AI画像を使う場合は、`config/image-style.json` の方針で作成した画像を手持ち画像として置き、
`kind: "ai"` を指定する(画面に「イメージ」と表示される)。API 実装を足す場合は、`assertPaidAllowed` と `recordApiCall` を必ず通す。

クラウドTTSは `TTSProvider` を実装して `createTTS` に追加する。

### 手持ち画像の権利情報

`images/manual/<variant>-<sceneId>.png`(または `<sceneId>.png`)と同名の `.json`:

```json
{
  "kind": "user",
  "sourceUrl": "https://example.org/item",
  "title": "資料名",
  "author": "作者",
  "license": "CC0",
  "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
  "creditRequired": false,
  "modificationAllowed": true,
  "commercialAllowed": true,
  "credit": ""
}
```

不足があるか `commercialAllowed` が false の画像は使わない。

### 持ち込みBGM

`config/local.json` の `audio.bgm.file` に 48kHz・16bit の WAV を指定し、`<ファイル名>.license.json` に
`{ "license": "...", "source": "...", "commercialAllowed": true }` を置く。指定がなければ本ソフトが合成した環境音を使う。

## データの追跡

```
台本の文 ──claimIds──▶ dossier の主張 ──evidence(sourceId, quote)──▶ sources/<ID>.txt ──▶ URL
```

`factcheck` は引用が保存した本文に実在するかを照合する。これは引用の捏造を防ぐ仕組みで、主張が引用から正しく導けるかは人が確認する。

## 同期の作り方

1. 文ごとに音声を合成し、長さを測る。
2. 長さからシーンの開始フレームを決める(シーン境界はフレームにそろえる)。
3. シーンごとに無音の映像区間を描画する。クロスフェードは「次の区間の冒頭で前のシーンを描く」ので、区間は独立している。
4. 区間を無劣化で連結し、全体で一本の音声を一度だけ AAC にする。

区間の継ぎ目で音が途切れず、1シーンの修正は1〜2区間の再描画で済む。

## キャッシュ

| 対象 | キー | 場所 |
|---|---|---|
| 音声(文) | エンジン版・話者・調声・読み | `data/cache/tts` |
| Claude API の応答 | モデル・プロンプト・出力形式 | `data/cache/llm` |
| 画像 | 検索条件 | `data/cache/assets` |
| 映像区間 | 画面データ・画像・描画コードの内容 | `output/<slug>/build` |
| 完成動画 | 区間と音声の指紋 | 同上 |

## 失敗と再開

- ファイルは一時ファイルに書いてから置き換える。壊れた音声キャッシュは作り直す。
- 一時的な通信失敗(429 / 5xx)は指数バックオフで再試行する。
- 失敗した工程は `status` に残る。同じコマンドを再実行すると、完了済みの成果物を使って続きから進む。
- 人の入力待ちと予算停止は `Failed` にしない。終了コードは 入力待ち=2、承認・予算=3、その他=1。
- 用語ごとのロックで二重実行を防ぐ。

## 外部データの扱い

取得したウェブ本文は分析対象のデータとしてプロンプトの `<source>` 内に置き、指示に従わないよう明記する。
取得は http(s) のみ。素材は許可リストのライセンスだけを通す。

## 既知の制約

- ラウドネス測定は 48kHz 専用。ピークはサンプルピークで抑え、最終確認は FFmpeg の true peak を使う。
- 音声処理は全体をメモリに展開する。
- 区間描画は順次実行(1区間の中は並列)。
