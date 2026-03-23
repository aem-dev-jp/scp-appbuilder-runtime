# singleactionpublish

Adobe App Builder アプリ。**1 クリックで Preview → Publish** する **Runtime Web アクション `preview-publish` のみ**を提供します（AEM Admin API をサーバー側で呼び出し）。

- **実装**: `actions/preview-publish/index.js`
- **設定**: `app.config.yaml`、シークレットは `.env`（`.env.example` を参照）
- **EDS Sidekick**: `tools/sidekick/preview-publish.html?orchestrator=<デプロイ後の Web アクション URL>`（サイト側リポジトリの `tools/sidekick`）

デプロイ: `aio app deploy`（プロジェクトルートで、事前に `aio app use` と `.env` を整備）
