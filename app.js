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
    learnCourse: '__random__', learnDir: 'fa-de', learnMode: 'due', learnCount: 20, judgeModel: 'claude-haiku-5-5',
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
  return fetch(`https://api.github.com/repos/${encodeURIComponent(s.owner)}/${encodeURIComponent(s.repo)}${path ? '/' + path : ''}`, {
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
const RANDOM = '__random__';
function filteredCards(course) {
  return S.vocab.cards.filter(c => !course || course === RANDOM || (c.course || 'Ohne Kurs') === course);
}
function itemsFor(course, dir) {
  const out = [];
  for (const card of filteredCards(course)) {
    const dirs = dir === 'mix' ? [Math.random() < .5 ? 'fa-de' : 'de-fa'] : [dir];
    for (const d of dirs) out.push({ card, dir: d, key: `${card.id}|${d}` });
  }
  return out;
}
function counts(course, dir) {
  const now = Date.now(); let due = 0, fresh = 0;
  const dirs = dir === 'mix' ? ['fa-de', 'de-fa'] : [dir];
  for (const c of filteredCards(course)) for (const d of dirs) {
    const p = S.progress[`${c.id}|${d}`]; if (!p) fresh++; else if (p.due <= now) due++;
  }
  return { due, fresh, total: filteredCards(course).length };
}
function renderLearnSetup() {
  const sel = $('#learnCourse'), cur = S.settings.learnCourse ?? RANDOM;
  sel.innerHTML = `<option value="${RANDOM}">Zufällig aus allen Kursen</option><option value="">Alle Kurse</option>` +
    courses().map(c => `<option>${esc(c)}</option>`).join('');
  sel.value = [...sel.options].some(o => o.value === cur) ? cur : RANDOM;
  $('#learnDir').value = S.settings.learnDir; $('#learnMode').value = S.settings.learnMode;
  $('#learnCount').value = String(S.settings.learnCount);
  const random = sel.value === RANDOM;
  $('#learnModeWrap').classList.toggle('hidden', random);
  const { due, fresh, total } = counts(sel.value, $('#learnDir').value);
  const newLeft = Math.max(0, S.settings.newPerDay - newTodayCount());
  $('#learnStats').innerHTML = !S.vocab.cards.length
    ? `<p class="muted">Noch keine Vokabeln. Lade am Laptop unter <b>Import</b> Scans hoch.</p>`
    : `<div><b>${due}</b><span>fällig</span></div><div><b>${Math.min(fresh, newLeft)}</b><span>neu heute</span></div><div><b>${total}</b><span>Karten</span></div>`;
}
function startSession() {
  const course = $('#learnCourse').value, dir = $('#learnDir').value;
  const mode = course === RANDOM ? 'all' : $('#learnMode').value;
  const count = Number($('#learnCount').value) || Infinity;
  Object.assign(S.settings, { learnCourse: course, learnDir: dir, learnMode: $('#learnMode').value, learnCount: Number($('#learnCount').value) }); saveSettings();
  const items = itemsFor(course, dir);
  let queue;
  if (mode === 'all') queue = shuffle(items.slice());
  else {
    const now = Date.now();
    const due = items.filter(it => S.progress[it.key] && S.progress[it.key].due <= now);
    const fresh = items.filter(it => !S.progress[it.key]).slice(0, Math.max(0, S.settings.newPerDay - newTodayCount()));
    const d = shuffle(due), total = d.length + fresh.length; let di = 0, fi = 0;
    queue = [];
    for (let i = 0; i < total; i++) {
      const takeFresh = fi < fresh.length && (di >= d.length || (fi + 1) / fresh.length <= (i + 1) / total);
      queue.push(takeFresh ? fresh[fi++] : d[di++]);
    }
  }
  queue = queue.slice(0, count);
  if (!queue.length) { toast(items.length ? 'Heute ist nichts fällig. Wähle „Zufällig“ zum freien Üben.' : 'Keine Karten in dieser Auswahl.'); return; }
  S.session = { queue, pos: 0, total: queue.length, right: 0, wrong: [], retries: {}, phase: 'ask' };
  $('#learnSetup').classList.add('hidden'); $('#learnDone').classList.add('hidden'); $('#learnSession').classList.remove('hidden');
  showCard();
}
const faVoice = () => ('speechSynthesis' in window) && speechSynthesis.getVoices().find(v => v.lang && v.lang.toLowerCase().startsWith('fa'));
function showCard() {
  const s = S.session, it = s.queue[s.pos], c = it.card;
  s.phase = 'ask'; s.result = null;
  const fa = `<div class="fa big" dir="rtl" lang="fa">${esc(c.fa)}</div>`;
  const de = `<div class="de big">${esc(c.de)}</div>`;
  const tr = c.translit ? `<div class="translit">${esc(c.translit)}</div>` : '';
  const voc = c.faVocal && c.faVocal !== c.fa ? `<div class="fa-vocal" dir="rtl" lang="fa">${esc(c.faVocal)}</div>` : '';
  const notes = c.notes ? `<div class="notes">${esc(c.notes)}</div>` : '';
  $('#cardFront').innerHTML = it.dir === 'fa-de' ? fa : de;
  $('#cardBack').innerHTML = (it.dir === 'fa-de' ? voc + de + tr : fa + voc + tr) + notes;
  const p = S.progress[it.key];
  $('#cardMeta').innerHTML = `<span>${esc(c.course || '')}</span><span>${!p ? 'neu' : 'Fach ' + p.box}</span>`;
  $('#cardBack').classList.add('hidden'); $('#card').className = 'card';
  $('#speakBtn').classList.toggle('hidden', !(faVoice() && it.dir === 'fa-de'));
  const inp = $('#answerInput');
  inp.value = ''; inp.disabled = false;
  const toFa = it.dir === 'de-fa';
  inp.dir = toFa ? 'auto' : 'ltr'; inp.lang = toFa ? 'fa' : 'de'; inp.classList.toggle('fa', toFa);
  $('#answerLabel').textContent = toFa ? 'Auf Persisch (persische Schrift oder Umschrift)' : 'Auf Deutsch';
  inp.placeholder = toFa ? 'z. B. ketâb oder کتاب' : 'Bedeutung eingeben';
  $('#answerForm').classList.remove('hidden'); $('#result').classList.add('hidden');
  $('#checkBtn').disabled = false; $('#checkBtn').textContent = 'Prüfen';
  $('#micBtn').classList.toggle('hidden', !SpeechRec);
  $('#progressFill').style.width = `${(s.pos / s.queue.length) * 100}%`;
  $('#progressText').textContent = `${s.pos + 1}/${s.queue.length}`;
  inp.focus({ preventScroll: true });
}
function speak() {
  const v = faVoice(); if (!v) return;
  const u = new SpeechSynthesisUtterance(S.session.queue[S.session.pos].card.fa); u.voice = v; u.lang = v.lang;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}

/* --- Antwort prüfen: erst lokal (Tippfehler, Artikel, Schreibvarianten), dann ggf. Claude --- */
const DE_STOP = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines', 'sich', 'zu', 'ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr', 'man', 'etw', 'etwas', 'jdn', 'jdm', 'jmd', 'jemanden', 'jemandem', 'to', 'the', 'a', 'an']);
const normDe = s => String(s || '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, ' ')
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w && !DE_STOP.has(w)).join(' ');
const normLat = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, ' ')
  .replace(/kh/g, 'x').replace(/sh/g, 's').replace(/ch/g, 'c').replace(/zh/g, 'z').replace(/gh/g, 'q')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/aa/g, 'a').replace(/ou|oo/g, 'u').replace(/ee/g, 'i').replace(/[^a-z0-9]/g, '');
const hasArabic = s => /[؀-ۿ]/.test(s);
const alts = (s, norm) => String(s || '').split(/[,;\/\n]|\boder\b|،/).map(norm).filter(Boolean);
/** Editierdistanz; vertauschte Nachbarbuchstaben zählen als ein Fehler. */
function lev(a, b) {
  if (a === b) return 0; if (!a.length) return b.length; if (!b.length) return a.length;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    const cost = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
const tolerance = len => len <= 3 ? 0 : len <= 7 ? 1 : Math.floor(len / 6) + 1;
/** 'exact' | 'typo' | null */
function localMatch(answer, expectedList) {
  let best = null;
  for (const e of expectedList) {
    if (!e) continue;
    if (answer === e) return 'exact';
    if (lev(answer, e) <= tolerance(e.length)) best = 'typo';
  }
  return best;
}
function localGrade(it, answer) {
  const c = it.card;
  if (it.dir === 'fa-de') return localMatch(normDe(answer), alts(c.de, normDe));
  if (hasArabic(answer)) return localMatch(normFa(answer), [...alts(c.fa, normFa), ...alts(c.faVocal, normFa)]);
  return localMatch(normLat(answer), alts(c.translit, normLat));
}
async function claudeGrade(it, answer) {
  const c = it.card;
  const asked = it.dir === 'fa-de' ? `das persische Wort „${c.fa}“ (${c.translit || ''}) auf Deutsch` : `das deutsche Wort „${c.de}“ auf Persisch`;
  const prompt = `Du bewertest Antworten in einem Vokabeltrainer Persisch–Deutsch. Gefragt war ${asked}.
Musterlösung: Persisch „${c.fa}“, Umschrift „${c.translit || '–'}“, Deutsch „${c.de}“${c.notes ? `, Notiz: ${c.notes}` : ''}.
Antwort des Lernenden: „${answer}“

Werte als "correct", wenn die Bedeutung stimmt, auch bei kleinen grammatischen Abweichungen (Artikel, Person oder Zahl, Infinitiv statt konjugierter Form oder umgekehrt, Tippfehler, gleichwertiges Synonym, persische Antwort in Umschrift statt Schrift, fehlender Halbabstand oder fehlende Ezâfe). Werte als "wrong", wenn es ein anderes Wort ist oder die Bedeutung nicht stimmt.
Antworte nur mit JSON: {"verdict":"correct" oder "wrong","feedback":"ein kurzer Satz auf Deutsch, z. B. was genau abweicht"}`;
  let timer;
  const text = await Promise.race([
    claudeCall([{ type: 'text', text: prompt }], 300, undefined, S.settings.judgeModel || S.settings.model),
    new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('Zeitüberschreitung')), 15000); }),
  ]).finally(() => clearTimeout(timer));
  const j = parseJson(text);
  return { ok: j.verdict === 'correct', feedback: String(j.feedback || '') };
}
async function checkAnswer(e) {
  e?.preventDefault();
  const s = S.session; if (!s || s.phase !== 'ask') return;
  const answer = $('#answerInput').value.trim();
  if (!answer) return dontKnow();
  s.phase = 'checking';
  const it = s.queue[s.pos];
  const local = localGrade(it, answer);
  if (local) return showResult(true, local === 'exact' ? '' : 'Kleine Abweichung in der Schreibung – richtig gewertet.', answer);
  if (S.settings.apiKey && navigator.onLine !== false) {
    $('#checkBtn').disabled = true; $('#checkBtn').textContent = 'Prüfe …'; $('#answerInput').disabled = true;
    try { const r = await claudeGrade(it, answer); return showResult(r.ok, r.feedback, answer); }
    catch (err) { console.warn(err); return showResult(false, 'Inhaltliche Prüfung gerade nicht möglich – nur wörtlicher Vergleich.', answer, true); }
  }
  showResult(false, '', answer, true);
}
function dontKnow() {
  const s = S.session; if (!s || s.phase !== 'ask') return;
  showResult(false, '', '');
}
function showResult(ok, feedback, answer, offerOverride) {
  const s = S.session; s.phase = 'result'; s.result = { ok, answer };
  $('#cardBack').classList.remove('hidden');
  $('#card').className = 'card ' + (ok ? 'is-right' : 'is-wrong');
  $('#speakBtn').classList.toggle('hidden', !faVoice());
  $('#answerForm').classList.add('hidden'); $('#result').classList.remove('hidden');
  $('#verdict').textContent = ok ? 'Richtig' : (answer ? 'Leider falsch' : 'Lösung');
  $('#verdict').className = 'verdict ' + (ok ? 'right' : 'wrong');
  $('#feedback').innerHTML = (answer ? `Deine Antwort: <b>${esc(answer)}</b>` : '') + (feedback ? `<span class="fb-note">${esc(feedback)}</span>` : '');
  $('#overrideBtn').classList.toggle('hidden', ok || !answer);
  record(ok);
  $('#nextBtn').focus({ preventScroll: true });
}
/** Neuen Stand einer Karte berechnen. Nur fällige oder neue Karten steigen ein Fach auf. */
function applyProgress(ok, base) {
  const now = Date.now(), p = base ? { ...base } : { box: 0, reps: 0, lapses: 0 };
  if (ok) {
    if (!base || base.due <= now) { p.box = Math.min(MAX_BOX, (p.box || 0) + 1); p.due = startOfDay(now) + INTERVALS[p.box] * DAY + 3 * 3600000; }
  } else {
    if (p.box > 1) p.lapses = (p.lapses || 0) + 1;
    p.box = 0; p.due = now;
  }
  p.reps = (p.reps || 0) + 1; p.last = now;
  return p;
}
/** Ergebnis buchen. Falsche Karten kommen in derselben Runde nochmal. */
function record(ok) {
  const s = S.session, it = s.queue[s.pos];
  const prev = S.progress[it.key];
  s.prevProgress = prev ? { ...prev } : null;
  if (!prev) bumpNewToday();
  S.progress[it.key] = applyProgress(ok, prev);
  if (ok) s.right++;
  else {
    s.wrong.push(it);
    s.retries[it.key] = (s.retries[it.key] || 0) + 1;
    if (s.retries[it.key] <= 2) s.queue.splice(Math.min(s.queue.length, s.pos + 4), 0, { ...it, retry: true }); // höchstens 2× pro Runde
  }
  saveProgress();
}
function overrideRight() {
  const s = S.session; if (!s || s.phase !== 'result' || s.result.ok) return;
  const it = s.queue[s.pos];
  const idx = s.queue.findIndex((x, i) => i > s.pos && x.retry && x.key === it.key);
  if (idx > 0) { s.queue.splice(idx, 1); s.retries[it.key]--; }
  const wi = s.wrong.lastIndexOf(it); if (wi >= 0) s.wrong.splice(wi, 1);
  S.progress[it.key] = applyProgress(true, s.prevProgress); saveProgress();
  s.right++; s.result.ok = true;
  $('#verdict').textContent = 'Richtig (von dir korrigiert)'; $('#verdict').className = 'verdict right';
  $('#card').className = 'card is-right'; $('#overrideBtn').classList.add('hidden');
  $('#nextBtn').focus();
}
function nextCard() {
  const s = S.session; if (!s || s.phase !== 'result') return;
  s.pos++;
  if (s.pos >= s.queue.length) endSession(); else showCard();
}
function endSession(aborted) {
  const s = S.session; S.session = null; stopListening();
  $('#learnSession').classList.add('hidden');
  if (aborted || !s) { $('#learnSetup').classList.remove('hidden'); renderLearnSetup(); }
  else {
    const uniqWrong = [...new Map(s.wrong.map(w => [w.card.id, w.card])).values()];
    $('#doneText').textContent = `${s.total} Karten · ${s.total - uniqWrong.length} beim ersten Mal richtig · ${uniqWrong.length} falsch`;
    $('#doneWrong').innerHTML = uniqWrong.length ? `<h3>Zum Wiederholen</h3><ul class="vocab-list">${uniqWrong.map(c =>
      `<li><div class="fa" dir="rtl" lang="fa">${esc(c.faVocal || c.fa)}</div><div class="info"><b>${esc(c.de)}</b><span class="translit">${esc(c.translit || '')}</span></div></li>`).join('')}</ul>` : '';
    $('#learnDone').classList.remove('hidden');
  }
  if (S.settings.syncProgress && hasGh() && s) syncProgress(true);
}

/* --- Spracheingabe (Web Speech API) --- */
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
function stopListening() { if (rec) { try { rec.abort(); } catch { } rec = null; } const b = $('#micBtn'); b.setAttribute('aria-pressed', 'false'); b.textContent = 'Sprechen'; b.classList.remove('listening'); }
function toggleListening() {
  if (rec) return stopListening();
  const s = S.session; if (!s || s.phase !== 'ask' || !SpeechRec) return;
  const it = s.queue[s.pos];
  rec = new SpeechRec();
  rec.lang = it.dir === 'fa-de' ? 'de-DE' : 'fa-IR';
  rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
  const b = $('#micBtn'); b.setAttribute('aria-pressed', 'true'); b.textContent = 'Hört zu …'; b.classList.add('listening');
  let final = '';
  rec.onresult = ev => {
    let txt = '';
    for (const r of ev.results) { txt += r[0].transcript; if (r.isFinal) final = txt; }
    $('#answerInput').value = txt;
  };
  rec.onerror = ev => {
    const m = { 'not-allowed': 'Mikrofon-Zugriff wurde nicht erlaubt.', 'service-not-allowed': 'Spracherkennung ist auf diesem Gerät nicht verfügbar.',
      'language-not-supported': 'Diese Sprache wird von der Spracherkennung des Geräts nicht unterstützt.', 'no-speech': 'Nichts gehört – bitte nochmal.', 'network': 'Spracherkennung braucht eine Internetverbindung.' }[ev.error];
    if (m) toast(m, 5000);
  };
  rec.onend = () => { stopListening(); if (final.trim() && S.session?.phase === 'ask') checkAnswer(); };
  try { rec.start(); } catch (e) { stopListening(); toast('Spracherkennung konnte nicht starten.'); }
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
async function claudeCall(content, maxTokens = 8000, tools, model) {
  const messages = [{ role: 'user', content }];
  let text = '';
  for (let turn = 0; turn < 4; turn++) {
    const j = await claudeRequest({ max_tokens: maxTokens, messages, ...(tools ? { tools } : {}), ...(model ? { model } : {}) });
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

/* --- Dateiauswahl: sammeln per Auswahl oder Drag and Drop --- */
S.importFiles = [];
const isAccepted = f => /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type) || /\.(pdf|jpe?g|png|webp)$/i.test(f.name);
function addFiles(list) {
  const all = [...list], ok = all.filter(isAccepted);
  const key = f => `${f.name}|${f.size}`;
  const have = new Set(S.importFiles.map(x => key(x.file)));
  let added = 0;
  for (const f of ok) if (!have.has(key(f))) { S.importFiles.push({ file: f, url: f.type.startsWith('image/') ? URL.createObjectURL(f) : '' }); have.add(key(f)); added++; }
  if (all.length > ok.length) toast(`${all.length - ok.length} Datei(en) übersprungen – nur PDF, JPG, PNG.`, 5000);
  else if (added < ok.length) toast('Doppelte Dateien wurden nicht erneut hinzugefügt.');
  renderFiles();
}
function removeFile(i) { const x = S.importFiles.splice(i, 1)[0]; if (x?.url) URL.revokeObjectURL(x.url); renderFiles(); }
function clearFiles() { S.importFiles.forEach(x => x.url && URL.revokeObjectURL(x.url)); S.importFiles = []; renderFiles(); }
const fmtSize = b => b > 1e6 ? (b / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.round(b / 1e3) + ' KB';
function renderFiles() {
  const n = S.importFiles.length;
  $('#fileListWrap').classList.toggle('hidden', !n);
  $('#fileCount').textContent = `${n} Datei${n === 1 ? '' : 'en'} ausgewählt`;
  $('#fileList').innerHTML = S.importFiles.map((x, i) => `<li>
    ${x.url ? `<img class="fthumb" src="${x.url}" alt="">` : '<span class="fthumb pdf">PDF</span>'}
    <span class="fname">${esc(x.file.name)}<small>${fmtSize(x.file.size)}</small></span>
    <button type="button" class="ghost" data-rm="${i}" aria-label="${esc(x.file.name)} entfernen">Entfernen</button></li>`).join('');
  $('#impBtn').textContent = n ? `${n} Datei${n === 1 ? '' : 'en'} auslesen` : 'Scans auslesen';
}
function bindDropZone() {
  const dz = $('#dropZone'), inp = $('#impFiles');
  dz.onclick = () => inp.click();
  dz.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } };
  inp.onchange = () => { addFiles(inp.files); inp.value = ''; };
  let depth = 0;
  dz.addEventListener('dragenter', e => { e.preventDefault(); depth++; dz.classList.add('dragover'); });
  dz.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; dz.classList.remove('dragover'); } });
  dz.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  dz.addEventListener('drop', e => { e.preventDefault(); depth = 0; dz.classList.remove('dragover'); addFiles(e.dataTransfer.files); });
  // Dateien, die neben die Fläche fallen: im Import-Tab trotzdem übernehmen, sonst nichts tun (Browser würde die Datei öffnen)
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => {
    e.preventDefault();
    if ($('#view-import').classList.contains('active') && !dz.contains(e.target)) addFiles(e.dataTransfer.files);
  });
  $('#fileList').onclick = e => { const b = e.target.closest('[data-rm]'); if (b) removeFile(+b.dataset.rm); };
  $('#clearFiles').onclick = clearFiles;
}

async function runImport() {
  const files = S.importFiles.map(x => x.file);
  if (!files.length) return toast('Bitte zuerst Scans hinzufügen.');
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
    if (!logEl.querySelector('.err')) clearFiles();   // nur bei Erfolg leeren – sonst kann man es erneut versuchen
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
function showTest(el, state, msg) { el.className = 'test-result ' + state; el.textContent = msg; }
async function testGithub() {
  readSettingsForm();
  const el = $('#ghTestResult'), btn = $('#testGh'), s = S.settings;
  if (!s.owner || !s.repo || !s.ghToken) return showTest(el, 'err', 'Nicht verbunden: Benutzer, Repository und Token ausfüllen.');
  showTest(el, 'busy', 'Prüfe Verbindung …'); btn.disabled = true;
  try {
    const r = await gh('');
    if (!r.ok) throw new Error(await ghErr(r));
    const repo = await r.json();
    if (repo.default_branch && repo.default_branch !== s.branch) throw new Error(`Repo gefunden, aber Branch „${s.branch}“ passt nicht – das Repo nutzt „${repo.default_branch}“.`);
    const { data } = await ghGetJson(s.path);
    showTest(el, 'ok', `Verbunden mit ${repo.full_name}. ${data ? normalizeVocab(data).cards.length + ' Karten gefunden.' : `Die Datei ${s.path} wird beim ersten Speichern angelegt.`}`);
  } catch (e) { showTest(el, 'err', 'Nicht verbunden: ' + e.message.replace(/^GitHub:\s*/, '')); }
  finally { btn.disabled = false; }
}
async function testClaude() {
  readSettingsForm();
  const el = $('#claudeTestResult'), btn = $('#testClaude');
  if (!S.settings.apiKey) return showTest(el, 'err', 'Kein API-Key eingetragen.');
  showTest(el, 'busy', 'Prüfe Key …'); btn.disabled = true;
  try { await claudeCall([{ type: 'text', text: 'Antworte nur mit: ok' }], 10); showTest(el, 'ok', 'Key funktioniert.'); }
  catch (e) { showTest(el, 'err', e.message); }
  finally { btn.disabled = false; }
}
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
  $('#learnCourse').onchange = $('#learnDir').onchange = $('#learnMode').onchange = $('#learnCount').onchange = () => {
    Object.assign(S.settings, { learnCourse: $('#learnCourse').value, learnDir: $('#learnDir').value, learnMode: $('#learnMode').value, learnCount: Number($('#learnCount').value) });
    saveSettings(); renderLearnSetup();
  };
  $('#quitBtn').onclick = () => endSession(true);
  $('#doneBtn').onclick = () => { $('#learnDone').classList.add('hidden'); $('#learnSetup').classList.remove('hidden'); renderLearnSetup(); };
  $('#speakBtn').onclick = speak;
  $('#answerForm').onsubmit = checkAnswer;
  $('#dontKnowBtn').onclick = dontKnow;
  $('#nextBtn').onclick = nextCard;
  $('#overrideBtn').onclick = overrideRight;
  $('#micBtn').onclick = toggleListening;

  $('#search').oninput = renderList; $('#listCourse').onchange = renderList;
  $('#vocabList').onclick = e => { const li = e.target.closest('li[data-id]'); if (li) openEdit(li.dataset.id); };
  $('#addBtn').onclick = () => openEdit(null);
  $('#downloadBtn').onclick = downloadJson;
  $('#editDialog').addEventListener('close', onEditClose);

  $('#impBtn').onclick = runImport;
  bindDropZone();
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
  $('#testGh').onclick = testGithub;
  $('#testClaude').onclick = testClaude;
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
