'use strict';
/* Farsi – Scans → Vokabeln (Claude) → GitHub → Lernen (PWA) */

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
/** Zahl mit passendem Singular/Plural: plural(1, 'Karte', 'Karten') → „1 Karte“ */
const plural = (num, one, many) => `${num} ${num === 1 ? one : many}`;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const S = {
  settings: {},
  vocab: { version: 1, cards: [] },
  progress: load(K.progress, {}),
  pending: load(K.pending, []),
  pageImages: {},
  session: null,
  editId: null,
  restoreAsked: false,
  bulk: null,        // Set der ausgewählten Karten-IDs im Auswahlmodus, sonst null
  importFiles: [],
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
    webSearch: 'uncertain', translitScheme: DEFAULT_SCHEME,
    learnCourse: '__random__', learnDir: 'fa-de', learnMode: 'due', learnCount: 20, judgeModel: 'claude-haiku-5-5',
  }, load(K.settings, {}));
  if (typeof S.settings.webSearch === 'boolean') S.settings.webSearch = S.settings.webSearch ? 'uncertain' : 'off';
  // Seit der Niveau-Auswahl: anspruchsvolle Verben und gemischte Zeiten als Ausgangspunkt (Lernstand B2)
  if (!S.settings.verbLevel) Object.assign(S.settings, { verbLevel: 'hard', verbTense: 'mix' });
  const valid = (key, allowed, fallback) => { if (!allowed.includes(S.settings[key])) S.settings[key] = fallback; };
  valid('learnDir', ['fa-de', 'de-fa'], 'fa-de');
  valid('topic', ['vocab', 'verbs'], 'vocab');
  valid('verbEx', ['meaning', 'stem', 'conj'], 'conj');
  valid('verbTense', [...Object.keys(Verbs.TENSES), 'mix'], 'mix');
  valid('verbSet', ['all', 'simple', 'compound', 'prefixed'], 'all');
  valid('verbLevel', ['hard', 'mid', 'all'], 'hard');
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
// Import nur am Desktop: auf Touch-Geräten ohne Maus ausgeblendet (siehe CSS)
const isTouchOnly = matchMedia('(hover: none) and (pointer: coarse)').matches;
function showView(name) {
  if (name === 'import' && isTouchOnly) name = 'learn';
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
  const cached = normalizeVocab(load(K.vocab, null));
  try {
    let data = null;
    if (hasGh()) data = (await ghGetJson(S.settings.path)).data;
    else {
      const r = await fetch(`${S.settings.path}?t=${Date.now()}`, { cache: 'no-store' });
      if (r.ok) data = await r.json(); else if (r.status !== 404) throw new Error('HTTP ' + r.status);
    }
    const remote = normalizeVocab(data);
    if (!remote.cards.length && cached.cards.length) {
      // Online leer, auf dem Gerät aber Vokabeln: nichts überschreiben, Wiederherstellung anbieten
      S.vocab = cached;
      setStatus(`${plural(cached.cards.length, 'Karte', 'Karten')} (nur auf diesem Gerät)`);
      renderAll();
      if (hasGh() && !S.restoreAsked) {
        S.restoreAsked = true;
        if (confirm(`Auf GitHub sind keine Vokabeln gespeichert, auf diesem Gerät aber ${cached.cards.length}. Wieder auf GitHub speichern?`))
          await saveVocab(v => { const ids = new Set(v.cards.map(c => c.id)); v.cards.push(...cached.cards.filter(c => !ids.has(c.id))); }, `Vokabeln wiederhergestellt (${cached.cards.length})`).catch(() => { });
      }
      return;
    }
    S.vocab = remote;
    store(K.vocab, S.vocab);
    setStatus(`${plural(S.vocab.cards.length, 'Karte', 'Karten')}`);
  } catch (e) {
    console.warn(e);
    S.vocab = cached;
    setStatus(cached.cards.length ? `${plural(cached.cards.length, 'Karte', 'Karten')} (offline)` : 'keine Verbindung');
    if (hasGh() && !silent) toast(e.message);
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
    setStatus(`${plural(S.vocab.cards.length, 'Karte', 'Karten')} · gespeichert`);
    renderAll();
  } catch (e) { setStatus('Fehler'); toast(e.message, 6000); throw e; }
}
const courses = () => [...new Set(S.vocab.cards.map(c => c.course || 'Ohne Kurs'))].sort((a, b) => a.localeCompare(b, 'de'));

/* ---------- Persisch normalisieren (Duplikate) ---------- */
const normFa = s => String(s || '')
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '')   // Kurzvokalzeichen (Harakat), Tatweel
  .replace(/\u200C|\u200D|\u200E|\u200F/g, '')  // Halbabstand (ZWNJ) und Richtungszeichen
  .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[ۀة]/g, 'ه').replace(/[أإآ]/g, 'ا')
  .replace(/\s+/g, '').trim();

/* ---------- Mehrfacheinträge erkennen ---------- */
/** Gleiches Wort = gleiche persische Schreibung (ohne Vokalzeichen, ك/ک usw. vereinheitlicht)
 *  oder gleiche Umschrift UND gleiche deutsche Bedeutung. */
function dupKeys(e) {
  const keys = [], fa = normFa(e.fa), tr = normLat(e.translit), de = normDe(e.de);
  if (fa) keys.push('fa:' + fa);
  if (tr && de) keys.push('td:' + tr + '|' + de);
  return keys;
}
/** Map Schlüssel → Karten, für schnelle Suche in großen Listen */
function dupIndex(cards) {
  const m = new Map();
  for (const c of cards) for (const k of dupKeys(c)) { if (!m.has(k)) m.set(k, []); m.get(k).push(c); }
  return m;
}
const findDup = (e, index, exceptId) => { for (const k of dupKeys(e)) for (const c of index.get(k) || []) if (c.id !== exceptId) return c; return null; };
/** IDs aller gespeicherten Karten, die mehrfach vorkommen */
function duplicateIds() {
  const ids = new Set();
  for (const group of dupIndex(S.vocab.cards).values()) if (group.length > 1) group.forEach(c => ids.add(c.id));
  return ids;
}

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
/** Neue Karten heute – getrennt für Vokabeln und Verben (Schlüssel der Verben beginnen mit „v:“). */
const topicOf = key => key.startsWith('v:') ? 'verbs' : 'vocab';
function newTodayCount(topic) { const n = load(K.newToday, {}); return n.date === today() ? (n[topic] || 0) : 0; }
function bumpNewToday(topic) {
  const n = load(K.newToday, {}), fresh = n.date === today() ? n : { date: today() };
  store(K.newToday, { ...fresh, [topic]: (fresh[topic] || 0) + 1 });
}

/* ---------- Lernen ---------- */
const RANDOM = '__random__';
function filteredCards(course) {
  return S.vocab.cards.filter(c => !course || course === RANDOM || (c.course || 'Ohne Kurs') === course);
}
/** Karten eines Kurses ohne Mehrfacheinträge (gleiches Wort nur einmal abfragen). */
function uniqueCards(course) {
  const seen = new Set();
  return filteredCards(course).filter(c => { const k = dupKeys(c); if (k.some(x => seen.has(x))) return false; k.forEach(x => seen.add(x)); return true; });
}

/* --- Lernobjekte: alles, was zum Abfragen einer Karte nötig ist --- */
const faHtml = (s, cls = 'fa big') => `<div class="${cls}" dir="rtl" lang="fa">${esc(s)}</div>`;
const textLine = (s, cls) => s ? `<div class="${cls}">${esc(s)}</div>` : '';
const pickOne = a => a[Math.floor(Math.random() * a.length)];

/** Bedeutung abfragen (Vokabel oder Verb): Persisch ↔ Deutsch. */
function meaningItem({ key, fa, faVocal, tr, de, notes, meta, extra = '' }, dir) {
  const toFa = dir === 'de-fa';
  const vocal = faVocal && faVocal !== fa ? faHtml(faVocal, 'fa-vocal') : '';
  return {
    key: `${key}|${dir}`, meta, toFa,
    front: toFa ? textLine(de, 'big') : faHtml(fa),
    back: (toFa ? faHtml(fa) + vocal : vocal + textLine(de, 'big')) + textLine(tr, 'translit') + textLine(notes, 'notes') + extra,
    label: toFa ? 'Auf Persisch' : 'Auf Deutsch',
    accept: toFa ? { fa: [...alts(fa, normFa), ...alts(faVocal, normFa)], lat: alts(tr, normLat) } : { de: alts(de, normDe) },
    tolerant: true,
    judge: toFa ? `das deutsche Wort „${de}“ auf Persisch` : `das persische Wort „${fa}“ (${tr || ''}) auf Deutsch`,
    solution: `Persisch „${fa}“, Umschrift „${tr || '–'}“, Deutsch „${de}“${notes ? `, Notiz: ${notes}` : ''}`,
    summary: { fa: faVocal || fa, tr, de }, speak: fa,
  };
}
const vocabItem = (c, dir) => meaningItem({ key: c.id, fa: c.fa, faVocal: c.faVocal, tr: c.translit, de: c.de, notes: c.notes, meta: c.course || 'Ohne Kurs' }, dir);

const { VERBS, TENSES, PERSONS, conjugate, tensesFor, presentStem, pastStem, variants } = Verbs;
const VERB_KIND = { simple: 'Einfaches Verb', compound: 'Zusammengesetztes Verb', prefixed: 'Verb mit Vorsilbe' };
const VERB_LEVEL = { hard: v => v.level >= 3, mid: v => v.level >= 2, all: () => true };
function verbHead(v, ask) {
  return faHtml(v.fa) + textLine(`${v.tr} · ${v.de}`, 'translit') + textLine(ask, 'ask');
}
/** Verb abfragen: Bedeutung, Gegenwartsstamm oder eine konjugierte Form. */
function verbItem(v, ex, tense, dir) {
  const meta = VERB_KIND[v.kind];
  const persian = (f, accept) => ({ toFa: true, label: 'Auf Persisch', tolerant: false, summary: { fa: f.fa, tr: f.tr, de: v.de }, speak: f.fa, accept });
  if (ex === 'meaning') {
    const stems = presentStem(v) ? `Stämme: ${pastStem(v).tr} · ${presentStem(v).tr}` : '';
    return meaningItem({ key: `v:${v.id}|meaning`, fa: v.fa, tr: v.tr, de: v.de, notes: stems, meta }, dir);
  }
  if (ex === 'stem') {
    const st = presentStem(v);
    if (!st) return null;
    const ich = conjugate(v, 'present')[0];
    return {
      key: `v:${v.id}|stem`, meta, front: verbHead(v, 'Gegenwartsstamm?'),
      back: faHtml(st.fa) + textLine(st.tr, 'translit') + textLine(`ich: ${ich.tr}`, 'notes'),
      ...persian(st, { fa: [normFa(st.fa)], lat: [normLat(st.tr)] }),
    };
  }
  const t = tense === 'mix' ? pickOne(tensesFor(v)) : tense;
  const forms = conjugate(v, t);
  if (!forms) return null;
  const p = pickOne(forms.map((f, i) => f ? i : -1).filter(i => i >= 0));
  const neg = Math.random() < 0.25 && !!conjugate(v, t, true); // Verlaufsformen gibt es nur bejaht
  const all = conjugate(v, t, neg), f = all[p], ok = variants(f, v, t, neg);
  const table = `<table class="conj"><caption class="sr-only">${esc(TENSES[t])}${neg ? ', verneint' : ''}</caption>${all.map((x, i) => x
    ? `<tr${i === p ? ' class="asked"' : ''}><th scope="row">${PERSONS[i]}</th><td dir="rtl" lang="fa" class="fa">${esc(x.fa)}</td><td>${esc(x.tr)}</td></tr>` : '').join('')}</table>`;
  return {
    key: `v:${v.id}|conj|${tense}`, meta,
    front: verbHead(v, `${TENSES[t]} · ${PERSONS[p]}${neg ? ' · verneint' : ''}`),
    back: table,
    ...persian(f, { fa: ok.fa.map(normFa), lat: ok.tr.map(normLat) }),
    summary: { fa: f.fa, tr: f.tr, de: `${v.de} – ${TENSES[t]}, ${PERSONS[p]}${neg ? ', verneint' : ''}` },
  };
}

/** Lernobjekte der aktuellen Auswahl. */
function currentItems() {
  const s = S.settings, dir = s.learnDir;
  // rebuild: Bedeutungskarten folgen dem Richtungsschalter auch mitten in der Runde
  if (s.topic === 'verbs') {
    const make = v => d => verbItem(v, s.verbEx, s.verbTense, d);
    // zufällige Reihenfolge, schwierigste Verben zuerst
    const verbs = shuffle(VERBS.filter(v => VERB_LEVEL[s.verbLevel](v) && (s.verbSet === 'all' || v.kind === s.verbSet)))
      .sort((a, b) => b.level - a.level);
    return verbs.map(v => { const it = make(v)(dir); return it && (s.verbEx === 'meaning' ? { ...it, rebuild: make(v) } : it); }).filter(Boolean);
  }
  return uniqueCards(s.learnCourse).map(c => ({ ...vocabItem(c, dir), rebuild: d => vocabItem(c, d) }));
}
function counts(items) {
  const now = Date.now(); let due = 0, fresh = 0;
  for (const it of items) { const p = S.progress[it.key]; if (!p) fresh++; else if (p.due <= now) due++; }
  return { due, fresh };
}

/* --- Auswahl vor der Runde --- */
function renderSeg(id, value) {
  const radios = $$(`#${id} input`);
  radios.forEach(r => { r.checked = r.value === value; });
  $('#' + id).classList.toggle('right', radios[1].checked);
}
function renderLearnSetup() {
  const s = S.settings, verbs = s.topic === 'verbs';
  const sel = $('#learnCourse');
  sel.innerHTML = `<option value="${RANDOM}">Zufällig aus allen Kursen</option><option value="">Alle Kurse</option>` +
    courses().map(c => `<option>${esc(c)}</option>`).join('');
  if (![...sel.options].some(o => o.value === s.learnCourse)) s.learnCourse = RANDOM;
  for (const [id, key] of [['learnCourse', 'learnCourse'], ['learnMode', 'learnMode'], ['verbEx', 'verbEx'], ['verbTense', 'verbTense'], ['verbSet', 'verbSet'], ['verbLevel', 'verbLevel']]) $('#' + id).value = s[key];
  $('#learnCount').value = String(s.learnCount);
  renderSeg('topicSwitch', s.topic); renderSeg('dirSwitch', s.learnDir);
  $$('[data-topic]').forEach(el => el.classList.toggle('hidden', el.dataset.topic !== s.topic));
  $('#verbTenseWrap').classList.toggle('hidden', !verbs || s.verbEx !== 'conj');
  $('#learnModeWrap').classList.toggle('hidden', !verbs && s.learnCourse === RANDOM);
  $('#dirSwitch').classList.toggle('hidden', verbs && s.verbEx !== 'meaning');
  const items = currentItems(), { due, fresh } = counts(items);
  const newLeft = Math.max(0, s.newPerDay - newTodayCount(s.topic));
  $('#startBtn').disabled = !items.length;
  $('#learnStats').innerHTML = !items.length
    ? `<p class="muted">${verbs ? 'Keine Verben in dieser Auswahl.' : 'Noch keine Vokabeln. Scans liest du am Laptop unter „Import“ ein.'}</p>`
    : `<div><b>${due}</b><span>fällig</span></div><div><b>${Math.min(fresh, newLeft)}</b><span>neu heute</span></div><div><b>${items.length}</b><span>${verbs ? 'Verben' : 'Karten'}</span></div>`;
}
function readLearnSetup() {
  Object.assign(S.settings, {
    learnCourse: $('#learnCourse').value, learnMode: $('#learnMode').value, learnCount: Number($('#learnCount').value),
    verbEx: $('#verbEx').value, verbTense: $('#verbTense').value, verbSet: $('#verbSet').value, verbLevel: $('#verbLevel').value,
  });
  saveSettings(); renderLearnSetup();
}
function setTopic(topic) { S.settings.topic = topic; saveSettings(); $('#learnDone').classList.add('hidden'); renderLearnSetup(); }
function setDirection(dir) {
  S.settings.learnDir = dir; saveSettings(); renderSeg('dirSwitch', dir);
  if (S.session?.phase === 'ask') showCard(); else if (!S.session) renderLearnSetup();
}

/* --- Ablauf einer Runde --- */
function startSession() {
  const s = S.settings;
  const random = s.topic === 'vocab' && s.learnCourse === RANDOM;
  const items = currentItems();
  let queue;
  if (random || s.learnMode === 'all') queue = shuffle(items.slice());
  else {
    const now = Date.now();
    const due = shuffle(items.filter(it => S.progress[it.key] && S.progress[it.key].due <= now));
    const fresh = items.filter(it => !S.progress[it.key]).slice(0, Math.max(0, s.newPerDay - newTodayCount(s.topic)));
    // neue Karten gleichmäßig zwischen die fälligen streuen
    queue = []; let di = 0, fi = 0;
    for (let i = 0, total = due.length + fresh.length; i < total; i++) {
      const takeFresh = fi < fresh.length && (di >= due.length || (fi + 1) / fresh.length <= (i + 1) / total);
      queue.push(takeFresh ? fresh[fi++] : due[di++]);
    }
  }
  queue = queue.slice(0, s.learnCount || Infinity);
  if (!queue.length) { toast(items.length ? 'Heute ist nichts fällig. Wähle „Zufällig“ zum freien Üben.' : 'Nichts zum Lernen in dieser Auswahl.'); return; }
  S.session = { queue, pos: 0, total: queue.length, wrong: [], retries: {}, phase: 'ask' };
  $('#learnSetup').classList.add('hidden'); $('#learnDone').classList.add('hidden'); $('#topicSwitch').classList.add('hidden');
  $('#learnSession').classList.remove('hidden');
  window.scrollTo(0, 0);
  showCard();
}
const faVoice = () => ('speechSynthesis' in window) && speechSynthesis.getVoices().find(v => v.lang && v.lang.toLowerCase().startsWith('fa'));
function showCard() {
  const s = S.session;
  let it = s.queue[s.pos];
  if (it.rebuild) it = s.queue[s.pos] = { ...it.rebuild(S.settings.learnDir), rebuild: it.rebuild, retry: it.retry }; // Richtungsschalter gilt sofort
  s.phase = 'ask'; s.result = null;
  $('#cardFront').innerHTML = it.front;
  $('#cardBack').innerHTML = it.back;
  const p = S.progress[it.key];
  $('#cardMeta').innerHTML = `<span>${esc(it.meta)}</span><span>${!p ? 'neu' : 'Fach ' + p.box}</span>`;
  $('#cardBack').classList.add('hidden');
  const card = $('#card'); card.className = 'card'; void card.offsetWidth; card.classList.add('enter');
  $('#speakBtn').classList.toggle('hidden', !(faVoice() && !it.toFa));
  const inp = $('#answerInput');
  inp.value = ''; inp.disabled = false;
  inp.dir = it.toFa ? 'auto' : 'ltr'; inp.lang = it.toFa ? 'fa' : 'de'; inp.classList.toggle('fa', it.toFa);
  $('#answerLabel').textContent = it.label;
  inp.placeholder = it.toFa ? 'Persische Schrift oder Umschrift' : 'Bedeutung';
  $('#answerForm').classList.remove('hidden'); $('#result').classList.add('hidden');
  $('#checkBtn').disabled = false; $('#checkBtn').textContent = 'Prüfen';
  $('#progressFill').style.width = `${(s.pos / s.queue.length) * 100}%`;
  $('#progressText').textContent = `${s.pos + 1}/${s.queue.length}`;
  inp.focus({ preventScroll: true });
}
function speak() {
  const v = faVoice(); if (!v) return;
  const u = new SpeechSynthesisUtterance(S.session.queue[S.session.pos].speak); u.voice = v; u.lang = v.lang;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}

/* --- Antwort prüfen: erst lokal (Tippfehler, Artikel, Schreibvarianten), dann ggf. Claude --- */
const DE_STOP = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines', 'sich', 'zu', 'ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr', 'man', 'etw', 'etwas', 'jdn', 'jdm', 'jmd', 'jemanden', 'jemandem', 'to', 'the', 'a', 'an']);
const normDe = s => String(s || '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, ' ')
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w && !DE_STOP.has(w)).join(' ');
const normLat = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, ' ')
  .replace(/kh/g, 'x').replace(/sh/g, 's').replace(/ch/g, 'c').replace(/zh/g, 'z').replace(/gh/g, 'q')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/aa/g, 'a').replace(/ou|oo/g, 'u').replace(/ee/g, 'i').replace(/[^a-z0-9]/g, '');
const hasArabic = s => /[\u0600-\u06FF]/.test(s);
const alts = (s, norm) => String(s || '').split(/[,;/\n]|\boder\b|،/).map(norm).filter(Boolean);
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
/** 'exact' | 'typo' | null. Verbformen werden ohne Tippfehler-Toleranz verglichen (miravam ≠ miravim). */
function localMatch(answer, expected, tolerant) {
  let best = null;
  for (const e of expected) {
    if (!e) continue;
    if (answer === e) return 'exact';
    if (tolerant && lev(answer, e) <= tolerance(e.length)) best = 'typo';
  }
  return best;
}
function localGrade(it, answer) {
  if (it.accept.de) return localMatch(normDe(answer), it.accept.de, it.tolerant);
  return hasArabic(answer) ? localMatch(normFa(answer), it.accept.fa, it.tolerant) : localMatch(normLat(answer), it.accept.lat, it.tolerant);
}
async function claudeGrade(it, answer) {
  const prompt = `Du bewertest Antworten in einem Vokabeltrainer Persisch–Deutsch. Gefragt war ${it.judge}.
Musterlösung: ${it.solution}.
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
  if (!answer) { toast('Bitte eine Antwort eingeben – oder „Weiß ich nicht“ wählen.'); return; } // schützt vor doppeltem Enter
  s.phase = 'checking';
  const it = s.queue[s.pos];
  const local = localGrade(it, answer);
  if (local) return showResult(true, local === 'exact' ? '' : 'Kleine Abweichung in der Schreibung – richtig gewertet.', answer);
  // Inhaltliche Prüfung nur bei Bedeutungsfragen; Verbformen und Stämme sind eindeutig.
  if (it.judge && S.settings.apiKey && navigator.onLine !== false) {
    $('#checkBtn').disabled = true; $('#checkBtn').textContent = 'Prüfe …'; $('#answerInput').disabled = true;
    let r;
    try { r = await claudeGrade(it, answer); }
    catch (err) { console.warn(err); r = { ok: false, feedback: 'Inhaltliche Prüfung gerade nicht möglich – nur wörtlicher Vergleich.' }; }
    if (S.session !== s) return; // Runde wurde während der Prüfung beendet
    return showResult(r.ok, r.feedback, answer);
  }
  showResult(false, '', answer);
}
function dontKnow() {
  const s = S.session; if (!s || s.phase !== 'ask') return;
  showResult(false, '', '');
}
function showResult(ok, feedback, answer) {
  const s = S.session; s.phase = 'result'; s.result = { ok };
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
/** Ergebnis buchen. Falsche Karten kommen in derselben Runde nochmal (höchstens zweimal). */
function record(ok) {
  const s = S.session, it = s.queue[s.pos];
  const prev = S.progress[it.key];
  s.prevProgress = prev ? { ...prev } : null;
  if (!prev) bumpNewToday(topicOf(it.key));
  S.progress[it.key] = applyProgress(ok, prev);
  if (!ok) {
    s.wrong.push(it);
    s.retries[it.key] = (s.retries[it.key] || 0) + 1;
    if (s.retries[it.key] <= 2) s.queue.splice(Math.min(s.queue.length, s.pos + 4), 0, { ...it, retry: true });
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
  s.result.ok = true;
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
  const s = S.session; S.session = null;
  $('#learnSession').classList.add('hidden');
  $('#learnSetup').classList.remove('hidden'); $('#topicSwitch').classList.remove('hidden'); renderLearnSetup();
  if (!aborted && s) {
    const wrong = [...new Map(s.wrong.map(w => [w.key, w.summary])).values()];
    $('#doneText').textContent = `${plural(s.total, 'Karte', 'Karten')} · ${s.total - wrong.length} beim ersten Mal richtig · ${wrong.length} falsch`;
    $('#doneWrong').innerHTML = wrong.length ? `<h3>Zum Wiederholen</h3><ul class="vocab-list">${wrong.map(w =>
      `<li class="vitem"><span class="info"><b>${esc(w.de)}</b><span class="translit">${esc(w.tr || '')}</span></span><span class="fa" dir="rtl" lang="fa">${esc(w.fa)}</span></li>`).join('')}</ul>` : '';
    $('#learnDone').classList.remove('hidden');
    $('#doneTitle').focus();
  } else $('#startBtn').focus();
  if (S.settings.syncProgress && hasGh() && s) syncProgress(true);
}

/* ---------- Vokabelliste ---------- */
const DUPS = '__dups__';
function visibleCards() {
  const q = $('#search').value.trim().toLowerCase(), qn = normFa(q), course = $('#listCourse').value;
  let cards = filteredCards(course === DUPS ? '' : course);
  if (course === DUPS) { const ids = duplicateIds(); cards = cards.filter(c => ids.has(c.id)).sort((a, b) => normFa(b.fa).localeCompare(normFa(a.fa))); }
  return cards.filter(c => !q ||
    (qn && normFa(c.fa).includes(qn)) || (c.translit || '').toLowerCase().includes(q) || (c.de || '').toLowerCase().includes(q) || (c.notes || '').toLowerCase().includes(q));
}
function renderList() {
  const sel = $('#listCourse'), cur = sel.value, dupIds = duplicateIds();
  sel.innerHTML = `<option value="">Alle Kurse</option>` + courses().map(c => `<option>${esc(c)}</option>`).join('') +
    (dupIds.size ? `<option value="${DUPS}">Mehrfacheinträge (${dupIds.size})</option>` : '');
  sel.value = [...sel.options].some(o => o.value === cur) ? cur : '';
  const list = visibleCards();
  $('#listCount').textContent = list.length === S.vocab.cards.length ? `${plural(list.length, 'Karte', 'Karten')}` : `${list.length} von ${plural(S.vocab.cards.length, 'Karte', 'Karten')}`;
  $('#checkListBtn').disabled = $('#selectModeBtn').disabled = !list.length;
  $('#vocabList').innerHTML = (sel.value === DUPS ? list : list.slice().reverse()).map(c => {
    const p = S.progress[`${c.id}|fa-de`];
    const inner = `<span class="info"><b>${esc(c.de)}</b><span class="translit">${esc(c.translit || '')}</span><span class="muted small">${esc(c.course || 'Ohne Kurs')}${p ? ' · Fach ' + p.box : ''}${c.uncertain ? ' · unsicher' : ''}${dupIds.has(c.id) ? ' · mehrfach' : ''}</span></span>
      <span class="fa" dir="rtl" lang="fa">${esc(c.faVocal || c.fa)}</span>`;
    return S.bulk
      ? `<li><label class="vitem selectable"><input type="checkbox" class="bsel" data-bid="${esc(c.id)}" ${S.bulk.has(c.id) ? 'checked' : ''}>${inner}</label></li>`
      : `<li><button type="button" class="vitem" data-id="${esc(c.id)}">${inner}</button></li>`;
  }).join('') || `<li class="empty muted">${S.vocab.cards.length ? 'Keine Treffer.' : 'Noch keine Vokabeln.'}</li>`;
  if (S.bulk) updateBulk(list);
}

/* --- Mehrere Karten auf einmal bearbeiten --- */
function setSelectMode(on) {
  S.bulk = on ? new Set() : null;
  $('#bulkBar').classList.toggle('hidden', !on);
  $('#listTools').classList.toggle('hidden', on);
  renderList();
  (on ? $('#bulkAll') : $('#selectModeBtn')).focus();
}
function updateBulk(list = visibleCards()) {
  // Nur Karten zählen, die es noch gibt
  for (const id of S.bulk) if (!S.vocab.cards.some(c => c.id === id)) S.bulk.delete(id);
  const n = S.bulk.size, shown = list.filter(c => S.bulk.has(c.id)).length, all = $('#bulkAll');
  all.checked = list.length > 0 && shown === list.length; all.indeterminate = shown > 0 && shown < list.length;
  $('#bulkCount').textContent = `${n} ausgewählt`;
  for (const id of ['bulkCourseBtn', 'bulkCheckBtn', 'bulkDeleteBtn']) $('#' + id).disabled = !n;
}
const bulkCards = () => S.vocab.cards.filter(c => S.bulk?.has(c.id));
async function bulkAssignCourse() {
  const course = $('#bulkCourse').value.trim(), ids = new Set(S.bulk);
  if (!ids.size) return;
  if (!course) { toast('Bitte einen Kursnamen eingeben.'); return $('#bulkCourse').focus(); }
  await saveVocab(v => { for (const c of v.cards) if (ids.has(c.id)) c.course = course; }, `Kurs „${course}“ für ${plural(ids.size, 'Karte', 'Karten')}`)
    .then(() => toast(`${plural(ids.size, 'Karte', 'Karten')} dem Kurs „${course}“ zugewiesen.`)).catch(() => { });
}
async function bulkDelete() {
  const ids = new Set(S.bulk);
  if (!ids.size || !confirm(`${plural(ids.size, 'Karte', 'Karten')} löschen? Das lässt sich nicht rückgängig machen.`)) return;
  await saveVocab(v => { v.cards = v.cards.filter(c => !ids.has(c.id)); }, `${plural(ids.size, 'Vokabel', 'Vokabeln')} gelöscht`)
    .then(() => { S.bulk.clear(); renderList(); toast(`${plural(ids.size, 'Karte', 'Karten')} gelöscht.`); }).catch(() => { });
}
function openEdit(id) {
  const f = $('#editForm'); S.editId = id;
  const c = id ? S.vocab.cards.find(x => x.id === id) : { course: (S.settings.learnCourse !== RANDOM && S.settings.learnCourse) || '' };
  for (const n of ['fa', 'faVocal', 'translit', 'de', 'notes', 'course']) f.elements[n].value = c?.[n] || '';
  $('#editTitle').textContent = id ? 'Karte bearbeiten' : 'Neue Karte';
  $('#deleteBtn').classList.toggle('hidden', !id);
  $('#editNote').textContent = ''; S.dupWarned = '';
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
    if (confirm(`„${c?.fa} – ${c?.de}“ löschen?`))
      await saveVocab(v => { v.cards = v.cards.filter(x => x.id !== id); }, `Vokabel gelöscht: ${c?.fa}`).catch(() => { });
  }
}
/** Vor dem Speichern: Gibt es das Wort schon? Dann im Dialog hinweisen; zweites „Speichern“ speichert trotzdem. */
function onEditSubmit(e) {
  if (e.submitter?.value !== 'save') return;
  const f = $('#editForm'), vals = { fa: f.elements.fa.value.trim(), translit: f.elements.translit.value.trim(), de: f.elements.de.value.trim() };
  const other = findDup(vals, dupIndex(S.vocab.cards), S.editId), sig = dupKeys(vals).join();
  if (other && S.dupWarned !== sig) {
    e.preventDefault(); S.dupWarned = sig;
    $('#editNote').textContent = `Dieses Wort gibt es schon: ${other.de} (${other.course || 'ohne Kurs'}). Nochmal „Speichern“ drücken, um es trotzdem anzulegen.`;
  }
}
function downloadJson() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([prettyJson(S.vocab)], { type: 'application/json' }));
  a.download = `farsi-vokabeln-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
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
async function claudeCallFull(content, maxTokens = 8000, tools, model) {
  const messages = [{ role: 'user', content }];
  let text = ''; const all = [];
  for (let turn = 0; turn < 4; turn++) {
    const j = await claudeRequest({ max_tokens: maxTokens, messages, ...(tools ? { tools } : {}), ...(model ? { model } : {}) });
    all.push(...j.content);
    text += j.content.filter(c => c.type === 'text').map(c => c.text).join('');
    if (j.stop_reason !== 'pause_turn') break;      // lange Websuche: weiterlaufen lassen
    messages.push({ role: 'assistant', content: j.content });
  }
  return { text, content: all };
}
const claudeCall = async (...args) => (await claudeCallFull(...args)).text;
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
${web ? `6. "sources": Nutze die Websuche nur für Einträge, deren Schreibung oder Bedeutung du nicht sicher bestätigen kannst – bevorzugt Wörterbücher wie vajehyab.com, abadis.ir oder Dehkhoda. Trage bei diesen Einträgen die URLs der Seiten ein, auf die du dich stützt. Bei allen anderen Einträgen: [].
` : ''}
Antworte ausschließlich mit JSON, genau ein Ergebnis pro Eintrag, Feld "i" wie in der Eingabe:
{"results":[{"i":0,"fa":"","faVocal":"","translit":"","de":"","comment":""${web ? ',"sources":[]' : ''}}]}

Einträge:
${JSON.stringify(items.map((e, i) => ({ i, fa: e.fa, translit: e.translit || '', de: e.de, notes: e.notes || '' })))}`;
}
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
/** Ein Paket prüfen. Quellen werden nur übernommen, wenn sie wirklich in den Suchergebnissen vorkamen. */
async function checkBatch(batch, web) {
  const tools = web ? [{ type: 'web_search_20250305', name: 'web_search', max_uses: Math.min(5, batch.length) }] : undefined;
  const { text, content } = await claudeCallFull([{ type: 'text', text: checkPrompt(batch, web) }], 12000, tools);
  // Nur Quellen akzeptieren, die wirklich in den Suchergebnissen vorkamen
  const found = new Set();
  for (const b of content) {
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content) if (r.url) found.add(r.url);
    for (const c of b.citations || []) if (c.url) found.add(c.url);
  }
  const foundHosts = new Set([...found].map(hostOf));
  return (parseJson(text).results || []).map(r => ({
    i: Number(r.i),
    fa: String(r.fa || '').trim(), faVocal: String(r.faVocal || '').trim(),
    translit: String(r.translit || '').trim(), de: String(r.de || '').trim(), comment: String(r.comment || '').trim(),
    sources: (Array.isArray(r.sources) ? r.sources : []).map(String)
      .filter(u => found.has(u) || foundHosts.has(hostOf(u)))
      .slice(0, 3).map(u => ({ url: u })),
  }));
}
/** Prüft Einträge. Websuche je nach Einstellung: aus / nur unsichere / alle. */
async function checkEntries(entries, log = () => { }) {
  if (!S.settings.apiKey) { toast('Bitte zuerst den Claude-API-Key in den Einstellungen eintragen.'); showView('settings'); throw new Error('no key'); }
  const mode = S.settings.webSearch;
  const out = new Array(entries.length).fill(null);
  const idx = entries.map((e, i) => i);
  const useWeb = i => mode === 'all' || (mode === 'uncertain' && entries[i].uncertain);
  const groups = [{ web: true, ids: idx.filter(useWeb) }, { web: false, ids: idx.filter(i => !useWeb(i)) }];
  let webOk = true, done = 0;
  for (const g of groups) {
    for (let start = 0; start < g.ids.length; start += CHECK_BATCH) {
      const ids = g.ids.slice(start, start + CHECK_BATCH), batch = ids.map(i => entries[i]);
      log(`Prüfe ${done + 1}–${done + batch.length} von ${entries.length}${g.web && webOk ? ' (mit Websuche)' : ''} …`);
      let results;
      try { results = await checkBatch(batch, g.web && webOk); }
      catch (e) {
        if (!(g.web && webOk && e.status === 400)) throw e;
        webOk = false; toast('Websuche ist für diesen API-Key nicht freigeschaltet – prüfe ohne.', 5000);
        results = await checkBatch(batch, false);
      }
      for (const r of results) if (r.i >= 0 && r.i < ids.length) out[ids[r.i]] = r;
      done += batch.length;
    }
  }
  return out;
}
function applyCheck(p, r) {
  if (r.fa && r.fa !== p.fa) { p.faOrig = p.faOrig || p.fa; p.fa = r.fa; p.fixed = true; }
  if (r.de && r.de !== p.de) { p.deOrig = p.deOrig || p.de; p.de = r.de; p.fixed = true; }
  if (r.faVocal) p.faVocal = r.faVocal;
  if (r.translit) p.translit = r.translit;
  p.comment = r.comment; p.sources = r.sources; p.checked = true;
}
async function checkPending(list) {
  const items = list || S.pending.filter(p => p.selected);
  if (!items.length) return toast('Keine Vokabeln ausgewählt.');
  const btn = $('#checkPendingBtn'); btn.disabled = true;
  const line = document.createElement('div'); $('#impLog').appendChild(line);
  try {
    const res = await checkEntries(items, t => line.textContent = t);
    let fixed = 0, web = 0;
    items.forEach((p, k) => { const r = res[k]; if (!r) return; const before = p.fa; applyCheck(p, r); if (p.fa !== before) fixed++; if (r.sources.length) web++; });
    store(K.pending, S.pending); renderPending();
    line.textContent = `Geprüft: ${plural(items.length, 'Vokabel', 'Vokabeln')}, ${fixed} korrigiert${web ? `, ${web} im Web nachgeschlagen` : ''}.`; line.className = 'ok';
  } catch (e) { if (e.message === 'no key') line.remove(); else { line.textContent = `Fehler – ${e.message}`; line.className = 'err'; } }
  finally { btn.disabled = false; }
}
const sourcesHtml = s => s?.length ? `<span class="tag web">nachgeschlagen</span><span class="sources">${s.map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(hostOf(x.url))}</a>`).join('')}</span>` : '';

let checkProposals = [];
async function checkSaved(cards = visibleCards(), btn = $('#checkListBtn')) {
  if (!cards.length) return;
  if (cards.length > 60 && !confirm(`${plural(cards.length, 'Karte', 'Karten')} prüfen? Das dauert etwas und kostet API-Guthaben.`)) return;
  const label = btn.textContent; btn.disabled = true;
  try {
    const res = await checkEntries(cards, t => btn.textContent = t.replace(/ …$/, '…'));
    const changed = (c, r) => r && ((r.fa && r.fa !== c.fa) || (r.de && r.de !== c.de) || (r.faVocal && r.faVocal !== (c.faVocal || '')) || (r.translit && r.translit !== (c.translit || '')));
    checkProposals = cards.map((c, k) => ({ c, r: res[k] })).filter(({ c, r }) => changed(c, r) || (r && c.uncertain));
    if (!checkProposals.length) return toast('Alles geprüft – keine Änderungen nötig.');
    const diff = (a, b, fa) => {
      const cls = fa ? ' class="fa"' : '';
      return a === b || !b ? `<span${cls}>${esc(a)}</span>` : `${a ? `<del${cls}>${esc(a)}</del> ` : ''}<ins${cls}>${esc(b)}</ins>`;
    };
    $('#checkSummary').textContent = `${checkProposals.length} von ${plural(cards.length, 'Karte', 'Karten')}. Abgewählte bleiben unverändert.`;
    $('#checkList').innerHTML = checkProposals.map(({ c, r }, k) => `
      <div class="prow diff">
        <input type="checkbox" class="sel" data-k="${k}" checked aria-label="Änderung an ${esc(c.de)} übernehmen">
        <div dir="rtl" lang="fa" style="font-size:1.25rem">${diff(c.fa, r.fa, true)}</div>
        <div class="fa-vocal" dir="rtl" lang="fa">${diff(c.faVocal || '', r.faVocal, true)}</div>
        <div>${diff(c.translit || '', r.translit)} · ${diff(c.de, r.de)}</div>
        <div class="meta">${sourcesHtml(r.sources)}${r.comment ? ` ${esc(r.comment)}` : ''}</div>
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
      delete card.uncertain;
    }
  }, `Geprüft und ergänzt: ${plural(chosen.length, 'Karte', 'Karten')}`).catch(() => { });
}
async function checkOne() {
  const f = $('#editForm'), note = $('#editNote');
  const e = { fa: f.elements.fa.value.trim(), translit: f.elements.translit.value.trim(), de: f.elements.de.value.trim(), notes: f.elements.notes.value.trim() };
  if (!e.fa) { note.textContent = 'Bitte zuerst Persisch ausfüllen.'; return f.elements.fa.focus(); }
  const card = S.editId && S.vocab.cards.find(x => x.id === S.editId);
  e.uncertain = !!card?.uncertain;
  const btn = $('#checkOneBtn'); btn.disabled = true; note.textContent = 'Wird geprüft …';
  try {
    const [r] = await checkEntries([e]);
    if (!r) throw new Error('Keine Antwort erhalten.');
    if (r.fa) f.elements.fa.value = r.fa; if (r.de) f.elements.de.value = r.de;
    if (r.faVocal) f.elements.faVocal.value = r.faVocal; if (r.translit) f.elements.translit.value = r.translit;
    note.innerHTML = `${esc(r.comment || 'Ergänzt.')} ${sourcesHtml(r.sources)} Mit „Speichern“ übernehmen.`;
  } catch (err) { note.textContent = err.message === 'no key' ? '' : err.message; }
  finally { btn.disabled = false; }
}

/* --- Dateiauswahl: sammeln per Auswahl oder Drag and Drop --- */
const isAccepted = f => /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type) || /\.(pdf|jpe?g|png|webp)$/i.test(f.name);
function addFiles(list) {
  const all = [...(list || [])], ok = all.filter(isAccepted);
  const key = f => `${f.name}|${f.size}`;
  const have = new Set(S.importFiles.map(x => key(x.file)));
  let added = 0;
  for (const f of ok) if (!have.has(key(f))) { S.importFiles.push({ file: f, url: f.type.startsWith('image/') ? URL.createObjectURL(f) : '' }); have.add(key(f)); added++; }
  if (all.length > ok.length) toast(`${plural(all.length - ok.length, 'Datei', 'Dateien')} übersprungen – nur PDF, JPG, PNG.`, 5000);
  else if (added < ok.length) toast('Doppelte Dateien wurden ignoriert.');
  renderFiles();
}
function removeFile(i) { const x = S.importFiles.splice(i, 1)[0]; if (x?.url) URL.revokeObjectURL(x.url); renderFiles(); $('#dropZone').focus(); }
function clearFiles() { S.importFiles.forEach(x => x.url && URL.revokeObjectURL(x.url)); S.importFiles = []; renderFiles(); }
const fmtSize = b => b > 1e6 ? (b / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
function renderFiles() {
  const n = S.importFiles.length;
  $('#fileListWrap').classList.toggle('hidden', !n);
  $('#fileCount').textContent = `${n} Datei${n === 1 ? '' : 'en'}`;
  $('#fileList').innerHTML = S.importFiles.map((x, i) => `<li>
    ${x.url ? `<img class="fthumb" src="${x.url}" alt="">` : '<span class="fthumb pdf" aria-hidden="true">PDF</span>'}
    <span class="fname">${esc(x.file.name)}<small>${fmtSize(x.file.size)}</small></span>
    <button type="button" class="ghost small" data-rm="${i}" aria-label="${esc(x.file.name)} entfernen">Entfernen</button></li>`).join('');
  $('#impBtn').textContent = n ? `${n} Datei${n === 1 ? '' : 'en'} auslesen` : 'Scans auslesen';
}
function bindDropZone() {
  const dz = $('#dropZone'), inp = $('#impFiles');
  dz.onclick = () => inp.click();
  inp.onchange = () => { addFiles(inp.files); inp.value = ''; };
  let depth = 0;
  const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
  dz.addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); depth++; dz.classList.add('dragover'); });
  dz.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; dz.classList.remove('dragover'); } });
  dz.addEventListener('dragover', e => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  dz.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); depth = 0; dz.classList.remove('dragover'); addFiles(e.dataTransfer.files); });
  // Daneben fallen gelassen: im Import-Bereich trotzdem übernehmen, sonst verhindern, dass der Browser die Datei öffnet
  window.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('drop', e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if ($('#view-import').classList.contains('active')) addFiles(e.dataTransfer.files);
  });
  $('#fileList').onclick = e => { const b = e.target.closest('[data-rm]'); if (b) removeFile(+b.dataset.rm); };
  $('#clearFiles').onclick = clearFiles;
}

async function runImport() {
  const files = S.importFiles.map(x => x.file);
  if (!files.length) return toast('Bitte zuerst Scans hinzufügen.');
  if (!S.settings.apiKey) { toast('Bitte zuerst den Claude-API-Key in den Einstellungen eintragen.'); return showView('settings'); }
  const course = $('#impCourse').value.trim() || 'Ohne Kurs';
  const logEl = $('#impLog'); logEl.innerHTML = '';
  const line = t => { const d = document.createElement('div'); d.textContent = t; logEl.appendChild(d); return d; };
  const btn = $('#impBtn'); btn.disabled = true;
  let found = 0, failed = false; const before = new Set(S.pending.map(p => p.pid));
  try {
    for (const file of files) {
      const status = line(`${file.name}: wird vorbereitet …`);
      let pages;
      try { pages = await fileToPages(file, t => status.textContent = t); }
      catch (e) { status.textContent = `${file.name}: Fehler – ${e.message}`; status.className = 'err'; failed = true; continue; }
      status.remove();
      for (const pg of pages) {
        const l = line(`${pg.label}: wird gelesen …`);
        try {
          const text = await claudeCall([
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: pg.dataUrl.split(',')[1] } },
            { type: 'text', text: PROMPT },
          ]);
          const entries = parseEntries(text);
          const img = uid();
          S.pageImages[img] = pg.dataUrl;
          addPending(entries, course, pg.label, img);
          found += entries.length;
          l.textContent = `${pg.label}: ${plural(entries.length, 'Vokabel', 'Vokabeln')}`;
        } catch (e) { l.textContent = `${pg.label}: Fehler – ${e.message}`; l.className = 'err'; failed = true; }
      }
    }
    if (!failed) clearFiles();   // bei Fehlern bleibt die Liste für einen neuen Versuch stehen
    const fresh = S.pending.filter(p => !before.has(p.pid) && p.selected);
    if ($('#impAutoCheck').checked && fresh.length) await checkPending(fresh);
    line(`${plural(found, 'Vokabel', 'Vokabeln')} ausgelesen${failed ? ' – nicht alle Seiten konnten gelesen werden' : ''}. Bitte unten durchsehen.`).className = failed ? 'err' : 'ok';
    if (found) $('#pendingWrap').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  } finally { btn.disabled = false; }
}
function addPending(entries, course, source, img) {
  for (const e of entries) S.pending.push({ pid: uid(), ...e, course, source, img, selected: true });
  store(K.pending, S.pending);
  renderPending();
}
/** Markiert Einträge, die es schon gibt oder die im Import mehrfach vorkommen.
 *  Wird ein Eintrag neu als doppelt erkannt, wird er abgewählt; eine spätere Auswahl durch dich bleibt bestehen. */
function refreshDups() {
  const saved = dupIndex(S.vocab.cards), seen = new Set();
  for (const p of S.pending) {
    const was = p.dup, hit = findDup(p, saved);
    const keys = dupKeys(p);
    p.dup = hit ? 'saved' : keys.some(k => seen.has(k)) ? 'import' : '';
    p.dupInfo = hit ? `${hit.de}, ${hit.course || 'ohne Kurs'}` : '';
    keys.forEach(k => seen.add(k));
    if (p.dup && !was) p.selected = false;
  }
  store(K.pending, S.pending);
}
function assignPendingCourse() {
  const course = $('#pendingCourse').value.trim(), chosen = S.pending.filter(p => p.selected);
  if (!chosen.length) return;
  if (!course) { toast('Bitte einen Kursnamen eingeben.'); return $('#pendingCourse').focus(); }
  chosen.forEach(p => p.course = course);
  store(K.pending, S.pending); renderPending();
  toast(`${plural(chosen.length, 'Vokabel', 'Vokabeln')} dem Kurs „${course}“ zugewiesen.`);
}
function updatePendingCounts() {
  const sel = S.pending.filter(p => p.selected).length, n = S.pending.length;
  const box = $('#selAllBox');
  box.checked = sel === n && n > 0; box.indeterminate = sel > 0 && sel < n;
  $('#pendingCount').textContent = `${sel} von ${n} ausgewählt`;
  $('#commitBtn').textContent = sel ? `${sel} Vokabel${sel === 1 ? '' : 'n'} speichern` : 'Nichts ausgewählt';
  $('#commitBtn').disabled = !sel;
  $('#checkPendingBtn').disabled = $('#pendingCourseBtn').disabled = !sel;
}
function renderPending() {
  const wrap = $('#pendingWrap');
  wrap.classList.toggle('hidden', !S.pending.length);
  // Vorschaubilder nur behalten, solange noch Einträge der Seite offen sind
  const used = new Set(S.pending.map(p => p.img));
  for (const k of Object.keys(S.pageImages)) if (!used.has(k)) delete S.pageImages[k];
  if (!S.pending.length) return;
  refreshDups();
  const groups = new Map();
  for (const p of S.pending) { const k = p.img || p.source; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
  $('#pendingList').innerHTML = [...groups].map(([key, items]) => `
    <div class="pgroup">
      <div class="pgroup-head">
        ${S.pageImages[key] ? `<button type="button" class="thumb-btn" data-img="${esc(key)}" aria-label="Scan ${esc(items[0].source)} vergrößern"><img src="${S.pageImages[key]}" alt=""></button>` : ''}
        <span>${esc(items[0].source)} · ${esc([...new Set(items.map(p => p.course))].join(', '))}</span>
      </div>
      ${items.map(p => `
      <div class="prow ${p.selected ? '' : 'off'} ${p.uncertain && !p.checked ? 'warn' : ''}" data-pid="${p.pid}">
        <input type="checkbox" class="sel" ${p.selected ? 'checked' : ''} aria-label="${esc(p.de || p.fa)} übernehmen">
        <input class="fa" dir="rtl" lang="fa" data-f="fa" value="${esc(p.fa)}" placeholder="Persisch" aria-label="Persisch">
        <input class="fa" dir="rtl" lang="fa" data-f="faVocal" value="${esc(p.faVocal || '')}" placeholder="vokalisiert" aria-label="Persisch vokalisiert">
        <input data-f="translit" value="${esc(p.translit)}" placeholder="Umschrift" aria-label="Umschrift">
        <input data-f="de" value="${esc(p.de)}" placeholder="Deutsch" aria-label="Deutsch">
        <input data-f="notes" class="wide" value="${esc(p.notes)}" placeholder="Notizen" aria-label="Notizen">
        <div class="meta">${p.uncertain && !p.checked ? '<span class="tag warn">unsicher</span>' : ''}${p.dup === 'saved' ? `<span class="tag dup">schon vorhanden</span>${esc(p.dupInfo)} ` : p.dup === 'import' ? '<span class="tag dup">mehrfach im Import</span>' : ''}${p.fixed ? `<span class="tag fix">korrigiert</span>${p.faOrig ? `vorher <span class="fa" dir="rtl" lang="fa">${esc(p.faOrig)}</span> ` : ''}${p.deOrig ? `vorher „${esc(p.deOrig)}“ ` : ''}` : ''}${sourcesHtml(p.sources)}${p.comment ? ` ${esc(p.comment)}` : ''}</div>
      </div>`).join('')}
    </div>`).join('');
  updatePendingCounts();
}
async function commitPending() {
  const chosen = S.pending.filter(p => p.selected);
  const incomplete = chosen.filter(p => !p.fa || !p.de);
  if (incomplete.length) { toast(`${incomplete.length} ausgewählte Einträge haben kein Persisch oder Deutsch.`, 5000); return; }
  if (!chosen.length) return;
  const btn = $('#commitBtn'); btn.disabled = true;
  try {
    const coursesTxt = [...new Set(chosen.map(c => c.course))].join(', ');
    let skipped = 0;
    await saveVocab(v => {
      skipped = 0;
      const idx = dupIndex(v.cards);
      for (const p of chosen) {
        // Inzwischen von einem anderen Gerät gespeichert? Dann nicht nochmal anlegen (bewusst gewählte Duplikate schon).
        if (!p.dup && findDup(p, idx)) { skipped++; continue; }
        v.cards.push({
        id: uid(), fa: p.fa, faVocal: p.faVocal || '', translit: p.translit, de: p.de, notes: p.notes, course: p.course,
        source: p.source, added: today(), ...(p.uncertain && !p.checked ? { uncertain: true } : {}),
        });
      }
    }, `+${plural(chosen.length, 'Vokabel', 'Vokabeln')} (${coursesTxt})`);
    const ids = new Set(chosen.map(c => c.pid));
    S.pending = S.pending.filter(p => !ids.has(p.pid)); store(K.pending, S.pending);
    renderPending();
    toast(`${plural(chosen.length - skipped, 'Vokabel', 'Vokabeln')} gespeichert${skipped ? `, ${skipped} gab es schon` : ''}. Auf dem Handy in etwa einer Minute verfügbar.`, 5000);
  } catch { } finally { updatePendingCounts(); }
}

/* ---------- Einstellungen ---------- */
function showTest(el, state, msg) { el.className = 'test-result ' + state; el.textContent = msg; }
async function testGithub() {
  readSettingsForm();
  const el = $('#ghTestResult'), btn = $('#testGh'), s = S.settings;
  if (!s.owner || !s.repo || !s.ghToken) return showTest(el, 'err', 'Benutzername, Repository und Token ausfüllen.');
  showTest(el, 'busy', 'Prüfe …'); btn.disabled = true;
  try {
    const r = await gh('');
    if (!r.ok) throw new Error(await ghErr(r));
    const repo = await r.json();
    if (repo.default_branch && repo.default_branch !== s.branch) throw new Error(`Branch „${s.branch}“ passt nicht – das Repo nutzt „${repo.default_branch}“ (unter Erweitert ändern).`);
    const { data } = await ghGetJson(s.path);
    showTest(el, 'ok', `Verbunden mit ${repo.full_name} – ${data ? normalizeVocab(data).cards.length + ' Karten' : 'Datei wird beim ersten Speichern angelegt'}.`);
  } catch (e) { showTest(el, 'err', e.message.replace(/^GitHub:\s*/, '')); }
  finally { btn.disabled = false; }
}
async function testClaude() {
  readSettingsForm();
  const el = $('#claudeTestResult'), btn = $('#testClaude');
  if (!S.settings.apiKey) return showTest(el, 'err', 'Kein API-Key eingetragen.');
  showTest(el, 'busy', 'Prüfe …'); btn.disabled = true;
  try { await claudeCall([{ type: 'text', text: 'Antworte nur mit: ok' }], 10); showTest(el, 'ok', 'Key funktioniert.'); }
  catch (e) { showTest(el, 'err', e.message.replace(/^Claude:\s*/, '')); }
  finally { btn.disabled = false; }
}
function fillSettingsForm() {
  const f = $('#settingsForm');
  for (const [k, v] of Object.entries(S.settings)) {
    const el = f.elements[k]; if (!el) continue;
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
  }
}
const GH_KEYS = ['owner', 'repo', 'branch', 'path', 'ghToken'];
function readSettingsForm() {
  const f = $('#settingsForm'), before = GH_KEYS.map(k => S.settings[k]).join('|');
  for (const el of f.elements) {
    if (!el.name) continue;
    S.settings[el.name] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Math.max(0, Number(el.value) || 0) : el.value.trim();
  }
  if (!S.settings.branch) S.settings.branch = 'main';
  if (!S.settings.path) S.settings.path = 'data/vocab.json';
  saveSettings();
  return before !== GH_KEYS.map(k => S.settings[k]).join('|');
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
  $$('#dirSwitch input').forEach(r => r.onchange = () => setDirection(r.value));
  $$('#topicSwitch input').forEach(r => r.onchange = () => setTopic(r.value));
  $$('#learnSetup select').forEach(sel => sel.onchange = readLearnSetup);
  $('#quitBtn').onclick = () => endSession(true);
  // Klick auf „Farsi“: laufende Runde beenden (Antworten sind schon gespeichert) und zum Startbildschirm
  $('#homeLink').onclick = e => { e.preventDefault(); if (S.session) endSession(true); $('#learnDone').classList.add('hidden'); showView('learn'); };
  $('#speakBtn').onclick = speak;
  $('#answerForm').onsubmit = checkAnswer;
  $('#dontKnowBtn').onclick = dontKnow;
  $('#nextBtn').onclick = nextCard;
  $('#overrideBtn').onclick = overrideRight;

  $('#search').oninput = renderList; $('#listCourse').onchange = renderList;
  $('#vocabList').onclick = e => { const b = e.target.closest('[data-id]'); if (b) openEdit(b.dataset.id); };
  $('#addBtn').onclick = () => openEdit(null);
  $('#editDialog').addEventListener('close', onEditClose);
  $('#editForm').addEventListener('submit', onEditSubmit);
  $('#checkOneBtn').onclick = checkOne;
  $('#checkListBtn').onclick = () => checkSaved();
  $('#selectModeBtn').onclick = () => setSelectMode(true);
  $('#bulkDone').onclick = () => setSelectMode(false);
  $('#vocabList').addEventListener('change', e => {
    if (!e.target.classList.contains('bsel')) return;
    e.target.checked ? S.bulk.add(e.target.dataset.bid) : S.bulk.delete(e.target.dataset.bid);
    updateBulk();
  });
  $('#bulkAll').onchange = e => { for (const c of visibleCards()) e.target.checked ? S.bulk.add(c.id) : S.bulk.delete(c.id); renderList(); };
  $('#bulkCourseBtn').onclick = bulkAssignCourse;
  $('#bulkCourse').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); bulkAssignCourse(); } };
  $('#bulkCheckBtn').onclick = () => checkSaved(bulkCards(), $('#bulkCheckBtn'));
  $('#bulkDeleteBtn').onclick = bulkDelete;
  $('#checkDialog').addEventListener('close', applyChecked);

  $('#impBtn').onclick = runImport;
  bindDropZone();
  $('#pendingList').addEventListener('input', e => {
    const row = e.target.closest('.prow'); if (!row) return;
    const p = S.pending.find(x => x.pid === row.dataset.pid); if (!p) return;
    if (e.target.classList.contains('sel')) { p.selected = e.target.checked; row.classList.toggle('off', !p.selected); updatePendingCounts(); }
    else if (e.target.dataset.f) p[e.target.dataset.f] = e.target.value;
    store(K.pending, S.pending);
  });
  $('#pendingList').addEventListener('click', e => {
    const b = e.target.closest('[data-img]');
    if (b) { $('#imgFull').src = S.pageImages[b.dataset.img]; $('#imgFull').alt = b.getAttribute('aria-label').replace(/ vergrößern$/, ''); $('#imgDialog').showModal(); }
  });
  $('#selAllBox').onchange = e => { S.pending.forEach(p => p.selected = e.target.checked); store(K.pending, S.pending); renderPending(); };
  $('#discardBtn').onclick = () => { if (confirm('Alle noch nicht gespeicherten Vokabeln verwerfen?')) { S.pending = []; store(K.pending, S.pending); renderPending(); $('#impLog').innerHTML = ''; } };
  $('#commitBtn').onclick = commitPending;
  $('#checkPendingBtn').onclick = () => checkPending();
  $('#pendingCourseBtn').onclick = assignPendingCourse;
  $('#pendingCourse').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); assignPendingCourse(); } };

  const form = $('#settingsForm');
  form.onsubmit = e => e.preventDefault();
  form.addEventListener('change', e => {
    if (e.target.closest('.test-row')) return;
    const ghChanged = readSettingsForm();
    if (ghChanged) { $('#ghTestResult').textContent = ''; $('#ghTestResult').className = 'test-result'; loadVocab(true); }
    if (e.target.name === 'apiKey') { $('#claudeTestResult').textContent = ''; $('#claudeTestResult').className = 'test-result'; }
    if (!S.session) renderLearnSetup();
  });
  $('#testGh').onclick = testGithub;
  $('#testClaude').onclick = testClaude;
  $('#downloadBtn').onclick = downloadJson;
  $('#resetProgress').onclick = () => {
    if (confirm('Lernfortschritt auf diesem Gerät löschen? Die Vokabeln bleiben erhalten.')) { S.progress = {}; saveProgress(); store(K.newToday, {}); renderLearnSetup(); toast('Lernfortschritt zurückgesetzt.'); }
  };
  // Neue Vokabeln automatisch holen, wenn die App wieder in den Vordergrund kommt
  let lastLoad = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !S.session && Date.now() - lastLoad > 60000) { lastLoad = Date.now(); loadVocab(true); }
  });
}

function init() {
  // Zeiten-Auswahl aus den Verbdaten, damit Liste und Konjugation nicht auseinanderlaufen
  $('#verbTense').innerHTML = `<option value="mix">Alle gemischt</option>` + Object.entries(TENSES).map(([k, label]) => `<option value="${k}">${esc(label)}</option>`).join('');
  loadSettings(); fillSettingsForm(); bind();
  S.vocab = normalizeVocab(load(K.vocab, null));
  renderAll(); renderFiles();
  loadVocab();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
}
init();
