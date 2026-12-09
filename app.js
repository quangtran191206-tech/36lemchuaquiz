'use strict';
/* =========================================================
   Nihongo Study – ứng dụng học từ vựng kiểu thẻ ghi nhớ
   Chức năng: Thư viện, Tạo/Sửa học phần, Nhập dữ liệu,
   Thẻ ghi nhớ, Học, Kiểm tra, Ghép thẻ, Viết / Chính tả.
   Không giới hạn lượt dùng – toàn bộ chạy trên trình duyệt.
   ========================================================= */

/* ---------------- Tiện ích ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nl2br = s => esc(s).replace(/\n/g, '<br>');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const shuffle = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sample = (arr, n) => shuffle(arr).slice(0, n);
const fmtTime = sec => sec.toFixed(1) + ' giây';
const sizeClass = t => (t.length > 120 ? 'sm' : t.length > 30 ? 'md' : 'lg');

const LANGS = [
  ['ja-JP', 'Tiếng Nhật'], ['vi-VN', 'Tiếng Việt'], ['en-US', 'Tiếng Anh'],
  ['zh-CN', 'Tiếng Trung'], ['ko-KR', 'Tiếng Hàn'], ['fr-FR', 'Tiếng Pháp'], ['de-DE', 'Tiếng Đức'],
];
const langName = code => (LANGS.find(l => l[0] === code) || [, code])[1];

// [khoá, tên, biểu tượng, màu nền, hoa văn, màu hoa văn, mô tả]
const MODES = [
  ['flashcards', 'Thẻ ghi nhớ', '🃏', 'pink', 'plus', '#a8b1ff|#4255ff', 'Lật thẻ, ôn nhanh, đánh dấu thẻ đã biết và chưa biết.'],
  ['learn', 'Học', '🧠', 'green', 'cross', '#18ae79|#98f1d1', 'Trắc nghiệm rồi tự luận, học theo vòng đến khi thành thạo.'],
  ['test', 'Kiểm tra', '📝', 'yellow', 'basket', '#ffcd1f|#ff8f3f', 'Đúng/sai, trắc nghiệm, tự luận, ghép nối. Chấm điểm ngay.'],
  ['match', 'Ghép thẻ', '🧩', 'lavender', 'tartan', '#c4b5fd|#4255ff', 'Ghép thuật ngữ với nghĩa, đua với kỷ lục của chính mình.'],
  ['write', 'Viết / Chính tả', '✍️', 'sky', 'steps', '#4255ff|#98e3ff', 'Gõ đáp án, hoặc nghe phát âm rồi viết lại cho đúng.'],
];

/* ---------- So sánh đáp án (dễ tính như Quizlet) ---------- */
// Chuẩn hoá: NFKC (toàn/bán độ rộng), chữ thường, katakana -> hiragana, bỏ dấu câu & khoảng trắng
function norm(s) {
  let t = String(s ?? '').normalize('NFKC').toLowerCase();
  t = t.replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  const stripped = t.replace(/[\s\p{P}\p{S}]/gu, '');
  return stripped || t.trim();
}
// Các cách viết được chấp nhận: toàn bộ, bỏ phần trong ngoặc, phần trong ngoặc, từng phần ngăn bởi / ; , 、
function variants(answer) {
  const out = new Set();
  const add = x => { const n = norm(x); if (n) out.add(n); };
  const noParen = s => s.replace(/[（(\[［【][^）)\]］】]*[）)\]］】]/g, ' ');
  const inParen = s => [...s.matchAll(/[（(\[［【]([^）)\]］】]*)[）)\]］】]/g)].map(m => m[1]);
  const base = String(answer ?? '');
  [base, ...base.split(/[\/;,、；，\n]/)].forEach(part => {
    add(part); add(noParen(part)); inParen(part).forEach(add);
  });
  return out;
}
const isCorrect = (given, answer) => { const n = norm(given); return !!n && variants(answer).has(n); };

/* ---------- Phát âm (Text-to-Speech) ---------- */
function speak(text, lang) {
  if (!('speechSynthesis' in window) || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(String(text));
  u.lang = lang || 'ja-JP';
  const v = speechSynthesis.getVoices().find(v => v.lang.replace('_', '-').toLowerCase().startsWith(u.lang.slice(0, 2).toLowerCase()));
  if (v) u.voice = v;
  u.rate = 0.9;
  speechSynthesis.speak(u);
}
if ('speechSynthesis' in window) speechSynthesis.getVoices();

/* ---------- Toast & Modal ---------- */
let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}
let currentModal = null;
function openModal(title, body, { wide = false, onMount } = {}) {
  closeModal();
  const el = document.createElement('div');
  el.className = 'modal-back';
  el.innerHTML = `<div class="modal ${wide ? 'wide' : ''}"><div class="modal-head"><h3>${title}</h3><button class="icon-btn" data-close title="Đóng">✕</button></div><div class="modal-body">${body}</div></div>`;
  el.addEventListener('mousedown', e => { if (e.target === el) closeModal(); });
  el.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal(); });
  document.body.appendChild(el);
  currentModal = el;
  onMount && onMount(el);
  return el;
}
function closeModal() { if (currentModal) { currentModal.remove(); currentModal = null; } }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && currentModal) closeModal(); });

/* ---------------- Lưu trữ ---------------- */
const KEY = 'nihongo-study-v1';
let DB;
function loadDB() {
  try { DB = JSON.parse(localStorage.getItem(KEY)); } catch { DB = null; }
  if (!DB || !Array.isArray(DB.sets)) { DB = { sets: [], prefs: {} }; saveDB(); }
  // Xoá học phần mẫu N5 cũ (nếu còn)
  if (!DB.demoRemoved) { DB.sets = DB.sets.filter(s => s.title !== 'Tiếng Nhật N5 – Từ vựng cơ bản (mẫu)'); DB.demoRemoved = true; saveDB(); }
  DB.prefs = DB.prefs || {};
  DB.sets.forEach(fixSet);
}
function fixSet(s) {
  s.id = s.id || uid();
  s.title = s.title || 'Không có tiêu đề';
  s.desc = s.desc || '';
  s.termLang = s.termLang || 'ja-JP';
  s.defLang = s.defLang || 'vi-VN';
  s.cards = (s.cards || []).map(c => ({ id: c.id || uid(), term: c.term || '', def: c.def || '', starred: !!c.starred }));
  s.learn = s.learn || {};
  s.createdAt = s.createdAt || Date.now();
  s.updatedAt = s.updatedAt || Date.now();
  return s;
}
function saveDB() {
  try { localStorage.setItem(KEY, JSON.stringify(DB)); }
  catch { toast('Không lưu được dữ liệu (bộ nhớ trình duyệt đầy?)'); }
}
const getSet = id => DB.sets.find(s => s.id === id);
const getPref = (set, mode, def) => Object.assign({}, def, DB.prefs[set.id + ':' + mode]);
const setPref = (set, mode, val) => { DB.prefs[set.id + ':' + mode] = val; saveDB(); };
function pool(set, starredOnly) {
  const st = set.cards.filter(c => c.starred);
  return starredOnly && st.length ? st : set.cards;
}
function stats(set, cards = set.cards) {
  let mastered = 0, familiar = 0;
  cards.forEach(c => { const l = set.learn[c.id] || 0; if (l >= 2) mastered++; else if (l === 1) familiar++; });
  return { mastered, familiar, fresh: cards.length - mastered - familiar, total: cards.length };
}
function progressBar(st) {
  const p = n => (st.total ? (n / st.total) * 100 : 0);
  return `<div class="pbar"><div class="p-mastered" style="width:${p(st.mastered)}%"></div><div class="p-familiar" style="width:${p(st.familiar)}%"></div></div>`;
}
function legend(st) {
  return `<div class="legend"><span><i style="background:var(--good)"></i>Đã thành thạo: ${st.mastered}</span><span><i style="background:var(--warn)"></i>Đang học: ${st.familiar}</span><span><i style="background:var(--surface-2);border:1px solid var(--border)"></i>Chưa học: ${st.fresh}</span></div>`;
}
// Tạo câu hỏi / đáp án theo chiều "trả lời bằng"
function makeQA(set, c, answerWith) {
  const w = answerWith === 'both' ? (Math.random() < 0.5 ? 'term' : 'def') : answerWith;
  return w === 'term'
    ? { prompt: c.def, pLang: set.defLang, pLab: 'Định nghĩa', answer: c.term, aLang: set.termLang, aKey: 'term', aLab: 'Thuật ngữ' }
    : { prompt: c.term, pLang: set.termLang, pLab: 'Thuật ngữ', answer: c.def, aLang: set.defLang, aKey: 'def', aLab: 'Định nghĩa' };
}
// Lấy các đáp án nhiễu (khác nghĩa) từ cả học phần
function distractors(set, c, qa, n) {
  const seen = new Set([norm(qa.answer)]);
  const out = [];
  shuffle(set.cards).forEach(x => {
    if (x.id === c.id || out.length >= n) return;
    const k = norm(x[qa.aKey]);
    if (!k || seen.has(k)) return;
    seen.add(k); out.push(x[qa.aKey]);
  });
  return out;
}
const speakBtn = (text, lang) => `<button class="icon-btn" data-speak="${esc(text)}" data-lang="${esc(lang)}" title="Phát âm">🔊</button>`;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-speak]');
  if (b) { e.stopPropagation(); speak(b.dataset.speak, b.dataset.lang); }
}, true);

/* ---------------- Chữ pixel (font 5×7 tự vẽ, ô 5×4 hơi bẹt ngang) ---------------- */
const PIX_FONT = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  'Q': ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  'U': ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  'I': ['111', '010', '010', '010', '010', '010', '111'],
  'Z': ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  ':': ['0', '1', '1', '0', '1', '1', '0'],
  '.': ['00', '00', '00', '00', '00', '11', '11'],
  '-': ['000', '000', '000', '111', '000', '000', '000'],
  ' ': ['00', '00', '00', '00', '00', '00', '00'],
};
const CW = 5, CH = 4; // tỉ lệ một ô pixel (rộng 5 : cao 4)
// Bản đậm: mỗi nét dày thêm một ô sang phải
const boldGlyph = g => g.map(row => [...row + '0'].map((b, i) => (b === '1' || row[i - 1] === '1' ? '1' : '0')).join(''));
function glyphCells(text, bold = false) {
  let x = 0;
  const cells = [];
  [...String(text).toUpperCase()].forEach(ch => {
    let g = PIX_FONT[ch] || PIX_FONT[' '];
    if (bold && ch !== ' ') g = boldGlyph(g);
    g.forEach((row, y) => [...row].forEach((b, i) => { if (b === '1') cells.push({ x: x + i, y }); }));
    x += g[0].length + 1;
  });
  return { cells, cols: Math.max(1, x - 1) };
}
function pixSVG(text, anim = false, bold = false) {
  const { cells, cols } = glyphCells(text, bold);
  let body;
  if (anim) {
    body = cells.map(c => `<rect x="${c.x * CW}" y="${c.y * CH}" width="${CW + .05}" height="${CH + .05}" style="--d:${Math.round(Math.random() * 700)}ms"/>`).join('');
  } else {
    // gộp các ô liền nhau trên cùng hàng cho nét liền, không hở
    const rows = {};
    cells.forEach(c => (rows[c.y] = rows[c.y] || []).push(c.x));
    body = Object.entries(rows).map(([y, xs]) => {
      xs.sort((a, b) => a - b);
      let out = '', s = xs[0], p = xs[0];
      for (let k = 1; k <= xs.length; k++) {
        if (k < xs.length && xs[k] === p + 1) { p = xs[k]; continue; }
        out += `<rect x="${s * CW}" y="${y * CH}" width="${(p - s + 1) * CW}" height="${CH + .05}"/>`;
        if (k < xs.length) s = p = xs[k];
      }
      return out;
    }).join('');
  }
  return `<svg viewBox="0 0 ${cols * CW} ${7 * CH}" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}
const pix = (text, cls = '', anim = false, bold = false) => `<span class="pix ${anim ? 'anim' : ''} ${cls}" role="img" aria-label="${esc(text)}">${pixSVG(text, anim, bold)}</span>`;
const finePointer = () => !!(window.matchMedia && matchMedia('(pointer: fine)').matches);
const BAND = ['#4255ff', '#ffcd1f', '#18ae79', '#98e3ff']; // 4 màu dùng cho sóng chuyển trang & dải bậc thang

/* ---------------- Logo rung khi rê chuột vào ---------------- */
function initLogoJitter() {
  const logo = $('#logo');
  const { cells, cols } = glyphCells('36/QUIZ');
  logo.innerHTML = `<span class="pix" role="img" aria-label="36/QUIZ"><svg viewBox="0 0 ${cols * CW} ${7 * CH}" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">${cells.map(c => `<rect x="${c.x * CW}" y="${c.y * CH}" width="${CW + .05}" height="${CH + .05}"/>`).join('')}</svg></span>`;
  if (!finePointer()) return;
  let timer = 0;
  logo.addEventListener('mouseenter', () => {
    if (!motionOn()) return;
    const rects = $$('rect', logo);
    const dirs = [[5, 0], [-5, 0], [0, 4], [0, -4], [5, 4], [-5, -4]];
    let step = 0;
    clearInterval(timer);
    timer = setInterval(() => {
      step++;
      rects.forEach(r => {
        if (step > 3 || Math.random() > .3) { r.removeAttribute('transform'); return; }
        const [dx, dy] = dirs[Math.floor(Math.random() * dirs.length)];
        r.setAttribute('transform', `translate(${dx} ${dy})`);
      });
      if (step > 3) clearInterval(timer);
    }, 70);
  });
}

/* ---------------- Chữ lớn đầu trang bằng hạt pixel: tự ráp, đổi chữ, bị con trỏ đẩy ra ---------------- */
function initHeroCanvas(canvas, capEl, cycle) {
  const ctx = canvas.getContext('2d');
  const COLS = Math.max(...cycle.map(c => glyphCells(c.text, true).cols));
  const ROWS = 7;
  const SPARK = ['#4255ff', '#18ae79', '#ffcd1f', '#ff725b'];
  let W = 0, H = 0, cw = 0, ch = 0, idx = 0, parts = [], t0 = 0, dur = 1200, assembling = true;
  let px = -1e4, py = -1e4, raf = 0, inView = true, hold = 0;
  const easeAssemble = t => 1 - Math.pow(1 - t, 4);
  const easeMorph = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  const size = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; cw = W / COLS; ch = cw * CH / CW; H = ch * ROWS;
    canvas.style.height = H + 'px';
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const target = i => glyphCells(cycle[i].text, true).cells;
  const cellRect = (x, y) => {
    const x0 = Math.round(x * cw), y0 = Math.round(y * ch);
    ctx.fillRect(x0, y0, Math.round((x + 1) * cw) - x0, Math.round((y + 1) * ch) - y0);
  };

  function build(i, fromRandom) {
    const tc = target(i);
    const old = parts;
    if (fromRandom || !old.length) {
      parts = tc.map(c => ({ sx: Math.random() * COLS, sy: Math.random() * ROWS, tx: c.x, ty: c.y, x: c.x, y: c.y, vx: 0, vy: 0, d: Math.random() * 400, color: '#0a092d' }));
      assembling = true; dur = 1200;
    } else {
      const n = Math.max(old.length, tc.length);
      parts = Array.from({ length: n }, (_, k) => {
        const s = old[k % old.length], d = tc[k % tc.length];
        return { sx: s.x, sy: s.y, tx: d.x, ty: d.y, x: s.x, y: s.y, vx: 0, vy: 0, d: (d.x / COLS) * 300, color: Math.random() < .12 ? SPARK[Math.floor(Math.random() * 4)] : '#0a092d' };
      });
      assembling = false; dur = 900;
    }
    t0 = performance.now();
    capEl.textContent = cycle[i].caption;
    canvas.setAttribute('aria-label', cycle[i].text);
  }

  function drawStatic() {
    size();
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0a092d';
    target(0).forEach(c => cellRect(c.x, c.y));
    capEl.textContent = cycle[0].caption;
  }

  function frame(now) {
    raf = 0;
    if (!motionOn()) { drawStatic(); return; }
    const el = now - t0, R = cw * 3, ease = assembling ? easeAssemble : easeMorph;
    ctx.clearRect(0, 0, W, H);
    parts.forEach(p => {
      const lt = Math.min(1, Math.max(0, (el - p.d) / dur));
      const e = ease(lt);
      const bx = p.sx + (p.tx - p.sx) * e, by = p.sy + (p.ty - p.sy) * e;
      let tx = 0, ty = 0;
      if (px > -5000) {
        const dx = (bx + .5) * cw - px, dy = (by + .5) * ch - py, dist = Math.hypot(dx, dy);
        if (dist > .001 && dist < R) { const push = (1 - dist / R) * 1.5; tx = (dx / dist) * push; ty = (dy / dist) * push; }
      }
      p.vx = (p.vx + (tx - (p.x - bx)) * .12) * .8;
      p.vy = (p.vy + (ty - (p.y - by)) * .12) * .8;
      p.x = bx + (p.x - bx) + p.vx;
      p.y = by + (p.y - by) + p.vy;
      if (lt >= 1 && p.color !== '#0a092d' && Math.random() < .02) p.color = '#0a092d';
      ctx.fillStyle = p.color;
      cellRect(p.x, p.y);
    });
    if (inView) raf = requestAnimationFrame(frame);
  }
  const start = () => { if (!raf && motionOn() && inView) raf = requestAnimationFrame(frame); };
  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
  const next = () => {
    clearTimeout(hold);
    if (!motionOn()) return;
    hold = setTimeout(() => { if (!document.hidden && inView) { idx = (idx + 1) % cycle.length; build(idx, false); } next(); }, 3200 + dur);
  };

  size();
  if (motionOn()) { build(0, true); start(); next(); } else drawStatic();

  canvas.addEventListener('click', () => { if (!motionOn()) return; idx = (idx + 1) % cycle.length; build(idx, false); next(); });
  if (finePointer()) {
    canvas.addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; }, { passive: true });
    canvas.addEventListener('pointerleave', () => { px = py = -1e4; });
  }
  const io = new IntersectionObserver(es => es.forEach(e => { inView = e.isIntersecting; inView ? start() : stop(); }));
  io.observe(canvas);
  const onResize = () => { size(); if (!motionOn()) drawStatic(); };
  window.addEventListener('resize', onResize);
  const onMotion = () => { if (motionOn()) { idx = 0; build(0, true); start(); next(); } else { stop(); clearTimeout(hold); drawStatic(); } };
  window.addEventListener('motionchange', onMotion);
  onCleanup(() => { stop(); clearTimeout(hold); io.disconnect(); window.removeEventListener('resize', onResize); window.removeEventListener('motionchange', onMotion); });
}

/* ---------------- Thẻ chế độ: hoa văn dệt pixel chạy 6 nhịp ---------------- */
const WEAVES = {
  plus: (x, y, p) => { const a = (x + p) % 6, b = (y + p) % 6; return (a === 1 && b <= 2) || (b === 1 && a <= 2) || (a === 4 && b >= 3) || (b === 4 && a >= 3); },
  cross: (x, y, p) => (x + p) % 4 === 1 || (y + p) % 4 === 1,
  basket: (x, y, p) => { const a = (x + p) % 4, b = (y + p) % 4; const blk = (Math.floor((x + p) / 4) + Math.floor((y + p) / 4)) % 2 === 0; return blk ? b % 2 === 0 : a % 2 === 0; },
  tartan: (x, y, p) => { const a = (x + p) % 4, b = (y + p) % 4; return (a < 2) !== (b < 2) || (a === 1 && b === 1); },
  steps: (x, y, p) => (x + y + p) % 6 < 2 || (x - y + 60 + p) % 6 === 0,
};
const WEAVE_COLS = 20, WEAVE_ROWS = 12, WEAVE_CELL = 4;
function weaveSVG(kind, a, b, phase) {
  let out = `<rect width="${WEAVE_COLS * WEAVE_CELL}" height="${WEAVE_ROWS * WEAVE_CELL}" fill="${a}"/>`;
  for (let y = 0; y < WEAVE_ROWS; y++) for (let x = 0; x < WEAVE_COLS; x++) {
    if (WEAVES[kind](x, y, phase)) out += `<rect x="${x * WEAVE_CELL}" y="${y * WEAVE_CELL}" width="${WEAVE_CELL}" height="${WEAVE_CELL}" fill="${b}"/>`;
  }
  return out;
}
function initTracks(root = app) {
  const plays = [];
  $$('.track[data-weave]', root).forEach(card => {
    const svg = $('svg', card);
    const { weave, ca, cb } = card.dataset;
    let busy = false, timer = 0;
    svg.innerHTML = weaveSVG(weave, ca, cb, 0);
    const play = () => {
      if (!motionOn() || busy) return;
      busy = true;
      let step = 0;
      timer = setInterval(() => {
        step++;
        svg.innerHTML = weaveSVG(weave, ca, cb, step % 6);
        if (step >= 6) { clearInterval(timer); svg.innerHTML = weaveSVG(weave, ca, cb, 0); busy = false; }
      }, 90);
    };
    card.addEventListener('mouseenter', play);
    card.addEventListener('focus', play);
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.disconnect(); play(); } }), { threshold: .4 });
    io.observe(card);
    onCleanup(() => { io.disconnect(); clearInterval(timer); });
    plays.push(play);
  });
  if (!plays.length) return;
  // lúc rảnh, thỉnh thoảng một thẻ tự chạy
  const idle = setInterval(() => { if (motionOn() && !document.hidden) plays[Math.floor(Math.random() * plays.length)](); }, 6000);
  onCleanup(() => clearInterval(idle));
}

/* ---------------- Hiệu ứng: bật / tắt ---------------- */
const motionOn = () => !document.documentElement.classList.contains('no-motion');
function applyMotion(on) {
  document.documentElement.classList.toggle('no-motion', !on);
  $('#motionBtn').textContent = `(Hiệu ứng: ${on ? 'bật' : 'tắt'})`;
  $('#motionBtn2').textContent = `(Hiệu ứng: ${on ? 'bật' : 'tắt'})`;
  const f = $('#motionBtn3'); if (f) f.textContent = `(Hiệu ứng: ${on ? 'bật' : 'tắt'})`;
}
function toggleMotion() {
  const on = !motionOn();
  DB.prefs.motion = on; saveDB(); applyMotion(on);
  if (!on) $$('.reveal, .reveal-text, .pix.anim').forEach(el => { el.classList.remove('pending'); el.classList.add('in'); });
  window.dispatchEvent(new Event('motionchange'));
}

/* ---------------- Thanh trên & nút (Lên đầu) đổi màu theo khối đang cuộn qua ---------------- */
function themeAt(y) {
  for (const s of document.querySelectorAll('[data-theme]')) {
    const r = s.getBoundingClientRect();
    if (r.top <= y && r.bottom > y) return s.dataset.theme;
  }
  return 'sodium';
}
function syncHeader() {
  $('#topbar').className = 'topbar theme-' + themeAt(28) + (scrollY > 8 ? ' scrolled' : '');
  const tb = $('#topBtn');
  tb.className = 'top-btn u-anim theme-' + themeAt(innerHeight - 20) + (scrollY >= innerHeight ? ' show' : '');
}
window.addEventListener('scroll', syncHeader, { passive: true });
window.addEventListener('resize', syncHeader);

/* ---------------- Xuất hiện khi cuộn (theo nấc), đếm số ---------------- */
let revealIO = null;
function enhance() {
  if (revealIO) revealIO.disconnect();
  const targets = $$('.reveal, .reveal-text, .pix.anim, [data-count]');
  if (!motionOn() || !('IntersectionObserver' in window)) {
    targets.forEach(el => { el.classList.add('in'); if (el.dataset.count != null) setCount(el, +el.dataset.count); });
    return;
  }
  targets.forEach(el => { if (!el.classList.contains('in')) el.classList.add('pending'); });
  revealIO = new IntersectionObserver(entries => {
    let batch = 0;
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target;
      const delay = Math.min(batch++, 7) * 90;
      setTimeout(() => {
        el.classList.remove('pending'); el.classList.add('in');
        if (el.dataset.count != null) countUp(el);
      }, delay);
      revealIO.unobserve(el);
    });
  }, { threshold: 0, rootMargin: "0px 0px -8% 0px" });
  targets.forEach(el => revealIO.observe(el));
}
const setCount = (el, v) => { el.innerHTML = pixSVG(String(v).padStart(+el.dataset.pad || 2, '0'), false, true); };
function countUp(el) {
  // đếm mượt trong ~1.2 giây, chậm dần ở cuối; các số lần lượt chạy sau nhau
  const n = +el.dataset.count, wait = (+el.dataset.i || 0) * 120, dur = 1200;
  const ease = t => 1 - Math.pow(1 - t, 4);
  setTimeout(() => {
    const t0 = performance.now();
    let last = -1;
    const tick = now => {
      if (!el.isConnected) return;
      const p = Math.min(1, (now - t0) / dur), v = Math.round(n * ease(p));
      if (v !== last) { last = v; setCount(el, v); }
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, wait);
}

/* ---------------- Sóng ô màu quét chéo khi chuyển trang / mở menu ---------------- */
let wipeActive = false;
function playWipe(onFull) {
  if (!motionOn() || wipeActive) { onFull && onFull(); return; }
  wipeActive = true;
  const c = document.createElement('canvas');
  c.className = 'wipe';
  document.body.appendChild(c);
  const w = innerWidth, h = innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cell = w >= 768 ? 48 : 32, cols = Math.ceil(w / cell), rows = Math.ceil(h / cell);
  const maxDiag = cols + rows - 2 || 1, t0 = performance.now(), HALF = 420, SPREAD = 6;
  const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  let swapped = false;
  // mỗi ô phóng to (lúc vào) rồi thu nhỏ (lúc ra) theo đường chéo, mượt thay vì bật tắt
  const paint = (p, grow) => {
    const front = ease(p) * (maxDiag + SPREAD);
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      const d = q + r;
      let k = Math.min(1, Math.max(0, (front - d) / SPREAD));
      if (!grow) k = 1 - k;
      if (k <= 0) continue;
      const sz = cell * k, off = (cell - sz) / 2;
      ctx.fillStyle = BAND[d % 4];
      ctx.fillRect(q * cell + off, r * cell + off, sz + .5, sz + .5);
    }
  };
  const step = now => {
    const el = now - t0;
    ctx.clearRect(0, 0, w, h);
    if (el < HALF) { paint(el / HALF, true); requestAnimationFrame(step); return; }
    if (!swapped) { swapped = true; onFull && onFull(); }
    const p = Math.min(1, (el - HALF) / HALF);
    paint(p, false);
    if (p < 1) requestAnimationFrame(step); else { c.remove(); wipeActive = false; }
  };
  requestAnimationFrame(step);
  // phòng khi tab bị ẩn và requestAnimationFrame không chạy
  setTimeout(() => { if (!swapped) { swapped = true; onFull && onFull(); } if (c.isConnected && document.hidden) { c.remove(); wipeActive = false; } }, 1200);
}

/* ---------------- Menu toàn màn hình, cuộn tới khối ---------------- */
function openMenu() { playWipe(() => { document.body.classList.add('menu-open'); $('#menuClose').focus(); }); }
function closeMenu() { document.body.classList.remove('menu-open'); }
function jumpTo(id) {
  closeMenu();
  const go = () => { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: motionOn() ? 'smooth' : 'auto' }); };
  if (location.hash.replace(/^#\/?/, '') !== '') { location.hash = '#/'; setTimeout(go, 700); } else go();
}
function initChrome() {
  initLogoJitter();
  $('#footPix').innerHTML = pix('36/QUIZ', 'pix-fill', false, true);
  $('#stairs').innerHTML = Array.from({ length: 96 }, (_, i) => { const h = 1 + Math.floor(i / 12); return `<rect x="${i}" y="${8 - h}" width="1.02" height="${h}" fill="${BAND[Math.floor(i / 4) % 4]}"/>`; }).join('');
  applyMotion(DB.prefs.motion ?? !matchMedia('(prefers-reduced-motion: reduce)').matches);
  ['#motionBtn', '#motionBtn2', '#motionBtn3'].forEach(s => $(s) && $(s).addEventListener('click', toggleMotion));
  $('#menuBtn').addEventListener('click', openMenu);
  $('#menuClose').addEventListener('click', closeMenu);
  $('#mnav').addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  const toTop = () => window.scrollTo({ top: 0, behavior: motionOn() ? 'smooth' : 'auto' });
  $('#toTop').addEventListener('click', toTop);
  $('#topBtn').addEventListener('click', toTop);
  document.addEventListener('click', e => {
    const j = e.target.closest('[data-jump]');
    if (j) { e.preventDefault(); jumpTo(j.dataset.jump); }
    if (e.target.closest('.mnav a')) closeMenu();
  });
}
function afterRoute(page) {
  app.className = app.querySelector(':scope > .sec') ? 'full' : 'boxed';
  if (motionOn()) { void app.offsetWidth; app.classList.add('page-in'); }
  $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === page));
  closeMenu();
  initTracks();
  enhance();
  syncHeader();
}

/* ---------------- Router ---------------- */
const app = $('#app');
let cleanups = [];
const onCleanup = fn => cleanups.push(fn);
function runCleanup() {
  cleanups.forEach(fn => { try { fn(); } catch { } });
  cleanups = [];
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
function onKey(fn) {
  const h = e => { if (currentModal || e.ctrlKey || e.metaKey || e.altKey) return; fn(e); };
  document.addEventListener('keydown', h);
  onCleanup(() => document.removeEventListener('keydown', h));
}
const inField = e => e.target.matches && e.target.matches('input, textarea, select');
function later(fn, ms) { const t = setTimeout(fn, ms); onCleanup(() => clearTimeout(t)); return t; }

let firstRender = true;
function route() {
  const run = () => {
    renderRoute();
    const [a] = location.hash.replace(/^#\/?/, '').split('/');
    afterRoute(!a ? 'home' : a === 'new' ? 'new' : 'set');
  };
  if (firstRender || !motionOn()) { firstRender = false; run(); } else playWipe(run);
}
function renderRoute() {
  runCleanup();
  closeModal();
  window.scrollTo(0, 0);
  const [a, id, mode, extra] = location.hash.replace(/^#\/?/, '').split('/');
  if (!a) return viewLibrary();
  if (a === 'new') return viewEditor(null);
  if (a === 'set') {
    const set = getSet(id);
    if (!set) return viewNotFound();
    if (mode && mode !== 'edit') { set.studiedAt = Date.now(); saveDB(); }
    if (mode && mode !== 'edit' && !set.cards.length) return viewEmptySet(set);
    switch (mode || '') {
      case '': return viewSet(set);
      case 'edit': return viewEditor(set, extra === 'import');
      case 'flashcards': return viewFlashcards(set);
      case 'learn': return viewLearn(set);
      case 'test': return viewTest(set);
      case 'match': return viewMatch(set);
      case 'write': return viewWrite(set);
    }
  }
  viewNotFound();
}
window.addEventListener('hashchange', route);

function viewNotFound() {
  app.innerHTML = `<div class="empty"><h2>Không tìm thấy trang</h2><a class="btn primary" href="#/">Về thư viện</a></div>`;
}
function viewEmptySet(set) {
  app.innerHTML = `<div class="empty"><h2>Học phần chưa có thẻ nào</h2><a class="btn primary" href="#/set/${set.id}/edit">Thêm thẻ</a></div>`;
}
function modeHeader(set, mode, extra = '') {
  return `<div class="mode-head">
    <div class="mode-top">
      <a class="paren" href="#/set/${set.id}">← (${esc(set.title)})</a>
      <div class="row gap">${extra}</div>
    </div>
    <nav class="mode-switch">${MODES.map(([k, l, , c]) => `<a href="#/set/${set.id}/${k}" class="chip ${k === mode ? 'active' : ''}"><span class="sq" style="background:var(--${c})"></span>(${l})</a>`).join('')}</nav>
  </div>`;
}

/* =========================================================
   THƯ VIỆN (trang chủ)
   ========================================================= */
const recentTime = s => Math.max(s.studiedAt || 0, s.updatedAt || 0);
const fmtDay = t => { const d = new Date(t); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`; };
function progressTag(set, cards = set.cards) {
  const st = stats(set, cards);
  if (!st.total || (!st.mastered && !st.familiar)) return `<span class="tag c-pink">Chưa học</span>`;
  if (st.mastered === st.total) return `<span class="tag c-green">Thuộc hết</span>`;
  return `<span class="tag c-lavender">Đang học ${Math.round((st.mastered / st.total) * 100)}%</span>`;
}
function setStatus(set) {
  const st = stats(set);
  if (!st.total || (!st.mastered && !st.familiar)) return 'new';
  return st.mastered === st.total ? 'done' : 'learning';
}
const toISODate = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function modeTracks(set) {
  return `<div class="tracks">${MODES.map(([k, l, , c, pat, pc, desc], i) => `
    <a class="track reveal ${set ? '' : 'disabled'}" style="--c:var(--${c})" data-weave="${pat}" data-ca="${pc.split('|')[0]}" data-cb="${pc.split('|')[1]}" href="${set ? `#/set/${set.id}/${k}` : '#/new'}">
      <div class="pat"><svg viewBox="0 0 80 48" shape-rendering="crispEdges" preserveAspectRatio="none" aria-hidden="true"></svg></div>
      <div class="tb">
        <h3>${l}</h3>
        <p>${desc}</p>
        <div class="foot"><span>${set ? `${set.cards.length} thuật ngữ` : 'Cần học phần'}</span><span class="arrow">↗</span></div>
      </div>
    </a>`).join('')}</div>`;
}

function viewLibrary() {
  const sets = DB.sets;
  const allCards = sets.reduce((a, s) => a + s.cards.length, 0);
  const mastered = sets.reduce((a, s) => a + stats(s).mastered, 0);
  const starred = sets.reduce((a, s) => a + s.cards.filter(c => c.starred).length, 0);
  const recent = [...sets].sort((a, b) => recentTime(b) - recentTime(a))[0];
  const pad = n => Math.max(2, String(n).length);
  let filter = 'all', sortKey = 'recent', sortDir = 1;

  app.innerHTML = `
    <section class="sec theme-sodium hero" data-theme="sodium">
      <div class="grid4 hero-top">
        <div>Học tiếng Nhật<br>mỗi ngày một ít<br>không giới hạn</div>
        <div class="right">${fmtDay(Date.now())}</div>
      </div>
      <div class="hero-pix"><canvas id="heroCanvas" role="img" aria-label="36/QUIZ" title="Bấm để đổi chữ"></canvas></div>
      <div class="label" id="heroCap">(36/QUIZ)</div>
      <div class="hero-lines">
        <div class="hl r reveal-text">Học từ vựng bằng thẻ ghi nhớ,</div>
        <div class="hl reveal-text"><span>Lật thẻ, học theo vòng</span><span>và kiểm tra như thi thật</span></div>
        <div class="hl l reveal-text">36/QUIZ</div>
        <div class="hl reveal-text"><span>ghép thẻ, viết chính tả,</span><span>không giới hạn lượt dùng</span></div>
        <div class="hl reveal-text"><span>cho người học tiếng Nhật</span><span>và hoàn toàn miễn phí.</span></div>
      </div>
    </section>

    <section class="sec theme-paper" data-theme="paper" id="library">
      <div class="grid4">
        <div class="label">(Thư viện)</div>
        <div class="lead">
          <h2 class="h-xl reveal-text">${sets.length ? `${sets.length} học phần, học đến khi thuộc.` : 'Chưa có học phần nào. Bắt đầu thôi.'}</h2>
          <p class="reveal-text">Tìm theo tên hoặc mô tả. Bấm vào một dòng để mở học phần.</p>
        </div>
      </div>
      <div class="toolbar">
        <label class="search"><span class="field-label">Tìm học phần</span><input class="input" id="q" placeholder="Thử: N5, Minna, bài 1..."></label>
        <div class="chips">
          <button class="chip active" data-f="all">(Tất cả)</button>
          <button class="chip" data-f="new"><span class="sq" style="background:var(--pink)"></span>(Chưa học)</button>
          <button class="chip" data-f="learning"><span class="sq" style="background:var(--lavender)"></span>(Đang học)</button>
          <button class="chip" data-f="done"><span class="sq" style="background:var(--green)"></span>(Thuộc hết)</button>
        </div>
      </div>
      <div class="row between mb">
        <span class="label" id="countLine"></span>
        <div class="chips">
          <button class="chip" id="backup">(Sao lưu)</button>
          <label class="chip">(Khôi phục)<input type="file" id="restore" accept=".json,application/json" hidden></label>
          <a class="chip active" href="#/new">+ Tạo học phần</a>
        </div>
      </div>
      <table class="tbl">
        <thead><tr>
          <th class="sortable num" data-sort="recent">№</th>
          <th class="sortable" data-sort="title">Học phần</th>
          <th class="hide-sm">Ngôn ngữ</th>
          <th class="sortable" data-sort="count">Thuật ngữ</th>
          <th class="sortable" data-sort="progress">Tiến độ</th>
          <th class="hide-sm sortable" data-sort="recent">Học gần nhất</th>
        </tr></thead>
        <tbody id="rows"></tbody>
      </table>
    </section>

    <section class="sec theme-ink" data-theme="ink" id="numbers">
      <div class="label">(Bằng con số)</div>
      <div class="nums">
        <div class="reveal"><span class="pix pix-h" data-count="${sets.length}" data-i="0" data-pad="${pad(sets.length)}">${pixSVG('0'.padStart(pad(sets.length), '0'), false, true)}</span><div class="label">học phần</div></div>
        <div class="reveal"><span class="pix pix-h" data-count="${allCards}" data-i="1" data-pad="${pad(allCards)}">${pixSVG('0'.padStart(pad(allCards), '0'), false, true)}</span><div class="label">thuật ngữ</div></div>
        <div class="reveal"><span class="pix pix-h" data-count="${mastered}" data-i="2" data-pad="${pad(mastered)}">${pixSVG('0'.padStart(pad(mastered), '0'), false, true)}</span><div class="label">đã thành thạo</div></div>
        <div class="reveal"><span class="pix pix-h" data-count="${starred}" data-i="3" data-pad="${pad(starred)}">${pixSVG('0'.padStart(pad(starred), '0'), false, true)}</span><div class="label">gắn sao</div></div>
      </div>
    </section>

    <section class="sec theme-ink" data-theme="ink" id="modes">
      <div class="grid4">
        <div class="label">(Chế độ học)</div>
        <div class="lead">
          <h2 class="h-xl reveal-text">Năm cách học. Chọn một, hoặc đi hết lượt.</h2>
          <p class="reveal-text">${recent ? `Đang mở học phần gần nhất: <b>${esc(recent.title)}</b>` : 'Tạo một học phần để bắt đầu học.'}</p>
        </div>
      </div>
      ${modeTracks(recent)}
    </section>`;

  const now = new Date();
  initHeroCanvas($('#heroCanvas'), $('#heroCap'), [
    { text: '36/QUIZ', caption: '(36/QUIZ)' },
    { text: `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}`, caption: '(Hôm nay)' },
    { text: String(allCards).padStart(3, '0'), caption: '(Thuật ngữ trong thư viện)' },
  ]);

  /* ----- bảng học phần ----- */
  const draw = () => {
    const q = $('#q').value.trim().toLowerCase();
    const list = sets
      .filter(s => !q || s.title.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q))
      .filter(s => filter === 'all' || setStatus(s) === filter);
    const pct = s => { const st = stats(s); return st.total ? st.mastered / st.total : 0; };
    const cmp = {
      recent: (a, b) => recentTime(b) - recentTime(a),
      title: (a, b) => a.title.localeCompare(b.title, 'vi'),
      count: (a, b) => b.cards.length - a.cards.length,
      progress: (a, b) => pct(b) - pct(a),
    }[sortKey];
    list.sort((a, b) => cmp(a, b) * sortDir);
    $('#countLine').textContent = `${list.length} / ${sets.length} học phần, sắp xếp theo ${{ recent: 'lần học gần nhất', title: 'tên', count: 'số thuật ngữ', progress: 'tiến độ' }[sortKey]}`;
    $$('th[data-sort]').forEach(th => {
      th.textContent = th.textContent.replace(/ [▲▼]$/, '');
      if (th.dataset.sort === sortKey && !th.classList.contains('hide-sm')) th.textContent += sortDir === 1 ? ' ▲' : ' ▼';
    });
    $('#rows').innerHTML = list.map((s, i) => `
      <tr class="rowlink" data-id="${s.id}">
        <td class="num">${String(i + 1).padStart(2, '0')}</td>
        <td class="t-strong">${esc(s.title)}${s.desc ? `<div class="sub">${esc(s.desc.slice(0, 90))}</div>` : ''}</td>
        <td class="hide-sm">${langName(s.termLang)} → ${langName(s.defLang)}</td>
        <td>${s.cards.length}</td>
        <td>${progressTag(s)}</td>
        <td class="hide-sm">${fmtDay(recentTime(s))}</td>
      </tr>`).join('') || `<tr><td colspan="6" class="tbl-empty">${sets.length ? 'Không có học phần phù hợp.' : 'Thư viện đang trống. Bấm “+ Tạo học phần” để bắt đầu.'}</td></tr>`;
  };
  draw();
  $('#q').addEventListener('input', draw);
  $('#rows').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) location.hash = '#/set/' + tr.dataset.id; });
  $$('[data-f]').forEach(b => b.addEventListener('click', () => {
    filter = b.dataset.f; $$('[data-f]').forEach(x => x.classList.toggle('active', x === b)); draw();
  }));
  $$('th[data-sort]').forEach(th => th.addEventListener('click', () => {
    if (sortKey === th.dataset.sort) sortDir *= -1; else { sortKey = th.dataset.sort; sortDir = 1; }
    draw();
  }));

  /* ----- sao lưu / khôi phục ----- */
  $('#backup').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(DB, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `36quiz-sao-luu-${toISODate(new Date())}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('#restore').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      const list = Array.isArray(data) ? data : data.sets;
      if (!Array.isArray(list)) throw new Error();
      if (!confirm(`Tìm thấy ${list.length} học phần. Gộp vào thư viện? (Học phần trùng sẽ được ghi đè)`)) return;
      list.forEach(s => {
        fixSet(s);
        const i = DB.sets.findIndex(x => x.id === s.id);
        if (i >= 0) DB.sets[i] = s; else DB.sets.push(s);
      });
      if (data.prefs) Object.assign(DB.prefs, data.prefs);
      saveDB(); toast('Đã khôi phục dữ liệu'); route();
    } catch { toast('File không hợp lệ'); }
  });

}

/* =========================================================
   TRANG HỌC PHẦN
   ========================================================= */
function viewSet(set) {
  let filter = 'all';
  const st = stats(set);
  const starredN = set.cards.filter(c => c.starred).length;
  const pad = n => Math.max(2, String(n).length);
  const num = (n, l, d) => `<div class="reveal"><span class="pix pix-h" data-count="${n}" data-i="${(d || 'd0').slice(1)}" data-pad="${pad(n)}">${pixSVG('0'.padStart(pad(n), '0'), false, true)}</span><div class="label">${l}</div></div>`;

  app.innerHTML = `
    <section class="sec theme-sodium" data-theme="sodium" style="padding-top:40px">
      <div class="grid4">
        <div class="label">(Học phần)</div>
        <div class="lead">
          <h1 class="h-xl reveal-text">${esc(set.title)}</h1>
          ${set.desc ? `<p class="reveal-text" style="font-size:18px">${nl2br(set.desc)}</p>` : ''}
          <div class="set-meta"><span>${set.cards.length} thuật ngữ</span><span>${langName(set.termLang)} → ${langName(set.defLang)}</span><span>Cập nhật ${fmtDay(set.updatedAt)}</span></div>
          <div class="chips set-actions">
            <a class="chip" href="#/set/${set.id}/edit">(Sửa)</a>
            <a class="chip" href="#/set/${set.id}/edit/import">(Nhập từ)</a>
            <button class="chip" id="exportTxt">(Xuất văn bản)</button>
            <button class="chip" id="dup">(Nhân bản)</button>
            <button class="chip" id="del" style="color:#b3261e">(Xoá)</button>
          </div>
        </div>
      </div>
      <div class="progress-block">
        <div class="row between"><span class="label">(Tiến độ chế độ Học)</span><button class="paren" id="reset">(Đặt lại tiến độ)</button></div>
        <div class="nums">
          ${num(st.mastered, 'đã thành thạo', '')}${num(st.familiar, 'đang học', 'd1')}${num(st.fresh, 'chưa học', 'd2')}${num(starredN, 'gắn sao', 'd3')}
        </div>
        ${progressBar(st)}
      </div>
    </section>

    <section class="sec theme-ink" data-theme="ink">
      <div class="grid4">
        <div class="label">(Chế độ học)</div>
        <div class="lead"><h2 class="h-xl reveal-text">Năm cách học. Chọn một, hoặc đi hết lượt.</h2></div>
      </div>
      ${modeTracks(set)}
    </section>

    <section class="sec theme-paper" data-theme="paper">
      <div class="grid4">
        <div class="label">(Thuật ngữ)</div>
        <div class="lead"><h2 class="h-xl reveal-text">${set.cards.length} thuật ngữ. Nghe, gắn sao, ôn lại.</h2></div>
      </div>
      <div class="toolbar">
        <label class="search"><span class="field-label">Tìm thuật ngữ</span><input class="input" id="tq" placeholder="Thử: 水, nước..."></label>
        <div class="chips" id="filter">
          <button class="chip active" data-f="all">(Tất cả)</button>
          <button class="chip" data-f="star"><span class="sq" style="background:var(--yellow)"></span>(Gắn sao <span id="starCount"></span>)</button>
          <button class="chip" data-f="new"><span class="sq" style="background:var(--pink)"></span>(Chưa học)</button>
          <button class="chip" data-f="learning"><span class="sq" style="background:var(--lavender)"></span>(Đang học)</button>
          <button class="chip" data-f="done"><span class="sq" style="background:var(--green)"></span>(Thành thạo)</button>
        </div>
      </div>
      <div class="label mb" id="tcount"></div>
      <table class="tbl">
        <thead><tr><th class="num">№</th><th>Thuật ngữ</th><th>Định nghĩa</th><th class="hide-sm">Tiến độ</th><th class="actions"></th></tr></thead>
        <tbody id="terms"></tbody>
      </table>
    </section>`;

  const lvlOf = c => set.learn[c.id] || 0;
  const lvlTag = c => ['<span class="tag c-pink">Chưa học</span>', '<span class="tag c-lavender">Đang học</span>', '<span class="tag c-green">Thành thạo</span>'][Math.min(2, lvlOf(c))];
  const drawTerms = () => {
    const q = $('#tq').value.trim().toLowerCase();
    const list = set.cards.filter(c => {
      if (q && !(c.term.toLowerCase().includes(q) || c.def.toLowerCase().includes(q))) return false;
      if (filter === 'star') return c.starred;
      if (filter === 'new') return lvlOf(c) === 0;
      if (filter === 'learning') return lvlOf(c) === 1;
      if (filter === 'done') return lvlOf(c) >= 2;
      return true;
    });
    $('#starCount').textContent = set.cards.filter(c => c.starred).length;
    $('#tcount').textContent = `${list.length} / ${set.cards.length} thuật ngữ`;
    $('#terms').innerHTML = list.map(c => `
      <tr data-id="${c.id}">
        <td class="num">${String(set.cards.indexOf(c) + 1).padStart(2, '0')}</td>
        <td class="t-strong pre">${esc(c.term)}</td>
        <td class="pre">${esc(c.def)}</td>
        <td class="hide-sm">${lvlTag(c)}</td>
        <td class="actions">
          <button class="icon-btn ${c.starred ? 'starred' : ''}" data-star title="Gắn sao">${c.starred ? '★' : '☆'}</button>${speakBtn(c.term, set.termLang)}
        </td>
      </tr>`).join('') || `<tr><td colspan="5" class="tbl-empty">Không có thuật ngữ phù hợp.</td></tr>`;
  };
  drawTerms();

  $('#tq').addEventListener('input', drawTerms);
  $('#terms').addEventListener('click', e => {
    const b = e.target.closest('[data-star]');
    if (!b) return;
    const c = set.cards.find(x => x.id === b.closest('[data-id]').dataset.id);
    c.starred = !c.starred; saveDB(); drawTerms();
  });
  $('#filter').addEventListener('click', e => {
    const b = e.target.closest('button[data-f]');
    if (!b) return;
    filter = b.dataset.f;
    $$('#filter button').forEach(x => x.classList.toggle('active', x === b));
    drawTerms();
  });
  $('#reset').addEventListener('click', () => {
    if (!confirm('Đặt lại toàn bộ tiến độ học của học phần này?')) return;
    set.learn = {}; saveDB(); route();
  });
  $('#del').addEventListener('click', () => {
    if (!confirm(`Xoá học phần “${set.title}”? Không thể hoàn tác.`)) return;
    DB.sets = DB.sets.filter(s => s !== set); saveDB(); location.hash = '#/';
  });
  $('#dup').addEventListener('click', () => {
    const copy = fixSet(JSON.parse(JSON.stringify(set)));
    copy.id = uid(); copy.title += ' (bản sao)'; copy.learn = {};
    copy.cards.forEach(c => (c.id = uid()));
    copy.createdAt = copy.updatedAt = Date.now(); delete copy.studiedAt; delete copy.bestMatch;
    DB.sets.push(copy); saveDB(); toast('Đã nhân bản'); location.hash = '#/set/' + copy.id;
  });
  $('#exportTxt').addEventListener('click', () => {
    const txt = set.cards.map(c => `${c.term.replace(/\n/g, ' ')}\t${c.def.replace(/\n/g, ' ')}`).join('\n');
    openModal('Xuất văn bản', `
      <p class="small">Mỗi dòng một thẻ, thuật ngữ và định nghĩa cách nhau bằng phím Tab.</p>
      <textarea class="input" rows="12" readonly id="expTxt">${esc(txt)}</textarea>
      <div class="row gap mt" style="justify-content:flex-end"><button class="btn primary" id="copyTxt">Sao chép</button></div>`, {
      onMount: el => $('#copyTxt', el).addEventListener('click', () => {
        const ta = $('#expTxt', el); ta.select();
        (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).catch(() => document.execCommand('copy'));
        toast('Đã sao chép');
      }),
    });
  });
}

/* =========================================================
   TẠO / SỬA HỌC PHẦN
   ========================================================= */
function viewEditor(set, openImport = false) {
  const isNew = !set;
  const draft = set
    ? { title: set.title, desc: set.desc, termLang: set.termLang, defLang: set.defLang, cards: set.cards.map(c => ({ ...c })) }
    : { title: '', desc: '', termLang: 'ja-JP', defLang: 'vi-VN', cards: Array.from({ length: 5 }, () => ({ id: uid(), term: '', def: '', starred: false })) };
  let dirty = false;
  const langOpts = sel => LANGS.map(([c, n]) => `<option value="${c}" ${c === sel ? 'selected' : ''}>${n}</option>`).join('');

  app.innerHTML = `
    <div class="editor-head">
      <h1 style="margin:0">${isNew ? 'Tạo học phần mới' : 'Sửa học phần'}</h1>
      <div class="row gap">
        <a class="btn" href="${isNew ? '#/' : '#/set/' + set.id}" id="cancel">Huỷ</a>
        <button class="btn primary" data-save>${isNew ? 'Tạo' : 'Lưu'}</button>
      </div>
    </div>
    <div class="editor-meta">
      <input class="input big" id="title" placeholder="Nhập tiêu đề, ví dụ “Từ vựng Minna no Nihongo bài 1”" value="${esc(draft.title)}">
      <textarea class="input" id="desc" rows="2" placeholder="Thêm mô tả...">${esc(draft.desc)}</textarea>
      <div class="editor-langs">
        <label><span class="field-label">Ngôn ngữ thuật ngữ</span><select class="input" id="termLang">${langOpts(draft.termLang)}</select></label>
        <label><span class="field-label">Ngôn ngữ định nghĩa</span><select class="input" id="defLang">${langOpts(draft.defLang)}</select></label>
      </div>
    </div>
    <div class="row gap mb">
      <button class="btn" id="imp">📥 Nhập từ Word, Excel, Quizlet...</button>
      <button class="btn" id="swap" title="Đổi chỗ toàn bộ thuật ngữ và định nghĩa">⇄ Đổi thuật ngữ ↔ định nghĩa</button>
    </div>
    <div id="rows"></div>
    <button class="add-row" id="add">+ THÊM THẺ</button>
    <div class="row mt" style="justify-content:flex-end"><button class="btn primary big" data-save>${isNew ? 'Tạo học phần' : 'Lưu thay đổi'}</button></div>`;

  const rows = $('#rows');
  const autosize = ta => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
  const drawRows = () => {
    rows.innerHTML = draft.cards.map((c, i) => `
      <div class="term-row" data-i="${i}">
        <div class="term-row-head">
          <span class="num">${i + 1}</span>
          <div class="row">
            <button class="icon-btn" data-act="up" title="Chuyển lên">↑</button>
            <button class="icon-btn" data-act="down" title="Chuyển xuống">↓</button>
            <button class="icon-btn" data-act="del" title="Xoá thẻ">🗑</button>
          </div>
        </div>
        <div class="term-row-body">
          <div><textarea rows="1" data-k="term" lang="${draft.termLang.slice(0, 2)}">${esc(c.term)}</textarea><div class="sub">THUẬT NGỮ</div></div>
          <div><textarea rows="1" data-k="def" lang="${draft.defLang.slice(0, 2)}">${esc(c.def)}</textarea><div class="sub">ĐỊNH NGHĨA</div></div>
        </div>
      </div>`).join('');
    $$('textarea', rows).forEach(autosize);
  };
  drawRows();

  const addRow = (focus = true) => {
    draft.cards.push({ id: uid(), term: '', def: '', starred: false });
    drawRows();
    if (focus) { const last = rows.lastElementChild; last.scrollIntoView({ block: 'center' }); $('textarea', last).focus(); }
  };

  rows.addEventListener('input', e => {
    const ta = e.target.closest('textarea[data-k]');
    if (!ta) return;
    draft.cards[+ta.closest('.term-row').dataset.i][ta.dataset.k] = ta.value;
    autosize(ta); dirty = true;
  });
  rows.addEventListener('keydown', e => {
    const ta = e.target.closest('textarea[data-k="def"]');
    if (e.key === 'Tab' && !e.shiftKey && ta && +ta.closest('.term-row').dataset.i === draft.cards.length - 1) {
      e.preventDefault(); addRow();
    }
  });
  rows.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const i = +b.closest('.term-row').dataset.i;
    const a = b.dataset.act;
    if (a === 'del') draft.cards.splice(i, 1);
    if (a === 'up' && i > 0) [draft.cards[i - 1], draft.cards[i]] = [draft.cards[i], draft.cards[i - 1]];
    if (a === 'down' && i < draft.cards.length - 1) [draft.cards[i + 1], draft.cards[i]] = [draft.cards[i], draft.cards[i + 1]];
    dirty = true; drawRows();
  });
  $('#add').addEventListener('click', () => addRow());
  $('#title').addEventListener('input', e => { draft.title = e.target.value; dirty = true; });
  $('#desc').addEventListener('input', e => { draft.desc = e.target.value; dirty = true; });
  $('#termLang').addEventListener('change', e => { draft.termLang = e.target.value; dirty = true; });
  $('#defLang').addEventListener('change', e => { draft.defLang = e.target.value; dirty = true; });
  $('#swap').addEventListener('click', () => {
    draft.cards.forEach(c => ([c.term, c.def] = [c.def, c.term]));
    [draft.termLang, draft.defLang] = [draft.defLang, draft.termLang];
    $('#termLang').value = draft.termLang; $('#defLang').value = draft.defLang;
    dirty = true; drawRows();
  });
  $('#cancel').addEventListener('click', e => {
    if (dirty && !confirm('Bỏ các thay đổi chưa lưu?')) e.preventDefault();
  });

  const save = () => {
    const title = draft.title.trim();
    const cards = draft.cards
      .map(c => ({ ...c, term: c.term.trim(), def: c.def.trim() }))
      .filter(c => c.term || c.def);
    if (!title) { toast('Vui lòng nhập tiêu đề'); $('#title').focus(); return; }
    const half = cards.findIndex(c => !c.term || !c.def);
    if (half >= 0) { toast(`Thẻ “${cards[half].term || cards[half].def}” còn thiếu thuật ngữ hoặc định nghĩa`); return; }
    if (cards.length < 2) { toast('Cần ít nhất 2 thẻ để tạo học phần'); return; }
    let target = set;
    if (isNew) { target = fixSet({ id: uid(), createdAt: Date.now() }); DB.sets.push(target); }
    Object.assign(target, { title, desc: draft.desc.trim(), termLang: draft.termLang, defLang: draft.defLang, cards, updatedAt: Date.now() });
    const ids = new Set(cards.map(c => c.id));
    Object.keys(target.learn).forEach(k => { if (!ids.has(k)) delete target.learn[k]; });
    saveDB(); toast('Đã lưu');
    location.hash = '#/set/' + target.id;
  };
  $$('[data-save]').forEach(b => b.addEventListener('click', save));
  document.addEventListener('keydown', ctrlS);
  onCleanup(() => document.removeEventListener('keydown', ctrlS));
  function ctrlS(e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } }

  /* ----- Nhập dữ liệu hàng loạt ----- */
  const openImportModal = () => openModal('Nhập dữ liệu', `
    <p class="muted small">Dán dữ liệu từ Word, Excel, Google Docs, Quizlet (xuất)... Mỗi dòng là một thẻ.</p>
    <textarea class="input" id="impText" rows="9" placeholder="水 (みず)&#9;Nước&#10;火 (ひ)&#9;Lửa"></textarea>
    <div class="imp-opts">
      <div>
        <span class="field-label">Giữa thuật ngữ và định nghĩa</span>
        <label class="check"><input type="radio" name="ts" value="tab" checked> Tab</label>
        <label class="check"><input type="radio" name="ts" value="comma"> Dấu phẩy</label>
        <label class="check"><input type="radio" name="ts" value="dash"> Dấu gạch ngang ( - )</label>
        <label class="check"><input type="radio" name="ts" value="custom"> Tuỳ chỉnh <input class="input" id="tsC" placeholder=":"></label>
      </div>
      <div>
        <span class="field-label">Giữa các thẻ</span>
        <label class="check"><input type="radio" name="cs" value="nl" checked> Dòng mới</label>
        <label class="check"><input type="radio" name="cs" value="semi"> Dấu chấm phẩy</label>
        <label class="check"><input type="radio" name="cs" value="custom"> Tuỳ chỉnh <input class="input" id="csC" placeholder="|"></label>
      </div>
    </div>
    <span class="field-label">Xem trước (<span id="impCount">0</span> thẻ)</span>
    <div class="imp-preview" id="impPrev"></div>
    <div class="row gap mt" style="justify-content:flex-end"><button class="btn" data-close>Huỷ</button><button class="btn primary" id="impGo">Nhập</button></div>`, {
    wide: true,
    onMount: el => {
      const parse = () => {
        const text = $('#impText', el).value;
        const ts = $('input[name=ts]:checked', el).value;
        const cs = $('input[name=cs]:checked', el).value;
        const tSep = { tab: '\t', comma: ',', dash: ' - ' }[ts] ?? ($('#tsC', el).value || '\t');
        const cSep = cs === 'nl' ? /\r?\n/ : cs === 'semi' ? ';' : ($('#csC', el).value || '\n');
        return text.split(cSep).map(line => {
          const i = line.indexOf(tSep);
          return i < 0 ? { term: line.trim(), def: '' } : { term: line.slice(0, i).trim(), def: line.slice(i + tSep.length).trim() };
        }).filter(c => c.term || c.def);
      };
      const preview = () => {
        const cs = parse();
        $('#impCount', el).textContent = cs.length;
        $('#impPrev', el).innerHTML = cs.slice(0, 100).map(c => `<div><b>${esc(c.term) || '—'}</b><span>${esc(c.def) || '<i class="muted">(trống)</i>'}</span></div>`).join('');
      };
      el.addEventListener('input', preview);
      el.addEventListener('change', preview);
      $('#impText', el).focus();
      $('#impGo', el).addEventListener('click', () => {
        const cs = parse();
        if (!cs.length) { toast('Chưa có dữ liệu'); return; }
        draft.cards = draft.cards.filter(c => c.term.trim() || c.def.trim());
        cs.forEach(c => draft.cards.push({ id: uid(), term: c.term, def: c.def, starred: false }));
        dirty = true; drawRows(); closeModal(); toast(`Đã nhập ${cs.length} thẻ`);
      });
    },
  });
  $('#imp').addEventListener('click', openImportModal);
  if (openImport) openImportModal(); else if (isNew) $('#title').focus();
}

/* =========================================================
   THẺ GHI NHỚ
   ========================================================= */
function viewFlashcards(set) {
  const P = getPref(set, 'flash', { shuffle: false, track: false, front: 'term', starredOnly: false });
  let cards, order, pos, flipped, done, known, learning, history, autoTimer = null;
  let busy = false, drag = null, justDragged = false;

  app.innerHTML = modeHeader(set, 'flashcards', `<button class="btn" id="opt">(Tuỳ chọn)</button>`) + `<div class="fc-wrap" id="fc"></div>`;
  const box = $('#fc');

  function init(list) {
    cards = list || pool(set, P.starredOnly);
    order = cards.map((_, i) => i);
    if (P.shuffle) order = shuffle(order);
    pos = 0; flipped = false; done = false;
    known = new Set(); learning = new Set(); history = [];
    stopAuto(); draw();
  }
  const cur = () => cards[order[pos]];
  const face = (c, side) => side === 'term'
    ? { text: c.term, lang: set.termLang, label: 'Thuật ngữ' }
    : { text: c.def, lang: set.defLang, label: 'Định nghĩa' };

  function draw() {
    if (done) return drawEnd();
    const c = cur();
    const f = face(c, P.front), b = face(c, P.front === 'term' ? 'def' : 'term');
    const faceHtml = (x, cls) => `
      <div class="fc-face ${cls}">
        <div class="fc-tools">
          <span class="muted small">${x.label}</span>
          <span>${speakBtn(x.text, x.lang)}<button class="icon-btn ${c.starred ? 'starred' : ''}" data-star title="Gắn sao (S)">${c.starred ? '★' : '☆'}</button></span>
        </div>
        <div class="fc-text ${sizeClass(x.text)}">${nl2br(x.text)}</div>
      </div>`;
    box.innerHTML = `
      <div class="fc-progress"><div style="width:${(pos / order.length) * 100}%"></div></div>
      <div class="flashcard ${flipped ? 'flipped' : ''}" id="card" tabindex="0" title="Bấm để lật thẻ">
        <div class="fc-inner">${faceHtml(f, 'fc-front')}${faceHtml(b, 'fc-back')}</div>
        <div class="fc-stamp" aria-hidden="true"><span></span></div>
      </div>
      <div class="fc-controls">
        ${P.track
          ? `<button class="btn round bad" id="markL" title="Đang học (←)">✗</button><div class="fc-count"><span style="color:var(--bad)">${learning.size}</span> · ${pos + 1}/${order.length} · <span style="color:var(--good)">${known.size}</span></div><button class="btn round good" id="markK" title="Đã biết (→)">✓</button>`
          : `<button class="btn round" id="prev" ${pos === 0 ? 'disabled' : ''} title="Thẻ trước (←)">←</button><div class="fc-count">${pos + 1} / ${order.length}</div><button class="btn round" id="next" title="Thẻ sau (→)">→</button>`}
      </div>
      <div class="row between fc-bar">
        <label class="check"><input type="checkbox" id="track" ${P.track ? 'checked' : ''}> Theo dõi tiến độ</label>
        <div class="row gap">
          ${P.track ? `<button class="btn" id="undo" ${history.length ? '' : 'disabled'} title="Hoàn tác">↶ Hoàn tác</button>` : `<button class="btn ${autoTimer ? 'on' : ''}" id="auto">${autoTimer ? '⏸ Dừng' : '▶ Tự phát'}</button>`}
          <button class="btn ${P.shuffle ? 'on' : ''}" id="shuf">🔀 Trộn thẻ</button>
        </div>
      </div>
      <p class="hint">Phím tắt: <b>Space</b> lật thẻ · <b>←/→</b> ${P.track ? 'đang học / đã biết' : 'thẻ trước / sau'} · <b>S</b> gắn sao</p>`;
  }

  function drawEnd() {
    stopAuto();
    const total = order.length;
    box.innerHTML = P.track ? `
      <div class="end-box">
        <div class="big-emoji">🎉</div>
        <h2>${learning.size ? 'Bạn đang làm rất tốt! Tiếp tục ôn những thẻ khó nhé.' : 'Tuyệt vời! Bạn đã biết hết các thẻ!'}</h2>
        <div class="stats-row">
          <div class="stat"><b style="color:var(--good)">${known.size}</b>Đã biết</div>
          <div class="stat"><b style="color:var(--bad)">${learning.size}</b>Đang học</div>
        </div>
        <div class="row gap" style="justify-content:center">
          ${learning.size ? `<button class="btn primary big" id="again">Ôn tập ${learning.size} thẻ đang học</button>` : ''}
          <button class="btn big" id="restart">Làm lại từ đầu</button>
          <button class="btn big" id="back">↶ Quay lại thẻ cuối</button>
        </div>
      </div>` : `
      <div class="end-box">
        <div class="big-emoji">👏</div>
        <h2>Bạn đã xem hết ${total} thẻ!</h2>
        <p class="muted">Hãy thử chế độ Học hoặc Kiểm tra để ghi nhớ lâu hơn.</p>
        <div class="row gap" style="justify-content:center">
          <button class="btn big" id="restart">Làm lại</button>
          <a class="btn primary big" href="#/set/${set.id}/learn">🧠 Chuyển sang Học</a>
        </div>
      </div>`;
  }

  const flip = () => { if (busy) return; flipped = !flipped; const el = $('#card'); if (el) el.classList.toggle('flipped', flipped); };

  /* --- Chuyển thẻ kiểu Quizlet: thẻ cũ bay sang một bên, thẻ mới trượt vào --- */
  // Nhãn phủ lên thẻ khi đánh dấu / kéo: 'k' = Đã biết (xanh), 'l' = Đang học (đỏ)
  function stamp(el, kind, amount) {
    const st = el && $('.fc-stamp', el);
    if (!st) return;
    st.className = 'fc-stamp ' + (kind || '');
    $('span', st).textContent = kind === 'k' ? 'Đã biết' : kind === 'l' ? 'Đang học' : '';
    st.style.opacity = kind ? amount : 0;
  }
  // dir: 1 = bay sang phải, -1 = bay sang trái; enter: kiểu thẻ mới xuất hiện
  function go(dir, change, enter, kind) {
    const el = $('#card');
    if (busy) return;
    if (!motionOn() || !el) { change(); draw(); return; }
    busy = true;
    if (kind) stamp(el, kind, 1);
    el.classList.add('fc-leave');
    void el.offsetWidth;
    el.style.transform = `translateX(${dir * (kind ? 120 : 70)}%) rotate(${dir * (kind ? 12 : 4)}deg)`;
    el.style.opacity = '0';
    setTimeout(() => {
      busy = false;
      change(); draw();
      const nu = $('#card');
      if (nu && enter) nu.classList.add('fc-in-' + enter);
    }, kind ? 340 : 230);
  }
  const advance = () => { if (pos < order.length - 1) { pos++; flipped = false; } else done = true; };
  const next = () => go(-1, advance, 'r');
  const prev = () => { if (pos > 0) go(1, () => { pos--; flipped = false; }, 'l'); };
  const mark = isKnown => {
    if (busy || done) return;
    const id = cur().id;
    go(isKnown ? 1 : -1, () => {
      history.push(id);
      (isKnown ? known : learning).add(id);
      (isKnown ? learning : known).delete(id);
      advance();
    }, 'stack', isKnown ? 'k' : 'l');
  };
  const undo = () => {
    if (!history.length || busy) return;
    const id = history.pop();
    const from = known.has(id) ? 'r' : 'l'; // thẻ quay về từ phía nó đã bay đi
    known.delete(id); learning.delete(id);
    if (done) done = false; else pos--;
    flipped = false; draw();
    const el = $('#card');
    if (el && motionOn()) el.classList.add('fc-back-' + from);
  };

  // Kéo / vuốt thẻ sang trái phải (chuột hoặc cảm ứng)
  box.addEventListener('pointerdown', e => {
    const el = e.target.closest('#card');
    if (!el || busy || e.button > 0 || e.target.closest('[data-star], [data-speak]')) return;
    drag = { el, x0: e.clientX, y0: e.clientY, dx: 0, on: false, id: e.pointerId };
  });
  box.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.on) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      drag.on = true;
      drag.el.setPointerCapture && drag.el.setPointerCapture(e.pointerId);
      drag.el.classList.add('fc-drag');
    }
    drag.dx = dx;
    drag.el.style.transform = `translateX(${dx}px) rotate(${dx / 30}deg)`;
    if (P.track) stamp(drag.el, dx > 0 ? 'k' : 'l', Math.min(1, Math.abs(dx) / 140));
  });
  const endDrag = () => {
    if (!drag) return;
    const { el, dx, on } = drag;
    drag = null;
    if (!on) return;
    justDragged = true; setTimeout(() => { justDragged = false; }, 50);
    el.classList.remove('fc-drag');
    const far = Math.abs(dx) > Math.min(140, el.offsetWidth * .25);
    if (far && P.track) return mark(dx > 0);
    if (far && dx < 0) return next();
    if (far && dx > 0 && pos > 0) return prev();
    // chưa đủ xa: thẻ bật về chỗ cũ
    el.classList.add('fc-snap');
    el.style.transform = '';
    stamp(el, '', 0);
    setTimeout(() => el.classList.remove('fc-snap'), 260);
  };
  box.addEventListener('pointerup', endDrag);
  box.addEventListener('pointercancel', endDrag);

  function stopAuto() { if (autoTimer) { clearInterval(autoTimer); autoTimer = null; } }
  function toggleAuto() {
    if (autoTimer) { stopAuto(); draw(); return; }
    autoTimer = setInterval(() => { if (!flipped) flip(); else next(); if (done) stopAuto(); }, 2500);
    draw();
  }
  onCleanup(stopAuto);
  const toggleStar = () => {
    const c = cur(); c.starred = !c.starred; saveDB();
    $$('[data-star]', box).forEach(b => { b.textContent = c.starred ? '★' : '☆'; b.classList.toggle('starred', c.starred); });
  };

  box.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-star]')) { e.stopPropagation(); return toggleStar(); }
    if (t.closest('[data-speak]')) return;
    if (t.closest('#card')) { if (!justDragged) flip(); return; }
    const id = t.closest('button, input')?.id;
    if (id === 'next') next();
    else if (id === 'prev') prev();
    else if (id === 'markK') mark(true);
    else if (id === 'markL') mark(false);
    else if (id === 'undo' || id === 'back') undo();
    else if (id === 'auto') toggleAuto();
    else if (id === 'shuf') { P.shuffle = !P.shuffle; setPref(set, 'flash', P); init(cards); }
    else if (id === 'restart') init();
    else if (id === 'again') init(cards.filter(c => learning.has(c.id)));
  });
  box.addEventListener('change', e => {
    if (e.target.id === 'track') { P.track = e.target.checked; setPref(set, 'flash', P); init(); }
  });

  onKey(e => {
    if (inField(e) || done) return;
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); flip(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); P.track ? mark(true) : next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); P.track ? mark(false) : prev(); }
    else if (e.key.toLowerCase() === 's') toggleStar();
  });

  $('#opt').addEventListener('click', () => openModal('Tuỳ chọn thẻ ghi nhớ', `
    <div class="opt-row"><span>Mặt trước của thẻ</span>
      <select class="input" id="oFront" style="width:auto"><option value="term">Thuật ngữ</option><option value="def">Định nghĩa</option></select></div>
    <div class="opt-row"><span>Chỉ học thuật ngữ gắn sao (${set.cards.filter(c => c.starred).length})</span><input type="checkbox" id="oStar"></div>
    <div class="row mt" style="justify-content:flex-end"><button class="btn primary" id="oSave">Áp dụng</button></div>`, {
    onMount: el => {
      $('#oFront', el).value = P.front;
      $('#oStar', el).checked = P.starredOnly;
      $('#oSave', el).addEventListener('click', () => {
        P.front = $('#oFront', el).value; P.starredOnly = $('#oStar', el).checked;
        setPref(set, 'flash', P); closeModal(); init();
      });
    },
  }));

  init();
}

/* =========================================================
   HỌC (Learn) – trắc nghiệm rồi tự luận, theo vòng 7 thẻ
   Mức: 0 = chưa học, 1 = đang học (đúng trắc nghiệm), 2 = thành thạo
   ========================================================= */
function viewLearn(set) {
  const P = getPref(set, 'learn', { answerWith: 'def', mc: true, written: true, starredOnly: false, roundSize: 7 });
  const lvl = c => set.learn[c.id] || 0;
  let round = [], ri = 0, roundNo = 0, results = [], S = null;

  app.innerHTML = modeHeader(set, 'learn', `<button class="btn" id="opt">(Tuỳ chọn)</button>`) +
    `<div class="learn-progress" id="lp"></div><div class="learn-box" id="lb"></div>`;
  const box = $('#lb');

  const cardsPool = () => pool(set, P.starredOnly);
  function drawProgress() {
    const st = stats(set, cardsPool());
    $('#lp').innerHTML = `<div class="labels"><span>Vòng ${Math.max(roundNo, 1)}</span><span>Thành thạo ${st.mastered}/${st.total} · Đang học ${st.familiar}</span></div>${progressBar(st)}`;
  }

  function newRound() {
    const remain = cardsPool().filter(c => lvl(c) < 2);
    if (!remain.length) return drawDone();
    const fam = shuffle(remain.filter(c => lvl(c) === 1));
    const fresh = remain.filter(c => lvl(c) === 0);
    round = shuffle([...fam, ...fresh].slice(0, P.roundSize));
    ri = 0; results = []; roundNo++;
    ask();
  }

  function qType(c, qa) {
    const canMC = distractors(set, c, qa, 1).length > 0;
    if (P.mc && P.written) return lvl(c) === 0 && canMC ? 'mc' : 'written';
    if (P.mc && canMC) return 'mc';
    return 'written';
  }

  function ask() {
    drawProgress();
    if (ri >= round.length) return drawRoundEnd();
    const c = round[ri];
    const qa = makeQA(set, c, P.answerWith);
    const type = qType(c, qa);
    const options = type === 'mc' ? shuffle([qa.answer, ...distractors(set, c, qa, 3)]) : null;
    S = { c, qa, type, options, answered: false, prevLevel: lvl(c) };
    box.innerHTML = `
      <div class="q-card">
        <div class="q-head">
          <span class="muted small">${qa.pLab} ${speakBtn(qa.prompt, qa.pLang)}</span>
          <span class="pill ${S.prevLevel === 1 ? '' : ''}">${S.prevLevel === 1 ? 'Đang học' : 'Thuật ngữ mới'}</span>
        </div>
        <div class="q-prompt">${nl2br(qa.prompt)}</div>
        ${type === 'mc' ? `
          <div class="q-sub">Chọn ${qa.aLab.toLowerCase()} đúng</div>
          <div class="options">${options.map((o, i) => `<button class="option" data-i="${i}"><span class="key">${i + 1}</span><span>${nl2br(o)}</span></button>`).join('')}</div>
        ` : `
          <div class="q-sub">${qa.aLab} của bạn</div>
          <form id="wf">
            <input class="input big" id="ans" autocomplete="off" spellcheck="false" lang="${qa.aLang.slice(0, 2)}" placeholder="Nhập đáp án bằng ${langName(qa.aLang)}">
            <div class="row between mt"><button type="button" class="link" id="dk">Không biết?</button><button class="btn primary">Trả lời</button></div>
          </form>`}
        <div id="fb"></div>
      </div>`;
    if (type === 'mc') {
      $$('.option', box).forEach(b => b.addEventListener('click', () => answerMC(+b.dataset.i)));
    } else {
      const inp = $('#ans', box);
      inp.focus();
      $('#wf', box).addEventListener('submit', e => { e.preventDefault(); if (!S.answered && inp.value.trim()) answerWritten(inp.value); });
      $('#dk', box).addEventListener('click', () => !S.answered && answerWritten(''));
    }
  }

  function grade(ok) {
    S.answered = true; S.ok = ok;
    set.learn[S.c.id] = ok ? Math.min(2, S.prevLevel + 1) : S.prevLevel;
    saveDB();
    results[ri] = { c: S.c, ok };
    drawProgress();
  }

  function answerMC(i) {
    if (S.answered) return;
    const ok = norm(S.options[i]) === norm(S.qa.answer);
    grade(ok);
    $$('.option', box).forEach((b, j) => {
      b.disabled = true;
      if (norm(S.options[j]) === norm(S.qa.answer)) b.classList.add('correct');
      else if (j === i) b.classList.add('wrong');
      else b.classList.add('dim');
    });
    feedback(ok);
  }

  function answerWritten(given) {
    if (S.answered) return;
    const ok = isCorrect(given, S.qa.answer);
    grade(ok);
    const inp = $('#ans', box);
    inp.disabled = true;
    inp.classList.add(ok ? 'ok' : 'no');
    $('#wf .row', box).classList.add('hidden');
    feedback(ok, given);
  }

  function feedback(ok, given) {
    const fb = $('#fb', box);
    if (ok) {
      fb.innerHTML = `<div class="feedback good"><b>${['Chính xác! 🎉', 'Tuyệt vời! ✨', 'Giỏi lắm! 👍', 'Đúng rồi! 💯'][Math.floor(Math.random() * 4)]}</b></div>`;
      const token = S;
      later(() => { if (S === token) go(); }, S.type === 'mc' ? 900 : 1100);
      return;
    }
    fb.innerHTML = `
      <div class="feedback bad">
        <b>${given === '' ? 'Bạn đã bỏ qua câu này' : 'Chưa đúng – đừng lo, bạn vẫn đang học!'}</b>
        ${S.type === 'written' && given ? `<div class="ans"><span class="muted small">Câu trả lời của bạn:</span><br><span class="your-ans">${nl2br(given)}</span></div>` : ''}
        <div class="ans"><span class="muted small">Đáp án đúng:</span><br><b style="color:var(--good)">${nl2br(S.qa.answer)}</b> ${speakBtn(S.qa.answer, S.qa.aLang)}</div>
      </div>
      <div class="feedback-actions">
        ${S.type === 'written' && given ? `<button class="link" id="override">Tôi đã trả lời đúng</button>` : '<span></span>'}
        <button class="btn primary" id="cont">Tiếp tục ↵</button>
      </div>`;
    $('#cont', box).focus();
    $('#cont', box).addEventListener('click', go);
    $('#override', box)?.addEventListener('click', () => {
      set.learn[S.c.id] = Math.min(2, S.prevLevel + 1); saveDB();
      results[ri].ok = true; S.ok = true; go();
    });
  }

  function go() { if (!S || !S.answered) return; S = null; ri++; ask(); }

  function drawRoundEnd() {
    const st = stats(set, cardsPool());
    if (st.mastered === st.total) return drawDone();
    S = null;
    box.innerHTML = `
      <div class="end-box">
        <div class="big-emoji">💪</div>
        <h2>Hoàn thành vòng ${roundNo}!</h2>
        <p class="muted">Đúng ${results.filter(r => r.ok).length}/${results.length} câu. Tiếp tục để thành thạo tất cả thuật ngữ.</p>
        <div class="round-list">${results.map(r => `<div><span>${r.ok ? '✅' : '❌'}</span><b>${nl2br(r.c.term)}</b><span>${nl2br(r.c.def)}</span></div>`).join('')}</div>
        <button class="btn primary big" id="nextRound">Tiếp tục vòng ${roundNo + 1} ↵</button>
      </div>`;
    $('#nextRound', box).addEventListener('click', newRound);
    $('#nextRound', box).focus();
  }

  function drawDone() {
    S = null; drawProgress();
    const n = cardsPool().length;
    box.innerHTML = `
      <div class="end-box">
        <div class="big-emoji">🏆</div>
        <h2>Chúc mừng! Bạn đã thành thạo cả ${n} thuật ngữ!</h2>
        <p class="muted">Hãy làm bài kiểm tra để chắc chắn bạn đã nhớ hết.</p>
        <div class="row gap" style="justify-content:center">
          <button class="btn big" id="relearn">Học lại từ đầu</button>
          <a class="btn primary big" href="#/set/${set.id}/test">📝 Làm bài kiểm tra</a>
        </div>
      </div>`;
    $('#relearn', box).addEventListener('click', () => {
      cardsPool().forEach(c => delete set.learn[c.id]); saveDB(); roundNo = 0; newRound();
    });
  }

  onKey(e => {
    if (S && !S.answered && S.type === 'mc' && /^[1-4]$/.test(e.key)) {
      const i = +e.key - 1;
      if (i < S.options.length) answerMC(i);
    } else if (S && S.answered && e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault(); go();
    }
  });

  $('#opt').addEventListener('click', () => openModal('Tuỳ chọn chế độ Học', `
    <div class="opt-row"><span>Trả lời bằng</span>
      <select class="input" id="oAns" style="width:auto"><option value="def">Định nghĩa</option><option value="term">Thuật ngữ</option><option value="both">Cả hai</option></select></div>
    <div class="opt-row"><span>Câu hỏi trắc nghiệm</span><input type="checkbox" id="oMC"></div>
    <div class="opt-row"><span>Câu hỏi tự luận</span><input type="checkbox" id="oW"></div>
    <div class="opt-row"><span>Số thẻ mỗi vòng</span><input type="number" class="input" id="oRound" min="3" max="30" style="width:90px"></div>
    <div class="opt-row"><span>Chỉ học thuật ngữ gắn sao (${set.cards.filter(c => c.starred).length})</span><input type="checkbox" id="oStar"></div>
    <div class="row between mt"><button class="btn danger" id="oReset">Đặt lại tiến độ</button><button class="btn primary" id="oSave">Áp dụng</button></div>`, {
    onMount: el => {
      $('#oAns', el).value = P.answerWith; $('#oMC', el).checked = P.mc; $('#oW', el).checked = P.written;
      $('#oRound', el).value = P.roundSize; $('#oStar', el).checked = P.starredOnly;
      $('#oSave', el).addEventListener('click', () => {
        const mc = $('#oMC', el).checked, w = $('#oW', el).checked;
        if (!mc && !w) { toast('Chọn ít nhất một loại câu hỏi'); return; }
        Object.assign(P, { answerWith: $('#oAns', el).value, mc, written: w, starredOnly: $('#oStar', el).checked, roundSize: Math.max(3, Math.min(30, +$('#oRound', el).value || 7)) });
        setPref(set, 'learn', P); closeModal(); roundNo = 0; newRound();
      });
      $('#oReset', el).addEventListener('click', () => {
        if (!confirm('Đặt lại tiến độ học?')) return;
        set.learn = {}; saveDB(); closeModal(); roundNo = 0; newRound();
      });
    },
  }));

  newRound();
}

/* =========================================================
   KIỂM TRA (Test)
   ========================================================= */
function viewTest(set) {
  const P = getPref(set, 'test', { count: Math.min(20, set.cards.length), answerWith: 'def', tf: true, mc: true, written: true, match: true, starredOnly: false });
  let T = null; // { sections, graded }

  app.innerHTML = modeHeader(set, 'test', `<button class="btn" id="newTest">(Bài kiểm tra mới)</button>`) + `<div class="test-box" id="tb"></div>`;
  const box = $('#tb');
  $('#newTest').addEventListener('click', setup);

  function setup() {
    T = null;
    const max = pool(set, P.starredOnly).length;
    P.count = Math.min(Math.max(1, P.count), max);
    box.innerHTML = `
      <div class="panel test-setup">
        <h2>Thiết lập bài kiểm tra</h2>
        <div class="opt-row"><span>Số câu hỏi <span class="muted small">(tối đa ${max})</span></span><input type="number" class="input" id="tCount" min="1" max="${max}" value="${P.count}" style="width:90px"></div>
        <div class="opt-row"><span>Trả lời bằng</span><select class="input" id="tAns" style="width:auto"><option value="def">Định nghĩa</option><option value="term">Thuật ngữ</option><option value="both">Cả hai</option></select></div>
        <div class="opt-row"><span>Đúng / Sai</span><input type="checkbox" id="tTF"></div>
        <div class="opt-row"><span>Trắc nghiệm</span><input type="checkbox" id="tMC"></div>
        <div class="opt-row"><span>Tự luận</span><input type="checkbox" id="tW"></div>
        <div class="opt-row"><span>Ghép nối</span><input type="checkbox" id="tM"></div>
        <div class="opt-row"><span>Chỉ thuật ngữ gắn sao (${set.cards.filter(c => c.starred).length})</span><input type="checkbox" id="tStar"></div>
        <div class="row mt" style="justify-content:flex-end"><button class="btn primary big" id="tGo">Bắt đầu kiểm tra</button></div>
      </div>`;
    $('#tAns').value = P.answerWith;
    $('#tTF').checked = P.tf; $('#tMC').checked = P.mc; $('#tW').checked = P.written; $('#tM').checked = P.match; $('#tStar').checked = P.starredOnly;
    $('#tStar').addEventListener('change', e => {
      const m = pool(set, e.target.checked).length;
      $('#tCount').max = m; $('#tCount').value = Math.min(+$('#tCount').value || m, m);
    });
    $('#tGo').addEventListener('click', () => {
      Object.assign(P, {
        answerWith: $('#tAns').value, tf: $('#tTF').checked, mc: $('#tMC').checked,
        written: $('#tW').checked, match: $('#tM').checked, starredOnly: $('#tStar').checked,
      });
      if (!P.tf && !P.mc && !P.written && !P.match) { toast('Chọn ít nhất một loại câu hỏi'); return; }
      P.count = Math.max(1, Math.min(+$('#tCount').value || 1, pool(set, P.starredOnly).length));
      setPref(set, 'test', P);
      generate();
    });
  }

  function generate() {
    const cs = sample(pool(set, P.starredOnly), P.count);
    const types = ['tf', 'mc', 'written', 'match'].filter(t => P[t === 'written' ? 'written' : t]);
    const buckets = { tf: [], mc: [], written: [], match: [] };
    cs.forEach((c, i) => buckets[types[i % types.length]].push(c));
    if (buckets.match.length === 1) {
      const fb = types.find(t => t !== 'match') || 'written';
      buckets[fb].push(...buckets.match); buckets.match = [];
    }
    const sections = [];
    const tf = buckets.tf.map(c => {
      const qa = makeQA(set, c, P.answerWith);
      const other = distractors(set, c, qa, 1)[0];
      const isTrue = !other || Math.random() < 0.5;
      return { type: 'tf', c, qa, shown: isTrue ? qa.answer : other, isTrue, given: null };
    });
    const mc = [], written = [];
    buckets.mc.forEach(c => {
      const qa = makeQA(set, c, P.answerWith);
      const ds = distractors(set, c, qa, 3);
      if (!ds.length) written.push({ type: 'written', c, qa, given: '' });
      else mc.push({ type: 'mc', c, qa, options: shuffle([qa.answer, ...ds]), given: null });
    });
    buckets.written.forEach(c => written.push({ type: 'written', c, qa: makeQA(set, c, P.answerWith), given: '' }));
    if (tf.length) sections.push({ title: 'Đúng / Sai', qs: tf });
    if (mc.length) sections.push({ title: 'Trắc nghiệm', qs: mc });
    if (written.length) sections.push({ title: 'Tự luận', qs: written });
    // chia phần ghép nối thành các nhóm đều nhau, mỗi nhóm tối đa 6 câu (không có nhóm 1 câu)
    const nGroups = Math.ceil(buckets.match.length / 6);
    for (let g = 0; g < nGroups; g++) {
      const from = Math.round((g * buckets.match.length) / nGroups), to = Math.round(((g + 1) * buckets.match.length) / nGroups);
      const chunk = buckets.match.slice(from, to);
      const dir = P.answerWith === 'both' ? (Math.random() < 0.5 ? 'term' : 'def') : P.answerWith;
      const qs = chunk.map(c => ({ type: 'match', c, qa: makeQA(set, c, dir), given: null }));
      sections.push({ title: 'Ghép nối', match: true, qs, options: shuffle(qs.map(q => q.qa.answer)) });
    }
    let n = 0;
    sections.forEach(s => s.qs.forEach(q => (q.num = ++n)));
    T = { sections, graded: false, total: n };
    drawTest();
  }

  const letter = i => String.fromCharCode(65 + i);

  function qHtml(q, sec) {
    const R = T.graded;
    const cls = R ? (q.ok ? 'ok' : 'no') : '';
    const head = `<div class="q-head"><span class="q-num">${q.num} / ${T.total}</span><span class="muted small">${q.qa.pLab} ${speakBtn(q.qa.prompt, q.qa.pLang)}</span></div>`;
    if (q.type === 'tf') {
      return `<div class="test-q ${cls}" data-num="${q.num}">${head}
        <div class="tf-grid"><div>${nl2br(q.qa.prompt)}</div><div>${nl2br(q.shown)}</div></div>
        <div class="q-sub">Chọn câu trả lời</div>
        <div class="options">${[true, false].map(v => {
          let c = '';
          if (R) c = v === q.isTrue ? 'correct' : (q.given === v ? 'wrong' : 'dim');
          else if (q.given === v) c = 'selected';
          return `<button class="option ${c}" data-tf="${v}" ${R ? 'disabled' : ''}>${v ? 'Đúng' : 'Sai'}</button>`;
        }).join('')}</div>
        ${R && !q.ok && !q.isTrue ? `<div class="correct-ans">Đáp án đúng: ${nl2br(q.qa.answer)}</div>` : ''}
      </div>`;
    }
    if (q.type === 'mc') {
      return `<div class="test-q ${cls}" data-num="${q.num}">${head}
        <div class="q-prompt">${nl2br(q.qa.prompt)}</div>
        <div class="q-sub">Chọn ${q.qa.aLab.toLowerCase()} đúng</div>
        <div class="options">${q.options.map((o, i) => {
          let c = '';
          const right = norm(o) === norm(q.qa.answer);
          if (R) c = right ? 'correct' : (q.given === i ? 'wrong' : 'dim');
          else if (q.given === i) c = 'selected';
          return `<button class="option ${c}" data-mc="${i}" ${R ? 'disabled' : ''}><span class="key">${letter(i)}</span><span>${nl2br(o)}</span></button>`;
        }).join('')}</div>
      </div>`;
    }
    // tự luận
    return `<div class="test-q ${cls}" data-num="${q.num}">${head}
      <div class="q-prompt">${nl2br(q.qa.prompt)}</div>
      <div class="q-sub">${q.qa.aLab} của bạn</div>
      ${R ? `
        <div class="${q.ok ? 'correct-ans' : 'your-ans'}">${q.given ? nl2br(q.given) : '<i>(bỏ trống)</i>'}</div>
        ${q.ok ? '' : `<div class="correct-ans">Đáp án đúng: ${nl2br(q.qa.answer)}</div><button class="link mt" data-override="${q.num}">Tôi đã trả lời đúng</button>`}`
        : `<input class="input" data-w="${q.num}" autocomplete="off" spellcheck="false" value="${esc(q.given)}" placeholder="Nhập đáp án bằng ${langName(q.qa.aLang)}">`}
    </div>`;
  }

  function matchHtml(sec) {
    const R = T.graded;
    const right = sec.options.map((o, i) => `<div><b>${letter(i)}.</b> ${nl2br(o)}</div>`).join('');
    const left = sec.qs.map(q => {
      const cls = R ? (q.ok ? 'ok' : 'no') : '';
      const correctIdx = sec.options.findIndex(o => norm(o) === norm(q.qa.answer));
      return `<div class="${cls}">
        <select class="input" data-match="${q.num}" ${R ? 'disabled' : ''}>
          <option value="">—</option>${sec.options.map((_, i) => `<option value="${i}" ${q.given === i ? 'selected' : ''}>${letter(i)}</option>`).join('')}
        </select>
        <span class="mt-text">${q.num}. ${nl2br(q.qa.prompt)}${R && !q.ok ? ` <span class="correct-ans small">→ ${letter(correctIdx)}</span>` : ''}</span>
      </div>`;
    }).join('');
    return `<div class="test-q"><div class="q-sub">Ghép mỗi mục bên trái với đáp án phù hợp bên phải</div>
      <div class="match-table"><div class="match-left">${left}</div><div class="match-right">${right}</div></div></div>`;
  }

  function drawTest() {
    const R = T.graded;
    let top = '';
    if (R) {
      const ok = T.sections.reduce((a, s) => a + s.qs.filter(q => q.ok).length, 0);
      const pct = Math.round((ok / T.total) * 100);
      const color = pct >= 80 ? 'var(--good)' : pct >= 50 ? 'var(--warn)' : 'var(--bad)';
      top = `<div class="panel center mb">
        <div class="score-ring" style="background:conic-gradient(${color} ${pct * 3.6}deg, var(--surface-2) 0)"><span style="background:var(--surface);width:110px;height:110px;border-radius:50%;display:flex;align-items:center;justify-content:center">${pct}%</span></div>
        <h2>${pct >= 80 ? 'Xuất sắc! 🎉' : pct >= 50 ? 'Khá tốt! Cố gắng thêm nhé 💪' : 'Cần ôn tập thêm 📚'}</h2>
        <div class="stats-row"><div class="stat"><b style="color:var(--good)">${ok}</b>Đúng</div><div class="stat"><b style="color:var(--bad)">${T.total - ok}</b>Sai</div></div>
        <div class="row gap" style="justify-content:center">
          <button class="btn primary big" id="retake">Làm bài kiểm tra mới</button>
          <a class="btn big" href="#/set/${set.id}/learn">🧠 Ôn lại bằng chế độ Học</a>
        </div>
      </div>`;
    } else {
      top = `<div class="panel mb row between"><div><h2 style="margin:0">${esc(set.title)}</h2><span class="muted">${T.total} câu hỏi</span></div><span class="pill" id="answered"></span></div>`;
    }
    box.innerHTML = top + T.sections.map(s => `<div class="section-title">${s.title}</div>` + (s.match ? matchHtml(s) : s.qs.map(q => qHtml(q, s)).join(''))).join('') +
      (R ? '' : `<div class="sticky-submit"><button class="btn primary big" id="submit">Nộp bài kiểm tra</button></div>`);
    updateAnswered();
  }

  const allQs = () => T.sections.flatMap(s => s.qs);
  const findQ = num => allQs().find(q => q.num === +num);
  const isAnswered = q => (q.type === 'written' ? q.given.trim() !== '' : q.given !== null && q.given !== undefined);
  function updateAnswered() {
    const el = $('#answered');
    if (el) el.textContent = `Đã trả lời ${allQs().filter(isAnswered).length}/${T.total}`;
  }

  box.addEventListener('click', e => {
    if (!T) return;
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'submit') return submit();
    if (b.id === 'retake') return setup();
    const qEl = b.closest('[data-num]');
    if (b.dataset.tf !== undefined && !T.graded) {
      findQ(qEl.dataset.num).given = b.dataset.tf === 'true';
      $$('[data-tf]', qEl).forEach(x => x.classList.toggle('selected', x === b)); updateAnswered();
    } else if (b.dataset.mc !== undefined && !T.graded) {
      findQ(qEl.dataset.num).given = +b.dataset.mc;
      $$('[data-mc]', qEl).forEach(x => x.classList.toggle('selected', x === b)); updateAnswered();
    } else if (b.dataset.override) {
      findQ(b.dataset.override).ok = true; drawTest();
    }
  });
  box.addEventListener('input', e => {
    if (e.target.dataset.w) { findQ(e.target.dataset.w).given = e.target.value; updateAnswered(); }
  });
  box.addEventListener('change', e => {
    if (e.target.dataset.match) { const v = e.target.value; findQ(e.target.dataset.match).given = v === '' ? null : +v; updateAnswered(); }
  });
  box.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.dataset.w) {
      e.preventDefault();
      const inputs = $$('input[data-w]', box);
      const nx = inputs[inputs.indexOf(e.target) + 1];
      nx ? nx.focus() : $('#submit')?.focus();
    }
  });

  function submit() {
    const left = allQs().filter(q => !isAnswered(q)).length;
    if (left && !confirm(`Bạn còn ${left} câu chưa trả lời. Vẫn nộp bài?`)) return;
    T.sections.forEach(s => s.qs.forEach(q => {
      if (q.type === 'tf') q.ok = q.given === q.isTrue;
      else if (q.type === 'mc') q.ok = q.given !== null && norm(q.options[q.given]) === norm(q.qa.answer);
      else if (q.type === 'written') q.ok = isCorrect(q.given, q.qa.answer);
      else if (q.type === 'match') q.ok = q.given !== null && norm(s.options[q.given]) === norm(q.qa.answer);
    }));
    T.graded = true;
    drawTest();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  setup();
}

/* =========================================================
   GHÉP THẺ (Match)
   ========================================================= */
function viewMatch(set) {
  app.innerHTML = modeHeader(set, 'match') + `<div id="mb"></div>`;
  const box = $('#mb');
  let timer = null;
  const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
  onCleanup(stop);

  function startScreen(result) {
    stop();
    const best = set.bestMatch;
    box.innerHTML = `
      <div class="end-box panel">
        <div class="big-emoji">${result ? (result.record ? '🏆' : '⏱️') : '🧩'}</div>
        ${result
          ? `<h2>${result.record ? 'Kỷ lục mới!' : 'Hoàn thành!'} ${fmtTime(result.time)}</h2>`
          : `<h2>Bạn đã sẵn sàng?</h2><p class="muted">Ghép tất cả thuật ngữ với định nghĩa của chúng nhanh nhất có thể. Chọn sai sẽ bị cộng thêm 1 giây.</p>`}
        ${best ? `<p class="muted">Thời gian tốt nhất: <b>${fmtTime(best)}</b></p>` : ''}
        <button class="btn primary big" id="play">${result ? 'Chơi lại' : 'Bắt đầu trò chơi'}</button>
      </div>`;
    $('#play').addEventListener('click', play);
  }

  function play() {
    // chọn tối đa 6 thẻ có thuật ngữ & định nghĩa không trùng nhau
    const seenT = new Set(), seenD = new Set(), uniq = [];
    shuffle(set.cards).forEach(c => {
      const t = norm(c.term), d = norm(c.def);
      if (seenT.has(t) || seenD.has(d) || seenT.has(d) || seenD.has(t)) return;
      seenT.add(t); seenD.add(d); uniq.push(c);
    });
    const cs = uniq.slice(0, 6);
    if (cs.length < 2) { box.innerHTML = `<div class="empty">Cần ít nhất 2 thẻ khác nhau để chơi.</div>`; return; }
    const tiles = shuffle(cs.flatMap(c => [
      { id: c.id, side: 't', text: c.term, lang: set.termLang },
      { id: c.id, side: 'd', text: c.def, lang: set.defLang },
    ]));
    let sel = null, left = cs.length, penalty = 0, busy = false;
    const t0 = performance.now();
    const elapsed = () => (performance.now() - t0 + penalty) / 1000;

    box.innerHTML = `
      <div class="match-top"><span id="clock">0.0 giây</span>${set.bestMatch ? `<span class="muted">Kỷ lục: ${fmtTime(set.bestMatch)}</span>` : ''}</div>
      <div class="match-grid">${tiles.map((t, i) => `<button class="tile" data-i="${i}">${nl2br(t.text)}</button>`).join('')}</div>`;
    timer = setInterval(() => { const el = $('#clock'); if (el) el.textContent = fmtTime(elapsed()); }, 100);

    box.querySelector('.match-grid').addEventListener('click', e => {
      const el = e.target.closest('.tile');
      if (!el || busy || el.classList.contains('matched')) return;
      const i = +el.dataset.i;
      if (sel === null) { sel = i; el.classList.add('sel'); return; }
      if (sel === i) { sel = null; el.classList.remove('sel'); return; }
      const a = tiles[sel], b = tiles[i];
      const elA = box.querySelector(`.tile[data-i="${sel}"]`);
      sel = null;
      elA.classList.remove('sel');
      if (a.id === b.id && a.side !== b.side) {
        elA.classList.add('matched'); el.classList.add('matched');
        if (--left === 0) finish();
      } else {
        penalty += 1000; busy = true;
        elA.classList.add('wrong'); el.classList.add('wrong');
        later(() => { elA.classList.remove('wrong'); el.classList.remove('wrong'); busy = false; }, 450);
      }
    });

    function finish() {
      stop();
      const time = elapsed();
      const record = !set.bestMatch || time < set.bestMatch;
      if (record) { set.bestMatch = time; saveDB(); }
      later(() => startScreen({ time, record }), 350);
    }
  }

  startScreen();
}

/* =========================================================
   VIẾT / CHÍNH TẢ (Write / Spell)
   ========================================================= */
function viewWrite(set) {
  const P = getPref(set, 'write', { answerWith: 'term', listen: false, starredOnly: false });
  let queue, idx, correct, wrong, S;

  app.innerHTML = modeHeader(set, 'write', `<button class="btn" id="opt">(Tuỳ chọn)</button>`) +
    `<div class="learn-progress" id="wp"></div><div class="learn-box" id="wb"></div>`;
  const box = $('#wb');

  function start(list) {
    queue = shuffle(list || pool(set, P.starredOnly));
    idx = 0; correct = []; wrong = [];
    ask();
  }
  function drawProgress() {
    $('#wp').innerHTML = `<div class="labels"><span>${Math.min(idx + 1, queue.length)} / ${queue.length}</span><span><span style="color:var(--good)">Đúng ${correct.length}</span> · <span style="color:var(--bad)">Sai ${wrong.length}</span></span></div>
      <div class="pbar"><div class="p-mastered" style="width:${(correct.length / queue.length) * 100}%"></div><div style="width:${(wrong.length / queue.length) * 100}%;background:var(--bad)"></div></div>`;
  }

  function ask() {
    drawProgress();
    if (idx >= queue.length) return drawEnd();
    const c = queue[idx];
    const qa = makeQA(set, c, P.answerWith);
    S = { c, qa, stage: 'answer' };
    box.innerHTML = `
      <div class="q-card">
        <div class="q-head"><span class="muted small">${P.listen ? '🎧 Nghe và viết lại' : qa.pLab + ' ' + speakBtn(qa.prompt, qa.pLang)}</span><span class="pill">${P.listen ? 'Chính tả' : 'Viết'}</span></div>
        ${P.listen
          ? `<div class="center" style="padding:10px 0 20px"><button class="speak-big" id="say" title="Nghe lại (Ctrl+Space)">🔊</button><div class="muted small mt">Gợi ý: ${nl2br(qa.prompt)}</div></div>`
          : `<div class="q-prompt">${nl2br(qa.prompt)}</div>`}
        <form id="wf">
          <span class="field-label">Nhập ${qa.aLab.toLowerCase()} (${langName(qa.aLang)})</span>
          <input class="input big" id="ans" autocomplete="off" spellcheck="false" lang="${qa.aLang.slice(0, 2)}">
          <div class="row between mt"><button type="button" class="link" id="skip">Không biết?</button><button class="btn primary">Trả lời</button></div>
        </form>
        <div id="fb"></div>
      </div>`;
    const inp = $('#ans'); inp.focus();
    if (P.listen) { const say = () => speak(qa.answer, qa.aLang); $('#say').addEventListener('click', say); later(say, 250); }
    $('#wf').addEventListener('submit', e => { e.preventDefault(); submit(inp.value); });
    $('#skip').addEventListener('click', () => S.stage === 'answer' && submit('', true));
  }

  function submit(val, skipped = false) {
    const inp = $('#ans');
    if (S.stage === 'answer') {
      if (!skipped && !val.trim()) return;
      if (!skipped && isCorrect(val, S.qa.answer)) {
        correct.push(S.c); S.stage = 'done';
        inp.classList.add('ok'); inp.disabled = true;
        $('#fb').innerHTML = `<div class="feedback good"><b>Chính xác! 🎉</b></div>`;
        drawProgress();
        const token = S;
        later(() => { if (S === token) { idx++; ask(); } }, 800);
        return;
      }
      wrong.push(S.c); S.stage = 'copy';
      inp.classList.add('no'); inp.disabled = true;
      $('#wf .row').classList.add('hidden');
      drawProgress();
      $('#fb').innerHTML = `
        <div class="feedback bad">
          <b>${skipped ? 'Hãy ghi nhớ đáp án này' : 'Chưa đúng'}</b>
          ${!skipped ? `<div class="ans"><span class="muted small">Bạn trả lời:</span> <span class="your-ans">${esc(val)}</span></div>` : ''}
          <div class="ans"><span class="muted small">Đáp án đúng:</span> <b style="color:var(--good)">${nl2br(S.qa.answer)}</b> ${speakBtn(S.qa.answer, S.qa.aLang)}</div>
        </div>
        <form id="cf" class="mt">
          <span class="field-label">Gõ lại đáp án đúng để tiếp tục</span>
          <input class="input" id="copy" autocomplete="off" spellcheck="false">
        </form>
        <div class="feedback-actions">
          ${!skipped ? `<button class="link" id="override">Tôi đã trả lời đúng</button>` : '<span></span>'}
          <button class="link" id="skipCopy">Bỏ qua →</button>
        </div>`;
      const cp = $('#copy'); cp.focus();
      $('#cf').addEventListener('submit', e => {
        e.preventDefault();
        if (isCorrect(cp.value, S.qa.answer)) { idx++; ask(); }
        else { cp.classList.add('no'); setTimeout(() => cp.classList.remove('no'), 400); }
      });
      $('#skipCopy').addEventListener('click', () => { idx++; ask(); });
      $('#override')?.addEventListener('click', () => { wrong.pop(); correct.push(S.c); idx++; ask(); });
    }
  }

  function drawEnd() {
    S = null;
    const pct = Math.round((correct.length / queue.length) * 100);
    box.innerHTML = `
      <div class="end-box">
        <div class="big-emoji">${pct === 100 ? '🏆' : '✍️'}</div>
        <h2>Bạn đúng ${correct.length}/${queue.length} (${pct}%)</h2>
        ${wrong.length ? `<div class="round-list">${wrong.map(c => `<div><span>❌</span><b>${nl2br(c.term)}</b><span>${nl2br(c.def)}</span></div>`).join('')}</div>` : ''}
        <div class="row gap" style="justify-content:center">
          ${wrong.length ? `<button class="btn primary big" id="retryWrong">Ôn lại ${wrong.length} từ sai</button>` : ''}
          <button class="btn big" id="restart">Bắt đầu lại</button>
        </div>
      </div>`;
    const ws = [...wrong];
    $('#retryWrong')?.addEventListener('click', () => start(ws));
    $('#restart').addEventListener('click', () => start());
  }

  document.addEventListener('keydown', ctrlSpace);
  onCleanup(() => document.removeEventListener('keydown', ctrlSpace));
  function ctrlSpace(e) { if (P.listen && S && e.ctrlKey && e.code === 'Space') { e.preventDefault(); speak(S.qa.answer, S.qa.aLang); } }

  $('#opt').addEventListener('click', () => openModal('Tuỳ chọn Viết / Chính tả', `
    <div class="opt-row"><span>Trả lời bằng</span>
      <select class="input" id="oAns" style="width:auto"><option value="term">Thuật ngữ</option><option value="def">Định nghĩa</option><option value="both">Cả hai</option></select></div>
    <div class="opt-row"><span>Chế độ Chính tả (nghe phát âm rồi viết lại)</span><input type="checkbox" id="oListen"></div>
    <div class="opt-row"><span>Chỉ thuật ngữ gắn sao (${set.cards.filter(c => c.starred).length})</span><input type="checkbox" id="oStar"></div>
    <div class="row mt" style="justify-content:flex-end"><button class="btn primary" id="oSave">Áp dụng</button></div>`, {
    onMount: el => {
      $('#oAns', el).value = P.answerWith; $('#oListen', el).checked = P.listen; $('#oStar', el).checked = P.starredOnly;
      $('#oSave', el).addEventListener('click', () => {
        Object.assign(P, { answerWith: $('#oAns', el).value, listen: $('#oListen', el).checked, starredOnly: $('#oStar', el).checked });
        setPref(set, 'write', P); closeModal(); start();
      });
    },
  }));

  start();
}

/* ---------------- Khởi động ---------------- */
loadDB();
initChrome();
route();
