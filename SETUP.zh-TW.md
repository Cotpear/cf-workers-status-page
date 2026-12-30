# Cotpear 狀態頁設定說明

本專案使用 [UptimeFlare](https://github.com/lyc8503/UptimeFlare)。推送到 `main` 時，GitHub Actions 會自動部署到 Cloudflare。

## GitHub Secrets

位置：Settings → Secrets and variables → Actions

| 名稱 | 必填 | 說明 |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | ✓ | 以「Edit Cloudflare Workers」範本建立，再加上 Account → D1 → Edit 權限 |
| `CLOUDFLARE_ACCOUNT_ID` | ✓ | Cotpear 帳號的 Account ID。Token 能存取多個帳號時，不填可能會部署到別的帳號 |
| `SMTP_HOST` | ✓ | SMTP 主機 |
| `SMTP_PORT` | | 預設 `465`（TLS）；其他連接埠（如 `587`）使用 STARTTLS。Cloudflare 不允許 `25` |
| `SMTP_USERNAME` | ✓ | SMTP 帳號 |
| `SMTP_PASSWORD` | ✓ | SMTP 密碼 |
| `SMTP_FROM` | | 寄件地址，預設與 `SMTP_USERNAME` 相同 |
| `SMTP_TO` | ✓ | 收件地址，多個以逗號分隔 |

SMTP 的必填項目沒有填齊時不會寄信，監控仍會照常運作。修改 Secrets 後要重新執行部署才會生效。

## 修改監控項目

編輯 `uptime.config.ts` 的 `sites`。每個網站會從 `regions` 列出的每個地區各檢查一次（每分鐘），連續故障 2 分鐘才會寄信，恢復時會再寄一封。

## 更新 UptimeFlare

在 Actions 執行「Upstream Sync」。本專案自訂的檔案會保留，清單在 `.github/workflows/sync.yaml`；其中 `deploy.yml` 不會跟著更新，如果上游有修改，需要手動合併。
