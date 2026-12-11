// Firebase 網頁設定：這些值本來就會出現在前端，不是密碼。
// 第 2 階段從 Firebase 主控台 → 專案設定 → 一般 → 網頁應用程式 複製貼上。
export const firebaseConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: ''
};

// UID → 顯示名稱。只放暱稱，不放本名或 Email。
// UID 需與 firestore.rules 的 isMember() 一致。
export const members = {
  'nWHeYQAMqFNmkBcFQys5zxV5KtV2': '暱稱A',
  'uaNybBcwX4ZvsehMd5NFooJglWN2': '暱稱B'
};
