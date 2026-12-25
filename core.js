// Phần xử lý dữ liệu, không đụng tới giao diện.
import { clash, countable, kind, phrase, phraseForm, plural, verb } from './nhieu.js?v=10';
export const SHEET_ID = '1ZsHrewfrrOmqsBOg6A6V-woqq3Vu_ZAs0__vCSIDLc4';
export const TABS = {
  words: ['1_Vocab_Master', ['vocab_id', 'Lemma', 'POS', 'IPA', 'Meaning_VI', 'Definition_EN', 'CEFR_Level', 'Target_Band', 'Topic', 'Question_Role', 'Primary_Sentence']],
  occ: ['2_Occurrences', ['vocab_id', 'Surface_Form', 'Passage_ID', 'Original_Sentence']],
  passages: ['3_Passages_Index', ['Passage_ID', 'Cam_Book', 'Test_Num', 'Passage_Num', 'Passage_Title']],
};
export const STEPS = [1, 3, 7, 16, 35]; // số ngày chờ sau mỗi lần nhớ đúng
export const KNOWN = 3; // từ mức này trở lên coi là đã thuộc
export const QUIZ_MAX = 2; // Điền từ chỉ đưa từ lên tới mức này, muốn thuộc phải lật thẻ
export const DROP = 2; // từ đã thuộc mà quên thì lùi mấy mức; từ chưa thuộc về 0

export function parseCSV(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export function toObjects(text, tab) {
  const [name, need] = TABS[tab];
  const [head = [], ...rows] = parseCSV(text);
  const missing = need.filter(c => !head.includes(c));
  if (missing.length) throw new Error(`Sheet "${name}" thiếu cột: ${missing.join(', ')}`);
  return rows.filter(r => r[0]).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

export function buildDB({ words, occ, passages }) {
  const db = { words: [], byId: new Map(), passages, passById: new Map(passages.map(p => [p.Passage_ID, p])), byPassage: new Map() };
  for (const w of words) {
    const o = { ...w, id: w.vocab_id, occ: [] };
    db.words.push(o); db.byId.set(o.id, o);
  }
  for (const x of occ) {
    const w = db.byId.get(x.vocab_id);
    if (!w || !db.passById.has(x.Passage_ID)) continue;
    // Câu tiêu biểu trong Master luôn đứng đầu
    x.Original_Sentence === w.Primary_Sentence ? w.occ.unshift(x) : w.occ.push(x);
    if (!db.byPassage.has(x.Passage_ID)) db.byPassage.set(x.Passage_ID, []);
    db.byPassage.get(x.Passage_ID).push(w);
  }
  db.words = db.words.filter(w => w.occ.length);
  return db;
}

// Cắt câu thành [trước, từ, sau, từ, ...]: vị trí lẻ là phần cần in đậm
export function splitTarget(sentence, surface) {
  const out = [], low = sentence.toLowerCase(), key = surface.toLowerCase(), letter = /[\p{L}\p{N}]/u;
  if (!key || low.length !== sentence.length) return [sentence];
  const find = strict => {
    let from = 0, at = 0;
    while ((at = low.indexOf(key, at)) >= 0) {
      const end = at + key.length;
      if (!strict || !(letter.test(low[at - 1] ?? ' ') || letter.test(low[end] ?? ' '))) {
        out.push(sentence.slice(from, at), sentence.slice(at, end)); from = end;
      }
      at = end;
    }
    return from;
  };
  let from = find(true);
  if (!out.length) from = find(false);
  out.push(sentence.slice(from));
  return out;
}

/* ---------- Ngày ---------- */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function addDays(key, n) { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n, 12)); }

/* ---------- Tiến độ ----------
   w: { id: [mức, ngày đến hạn, đúng, sai, lần cuối] }, p: { bài: [đúng, sai] }, d: { ngày: [đúng, sai] }
   k: { id: ngày đánh dấu }, từ người học tự bấm "Đã thuộc": không đưa ra học nữa, mục w giữ nguyên để bỏ đánh dấu là về lịch cũ */
export const emptyState = () => ({ v: 1, w: {}, p: {}, d: {}, k: {} });

export function cleanState(raw) {
  if (!raw || raw.v !== 1 || typeof raw.w !== 'object') throw new Error('Dữ liệu sao lưu không đúng định dạng');
  const s = emptyState(), date = /^\d{4}-\d\d-\d\d$/, n = x => Number.isInteger(x) && x >= 0;
  for (const [k, a] of Object.entries(raw.w ?? {})) if (Array.isArray(a) && n(a[0]) && a[0] <= STEPS.length && date.test(a[1]) && n(a[2]) && n(a[3]) && date.test(a[4])) s.w[k] = a.slice(0, 5);
  for (const [k, a] of Object.entries(raw.p ?? {})) if (Array.isArray(a) && n(a[0]) && n(a[1])) s.p[k] = a.slice(0, 2);
  for (const [k, a] of Object.entries(raw.d ?? {})) if (date.test(k) && Array.isArray(a) && n(a[0]) && n(a[1])) s.d[k] = a.slice(0, 2);
  for (const [k, a] of Object.entries(raw.k ?? {})) if (date.test(a)) s.k[k] = a;
  return s;
}

// retry = thẻ vừa sai quay lại trong cùng phiên: không tính vào tỷ lệ đúng/sai
// quiz = bài Điền từ: có thể đoán trúng, nên chỉ đưa từ lên tối đa QUIZ_MAX; từ đã cao hơn thì giữ mức
export function record(s, id, pid, ok, retry, today, quiz = false) {
  const w = s.w[id] ?? [0, today, 0, 0, today];
  // Vừa sai trong hôm nay và chưa làm lại đúng (trả lời đúng luôn đẩy hạn sang ngày sau)
  const slipped = w[4] === today && w[1] <= today;
  const fix = () => { w[0] = Math.max(w[0], 1); w[1] = addDays(today, 1); }; // làm lại đúng: hẹn ngày mai
  if (retry) {
    if (ok && w[1] <= today) fix();
  } else {
    if (!ok) { w[0] = w[0] >= KNOWN ? w[0] - DROP : 0; w[1] = today; }
    else if (slipped) fix();
    else if (w[1] <= today) {
      w[0] = Math.max(w[0], Math.min(w[0] + 1, quiz ? QUIZ_MAX : STEPS.length));
      w[1] = addDays(today, STEPS[w[0] - 1]);
    }
    // Nhớ đúng khi chưa đến hạn: chỉ ghi thống kê, không đẩy lịch đi xa hơn
    const i = ok ? 0 : 1;
    w[2 + i]++;
    (s.p[pid] ??= [0, 0])[i]++;
    (s.d[today] ??= [0, 0])[i]++;
  }
  w[4] = today; s.w[id] = w;
}

// Thuộc: tự đánh dấu, hoặc đã lên tới mức KNOWN. Đã học: có kết quả, hoặc tự đánh dấu
export const isKnown = (s, id) => !!s.k[id] || s.w[id]?.[0] >= KNOWN;
export const isSeen = (s, id) => !!(s.k[id] || s.w[id]);
export const countSeen = s => new Set([...Object.keys(s.w), ...Object.keys(s.k)]).size;
// Từ tự đánh dấu, mới nhất đứng đầu
export const marked = (db, s) => Object.keys(s.k).reverse().map(id => db.byId.get(id)).filter(w => w?.occ.length);

/* ---------- Lọc và xếp thẻ ---------- */
export const isHard = a => !!a && a[3] > 0 && a[3] >= a[2];
export const NO_FILTER = { topic: '', level: '', cam: '', pass: '', role: '', status: 'smart' };

const inPassage = (x, f) => (!f.cam || x.Passage_ID.startsWith(f.cam + '_')) && (!f.pass || (x.Passage_ID + '_').startsWith(f.pass + '_'));

export function match(db, f) {
  return db.words.filter(w => (!f.topic || w.Topic === f.topic) && (!f.level || w.CEFR_Level === f.level)
    && (!f.role || w.Question_Role === f.role) && (!(f.cam || f.pass) || w.occ.some(x => inPassage(x, f))));
}

export function pick(db, s, f, today) {
  const found = match(db, f), all = found.filter(w => !s.k[w.id]), due = [], fresh = [], hard = [];
  for (const w of all) {
    const a = s.w[w.id];
    if (!a) fresh.push(w); else if (a[1] <= today) due.push(w);
    if (isHard(a)) hard.push(w);
  }
  due.sort((a, b) => s.w[a.id][1].localeCompare(s.w[b.id][1]));
  hard.sort((a, b) => s.w[b.id][3] - s.w[a.id][3]);
  const seen = all.filter(w => s.w[w.id]).sort((a, b) => s.w[a.id][4].localeCompare(s.w[b.id][4]));
  const list = { smart: [...due, ...fresh], new: fresh, due, hard, all: [...fresh, ...seen] }[f.status];
  return { all, due, fresh, hard, list, marked: found.length - all.length };
}

// Mỗi lần ôn lại đổi sang câu khác nếu từ có nhiều câu
export function pickOcc(w, s, f) {
  const fit = w.occ.filter(x => inPassage(x, f)), a = s.w[w.id];
  return fit[(a ? a[2] + a[3] : 0) % fit.length] ?? w.occ[0];
}

/* ---------- Thống kê ---------- */
export function groupStats(db, s, by) {
  const g = new Map(), row = (k, label) => g.get(k) ?? g.set(k, { key: k, label, right: 0, wrong: 0, known: 0, seen: 0, total: 0 }).get(k);
  const add = (r, w) => { r.total++; if (isSeen(s, w.id)) r.seen++; if (isKnown(s, w.id)) r.known++; return s.w[w.id]; };
  if (by === 'passage') {
    for (const p of db.passages) {
      const r = row(p.Passage_ID, p.Passage_Title), a = s.p[p.Passage_ID];
      if (a) [r.right, r.wrong] = a;
      for (const w of db.byPassage.get(p.Passage_ID) ?? []) add(r, w);
    }
  } else for (const w of db.words) {
    const r = row(w[by], w[by]), a = add(r, w);
    if (a) { r.right += a[2]; r.wrong += a[3]; }
  }
  return [...g.values()];
}

/* Biểu đồ mạng nhện theo chủ đề. MOC: [vòng ngoài cùng, dưới mức này là đỏ, dưới mức này là vàng], đơn vị %.
   Vòng ngoài là mốc nhỏ nhất chứa được nhánh dài nhất, để lúc mới học vẫn thấy chỗ lõm. */
export const MOC = [[6, 2, 4], [12, 4, 8], [30, 10, 20], [60, 20, 40], [100, 35, 70]];
export function radar(db, s, by = 'known') {
  const rows = groupStats(db, s, 'Topic').filter(r => r.key).map(r => ({ ...r, pct: 100 * r[by] / r.total })).sort((a, b) => a.key.localeCompare(b.key));
  const top = Math.max(0, ...rows.map(r => r.pct)), scale = MOC.find(m => top <= m[0]) ?? MOC.at(-1);
  for (const r of rows) { const p = Math.round(r.pct); r.tone = p < scale[1] ? 'low' : p < scale[2] ? 'mid' : 'high'; }
  const weak = [...rows].sort((a, b) => a.pct - b.pct || b.total - a.total)[0]; // bằng nhau thì chọn chủ đề nhiều từ hơn
  return { rows, scale, weak };
}
export const rate = r => r.right + r.wrong ? r.right / (r.right + r.wrong) : null;

export function streak(s, today) {
  let d = s.d[today] ? today : addDays(today, -1), n = 0;
  while (s.d[d]) { n++; d = addDays(d, -1); }
  return n;
}
export function forecast(db, s, today) {
  const days = Array.from({ length: 7 }, (_, i) => ({ day: addDays(today, i), n: 0 }));
  for (const w of db.words) {
    const a = s.w[w.id]; if (!a || s.k[w.id]) continue;
    const slot = a[1] <= today ? days[0] : days.find(d => d.day === a[1]);
    if (slot) slot.n++;
  }
  return days;
}
export const hardWords = (db, s) => db.words.filter(w => s.w[w.id]?.[3] && !s.k[w.id]).sort((a, b) => s.w[b.id][3] - s.w[a.id][3] || s.w[a.id][2] - s.w[b.id][2]);

/* ---------- Điền từ: chọn 3 đáp án nhiễu ----------
   TU_COT từ lấy trong cột Distractors_3, còn lại app tự chọn: cùng từ loại, cùng dạng (số nhiều, -ed, -ing...), nghĩa không trùng với đáp án đúng. */
const NOISE = new Set(['có thể', 'không thể', 'một cách', 'khả năng', 'thuộc về', 'sự', 'của', 'và', 'người', 'tính', 'cho', 'không', 'hoặc', 'được', 'bị']);
const STOP = new Set('the and that with from for are not you something someone somebody very more than which who when have has been being used using person people thing things into about other their them this these those way ways usually especially particular state quality act action process'.split(' '));
function senses(w) {
  if (w.sense) return w.sense;
  const vi = new Set();
  for (const part of w.Meaning_VI.toLowerCase().split(/[,;/()]/)) {
    const t = part.trim().replace(/^(sự|một cách|tính|việc|bị|được)\s+/, '').split(/\s+/).filter(Boolean);
    if (t.length === 1 && !NOISE.has(t[0])) vi.add(t[0]);
    for (let i = 1; i < t.length; i++) if (!NOISE.has(t[i - 1] + ' ' + t[i])) vi.add(t[i - 1] + ' ' + t[i]);
  }
  const en = new Set((w.Definition_EN.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter(x => !STOP.has(x)));
  return w.sense = { vi, en };
}
export function similar(a, b) {
  const x = senses(a), y = senses(b), la = a.Lemma.toLowerCase(), lb = b.Lemma.toLowerCase();
  if (la.slice(0, 5) === lb.slice(0, 5) || la.includes(lb) || lb.includes(la)) return true;
  if (x.en.has(lb) || y.en.has(la)) return true;
  for (const v of x.vi) if (y.vi.has(v)) return true;
  let n = 0; for (const e of x.en) if (y.en.has(e)) n++;
  return n >= 2;
}
const LINK = /\s(to|for|of|with|on|in|into|up|out|from|off|by|at|across|through)$/;
export function formOf(w, surface) {
  const s = surface.toLowerCase(), l = w.Lemma.toLowerCase();
  if (w.POS === 'phrase') return LINK.test(s) ? 'link' : 'free';
  if (w.POS === 'n') return /[^s]s$/.test(s) && (s !== l || /(ings|irts)$/.test(s)) ? 's' : 'base';
  if (w.POS !== 'v' || s === l) return 'base';
  return /ing$/.test(s) ? 'ing' : /s$/.test(s) ? 's' : 'ed';
}
// Số đáp án nhiễu lấy từ cột Distractors_3 trong mỗi câu (ít nhất 1, phần còn lại app tự chọn)
export const TU_COT = 2;
const HAVE = /\b(be|been|being|is|are|was|were|has|have|had|get|got)(\s+(not|also|been|being|\w+ly))*\s+$/i;
const vowel = t => /^[aeiou]/i.test(t);

// Các từ trong cột Distractors_3 của w, chia theo dạng của chỗ trống. good = khớp hoàn toàn, còn lại chỉ dùng khi thiếu
function fromSheet(db, w, occ, before) {
  db.byLemma ??= new Map(db.words.map(x => [x.POS + x.Lemma.toLowerCase(), x]));
  const perfect = HAVE.test(before), ph = w.POS === 'phrase', form = ph ? phraseForm(w.Lemma, occ.Surface_Form) : formOf(w, occ.Surface_Form), out = [];
  for (const l of (w.Distractors_3 ?? '').split(',').map(x => x.trim()).filter(Boolean)) {
    const o = db.byLemma.get(w.POS + l.toLowerCase());
    if (!o || o === w || clash(w.Lemma, o.Lemma)) continue;
    let text = o.Lemma, good = true;
    if (ph) { good = kind(o.Lemma) === kind(w.Lemma) && (form !== 's' || kind(o.Lemma) !== 'n' || countable(o.Lemma)); text = phrase(o.Lemma, good ? form : 'base', perfect); }
    else if (form !== 'base') {
      const real = o.occ.map(x => x.Surface_Form).find(t => formOf(o, t) === form);
      if (w.POS === 'v') text = form === 'ed' ? verb(o.Lemma, form, perfect) : real ?? verb(o.Lemma, form);
      else if (real || countable(o.Lemma)) text = real ?? plural(o.Lemma);
      else good = false;
    }
    out.push({ o, text, good });
  }
  return out;
}
export function options(db, w, occ, rnd = Math.random) {
  const form = formOf(w, occ.Surface_Form), parts = splitTarget(occ.Original_Sentence, occ.Surface_Form);
  const rest = parts.filter((_, i) => i % 2 === 0).join(' ').toLowerCase();
  const art = /\b(an?)\s+$/i.test(parts[0]), fits = t => !art || vowel(t) === vowel(occ.Surface_Form);
  const used = new Set([occ.Surface_Form.toLowerCase()]), pickd = [], pool = [];
  const fresh = t => !used.has(t.toLowerCase()) && !rest.includes(t.toLowerCase());

  // 1. Từ trong cột Distractors_3: khớp dạng và khớp a/an trước, luôn có ít nhất một
  const sheet = fromSheet(db, w, occ, parts[0]).filter(p => fresh(p.text)).map(p => ({ ...p, rank: (p.good ? 0 : 4) + (fits(p.text) ? 0 : 2) + rnd() })).sort((a, b) => a.rank - b.rank);
  for (const p of sheet) if (pickd.length < TU_COT && (!pickd.length || p.rank < 1)) { pickd.push(p); used.add(p.text.toLowerCase()); }

  // 2. Phần còn lại: cùng từ loại, cùng dạng, nghĩa khác hẳn
  for (const o of db.words) {
    if (o === w || o.POS !== w.POS || clash(w.Lemma, o.Lemma) || (w.POS === 'phrase' && kind(o.Lemma) !== kind(w.Lemma))) continue;
    if (w.POS === 'phrase' && kind(w.Lemma) === 'n' && !countable(o.Lemma) && phraseForm(w.Lemma, occ.Surface_Form) === 's') continue;
    const text = w.POS === 'phrase' ? phrase(o.Lemma, phraseForm(w.Lemma, occ.Surface_Form), HAVE.test(parts[0])) : o.occ.map(x => x.Surface_Form).find(t => formOf(o, t) === form);
    if (!text || !fresh(text) || !fits(text) || similar(w, o)) continue;
    // Ưu tiên cùng trình độ, khác chủ đề để ít khi có hai từ cùng điền được
    pool.push({ o, text, rank: (o.CEFR_Level === w.CEFR_Level ? 0 : 1) + (o.Topic !== w.Topic ? 0 : 1) + (w.POS === 'phrase' && formOf(o, o.Lemma) !== formOf(w, w.Lemma) ? 3 : 0) + rnd() });
  }
  pool.sort((a, b) => a.rank - b.rank);
  for (const p of pool) {
    if (pickd.length >= 3) break;
    if (pickd.some(q => q.o === p.o || similar(q.o, p.o)) || used.has(p.text.toLowerCase())) continue;
    pickd.push(p); used.add(p.text.toLowerCase());
  }
  // Chỗ trống là tính từ so sánh hơn (denser): đáp án nhiễu cũng phải là so sánh hơn
  if (w.POS === 'adj' && /er$/i.test(occ.Surface_Form) && occ.Surface_Form.toLowerCase() !== w.Lemma.toLowerCase()) for (const p of pickd) p.text = 'more ' + p.text;
  const big = /^[A-Z]/.test(occ.Surface_Form), show = t => big ? t[0].toUpperCase() + t.slice(1) : /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
  const list = [{ id: w.id, text: occ.Surface_Form, ok: true }, ...pickd.map(p => ({ id: p.o.id, text: show(p.text), ok: false }))];
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  // Có đáp án không hợp với "a" hoặc "an" đứng trước chỗ trống: màn hình sẽ ghi "a(n)" để không lộ đáp án
  list.an = art && list.some(x => vowel(x.text) !== vowel(occ.Surface_Form));
  return list;
}

/* ---------- Từ của ngày ----------
   Tính theo giờ Việt Nam để cả lớp thấy cùng một từ. DOI_LUC = 0 là đổi lúc 12 giờ đêm, 12 là 12 giờ trưa. */
export const DOI_LUC = 0;
const DAY = 864e5, SHIFT = (7 - DOI_LUC) * 36e5;
export const wordDay = (now = Date.now()) => Math.floor((now + SHIFT) / DAY);
export const nextWordAt = (now = Date.now()) => (wordDay(now) + 1) * DAY - SHIFT;
const hash = t => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.codePointAt(0), 16777619); h = Math.imul(h ^ h >>> 15, 2246822507); return (h ^ h >>> 13) >>> 0; };
export function wordOfDay(db, day = wordDay()) {
  // Chỉ lấy từ đơn, quan trọng; đi hết danh sách mới lặp lại
  const top = db.words.filter(w => w.POS !== 'phrase' && ['Direct Answer', 'Paraphrase Key'].includes(w.Question_Role)), list = top.length ? top : db.words;
  const order = list.map(w => [hash(w.id), w]).sort((a, b) => a[0] - b[0] || a[1].id.localeCompare(b[1].id));
  return order[day % order.length][1];
}
