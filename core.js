// Phần xử lý dữ liệu, không đụng tới giao diện.
export const SHEET_ID = '1ZsHrewfrrOmqsBOg6A6V-woqq3Vu_ZAs0__vCSIDLc4';
export const TABS = {
  words: ['1_Vocab_Master', ['vocab_id', 'Lemma', 'POS', 'IPA', 'Meaning_VI', 'Definition_EN', 'CEFR_Level', 'Target_Band', 'Topic', 'Question_Role', 'Primary_Sentence']],
  occ: ['2_Occurrences', ['vocab_id', 'Surface_Form', 'Passage_ID', 'Original_Sentence']],
  passages: ['3_Passages_Index', ['Passage_ID', 'Cam_Book', 'Test_Num', 'Passage_Num', 'Passage_Title']],
};
export const STEPS = [1, 3, 7, 16, 35]; // số ngày chờ sau mỗi lần nhớ đúng
export const KNOWN = 3; // từ mức này trở lên coi là đã thuộc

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
   w: { id: [mức, ngày đến hạn, đúng, sai, lần cuối] }, p: { bài: [đúng, sai] }, d: { ngày: [đúng, sai] } */
export const emptyState = () => ({ v: 1, w: {}, p: {}, d: {} });

export function cleanState(raw) {
  if (!raw || raw.v !== 1 || typeof raw.w !== 'object') throw new Error('Dữ liệu sao lưu không đúng định dạng');
  const s = emptyState(), date = /^\d{4}-\d\d-\d\d$/, n = x => Number.isInteger(x) && x >= 0;
  for (const [k, a] of Object.entries(raw.w ?? {})) if (Array.isArray(a) && n(a[0]) && a[0] <= STEPS.length && date.test(a[1]) && n(a[2]) && n(a[3]) && date.test(a[4])) s.w[k] = a.slice(0, 5);
  for (const [k, a] of Object.entries(raw.p ?? {})) if (Array.isArray(a) && n(a[0]) && n(a[1])) s.p[k] = a.slice(0, 2);
  for (const [k, a] of Object.entries(raw.d ?? {})) if (date.test(k) && Array.isArray(a) && n(a[0]) && n(a[1])) s.d[k] = a.slice(0, 2);
  return s;
}

// retry = thẻ vừa sai quay lại trong cùng phiên: không tính vào tỷ lệ đúng/sai
export function record(s, id, pid, ok, retry, today) {
  const w = s.w[id] ?? [0, today, 0, 0, today];
  if (retry) {
    if (ok && w[0] === 0) { w[0] = 1; w[1] = addDays(today, STEPS[0]); }
  } else {
    if (!ok) { w[0] = 0; w[1] = today; }
    else if (w[1] <= today) { w[0] = Math.min(w[0] + 1, STEPS.length); w[1] = addDays(today, STEPS[w[0] - 1]); }
    // Nhớ đúng khi chưa đến hạn: chỉ ghi thống kê, không đẩy lịch đi xa hơn
    const i = ok ? 0 : 1;
    w[2 + i]++;
    (s.p[pid] ??= [0, 0])[i]++;
    (s.d[today] ??= [0, 0])[i]++;
  }
  w[4] = today; s.w[id] = w;
}

/* ---------- Lọc và xếp thẻ ---------- */
export const isHard = a => !!a && a[3] > 0 && a[3] >= a[2];
export const NO_FILTER = { topic: '', level: '', cam: '', pass: '', role: '', status: 'smart' };

const inPassage = (x, f) => (!f.cam || x.Passage_ID.startsWith(f.cam + '_')) && (!f.pass || (x.Passage_ID + '_').startsWith(f.pass + '_'));

export function match(db, f) {
  return db.words.filter(w => (!f.topic || w.Topic === f.topic) && (!f.level || w.CEFR_Level === f.level)
    && (!f.role || w.Question_Role === f.role) && (!(f.cam || f.pass) || w.occ.some(x => inPassage(x, f))));
}

export function pick(db, s, f, today) {
  const all = match(db, f), due = [], fresh = [], hard = [];
  for (const w of all) {
    const a = s.w[w.id];
    if (!a) fresh.push(w); else if (a[1] <= today) due.push(w);
    if (isHard(a)) hard.push(w);
  }
  due.sort((a, b) => s.w[a.id][1].localeCompare(s.w[b.id][1]));
  hard.sort((a, b) => s.w[b.id][3] - s.w[a.id][3]);
  const seen = all.filter(w => s.w[w.id]).sort((a, b) => s.w[a.id][4].localeCompare(s.w[b.id][4]));
  const list = { smart: [...due, ...fresh], new: fresh, due, hard, all: [...fresh, ...seen] }[f.status];
  return { all, due, fresh, hard, list };
}

// Mỗi lần ôn lại đổi sang câu khác nếu từ có nhiều câu
export function pickOcc(w, s, f) {
  const fit = w.occ.filter(x => inPassage(x, f)), a = s.w[w.id];
  return fit[(a ? a[2] + a[3] : 0) % fit.length] ?? w.occ[0];
}

/* ---------- Thống kê ---------- */
export function groupStats(db, s, by) {
  const g = new Map(), row = (k, label) => g.get(k) ?? g.set(k, { key: k, label, right: 0, wrong: 0, known: 0, seen: 0, total: 0 }).get(k);
  const add = (r, w) => { const a = s.w[w.id]; r.total++; if (a) { r.seen++; if (a[0] >= KNOWN) r.known++; } return a; };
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
export const rate = r => r.right + r.wrong ? r.right / (r.right + r.wrong) : null;

export function streak(s, today) {
  let d = s.d[today] ? today : addDays(today, -1), n = 0;
  while (s.d[d]) { n++; d = addDays(d, -1); }
  return n;
}
export function forecast(db, s, today) {
  const days = Array.from({ length: 7 }, (_, i) => ({ day: addDays(today, i), n: 0 }));
  for (const w of db.words) {
    const a = s.w[w.id]; if (!a) continue;
    const slot = a[1] <= today ? days[0] : days.find(d => d.day === a[1]);
    if (slot) slot.n++;
  }
  return days;
}
export const hardWords = (db, s) => db.words.filter(w => s.w[w.id]?.[3]).sort((a, b) => s.w[b.id][3] - s.w[a.id][3] || s.w[a.id][2] - s.w[b.id][2]);
