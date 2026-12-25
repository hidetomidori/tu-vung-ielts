import { mucKhen, rutCau } from './khen.js?v=10';
import * as C from './core.js?v=10';
import { dressSelect } from './select.js?v=10';

const KEY = 'ielts-vocab-v1', FKEY = 'ielts-vocab-filter', CACHE = 'ielts-vocab-data';
const main = document.getElementById('main');
const $ = q => main.querySelector(q);
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const today = () => C.dayKey();
const POS = { n: 'danh từ', v: 'động từ', adj: 'tính từ', adv: 'trạng từ', phrase: 'cụm từ' };
const ROLE = { 'Direct Answer': 'Nằm trong đáp án', 'Paraphrase Key': 'Mấu chốt paraphrase', 'In Question / Option': 'Có trong câu hỏi, lựa chọn', 'Academic Context': 'Từ học thuật trong bài' };
const LEVEL = { B2: 'B2 (band 5.5–6.0)', C1: 'C1 (band 6.5–7.5)', C2: 'C2 (band 8.0+)' };
// Độ quan trọng (số sao) theo vai trò, độ khó (số vạch) theo CEFR
const RANK = { 'Direct Answer': [4, 'Rất quan trọng', 'Từng nằm trong đáp án'], 'Paraphrase Key': [3, 'Quan trọng', 'Mấu chốt để nhận ra paraphrase'], 'In Question / Option': [2, 'Nên biết', 'Từng có trong câu hỏi, lựa chọn'], 'Academic Context': [1, 'Mở rộng', 'Từ học thuật trong bài đọc'] };
const HARD = { B2: [1, 'Độ khó vừa'], C1: [2, 'Khó'], C2: [3, 'Rất khó'] };
const stars = n => '★'.repeat(n) + '☆'.repeat(4 - n);
const roles = () => uniq('Question_Role').sort((a, b) => (RANK[b]?.[0] ?? 0) - (RANK[a]?.[0] ?? 0));
function tags(w) {
  const [n, name, why] = RANK[w.Question_Role] ?? [0, 'Vai trò', w.Question_Role], [h, hard] = HARD[w.CEFR_Level] ?? [0, 'Trình độ'];
  const tag = (cls, icon, a, b) => `<li class="${cls}"><span class="icon" aria-hidden="true">${icon}</span><span><b>${esc(a)}</b>${esc(b)}</span></li>`;
  return `<ul class="tags">${tag('i' + n, n ? stars(n) : '', name, why)}${tag('h' + h, [1, 2, 3].map(i => `<i${i <= h ? ' class="on"' : ''}></i>`).join(''), hard, LEVEL[w.CEFR_Level] ?? w.CEFR_Level)}${tag('t', '<i></i>', 'Chủ đề', w.Topic)}</ul>`;
}
const MODE = { card: ['Lật thẻ', 'Đọc câu gốc, đoán nghĩa từ được tô vàng, rồi lật thẻ để kiểm tra.'], quiz: ['Điền từ', 'Đọc câu gốc bị khuyết một chỗ, chọn từ đúng trong bốn đáp án A, B, C, D.'] };
const STATUS = { smart: 'Đến hạn ôn, rồi tới từ mới', new: 'Chỉ từ mới', due: 'Chỉ từ đến hạn ôn', hard: 'Từ hay sai', all: 'Tất cả' };

const HUES = ['#ff8fb8', '#ff9f45', '#35cfa0', '#4bb8ff', '#a98bff', '#ff7a6b'];
const hue = t => HUES[uniq('Topic').indexOf(t) % HUES.length] ?? HUES[0]; // màu trang trí của thẻ theo chủ đề
let db, state = C.emptyState(), filter = { ...C.NO_FILTER, size: '20', mode: 'card' }, session = null, offline = '', statBy = 'Topic', statCam = '', canSave = true;

/* ---------- Lưu trong máy ---------- */
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      try { state = C.cleanState(JSON.parse(raw)); }
      catch { localStorage.setItem(KEY + '-loi', raw); } // giữ lại bản hỏng, không ghi đè
    }
    const f = JSON.parse(localStorage.getItem(FKEY) || '{}');
    for (const k in filter) if (typeof f[k] === 'string') filter[k] = f[k];
  } catch { canSave = false; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); canSave = true; } catch { canSave = false; } }
const saveFilter = () => { try { localStorage.setItem(FKEY, JSON.stringify(filter)); } catch {} };
addEventListener('storage', e => { // app đang mở ở tab khác
  if (e.key !== KEY) return;
  try { state = e.newValue ? C.cleanState(JSON.parse(e.newValue)) : C.emptyState(); if (db && !session) route(); } catch {}
});

let toastTimer;
function toast(t, ms = 2600) { const el = document.getElementById('toast'); el.textContent = t; el.className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(() => el.className = '', ms); }
function hush() { document.getElementById('toast').className = ''; }

/* ---------- Đọc Google Sheet ---------- */
async function getTab(tab) {
  const url = `https://docs.google.com/spreadsheets/d/${C.SHEET_ID}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(C.TABS[tab][0])}`;
  const store = 'caches' in window ? await caches.open(CACHE).catch(() => null) : null;
  try {
    const res = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text(), rows = C.toObjects(text, tab);
    if (!rows.length) throw new Error('Sheet trống');
    store?.put(url, new Response(text)).catch(() => {});
    return rows;
  } catch (e) {
    const old = await store?.match(url);
    if (!old) throw e;
    offline = 'Chưa tải được bản mới từ Google Sheet, app đang dùng dữ liệu đã lưu lần trước.';
    return C.toObjects(await old.text(), tab);
  }
}
async function start() {
  main.innerHTML = '<p class="wait">Đang tải từ vựng…</p>'; offline = '';
  try {
    const [words, occ, passages] = await Promise.all(['words', 'occ', 'passages'].map(getTab));
    db = C.buildDB({ words, occ, passages });
    route();
  } catch (e) {
    main.innerHTML = `<div class="panel study"><h1>Chưa tải được từ vựng</h1><p>Hãy kiểm tra mạng rồi thử lại. Nếu vẫn lỗi, có thể Google Sheet đã bị khóa chia sẻ hoặc đổi tên cột.</p><p class="soft small">${esc(e.message)}</p><button class="main" id="again">Thử lại</button></div>`;
    $('#again').onclick = start;
  }
}

/* ---------- Điều hướng ---------- */
function route() {
  if (!db) return;
  const stats = location.hash === '#thong-ke';
  document.querySelectorAll('nav a').forEach(a => a.hash === (stats ? '#thong-ke' : '#hoc') ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  stats ? drawStats() : session ? drawCard() : drawHome();
}
addEventListener('hashchange', () => { hush(); route(); scrollTo(0, 0); });
const go = hash => location.hash === hash ? route() : location.hash = hash;

/* ---------- Chọn bộ từ ---------- */
const uniq = k => [...new Set(db.words.map(w => w[k]))].sort();
const opts = (list, cur) => list.map(([v, t]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`).join('');
const cams = () => [...new Map(db.passages.map(p => [p.Passage_ID.split('_')[0], p.Cam_Book]))];

function passOptions() {
  if (!filter.cam) return '<option value="">Chọn cuốn Cam trước</option>';
  const tests = new Map();
  for (const p of db.passages) if (p.Passage_ID.startsWith(filter.cam + '_')) {
    const t = p.Passage_ID.split('_').slice(0, 2).join('_');
    tests.set(t, [...(tests.get(t) ?? []), p]);
  }
  return opts([['', 'Tất cả bài']], filter.pass) + [...tests].map(([t, ps]) => `<optgroup label="${esc(ps[0].Test_Num)}">${opts([[t, `${ps[0].Test_Num}: cả ${ps.length} bài`], ...ps.map(p => [p.Passage_ID, `${p.Passage_Num}: ${p.Passage_Title}`])], filter.pass)}</optgroup>`).join('');
}
function drawHome() {
  const valid = (k, list) => { if (filter[k] && !list.includes(filter[k])) filter[k] = C.NO_FILTER[k] ?? ''; };
  valid('topic', uniq('Topic')); valid('level', uniq('CEFR_Level')); valid('role', uniq('Question_Role')); valid('cam', cams().map(c => c[0])); valid('status', Object.keys(STATUS));
  if (!MODE[filter.mode]) filter.mode = 'card';
  if (!filter.cam || !db.passages.some(p => (p.Passage_ID + '_').startsWith(filter.pass + '_') && p.Passage_ID.startsWith(filter.cam + '_'))) filter.pass = '';
  main.innerHTML = `<div class="home"><section class="panel"><h1>Hôm nay học gì?</h1>
    <div class="modes" role="group" aria-label="Kiểu bài">${Object.entries(MODE).map(([k, m]) => `<button data-mode="${k}">${m[0]}</button>`).join('')}</div><p class="soft" id="about"></p>
    <div class="fields">
      <div class="field pass"><span id="l-topic">Chủ đề</span><select id="topic">${opts([['', 'Tất cả chủ đề'], ...uniq('Topic').map(t => [t, t])], filter.topic)}</select></div>
      <div class="field"><span id="l-level">Trình độ</span><select id="level">${opts([['', 'Mọi trình độ'], ...uniq('CEFR_Level').map(t => [t, LEVEL[t] ?? t])], filter.level)}</select></div>
      <div class="field"><span id="l-cam">Cuốn Cambridge</span><select id="cam">${opts([['', 'Tất cả'], ...cams()], filter.cam)}</select></div>
      <div class="field pass"><span id="l-pass">Bài đọc</span><select id="pass"${filter.cam ? '' : ' disabled'}>${passOptions()}</select></div>
      <div class="field wide"><span id="l-role">Độ quan trọng</span><select id="role">${opts([['', 'Tất cả'], ...roles().map(t => [t, `${RANK[t] ? stars(RANK[t][0]) + ' ' : ''}${ROLE[t] ?? t}`])], filter.role)}</select></div>
      <div class="field"><span id="l-status">Ưu tiên</span><select id="status">${opts(Object.entries(STATUS), filter.status)}</select></div>
      <div class="field"><span id="l-size">Số từ mỗi lượt</span><select id="size">${opts([['10', '10 từ'], ['20', '20 từ'], ['40', '40 từ'], ['0', 'Không giới hạn']], filter.size)}</select></div>
    </div><div id="note"></div></section>
    <section class="panel" id="sum" aria-live="polite"></section><section class="panel" id="wotd" aria-labelledby="l-wotd"></section></div>`;
  drawWord();
  main.querySelectorAll('select').forEach(el => el.onchange = () => {
    filter[el.id] = el.value;
    if (el.id === 'cam') { filter.pass = ''; $('#pass').innerHTML = passOptions(); $('#pass').disabled = !filter.cam; $('#pass').sync(); }
    saveFilter(); drawSum();
  });
  main.querySelectorAll('select').forEach(el => dressSelect(el, 'l-' + el.id));
  main.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { filter.mode = b.dataset.mode; saveFilter(); drawSum(); });
  drawSum();
}
let wordTimer;
function drawWord() {
  clearTimeout(wordTimer);
  if (!$('#wotd')) return;
  const w = C.wordOfDay(db), x = w.occ.reduce((a, b) => b.Original_Sentence.length < a.Original_Sentence.length ? b : a);
  const [y, m, d] = new Date((C.wordDay() + .5) * 864e5).toISOString().slice(0, 10).split('-');
  $('#wotd').innerHTML = `<p class="when"><b id="l-wotd">Từ của ngày</b><span>${d}/${m}/${y}</span></p>
    <div class="row"><h2 class="lemma">${esc(w.Lemma)}</h2><button id="say">Nghe</button></div>
    <p><span class="ipa">${esc(w.IPA)}</span> <span class="soft">${esc(POS[w.POS] ?? w.POS)}</span></p>
    <p class="vi">${esc(w.Meaning_VI)}</p><p class="sentence">${mark(x)}</p><p class="src">${source(x).split(': ')[0]}</p>
    ${w.Hint_VI?.trim() ? `<p class="clue"><b>Mẹo nhớ</b>${esc(w.Hint_VI)}</p>` : ''}`;
  $('#say').onclick = () => say(w.Lemma);
  wordTimer = setTimeout(drawWord, C.nextWordAt() - Date.now() + 500);
}
// Máy ngủ qua đêm thì hẹn giờ có thể trễ: mở lại app là kiểm tra ngay
document.addEventListener('visibilitychange', () => { if (!document.hidden && db) drawWord(); });
function drawSum() {
  main.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === filter.mode));
  $('#about').textContent = MODE[filter.mode][1];
  const r = C.pick(db, state, filter, today()), n = filter.size === '0' ? r.list.length : Math.min(+filter.size, r.list.length);
  const none = !r.all.length && r.marked ? 'Bạn đã đánh dấu thuộc hết nhóm này rồi. Chọn nhóm khác nhé.' : !r.all.length ? 'Không có từ nào khớp. Hãy bỏ bớt một điều kiện lọc.' : 'Không còn từ nào thuộc nhóm này. Hãy đổi mục "Ưu tiên".';
  $('#sum').innerHTML = `<p class="big">${r.all.length}</p><p>từ khớp với lựa chọn</p>
    <ul class="counts"><li><b>${r.due.length}</b>đến hạn</li><li><b>${r.fresh.length}</b>từ mới</li><li><b>${r.hard.length}</b>hay sai</li></ul>
    <div class="row"><button class="main" id="start"${n ? '' : ' disabled'}>${!n ? 'Chưa có từ' : filter.mode === 'quiz' ? `Làm ${n} câu` : `Học ${n} thẻ`}</button>
    <button id="clear">Xóa bộ lọc</button></div>
    ${n ? '' : `<p class="small" style="margin-top:12px">${none}</p>`}`;
  $('#note').innerHTML = `<p class="soft small" style="margin:20px 0 0">${canSave ? 'Kết quả tự lưu trong trình duyệt này. Hãy luôn mở app bằng cùng một trình duyệt.' : 'Trình duyệt này không cho lưu kết quả. Hãy thử tắt chế độ ẩn danh.'}</p>
    ${r.marked ? `<p class="soft small" style="margin:6px 0 0">Đã bỏ qua ${r.marked} từ bạn đánh dấu thuộc. Muốn học lại từ nào thì vào Thống kê.</p>` : ''}
    ${offline ? `<p class="small" style="margin-top:8px">${esc(offline)}</p>` : ''}`;
  $('#start').onclick = () => begin(r.list.slice(0, n));
  $('#clear').onclick = () => { filter = { ...C.NO_FILTER, size: filter.size, mode: filter.mode }; saveFilter(); drawHome(); };
}

/* ---------- Học thẻ ---------- */
function begin(words, mode = filter.mode) {
  session = { mode, picked: null, ids: words.map(w => w.id), queue: words.map(w => ({ id: w.id, occ: C.pickOcc(w, state, filter), retry: false })), total: words.length, done: 0, right: 0, missed: [], open: false, undo: [] };
  go('#hoc'); scrollTo(0, 0);
}
const mark = x => C.splitTarget(x.Original_Sentence, x.Surface_Form).map((t, i) => i % 2 ? `<mark>${esc(t)}</mark>` : esc(t)).join('');
const source = x => { const p = db.passById.get(x.Passage_ID); return `${esc(p.Cam_Book)}, ${esc(p.Test_Num)}, ${esc(p.Passage_Num)}: ${esc(p.Passage_Title)}`; };

const KNOW = '<button class="know" id="know" title="Từ quá quen, không cần gặp lại">Đã thuộc<kbd>T</kbd></button>';
function drawCard() {
  hush(); // thông báo của thẻ trước không còn đúng nữa
  const s = session, c = s.queue[0];
  if (!c) return drawDone();
  if (s.mode === 'quiz') return drawQuiz(c);
  const w = db.byId.get(c.id), others = w.occ.filter(x => x !== c.occ);
  const top = `<div class="top"><button id="quit">Dừng</button><div class="bar"><i style="width:${100 * s.done / s.total}%"></i></div><span>${s.done}/${s.total}</span><button id="undo"${s.undo.length ? '' : ' disabled'}>Hoàn tác</button></div>`;
  main.innerHTML = `<div class="study">${top}` + (s.open
    ? `<article class="card back" style="--hue:${hue(w.Topic)}"><div class="row"><h1 class="lemma">${esc(w.Lemma)}</h1><button id="say">Nghe</button></div>
        <p style="margin:6px 0 0"><span class="ipa">${esc(w.IPA)}</span> <span class="soft">${esc(POS[w.POS] ?? w.POS)}</span></p>
        <p class="vi">${esc(w.Meaning_VI)}</p><p style="margin:0">${esc(w.Definition_EN)}</p>
        <p class="sentence">${mark(c.occ)}</p><p class="src" style="margin:8px 0 0">${source(c.occ)}</p>
        ${tags(w)}
        ${others.length ? `<details><summary>Gặp ở ${others.length} bài khác</summary>${others.map(x => `<p>${mark(x)}<br><span class="soft small">${source(x)}</span></p>`).join('')}</details>` : ''}</article>
      <div class="answer three"><button class="no" id="no">Chưa nhớ<kbd>1</kbd></button><button class="yes" id="yes">Nhớ<kbd>2</kbd></button>${KNOW}</div>`
    : `<article class="card front" style="--hue:${hue(w.Topic)}"><p class="src">${source(c.occ)}</p><p class="sentence">${mark(c.occ)}</p>
        <p class="hint soft">${esc(POS[w.POS] ?? w.POS)}${c.retry ? ', ôn lại từ vừa quên' : ''}</p>
        ${!w.Hint_VI?.trim() ? '' : s.clue ? clueBox(w) : '<button class="clue-btn" id="clue">Gợi ý<kbd>G</kbd></button>'}</article>
      <div class="answer two"><button class="main" id="flip">Lật thẻ<kbd>phím cách</kbd></button>${KNOW}</div>`) + '</div>';
  $('#quit').onclick = () => { session = s.done || s.missed.length ? { ...s, queue: [] } : null; route(); };
  $('#undo').onclick = undo; $('#know').onclick = know;
  if (s.open) { $('#say').onclick = () => say(w.Lemma); $('#no').onclick = () => answer(false); $('#yes').onclick = () => answer(true); swipe($('.card')); }
  else {
    $('#flip').onclick = flip; $('.card').onclick = flip;
    if ($('#clue')) $('#clue').onclick = e => { e.stopPropagation(); clue(); };
  }
}
const clueBox = w => `<p class="clue" role="status"><b>Gợi ý</b>${esc(w.Hint_VI)}</p>`;
function clue() { session.clue = true; $('#clue').outerHTML = clueBox(db.byId.get(session.queue[0].id)); ($('#flip') ?? $('[data-i]')).focus({ preventScroll: true }); }

/* ---------- Điền từ ---------- */
const LETTER = 'ABCD';
function drawQuiz(c) {
  const s = session, w = db.byId.get(c.id), picked = s.picked, over = picked != null;
  c.opts ??= C.options(db, w, c.occ);
  const good = over && c.opts[picked].ok;
  const gap = over ? null : '<span class="gap" role="img" aria-label="chỗ trống"></span>';
  const text = C.splitTarget(c.occ.Original_Sentence, c.occ.Surface_Form).map((t, i) => i % 2 ? gap ?? `<mark>${esc(t)}</mark>` : esc(!over && c.opts.an ? t.replace(/\ban?(\s+)$/, 'a(n)$1').replace(/\bAn?(\s+)$/, 'A(n)$1') : t)).join('');
  main.innerHTML = `<div class="study"><div class="top"><button id="quit">Dừng</button><div class="bar"><i style="width:${100 * s.done / s.total}%"></i></div><span>${s.done}/${s.total}</span></div>
    <article class="card quiz${over ? ' over' : ''}" style="--hue:${hue(w.Topic)}"><p class="src">${source(c.occ)}</p><p class="sentence">${text}</p>
      <p class="hint soft">Điền ${esc(POS[w.POS] ?? w.POS)}${c.retry ? ', làm lại câu vừa sai' : ''}</p>
      ${over || !w.Hint_VI?.trim() ? '' : s.clue ? clueBox(w) : '<button class="clue-btn" id="clue">Gợi ý<kbd>G</kbd></button>'}
      <div class="opts" role="group" aria-label="Đáp án">${c.opts.map((o, i) => {
        const cls = !over ? '' : o.ok ? 'ok' : i === picked ? 'bad' : 'dim', x = db.byId.get(o.id);
        return `<button data-i="${i}" class="${cls}"${over ? ' disabled' : ''}><b>${LETTER[i]}</b><span>${esc(o.text)}${over ? `<small>${o.ok ? 'Đáp án đúng: ' : i === picked ? 'Bạn chọn: ' : ''}${esc(x.Meaning_VI)}</small>` : ''}</span></button>`;
      }).join('')}</div>
      ${over ? `<div class="after"><p class="verdict ${good ? 'ok' : 'bad'}" role="status">${good ? 'Đúng rồi!' : 'Chưa đúng, câu này sẽ quay lại sau vài câu.'}</p>
        <div class="row"><b class="lemma">${esc(w.Lemma)}</b><button id="say">Nghe</button></div><p><span class="ipa">${esc(w.IPA)}</span></p><p>${esc(w.Definition_EN)}</p>${tags(w)}</div>` : ''}</article>
    ${over ? `<div class="answer${good ? ' two' : ''}"><button class="main${good ? '' : ' one'}" id="more">Câu tiếp<kbd>phím cách</kbd></button>${good ? KNOW : ''}</div>` : ''}</div>`;
  if (good) { $('#know').setAttribute('aria-pressed', !!state.k[w.id]); $('#know').onclick = knowQuiz; }
  $('#quit').onclick = () => { session = s.right || s.missed.length ? { ...s, queue: [] } : null; route(); };
  if (over) { $('#more').onclick = nextQuiz; $('#say').onclick = () => say(w.Lemma); $('#more').focus({ preventScroll: true }); }
  else {
    main.querySelectorAll('[data-i]').forEach(b => b.onclick = () => choose(+b.dataset.i));
    if ($('#clue')) $('#clue').onclick = clue;
  }
}
// Ghi kết quả ngay lúc chọn, để thoát giữa chừng vẫn không mất
function choose(i) {
  const s = session, c = s.queue[0], ok = c.opts[i].ok;
  C.record(state, c.id, c.occ.Passage_ID, ok, c.retry, today(), true); save();
  if (!c.retry) ok ? s.right++ : s.missed = [...s.missed, c.id];
  if (ok) s.done++;
  s.picked = i; drawCard();
}
function nextQuiz() {
  const s = session, [c, ...rest] = s.queue;
  s.queue = c.opts[s.picked].ok ? rest : [...rest.slice(0, 4), { id: c.id, occ: c.occ, retry: true }, ...rest.slice(4)];
  s.picked = null; s.clue = false; drawCard(); scrollTo(0, 0);
}

// Từ quá quen: cất đi, cả hai kiểu bài đều không hỏi nữa. Không tính là một lần đúng hay sai
function know() {
  const s = session, [c, ...rest] = s.queue, w = db.byId.get(c.id);
  snap(); state.k[c.id] = today(); save();
  s.queue = rest; s.done++; s.open = s.clue = false; drawCard(); scrollTo(0, 0);
  toast(`Đã cất "${w.Lemma}" (${w.Meaning_VI}). Nhầm thì bấm Hoàn tác.`, 4500);
}
// Điền từ không có Hoàn tác, nên nút này bấm lần nữa là bỏ đánh dấu
function knowQuiz() {
  const id = session.queue[0].id, on = !state.k[id];
  if (on) state.k[id] = today(); else delete state.k[id];
  save(); $('#know').setAttribute('aria-pressed', on);
  toast(on ? 'Từ này sẽ không xuất hiện nữa. Bấm lần nữa để bỏ đánh dấu.' : 'Đã bỏ đánh dấu, từ này sẽ quay lại như thường.', 3500);
}
function flip() { session.open = true; drawCard(); scrollTo(0, 0); }
function snap() { // ghi lại trước mỗi lần trả lời để Hoàn tác
  const s = session;
  s.undo.push({ state: structuredClone(state), queue: s.queue, done: s.done, right: s.right, missed: s.missed, open: s.open });
  if (s.undo.length > 10) s.undo.shift();
}
function answer(ok) {
  const s = session, [c, ...rest] = s.queue, day = today();
  snap(); C.record(state, c.id, c.occ.Passage_ID, ok, c.retry, day); save();
  if (!c.retry) ok ? s.right++ : s.missed = [...s.missed, c.id];
  if (ok) { s.queue = rest; s.done++; }
  else s.queue = [...rest.slice(0, 4), { ...c, retry: true }, ...rest.slice(4)];
  s.open = s.clue = false; drawCard(); scrollTo(0, 0);
}
function undo() {
  const u = session?.undo.pop(); if (!u) return;
  ({ state } = u); save();
  Object.assign(session, { queue: u.queue, done: u.done, right: u.right, missed: u.missed, open: u.open, clue: false });
  drawCard();
}
function say(text) {
  if (!('speechSynthesis' in window)) return toast('Trình duyệt này không hỗ trợ phát âm');
  const u = new SpeechSynthesisUtterance(text), v = speechSynthesis.getVoices();
  u.lang = 'en-GB'; u.rate = .9; u.voice = v.find(x => x.lang.replace('_', '-') === 'en-GB') ?? v.find(x => x.lang.startsWith('en')) ?? null;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
function swipe(el) {
  let x, y;
  el.addEventListener('touchstart', e => { x = e.touches.length === 1 ? e.touches[0].clientX : null; y = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', e => {
    if (x == null) return;
    const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y; x = null;
    if (Math.abs(dx) > 80 && Math.abs(dx) > 2 * Math.abs(dy)) answer(dx > 0);
  });
}
addEventListener('keydown', e => {
  if (!session?.queue.length || location.hash === '#thong-ke' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const k = e.key.toLowerCase();
  if ((k === ' ' || k === 'enter') && e.target.closest?.('button,a,summary')) return;
  if (session.mode === 'quiz') {
    const i = '1234'.includes(k) ? +k - 1 : 'abcd'.indexOf(k), over = session.picked != null;
    if (!over && k.length === 1 && i >= 0) choose(i);
    else if (!over && k === 'g' && $('#clue')) clue();
    else if (over && (k === ' ' || k === 'enter')) nextQuiz();
    else if (over && k === 'p') say(db.byId.get(session.queue[0].id).Lemma);
    else if (over && k === 't' && $('#know')) knowQuiz();
    else return;
  }
  else if (!session.open && (k === ' ' || k === 'enter')) flip();
  else if (session.open && (k === '1' || k === 'arrowleft')) answer(false);
  else if (session.open && (k === '2' || k === 'arrowright')) answer(true);
  else if (session.open && k === 'p') say(db.byId.get(session.queue[0].id).Lemma);
  else if (!session.open && k === 'g' && $('#clue')) clue();
  else if (k === 't') know();
  else if (k === 'u') undo();
  else return;
  e.preventDefault();
});
const wordRow = (w, right) => `<li><span><b>${esc(w.Lemma)}</b> <span class="soft small">${esc(POS[w.POS] ?? w.POS)}</span></span><span>${right}</span></li>`;

// Mỗi lượt một câu, nhớ câu đã hiện trong máy để không lặp; hoàn tác rồi làm lại thì giữ câu cũ nếu cùng mức điểm
function praise(s, n) {
  const muc = mucKhen(s.right, n);
  if (s.khen?.muc !== muc) {
    let used = {};
    try { used = JSON.parse(localStorage.getItem(KEY + '-khen')) || {}; } catch {}
    s.khen = { muc, cau: rutCau(muc, used, s.mode !== 'quiz') };
    try { localStorage.setItem(KEY + '-khen', JSON.stringify(used)); } catch {}
  }
  return s.khen.cau;
}
function drawDone() {
  const s = session, n = s.right + s.missed.length, missed = s.missed.filter(id => !state.k[id]).map(id => db.byId.get(id)), put = s.ids.filter(id => state.k[id]).length;
  const win = n > 0 && s.right / n >= .7;
  const bits = win ? Array.from({ length: 28 }, (_, i) => `<i class="bit" style="left:${(i * 37) % 100}%;background:${HUES[i % HUES.length]};--d:${(i % 7) * .12}s;--x:${(i % 5 - 2) * 24}px"></i>`).join('') : '';
  main.innerHTML = `<div class="study panel party">${bits}<h1>${n ? `${s.mode === 'quiz' ? 'Đúng' : 'Nhớ'} ${s.right} trên ${n} ${s.mode === 'quiz' ? 'câu' : 'từ'}` : 'Xong lượt này'}</h1>
    ${n ? `<p class="khen">${esc(praise(s, n))}</p>` : ''}
    ${put ? `<p>Bạn đã cất <b>${put}</b> từ vào nhóm "Đã thuộc". Các từ này sẽ không xuất hiện nữa.</p>` : ''}
    <p class="soft"${n ? '' : ' hidden'}>Tính theo lần trả lời đầu tiên của mỗi từ. Từ trả lời đúng sẽ quay lại sau vài ngày.${s.mode === 'quiz' ? ' Muốn từ được tính là thuộc, hãy ôn thêm bằng Lật thẻ.' : ''}</p>
    ${missed.length ? `<h2>Từ cần xem lại</h2><ul class="words">${missed.map(w => wordRow(w, esc(w.Meaning_VI))).join('')}</ul>` : ''}
    <div class="row"><button class="main" id="next">Chọn lượt mới</button>${missed.length ? '<button id="redo">Ôn lại từ sai</button>' : ''}${s.undo.length ? '<button id="undo">Hoàn tác</button>' : ''}<button id="see">Xem thống kê</button></div></div>`;
  $('#next').onclick = () => { session = null; go('#hoc'); };
  $('#see').onclick = () => { session = null; go('#thong-ke'); };
  if (missed.length) $('#redo').onclick = () => begin(missed, s.mode);
  if (s.undo.length) $('#undo').onclick = undo;
}

/* ---------- Thống kê ---------- */
const pct = r => { const x = C.rate(r); return x == null ? '' : Math.round(100 * x) + '%'; };
const TAB = { Topic: 'Chủ đề', CEFR_Level: 'Trình độ', passage: 'Bài đọc', Question_Role: 'Độ quan trọng' };
const labelOf = r => ({ CEFR_Level: LEVEL, Question_Role: ROLE })[statBy]?.[r.key] ?? r.label;
const dm = k => k.slice(8) + '/' + k.slice(5, 7);

function groupRows() {
  let rows = C.groupStats(db, state, statBy);
  if (statBy === 'passage') rows = rows.filter(r => !statCam || r.key.startsWith(statCam + '_'));
  if (statBy === 'Question_Role') rows.sort((a, b) => (RANK[b.key]?.[0] ?? 0) - (RANK[a.key]?.[0] ?? 0));
  else if (statBy === 'CEFR_Level') rows.sort((a, b) => a.key.localeCompare(b.key));
  else rows.sort((a, b) => (C.rate(a) ?? 2) - (C.rate(b) ?? 2)); // yếu nhất lên đầu, chưa học xuống cuối
  return rows.map((r, i) => {
    const p = statBy === 'passage' && db.passById.get(r.key);
    return `<div class="g"><div class="name">${statBy === 'Question_Role' && RANK[r.key] ? `<span class="stars" aria-hidden="true">${stars(RANK[r.key][0])}</span> ` : ''}${esc(labelOf(r))}${p ? `<small>${esc(p.Cam_Book)}, ${esc(p.Test_Num)}, ${esc(p.Passage_Num)}</small>` : ''}</div>
      <div class="split" title="Đúng ${r.right}, sai ${r.wrong}">${r.right ? `<i class="r" style="flex:${r.right}"></i>` : ''}${r.wrong ? `<i class="x" style="flex:${r.wrong}"></i>` : ''}</div>
      <div class="num">${pct(r) ? `<b>${pct(r)}</b> đúng (${r.right}/${r.right + r.wrong})` : 'Chưa có lượt nào'}<br><span class="soft">Thuộc ${r.known}/${r.total} từ</span></div>
      <button data-k="${esc(r.key)}" aria-label="Học ${esc(labelOf(r))}">Học</button></div>`;
  }).join('');
}
function drawGroups() {
  $('#cams').closest('.pick').hidden = statBy !== 'passage';
  main.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === statBy));
  $('#groups').innerHTML = groupRows();
  $('#groups').onclick = e => {
    const k = e.target.closest('button')?.dataset.k; if (k) study(statBy, k);
  };
}
// Mở trang Học với bộ lọc của một nhóm
function study(by, k) {
  filter = { ...C.NO_FILTER, size: filter.size, mode: filter.mode, ...{ Topic: { topic: k }, CEFR_Level: { level: k }, Question_Role: { role: k }, passage: { cam: k.split('_')[0], pass: k } }[by] };
  saveFilter(); session = null; go('#hoc'); scrollTo(0, 0);
}

/* Điểm mù IELTS: biểu đồ mạng nhện, mỗi nhánh một chủ đề */
let radarBy = null, radarSize = null;
const RADAR = { known: ['Từ đã thuộc', 'thuộc'], seen: ['Từ đã học', 'đã học'] };
const pc = x => x > 0 && x < 1 ? '<1%' : Math.round(x) + '%';
function drawRadar() {
  const t = totals(), by = radarBy ?? (t.seen && !t.known ? 'seen' : 'known'), { rows, scale, weak } = C.radar(db, state, by), box = $('#web');
  main.querySelectorAll('[data-radar]').forEach(b => b.setAttribute('aria-pressed', b.dataset.radar === by));
  $('#web-note').hidden = !!t.known;
  $('#web-note').textContent = by === 'seen' ? 'Bạn chưa có từ nào thuộc, nên biểu đồ tạm tính theo từ đã học.' : 'Bạn chưa có từ nào thuộc. Lật thẻ đúng hẹn thì khoảng 4 ngày là có những từ đầu tiên.';
  $('#web-key').innerHTML = [['low', `dưới ${scale[1]}%`], ['mid', `${scale[1]}% đến dưới ${scale[2]}%`], ['high', `từ ${scale[2]}%`]].map(([k, v]) => `<span><i class="${k}"></i>${v}</span>`).join('');
  $('#web-scale').textContent = scale[0] < 100 ? `Vòng ngoài cùng đang là mốc ${scale[0]}%. Có nhánh vượt mốc này, biểu đồ sẽ mở rộng ra mốc ${C.MOC[C.MOC.indexOf(scale) + 1][0]}%.` : 'Vòng ngoài cùng là 100%.';

  const pick = k => {
    const r = rows.find(x => x.key === k), blind = r === weak;
    box.querySelectorAll('[data-t]').forEach(g => g.setAttribute('aria-pressed', g.dataset.t === k));
    $('#web-pick').innerHTML = `<p class="tag ${r.tone}">${blind ? r.tone === 'low' ? 'Điểm mù của bạn' : 'Nhánh thấp nhất' : 'Đang xem'}</p><h3>${esc(r.label)}</h3>
      <p class="figure ${r.tone}">${pc(r.pct)} <small>${RADAR[by][1]}</small></p><p>Thuộc <b>${r.known}</b> từ, đã học <b>${r.seen}</b> từ, trên tổng số <b>${r.total}</b>.</p>
      <button class="main" id="web-go">Học chủ đề này</button>${blind ? '' : '<button id="web-weak">Xem nhánh thấp nhất</button>'}`;
    $('#web-go').onclick = () => study('Topic', k);
    if (!blind) $('#web-weak').onclick = () => pick(weak.key);
  };

  // Vẽ theo đúng số điểm ảnh của khung để chữ không bị co trên điện thoại
  const paint = first => {
    const W = box.clientWidth, wide = W >= 460, tiny = W < 310, fs = wide ? 14 : tiny ? 11 : 12, lh = wide ? 18 : tiny ? 14 : 16, gap = wide ? 12 : 9, lift = tiny ? 14 : 0, n = rows.length;
    const ctx = document.createElement('canvas').getContext('2d'); ctx.font = `600 ${fs}px "Be Vietnam Pro", system-ui, sans-serif`;
    const ax = rows.map((r, i) => {
      const a = 2 * Math.PI * i / n, two = r.label.split(' & ');
      const text = !wide ? [r.label.split(/[ ,]/)[0]] : two.length === 2 ? [two[0], '& ' + two[1]] : [r.label];
      return { r, a, x: Math.sin(a), y: -Math.cos(a), text, w: Math.max(...text.map(v => ctx.measureText(v).width)) + 4, h: (text.length + 1) * lh };
    });
    // Bán kính lớn nhất mà nhãn hai bên vẫn nằm trong khung; tâm lệch về phía có nhãn ngắn hơn
    const lefts = ax.filter(p => p.x < -.2), rights = ax.filter(p => p.x > .2);
    const R = Math.max(56, Math.min(wide ? 175 : 125, ...lefts.flatMap(p => rights.map(q => (W - 8 - p.w - q.w) / (q.x - p.x) - gap))));
    const cx = Math.min(W - 4 - Math.max(...rights.map(p => (R + gap) * p.x + p.w)), Math.max(W / 2, 4 + Math.max(...lefts.map(p => p.w - (R + gap) * p.x))));
    const tall = Math.max(...ax.map(p => p.h)), H = 2 * (R + gap + lift + tall) + 8, cy = H / 2, r0 = R * .13, half = Math.PI / n;
    const at = (a, d) => `${(cx + d * Math.sin(a)).toFixed(1)},${(cy - d * Math.cos(a)).toFixed(1)}`;
    const len = v => r0 + (R - r0) * v / scale[0], cut = (p, q) => 2 * p * q * Math.cos(half) / (p + q); // cạnh nối hai nhánh gặp đường phân giác ở đâu
    const ring = d => ax.map(p => at(p.a, d)).join(' '), L = ax.map(p => len(p.r.pct));
    const wedge = (i, d, prev, next) => `${at(0, 0)} ${at(ax[i].a - half, cut(prev, d))} ${at(ax[i].a, d)} ${at(ax[i].a + half, cut(d, next))}`;
    box.innerHTML = `<svg width="${W}" height="${H.toFixed(0)}" viewBox="0 0 ${W} ${H.toFixed(0)}" role="group" aria-label="Tỷ lệ ${RADAR[by][1]} của ${n} chủ đề">
      ${ax.map((p, i) => `<polygon class="bed ${p.r.tone}" data-bed="${i}" points="${wedge(i, R, R, R)}"/>`).join('')}
      <g class="fill${first ? ' grow' : ''}" style="transform-origin:${cx}px ${cy.toFixed(1)}px">${ax.map((p, i) => `<polygon class="${p.r.tone}" points="${wedge(i, L[i], L[(i + n - 1) % n], L[(i + 1) % n])}"/>`).join('')}
        <polygon class="edge" points="${ax.map((p, i) => at(p.a, L[i])).join(' ')}"/></g>
      ${scale.map(v => `<polygon class="ring" points="${ring(len(v))}"/>`).join('')}${ax.map(p => `<path class="ring" d="M${at(p.a, r0)}L${at(p.a, R)}"/>`).join('')}
      ${ax.map((p, i) => {
        const x = cx + (R + gap) * p.x, y = cy + (R + gap) * p.y + p.y * p.h / 2 + (Math.abs(p.x) < .2 ? lift * p.y : 0), // máy rất hẹp: đẩy nhãn trên cùng và dưới cùng ra xa
          side = p.x > .2 ? 'start' : p.x < -.2 ? 'end' : 'middle';
        const left = side === 'start' ? x : side === 'end' ? x - p.w : x - p.w / 2, y0 = y - p.h / 2 + lh * .76;
        return `<g data-t="${esc(p.r.key)}" class="${p.r.tone}" role="button" tabindex="0" aria-pressed="false" aria-label="${esc(p.r.label)}: ${RADAR[by][1]} ${pc(p.r.pct).replace('<', 'dưới ')}, ${p.r[by]} trên ${p.r.total} từ"><title>${esc(p.r.label)}: ${RADAR[by][1]} ${p.r[by]}/${p.r.total} từ</title>
          <polygon class="hit" points="${wedge(i, R, R, R)}"/><rect class="pill" x="${(left - 7).toFixed(1)}" y="${(y - p.h / 2 - 4).toFixed(1)}" width="${(p.w + 14).toFixed(1)}" height="${p.h + 8}" rx="10"/>
          <circle cx="${(cx + L[i] * p.x).toFixed(1)}" cy="${(cy + L[i] * p.y).toFixed(1)}" r="${wide ? 6 : 4.5}"/>
          <text x="${x.toFixed(1)}" text-anchor="${side}" font-size="${fs}">${p.text.map((v, k) => `<tspan x="${x.toFixed(1)}" y="${(y0 + k * lh).toFixed(1)}">${esc(v)}</tspan>`).join('')}<tspan class="v" x="${x.toFixed(1)}" y="${(y0 + p.text.length * lh).toFixed(1)}">${esc(pc(p.r.pct))}</tspan></text></g>`;
      }).join('')}
      ${[...scale].sort((a, b) => a - b).slice(wide ? 0 : 1).map(v => `<text class="tick" x="${cx + 5}" y="${(cy - len(v) + 13).toFixed(1)}">${v}%</text>`).join('')}</svg>`;
    box.querySelectorAll('[data-t]').forEach(g => {
      g.onclick = () => pick(g.dataset.t);
      g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(g.dataset.t); } };
    });
  };
  let last = box.clientWidth;
  paint(true); pick(weak.key);
  radarSize?.disconnect();
  radarSize = new ResizeObserver(() => {
    if (!box.isConnected) return radarSize.disconnect();
    if (box.clientWidth === last) return;
    const on = box.querySelector('[aria-pressed=true]')?.dataset.t ?? weak.key;
    last = box.clientWidth; paint(false); pick(on);
  });
  radarSize.observe(box);
}
function totals() {
  const all = Object.values(state.d).reduce((a, d) => ({ right: a.right + d[0], wrong: a.wrong + d[1] }), { right: 0, wrong: 0 });
  const count = f => db.words.filter(w => f(state, w.id)).length;
  return { all, seen: count(C.isSeen), known: count(C.isKnown), marked: C.marked(db, state).length, streak: C.streak(state, today()) };
}
function drawStats() {
  const t = totals(), day = today(), hard = C.hardWords(db, state).slice(0, 12), next = C.forecast(db, state, day);
  const past = Array.from({ length: 14 }, (_, i) => C.addDays(day, i - 13)).map(k => ({ k, a: state.d[k] ?? [0, 0] }));
  const maxN = Math.max(1, ...next.map(d => d.n)), maxP = Math.max(1, ...past.map(d => d.a[0] + d.a[1])), H = 100;
  main.innerHTML = `<div class="stats">
    <section class="panel full hero"><h1>${t.seen ? t.known ? `Bạn đã thuộc ${t.known} từ` : `Bạn đã học ${t.seen} từ` : 'Chưa có kết quả nào'}</h1>
      <p class="soft">${t.seen ? 'Một từ được tính là thuộc khi bạn nhớ đúng 3 lần, mỗi lần cách nhau vài ngày, trong đó lần thứ ba phải là Lật thẻ, hoặc khi bạn tự bấm "Đã thuộc".' : 'Học lượt đầu tiên, thống kê sẽ hiện ở đây.'}</p>
      <div class="tiles"><div><b>${pct(t.all) || '0%'}</b><span>trả lời đúng</span></div><div><b>${t.all.right + t.all.wrong}</b><span>lượt trả lời</span></div><div><b>${t.seen}</b><span>từ đã học, trên ${db.words.length}</span></div><div><b>${t.streak}</b><span>ngày học liên tiếp</span></div><div><b>${next[0].n}</b><span>từ cần ôn hôm nay</span></div></div></section>
    <section class="panel full" id="radar"><h2>Điểm mù IELTS</h2><p class="soft">Nhánh nào lõm vào là chủ đề bạn còn yếu. Bấm vào một nhánh để xem và học chủ đề đó.</p>
      <div class="tabs">${Object.entries(RADAR).map(([k, v]) => `<button data-radar="${k}">${v[0]}</button>`).join('')}</div>
      <p class="soft" id="web-note"></p><div class="web"><div id="web"></div><div class="side"><div id="web-pick" aria-live="polite"></div><p class="legend" id="web-key"></p><p class="soft small" id="web-scale"></p></div></div></section>
    <section class="panel full"><h2>Tỷ lệ đúng, sai</h2>
      <div class="tabs">${Object.entries(TAB).map(([k, v]) => `<button data-tab="${k}">${v}</button>`).join('')}<select id="cams" aria-label="Lọc theo cuốn">${opts([['', 'Tất cả cuốn'], ...cams()], statCam)}</select></div>
      <p class="legend"><span><i class="r"></i>Đúng</span><span><i class="x"></i>Sai</span></p><div id="groups"></div></section>
    <section class="panel"><h2>14 ngày qua</h2><p class="legend"><span><i class="r"></i>Đúng</span><span><i class="x"></i>Sai</span></p>
      <div class="cols">${past.map(({ k, a }, i) => `<div title="${dm(k)}: đúng ${a[0]}, sai ${a[1]}">${a[0] + a[1] ? a[0] + a[1] : ''}${a[1] ? `<i class="x" style="height:${H * a[1] / maxP}px"></i>` : ''}${a[0] ? `<i class="r" style="height:${H * a[0] / maxP}px"></i>` : ''}<span>${i % 2 ? k.slice(8) : '&nbsp;'}</span></div>`).join('')}</div></section>
    <section class="panel"><h2>Từ cần ôn 7 ngày tới</h2><p class="soft small">Hôm nay gồm cả từ quá hạn.</p>
      <div class="cols">${next.map((d, i) => `<div title="${dm(d.day)}: ${d.n} từ">${d.n || ''}${d.n ? `<i class="k" style="height:${H * d.n / maxN}px"></i>` : ''}<span>${i ? dm(d.day) : 'Nay'}</span></div>`).join('')}</div></section>
    <section class="panel"><h2>Từ sai nhiều nhất</h2>${hard.length ? `<ul class="words">${hard.map(w => wordRow(w, `sai ${state.w[w.id][3]}, đúng ${state.w[w.id][2]}`)).join('')}</ul><button class="main" id="hard">Ôn ${hard.length} từ này</button>` : '<p class="soft">Chưa có từ nào sai.</p>'}</section>
    <section class="panel"><h2>Từ bạn đánh dấu đã thuộc</h2>${t.marked ? `<p class="soft">${t.marked} từ này không xuất hiện trong các lượt học. Bấm "Học lại" để đưa một từ trở về.</p><ul class="words kept" id="kept" tabindex="0" aria-label="Từ đã đánh dấu thuộc">${C.marked(db, state).map(w => `<li><span><b>${esc(w.Lemma)}</b> <span class="soft small">${esc(POS[w.POS] ?? w.POS)}</span><small>${esc(w.Meaning_VI)}</small></span><button data-back="${esc(w.id)}" aria-label="Học lại ${esc(w.Lemma)}">Học lại</button></li>`).join('')}</ul>` : '<p class="soft">Chưa có từ nào. Khi học, gặp từ quá quen thì bấm "Đã thuộc" để khỏi gặp lại.</p>'}</section>
    <section class="panel full"><h2>Giữ và gửi kết quả</h2><p class="soft">Kết quả chỉ nằm trong trình duyệt này. Lưu một bản nếu bạn sắp đổi máy hoặc xóa dữ liệu duyệt web.</p>
      <div class="row"><button id="report">Sao chép báo cáo</button><button id="down">Tải tệp sao lưu</button><button id="code">Sao chép mã</button></div>
      <details><summary>Khôi phục kết quả cũ</summary><label class="file" style="display:inline-block">Chọn tệp sao lưu<input type="file" id="file" accept=".json,application/json"></label>
      <label class="small" style="display:block;margin-top:10px">hoặc dán mã vào đây<textarea id="paste"></textarea></label><button id="restore">Khôi phục từ mã</button><div id="ask"></div></details></section></div>`;
  main.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { statBy = b.dataset.tab; drawGroups(); });
  main.querySelectorAll('[data-radar]').forEach(b => b.onclick = () => { radarBy = b.dataset.radar; drawRadar(); });
  if (t.seen) drawRadar(); else $('#radar').remove(); // chưa học gì thì chưa có gì để vẽ
  dressSelect($('#cams'));
  $('#cams').onchange = e => { statCam = e.target.value; drawGroups(); };
  drawGroups();
  if (hard.length) $('#hard').onclick = () => begin(hard);
  if (t.marked) $('#kept').onclick = e => {
    const b = e.target.closest('[data-back]'); if (!b) return;
    const id = b.dataset.back, i = [...main.querySelectorAll('[data-back]')].indexOf(b), top = $('#kept').scrollTop, y = scrollY;
    delete state.k[id]; save(); drawStats(); scrollTo(0, y);
    if ($('#kept')) $('#kept').scrollTop = top;
    const all = main.querySelectorAll('[data-back]'); all[Math.min(i, all.length - 1)]?.focus({ preventScroll: true });
    toast(`Đã đưa "${db.byId.get(id).Lemma}" trở lại danh sách học`);
  };
  $('#report').onclick = () => copy(report(t, hard), 'Đã sao chép báo cáo');
  $('#code').onclick = () => copy(JSON.stringify(state), 'Đã sao chép mã');
  $('#down').onclick = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
    a.download = `tu-vung-ielts-${day}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  $('#file').onchange = async e => { const f = e.target.files[0]; if (f) askRestore(await f.text()); e.target.value = ''; };
  $('#restore').onclick = () => askRestore($('#paste').value);
}
function askRestore(text) {
  let s; try { s = C.cleanState(JSON.parse(text)); } catch { return toast('Mã hoặc tệp sao lưu không đúng'); }
  $('#ask').innerHTML = `<p style="margin-top:12px">Bản này có ${C.countSeen(s)} từ đã học. Nó sẽ thay toàn bộ kết quả hiện tại (${C.countSeen(state)} từ).</p><div class="row"><button class="main" id="ok">Thay kết quả</button><button id="cancel">Hủy</button></div>`;
  $('#ok').onclick = () => { state = s; session = null; save(); drawStats(); toast(canSave ? 'Đã khôi phục kết quả' : 'Đã mở kết quả nhưng trình duyệt không cho lưu'); };
  $('#cancel').onclick = () => $('#ask').replaceChildren();
}
function report(t, hard) {
  const weak = C.groupStats(db, state, 'Topic').filter(r => r.right + r.wrong >= 5).sort((a, b) => C.rate(a) - C.rate(b)).slice(0, 3);
  return [`Kết quả học từ vựng IELTS, ngày ${dm(today())}/${today().slice(0, 4)}`, `Đã học ${t.seen}/${db.words.length} từ, thuộc ${t.known} từ${t.marked ? ` (trong đó ${t.marked} từ tự đánh dấu)` : ''}`, `Trả lời đúng ${pct(t.all) || '0%'} (${t.all.right}/${t.all.right + t.all.wrong} lượt)`, `Học liên tiếp ${t.streak} ngày`,
    weak.length && `Chủ đề yếu nhất: ${weak.map(r => `${r.label} ${pct(r)}`).join(', ')}`, hard.length && `Từ hay sai: ${hard.slice(0, 8).map(w => w.Lemma).join(', ')}`].filter(Boolean).join('\n');
}
async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); toast(done); } catch { toast('Trình duyệt không cho sao chép'); }
}

load(); start();
