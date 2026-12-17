# 開發及測試

此版本把收銀介面、報表、商品資料及交易 API 整理為可獨立部署的 React、Vite 及 Cloudflare Worker 專案。正式網站採用相同的業務程式與 D1 結構。GitHub Pages 的 docs/index.html 將使用者轉至正式網站。只修改 GitHub 檔案不會改動正式系統或資料庫。

## 本機啟動

使用 Node.js 22.13 或更新版本及 Python 3。先解壓商品圖庫及安裝依賴。

```sh
python3 -m zipfile -e market-images.zip public
npm install
npm test
npm run db:local
```

在本機建立不提交的 .dev.vars 檔案。以三個獨立的隨機值設定 MARKET_SIGN（至少 32 個隨機位元組轉成十六進制）、STAFF_PIN（8 位數字）及 ADMIN_PIN（10 位數字）。以字串儲存密碼，切勿使用 VITE_ 前綴。然後執行 npm run dev。

## 獨立部署

以 Wrangler 建立新的 D1 資料庫，將 wrangler.jsonc 的 database_id 改為新資料庫的識別碼。只對空白資料庫執行一次 schema.sql，保留既有實例的所有紀錄。透過 Worker 的秘密設定分別設定上述三個密鑰。建置後，使用自己的 Cloudflare 帳戶部署。不要把密鑰、交易匯出檔或本機資料庫上載到 GitHub。

## 交易與庫存

- products.json 的 initial 為開市數量。售價及圖片對應價目表，A14 分為 A14-C 及 A14-S。Google 試算表只用作開市快照。活動期間不應改動基準數量、貨號或價格。
- 每次按下商品即送出一筆交易。前景頁面每 750 毫秒索取最新異動，網絡延遲會影響其他裝置見到變更的時間。網絡中斷時暫停收銀，未獲回應的交易以原有識別碼核對。
- 同一次寫入檢查存量及扣貨，唯一的交易識別碼阻止重複扣貨。每宗原交易最多撤銷一次，撤銷和試用紀錄保留。售罄時間以全場首宗有效銷售起計，包含休市時段。
- 收銀碼可處理本機交易。管理碼可檢視全場、撤銷其他收銀台的交易及匯出 CSV。所有時刻均以香港時間顯示。毋須收集學生資料。
