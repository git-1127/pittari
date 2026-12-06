// ぴったり何秒？ の動き
// 更新したら VERSION と sw.js の CACHE の番号を一緒に上げる。
const VERSION = 'v1.0';

const MIN_PLAYERS = 1, MAX_PLAYERS = 6;
const MIN_TARGET = 1, MAX_TARGET = 60, DEFAULT_TARGET = 10;
const IGNORE_STOP_MS = 500;   // F10：スタート直後のストップは無視する
const STORE_KEY = 'pittari';  // 名前と秒数は、この端末の中（localStorage）にだけ保存する

const $ = id => document.getElementById(id);

// ---------- 保存（F8） ----------
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE_KEY)) || {};
    const names = Array.isArray(d.names) ? d.names.filter(n => typeof n === 'string' && n).slice(0, MAX_PLAYERS) : [];
    const t = Number(d.target);
    return { names, target: Number.isInteger(t) && t >= MIN_TARGET && t <= MAX_TARGET ? t : DEFAULT_TARGET };
  } catch {
    return { names: [], target: DEFAULT_TARGET };
  }
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ names: state.names, target: state.target })); } catch {}
}

const state = {
  ...load(),
  order: 0,        // いま何人目か
  results: [],     // { name, cs }  cs は 1/100秒単位の測った時間
  startAt: 0,
  running: false,
};

// ---------- 画面の切り替え ----------
let shownAt = 0;
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  shownAt = performance.now();
  window.scrollTo(0, 0);
}
// 画面が変わった直後の「押しっぱなし」で次のボタンまで押されないようにする。
// 画面が出たあとに新しく指がふれていない（前の画面で押した指がまだ離れていない）ときは無視する。
let lastDownAt = 0;
document.addEventListener('pointerdown', () => { lastDownAt = performance.now(); }, true);
const justShown = () => lastDownAt < shownAt;

// ---------- 数字の表し方 ----------
// cs（1/100秒）を「10.42」の形にする
const fmt = cs => (Math.abs(cs) / 100).toFixed(2);
const fmtDiff = cs => (cs > 0 ? '+' : cs < 0 ? '−' : '±') + fmt(cs);

// ---------- 1. せってい ----------
function renderSetup() {
  const ul = $('players');
  ul.textContent = '';
  state.names.forEach((name, i) => {
    const li = document.createElement('li');
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = i + 1;
    const nm = document.createElement('span');
    nm.className = 'pname';
    nm.textContent = name;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'del';
    del.textContent = '×';
    del.setAttribute('aria-label', name + ' を けす');
    del.addEventListener('click', () => {
      state.names.splice(i, 1);
      save();
      renderSetup();
    });
    li.append(num, nm, del);
    ul.append(li);
  });

  const full = state.names.length >= MAX_PLAYERS;
  $('name-input').disabled = full;
  $('add-form').querySelector('button').disabled = full;
  $('players-note').textContent =
    full ? `${MAX_PLAYERS}人まで です` :
    state.names.length === 0 ? '名前を 入れて「ついか」を おしてね' : '';

  $('target').textContent = state.target;
  $('minus').disabled = state.target <= MIN_TARGET;
  $('plus').disabled = state.target >= MAX_TARGET;
  $('start-game').disabled = state.names.length < MIN_PLAYERS;
}

$('add-form').addEventListener('submit', e => {
  e.preventDefault();
  const input = $('name-input');
  const name = input.value.trim();
  if (!name || state.names.length >= MAX_PLAYERS) return;
  state.names.push(name);
  input.value = '';
  save();
  renderSetup();
});

// − ＋ は押しつづけると、つづけて変わる
function changeTarget(step) {
  const t = Math.min(MAX_TARGET, Math.max(MIN_TARGET, state.target + step));
  if (t === state.target) return false;
  state.target = t;
  save();
  renderSetup();
  return true;
}
function holdRepeat(btn, step) {
  let timer = null;
  const stop = () => { clearTimeout(timer); timer = null; };
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (btn.disabled) return;
    changeTarget(step);
    const repeat = delay => {
      timer = setTimeout(() => { if (changeTarget(step)) repeat(80); else stop(); }, delay);
    };
    repeat(450);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, stop);
  btn.addEventListener('contextmenu', e => e.preventDefault());
}
holdRepeat($('minus'), -1);
holdRepeat($('plus'), +1);

$('start-game').addEventListener('click', () => {
  if (state.names.length < MIN_PLAYERS) return;
  keepAwake(true);
  newRound();
});

// ---------- 2. そくてい（F3・F4・F10） ----------
function newRound() {
  state.order = 0;
  state.results = [];
  showTurn();
}
function showTurn() {
  state.running = false;
  $('play-name').textContent = state.names[state.order];
  $('play-target').textContent = state.target;
  $('measure').textContent = 'スタート';
  $('measure').classList.remove('running');
  $('play-hint').textContent = 'じゅんびが できたら おしてね';
  show('play');
}

// 指がふれた瞬間（pointerdown）の時刻で測る。e.timeStamp は performance.now() と同じものさし。
// 測っている間は、時間がわかる表示は何も出さない（N6）。
$('measure').addEventListener('pointerdown', e => {
  e.preventDefault();
  const now = e.timeStamp || performance.now();
  if (!state.running) {
    if (justShown()) return;
    state.startAt = now;
    state.running = true;
    $('measure').textContent = 'ストップ';
    $('measure').classList.add('running');
    $('play-hint').textContent = `${state.target}びょう だと 思ったら おしてね`;
    return;
  }
  const ms = now - state.startAt;
  if (ms < IGNORE_STOP_MS) return;  // おしまちがい
  state.running = false;
  const cs = Math.round(ms / 10);   // 1/100秒に四捨五入
  state.results.push({ name: state.names[state.order], cs });
  showResult(cs);
});
$('measure').addEventListener('contextmenu', e => e.preventDefault());

// ---------- 3. けっか（F5） ----------
function showResult(cs) {
  const diff = cs - state.target * 100;
  $('result-name').textContent = state.names[state.order];
  $('result-time').textContent = fmt(cs);
  $('result-diff').textContent = `（${fmtDiff(diff)}びょう）`;
  $('result-judge').textContent = diff > 0 ? 'ちょっと 長かった' : diff < 0 ? 'ちょっと みじかかった' : 'ぴったり！';
  const last = state.order >= state.names.length - 1;
  $('next').textContent = last ? 'じゅんいを 見る' : 'つぎの人へ';
  show('result');
}
$('next').addEventListener('click', () => {
  if (justShown()) return;
  if (state.order < state.names.length - 1) {
    state.order++;
    showTurn();
  } else {
    showRank();
  }
});

// ---------- 4. じゅんい（F6・F7） ----------
// ずれの大きさ（＋−に関係なく）が小さい順。同じずれなら同じ順位（1, 1, 3 …）。
function ranking(results, target) {
  const rows = results.map(r => ({ ...r, diff: r.cs - target * 100 }))
    .sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff));
  rows.forEach((r, i) => {
    r.place = i > 0 && Math.abs(r.diff) === Math.abs(rows[i - 1].diff) ? rows[i - 1].place : i + 1;
  });
  return rows;
}
function showRank() {
  $('rank-target').textContent = state.target;
  const ol = $('ranking');
  ol.textContent = '';
  for (const r of ranking(state.results, state.target)) {
    const li = document.createElement('li');
    if (r.place === 1) li.className = 'first';
    const place = document.createElement('span');
    place.className = 'place';
    place.textContent = r.place === 1 ? '👑' : `${r.place}い`;
    const nm = document.createElement('span');
    nm.className = 'rname';
    nm.textContent = r.name;
    const tm = document.createElement('span');
    tm.className = 'rtime';
    tm.textContent = `${fmt(r.cs)}びょう`;
    const df = document.createElement('small');
    df.textContent = `${fmtDiff(r.diff)}`;
    tm.append(df);
    li.append(place, nm, tm);
    ol.append(li);
  }
  show('rank');
}
$('again').addEventListener('click', () => { if (!justShown()) newRound(); });
$('to-setup').addEventListener('click', () => {
  if (justShown()) return;
  keepAwake(false);
  renderSetup();
  show('setup');
});

// ---------- 途中でやめて、さいしょ（せってい）にもどる ----------
// まちがえて押しても大丈夫なように、確認してからもどる
for (const b of document.querySelectorAll('[data-back]')) {
  b.addEventListener('click', () => { $('confirm').hidden = false; });
}
$('confirm-no').addEventListener('click', () => { $('confirm').hidden = true; });
$('confirm-yes').addEventListener('click', () => {
  $('confirm').hidden = true;
  state.running = false;
  state.results = [];
  keepAwake(false);
  renderSetup();
  show('setup');
});

// ---------- 画面を暗くしない（F9） ----------
// 対応していない iOS では何もしない
let wakeLock = null, wantAwake = false;
async function keepAwake(on) {
  wantAwake = on;
  if (!('wakeLock' in navigator)) return;
  try {
    if (on && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {}
}
// アプリを切り替えて戻ってきたら、もう一度お願いする
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wantAwake) keepAwake(true);
});

// ---------- はじめに ----------
$('version').textContent = VERSION;
renderSetup();
show('setup');

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// 確認用（ブラウザのコンソールから順位の計算を試せるように）
window.pittari = { ranking };
