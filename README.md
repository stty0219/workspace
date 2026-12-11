# Workspace 聊天

兩人使用的聊天網頁（PWA），原生 HTML / CSS / JavaScript，不需要 build，後端使用 Firebase（Spark 免費方案）。詳細規格見 [SPEC.md](SPEC.md)。

## 檔案

| 檔案 | 用途 |
|---|---|
| `index.html` | 頁面結構 |
| `style.css` | 樣式（含深色模式） |
| `app.js` | 主程式（ES module） |
| `config.js` | Firebase 網頁設定、兩個成員的 UID |
| `sw.js` | Service worker：network-first 快取、通知點擊 |
| `manifest.webmanifest`、`icons/` | PWA 安裝設定與圖示 |
| `firestore.rules` | Firestore 存取規則 |

## 使用說明

- **通知**：登入後點右上角「開啟通知」。視窗不在前景時收到訊息會跳通知，分頁標題顯示未讀數。程式要開著（可最小化）才收得到。
- **浮動視窗**：右上角的子母畫面按鈕會把對話開成永遠置頂的小視窗，關掉小視窗就回到主畫面。僅支援電腦版 Chrome / Edge。
- **暱稱**：第一次登入會請你取暱稱，之後點右上角自己的頭像可修改。
- **安裝成 App**：Chrome / Edge 網址列右側的安裝圖示。

## 設定

1. 在 Firebase 主控台建立專案，啟用 Authentication 的「電子郵件/密碼」登入，並手動建立兩個帳號。
2. 把專案設定中的網頁應用程式設定貼進 `config.js` 的 `firebaseConfig`（這些值本來就會公開，不是密碼）。
3. 在 Firestore 建立資料庫，把兩個帳號的 UID 填進 `config.js` 的 `memberUids` 和 `firestore.rules`，再把規則貼到 Firestore 的「規則」頁發佈。
4. 部署到 GitHub Pages 後，到 Authentication → 設定 → 授權網域，加入 `<帳號>.github.io`。

> 不要把密碼、服務帳戶金鑰、Email 提交到 repository。

## 本機測試

需要 Node.js：

```
npx http-server -p 8000 -c-1
```

開啟 `http://localhost:8000`。直接雙擊 HTML 檔無法使用模組。
