// Bảng chọn thay cho giao diện <select> mặc định. <select> gốc vẫn giữ giá trị và phát sự kiện "change".
let openOne = null, count = 0;
document.addEventListener('pointerdown', e => { if (openOne && !openOne.box.contains(e.target)) openOne.close(); });

export function dressSelect(sel, labelId) {
  const id = `chon-${++count}`, box = document.createElement('div'), btn = document.createElement('button'), list = document.createElement('div');
  box.className = 'pick'; btn.type = 'button'; list.className = 'menu'; list.id = id; list.hidden = true;
  btn.setAttribute('role', 'combobox'); btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', id);
  list.setAttribute('role', 'listbox');
  const value = document.createElement('span'); value.id = id + '-v'; btn.append(value);
  if (labelId) { btn.setAttribute('aria-labelledby', `${labelId} ${value.id}`); list.setAttribute('aria-labelledby', labelId); }
  else { const t = sel.getAttribute('aria-label') ?? ''; btn.setAttribute('aria-label', t); list.setAttribute('aria-label', t); }
  sel.replaceWith(box); box.append(btn, list, sel); sel.hidden = true;

  let items = [], at = -1, typed = '', typedAt = 0;
  // Phần sao đầu dòng được tô màu riêng
  const fill = (el, text) => {
    const m = /^([★☆]+)\s*(.*)$/.exec(text);
    if (!m) return void (el.textContent = text);
    const s = document.createElement('span'); s.className = 'stars'; s.textContent = m[1]; s.setAttribute('aria-hidden', 'true');
    el.replaceChildren(s, ' ' + m[2]);
  };
  const sync = () => { fill(value, sel.selectedOptions[0]?.text ?? ''); btn.disabled = sel.disabled; };
  const move = i => {
    items[at]?.classList.remove('at');
    at = Math.max(0, Math.min(items.length - 1, i));
    const el = items[at]; if (!el) return;
    el.classList.add('at'); btn.setAttribute('aria-activedescendant', el.id);
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop - 34;
    else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight + 6;
  };
  const close = () => { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.removeAttribute('aria-activedescendant'); if (openOne?.box === box) openOne = null; };
  const choose = i => {
    close(); btn.focus();
    if (i < 0 || i === sel.selectedIndex) return;
    sel.selectedIndex = i; sel.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const open = () => {
    openOne?.close(); list.replaceChildren(); items = [];
    let group = null;
    for (const o of sel.options) {
      const g = o.parentElement.tagName === 'OPTGROUP' ? o.parentElement : null;
      if (g && g !== group) { const h = document.createElement('div'); h.className = 'head'; h.textContent = g.label; h.setAttribute('role', 'presentation'); list.append(h); }
      group = g;
      const el = document.createElement('div'), i = items.length;
      el.id = `${id}-${i}`; el.className = 'opt'; el.setAttribute('role', 'option'); el.setAttribute('aria-selected', String(o.selected)); fill(el, o.text);
      el.onclick = () => choose(i); el.onpointermove = e => { if (e.pointerType === 'mouse' && at !== i) move(i); };
      items.push(el); list.append(el);
    }
    list.hidden = false; btn.setAttribute('aria-expanded', 'true'); btn.focus(); openOne = { box, close };
    // Mở lên trên nếu phía dưới không đủ chỗ
    const r = btn.getBoundingClientRect(), below = innerHeight - r.bottom - 16, above = r.top - 16, need = Math.min(list.scrollHeight + 4, 440), up = below < need && above > below;
    list.classList.toggle('up', up); list.style.maxHeight = Math.max(140, Math.min(440, up ? above : below)) + 'px';
    move(sel.selectedIndex);
  };
  btn.onclick = () => list.hidden ? open() : close();
  btn.onkeydown = e => {
    const k = e.key, shut = list.hidden;
    if (e.ctrlKey || e.metaKey) return;
    if (shut) { if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); open(); } return; }
    if (k === 'Tab') return close();
    if (k === 'Escape') close();
    else if (k === 'Enter' || (k === ' ' && !typed)) choose(at);
    else if (k === 'ArrowDown') move(at + 1);
    else if (k === 'ArrowUp') move(at - 1);
    else if (k === 'Home') move(0);
    else if (k === 'End') move(items.length - 1);
    else if (k.length === 1) { // gõ chữ để nhảy tới mục
      if (e.timeStamp - typedAt > 800) typed = '';
      typed += k.toLowerCase(); typedAt = e.timeStamp;
      const i = items.findIndex(x => x.textContent.replace(/^[★☆\s]+/, '').toLowerCase().startsWith(typed)); if (i >= 0) move(i);
      setTimeout(() => { typed = ''; }, 800);
    } else return;
    e.preventDefault(); e.stopPropagation();
  };
  sel.addEventListener('change', sync); sel.sync = sync; sync();
}
