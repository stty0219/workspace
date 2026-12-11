# 專案說明
兩人聊天網頁（Teams 風格 PWA）。規格見 `SPEC.md`，動手前先讀。

## 目前狀態
`index.html` 是單一檔案原型：畫面已確認，資料與登入是假的。`firestore.rules` 已寫好，UID 待填。

## 工作方式
- 用繁體中文回答。
- 有新想法或改動時，先說明做法、等我確認再實作；我說「直接做」或「開始做」才動手。
- 專有名詞和縮寫第一次出現時要解釋。
- 每個階段完成後，用 10 行以內說明：改了什麼、為什麼、我怎麼驗證。不要寫長篇紀錄。

## 技術限制
- 原生 HTML/CSS/JS，不用框架與打包工具。
- Firebase 用官方 CDN 的 ES module（瀏覽器原生模組）版本，版本號固定。
- 只用 Spark 免費方案，需要付費的功能先問我。
- 路徑一律相對路徑。
- 訊息內容只用 `textContent`。
- repository 是公開的：不可提交密碼、金鑰、Email、本名。

## 開發順序（一次做一階段，驗證後再下一步）
1. 拆檔：`index.html` → `style.css`、`app.js`、`config.js`
2. 接 Firebase Authentication
3. 接 Firestore：即時訊息、分頁載入、本機快取
4. PWA：manifest、service worker（採 network-first，先抓網路版，避免改版後看到舊畫面）、圖示
5. 瀏覽器通知與未讀數
6. 部署到 GitHub Pages，依 `SPEC.md` 驗收清單逐項檢查

## 本機測試
`npx http-server -p 8000 -c-1`（`-c-1` 關閉快取），開 `http://localhost:8000`（直接點開檔案無法使用模組與 service worker）。