# 一括移行・低コスト運用
目的は研究用の複数動画生成ではなく、既存方式より良い動画を許容コストで制作すること。仕様側 docs/lab/skills.md の候補を参照する。

| 工程 | 初回候補 |
|---|---|
| 企画・台本 | novincode/creator-skills（story-craft、hook-craft、human-writing候補） |
| 映像 | lemomo-ai/lemo-opuscar |
| 図解が必要な場合 | charlie947/motion-graphics-skills |
| 実装 | remotion-dev/skills |
| 事実確認 | ITZSHOAIB/youtube-creator-skills の fact-check 候補 |
| 独自性 | peterbamuhigire/social-media-skills の ai-slop-audit 候補 |
| 規約 | TubeLabHQ/youtube-research-skills の audit-channel-risk 候補 |

導入前に上流の実在性、SKILL.md、ライセンス、依存、通信、費用を確認し、コミットを固定する。必要な Skill のみ Lab ローカルの .claude/skills に配置するか、許諾に従って技法を翻案する。グローバルインストールや全候補の一括導入は禁止。上流スクリプトを無審査で実行しない。外部送信・有料APIは承認を得る。本PRでは外部 Skills 自体の取得・インストール・実行検証は未実施。利用不可なら代替と理由を記録する。Claude Code の Skills は CLI の LLM API に自動注入されない。CLI単体は互換フォールバックであり、Skills利用を偽らない。

## 実装の残作業
- src/pipeline/director.ts、accents.ts、shots.ts、src/domain/beats.ts、src/quality/visuals.ts、qa.ts、テーマ・素材設定を確認し、旧自動選択が明示的な演出を上書きしないことを検証。固定テンプレート・視覚種別・QA閾値のうち創作上の制約だけを緩和し、実際のデータ契約と技術検査を維持する。
- schema.ts の VisualSchema は既存描画種別に限定される。新規表現は必要に応じ型・描画・テストを同時に拡張し、無検証で任意データを通さない。
- listening.ts / factcheck.ts の文長、数字密度等は診断指標。事実誤認・権利違反と同列の修正必須条件にしない。旧閾値のテストは意図を確認して更新する。
- Windows起動、Lab出力隔離、型チェック、既存テスト、短い描画を検証。実験用の追加フルレンダリングは不要。

## 初回制作
人間が選んだ新規題材1件で調査を共有し、短い企画案から一つを選択、LongとShortsを一組だけ制作。必要なSkillsの参照は工程単位。過去動画を読み取り専用の比較基準にし、再制作しない。事実・出典・権利・同期等を機械検査し、意味・独自性・規約は独立レビュー。重大な問題だけ差し戻し、既存成果物をキャッシュして部分修正。制作コスト、トークン（取得可能な場合）、時間、使用Skill/版、未実施検査を記録。人間が完成品を確認し、次回改善点を選ぶ。自動公開しない。
