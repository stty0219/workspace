# Workspace 聊天

兩人使用的聊天網頁（PWA），原生 HTML / CSS / JavaScript，不需要 build，後端使用 Firebase（Spark 免費方案）。詳細規格見 [SPEC.md](SPEC.md)。

## 檔案

| 檔案 | 用途 |
|---|---|
| `index.html` | 頁面結構 |
| `style.css` | 樣式（含深色模式） |
| `app.js` | 主程式（ES module） |
| `config.js` | Firebase 網頁設定、UID 與暱稱對照表 |
| `firestore.rules` | Firestore 存取規則 |

## 設定

1. 在 Firebase 主控台建立專案，啟用 Authentication 的「電子郵件/密碼」登入，並手動建立兩個帳號。
2. 把專案設定中的網頁應用程式設定貼進 `config.js` 的 `firebaseConfig`（這些值本來就會公開，不是密碼）。
3. 把兩個帳號的 UID 填進 `config.js` 的 `members`（只填暱稱）和 `firestore.rules`，再把規則發佈到 Firestore。

> 不要把密碼、服務帳戶金鑰、Email 提交到 repository。

## 本機測試

需要 Node.js：

```
npx http-server -p 8000 -c-1
```

開啟 `http://localhost:8000`。直接雙擊 HTML 檔無法使用模組。
