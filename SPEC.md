# Workspace 聊天網站：規格

## 目標
兩個人使用的聊天網頁，外觀仿 Teams，名稱與圖示用自己的（不用 Microsoft 的名稱、商標、登入頁樣式）。

## 技術
| 項目 | 選擇 |
|---|---|
| 前端 | 原生 HTML / CSS / JavaScript，不用框架、不需 build（編譯打包） |
| 部署 | GitHub Pages（靜態網頁託管） |
| 登入 | Firebase Authentication（Email + 密碼） |
| 資料 | Cloud Firestore（雲端資料庫） |
| 方案 | Firebase Spark（免費）；不用 Cloud Storage、Cloud Functions |
| 形式 | PWA（Progressive Web App，可安裝成桌面應用程式的網頁），電腦畫面優先 |

`index.html` 是已確認畫面的原型（假資料、假登入），以它為基礎修改。

## 功能
1. **登入 / 登出**：沒有註冊畫面；帳號在 Firebase 主控台手動建立。登入狀態會保留。登入失敗顯示中文訊息。
2. **文字訊息**：即時收發；`Enter` 傳送、`Shift+Enter` 換行；中文輸入法選字時按 `Enter` 不可送出；上限 4000 字。
3. **圖片**：選檔或貼上，送出前預覽；壓縮成 JPEG 的 Base64（把檔案轉成文字的編碼）字串，上限 900,000 字元；點圖放大。
4. **歷史紀錄**：永久保留。先載入最新 50 則，往上捲再載入更早的。啟用 Firestore 本機快取，避免重複下載圖片。
5. **深色模式**：預設跟隨系統，可手動切換並記住。
6. **通知**：瀏覽器通知（見下節）。
7. **裝飾項目**：活動、行事曆、檔案、搜尋只保留外觀，不做功能。

不做：老闆鍵、假畫面、收回/編輯訊息、群組。

## 通知
- 登入後提供「開啟通知」按鈕，使用者點了才詢問權限。
- 視窗不在前景且收到對方新訊息時，透過 service worker（在背景替網頁處理快取與通知的程式）顯示通知；分頁標題顯示未讀數，回到視窗後歸零。
- 第一次載入的歷史訊息不通知。
- **限制**：程式要開著（可最小化）才收得到。完全關閉後的推播需要 Cloud Functions，要升級付費方案，本版不做。

## 資料結構
集合 `messages`，一則訊息一筆文件：

| 欄位 | 型別 | 說明 |
|---|---|---|
| uid | string | 傳送者的 UID（Firebase 帳號識別碼） |
| text | string | 文字，沒有就空字串 |
| img | string | `data:image/jpeg;base64,...`，沒有就空字串 |
| createdAt | timestamp | 一律用 `serverTimestamp()`（伺服器時間） |

集合 `profiles`，文件 ID 為 UID，欄位 `name`（string，1～20 字）：暱稱，各自登入後點右上角頭像設定；只能改自己的。`config.js` 只放兩個成員的 UID。

## 安全
- 存取控制靠 `firestore.rules`：只允許兩個指定 UID 讀取與新增，不可修改、刪除。
- `config.js` 裡的 Firebase 設定值本來就會公開，不是密碼。**服務帳戶金鑰、使用者密碼絕不可進 repository**。
- 訊息一律用 `textContent` 顯示，不用 `innerHTML`。

## 檔案
`index.html`、`style.css`、`app.js`、`config.js`、`sw.js`、`manifest.webmanifest`、`icons/`（192 與 512 px）、`firestore.rules`

GitHub Pages 的網址帶有 repository 名稱，所有路徑用相對路徑（`./`）。

## 驗收
- [ ] 兩個帳號在兩個瀏覽器可即時互傳文字與圖片
- [ ] 重新整理後紀錄還在，可往上載入
- [ ] 第三個帳號或未登入者讀不到任何資料
- [ ] 視窗最小化時收到通知
- [ ] 可安裝成 PWA
- [ ] 深色 / 淺色都正常