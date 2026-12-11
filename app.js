import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js';
import { firebaseConfig, members } from './config.js';

const $ = s => document.querySelector(s);

// 假資料。之後接 Firebase 時，只需要換掉這一段和 store 物件。
const real = [
 {id:'r1', name:'小明', msgs:[
  {me:false, text:'午餐要吃什麼？', time:'11:42'},
  {me:true,  text:'樓下那間麵店？', time:'11:43'},
  {me:false, text:'好，12 點電梯口見', time:'11:44'}]}
];
let current = real[0], pending = null, job = 0;
const now = () => new Date().toTimeString().slice(0,5);

const store = {
  send(chat, msg){ chat.msgs.push(msg); render(); }
};

function el(tag, cls, text){
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text; // 一律用 textContent，避免訊息被當成 HTML 執行
  return e;
}
function render(){
  const list = $('#list'); list.replaceChildren();
  for (const c of real){
    const last = c.msgs[c.msgs.length-1];
    const b = el('button','chat'+(c===current?' on':''));
    const meta = el('span','meta'), row = el('span','row');
    row.append(el('span','name',c.name), el('small','',last.time));
    meta.append(row, el('small','preview',(last.me?'你: ':'')+(last.text || '[圖片]')));
    b.append(el('span','av',c.name[0]), meta);
    b.onclick = () => { current = c; $('#app').classList.add('open'); render(); };
    list.append(b);
  }
  $('#headName').textContent = current.name;
  $('#headAv').textContent = current.name[0];
  const box = $('#msgs'); box.replaceChildren(el('div','day','今天'));
  for (const m of current.msgs){
    const row = el('div','msg'+(m.me?' me':''));
    const body = el('div','body'), bubble = el('div','bubble');
    if (m.img){
      const i = el('img'); i.src = m.img; i.alt = '圖片';
      i.onload = () => box.scrollTop = box.scrollHeight;
      i.onclick = () => { $('#light img').src = m.img; $('#light').style.display = 'grid'; };
      bubble.append(i);
    }
    if (m.text) bubble.append(m.text);
    body.append(el('div','info',(m.me?'':current.name+'  ')+m.time), bubble);
    row.append(el('span','av',current.name[0]), body);
    box.append(row);
  }
  box.scrollTop = box.scrollHeight;
}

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
function send(){
  const text = $('#input').value.trim();
  if (!text && !pending) return;
  store.send(current, {me:true, text, img:pending, time:now()});
  $('#input').value = ''; autosize(); clearPending();
}
function autosize(){ const t = $('#input'); t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }

// 深色模式：預設跟隨系統，手動切換後記住
function theme(t){ document.documentElement.dataset.theme = t; }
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
  const auth = getAuth(initializeApp(firebaseConfig));
  let denied = false;

  onAuthStateChanged(auth, user => {
    if (!user) { showLogin(denied ? '此帳號無權使用' : ''); denied = false; return; }
    if (!members[user.uid]) { denied = true; signOut(auth); return; } // 真正擋資料的是 firestore.rules
    const others = Object.entries(members).filter(([uid]) => uid !== user.uid);
    if (others.length) real[0].name = others[0][1];
    $('#meAv').textContent = members[user.uid][0];
    $('#login').hidden = true; loginError('');
    render();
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
$('#input').onkeydown = e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); send(); }
};
document.addEventListener('paste', e => {
  const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/'));
  if (f){ e.preventDefault(); pick(f); }
});
$('#light').onclick = () => $('#light').style.display = 'none';
$('#back').onclick = () => $('#app').classList.remove('open');
if (matchMedia('(max-width:720px)').matches) $('#app').classList.remove('open');
render();
