// Firebase 網頁設定：這些值本來就會出現在前端，不是密碼。
// 來源：Firebase 主控台 → 專案設定 → 一般 → 你的應用程式
export const firebaseConfig = {
  apiKey: 'AIzaSyCKpyDCcmfWRwJG9UbvgwEFsB5Y_kL_3Xs',
  authDomain: 'workspace-97b47.firebaseapp.com',
  projectId: 'workspace-97b47',
  storageBucket: 'workspace-97b47.firebasestorage.app',
  messagingSenderId: '46150284807',
  appId: '1:46150284807:web:2c932c66aaa3e5ca795ca2'
};

// 兩個成員的 UID，需與 firestore.rules 的 isMember() 一致。暱稱由各自登入後設定。
export const memberUids = ['nWHeYQAMqFNmkBcFQys5zxV5KtV2', 'uaNybBcwX4ZvsehMd5NFooJglWN2'];
