# 絵本(storybook)素材パイプライン — セットアップと運用

仕様: 仕様 Lab `docs/lab/pop-up-storybook-background-assets.md`(PR #4)。画風は 2026-12-15 の方針変更により
「既存 SVG キャラクター基準のシンプルな切り絵」(スタイル ID `svg-cutpaper-v2`)。

## 構成
| 層 | 実装 | 備考 |
|---|---|---|
| 人物 | `src/video/storybook/v2/folk.tsx` | 既存 `Person` に衣装を重ねる。AI 生成しない |
| 舞台 | `src/video/storybook/v2/popup.tsx`, `sets.tsx` | コードで描く本 + 紙片を奥行き別に立てる。視差カメラ |
| 紙片 | ComfyUI(Z-Image Turbo)で生成 → BiRefNet で切り抜き | 外部アセット領域 `objects/<id>/cutout.png` |
| 場面 | `src/video/storybook/scenes/*.tsx` | beat 種別 `storybook`(`src/domain/storybook.ts`) |

## 環境ごとの設定(Git 管理外)
- `config/local.json`:
  ```json
  { "storybook": { "assetRoot": "<アセット領域>/assets" },
    "tts": { "engineDir": "<VOICEVOX エンジンのフォルダ>" } }
  ```
  環境変数 `AVF_ASSET_ROOT` があればそちらを優先。パスはコードに書かない。
- `tools/asset-factory/config.local.json`:
  ```json
  { "AVF_ROOT": "<作業ルート>", "COMFYUI_URL": "http://127.0.0.1:8188" }
  ```
  環境変数 `AVF_ROOT` / `COMFYUI_URL` / `COMFYUI_OUTPUT` / `COMFYUI_INPUT` でも指定できる。

## ComfyUI
- 既存の ComfyUI(Desktop 版でも可)をそのまま使う。追加カスタムノードは不要(コアの Z-Image、MiniMax H3、RemoveBackground を使用)。
- 必要なモデル: `z_image_turbo_bf16`, `qwen_3_4b`, `ae`(画像)、`background_removal/birefnet.safetensors`(切り抜き、Comfy-Org/BiRefNet, MIT)。MiniMax H3 は任意。
- `api_` で始まるテンプレート・`Bria*` 等の API ノードは有料なので使わない。

## 作業ルートの推奨構成
```
<AVF_ROOT>/assets/{style,backgrounds,characters,objects,effects,audio}  採用素材(metadata.json 付き)
<AVF_ROOT>/experiments/<exp-id>/{candidates,rejected,previews,workflows,results}  実験単位で削除可
<AVF_ROOT>/projects/<slug>/  制作データ(ATVF_WORKDIR=projects/<slug>/render)
<AVF_ROOT>/output/<slug>/{long,shorts,thumbnails}
<AVF_ROOT>/{workflows,cache,temp,logs,archive}
```

## 使い方
```bash
cd tools/asset-factory
python avf.py status
python avf.py image   --exp exp-xxx --name fp_bakery --style-prompt <assets/style/base-prompt.txt> --prompt "Object: ..." --count 2 --width 1024 --height 1024
python avf.py cutout  --exp exp-xxx fp_bakery_s11001
python avf.py promote --exp exp-xxx --kind objects --asset-id fp_bakery --candidate fp_bakery_s11001_cut --role cutout --rights '{...}' --quality "..."
python avf.py reject  --exp exp-xxx --reason "..." fp_bakery_s11002
python avf.py video   --exp exp-xxx --name ... --first <png> --loop --anchor-mid   # MiniMax H3(ローカル)
python avf.py index                     # assets/index.json を作り直す
python avf.py cleanup                   # 削除可能な一覧(既定は Dry Run)
python avf.py cleanup --delete experiments/exp-xxx --yes
```
- `promote` は候補を移動(複製しない)し、生成条件・seed・ワークフロー・品質メモ・権利を `metadata.json` に記録する。
- プロジェクトが実験フォルダを参照する場合は `projects/<slug>/metadata/dependencies.json` の `experiments` に書く(`cleanup` は削除を拒否する)。

## 映像の確認
```bash
ATVF_WORKDIR=<...>/render AVF_ASSET_ROOT=<...>/assets npx tsx tools/storybook/check-design.ts <slug>   # 映像設計の構造
STILLS_GL=swangle npx tsx tools/storybook/stills.ts <slug> long <outDir> [sceneId...]                    # 動作ごとの静止画
npx tsx tools/storybook/style-test.ts <piecesDir> <outDir>                                               # 画風の合成テスト
```
描画では素材は `public/avf/` へ配られる(同じドライブならハードリンク)。素材の差し替えは描画キャッシュのキーに含まれる。
