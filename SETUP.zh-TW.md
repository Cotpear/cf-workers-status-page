# Cotpear 狀態頁設定說明

本專案使用 [UptimeFlare](https://github.com/lyc8503/UptimeFlare)。推送到 `main` 時，Cloudflare 會自動建置並部署，不使用 GitHub Actions。

| Cloudflare 資源 | 用途 |
| --- | --- |
| Worker `uptimeflare_worker` | 每分鐘檢查網站、寄通知信，設定在 `worker/wrangler.production.toml` |
| Pages `uptimeflare` | 狀態頁 |
| D1 `uptimeflare_d1` | 檢查紀錄 |

## SMTP 通知信

在 Cloudflare 的 Workers & Pages → `uptimeflare_worker` → Settings → Variables and Secrets 設定。`SMTP_PASSWORD` 的類型必須選 Secret。儲存後立即生效，之後部署也會保留。

`SMTP_HOST` 與 `SMTP_USERNAME` 寫在 `worker/wrangler.production.toml`，要改請改該檔案，否則部署時會被蓋回去。`SMTP_TO` 是個人信箱，而這個 repo 是公開的，所以只設定在 Cloudflare。

| 名稱 | 必填 | 說明 |
| --- | --- | --- |
| `SMTP_HOST` | ✓ | SMTP 主機 |
| `SMTP_PORT` | | 預設 `465`（TLS）；其他連接埠（如 `587`）使用 STARTTLS。Cloudflare 不允許 `25` |
| `SMTP_USERNAME` | ✓ | SMTP 帳號 |
| `SMTP_PASSWORD` | ✓ | SMTP 密碼 |
| `SMTP_FROM` | | 寄件地址，預設與 `SMTP_USERNAME` 相同 |
| `SMTP_TO` | ✓ | 收件地址，多個以逗號分隔 |

必填項目沒有填齊時不會寄信，監控仍會照常運作。寄信結果可在該 Worker 的 Logs 查看。

## 修改監控項目

編輯 `uptime.config.ts` 的 `sites`。每個網站會從 `regions` 列出的每個地區各檢查一次（每分鐘），連續故障 2 分鐘才會寄信，恢復時會再寄一封。

## 更新 UptimeFlare

在 Actions 執行「Upstream Sync」。本專案自訂的檔案會保留，清單在 `.github/workflows/sync.yaml`。
