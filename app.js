import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, query, orderBy, limit, startAfter, onSnapshot, getDocs, addDoc, setDoc, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js';
import { firebaseConfig, memberUids } from './config.js';

let pipWin = null;  // 浮動視窗（Document Picture-in-Picture）
// 對話區搬進浮動視窗後，主文件找不到的元素改到浮動視窗裡找
const $ = s => document.querySelector(s) || (pipWin && pipWin.document.querySelector(s));
const PAGE = 50;          // 每次載入幾則
const MAX_TEXT = 4000;    // 與 firestore.rules 一致

let me = null, otherUid = '';
// 暱稱：存在 Firestore 的 profiles/{uid}，各自登入後設定
let names = {}, unsubProfiles = null, askedName = false;
const MAX_NAME = 20;
const nameOf = uid => names[uid] || (me && uid === me.uid ? '我' : '對方');
const initial = uid => [...nameOf(uid)][0];
let pending = null, job = 0;

// 訊息資料：id → { uid, text, img, at(Date), local(尚未寫入伺服器), node(畫面元素) }
const msgs = new Map();
let unsub = null, oldest = null, hasMore = false, olderLoaded = false, loadingOlder = false;
let stick = true;         // 是否黏在最底部（新訊息進來時自動捲到底）

function el(tag, cls, text){
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text; // 一律用 textContent，避免訊息被當成 HTML 執行
  return e;
}
const pad = n => String(n).padStart(2, '0');
const fmtTime = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
function fmtDay(d){
  const today = new Date(); today.setHours(0,0,0,0);
  const day = new Date(d); day.setHours(0,0,0,0);
  const diff = Math.round((today - day) / 86400000);
  if (diff === 0) return '今天';
  if (diff === 1) return '昨天';
  return (d.getFullYear() !== today.getFullYear() ? d.getFullYear() + '年' : '') + (d.getMonth()+1) + '月' + d.getDate() + '日';
}
function shortTime(d){ return fmtDay(d) === '今天' ? fmtTime(d) : (d.getMonth()+1) + '/' + d.getDate(); }
const sorted = () => [...msgs.values()].sort((a, b) => a.at - b.at);

function showLight(src){ $('#light img').src = src; $('#light').style.display = 'grid'; }

// 每則訊息只建立一次畫面元素，之後重排時重複使用（避免圖片重新解碼）
function nodeFor(m){
  if (m.node) return m.node;
  const mine = m.uid === me.uid;
  const row = el('div', 'msg' + (mine ? ' me' : ''));
  const body = el('div', 'body'), bubble = el('div', 'bubble');
  if (m.img){
    const i = el('img'); i.src = m.img; i.alt = '圖片';
    i.onload = () => { if (stick) scrollBottom(); };
    i.onclick = () => showLight(m.img);
    bubble.append(i);
  }
  if (m.text) bubble.append(m.text);
  m.info = el('div', 'info');
  body.append(m.info, bubble);
  row.append(el('span', 'av', initial(m.uid)), body);
  return m.node = row;
}
function scrollBottom(){ const box = $('#msgs'); box.scrollTop = box.scrollHeight; }

function renderList(){
  const list = $('#list'); list.replaceChildren();
  const all = sorted(), last = all[all.length - 1];
  const b = el('button', 'chat on');
  const meta = el('span', 'meta'), row = el('span', 'row');
  row.append(el('span', 'name', nameOf(otherUid)), el('small', '', last ? shortTime(last.at) : ''));
  const preview = last ? (last.uid === me.uid ? '你: ' : '') + (last.text || '[圖片]') : '尚無訊息';
  meta.append(row, el('small', 'preview', preview));
  b.append(el('span', 'av', initial(otherUid)), meta);
  b.onclick = () => $('#app').classList.add('open');
  list.append(b);
}

function render(mode){
  const box = $('#msgs');
  const prevH = box.scrollHeight, prevTop = box.scrollTop;
  const out = [];
  if (msgs.size && !hasMore) out.push(el('div', 'day', '— 對話開始 —'));
  let lastDay = '';
  for (const m of sorted()){
    const day = fmtDay(m.at);
    if (day !== lastDay){ out.push(el('div', 'day', day)); lastDay = day; }
    nodeFor(m);
    m.info.textContent = (m.uid === me.uid ? '' : nameOf(m.uid) + '  ') + fmtTime(m.at) + (m.local ? '  傳送中…' : '');
    out.push(m.node);
  }
  box.replaceChildren(...out);
  if (mode === 'older') box.scrollTop = prevTop + (box.scrollHeight - prevH); // 載入舊訊息時維持目前位置
  else if (stick) scrollBottom();
  renderList();
}

function put(ds){
  const d = ds.data({ serverTimestamps: 'estimate' }); // 伺服器時間尚未回來時，先用本機估計值
  const old = msgs.get(ds.id);
  const m = old || { uid: d.uid, text: d.text || '', img: d.img || '' };
  m.at = d.createdAt ? d.createdAt.toDate() : new Date();
  m.local = ds.metadata.hasPendingWrites;
  msgs.set(ds.id, m);
}

let db = null;
const messagesCol = () => collection(db, 'messages');

function startChat(){
  stick = true; olderLoaded = false; oldest = null; ready = false;
  const q = query(messagesCol(), orderBy('createdAt', 'desc'), limit(PAGE));
  unsub = onSnapshot(q, { includeMetadataChanges: true }, snap => {
    const changes = snap.docChanges({ includeMetadataChanges: true });
    for (const ch of changes){
      if (ch.type === 'removed'){
        const m = msgs.get(ch.doc.id);
        // 還沒載入更舊的頁面時，畫面就等於最新 50 則；被伺服器拒絕的本機訊息也要移除
        if (!olderLoaded || (m && m.local)) msgs.delete(ch.doc.id);
      } else put(ch.doc);
    }
    if (!olderLoaded){ oldest = snap.docs[snap.docs.length - 1] || null; hasMore = snap.size >= PAGE; }
    render();
    notifyNew(snap, changes);
  }, err => {
    $('#msgs').replaceChildren(el('div', 'day', '無法讀取訊息（' + err.code + '）'));
  });
}
function stopChat(){
  if (unsub) unsub();
  if (unsubProfiles) unsubProfiles();
  unsub = unsubProfiles = null; names = {}; askedName = false; msgs.clear(); oldest = null; hasMore = false;
  $('#msgs').replaceChildren(); $('#list').replaceChildren();
}
// ---------- 暱稱 ----------
function renderNames(){
  if (!me) return;
  $('#meAv').textContent = initial(me.uid);
  $('#headName').textContent = nameOf(otherUid);
  $('#headAv').textContent = initial(otherUid);
  for (const m of msgs.values()) m.node = null; // 頭像字要換，訊息元素重建
  render();
  updateUnread();
}
function watchProfiles(){
  unsubProfiles = onSnapshot(collection(db, 'profiles'), snap => {
    names = {};
    snap.forEach(d => { const n = d.data().name; if (typeof n === 'string' && n) names[d.id] = n; });
    renderNames();
    // 第一次登入還沒取暱稱：從伺服器確認過後，提示一次
    if (!snap.metadata.fromCache && !names[me.uid] && !askedName){ askedName = true; setTimeout(editName, 300); }
  }, err => console.warn('無法讀取暱稱', err));
}
async function editName(){
  if (!me) return;
  const input = prompt('你的暱稱（最多 ' + MAX_NAME + ' 字，對方會看到）', names[me.uid] || '');
  if (input === null) return;
  const name = input.trim();
  if (!name || [...name].length > MAX_NAME){ alert('暱稱需為 1～' + MAX_NAME + ' 字'); return; }
  try { await setDoc(doc(db, 'profiles', me.uid), { name }); }
  catch (err) { alert('暱稱儲存失敗（' + (err.code || err.message) + '）'); }
}
$('#meAv').onclick = editName;

// ---------- 通知與未讀數 ----------
// 第一次從伺服器拿到的資料是歷史訊息，不通知；之後新增的對方訊息才通知
let ready = false, unread = 0;
const TITLE = document.title, NOTE_TAG = 'workspace-msg';
const away = () => !(document.visibilityState === 'visible' && document.hasFocus())
  && !(pipWin && pipWin.document.hasFocus());

function notifyNew(snap, changes){
  if (!ready){ if (!snap.metadata.fromCache) ready = true; return; }
  for (const ch of changes){
    if (ch.type !== 'added' || ch.doc.metadata.hasPendingWrites) continue;
    const d = ch.doc.data();
    if (d.uid === me.uid || !away()) continue;
    unread++;
    showNote(d);
  }
  updateUnread();
}
async function showNote(d){
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const body = d.text ? d.text.slice(0, 120) : '[圖片]';
  const opt = { body, icon: './icons/icon-192.png', tag: NOTE_TAG, renotify: true };
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) await reg.showNotification(nameOf(otherUid), opt);
    else new Notification(nameOf(otherUid), opt);
  } catch (err) { console.warn('通知失敗', err); }
}
function updateUnread(){
  document.title = unread ? '(' + unread + ') ' + TITLE : TITLE;
  if (pipWin) pipWin.document.title = (unread ? '(' + unread + ') ' : '') + nameOf(otherUid);
  if ('setAppBadge' in navigator) (unread ? navigator.setAppBadge(unread) : navigator.clearAppBadge()).catch(() => {});
}
async function seen(){
  if (away() || !unread) return;
  unread = 0; updateUnread();
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) (await reg.getNotifications({ tag: NOTE_TAG })).forEach(n => n.close());
}
window.addEventListener('focus', seen);
document.addEventListener('visibilitychange', seen);

function updateNotifyBtn(){
  $('#notify').hidden = !me || !('Notification' in window) || Notification.permission !== 'default';
}
$('#notify').onclick = async () => {
  const p = await Notification.requestPermission();
  if (p === 'denied') alert('通知已被封鎖，可在瀏覽器網址列左側的網站設定重新開啟。');
  updateNotifyBtn();
};

// ---------- 浮動視窗 ----------
// 把整個對話區搬進永遠置頂的小視窗；關閉小視窗時搬回來。只支援電腦版 Chrome / Edge。
const pipHolder = el('div', 'pipHolder');
pipHolder.append(el('div', '', '對話已在浮動視窗中開啟'));
const backBtn = el('button', 'textbtn', '回到主視窗');
backBtn.onclick = () => pipWin && pipWin.close();
pipHolder.append(backBtn);

async function openFloat(){
  if (pipWin){ pipWin.focus(); return; }
  const main = document.querySelector('main'), light = $('#light');
  try {
    pipWin = await documentPictureInPicture.requestWindow({ width: 380, height: 560 });
  } catch (err) { alert('無法開啟浮動視窗（' + err.message + '）'); return; }
  const d = pipWin.document;
  d.documentElement.lang = 'zh-Hant';
  d.documentElement.dataset.theme = document.documentElement.dataset.theme;
  const css = d.createElement('link');
  css.rel = 'stylesheet'; css.href = new URL('./style.css', location.href).href;
  css.onload = () => { stick = true; scrollBottom(); };
  d.head.append(css);
  d.body.classList.add('pip');
  main.replaceWith(pipHolder);
  d.body.append(main, light);
  updateUnread();
  d.addEventListener('paste', onPaste);
  pipWin.addEventListener('focus', seen);
  pipWin.addEventListener('pagehide', () => {
    pipHolder.replaceWith(main);
    document.body.append(light);
    pipWin = null;
    stick = true; scrollBottom();
  });
}
$('#float').hidden = !('documentPictureInPicture' in window);
$('#float').onclick = openFloat;

async function loadOlder(){
  if (loadingOlder || !hasMore || !oldest) return;
  loadingOlder = true;
  try {
    const snap = await getDocs(query(messagesCol(), orderBy('createdAt', 'desc'), startAfter(oldest), limit(PAGE)));
    olderLoaded = true;
    snap.forEach(put);
    if (snap.size) oldest = snap.docs[snap.docs.length - 1];
    hasMore = snap.size >= PAGE;
    render('older');
  } catch (err) {
    console.error(err);
  } finally {
    loadingOlder = false;
  }
}
$('#msgs').addEventListener('scroll', () => {
  const box = $('#msgs');
  stick = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  if (box.scrollTop < 120) loadOlder();
});

// 壓縮到可放進 Firestore 單筆文件（上限 1 MiB）的大小
const LIMIT = 900000;
async function compress(file){
  const bmp = await createImageBitmap(file);
  let side = 1600, q = 0.85, url;
  do {
    const r = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const cv = el('canvas');
    cv.width = Math.max(1, Math.round(bmp.width*r));
    cv.height = Math.max(1, Math.round(bmp.height*r));
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0,0,cv.width,cv.height);
    g.drawImage(bmp,0,0,cv.width,cv.height);
    url = cv.toDataURL('image/jpeg', q);
    if (q > 0.55) q -= 0.1; else side = Math.round(side*0.8);
  } while (url.length > LIMIT);
  return url;
}
async function pick(file){
  if (!file || !file.type.startsWith('image/')) return;
  const mine = ++job;
  try {
    const url = await compress(file);
    if (mine !== job) return;
    pending = url;
    $('#thumb').src = url;
    $('#size').textContent = '壓縮後約 ' + Math.round(url.length/1024) + ' KB';
    $('#pending').style.display = 'flex';
  } catch { alert('這張圖片無法讀取，請改用 JPG 或 PNG。'); }
}
function clearPending(){ job++; pending = null; $('#pending').style.display = 'none'; $('#file').value = ''; }
async function send(){
  if (!me || !db) return;
  const text = $('#input').value.trim();
  if (!text && !pending) return;
  if (text.length > MAX_TEXT){ alert('訊息超過 ' + MAX_TEXT + ' 字，請分段傳送。'); return; }
  const img = pending || '';
  $('#input').value = ''; autosize(); clearPending();
  stick = true;
  try {
    // 離線時會先顯示在畫面上，連線後自動送出
    await addDoc(messagesCol(), { uid: me.uid, text, img, createdAt: serverTimestamp() });
  } catch (err) {
    alert('傳送失敗（' + (err.code || err.message) + '）');
  }
}
function autosize(){ const t = $('#input'); t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }

// 深色模式：預設跟隨系統，手動切換後記住
function theme(t){
  document.documentElement.dataset.theme = t;
  if (pipWin) pipWin.document.documentElement.dataset.theme = t;
}
let saved; try { saved = localStorage.getItem('theme'); } catch {}
theme(saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('#theme').onclick = () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  theme(t); try { localStorage.setItem('theme', t); } catch {}
};

// 登入：Firebase Authentication（Email + 密碼），登入狀態預設保存在瀏覽器
const AUTH_ERRORS = {
  'auth/invalid-credential': '帳號或密碼錯誤',
  'auth/wrong-password': '帳號或密碼錯誤',
  'auth/user-not-found': '帳號或密碼錯誤',
  'auth/invalid-email': 'Email 格式不正確',
  'auth/user-disabled': '此帳號已停用',
  'auth/too-many-requests': '嘗試次數太多，請稍後再試',
  'auth/network-request-failed': '網路連線失敗，請檢查網路'
};
const loginForm = $('#login form'), loginBtn = $('#login button');
function loginError(msg){ $('#loginErr').textContent = msg; }
function showLogin(msg = ''){
  $('#login').hidden = false; $('#login').classList.remove('wait');
  loginError(msg);
}

if (!firebaseConfig.apiKey){
  showLogin('尚未設定 Firebase：請填寫 config.js');
  loginBtn.disabled = true;
} else {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  // 本機快取（IndexedDB），多分頁共用；已下載過的訊息與圖片不再重抓
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  let denied = false;

  onAuthStateChanged(auth, user => {
    stopChat(); me = null; unread = 0; updateUnread();
    if (pipWin) pipWin.close();
    if (!user) { showLogin(denied ? '此帳號無權使用' : ''); denied = false; return; }
    if (!memberUids.includes(user.uid)) { denied = true; signOut(auth); return; } // 真正擋資料的是 firestore.rules
    me = user;
    otherUid = memberUids.find(uid => uid !== user.uid) || '';
    renderNames();
    $('#login').hidden = true; loginError('');
    renderList();
    updateNotifyBtn();
    watchProfiles();
    startChat();
  });

  loginForm.onsubmit = async e => {
    e.preventDefault();
    const [email, pass] = loginForm.querySelectorAll('input');
    loginError(''); loginBtn.disabled = true; loginBtn.textContent = '登入中…';
    try {
      await signInWithEmailAndPassword(auth, email.value.trim(), pass.value);
      loginForm.reset();
    } catch (err) {
      loginError(AUTH_ERRORS[err.code] || '登入失敗，請稍後再試（' + (err.code || '未知錯誤') + '）');
      pass.value = '';
    } finally {
      loginBtn.disabled = false; loginBtn.textContent = '登入';
    }
  };
  $('#logout').onclick = () => signOut(auth);
}

$('#send').onclick = send;
$('#attach').onclick = () => $('#file').click();
$('#file').onchange = e => pick(e.target.files[0]);
$('#cancel').onclick = clearPending;
$('#input').oninput = autosize;
autosize();
$('#input').onkeydown = e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); send(); }
};
function onPaste(e){
  const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/'));
  if (f){ e.preventDefault(); pick(f); }
}
document.addEventListener('paste', onPaste);
$('#light').onclick = () => $('#light').style.display = 'none';
$('#back').onclick = () => $('#app').classList.remove('open');
if (matchMedia('(max-width:720px)').matches) $('#app').classList.remove('open');

// PWA：註冊 service worker（需要 http(s)，直接開檔案無效）
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(err => console.warn('service worker 註冊失敗', err));
