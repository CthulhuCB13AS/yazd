'use strict';
/* Persisch-Karten – Scans → Vokabeln (Claude) → GitHub → Lernen (PWA) */

const DAY = 86400000;
const INTERVALS = [0, 1, 2, 4, 8, 16, 32, 64, 128]; // Tage je Fach (Leitner)
const MAX_BOX = INTERVALS.length - 1;
const PROGRESS_PATH = 'data/progress.json';
const DEFAULT_SCHEME = `â = langes a (ا/آ), a = kurzes a, e = kurzes e (Kasra), o = kurzes o (Damma), i = langes i (ی), u = langes u (و), ey/ow = Diphthonge.
x = خ, š = ش, č = چ, ž = ژ, j = ج, q = ق und غ, h = ح und ه, s = ث/س/ص, z = ذ/ز/ض/ظ, t = ت/ط, ' = ع und ء (nicht am Wortanfang).
Ezâfe als -e bzw. -ye (ketâb-e man). Verbpräfixe mit Bindestrich (mi-ravam, na-raftam). Kleinschreibung, Standardaussprache Teheran.`;
const K = { settings: 'pv.settings', progress: 'pv.progress', vocab: 'pv.vocab', pending: 'pv.pending', newToday: 'pv.newToday' };

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn('Speichern fehlgeschlagen', e); } };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).slice(0, 12);
const today = () => new Date().toISOString().slice(0, 10);
const startOfDay = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const S = {
  settings: {},
  vocab: { version: 1, cards: [] },
  progress: load(K.progress, {}),
  pending: load(K.pending, []),
  pageImages: {},
  session: null,
  editId: null,
};

/* ---------- Einstellungen ---------- */
function guessRepo() {
  const h = location.hostname;
  if (h.endsWith('.github.io')) {
    const owner = h.split('.')[0];
    const seg = location.pathname.split('/').filter(Boolean)[0];
    return { owner, repo: seg && !seg.includes('.') ? seg : `${owner}.github.io` };
  }
  return { owner: '', repo: '' };
}
function loadSettings() {
  const g = guessRepo();
  S.settings = Object.assign({
    owner: g.owner, repo: g.repo, branch: 'main', path: 'data/vocab.json', ghToken: '',
    apiKey: '', model: 'claude-sonnet-5-5', newPerDay: 20, syncProgress: false,
    webSearch: false, translitScheme: DEFAULT_SCHEME,
    learnCourse: '', learnDir: 'fa-de', learnMode: 'due',
  }, load(K.settings, {}));
}
const saveSettings = () => store(K.settings, S.settings);
const hasGh = () => !!(S.settings.owner && S.settings.repo && S.settings.ghToken);

/* ---------- UI-Helfer ---------- */
let toastTimer;
function toast(msg, ms = 3200) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}
const setStatus = s => { $('#status').textContent = s; };
function showView(name) {
  $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
  $$('.tabs button').forEach(b => { const on = b.dataset.view === name; b.classList.toggle('active', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  if (name === 'list') renderList();
  if (name === 'learn') renderLearnSetup();
  window.scrollTo(0, 0);
}

/* ---------- Base64 (UTF-8 sicher) ---------- */
function b64encode(str) {
  const bytes = new TextEncoder().encode(str); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const b64decode = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0)));

/* ---------- GitHub ---------- */
const encPath = p => p.split('/').map(encodeURIComponent).join('/');
async function gh(path, opts = {}) {
  const s = S.settings;
  return fetch(`https://api.github.com/repos/${encodeURIComponent(s.owner)}/${encodeURIComponent(s.repo)}/${path}`, {
    cache: 'no-store', ...opts,
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${s.ghToken}`, 'X-GitHub-Api-Version': '2022-11-28', ...(opts.headers || {}) },
  });
}
async function ghErr(r) {
  let m = ''; try { m = (await r.json()).message; } catch { }
  if (r.status === 401) return 'GitHub: Token ungültig oder abgelaufen.';
  if (r.status === 403) return 'GitHub: keine Berechtigung (Token braucht „Contents: Read and write“ für dieses Repo).';
  if (r.status === 404) return 'GitHub: Repo nicht gefunden (Name prüfen / Token hat keinen Zugriff).';
  return `GitHub ${r.status}: ${m || r.statusText}`;
}
async function ghGetJson(filePath) {
  const ref = encodeURIComponent(S.settings.branch);
  const r = await gh(`contents/${encPath(filePath)}?ref=${ref}`);
  if (r.status === 404) {
    const rr = await gh(''); // Repo prüfen
    if (!rr.ok) throw new Error(await ghErr(rr));
    return { data: null, sha: null };
  }
  if (!r.ok) throw new Error(await ghErr(r));
  const j = await r.json();
  let text;
  if (j.content && j.encoding === 'base64') text = b64decode(j.content);
  else text = await (await gh(`contents/${encPath(filePath)}?ref=${ref}`, { headers: { Accept: 'application/vnd.github.raw+json' } })).text();
  return { data: JSON.parse(text), sha: j.sha };
}
async function ghPutJson(filePath, data, sha, message) {
  const body = { message, content: b64encode(prettyJson(data)), branch: S.settings.branch };
  if (sha) body.sha = sha;
  const r = await gh(`contents/${encPath(filePath)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) { const e = new Error(await ghErr(r)); e.status = r.status; throw e; }
}
/** Holt die aktuelle Datei, wendet mutate an und schreibt zurück (mit Retry bei Konflikt). */
async function ghUpdate(filePath, mutate, message, empty) {
  for (let attempt = 0; ; attempt++) {
    const { data, sha } = await ghGetJson(filePath);
    const next = mutate(data ?? structuredClone(empty));
    try { await ghPutJson(filePath, next, sha, message); return next; }
    catch (e) { if ((e.status === 409 || e.status === 422) && attempt < 3) { await new Promise(r => setTimeout(r, 800)); continue; } throw e; }
  }
}
// Eine Karte pro Zeile → lesbare Diffs auf GitHub
function prettyJson(data) {
  if (data && Array.isArray(data.cards)) {
    const { cards, ...rest } = data;
    const head = JSON.stringify(rest).slice(0, -1);
    return `${head}${head.length > 1 ? ',' : ''}\n"cards":[\n${cards.map(c => JSON.stringify(c)).join(',\n')}\n]}\n`;
  }
  return JSON.stringify(data, null, 1) + '\n';
}

/* ---------- Vokabeln laden / speichern ---------- */
function normalizeVocab(d) {
  const cards = Array.isArray(d?.cards) ? d.cards : Array.isArray(d) ? d : [];
  return { version: 1, cards: cards.filter(c => c && c.id && (c.fa || c.de)) };
}
async function loadVocab(silent) {
  if (!silent) setStatus('lädt …');
  try {
    let data;
    if (hasGh()) data = (await ghGetJson(S.settings.path)).data;
    else {
      const r = await fetch(`${S.settings.path}?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      data = await r.json();
    }
    S.vocab = normalizeVocab(data);
    store(K.vocab, S.vocab);
    setStatus(`${S.vocab.cards.length} Karten`);
  } catch (e) {
    console.warn(e);
    S.vocab = normalizeVocab(load(K.vocab, null));
    setStatus(S.vocab.cards.length ? `${S.vocab.cards.length} Karten (offline)` : 'keine Verbindung');
    if (hasGh()) toast(e.message);
  }
  if (S.settings.syncProgress && hasGh()) syncProgress(true);
  renderAll();
}
async function saveVocab(mutate, message) {
  if (!hasGh()) { toast('Zum Speichern bitte GitHub-Token in den Einstellungen eintragen.'); showView('settings'); throw new Error('no token'); }
  setStatus('speichert …');
  try {
    const next = await ghUpdate(S.settings.path, d => { const v = normalizeVocab(d); mutate(v); v.updated = new Date().toISOString(); return v; }, message, { version: 1, cards: [] });
    S.vocab = normalizeVocab(next); store(K.vocab, S.vocab);
    setStatus(`${S.vocab.cards.length} Karten · gespeichert`);
    renderAll();
  } catch (e) { setStatus('Fehler'); toast(e.message, 6000); throw e; }
}
const courses = () => [...new Set(S.vocab.cards.map(c => c.course || 'Ohne Kurs'))].sort((a, b) => a.localeCompare(b, 'de'));

/* ---------- Persisch normalisieren (Duplikate) ---------- */
const normFa = s => String(s || '')
  .replace(/[ً-ٰٟـ]/g, '')     // Harakat, Tatweel
  .replace(/[‌‍‏‎]/g, '')       // ZWNJ etc.
  .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[ۀة]/g, 'ه').replace(/[أإآ]/g, 'ا')
  .replace(/\s+/g, '').trim();

/* ---------- Lernfortschritt ---------- */
const saveProgress = () => store(K.progress, S.progress);
async function syncProgress(silent) {
  if (!hasGh()) return;
  try {
    const local = S.progress;
    const merged = await ghUpdate(PROGRESS_PATH, remote => {
      const out = { ...(remote?.items || {}) };
      for (const [k, v] of Object.entries(local)) if (!out[k] || (v.last || 0) > (out[k].last || 0)) out[k] = v;
      return { version: 1, updated: new Date().toISOString(), items: out };
    }, 'Lernfortschritt synchronisiert', { version: 1, items: {} });
    S.progress = merged.items; saveProgress();
    if (!silent) toast('Lernfortschritt synchronisiert');
    renderLearnSetup();
  } catch (e) { if (!silent) toast(e.message); console.warn(e); }
}
function newTodayCount() { const n = load(K.newToday, {}); return n.date === today() ? n.n : 0; }
function bumpNewToday() { store(K.newToday, { date: today(), n: newTodayCount() + 1 }); }

/* ---------- Lernen ---------- */
function filteredCards(course) {
  return S.vocab.cards.filter(c => !course || (c.course || 'Ohne Kurs') === course);
}
function itemsFor(course, dir) {
  const dirs = dir === 'mix' ? ['fa-de', 'de-fa'] : [dir];
  const out = [];
  for (const card of filteredCards(course)) for (const d of dirs) out.push({ card, dir: d, key: `${card.id}|${d}` });
  return out;
}
function counts(course, dir) {
  const now = Date.now(); let due = 0, fresh = 0;
  for (const it of itemsFor(course, dir)) { const p = S.progress[it.key]; if (!p) fresh++; else if (p.due <= now) due++; }
  return { due, fresh, total: filteredCards(course).length };
}
function renderLearnSetup() {
  const sel = $('#learnCourse'), cur = S.settings.learnCourse;
  sel.innerHTML = `<option value="">Alle Kurse</option>` + courses().map(c => `<option ${c === cur ? 'selected' : ''}>${esc(c)}</option>`).join('');
  $('#learnDir').value = S.settings.learnDir; $('#learnMode').value = S.settings.learnMode;
  const { due, fresh, total } = counts(sel.value, $('#learnDir').value);
  const newLeft = Math.max(0, S.settings.newPerDay - newTodayCount());
  $('#learnStats').innerHTML = total
    ? `<div><b>${due}</b><span>fällig</span></div><div><b>${Math.min(fresh, newLeft)}</b><span>neu heute</span></div><div><b>${total}</b><span>Karten</span></div>`
    : `<p class="muted">Noch keine Vokabeln. Lade am Laptop unter <b>Import</b> Scans hoch.</p>`;
}
function startSession() {
  const course = $('#learnCourse').value, dir = $('#learnDir').value, mode = $('#learnMode').value;
  Object.assign(S.settings, { learnCourse: course, learnDir: dir, learnMode: mode }); saveSettings();
  const items = itemsFor(course, dir);
  let queue;
  if (mode === 'all') queue = shuffle(items.slice());
  else {
    const now = Date.now();
    const due = items.filter(it => S.progress[it.key] && S.progress[it.key].due <= now);
    const fresh = items.filter(it => !S.progress[it.key]).slice(0, Math.max(0, S.settings.newPerDay - newTodayCount()));
    // fällige Karten gemischt, neue Karten (in Notiz-Reihenfolge) gleichmäßig eingestreut
    const d = shuffle(due), total = d.length + fresh.length; let di = 0, fi = 0;
    queue = [];
    for (let i = 0; i < total; i++) {
      const takeFresh = fi < fresh.length && (di >= d.length || (fi + 1) / fresh.length <= (i + 1) / total);
      queue.push(takeFresh ? fresh[fi++] : d[di++]);
    }
  }
  if (!queue.length) { toast(items.length ? 'Heute ist nichts fällig. wähle „Alle Karten“ zum freien Üben.' : 'Keine Karten in dieser Auswahl.'); return; }
  S.session = { queue, pos: 0, mode, total: queue.length, stats: { again: 0, good: 0, easy: 0 }, seen: new Set() };
  $('#learnSetup').classList.add('hidden'); $('#learnDone').classList.add('hidden'); $('#learnSession').classList.remove('hidden');
  showCard();
}
const faVoice = () => ('speechSynthesis' in window) && speechSynthesis.getVoices().find(v => v.lang && v.lang.toLowerCase().startsWith('fa'));
function showCard() {
  const s = S.session, it = s.queue[s.pos], c = it.card;
  const fa = `<div class="fa big" dir="rtl" lang="fa">${esc(c.fa)}</div>`;
  const de = `<div class="de big">${esc(c.de)}</div>`;
  const tr = c.translit ? `<div class="translit">${esc(c.translit)}</div>` : '';
  const voc = c.faVocal && c.faVocal !== c.fa ? `<div class="fa-vocal" dir="rtl" lang="fa">${esc(c.faVocal)}</div>` : '';
  const notes = c.notes ? `<div class="notes">${esc(c.notes)}</div>` : '';
  $('#cardFront').innerHTML = it.dir === 'fa-de' ? fa : de;
  $('#cardBack').innerHTML = (it.dir === 'fa-de' ? voc + de + tr : fa + voc + tr) + notes;
  const p = S.progress[it.key];
  $('#cardMeta').innerHTML = `<span>${esc(c.course || '')}</span><span>${!p ? 'neu' : 'Fach ' + p.box}</span>`;
  $('#cardBack').classList.add('hidden'); $('#card').classList.remove('flipped');
  $('#flipBtn').classList.remove('hidden'); $('#gradeBtns').classList.add('hidden');
  $('#speakBtn').classList.toggle('hidden', !(faVoice() && it.dir === 'fa-de'));
  const done = s.pos, total = s.queue.length;
  $('#progressFill').style.width = `${(done / total) * 100}%`;
  $('#progressText').textContent = `${done}/${total}`;
  $('#card').focus({ preventScroll: true });
}
function flip() {
  if (!S.session || !$('#cardBack').classList.contains('hidden')) return;
  $('#cardBack').classList.remove('hidden'); $('#card').classList.add('flipped');
  $('#flipBtn').classList.add('hidden'); $('#gradeBtns').classList.remove('hidden');
  const it = S.session.queue[S.session.pos];
  $('#speakBtn').classList.toggle('hidden', !faVoice());
}
function speak() {
  const v = faVoice(); if (!v) return;
  const u = new SpeechSynthesisUtterance(S.session.queue[S.session.pos].card.fa); u.voice = v; u.lang = v.lang;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
function grade(g) {
  const s = S.session; if (!s || $('#cardBack').classList.contains('hidden')) return;
  const it = s.queue[s.pos]; s.stats[g]++;
  if (s.mode === 'due') {
    const now = Date.now();
    const p = S.progress[it.key] || { box: 0, reps: 0, lapses: 0 };
    if (!S.progress[it.key]) bumpNewToday();
    if (g === 'again') {
      if (p.box > 1) p.lapses = (p.lapses || 0) + 1;
      p.box = 0; p.due = now;
      s.queue.splice(Math.min(s.queue.length, s.pos + 4), 0, it); // später nochmal
    } else {
      p.box = Math.min(MAX_BOX, (p.box || 0) + (g === 'easy' ? 2 : 1));
      p.due = startOfDay(now) + INTERVALS[p.box] * DAY + 3 * 3600000; // ab 03:00 des Zieltags fällig
    }
    p.reps = (p.reps || 0) + 1; p.last = now;
    S.progress[it.key] = p; saveProgress();
  } else if (g === 'again') {
    s.queue.splice(Math.min(s.queue.length, s.pos + 4), 0, it);
  }
  s.pos++;
  if (s.pos >= s.queue.length) endSession(); else showCard();
}
function endSession(aborted) {
  const s = S.session; S.session = null;
  $('#learnSession').classList.add('hidden');
  if (aborted || !s) { $('#learnSetup').classList.remove('hidden'); renderLearnSetup(); }
  else {
    $('#doneText').textContent = `${s.stats.good + s.stats.easy} gewusst · ${s.stats.again}× nochmal`;
    $('#learnDone').classList.remove('hidden');
  }
  if (S.settings.syncProgress && hasGh() && s && s.mode === 'due') syncProgress(true);
}

/* ---------- Vokabelliste ---------- */
function visibleCards() {
  const q = $('#search').value.trim().toLowerCase(), qn = normFa(q);
  return filteredCards($('#listCourse').value).filter(c => !q ||
    (qn && normFa(c.fa).includes(qn)) || (c.translit || '').toLowerCase().includes(q) || (c.de || '').toLowerCase().includes(q) || (c.notes || '').toLowerCase().includes(q));
}
function renderList() {
  const sel = $('#listCourse'), cur = sel.value;
  sel.innerHTML = `<option value="">Alle Kurse</option>` + courses().map(c => `<option ${c === cur ? 'selected' : ''}>${esc(c)}</option>`).join('');
  const list = visibleCards();
  $('#listCount').textContent = `${list.length} von ${S.vocab.cards.length}`;
  $('#vocabList').innerHTML = list.slice().reverse().map(c => {
    const p = S.progress[`${c.id}|fa-de`];
    return `<li data-id="${esc(c.id)}">
      <div class="fa" dir="rtl" lang="fa">${esc(c.faVocal || c.fa)}</div>
      <div class="info"><b>${esc(c.de)}</b><span class="translit">${esc(c.translit || '')}</span><span class="muted small">${esc(c.course || '')}${p ? ' · Fach ' + p.box : ''}</span></div>
    </li>`;
  }).join('') || `<li class="empty muted">Keine Treffer.</li>`;
}
function openEdit(id) {
  const f = $('#editForm'); S.editId = id;
  const c = id ? S.vocab.cards.find(x => x.id === id) : { course: S.settings.learnCourse || '' };
  for (const n of ['fa', 'faVocal', 'translit', 'de', 'notes', 'course']) f.elements[n].value = c?.[n] || '';
  $('#editTitle').textContent = id ? 'Karte bearbeiten' : 'Neue Karte';
  $('#deleteBtn').classList.toggle('hidden', !id);
  $('#editDialog').returnValue = '';
  $('#editDialog').showModal();
}
async function onEditClose() {
  const action = $('#editDialog').returnValue, f = $('#editForm'), id = S.editId;
  if (action === 'save') {
    const vals = Object.fromEntries(['fa', 'faVocal', 'translit', 'de', 'notes', 'course'].map(n => [n, f.elements[n].value.trim()]));
    if (!vals.fa || !vals.de) return toast('Persisch und Deutsch sind Pflicht.');
    if (id) await saveVocab(v => { const c = v.cards.find(x => x.id === id); if (c) Object.assign(c, vals); }, `Vokabel geändert: ${vals.fa}`).catch(() => { });
    else await saveVocab(v => v.cards.push({ id: uid(), ...vals, added: today(), source: 'manuell' }), `Vokabel hinzugefügt: ${vals.fa}`).catch(() => { });
  } else if (action === 'delete' && id) {
    const c = S.vocab.cards.find(x => x.id === id);
    if (confirm(`„${c?.fa} – ${c?.de}“ wirklich löschen?`))
      await saveVocab(v => { v.cards = v.cards.filter(x => x.id !== id); }, `Vokabel gelöscht: ${c?.fa}`).catch(() => { });
  }
}
function downloadJson() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([prettyJson(S.vocab)], { type: 'application/json' }));
  a.download = 'vocab.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- Import: Scans → Bilder ---------- */
let pdfjsReady;
function loadPdfJs() {
  return pdfjsReady ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    s.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; res(); };
    s.onerror = () => { pdfjsReady = null; rej(new Error('PDF-Bibliothek konnte nicht geladen werden.')); };
    document.head.appendChild(s);
  });
}
const MAX_PX = 2000;
function canvasToJpeg(c) { return c.toDataURL('image/jpeg', 0.85); }
async function fileToPages(file, log) {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    await loadPdfJs();
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      log(`${file.name}: Seite ${i}/${pdf.numPages} wird gerendert …`);
      const page = await pdf.getPage(i);
      const v1 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: Math.min(4, MAX_PX / Math.max(v1.width, v1.height)) });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      pages.push({ label: pdf.numPages > 1 ? `${file.name} · S. ${i}` : file.name, dataUrl: canvasToJpeg(c) });
    }
    return pages;
  }
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { bmp = await createImageBitmap(file); }
  const f = Math.min(1, MAX_PX / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * f); c.height = Math.round(bmp.height * f);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return [{ label: file.name, dataUrl: canvasToJpeg(c) }];
}

/* ---------- Import: Claude ---------- */
const PROMPT = `Du siehst den Scan einer Seite mit handschriftlichen Notizen aus einem Persisch-Kurs (Farsi). Extrahiere alle Vokabeln und kurzen Lernausdrücke, die auf der Seite notiert sind.

Antworte ausschließlich mit JSON in genau diesem Format, ohne weiteren Text:
{"entries":[{"fa":"…","translit":"…","de":"…","notes":"…","uncertain":false}]}

Regeln:
- "fa": das Wort/der Ausdruck in persischer Schrift. Steht in den Notizen nur eine lateinische Umschrift, schreibe das Wort korrekt in persischer Schrift und setze "uncertain": true.
- "translit": die Umschrift so, wie sie in den Notizen steht. Fehlt sie, ergänze eine einfache Umschrift (z. B. "ketâb", "xâne", "mi-xâham").
- "de": die deutsche Bedeutung wie notiert. Ist die Bedeutung in einer anderen Sprache notiert, übersetze sie ins Deutsche. Fehlt sie, ergänze sie und setze "uncertain": true.
- "notes": nur kurze Zusatzinfos, die zur Vokabel auf der Seite stehen (Plural, Präsensstamm, Beispielsatz, Wortart). Sonst leerer String.
- Bei Verben: Infinitiv als Eintrag; Präsensstamm in "notes", falls notiert.
- Durchgestrichenes ignorieren. Nichts erfinden, was nicht auf der Seite steht. Reine Grammatik-Erklärungen, Daten oder Hausaufgabenhinweise sind keine Vokabeln.
- "uncertain": true, wenn die Handschrift schwer lesbar war oder du etwas ergänzt oder korrigiert hast; erkläre es dann kurz in "notes" (z. B. "Schrift ergänzt").
- Reihenfolge wie auf der Seite. Enthält die Seite keine Vokabeln: {"entries":[]}`;

async function claudeRequest(body) {
  const s = S.settings;
  for (let attempt = 0; ; attempt++) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': s.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: s.model, ...body }),
    });
    if (r.ok) return r.json();
    if ((r.status === 429 || r.status === 529 || r.status >= 500) && attempt < 3) { await new Promise(res => setTimeout(res, 4000 * (attempt + 1))); continue; }
    let m = ''; try { m = (await r.json()).error?.message; } catch { }
    if (r.status === 401) throw new Error('Claude: API-Key ungültig.');
    const e = new Error(`Claude ${r.status}: ${m || r.statusText}`); e.status = r.status; throw e;
  }
}
/** Schickt eine Nachricht an Claude und gibt den Antworttext zurück. tools optional (z. B. Websuche). */
async function claudeCall(content, maxTokens = 8000, tools) {
  const messages = [{ role: 'user', content }];
  let text = '';
  for (let turn = 0; turn < 4; turn++) {
    const j = await claudeRequest({ max_tokens: maxTokens, messages, ...(tools ? { tools } : {}) });
    text += j.content.filter(c => c.type === 'text').map(c => c.text).join('');
    if (j.stop_reason !== 'pause_turn') break;      // lange Websuche: weiterlaufen lassen
    messages.push({ role: 'assistant', content: j.content });
  }
  return text;
}
function parseJson(text) {
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('Antwort enthielt kein JSON.');
  return JSON.parse(text.slice(a, b + 1));
}
function parseEntries(text) {
  const j = parseJson(text);
  return (j.entries || []).map(e => ({
    fa: String(e.fa || '').trim(), translit: String(e.translit || '').trim(), de: String(e.de || '').trim(),
    notes: String(e.notes || '').trim(), uncertain: !!e.uncertain,
  })).filter(e => e.fa || e.de);
}
/* ---------- Prüfen & ergänzen: Rechtschreibung, Vokalisierung, Umschrift ---------- */
const CHECK_BATCH = 25;
function checkPrompt(items, web) {
  return `Du bist Lektor für Persisch (Farsi, iranischer Standard). Die folgenden Vokabeln stammen aus handschriftlichen Kursnotizen einer deutschsprachigen Person. Bearbeite jeden Eintrag:

1. "fa": Rechtschreibung prüfen und nur wenn nötig korrigieren. Persische Buchstaben verwenden (ی und ک, nicht ي und ك), Halbabstand (ZWNJ, U+200C) wo üblich (z. B. می‌روم, کتاب‌ها). Ohne Kurzvokalzeichen.
2. "faVocal": dieselbe Form vollständig vokalisiert (Fatha, Kasra, Damma, Sukun, Tashdid), nach Standardaussprache.
3. "translit": lateinische Umschrift nach diesen Regeln:
${S.settings.translitScheme || DEFAULT_SCHEME}
4. "de": deutsche Bedeutung unverändert übernehmen; nur Tippfehler oder eindeutig falsche Bedeutungen korrigieren.
5. "comment": kurz auf Deutsch, was an "fa" oder "de" geändert wurde und warum. Leer, wenn nichts geändert wurde.
${web ? '\nSchlage zweifelhafte Schreibungen mit der Websuche in Wörterbüchern nach (z. B. vajehyab.com, abadis.ir, Dehkhoda).\n' : ''}
Antworte ausschließlich mit JSON, genau ein Ergebnis pro Eintrag, Feld "i" wie in der Eingabe:
{"results":[{"i":0,"fa":"","faVocal":"","translit":"","de":"","comment":""}]}

Einträge:
${JSON.stringify(items.map((e, i) => ({ i, fa: e.fa, translit: e.translit || '', de: e.de, notes: e.notes || '' })))}`;
}
/** Gibt pro Eintrag {fa, faVocal, translit, de, comment} zurück (gleiche Reihenfolge, null bei Fehler). */
async function checkEntries(entries, log = () => { }) {
  if (!S.settings.apiKey) { toast('Bitte zuerst den Claude-API-Key eintragen.'); showView('settings'); throw new Error('no key'); }
  const out = new Array(entries.length).fill(null);
  let web = !!S.settings.webSearch;
  for (let start = 0; start < entries.length; start += CHECK_BATCH) {
    const batch = entries.slice(start, start + CHECK_BATCH);
    log(`Prüfe ${start + 1}–${start + batch.length} von ${entries.length} …`);
    let text;
    try {
      text = await claudeCall([{ type: 'text', text: checkPrompt(batch, web) }], 12000,
        web ? [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5 }] : undefined);
    } catch (e) {
      if (web && e.status === 400) { // Websuche nicht freigeschaltet → ohne weiter
        web = false; toast('Websuche nicht verfügbar – prüfe ohne Websuche weiter.', 5000);
        text = await claudeCall([{ type: 'text', text: checkPrompt(batch, false) }], 12000);
      } else throw e;
    }
    for (const r of parseJson(text).results || []) {
      const i = Number(r.i);
      if (i >= 0 && i < batch.length) out[start + i] = {
        fa: String(r.fa || '').trim(), faVocal: String(r.faVocal || '').trim(),
        translit: String(r.translit || '').trim(), de: String(r.de || '').trim(), comment: String(r.comment || '').trim(),
      };
    }
  }
  return out;
}
async function checkPending(list) {
  const items = list || S.pending.filter(p => p.selected);
  if (!items.length) return toast('Keine Vokabeln ausgewählt.');
  const btn = $('#checkPendingBtn'); btn.disabled = true;
  const line = document.createElement('div'); $('#impLog').appendChild(line);
  try {
    const res = await checkEntries(items, t => line.textContent = t);
    let fixed = 0;
    items.forEach((p, k) => {
      const r = res[k]; if (!r) return;
      if (r.fa && r.fa !== p.fa) { p.faOrig = p.faOrig || p.fa; p.fa = r.fa; p.fixed = true; fixed++; }
      if (r.de && r.de !== p.de) { p.deOrig = p.deOrig || p.de; p.de = r.de; p.fixed = true; }
      if (r.faVocal) p.faVocal = r.faVocal;
      if (r.translit) p.translit = r.translit;
      p.comment = r.comment; p.checked = true;
    });
    store(K.pending, S.pending); renderPending();
    line.textContent = `Geprüft: ${items.length} Vokabeln, ${fixed} Schreibung(en) korrigiert.`; line.className = 'ok';
  } catch (e) { if (e.message !== 'no key') { line.textContent = `Fehler – ${e.message}`; line.className = 'err'; } }
  finally { btn.disabled = false; }
}

let checkProposals = [];
async function checkSaved() {
  const cards = visibleCards();
  if (!cards.length) return toast('Keine Karten angezeigt.');
  if (cards.length > 60 && !confirm(`${cards.length} Karten prüfen? Das dauert etwas und verursacht API-Kosten.`)) return;
  const btn = $('#checkListBtn'); btn.disabled = true; const label = btn.textContent;
  try {
    const res = await checkEntries(cards, t => btn.textContent = t);
    checkProposals = cards.map((c, k) => ({ c, r: res[k] })).filter(({ c, r }) => r && (
      (r.fa && r.fa !== c.fa) || (r.de && r.de !== c.de) || (r.faVocal && r.faVocal !== (c.faVocal || '')) || (r.translit && r.translit !== (c.translit || ''))));
    if (!checkProposals.length) return toast('Alles geprüft – keine Änderungen nötig.');
    const diff = (a, b, cls = '') => a === b || !b ? `<span class="${cls}">${esc(a)}</span>` : `${a ? `<del class="${cls}">${esc(a)}</del> ` : ''}<ins class="${cls}">${esc(b)}</ins>`;
    $('#checkSummary').textContent = `${checkProposals.length} von ${cards.length} Karten mit Änderungen. Abgewählte bleiben unverändert.`;
    $('#checkList').innerHTML = checkProposals.map(({ c, r }, k) => `
      <div class="prow diff">
        <input type="checkbox" class="sel" data-k="${k}" checked aria-label="übernehmen">
        <div class="wide fa" dir="rtl" lang="fa" style="font-size:1.25rem">${diff(c.fa, r.fa, 'fa')}</div>
        <div class="wide fa-vocal" dir="rtl" lang="fa">${diff(c.faVocal || '', r.faVocal, 'fa')}</div>
        <div class="wide">${diff(c.translit || '', r.translit)} · ${diff(c.de, r.de)}</div>
        ${r.comment ? `<div class="comment">${esc(r.comment)}</div>` : ''}
      </div>`).join('');
    $('#checkDialog').returnValue = '';
    $('#checkDialog').showModal();
  } catch (e) { if (e.message !== 'no key') toast(e.message, 6000); }
  finally { btn.disabled = false; btn.textContent = label; }
}
async function applyChecked() {
  if ($('#checkDialog').returnValue !== 'apply') return;
  const chosen = $$('#checkList .sel').filter(x => x.checked).map(x => checkProposals[+x.dataset.k]);
  if (!chosen.length) return;
  const map = new Map(chosen.map(({ c, r }) => [c.id, r]));
  await saveVocab(v => {
    for (const card of v.cards) {
      const r = map.get(card.id); if (!r) continue;
      if (r.fa) card.fa = r.fa; if (r.de) card.de = r.de;
      if (r.faVocal) card.faVocal = r.faVocal; if (r.translit) card.translit = r.translit;
    }
  }, `Rechtschreibung/Vokalisierung/Umschrift: ${chosen.length} Karten`).catch(() => { });
  toast(`${chosen.length} Karten aktualisiert.`);
}
async function checkOne() {
  const f = $('#editForm');
  const e = { fa: f.elements.fa.value.trim(), translit: f.elements.translit.value.trim(), de: f.elements.de.value.trim(), notes: f.elements.notes.value.trim() };
  if (!e.fa) return toast('Persisch ausfüllen.');
  const btn = $('#checkOneBtn'); btn.disabled = true; btn.textContent = 'Prüfe …';
  try {
    const [r] = await checkEntries([e]);
    if (!r) throw new Error('Keine Antwort erhalten.');
    if (r.fa) f.elements.fa.value = r.fa; if (r.de) f.elements.de.value = r.de;
    if (r.faVocal) f.elements.faVocal.value = r.faVocal; if (r.translit) f.elements.translit.value = r.translit;
    toast(r.comment || 'Ergänzt. Mit „Speichern“ übernehmen.', 6000);
  } catch (err) { if (err.message !== 'no key') toast(err.message, 6000); }
  finally { btn.disabled = false; btn.textContent = 'Prüfen und ergänzen'; }
}

async function runImport() {
  const files = [...$('#impFiles').files];
  if (!files.length) return toast('Bitte zuerst Scans auswählen.');
  if (!S.settings.apiKey) { toast('Bitte zuerst den Claude-API-Key eintragen.'); return showView('settings'); }
  const course = $('#impCourse').value.trim() || 'Ohne Kurs';
  const logEl = $('#impLog'); logEl.innerHTML = '';
  const line = t => { const d = document.createElement('div'); d.textContent = t; logEl.appendChild(d); return d; };
  const btn = $('#impBtn'); btn.disabled = true;
  let found = 0; const before = new Set(S.pending.map(p => p.pid));
  try {
    for (const file of files) {
      const status = line(`${file.name}: wird vorbereitet …`);
      let pages;
      try { pages = await fileToPages(file, t => status.textContent = t); }
      catch (e) { status.textContent = `${file.name}: Fehler – ${e.message}`; status.className = 'err'; continue; }
      status.textContent = `${file.name}: ${pages.length} Seite(n)`;
      for (const pg of pages) {
        const l = line(`${pg.label}: Claude liest …`);
        try {
          const text = await claudeCall([
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: pg.dataUrl.split(',')[1] } },
            { type: 'text', text: PROMPT },
          ]);
          const entries = parseEntries(text);
          S.pageImages[pg.label] = pg.dataUrl;
          addPending(entries, course, pg.label);
          found += entries.length;
          l.textContent = `${pg.label}: ${entries.length} Vokabeln`;
        } catch (e) { l.textContent = `${pg.label}: Fehler – ${e.message}`; l.className = 'err'; }
      }
    }
    line(`Ausgelesen: ${found} Vokabeln.`).className = 'ok';
    const fresh = S.pending.filter(p => !before.has(p.pid) && p.selected);
    if ($('#impAutoCheck').checked && fresh.length) await checkPending(fresh);
    line('Fertig. Bitte unten durchsehen und speichern.');
  } finally { btn.disabled = false; }
}
function addPending(entries, course, source) {
  const known = new Set(S.vocab.cards.map(c => normFa(c.fa)));
  const inPending = new Set(S.pending.map(p => normFa(p.fa)));
  for (const e of entries) {
    const n = normFa(e.fa);
    const dup = !!n && (known.has(n) || inPending.has(n));
    inPending.add(n);
    S.pending.push({ pid: uid(), ...e, course, source, dup, selected: !dup });
  }
  store(K.pending, S.pending);
  renderPending();
}
function renderPending() {
  const wrap = $('#pendingWrap');
  wrap.classList.toggle('hidden', !S.pending.length);
  if (!S.pending.length) return;
  const groups = {};
  S.pending.forEach(p => (groups[p.source] ||= []).push(p));
  $('#pendingList').innerHTML = Object.entries(groups).map(([src, items]) => `
    <div class="pgroup">
      <div class="pgroup-head">
        ${S.pageImages[src] ? `<img src="${S.pageImages[src]}" class="thumb" data-src="${esc(src)}" alt="">` : ''}
        <span>${esc(src)} · <i>${esc(items[0].course)}</i></span>
      </div>
      ${items.map(p => `
      <div class="prow ${p.selected ? '' : 'off'} ${p.uncertain ? 'warn' : ''}" data-pid="${p.pid}">
        <input type="checkbox" class="sel" ${p.selected ? 'checked' : ''} aria-label="übernehmen">
        <input class="fa" dir="rtl" lang="fa" data-f="fa" value="${esc(p.fa)}" placeholder="Persisch" aria-label="Persisch">
        <input class="fa" dir="rtl" lang="fa" data-f="faVocal" value="${esc(p.faVocal || '')}" placeholder="vokalisiert" aria-label="Persisch vokalisiert">
        <input data-f="translit" value="${esc(p.translit)}" placeholder="Umschrift" aria-label="Umschrift">
        <input data-f="de" value="${esc(p.de)}" placeholder="Deutsch" aria-label="Deutsch">
        <input data-f="notes" class="wide" value="${esc(p.notes)}" placeholder="Notizen" aria-label="Notizen">
        <span class="tags">${p.uncertain ? '<span class="tag warn">unsicher</span>' : ''}${p.fixed ? `<span class="tag fix">korrigiert</span>${p.faOrig ? `vorher: <span class="fa" dir="rtl">${esc(p.faOrig)}</span> ` : ''}${p.deOrig ? `vorher: ${esc(p.deOrig)} ` : ''}` : ''}${p.dup ? '<span class="tag dup">doppelt</span>' : ''}${p.comment ? ` ${esc(p.comment)}` : ''}</span>
      </div>`).join('')}
    </div>`).join('');
  const sel = S.pending.filter(p => p.selected).length;
  $('#pendingCount').textContent = `${sel} von ${S.pending.length} ausgewählt`;
  $('#commitBtn').textContent = `${sel} Vokabeln zu GitHub speichern`;
}
async function commitPending() {
  const chosen = S.pending.filter(p => p.selected && p.fa && p.de);
  if (!chosen.length) return toast('Keine (vollständigen) Vokabeln ausgewählt.');
  const btn = $('#commitBtn'); btn.disabled = true;
  try {
    const coursesTxt = [...new Set(chosen.map(c => c.course))].join(', ');
    await saveVocab(v => {
      for (const p of chosen) v.cards.push({ id: uid(), fa: p.fa, faVocal: p.faVocal || '', translit: p.translit, de: p.de, notes: p.notes, course: p.course, source: p.source, added: today() });
    }, `+${chosen.length} Vokabeln (${coursesTxt})`);
    const ids = new Set(chosen.map(c => c.pid));
    S.pending = S.pending.filter(p => !ids.has(p.pid)); store(K.pending, S.pending);
    renderPending();
    toast(`${chosen.length} Vokabeln gespeichert. Auf dem Handy in ca. 1 Min. verfügbar.`, 5000);
  } catch { } finally { btn.disabled = false; }
}

/* ---------- Einstellungen-Formular ---------- */
function fillSettingsForm() {
  const f = $('#settingsForm');
  for (const [k, v] of Object.entries(S.settings)) {
    const el = f.elements[k]; if (!el) continue;
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
  }
}
function readSettingsForm() {
  const f = $('#settingsForm');
  for (const el of f.elements) {
    if (!el.name) continue;
    S.settings[el.name] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) || 0 : el.value.trim();
  }
  saveSettings();
}

/* ---------- Gesamt-Render & Events ---------- */
function renderAll() {
  $('#courseList').innerHTML = courses().map(c => `<option value="${esc(c)}">`).join('');
  if (!S.session) renderLearnSetup();
  if ($('#view-list').classList.contains('active')) renderList();
  renderPending();
}

function bind() {
  $$('.tabs button').forEach(b => b.onclick = () => showView(b.dataset.view));
  $('#startBtn').onclick = startSession;
  $('#reloadBtn').onclick = () => loadVocab();
  $('#learnCourse').onchange = $('#learnDir').onchange = () => {
    S.settings.learnCourse = $('#learnCourse').value; S.settings.learnDir = $('#learnDir').value; saveSettings(); renderLearnSetup();
  };
  $('#quitBtn').onclick = () => endSession(true);
  $('#doneBtn').onclick = () => { $('#learnDone').classList.add('hidden'); $('#learnSetup').classList.remove('hidden'); renderLearnSetup(); };
  $('#flipBtn').onclick = flip;
  $('#card').onclick = e => { if (e.target.id !== 'speakBtn') flip(); };
  $('#speakBtn').onclick = e => { e.stopPropagation(); speak(); };
  $$('#gradeBtns button').forEach(b => b.onclick = () => grade(b.dataset.grade));
  document.addEventListener('keydown', e => {
    if (!S.session || e.target.matches('input,textarea,select')) return;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); }
    else if (e.key === '1') grade('again'); else if (e.key === '2') grade('good'); else if (e.key === '3') grade('easy');
  });

  $('#search').oninput = renderList; $('#listCourse').onchange = renderList;
  $('#vocabList').onclick = e => { const li = e.target.closest('li[data-id]'); if (li) openEdit(li.dataset.id); };
  $('#addBtn').onclick = () => openEdit(null);
  $('#downloadBtn').onclick = downloadJson;
  $('#editDialog').addEventListener('close', onEditClose);

  $('#impBtn').onclick = runImport;
  $('#pendingList').addEventListener('input', e => {
    const row = e.target.closest('.prow'); if (!row) return;
    const p = S.pending.find(x => x.pid === row.dataset.pid); if (!p) return;
    if (e.target.classList.contains('sel')) {
      p.selected = e.target.checked; row.classList.toggle('off', !p.selected);
      const sel = S.pending.filter(x => x.selected).length;
      $('#pendingCount').textContent = `${sel} von ${S.pending.length} ausgewählt`;
      $('#commitBtn').textContent = `${sel} Vokabeln zu GitHub speichern`;
    } else if (e.target.dataset.f) p[e.target.dataset.f] = e.target.value;
    store(K.pending, S.pending);
  });
  $('#pendingList').addEventListener('click', e => {
    if (e.target.classList.contains('thumb')) { $('#imgFull').src = e.target.src; $('#imgDialog').showModal(); }
  });
  $('#selAll').onclick = () => { S.pending.forEach(p => p.selected = true); store(K.pending, S.pending); renderPending(); };
  $('#selNone').onclick = () => { S.pending.forEach(p => p.selected = false); store(K.pending, S.pending); renderPending(); };
  $('#discardBtn').onclick = () => { if (confirm('Alle ausgelesenen, noch nicht gespeicherten Vokabeln verwerfen?')) { S.pending = []; store(K.pending, S.pending); renderPending(); } };
  $('#commitBtn').onclick = commitPending;
  $('#checkPendingBtn').onclick = () => checkPending();
  $('#checkListBtn').onclick = checkSaved;
  $('#checkDialog').addEventListener('close', applyChecked);
  $('#checkOneBtn').onclick = checkOne;

  $('#settingsForm').onsubmit = e => { e.preventDefault(); readSettingsForm(); toast('Gespeichert'); loadVocab(); };
  $('#testGh').onclick = async () => {
    readSettingsForm();
    if (!hasGh()) return toast('Benutzer, Repo und Token ausfüllen.');
    try { const { data } = await ghGetJson(S.settings.path); toast(`Verbunden: ${data ? normalizeVocab(data).cards.length + ' Karten' : 'Datei wird beim ersten Speichern angelegt'}`); }
    catch (e) { toast(e.message, 6000); }
  };
  $('#testClaude').onclick = async () => {
    readSettingsForm();
    if (!S.settings.apiKey) return toast('API-Key fehlt.');
    try { await claudeCall([{ type: 'text', text: 'Antworte nur mit: ok' }], 10); toast('Claude-API funktioniert'); }
    catch (e) { toast(e.message, 6000); }
  };
  $('#resetProgress').onclick = () => {
    if (confirm('Lernfortschritt auf diesem Gerät löschen? (Vokabeln bleiben erhalten)')) { S.progress = {}; saveProgress(); store(K.newToday, {}); renderLearnSetup(); toast('Zurückgesetzt'); }
  };
  if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { };
}

function init() {
  loadSettings(); fillSettingsForm(); bind();
  S.vocab = normalizeVocab(load(K.vocab, null));
  renderAll();
  loadVocab();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
}
init();
