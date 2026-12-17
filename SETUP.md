# 開發及部署

GitHub Pages 直接發布 main 分支的 `docs/`。React 收銀台向 Google Apps Script 提交交易，資料存於該指令碼專案私有的 Script Properties。網頁及同步服務均不需要使用者登入 Google。試算表只供建立開市庫存，交易不會回寫試算表。

## 設定 Google Apps Script

1. 建立獨立 Apps Script 專案，將 `MarketAPI.gs` 複製到專案。檢查 `INITIAL` 與 `products.json` 每款商品的 `id` 和 `initial` 完全相同。
2. 分別設定兩個隨機數字密碼供收銀和管理使用。以 UTF-8 處理文字，兩次輸出均用不含補位符號的 Base64URL。按 `api.ts` 的 `derive` 方法，以 PBKDF2-HMAC-SHA256、鹽值 `RS-Dollars-Market-2026-HK-v2`、225,000 次迭代及 32 位元組輸出，轉成 Base64URL 字串。再把 `rs-market-server-v2:` 加在字串開頭，對合併後的文字計算 SHA-256，並轉成 Base64URL。
3. 只在私有指令碼中，把兩個最終驗證值分別填入 `__STAFF_VERIFIER__` 及 `__ADMIN_VERIFIER__`。不要把密碼、中間值、驗證值或交易匯出檔提交到 GitHub。
4. 以擁有者身份執行，部署為任何人可存取的網頁應用程式。把部署網址（結尾為 `/exec`）填入 `docs/service.json` 的 `endpoint`。若更新現有市集，請在原指令碼專案更新部署，保留原有交易資料。

## 建置及發布前端

使用 Node.js 22.13 或更新版本，在專案根目錄執行以下指令。圖片來自 `docs/*.webp`，請先還原圖片再建立新版本。

```sh
npm install
npm run prepare:images
npm test
npm run build
```

將 `dist/` 內的檔案複製到 `docs/` 根層，將入口、帶版本的 JS、CSS 和圖片一併提交到 main。部署後，用兩部裝置在試用模式售出和撤銷同一件商品，確認庫存同步，並核對正式模式未受影響。

## 庫存及交易

- 銷售與撤銷由同一把指令碼鎖依次處理。每筆交易有唯一識別碼，重試時沿用原碼。試用與正式紀錄分開儲存。開市後切勿修改商品編號、單價及初始數量。
- 前景頁面定期索取新紀錄。本機即時暫計，最多三筆同時送出。只將伺服器確認的交易計入銷售分析。登入頁的「操作示範」使用內置例子，不讀寫帳簿。網絡中斷時暫停交貨，重連後先核對紀錄。收市後請以管理碼登入，匯出銷售及交易 CSV 留存。
- `route.ts`、`sales.ts`、`worker.ts`、`schema.sql` 和 Wrangler 設定保留作早期 Cloudflare Worker 與 D1 替代方案。現行 GitHub Pages 版本不使用該後端。
