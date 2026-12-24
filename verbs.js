/* Farsi – persische Verben: Liste und Konjugation (Schriftsprache).
   Die Formen werden aus Vergangenheits- und Gegenwartsstamm berechnet, nicht gespeichert.
   Öffentlich ist nur das Objekt `Verbs` (siehe Ende der Datei). */
const Verbs = (() => {
'use strict';

/* Einfache Verben: [Infinitiv, Umschrift, Deutsch, Gegenwartsstamm, Umschrift des Gegenwartsstamms] */
const SIMPLE_VERBS = [
  ['بودن', 'budan', 'sein', 'باش', 'bâš', 1],
  ['داشتن', 'dâštan', 'haben', 'دار', 'dâr', 1],
  ['کردن', 'kardan', 'machen, tun', 'کن', 'kon', 1],
  ['شدن', 'šodan', 'werden', 'شو', 'šav', 1],
  ['رفتن', 'raftan', 'gehen', 'رو', 'rav', 1],
  ['آمدن', 'âmadan', 'kommen', 'آ', 'â', 1],
  ['دادن', 'dâdan', 'geben', 'ده', 'deh', 1],
  ['گفتن', 'goftan', 'sagen', 'گو', 'gu', 1],
  ['دیدن', 'didan', 'sehen', 'بین', 'bin', 1],
  ['خواستن', 'xâstan', 'wollen', 'خواه', 'xâh', 1],
  ['توانستن', 'tavânestan', 'können', 'توان', 'tavân', 1],
  ['دانستن', 'dânestan', 'wissen', 'دان', 'dân', 1],
  ['گرفتن', 'gereftan', 'nehmen, bekommen', 'گیر', 'gir', 1],
  ['زدن', 'zadan', 'schlagen', 'زن', 'zan', 1],
  ['خوردن', 'xordan', 'essen', 'خور', 'xor', 1],
  ['نوشیدن', 'nušidan', 'trinken', 'نوش', 'nuš', 1],
  ['خواندن', 'xândan', 'lesen, singen', 'خوان', 'xân', 1],
  ['نوشتن', 'neveštan', 'schreiben', 'نویس', 'nevis', 1],
  ['نشستن', 'nešastan', 'sich setzen', 'نشین', 'nešin', 1],
  ['خوابیدن', 'xâbidan', 'schlafen', 'خواب', 'xâb', 1],
  ['پوشیدن', 'pušidan', 'anziehen', 'پوش', 'puš', 1],
  ['شنیدن', 'šenidan', 'hören', 'شنو', 'šenav', 1],
  ['فهمیدن', 'fahmidan', 'verstehen', 'فهم', 'fahm', 1],
  ['پرسیدن', 'porsidan', 'fragen', 'پرس', 'pors', 1],
  ['کشیدن', 'kešidan', 'ziehen, zeichnen', 'کش', 'keš', 2],
  ['رسیدن', 'residan', 'ankommen', 'رس', 'res', 1],
  ['خریدن', 'xaridan', 'kaufen', 'خر', 'xar', 1],
  ['فروختن', 'foruxtan', 'verkaufen', 'فروش', 'foruš', 1],
  ['ساختن', 'sâxtan', 'bauen', 'ساز', 'sâz', 1],
  ['شناختن', 'šenâxtan', 'kennen', 'شناس', 'šenâs', 1],
  ['انداختن', 'andâxtan', 'werfen', 'انداز', 'andâz', 2],
  ['آوردن', 'âvardan', 'bringen', 'آور', 'âvar', 1],
  ['بردن', 'bordan', 'mitnehmen, tragen', 'بر', 'bar', 1],
  ['گذاشتن', 'gozâštan', 'legen, stellen, lassen', 'گذار', 'gozâr', 1],
  ['گذشتن', 'gozaštan', 'vorbeigehen, vergehen', 'گذر', 'gozar', 2],
  ['ماندن', 'mândan', 'bleiben', 'مان', 'mân', 1],
  ['افتادن', 'oftâdan', 'fallen', 'افت', 'oft', 2],
  ['بستن', 'bastan', 'schließen, binden', 'بند', 'band', 1],
  ['دویدن', 'davidan', 'rennen', 'دو', 'dav', 1],
  ['پختن', 'poxtan', 'kochen, backen', 'پز', 'paz', 1],
  ['سوختن', 'suxtan', 'brennen', 'سوز', 'suz', 2],
  ['دوختن', 'duxtan', 'nähen', 'دوز', 'duz', 2],
  ['آموختن', 'âmuxtan', 'lernen', 'آموز', 'âmuz', 2],
  ['فرستادن', 'ferestâdan', 'schicken', 'فرست', 'ferest', 1],
  ['کشتن', 'koštan', 'töten', 'کش', 'koš', 2],
  ['گشتن', 'gaštan', 'herumgehen, suchen', 'گرد', 'gard', 2],
  ['پریدن', 'paridan', 'springen, fliegen', 'پر', 'par', 2],
  ['ریختن', 'rixtan', 'gießen, schütten', 'ریز', 'riz', 2],
  ['خندیدن', 'xandidan', 'lachen', 'خند', 'xand', 1],
  ['ترسیدن', 'tarsidan', 'Angst haben', 'ترس', 'tars', 1],
  ['کوشیدن', 'kušidan', 'sich bemühen', 'کوش', 'kuš', 2],
  ['بخشیدن', 'baxšidan', 'verzeihen, schenken', 'بخش', 'baxš', 2],
  ['رقصیدن', 'raqsidan', 'tanzen', 'رقص', 'raqs', 2],
  ['جنگیدن', 'jangidan', 'kämpfen', 'جنگ', 'jang', 2],
  ['بوسیدن', 'busidan', 'küssen', 'بوس', 'bus', 2],
  ['دزدیدن', 'dozdidan', 'stehlen', 'دزد', 'dozd', 2],
  ['شکستن', 'šekastan', 'brechen, zerbrechen', 'شکن', 'šekan', 2],
  ['یافتن', 'yâftan', 'finden', 'یاب', 'yâb', 2],
  ['کاشتن', 'kâštan', 'pflanzen', 'کار', 'kâr', 2],
  ['رساندن', 'resândan', 'bringen, liefern', 'رسان', 'resân', 2],
  ['پذیرفتن', 'paziroftan', 'annehmen', 'پذیر', 'pazir', 2],
  ['شمردن', 'šemordan', 'zählen', 'شمار', 'šomâr', 2],
  ['سپردن', 'sepordan', 'anvertrauen', 'سپار', 'sepâr', 3],
  ['مردن', 'mordan', 'sterben', 'میر', 'mir', 2],
  ['کندن', 'kandan', 'graben, ausreißen', 'کن', 'kan', 2],
  ['چرخیدن', 'čarxidan', 'sich drehen', 'چرخ', 'čarx', 2],
  ['لرزیدن', 'larzidan', 'zittern', 'لرز', 'larz', 2],
  ['کوبیدن', 'kubidan', 'klopfen, hämmern', 'کوب', 'kub', 2],
  ['بافتن', 'bâftan', 'stricken, weben', 'باف', 'bâf', 2],
  ['نامیدن', 'nâmidan', 'nennen', 'نام', 'nâm', 2],
  ['پرداختن', 'pardâxtan', 'bezahlen', 'پرداز', 'pardâz', 2],
  ['گریختن', 'gorixtan', 'fliehen', 'گریز', 'goriz', 3],
  ['فشردن', 'fešordan', 'drücken, pressen', 'فشار', 'fešâr', 3],
  ['افزودن', 'afzudan', 'hinzufügen', 'افزا', 'afzâ', 3],
  ['گشودن', 'gošudan', 'öffnen', 'گشا', 'gošâ', 3],
  ['ربودن', 'robudan', 'rauben, entführen', 'ربا', 'robâ', 3],
  ['کاستن', 'kâstan', 'verringern', 'کاه', 'kâh', 3],
  ['تابیدن', 'tâbidan', 'scheinen, strahlen', 'تاب', 'tâb', 2],
  ['چشیدن', 'čašidan', 'kosten, probieren', 'چش', 'čaš', 2],
  ['جویدن', 'javidan', 'kauen', 'جو', 'jav', 2],
  ['پسندیدن', 'pasandidan', 'gut finden', 'پسند', 'pasand', 2],
  ['وزیدن', 'vazidan', 'wehen', 'وز', 'vaz', 2],
  ['باریدن', 'bâridan', 'regnen, fallen (Niederschlag)', 'بار', 'bâr', 2],
  ['ترساندن', 'tarsândan', 'erschrecken (jmdn.)', 'ترسان', 'tarsân', 2],
  ['آفریدن', 'âfaridan', 'erschaffen', 'آفرین', 'âfarin', 3],
  ['نگریستن', 'negaristan', 'betrachten', 'نگر', 'negar', 3],
  // gehobene einfache Verben (B2+)
  ['فرمودن', 'farmudan', 'geruhen (höflich: sagen, tun)', 'فرما', 'farmâ', 3],
  ['نمودن', 'namudan', 'tun (formell); erscheinen', 'نما', 'namâ', 3],
  ['پنداشتن', 'pendâštan', 'meinen, glauben', 'پندار', 'pendâr', 3],
  ['انگاشتن', 'engâštan', 'annehmen, sich vorstellen', 'انگار', 'engâr', 3],
  ['پیوستن', 'peyvastan', 'sich anschließen, verbinden', 'پیوند', 'peyvand', 3],
  ['گزیدن', 'gozidan', 'auswählen', 'گزین', 'gozin', 3],
  ['گستردن', 'gostardan', 'ausbreiten', 'گستر', 'gostar', 3],
  ['گماشتن', 'gomâštan', 'einsetzen, beauftragen', 'گمار', 'gomâr', 3],
  ['نهادن', 'nahâdan', 'legen, setzen (gehoben)', 'نه', 'neh', 3],
  ['نواختن', 'navâxtan', 'spielen (Instrument); streicheln', 'نواز', 'navâz', 3],
  ['نگاشتن', 'negâštan', 'verfassen, schreiben', 'نگار', 'negâr', 3],
  ['آراستن', 'ârâstan', 'schmücken', 'آرا', 'ârâ', 3],
  ['آزردن', 'âzordan', 'kränken', 'آزار', 'âzâr', 3],
  ['آلودن', 'âludan', 'verschmutzen', 'آلا', 'âlâ', 3],
  ['آمیختن', 'âmixtan', 'mischen', 'آمیز', 'âmiz', 3],
  ['آویختن', 'âvixtan', 'aufhängen', 'آویز', 'âviz', 3],
  ['آزمودن', 'âzmudan', 'prüfen, erproben', 'آزما', 'âzmâ', 3],
  ['آسودن', 'âsudan', 'sich ausruhen', 'آسا', 'âsâ', 3],
  ['افروختن', 'afruxtan', 'anzünden', 'افروز', 'afruz', 3],
  ['اندوختن', 'anduxtan', 'ansammeln, sparen', 'اندوز', 'anduz', 3],
  ['انباشتن', 'anbâštan', 'anhäufen', 'انبار', 'anbâr', 3],
  ['پیمودن', 'peymudan', 'zurücklegen (Strecke)', 'پیما', 'peymâ', 3],
  ['پراکندن', 'parâkandan', 'verstreuen', 'پراکن', 'parâkan', 3],
  ['ستودن', 'sotudan', 'loben, preisen', 'ستا', 'setâ', 3],
  ['سرودن', 'sorudan', 'dichten', 'سرا', 'sarâ', 3],
  ['شتافتن', 'šetâftan', 'eilen', 'شتاب', 'šetâb', 3],
  ['فریفتن', 'fariftan', 'täuschen, verführen', 'فریب', 'farib', 3],
  ['گداختن', 'godâxtan', 'schmelzen', 'گداز', 'godâz', 3],
  ['زدودن', 'zodudan', 'beseitigen, tilgen', 'زدا', 'zedâ', 3],
  ['رهاندن', 'rahândan', 'retten, befreien', 'رهان', 'rahân', 3],
  ['تاختن', 'tâxtan', 'angreifen, galoppieren', 'تاز', 'tâz', 3],
  ['باختن', 'bâxtan', 'verlieren (Spiel)', 'باز', 'bâz', 3],
  ['شکافتن', 'šekâftan', 'spalten', 'شکاف', 'šekâf', 3],
  ['کاویدن', 'kâvidan', 'erforschen, durchsuchen', 'کاو', 'kâv', 3],
  ['پاییدن', 'pâyidan', 'bewachen, beobachten', 'پا', 'pâ', 3],
  ['گراییدن', 'gerâyidan', 'neigen zu', 'گرا', 'gerâ', 3],
  ['ساییدن', 'sâyidan', 'reiben', 'سا', 'sâ', 3],
];

/* Zusammengesetzte Verben: [Ausdruck, Umschrift, Deutsch, Niveau]. Das letzte Wort ist das einfache Verb. */
const COMPOUND_VERBS = [
  ['کار کردن', 'kâr kardan', 'arbeiten', 1],
  ['صحبت کردن', 'sohbat kardan', 'sprechen, sich unterhalten', 1],
  ['زندگی کردن', 'zendegi kardan', 'leben, wohnen', 1],
  ['فکر کردن', 'fekr kardan', 'denken', 1],
  ['کمک کردن', 'komak kardan', 'helfen', 1],
  ['باز کردن', 'bâz kardan', 'öffnen', 1],
  ['پیدا کردن', 'peydâ kardan', 'finden', 1],
  ['گم کردن', 'gom kardan', 'verlieren', 1],
  ['شروع کردن', 'šoru\' kardan', 'anfangen', 1],
  ['تمام کردن', 'tamâm kardan', 'beenden', 1],
  ['صبر کردن', 'sabr kardan', 'warten', 1],
  ['نگاه کردن', 'negâh kardan', 'anschauen', 1],
  ['استفاده کردن', 'estefâde kardan', 'benutzen', 2],
  ['فراموش کردن', 'farâmuš kardan', 'vergessen', 2],
  ['درست کردن', 'dorost kardan', 'reparieren, zubereiten', 1],
  ['تمیز کردن', 'tamiz kardan', 'putzen', 1],
  ['عوض کردن', 'avaz kardan', 'wechseln, ändern', 2],
  ['خرید کردن', 'xarid kardan', 'einkaufen', 1],
  ['گریه کردن', 'gerye kardan', 'weinen', 1],
  ['ورزش کردن', 'varzeš kardan', 'Sport treiben', 1],
  ['سفر کردن', 'safar kardan', 'reisen', 1],
  ['آشپزی کردن', 'âšpazi kardan', 'kochen', 1],
  ['رانندگی کردن', 'rânandegi kardan', 'Auto fahren', 2],
  ['خداحافظی کردن', 'xodâhâfezi kardan', 'sich verabschieden', 1],
  ['تلفن زدن', 'telefon zadan', 'anrufen', 1],
  ['حرف زدن', 'harf zadan', 'reden', 1],
  ['قدم زدن', 'qadam zadan', 'spazieren gehen', 1],
  ['دست زدن', 'dast zadan', 'anfassen, klatschen', 2],
  ['یاد گرفتن', 'yâd gereftan', 'lernen', 1],
  ['دوش گرفتن', 'duš gereftan', 'duschen', 1],
  ['عکس گرفتن', 'aks gereftan', 'fotografieren', 1],
  ['تصمیم گرفتن', 'tasmim gereftan', 'sich entscheiden', 2],
  ['یاد دادن', 'yâd dâdan', 'beibringen', 1],
  ['جواب دادن', 'javâb dâdan', 'antworten', 1],
  ['نشان دادن', 'nešân dâdan', 'zeigen', 2],
  ['انجام دادن', 'anjâm dâdan', 'erledigen', 2],
  ['ادامه دادن', 'edâme dâdan', 'fortsetzen', 2],
  ['گوش دادن', 'guš dâdan', 'zuhören', 1],
  ['اجازه دادن', 'ejâze dâdan', 'erlauben', 2],
  ['پس دادن', 'pas dâdan', 'zurückgeben', 1],
  ['دوست داشتن', 'dust dâštan', 'mögen, lieben', 1],
  ['نیاز داشتن', 'niyâz dâštan', 'brauchen', 2],
  ['آماده شدن', 'âmâde šodan', 'sich fertig machen', 1],
  ['بیدار شدن', 'bidâr šodan', 'aufwachen', 1],
  ['بلند شدن', 'boland šodan', 'aufstehen', 1],
  ['سوار شدن', 'savâr šodan', 'einsteigen', 1],
  ['پیاده شدن', 'piyâde šodan', 'aussteigen', 1],
  ['خسته شدن', 'xaste šodan', 'müde werden', 1],
  ['وارد شدن', 'vâred šodan', 'eintreten', 2],
  ['تمام شدن', 'tamâm šodan', 'zu Ende gehen', 1],
  ['عاشق شدن', 'âšeq šodan', 'sich verlieben', 2],
  ['راه رفتن', 'râh raftan', 'zu Fuß gehen', 1],
  ['بیرون رفتن', 'birun raftan', 'hinausgehen', 1],
  ['بیرون آمدن', 'birun âmadan', 'herauskommen', 1],
  ['به دنیا آمدن', 'be donyâ âmadan', 'geboren werden', 2],
  ['اتفاق افتادن', 'ettefâq oftâdan', 'passieren', 2],
  ['درس خواندن', 'dars xândan', 'lernen (für die Schule)', 1],
  ['غذا خوردن', 'qazâ xordan', 'essen (eine Mahlzeit)', 1],
  // abstraktere Verbindungen (B2+)
  ['احساس کردن', 'ehsâs kardan', 'fühlen, empfinden', 3],
  ['پیشنهاد کردن', 'pišnahâd kardan', 'vorschlagen', 3],
  ['بحث کردن', 'bahs kardan', 'diskutieren', 3],
  ['انتقاد کردن', 'enteqâd kardan', 'kritisieren', 3],
  ['اعتراض کردن', "e'terâz kardan", 'protestieren, Einspruch erheben', 3],
  ['اشاره کردن', 'ešâre kardan', 'hinweisen, andeuten', 3],
  ['اعتماد کردن', "e'temâd kardan", 'vertrauen', 3],
  ['تحمل کردن', 'tahammol kardan', 'ertragen', 3],
  ['تصور کردن', 'tasavvor kardan', 'sich vorstellen', 3],
  ['مقایسه کردن', 'moqâyese kardan', 'vergleichen', 3],
  ['اجتناب کردن', 'ejtenâb kardan', 'vermeiden', 3],
  ['جبران کردن', 'jobrân kardan', 'wiedergutmachen, ausgleichen', 3],
  ['رد کردن', 'radd kardan', 'ablehnen', 3],
  ['قبول کردن', 'qabul kardan', 'akzeptieren, annehmen', 3],
  ['حفظ کردن', 'hefz kardan', 'bewahren; auswendig lernen', 3],
  ['شرکت کردن', 'šerkat kardan', 'teilnehmen', 3],
  ['پس\u200Cانداز کردن', 'pas-andâz kardan', 'sparen', 3],
  ['تحقیق کردن', 'tahqiq kardan', 'forschen, recherchieren', 3],
  ['مراجعه کردن', "morâje'e kardan", 'sich wenden an, aufsuchen', 3],
  ['تأکید کردن', "ta'kid kardan", 'betonen', 3],
  ['موافقت کردن', 'movâfeqat kardan', 'zustimmen', 3],
  ['مخالفت کردن', 'moxâlefat kardan', 'widersprechen', 3],
  ['متوجه شدن', 'motavajjeh šodan', 'bemerken, begreifen', 3],
  ['مجبور شدن', 'majbur šodan', 'gezwungen sein', 3],
  ['روبه\u200Cرو شدن', 'ruberu šodan', 'konfrontiert werden', 3],
  ['معلوم شدن', "ma'lum šodan", 'sich herausstellen', 3],
  ['موفق شدن', 'movaffaq šodan', 'Erfolg haben, schaffen', 3],
  ['منصرف شدن', 'monsaref šodan', 'es sich anders überlegen', 3],
  ['تأثیر گذاشتن', "ta'sir gozâštan", 'beeinflussen', 3],
  ['احترام گذاشتن', 'ehterâm gozâštan', 'respektieren', 3],
  ['کنار گذاشتن', 'kenâr gozâštan', 'beiseitelegen, aufgeben', 3],
  ['ترجیح دادن', 'tarjih dâdan', 'bevorzugen', 3],
  ['رخ دادن', 'rox dâdan', 'geschehen', 3],
  ['روی دادن', 'ruy dâdan', 'sich ereignen', 3],
  ['از دست دادن', 'az dast dâdan', 'verlieren', 3],
  ['پایان دادن', 'pâyân dâdan', 'beenden', 3],
  ['تن دادن', 'tan dâdan', 'sich fügen', 3],
  ['قول دادن', 'qowl dâdan', 'versprechen', 3],
  ['فریب دادن', 'farib dâdan', 'betrügen', 3],
  ['در نظر گرفتن', 'dar nazar gereftan', 'berücksichtigen', 3],
  ['انتقام گرفتن', 'enteqâm gereftan', 'sich rächen', 3],
  ['سر زدن', 'sar zadan', 'vorbeischauen', 3],
  ['حدس زدن', 'hads zadan', 'raten, vermuten', 3],
  ['گول زدن', 'gul zadan', 'hereinlegen', 3],
  ['گول خوردن', 'gul xordan', 'hereinfallen', 3],
  ['زمین خوردن', 'zamin xordan', 'hinfallen', 3],
  ['دست کشیدن', 'dast kešidan', 'aufgeben, verzichten', 3],
  ['زحمت کشیدن', 'zahmat kešidan', 'sich Mühe geben', 3],
  ['خجالت کشیدن', 'xejâlat kešidan', 'sich schämen', 3],
  ['لذت بردن', 'lezzat bordan', 'genießen', 3],
  ['رنج بردن', 'ranj bordan', 'leiden', 3],
  ['پی بردن', 'pey bordan', 'dahinterkommen', 3],
  ['به کار بردن', 'be kâr bordan', 'verwenden', 3],
  ['به دست آوردن', 'be dast âvardan', 'erlangen, gewinnen', 3],
  ['به یاد آوردن', 'be yâd âvardan', 'sich erinnern', 3],
  ['وجود داشتن', 'vojud dâštan', 'existieren', 3],
  ['علاقه داشتن', "alâqe dâštan", 'sich interessieren', 3],
  ['ادامه یافتن', 'edâme yâftan', 'andauern', 3],
  ['پایان یافتن', 'pâyân yâftan', 'enden', 3],
  ['به تعویق انداختن', "be ta'viq andâxtan", 'verschieben', 3],
  ['راه انداختن', 'râh andâxtan', 'in Gang setzen', 3],
  ['کنار آمدن', 'kenâr âmadan', 'zurechtkommen', 3],
  ['پیش آمدن', 'piš âmadan', 'vorkommen, passieren', 3],
];

/* Verben mit Vorsilbe (bar-, dar-, bâz-, farâ-, foru-, vâ-): [Infinitiv, Umschrift, Deutsch, Vorsilbe, Umschrift der Vorsilbe,
   Gegenwartsstamm, Umschrift des Gegenwartsstamms, Niveau]. Geschrieben ohne Leerzeichen (برمی‌گردم), ohne be- im Subjunktiv/Imperativ. */
const PREFIXED_VERBS = [
  ['برگشتن', 'bargaštan', 'zurückkehren', 'بر', 'bar', 'گرد', 'gard', 3],
  ['برخاستن', 'barxâstan', 'aufstehen, sich erheben', 'بر', 'bar', 'خیز', 'xiz', 3],
  ['برداشتن', 'bardâštan', 'aufheben, wegnehmen', 'بر', 'bar', 'دار', 'dâr', 3],
  ['برانگیختن', 'barangixtan', 'hervorrufen', 'بر', 'bar', 'انگیز', 'angiz', 3],
  ['برآمدن', 'barâmadan', 'hervorgehen; aufgehen (Sonne)', 'بر', 'bar', 'آ', 'â', 3],
  ['درآوردن', 'darâvardan', 'herausnehmen; verdienen', 'در', 'dar', 'آور', 'âvar', 3],
  ['درگذشتن', 'dargozaštan', 'versterben', 'در', 'dar', 'گذر', 'gozar', 3],
  ['دریافتن', 'daryâftan', 'erhalten; begreifen', 'در', 'dar', 'یاب', 'yâb', 3],
  ['درگرفتن', 'dargereftan', 'ausbrechen (Feuer, Streit)', 'در', 'dar', 'گیر', 'gir', 3],
  ['بازگشتن', 'bâzgaštan', 'zurückkehren (gehoben)', 'باز', 'bâz', 'گرد', 'gard', 3],
  ['بازداشتن', 'bâzdâštan', 'abhalten; festnehmen', 'باز', 'bâz', 'دار', 'dâr', 3],
  ['فراگرفتن', 'farâgereftan', 'erlernen; umfassen', 'فرا', 'farâ', 'گیر', 'gir', 3],
  ['فرورفتن', 'foruraftan', 'versinken', 'فرو', 'foru', 'رو', 'rav', 3],
  ['واداشتن', 'vâdâštan', 'zwingen, veranlassen', 'وا', 'vâ', 'دار', 'dâr', 3],
];

const PERSONS = ['ich', 'du', 'er/sie', 'wir', 'ihr/Sie', 'sie (Plural)'];
const TENSES = {
  present: 'Präsens',
  progPresent: 'Verlaufsform Präsens (dâram mi-…)',
  past: 'Vergangenheit',
  imperfect: 'Imperfekt (mi- + Vergangenheit)',
  progPast: 'Verlaufsform Vergangenheit (dâštam mi-…)',
  perfect: 'Perfekt',
  pluperfect: 'Plusquamperfekt',
  subjunctive: 'Subjunktiv',
  subjPerfect: 'Subjunktiv Perfekt',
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
const BUD = form('بود', 'bud');   // Vergangenheitsstamm von budan
const startsVowel = tr => /^[aâeiou]/.test(tr);
const endsVowel = tr => /[aâeiou]$/.test(tr);
const each = fn => [0, 1, 2, 3, 4, 5].map(fn);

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
const negate = (stem, neg) => neg ? addPrefix(stem, true) : stem;

/**
 * Konjugiert ein einfaches Verb. Gibt 6 Formen (ich … sie) zurück; null, wo es die Zeit nicht gibt.
 * role: undefined (allein), 'compound' (Teil einer Verbindung) oder 'prefix' (nach Vorsilbe).
 * Ohne be- in Subjunktiv/Imperativ: nach Vorsilbe immer, in Verbindungen mit kardan/šodan.
 */
function conjugateSimple(v, tense, neg, role) {
  const past = form(v.fa.slice(0, -1), v.tr.slice(0, -2));
  const pres = form(v.presFa, v.presTr);
  const isBe = v.tr === 'budan' && role !== 'prefix';
  const isHave = v.tr === 'dâštan' && role !== 'prefix'; // dâram ohne mi-; bar-mi-dâram dagegen mit
  const noBe = role === 'prefix' || (role === 'compound' && (v.tr === 'kardan' || v.tr === 'šodan'));
  const participle = form(past.fa + 'ه', past.tr + 'e');
  const subjStem = s => neg ? addPrefix(s, true) : noBe ? s : addPrefix(s, false);
  switch (tense) {
    case 'present':
      if (isBe) return each(i => neg ? form('نیست' + PAST_END[i][0], 'nist' + PAST_END[i][1]) : form(...HAST[i]));
      if (isHave) return each(i => addEnding(negate(pres, neg), END[i]));
      return each(i => addEnding(addMi(pres, neg), END[i]));
    case 'past':
      return each(i => addEnding(negate(past, neg), PAST_END[i]));
    case 'imperfect':
      if (isBe || isHave) return null; // ungebräuchlich bzw. gleich der Vergangenheit
      return each(i => addEnding(addMi(past, neg), PAST_END[i]));
    case 'perfect': {
      const p = negate(participle, neg);
      return each(i => form(p.fa + PERFECT_AUX[i][0], p.tr + PERFECT_AUX[i][1]));
    }
    case 'pluperfect':
      return each(i => join(negate(participle, neg), addEnding(BUD, PAST_END[i])));
    case 'subjPerfect':
      if (isHave) return null; // gleich dem Subjunktiv (dâšte bâšam)
      return each(i => join(negate(participle, neg), addEnding(BASH, END[i])));
    case 'subjunctive':
      if (isHave) return each(i => join(negate(participle, neg), addEnding(BASH, END[i]))); // dâšte bâšam
      if (isBe) return each(i => addEnding(negate(BASH, neg), END[i]));
      return each(i => addEnding(subjStem(pres), END[i]));
    case 'imperative': {
      if (isHave) return null;
      const stem = isBe ? BASH : pres;
      const sg = form(stem.fa, stem.tr.replace(/av$/, 'o')); // rav → ro (boro), šav → šo
      const pre = s => isBe ? negate(s, neg) : subjStem(s);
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
  const simple = SIMPLE_VERBS.map(([fa, tr, de, presFa, presTr, level]) => ({ id: tr, kind: 'simple', fa, tr, de, presFa, presTr, level }));
  const byTr = new Map(simple.map(v => [v.tr, v]));
  const compound = COMPOUND_VERBS.map(([fa, tr, de, level]) => {
    const light = byTr.get(tr.split(' ').pop());
    if (!light) throw new Error('Unbekanntes Grundverb in ' + tr);
    return { id: tr, kind: 'compound', fa, tr, de, level, light, nonVerbal: form(fa.slice(0, fa.lastIndexOf(' ')), tr.slice(0, tr.lastIndexOf(' '))) };
  });
  const prefixed = PREFIXED_VERBS.map(([fa, tr, de, preFa, preTr, presFa, presTr, level]) => ({
    id: tr, kind: 'prefixed', fa, tr, de, level, prefix: form(preFa, preTr),
    base: { fa: fa.slice(preFa.length), tr: tr.slice(preTr.length), presFa, presTr },
  }));
  return [...simple, ...compound, ...prefixed];
})();

/** Vorsilbe ohne Leerzeichen anfügen: بر + می‌گردم → برمی‌گردم, bar-mi-gardam. */
const withPrefix = (p, f) => form(p.fa + f.fa, p.tr + '-' + f.tr);
const hasNoProgressive = v => ['budan', 'dâštan'].includes((v.light || v).tr) && v.kind !== 'prefixed';

/** Formen eines Verbs in einer Zeit (6 Personen, null wo nicht vorhanden) – oder null, wenn es die Zeit nicht gibt. */
function conjugate(v, tense, neg = false) {
  if (tense === 'progPresent' || tense === 'progPast') {
    // dâram mi-ravam / dâštam mi-raftam – nur bejaht, nicht bei budan/dâštan
    if (neg || hasNoProgressive(v)) return null;
    const have = VERBS.find(x => x.tr === 'dâštan');
    const aux = conjugateSimple(have, tense === 'progPresent' ? 'present' : 'past', false);
    const main = conjugate(v, tense === 'progPresent' ? 'present' : 'imperfect');
    return main && each(i => join(aux[i], main[i]));
  }
  if (v.kind === 'simple') return conjugateSimple(v, tense, neg);
  if (v.kind === 'prefixed') {
    const forms = conjugateSimple(v.base, tense, neg, 'prefix');
    return forms && forms.map(f => f && withPrefix(v.prefix, f));
  }
  const forms = conjugateSimple(v.light, tense, neg, 'compound');
  return forms && forms.map(f => f && join(v.nonVerbal, f));
}

/** Zeiten, die es für ein Verb gibt. */
const tensesFor = v => Object.keys(TENSES).filter(t => conjugate(v, t));

/** Gegenwarts- und Vergangenheitsstamm (einfache Verben und Verben mit Vorsilbe). */
function presentStem(v) {
  if (v.kind === 'simple') return form(v.presFa, v.presTr);
  if (v.kind === 'prefixed') return withPrefix(v.prefix, form(v.base.presFa, v.base.presTr));
  return null;
}
function pastStem(v) {
  if (v.kind === 'simple') return form(v.fa.slice(0, -1), v.tr.slice(0, -2));
  if (v.kind === 'prefixed') return withPrefix(v.prefix, form(v.base.fa.slice(0, -1), v.base.tr.slice(0, -2)));
  return null;
}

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
  if (m && v.kind !== 'prefixed') tr.add(head + 'b' + (m[1] === 'e' ? 'o' : 'e') + m[2]);
  if (v.kind === 'compound' && !neg && ['kardan', 'šodan'].includes(v.light.tr)) {
    if (m) { tr.add(head + m[2]); fa.add(headFa + lastFa.slice(1)); }
    else { tr.add(head + 'be' + last); tr.add(head + 'bo' + last); fa.add(headFa + 'ب' + lastFa); }
  }
  return { tr: [...tr], fa: [...fa] };
}

return { VERBS, TENSES, PERSONS, conjugate, tensesFor, presentStem, pastStem, variants };
})();
if (typeof module !== 'undefined') module.exports = Verbs;
