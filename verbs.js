/* Farsi – persische Verben: Liste und Konjugation (Schriftsprache).
   Die Formen werden aus Vergangenheits- und Gegenwartsstamm berechnet, nicht gespeichert.
   Öffentlich ist nur das Objekt `Verbs` (siehe Ende der Datei). */
const Verbs = (() => {
'use strict';

/* Einfache Verben: [Infinitiv, Umschrift, Deutsch, Gegenwartsstamm, Umschrift des Gegenwartsstamms] */
const SIMPLE_VERBS = [
  ['بودن', 'budan', 'sein', 'باش', 'bâš'],
  ['داشتن', 'dâštan', 'haben', 'دار', 'dâr'],
  ['کردن', 'kardan', 'machen, tun', 'کن', 'kon'],
  ['شدن', 'šodan', 'werden', 'شو', 'šav'],
  ['رفتن', 'raftan', 'gehen', 'رو', 'rav'],
  ['آمدن', 'âmadan', 'kommen', 'آ', 'â'],
  ['دادن', 'dâdan', 'geben', 'ده', 'deh'],
  ['گفتن', 'goftan', 'sagen', 'گو', 'gu'],
  ['دیدن', 'didan', 'sehen', 'بین', 'bin'],
  ['خواستن', 'xâstan', 'wollen', 'خواه', 'xâh'],
  ['توانستن', 'tavânestan', 'können', 'توان', 'tavân'],
  ['دانستن', 'dânestan', 'wissen', 'دان', 'dân'],
  ['گرفتن', 'gereftan', 'nehmen, bekommen', 'گیر', 'gir'],
  ['زدن', 'zadan', 'schlagen', 'زن', 'zan'],
  ['خوردن', 'xordan', 'essen', 'خور', 'xor'],
  ['نوشیدن', 'nušidan', 'trinken', 'نوش', 'nuš'],
  ['خواندن', 'xândan', 'lesen, singen', 'خوان', 'xân'],
  ['نوشتن', 'neveštan', 'schreiben', 'نویس', 'nevis'],
  ['نشستن', 'nešastan', 'sich setzen', 'نشین', 'nešin'],
  ['خوابیدن', 'xâbidan', 'schlafen', 'خواب', 'xâb'],
  ['پوشیدن', 'pušidan', 'anziehen', 'پوش', 'puš'],
  ['شنیدن', 'šenidan', 'hören', 'شنو', 'šenav'],
  ['فهمیدن', 'fahmidan', 'verstehen', 'فهم', 'fahm'],
  ['پرسیدن', 'porsidan', 'fragen', 'پرس', 'pors'],
  ['کشیدن', 'kešidan', 'ziehen, zeichnen', 'کش', 'keš'],
  ['رسیدن', 'residan', 'ankommen', 'رس', 'res'],
  ['خریدن', 'xaridan', 'kaufen', 'خر', 'xar'],
  ['فروختن', 'foruxtan', 'verkaufen', 'فروش', 'foruš'],
  ['ساختن', 'sâxtan', 'bauen', 'ساز', 'sâz'],
  ['شناختن', 'šenâxtan', 'kennen', 'شناس', 'šenâs'],
  ['انداختن', 'andâxtan', 'werfen', 'انداز', 'andâz'],
  ['آوردن', 'âvardan', 'bringen', 'آور', 'âvar'],
  ['بردن', 'bordan', 'mitnehmen, tragen', 'بر', 'bar'],
  ['گذاشتن', 'gozâštan', 'legen, stellen, lassen', 'گذار', 'gozâr'],
  ['گذشتن', 'gozaštan', 'vorbeigehen, vergehen', 'گذر', 'gozar'],
  ['ماندن', 'mândan', 'bleiben', 'مان', 'mân'],
  ['افتادن', 'oftâdan', 'fallen', 'افت', 'oft'],
  ['بستن', 'bastan', 'schließen, binden', 'بند', 'band'],
  ['دویدن', 'davidan', 'rennen', 'دو', 'dav'],
  ['پختن', 'poxtan', 'kochen, backen', 'پز', 'paz'],
  ['سوختن', 'suxtan', 'brennen', 'سوز', 'suz'],
  ['دوختن', 'duxtan', 'nähen', 'دوز', 'duz'],
  ['آموختن', 'âmuxtan', 'lernen', 'آموز', 'âmuz'],
  ['فرستادن', 'ferestâdan', 'schicken', 'فرست', 'ferest'],
  ['کشتن', 'koštan', 'töten', 'کش', 'koš'],
  ['گشتن', 'gaštan', 'herumgehen, suchen', 'گرد', 'gard'],
  ['پریدن', 'paridan', 'springen, fliegen', 'پر', 'par'],
  ['ریختن', 'rixtan', 'gießen, schütten', 'ریز', 'riz'],
  ['خندیدن', 'xandidan', 'lachen', 'خند', 'xand'],
  ['ترسیدن', 'tarsidan', 'Angst haben', 'ترس', 'tars'],
  ['کوشیدن', 'kušidan', 'sich bemühen', 'کوش', 'kuš'],
  ['بخشیدن', 'baxšidan', 'verzeihen, schenken', 'بخش', 'baxš'],
  ['رقصیدن', 'raqsidan', 'tanzen', 'رقص', 'raqs'],
  ['جنگیدن', 'jangidan', 'kämpfen', 'جنگ', 'jang'],
  ['بوسیدن', 'busidan', 'küssen', 'بوس', 'bus'],
  ['دزدیدن', 'dozdidan', 'stehlen', 'دزد', 'dozd'],
  ['شکستن', 'šekastan', 'brechen, zerbrechen', 'شکن', 'šekan'],
  ['یافتن', 'yâftan', 'finden', 'یاب', 'yâb'],
  ['کاشتن', 'kâštan', 'pflanzen', 'کار', 'kâr'],
  ['رساندن', 'resândan', 'bringen, liefern', 'رسان', 'resân'],
  ['پذیرفتن', 'paziroftan', 'annehmen', 'پذیر', 'pazir'],
  ['شمردن', 'šemordan', 'zählen', 'شمار', 'šomâr'],
  ['سپردن', 'sepordan', 'anvertrauen', 'سپار', 'sepâr'],
  ['مردن', 'mordan', 'sterben', 'میر', 'mir'],
  ['کندن', 'kandan', 'graben, ausreißen', 'کن', 'kan'],
  ['چرخیدن', 'čarxidan', 'sich drehen', 'چرخ', 'čarx'],
  ['لرزیدن', 'larzidan', 'zittern', 'لرز', 'larz'],
  ['کوبیدن', 'kubidan', 'klopfen, hämmern', 'کوب', 'kub'],
  ['بافتن', 'bâftan', 'stricken, weben', 'باف', 'bâf'],
  ['نامیدن', 'nâmidan', 'nennen', 'نام', 'nâm'],
  ['پرداختن', 'pardâxtan', 'bezahlen', 'پرداز', 'pardâz'],
  ['گریختن', 'gorixtan', 'fliehen', 'گریز', 'goriz'],
  ['فشردن', 'fešordan', 'drücken, pressen', 'فشار', 'fešâr'],
  ['افزودن', 'afzudan', 'hinzufügen', 'افزا', 'afzâ'],
  ['گشودن', 'gošudan', 'öffnen', 'گشا', 'gošâ'],
  ['ربودن', 'robudan', 'rauben, entführen', 'ربا', 'robâ'],
  ['کاستن', 'kâstan', 'verringern', 'کاه', 'kâh'],
  ['تابیدن', 'tâbidan', 'scheinen, strahlen', 'تاب', 'tâb'],
  ['چشیدن', 'čašidan', 'kosten, probieren', 'چش', 'čaš'],
  ['جویدن', 'javidan', 'kauen', 'جو', 'jav'],
  ['پسندیدن', 'pasandidan', 'gut finden', 'پسند', 'pasand'],
  ['وزیدن', 'vazidan', 'wehen', 'وز', 'vaz'],
  ['باریدن', 'bâridan', 'regnen, fallen (Niederschlag)', 'بار', 'bâr'],
  ['ترساندن', 'tarsândan', 'erschrecken (jmdn.)', 'ترسان', 'tarsân'],
  ['آفریدن', 'âfaridan', 'erschaffen', 'آفرین', 'âfarin'],
  ['نگریستن', 'negaristan', 'betrachten', 'نگر', 'negar'],
];

/* Zusammengesetzte Verben: [Ausdruck, Umschrift, Deutsch]. Das letzte Wort ist das einfache Verb. */
const COMPOUND_VERBS = [
  ['کار کردن', 'kâr kardan', 'arbeiten'],
  ['صحبت کردن', 'sohbat kardan', 'sprechen, sich unterhalten'],
  ['زندگی کردن', 'zendegi kardan', 'leben, wohnen'],
  ['فکر کردن', 'fekr kardan', 'denken'],
  ['کمک کردن', 'komak kardan', 'helfen'],
  ['باز کردن', 'bâz kardan', 'öffnen'],
  ['پیدا کردن', 'peydâ kardan', 'finden'],
  ['گم کردن', 'gom kardan', 'verlieren'],
  ['شروع کردن', 'šoru\' kardan', 'anfangen'],
  ['تمام کردن', 'tamâm kardan', 'beenden'],
  ['صبر کردن', 'sabr kardan', 'warten'],
  ['نگاه کردن', 'negâh kardan', 'anschauen'],
  ['استفاده کردن', 'estefâde kardan', 'benutzen'],
  ['فراموش کردن', 'farâmuš kardan', 'vergessen'],
  ['درست کردن', 'dorost kardan', 'reparieren, zubereiten'],
  ['تمیز کردن', 'tamiz kardan', 'putzen'],
  ['عوض کردن', 'avaz kardan', 'wechseln, ändern'],
  ['خرید کردن', 'xarid kardan', 'einkaufen'],
  ['گریه کردن', 'gerye kardan', 'weinen'],
  ['ورزش کردن', 'varzeš kardan', 'Sport treiben'],
  ['سفر کردن', 'safar kardan', 'reisen'],
  ['آشپزی کردن', 'âšpazi kardan', 'kochen'],
  ['رانندگی کردن', 'rânandegi kardan', 'Auto fahren'],
  ['خداحافظی کردن', 'xodâhâfezi kardan', 'sich verabschieden'],
  ['تلفن زدن', 'telefon zadan', 'anrufen'],
  ['حرف زدن', 'harf zadan', 'reden'],
  ['قدم زدن', 'qadam zadan', 'spazieren gehen'],
  ['دست زدن', 'dast zadan', 'anfassen, klatschen'],
  ['یاد گرفتن', 'yâd gereftan', 'lernen'],
  ['دوش گرفتن', 'duš gereftan', 'duschen'],
  ['عکس گرفتن', 'aks gereftan', 'fotografieren'],
  ['تصمیم گرفتن', 'tasmim gereftan', 'sich entscheiden'],
  ['یاد دادن', 'yâd dâdan', 'beibringen'],
  ['جواب دادن', 'javâb dâdan', 'antworten'],
  ['نشان دادن', 'nešân dâdan', 'zeigen'],
  ['انجام دادن', 'anjâm dâdan', 'erledigen'],
  ['ادامه دادن', 'edâme dâdan', 'fortsetzen'],
  ['گوش دادن', 'guš dâdan', 'zuhören'],
  ['اجازه دادن', 'ejâze dâdan', 'erlauben'],
  ['پس دادن', 'pas dâdan', 'zurückgeben'],
  ['دوست داشتن', 'dust dâštan', 'mögen, lieben'],
  ['نیاز داشتن', 'niyâz dâštan', 'brauchen'],
  ['آماده شدن', 'âmâde šodan', 'sich fertig machen'],
  ['بیدار شدن', 'bidâr šodan', 'aufwachen'],
  ['بلند شدن', 'boland šodan', 'aufstehen'],
  ['سوار شدن', 'savâr šodan', 'einsteigen'],
  ['پیاده شدن', 'piyâde šodan', 'aussteigen'],
  ['خسته شدن', 'xaste šodan', 'müde werden'],
  ['وارد شدن', 'vâred šodan', 'eintreten'],
  ['تمام شدن', 'tamâm šodan', 'zu Ende gehen'],
  ['عاشق شدن', 'âšeq šodan', 'sich verlieben'],
  ['راه رفتن', 'râh raftan', 'zu Fuß gehen'],
  ['بیرون رفتن', 'birun raftan', 'hinausgehen'],
  ['بیرون آمدن', 'birun âmadan', 'herauskommen'],
  ['به دنیا آمدن', 'be donyâ âmadan', 'geboren werden'],
  ['اتفاق افتادن', 'ettefâq oftâdan', 'passieren'],
  ['درس خواندن', 'dars xândan', 'lernen (für die Schule)'],
  ['غذا خوردن', 'qazâ xordan', 'essen (eine Mahlzeit)'],
];

const PERSONS = ['ich', 'du', 'er/sie', 'wir', 'ihr/Sie', 'sie (Plural)'];
const TENSES = {
  present: 'Präsens',
  past: 'Vergangenheit',
  imperfect: 'Verlaufsform Vergangenheit',
  perfect: 'Perfekt',
  subjunctive: 'Subjunktiv',
  imperative: 'Imperativ',
  future: 'Futur',
};

const ZWNJ = '\u200C';
const END = [['م', 'am'], ['ی', 'i'], ['د', 'ad'], ['یم', 'im'], ['ید', 'id'], ['ند', 'and']];
const PAST_END = [['م', 'am'], ['ی', 'i'], ['', ''], ['یم', 'im'], ['ید', 'id'], ['ند', 'and']];
const PERFECT_AUX = [[ZWNJ + 'ام', '-am'], [ZWNJ + 'ای', '-i'], [' است', ' ast'], [ZWNJ + 'ایم', '-im'], [ZWNJ + 'اید', '-id'], [ZWNJ + 'اند', '-and']];
const HAST = ['هستم', 'هستی', 'هست', 'هستیم', 'هستید', 'هستند'].map((fa, i) => [fa, 'hast' + PAST_END[i][1]]);

const form = (fa, tr) => ({ fa, tr });
const BASH = form('باش', 'bâš'); // Stamm von budan im Subjunktiv/Imperativ
const startsVowel = tr => /^[aâeiou]/.test(tr);
const endsVowel = tr => /[aâeiou]$/.test(tr);

/** Endung anhängen; nach Vokal wird ein y/ی eingeschoben (gu → guyam, گو → گویم). */
function addEnding(stem, [fa, tr]) {
  if (!tr) return stem;
  return endsVowel(stem.tr) ? form(stem.fa + 'ی' + fa, stem.tr + 'y' + tr) : form(stem.fa + fa, stem.tr + tr);
}
/** Präfix be-/na- (bi-y/na-y vor Vokal: آمد → بیامد/نیامد, افت → بیفت). Einsilbige o-Stämme: bo- (bokon, boxor, boro). */
function addPrefix(stem, neg) {
  if (startsVowel(stem.tr)) {
    const fa = stem.fa.startsWith('آ') ? 'ا' + stem.fa.slice(1) : stem.fa.startsWith('ا') ? stem.fa.slice(1) : stem.fa;
    return form((neg ? 'نی' : 'بی') + fa, (neg ? 'nay' : 'biy') + stem.tr);
  }
  const lat = neg ? 'na' : /^[^aâeiou]*o[^aâeiou]*$/.test(stem.tr) ? 'bo' : 'be';
  return form((neg ? 'ن' : 'ب') + stem.fa, lat + stem.tr);
}
const addMi = (stem, neg) => form((neg ? 'نمی' : 'می') + ZWNJ + stem.fa, (neg ? 'nemi-' : 'mi-') + stem.tr);
const join = (a, b) => form(a.fa + ' ' + b.fa, a.tr + ' ' + b.tr);

/**
 * Konjugiert ein einfaches Verb. Gibt 6 Formen (ich … sie) zurück; null, wo es die Form nicht gibt.
 * light: Teil eines zusammengesetzten Verbs (dann bei kardan/šodan ohne be- im Subjunktiv/Imperativ).
 */
function conjugateSimple(v, tense, neg, light) {
  const past = form(v.fa.slice(0, -1), v.tr.slice(0, -2));
  const pres = form(v.presFa, v.presTr);
  const isBe = v.tr === 'budan', isHave = v.tr === 'dâštan';
  const noBe = light && (v.tr === 'kardan' || v.tr === 'šodan');
  const participle = form(past.fa + 'ه', past.tr + 'e');
  const each = fn => [0, 1, 2, 3, 4, 5].map(fn);
  switch (tense) {
    case 'present':
      if (isBe) return each(i => neg ? form('نیست' + PAST_END[i][0], 'nist' + PAST_END[i][1]) : form(...HAST[i]));
      if (isHave) return each(i => addEnding(neg ? addPrefix(pres, true) : pres, END[i]));
      return each(i => addEnding(addMi(pres, neg), END[i]));
    case 'past':
      return each(i => addEnding(neg ? addPrefix(past, true) : past, PAST_END[i]));
    case 'imperfect':
      if (isBe || isHave) return null; // ungebräuchlich bzw. gleich der Vergangenheit
      return each(i => addEnding(addMi(past, neg), PAST_END[i]));
    case 'perfect': {
      const p = neg ? addPrefix(participle, true) : participle;
      return each(i => form(p.fa + PERFECT_AUX[i][0], p.tr + PERFECT_AUX[i][1]));
    }
    case 'subjunctive':
      if (isHave) return each(i => join(neg ? addPrefix(participle, true) : participle, addEnding(BASH, END[i]))); // dâšte bâšam
      if (isBe) return each(i => addEnding(neg ? addPrefix(BASH, true) : BASH, END[i]));
      return each(i => addEnding(neg ? addPrefix(pres, true) : noBe ? pres : addPrefix(pres, false), END[i]));
    case 'imperative': {
      if (isHave) return null;
      const stem = isBe ? BASH : pres;
      const sg = form(stem.fa, stem.tr.replace(/av$/, 'o')); // rav → ro (boro), šav → šo
      const pre = s => isBe ? (neg ? form('ن' + s.fa, 'na' + s.tr) : s) : neg ? addPrefix(s, true) : noBe ? s : addPrefix(s, false);
      return [null, pre(sg), null, null, addEnding(pre(stem), END[4]), null];
    }
    case 'future': {
      const aux = form(neg ? 'نخواه' : 'خواه', neg ? 'naxâh' : 'xâh');
      return each(i => join(addEnding(aux, END[i]), past));
    }
    default: return null;
  }
}

/* Verbobjekte aufbauen */
const VERBS = (() => {
  const simple = SIMPLE_VERBS.map(([fa, tr, de, presFa, presTr]) => ({ id: tr, fa, tr, de, presFa, presTr, simple: true }));
  const byTr = new Map(simple.map(v => [v.tr, v]));
  const compound = COMPOUND_VERBS.map(([fa, tr, de]) => {
    const light = byTr.get(tr.split(' ').pop());
    if (!light) throw new Error('Unbekanntes Grundverb in ' + tr);
    return { id: tr, fa, tr, de, light, nonVerbal: form(fa.slice(0, fa.lastIndexOf(' ')), tr.slice(0, tr.lastIndexOf(' '))), simple: false };
  });
  return [...simple, ...compound];
})();

/** Formen eines Verbs (einfach oder zusammengesetzt) in einer Zeit. */
function conjugate(v, tense, neg = false) {
  if (v.simple) return conjugateSimple(v, tense, neg, false);
  const forms = conjugateSimple(v.light, tense, neg, true);
  return forms && forms.map(f => f && join(v.nonVerbal, f));
}

/** Zeiten, die es für ein Verb gibt. */
const tensesFor = v => Object.keys(TENSES).filter(t => conjugate(v, t));

/** Gegenwartsstamm (nur einfache Verben). */
const presentStem = v => v.simple ? form(v.presFa, v.presTr) : null;
/** Vergangenheitsstamm. */
const pastStem = v => v.simple ? form(v.fa.slice(0, -1), v.tr.slice(0, -2)) : null;

/**
 * Gleichwertige Schreibweisen einer Form im Subjunktiv/Imperativ:
 * be-/bo- (bokonam = bekonam) und bei kardan/šodan-Verbindungen mit oder ohne be- (kâr konam = kâr bekonam).
 */
function variants(f, v, tense, neg) {
  const tr = new Set([f.tr]), fa = new Set([f.fa]);
  if (tense !== 'subjunctive' && tense !== 'imperative') return { tr: [...tr], fa: [...fa] };
  const words = f.tr.split(' '), wordsFa = f.fa.split(' ');
  const last = words.pop(), lastFa = wordsFa.pop();
  const head = words.length ? words.join(' ') + ' ' : '', headFa = wordsFa.length ? wordsFa.join(' ') + ' ' : '';
  const m = /^b([eo])(?!y)(.+)$/.exec(last);
  if (m) tr.add(head + 'b' + (m[1] === 'e' ? 'o' : 'e') + m[2]);
  if (!v.simple && !neg && ['kardan', 'šodan'].includes(v.light.tr)) {
    if (m) { tr.add(head + m[2]); fa.add(headFa + lastFa.slice(1)); }
    else { tr.add(head + 'be' + last); tr.add(head + 'bo' + last); fa.add(headFa + 'ب' + lastFa); }
  }
  return { tr: [...tr], fa: [...fa] };
}

return { VERBS, TENSES, PERSONS, conjugate, tensesFor, presentStem, pastStem, variants };
})();
if (typeof module !== 'undefined') module.exports = Verbs;
