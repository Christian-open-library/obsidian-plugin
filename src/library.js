// Library: Scripture with its Greek and Hebrew, translations side by side, and one search over the notes and books of the
// vault. Reads notes; never changes them. Plain JavaScript: main.js is these files one after the other.

const { Plugin, ItemView, MarkdownRenderer, Notice, Keymap, Platform, PluginSettingTab, Scope, Setting, Component, SuggestModal, setIcon, htmlToMarkdown, requestUrl, loadPdfJs } = require("obsidian");

const VIEW = EDITION.id;

// ---------------------------------------------------------------- what is searched

// Folders that are never searched, listed or opened here, whatever the settings say.
const PRIVATE = EDITION.never;
const HIDDEN = new Set(PRIVATE.map((f) => f.toLowerCase()));
const isPrivate = (path) => path.normalize("NFC").toLowerCase().split("/").some((x) => HIDDEN.has(x)); // at any depth, in any mix of capitals
const SOURCES = EDITION.folders; // only these folders are searched, with any added in the settings
const FOLDER_SOURCE = new Map(), nameFolders = () => { FOLDER_SOURCE.clear(); for (const s of SOURCES) for (const f of s.folders) FOLDER_SOURCE.set(f, s.id); }; nameFolders();
const ADDED = new Set(); // folders of the vault added in the settings, such as "Projects" or "Projects/Garden"
const PREACHED_IN = new Set(); // folders the reader chose for their sermon notes
const added = (path) => { for (const f of ADDED) if (path.startsWith(`${f}/`)) return true; return false; };
const BIBLE_ROOTS = new Map(); // a folder that holds a Bible, and what is left over in its notes' names
const NOT_READ = new Set(); // notes this plugin keeps itself: the highlights. They are no notes on a passage
function sourceOf(path) {
  if (path[0] === "/") return "books";
  if (isPrivate(path) || NOT_READ.has(path) || (BIBLE_ROOTS.size && inBible(path))) return null;
  const top = path.slice(0, Math.max(0, path.indexOf("/")));
  if (EDITION.everywhere && leftOut(path)) return null;
  const kind = FOLDER_SOURCE.get(top) || (added(path) ? "other" : EDITION.everywhere ? kindOf(path) : null);
  if (kind !== "books" && kind !== "quotes") for (const f of PREACHED_IN) if (path.startsWith(`${f}/`)) return "sermons";
  return kind;
}
// The whole vault is read but for what the reader leaves out, and a folder's name tells what is in it.
const LEFT = new Set();
const PRIVATE_NAME = /(?:^|\/)(?:[^/]*[^/a-z])?(?:privates?|confidentials?|journals?|journaling|diary|diaries|meetings?|counsell?ing|pastoral[ _-]*care|privad[oa]s?|confidencial(?:es)?|reuni[oó]n(?:es)?|consejer[ií]a|(?:cuidado|atenci[oó]n)[ _-]*pastoral)(?![a-z])[^/]*\/|(?:^|\/)(?:mis?[ _-]+)?diarios?(?![a-z])[^/]*\//i; // what is likely to be private is left out until it is added
const privateName = (path) => /(?:^|\/)(?:_?templates?|_?plantillas?|\.trash)\//i.test(path) || PRIVATE_NAME.test(path.replace(/(\p{Ll})(?=\p{Lu})/gu, "$1 ")); // MeetingNotes too
const privateInside = (path) => { const i = path.indexOf("/"); return i > 0 && (privateName(path.slice(i + 1)) || isPrivate(path)); }; // in a folder somebody chose, apart from that folder's own name
// The nearest folder with a choice of its own decides: added or left out. Below an added one, the names count again.
const leftOut = (path) => {
  let out = "", in_ = "";
  for (const f of LEFT) if (f.length > out.length && path.startsWith(`${f}/`)) out = f;
  for (const f of ADDED) if (f.length > in_.length && path.startsWith(`${f}/`)) in_ = f;
  return !!out && out.length >= in_.length ? true : privateName(in_ ? path.slice(in_.length + 1) : path);
};
const KIND = new Map();
function kindOf(path) {
  const dir = path.slice(0, path.lastIndexOf("/") + 1);
  if (!KIND.has(dir)) KIND.set(dir, /sermon|preach|homil|teaching|devotional|pr[eé]dica|ense[ñn]anza|devocional/i.test(dir) ? "sermons" : /quot|illustration|ilustraci|(?:^|[ /_-])citas?(?![a-z])/i.test(dir) ? "quotes" : /bible stud|study notes|class|lecture|course|seminar|estudios? b[ií]blic|apuntes|(?:clases?|cursos?)(?![a-z])/i.test(dir) ? "study" : /book|commentar|librar|theolog|patrist|church father|puritan|resource|reference|creed|confession|catechis|libros?(?![a-z])|comentari|bibliotec|teolog|patr[ií]stic|padres de la iglesia|recursos|referencia|credos?(?![a-z])|confesi[oó]n|catecismo/i.test(dir) ? "books" : "other");
  return KIND.get(dir);
}

// Files the Library can read. Another kind needs an ending here and a way to its text in Library.read().
const READABLE = /\.(?:md|markdown|txt)$/i, NAMED = /\.(?:md|markdown|txt|pdf)$/i;

const BIBLES = [
  { id: "prime", name: "Berean Standard Bible", tag: "BSB" },
  { id: "kjv", name: "King James Version", tag: "KJV" },
  { id: "bsb", name: "Berean Standard Bible", tag: "BSB" },
  { id: "asv", name: "American Standard Version 1901", tag: "ASV" },
  { id: "ylt", name: "Young's Literal Translation", tag: "YLT" },
  { id: "geneva", name: "Geneva Bible 1599", tag: "Geneva" },
  { id: "webster", name: "Webster Bible 1833", tag: "Webster" },
  { id: "darby", name: "Darby Bible 1889", tag: "Darby" },
  { id: "douay", name: "Douay-Rheims Bible", tag: "Douay" },
  { id: "valera", name: "Reina-Valera 1909", tag: "RV1909", lang: "es" },
  { id: "nbv", name: "Biblica® Open Nueva Biblia Viva 2008", tag: "NBV", lang: "es", joined: true },
  { id: "vulgate", name: _t("Latin Vulgate"), tag: _t("library|Vulgate") },
  { id: "orig", name: _t("Greek and Hebrew"), tag: _t("Greek"), orig: true },
  { id: "inter", name: _t("Interlinear"), tag: _t("Interlinear"), orig: true },
];
const ALL_BIBLES = [...BIBLES], BIBLE = new Map(), BIBLE_ALIAS = new Map();
const SET = new Set(["bsb", "kjv", "asv", "nbv"]); // the free Bibles that come with their paragraphs and headings
const LINKED = new Set(["bsb", "ylt"]);
const HOME = ALL_BIBLES[0], { name: HOME_NAME, tag: HOME_TAG } = HOME; // the Bible a passage opens in, and the one whose verses are counted
// The Berean Standard Bible is that one, under a name of its own here, so its second place on the list is taken off.
function oneBsb() {
  if (!BIBLE.has("bsb")) return;
  const { name, tag } = BIBLE.get("bsb");
  Object.assign(HOME, { name, tag, file: "bsb" });
  BIBLES.splice(BIBLES.findIndex((b) => b.id === "bsb"), 1);
  BIBLE.delete("bsb");
  for (const a of ["bsb", "berean"]) BIBLE_ALIAS.set(a, "prime");
  BIBLE_ALIAS.delete("prime");
}
// Every version on the list again, before the ones that aren't here are taken off.
// For someone who reads the plugin in Spanish, the words beside a reference come from a Bible in Spanish, when one is here.
const spanishBible = (first = []) => (LANG === "es" && [...first, ...BIBLES.map((b) => b.id)].find((id) => BIBLE.get(id)?.lang === "es" && !BIBLE.get(id).net)) || "";
function allBibles() {
  BIBLES.splice(0, BIBLES.length, ...ALL_BIBLES);
  Object.assign(HOME, { name: HOME_NAME, tag: HOME_TAG, file: "" });
  BIBLE.clear(); BIBLE_ALIAS.clear();
  for (const b of ALL_BIBLES) { BIBLE.set(b.id, b); BIBLE_ALIAS.set(b.id, b.id); }
  for (const [k, v] of [["gnv", "geneva"], ["berean", "bsb"], ["greek", "orig"], ["hebrew", "orig"], ["interlinear", "inter"], ["dra", "douay"], ["dr", "douay"], ["rheims", "douay"], ["latin", "vulgate"], ["latina", "vulgate"], ["vulgata", "vulgate"], ["ginebra", "geneva"], ["griego", "orig"], ["hebreo", "orig"], ["interlineal", "inter"], ["dby", "darby"], ["rv1909", "valera"], ["rvr1909", "valera"], ["reina-valera", "valera"], ["spanish", "valera"], ["onbv", "nbv"]]) BIBLE_ALIAS.set(k, v);
}
allBibles();
// Takes a version off every list when its text isn't on this computer.
function without(id) { BIBLES.splice(BIBLES.findIndex((b) => b.id === id), 1); BIBLE.delete(id); for (const [k, v] of BIBLE_ALIAS) if (v === id) BIBLE_ALIAS.delete(k); }
// In a Bible marked `joined` some verses stand together ("11–12"): the words are at the first of them, and the others are empty.
// The first and the last of the verses that stand with this one. In every other Bible that is the verse itself.
function together(verses, v) {
  let a = v, z = v;
  if (verses?.joined && v > 0 && v <= verses.length) { while (a > 1 && !verses[a - 1]) a--; while (z < verses.length && !verses[z]) z++; }
  return [a, z];
}
const verseNumbers = (a, z) => (z > a ? `${a}–${z}` : String(a));
const compared = () => ["prime", "kjv", "bsb", "asv"].filter((b) => BIBLE.has(b)).slice(0, 3);

// ---------------------------------------------------------------- Bible books

const BOOKS = [
  ["Genesis", "gen ge gn", 50], ["Exodus", "exod exo ex", 40], ["Leviticus", "lev le lv", 27],
  ["Numbers", "num nu nm", 36], ["Deuteronomy", "deut dt de", 34], ["Joshua", "josh jos", 24],
  ["Judges", "judg jdg jg", 21], ["Ruth", "rth ru", 4], ["1 Samuel", "1sam 1sa 1sm", 31],
  ["2 Samuel", "2sam 2sa 2sm", 24], ["1 Kings", "1kgs 1ki 1kg", 22], ["2 Kings", "2kgs 2ki 2kg", 25],
  ["1 Chronicles", "1chr 1ch 1chron", 29], ["2 Chronicles", "2chr 2ch 2chron", 36], ["Ezra", "ezr", 10],
  ["Nehemiah", "neh ne", 13], ["Esther", "esth est", 10], ["Job", "jb", 42], ["Psalm", "ps psa pss psalms", 150],
  ["Proverbs", "prov prv pr", 31], ["Ecclesiastes", "eccl eccles ecc ec", 12],
  ["Song of Solomon", "song sos ss", 8], ["Isaiah", "isa is", 66], ["Jeremiah", "jer je", 52],
  ["Lamentations", "lam la", 5], ["Ezekiel", "ezek eze ezk", 48], ["Daniel", "dan da dn", 12],
  ["Hosea", "hos ho", 14], ["Joel", "jl", 3], ["Amos", "am", 9], ["Obadiah", "obad ob", 1],
  ["Jonah", "jon jnh", 4], ["Micah", "mic mi", 7], ["Nahum", "nah na", 3], ["Habakkuk", "hab hb", 3],
  ["Zephaniah", "zeph zep", 3], ["Haggai", "hag hg", 2], ["Zechariah", "zech zec", 14],
  ["Malachi", "mal ml", 4], ["Matthew", "matt mat mt", 28], ["Mark", "mrk mk mr", 16], ["Luke", "luk lk lu", 24],
  ["John", "jhn joh jn", 21], ["Acts", "act ac", 28], ["Romans", "rom ro rm", 16],
  ["1 Corinthians", "1cor 1co", 16], ["2 Corinthians", "2cor 2co", 13], ["Galatians", "gal ga", 6],
  ["Ephesians", "eph", 6], ["Philippians", "phil php pp", 4], ["Colossians", "col", 4],
  ["1 Thessalonians", "1thess 1th 1thes", 5], ["2 Thessalonians", "2thess 2th 2thes", 3],
  ["1 Timothy", "1tim 1ti 1tm", 6], ["2 Timothy", "2tim 2ti 2tm", 4], ["Titus", "tit ti", 3],
  ["Philemon", "phlm phm philem", 1], ["Hebrews", "heb", 13], ["James", "jas jam jm", 5],
  ["1 Peter", "1pet 1pe 1pt", 5], ["2 Peter", "2pet 2pe 2pt", 3], ["1 John", "1jn 1jo 1joh", 5],
  ["2 John", "2jn 2jo", 1], ["3 John", "3jn 3jo", 1], ["Jude", "jud jd", 1], ["Revelation", "rev re rv revelations", 22],
];
const SECTIONS = [
  [_t("Law"), 0, 4], [_t("History"), 5, 16], [_t("Wisdom and poetry"), 17, 21], [_t("Prophets"), 22, 38],
  [_t("Gospels and Acts"), 39, 43], [_t("Letters of Paul"), 44, 56], [_t("Other letters"), 57, 64], [_t("Prophecy"), 65, 65],
];
const bookName = (b) => (LANG === "es" ? ES_BOOKS[b] : BOOKS[b][0]), enName = (b) => BOOKS[b][0]; // enName is for what other programs read, and the library
const wholeBook = (b) => (LANG === "es" && b === 18 ? "Salmos" : bookName(b)); // one of them is a Salmo, the book is Salmos
const oneChapter = (b) => BOOKS[b][2] === 1;

const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const ALIAS = new Map();
BOOKS.forEach(([name, short], i) => [squash(name), ...short.split(" ")].forEach((a) => ALIAS.set(a, i)));
ALIAS.set("songofsongs", 21);
// The three letters of USFM that are in no other list: people name the notes of a Bible by them, and write "JOL 2:28". The
// library's own books aren't read with them, because "nam" is also a Latin word.
const USFM_ONLY = { deu: 4, rut: 7, pro: 19, sng: 21, jol: 28, amo: 29, oba: 30, nam: 33 }, ALSO_WORDS = new Set(["rut", "pro", "amo", "nam"]); // those count in a text only with a capital and a verse: not "iPhone Pro 16"
for (const [a, i] of Object.entries(USFM_ONLY)) ALIAS.set(a, i);

// The books in Spanish: the names, then the short forms, which count only as they stand here. An English name or short form goes first.
const SPANISH = new Map(), SPANISH_NAME = new Set();
`genesis gn|exodo ex|levitico lv|numeros nm|deuteronomio dt|josue jos|jueces jue juec|rut rt|1samuel 1s|2samuel 2s|1reyes 1r 1re 1rey|2reyes 2r 2re 2rey|1cronicas 1cr 1cro 1cron|2cronicas 2cr 2cro 2cron
esdras esd|nehemias neh|ester est|job jb|salmos salmo sal slm|proverbios prov pr|eclesiastes ecl ecles qohelet|cantares cantar cantardeloscantares cantardecantares cantardesalomon cnt cant ct|isaias is|jeremias jer jr|lamentaciones lamentacionesdejeremias lam lm
ezequiel ez ezeq|daniel dn|oseas os|joel jl|amos am|abdias abd|jonas jon|miqueas mi miq mq|nahum nah|habacuc hab|sofonias sof sf|hageo ageo hag ag|zacarias zac za|malaquias mal ml
mateo mt|marcos mr mc marc|lucas lc luc|juan jn|hechos hechosdelosapostoles hch hech hec|romanos rom ro|1corintios 1co|2corintios 2co|galatas gal ga|efesios ef efe|filipenses fil flp filip|colosenses col
1tesalonicenses 1ts 1tes|2tesalonicenses 2ts 2tes|1timoteo 1ti|2timoteo 2ti|tito tit tt|filemon flm filem|hebreos heb he|santiago stg sant st|1pedro 1p 1ped|2pedro 2p 2ped|1juan 1jn|2juan 2jn|3juan 3jn|judas jud
apocalipsis ap apoc apocalipsisdejuan apocalipsisdesanjuan`.split(/[|\n]/).forEach((x, i) => x.split(" ").forEach((a, n) => { SPANISH.set(a, i); if (!n) SPANISH_NAME.add(a); }));
for (const a of ["salmo", "cantar", "cantardeloscantares", "ageo", "hechosdelosapostoles"]) SPANISH_NAME.add(a);
// Letters without their accents, and "1ª" as "1".
const unaccented = (s) => (/[^\x00-\x7f]/.test(s) ? s.normalize("NFD").replace(/[\u0300-\u036fªº°]/g, "") : s);
// "Primera carta de San Pablo a los Corintios" is 1corintios, and "Evangelio según San Juan" juan.
const SPANISH_NTH = { i: 1, ii: 2, iii: 3, primer: 1, primero: 1, primera: 1, segundo: 2, segunda: 2, tercer: 3, tercera: 3, "1a": 1, "2a": 2, "3a": 3, "1ra": 1, "2da": 2, "3ra": 3, "1o": 1, "2o": 2 };
const BEFORE_NAME = /^(?:el|la|los|las|de|del|a|al|s|san|pablo|santo|apostol|evangelio|libro|carta|epistola|profeta|segun)$/;
function spanishKey(s) {
  const w = unaccented(s).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean), skip = () => { while (w.length > 1 && BEFORE_NAME.test(w[0])) w.shift(); };
  skip();
  const n = w.length > 1 && (SPANISH_NTH[w[0]] || (/^[123]$/.test(w[0]) && w[0]));
  if (n) { w.shift(); skip(); }
  return `${n || ""}${w.join("")}`;
}

function findBook(s) {
  s = unaccented(s);
  const key = squash(s).replace(/^(iii|ii|i)(?=(sam|kin|kg|chr|cor|the|tim|pet|joh|jn))/, (m) => String(m.length));
  if (ALIAS.has(key)) return ALIAS.get(key);
  const es = SPANISH.get(spanishKey(s));
  if (es !== undefined) return es;
  if (key.replace(/^\d/, "").length < 3) return -1;
  return BOOKS.findIndex(([name]) => squash(name).startsWith(key));
}

function parseRef(q) {
  q = unaccented(String(q).slice(0, 400)).replace(/\s+/g, " ");
  if (q.length > 80) return null; // no passage is that long, and a page full of letters must not be tried letter by letter
  const m = /^\s*((?:[1-3]|i{1,3}\s)?\s*[a-z][a-z .]*?)\.?\s*(?:(\d+)(?:\s*[:.\s]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?)?\s*$/i.exec(q);
  if (!m) return null;
  const book = findBook(m[1]);
  if (book < 0) return null;
  // A bare word is a reference only when it is the book's whole name.
  if (!m[2]) return squash(m[1]) === squash(enName(book)) || /^psalms$/i.test(m[1].trim()) || SPANISH_NAME.has(spanishKey(m[1])) ? { book, chapter: 1, from: 0, to: 0, bare: true } : null;
  let chapter = +m[2], from = m[3] ? +m[3] : 0, to = m[4] ? +m[4] : from;
  if (!from && oneChapter(book) && chapter > 1) { from = to = chapter; chapter = 1; }
  if (chapter < 1 || chapter > BOOKS[book][2]) return null;
  return { book, chapter, from, to: Math.max(from, to) };
}

const refText = (r, name = bookName) => `${name(r.book)} ${r.chapter}${r.from ? `:${r.from}${r.to > r.from ? `–${r.to}` : ""}` : ""}`;

// ---------------------------------------------------------------- word index

// Letters with accents fold to plain ones, so "Teresa of Avila" finds "Ávila".
const FOLD = new Uint8Array(0x180 - 0xc0);
for (let i = 0; i < FOLD.length; i++) {
  const c = String.fromCharCode(i + 0xc0).normalize("NFD").toLowerCase().charCodeAt(0);
  FOLD[i] = c >= 97 && c <= 122 ? c : 0;
}
FOLD[0x17f - 0xc0] = 115; // long s

const SEED = 0x811c9dc5, PRIME = 16777619, PREFIX = 0x5bd1e995;
// Greek, Hebrew, Russian and the other alphabets up to U+1FFF: 0 is not a letter, 1 a mark over or under one, and the rest
// the plain small letter it is searched as.
const MARKS_UP = /\p{M}/u, OTHER = new Uint16Array(0x2000 - 0x300);
for (let i = 0; i < OTHER.length; i++) {
  const s = String.fromCharCode(i + 0x300);
  if (MARKS_UP.test(s)) OTHER[i] = 1;
  else if (/\p{L}/u.test(s)) { const c = s.normalize("NFD").toLowerCase().replace(/ς/g, "σ").charCodeAt(0); OTHER[i] = c >= 0x370 && c < 0x2000 ? c : 0; }
}
const otherRuns = (test) => { let out = "", from = -1; for (let i = 0; i <= OTHER.length; i++) { const on = i < OTHER.length && test(OTHER[i]); if (on && from < 0) from = i; if (!on && from >= 0) { out += `${String.fromCharCode(from + 0x300)}-${String.fromCharCode(i + 0x2ff)}`; from = -1; } } return out; };
const OTHERS = otherRuns((x) => x > 1), DOTS = otherRuns((x) => x === 1);

function hashWord(w) {
  let x = SEED;
  for (let i = 0; i < w.length; i++) x = Math.imul(x ^ w.charCodeAt(i), PRIME);
  return x >>> 0;
}
const hashPrefix = (w) => (hashWord(w.slice(0, 4)) ^ PREFIX) >>> 0;

const BOOK_WORDS = new Map();
{
  const put = (word, num, idx) => {
    const k = hashWord(word), e = BOOK_WORDS.get(k) || { plain: -1, num: [-1, -1, -1, -1] };
    if (num) e.num[num] = idx; else e.plain = idx;
    BOOK_WORDS.set(k, e);
  };
  BOOKS.forEach(([name, short], i) => {
    for (const a of [name.toLowerCase(), ...short.split(" ")]) {
      const m = /^([1-3]) ?([a-z]+)$/.exec(a);
      if (m) { put(m[2], +m[1], i); put(m[1] + m[2], 0, i); }
      else if (a === "song of solomon") { put("solomon", 0, i); put("songs", 0, i); }
      else put(a, 0, i);
    }
  });
  for (const [a, i] of Object.entries(USFM_ONLY)) { put(a, 0, i); BOOK_WORDS.get(hashWord(a)).unsure = ALSO_WORDS.has(a); }
  // In Spanish, notes name the books in Spanish too. A short form that is already another's stays with that one.
  if (LANG === "es") for (const [a, i] of SPANISH) {
    const m = /^([1-3])([a-z]+)$/.exec(a), e = (w) => BOOK_WORDS.get(hashWord(w));
    if (m && !(e(m[2])?.num[m[1]] >= 0)) put(m[2], +m[1], i);
    if (!(e(a)?.plain >= 0)) put(a, 0, i);
  }
}
const ORDINAL = { 1: 1, 2: 2, 3: 3, i: 1, ii: 2, iii: 3, first: 1, second: 2, third: 3, ...(LANG === "es" ? { primera: 1, segunda: 2, tercera: 3 } : null) };
const ES_BEFORE = /(primera|segunda|tercera)\s+(?:(?:carta|ep[ií]stola)\s+)?(?:de|a)\s+(?:(?:san\s+)?(?:pablo|pedro|juan)\s+a\s+)?(?:los\s+|san\s+)?$/i; // "Primera de Corintios 13"
const ROMAN = { i: 1, v: 5, x: 10, l: 50, c: 100 };
function roman(s) {
  let n = 0;
  s = s.toLowerCase();
  for (let i = 0; i < s.length; i++) n += ROMAN[s[i]] < (ROMAN[s[i + 1]] || 0) ? -ROMAN[s[i]] : ROMAN[s[i]];
  return n;
}
const CV = /\.?[\s#]{1,3}(\d{1,3}|[ivxlc]{1,7})(?:\s?[:.#]\s?(\d{1,3})[a-c]?(?:\s?[-–—]\s?(\d{1,3})(?!\s?:))?)?(?![A-Za-z0-9])/iy;
const CV_FILE = /\.?\s(\d{1,3})(?:\s?[:.\-]\s?(\d{1,3})\s?[-–]\s?(\d{1,3})|\s?[:.]\s?(\d{1,3}))?(?![A-Za-z0-9])/iy;

function readRef(hit, text, s, e, ps, pe, inName) {
  let book = hit.plain;
  if (s - pe <= 2 && pe > 0) {
    const n = ORDINAL[text.slice(ps, pe).toLowerCase()];
    if (n && hit.num[n] >= 0) book = hit.num[n];
    else if (LANG === "es" && hit.num.some((x) => x >= 0)) { const m = ES_BEFORE.exec(text.slice(Math.max(0, s - 50), s)), k = m && ORDINAL[m[1].toLowerCase()]; if (k && hit.num[k] >= 0) book = hit.num[k]; }
  }
  if (book < 0) return null;
  const re = inName ? CV_FILE : CV;
  re.lastIndex = e;
  const m = re.exec(text);
  if (!m) return null;
  const first = text.charCodeAt(s), capital = first < 97 || inName;
  const digits = m[1].charCodeAt(0) < 58;
  let c = digits ? +m[1] : roman(m[1]), v = +(m[2] || m[4] || 0), to = +(m[3] || v);
  if (!v && (!capital || !digits || e - s < 3)) return null; // "mark 3", "John I went"
  if (hit.unsure && !inName && (!v || !capital)) return null;
  if (v && e - s < 3 && !capital) return null;
  if (!v && oneChapter(book) && c > 1) { v = to = c; c = 1; }
  if (c < 1 || c > BOOKS[book][2] || v > 176) return null;
  if (to < v || to > 176) to = v;
  return { book, c, v, to, at: s, end: re.lastIndex };
}
const code = (b, c, v) => (b * 1000 + c) * 1000 + v;

// Walks a text once. onWord gets each word's hash and length; onRef each Scripture reference.
function walk(text, onWord, onRef, inName) {
  let x = SEED, start = -1, pre = 0, ps = 0, pe = 0, k = 0; // k: letters so far, without the marks
  const n = text.length;
  for (let i = 0; i <= n; i++) {
    let c = i < n ? text.charCodeAt(i) : 32;
    if (c >= 65 && c <= 90) c += 32;
    else if (c >= 0xc0 && c < 0x180) c = FOLD[c - 0xc0];
    else if (c >= 0x300 && c < 0x2000) { c = OTHER[c - 0x300]; if (c === 1 && start >= 0) continue; }
    if ((c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c >= 0x370 && c < 0x2000) {
      if (start < 0) { start = i; x = SEED; k = 0; }
      x = Math.imul(x ^ c, PRIME);
      if (++k === 4) pre = x;
    } else if (start >= 0) {
      const u = x >>> 0;
      if (onWord) onWord(u, k, pre);
      const hit = BOOK_WORDS.get(u);
      if (hit) {
        const r = readRef(hit, text, start, i, ps, pe, inName);
        if (r) onRef(r);
      }
      ps = start; pe = i; start = -1;
    }
  }
}

function refCodes(set, r) {
  if (!r.v) set.add(code(r.book, r.c, 0));
  else for (let v = r.v; v <= r.to; v++) set.add(code(r.book, r.c, v));
}

const bodyStart = (text) => {
  if (!/^---\r?\n/.test(text)) return 0;
  const i = text.indexOf("\n---", 4);
  return i < 0 ? 0 : text.indexOf("\n", i + 4) + 1 || text.length;
};

// Which books of the Bible a title is about: "A Commentary on the Epistle to the Romans".
const NTH = { 1: "1|I|First", 2: "2|II|Second", 3: "3|III|Third" };
const NAMESAKES = new Set(["Numbers", "Joshua", "Judges", "Ruth", "Ezra", "Esther", "Job", "Daniel", "Joel", "Amos", "Micah", "Matthew", "Mark", "Luke", "John", "Acts", "Titus", "James"]);
const TITLES = BOOKS.map(([name]) => {
  const m = /^([1-3]) (.+)$/.exec(name);
  if (m) return new RegExp(`\\b(?:${NTH[m[1]]})\\b(?: and (?:2|II|Second))?[^\\d:;]{0,45}?\\b${m[2]}\\b`);
  if (name === "Psalm") return /\bPsal(?:ms?|ter)\b/;
  if (name === "Song of Solomon") return /\b(?:Song of (?:Solomon|Songs)\b|Cantic\w*)/; // one group: more is put after it
  return new RegExp(`\\b${name}\\b(?! [A-Z][a-z])`);
});
// The same for a title in Spanish: "Comentario a la Primera Carta a los Corintios".
const ES_NTH = { 1: "1|I|Primera", 2: "2|II|Segunda", 3: "3|III|Tercera" };
const ES_TITLES = ES_BOOKS.map((name) => {
  const bare = unaccented(name), m = /^([1-3]) (.+)$/.exec(bare);
  if (m) return new RegExp(`\\b(?:${ES_NTH[m[1]]})\\b(?:,? (?:y )?(?:2|II|Segunda))?[^\\d:;]{0,45}?\\b${m[2]}\\b`, "i");
  return name === "Salmo" ? /\bSalmos?\b|\bSalterio\b/i : name === "Cantares" ? /\bCantar(?:es)?\b/ : new RegExp(`\\b${bare}\\b(?! [A-Z][a-z])`);
});
const ES_PEOPLE = /^(?:Números|Josué|Jueces|Rut|Esdras|Nehemías|Ester|Job|Isaías|Jeremías|Ezequiel|Daniel|Oseas|Joel|Amós|Jonás|Miqueas|Zacarías|Malaquías|Mateo|Marcos|Lucas|Juan|Hechos|Romanos|Tito|Santiago|Judas)$/, ES_ABOUT = /evangelio|epistola|carta|comentario|exposicion|sermon|estudio|libro de|mensaje de|profeta/i;
const ABOUT = /gospel|epistle|commentary|exposit|homilet|sermons? (?:up)?on|lectures|studies|book of|message of/i;
const VOLUME = /\b((?:[1-3] )?[A-Z][a-z]+) ?(?:to|through|[-–—]) ?((?:[1-3] )?[A-Z][a-z]+)\b/g; // "Volume 3 (Matthew to John)"
const bookNamed = (s) => BOOKS.findIndex(([name]) => name === s || (name === "Psalm" && s === "Psalms"));
function titleBooks(title) {
  const out = new Set();
  title = title.replace(/\b(?:vol(?:ume|s?\.)?|part|book|no\.) ?\d+/gi, "");
  for (const m of title.matchAll(VOLUME)) { const a = bookNamed(m[1]), b = bookNamed(m[2]); if (a >= 0) for (let i = a; i <= b; i++) out.add(i); }
  BOOKS.forEach(([name], b) => { if (TITLES[b].test(title) && (!NAMESAKES.has(name) || ABOUT.test(title) || new RegExp(`${name} \\d`).test(title))) out.add(b); });
  if (LANG === "es") { const t = unaccented(title); ES_TITLES.forEach((re, b) => { if (re.test(t) && (!ES_PEOPLE.test(ES_BOOKS[b]) || ES_ABOUT.test(t) || new RegExp(`${unaccented(ES_BOOKS[b])} \\d`, "i").test(t))) out.add(b); }); }
  for (const b of [61, 62, 63]) if (out.has(b) && !/gospel|evangelio/i.test(title)) out.delete(42); // "First John" is not John
  return out;
}

// What a note says it is about, by its name and its "scripture" and "book" fields: chapters, or whole books of the Bible.
function subjectOf(name, fm, rec) {
  const chapters = [], list = (x) => (Array.isArray(x) ? x : x ? [x] : []).map(String), books = titleBooks(ownTitle(name));
  const add = (book, from, to) => { if (book >= 0 && from >= 1 && to >= from && to <= BOOKS[book][2]) chapters.push({ book, from, to }); };
  for (const s of list(fm?.scripture).flatMap((x) => x.split(/[;,](?=\s*(?:[1-3]\s*)?[a-z])/i))) {
    const over = /^\s*(.*[a-z])\.?\s+(\d+)(:\d+)?\s*[-–—]\s*(\d+)(:\d+)?\s*$/i.exec(s), r = parseRef(s);
    if (over && (over[5] || !over[3])) add(findBook(over[1]), +over[2], +over[4]); // Luke 17:20-18:8, or Luke 1-3
    else if (r && !r.bare) add(r.book, r.chapter, r.chapter);
  }
  for (const s of list(fm?.book)) { const r = parseRef(s.replace(/-/g, " ")); if (r) books.add(r.book); }
  // Class notes on several books, or with a date in the name ("Genesis to Joshua 9-4-14"), have no chapter in the name.
  if (chapters.length || books.size > 1 || /\b\d{1,2}-\d{1,2}-\d{2,4}\b/.test(name)) return { chapters, books };
  walk(name, null, (r) => add(r.book, r.c, r.c), true);
  // A file name can't hold a colon, so "Luke 151-32" is Luke 15:1-32. When it could be cut two ways, the text decides.
  for (const m of chapters.length ? [] : name.matchAll(/\b((?:[1-3] )?[A-Z][a-z]+)\.? (\d{2,5})(?:-(\d{1,3}))?(?![-\d])/g)) {
    const book = findBook(m[1]);
    let best = null;
    for (let i = 1; book >= 0 && i < m[2].length; i++) {
      const c = +m[2].slice(0, i), v = +m[2].slice(i);
      if (m[2][i] === "0" || c < 1 || c > BOOKS[book][2] || (m[3] && +m[3] < v)) continue;
      const n = lowerBound(rec.r, code(book, c, 999) + 1) - lowerBound(rec.r, code(book, c, 0));
      if (!best || n > best.n) best = { c, n };
    }
    if (best) add(book, best.c, best.c);
  }
  return { chapters, books };
}

// Whether a file calls itself a commentary, by its name or by the folder it stands in, and whether it is on the whole Bible.
const COMMENTS = /\bcommentar(?:y|ies)\b|\bcomentarios?\b|\bexposit(?:ion|ions|ory)\b|\bexpound\w*|\bexpositor'?s?\b|\bexegetical handbook\b|\bgnomon\b|\bannotations?\b|\bverse[- ]by[- ]verse\b|\bhomilies\b|\b(?:notes|lectures|sermons) (?:up)?on\b/i, ON_ALL = /\b(?:whole|holy|entire|complete|study) bible\b|\bbible (?:commentary|notes)\b|\b(?:commentary|notes) on the bible\b|\b(?:old|new) testaments?\b/i;
const REVIEW = /\breviews?\b|\breseña\b/i, PAPERS = /\b(?:articles?|papers?|essays?|journals?|magazines?|clippings?|reviews?|blogs?|posts?|web ?clips?|read ?later|art[ií]culos?)\b/i; // a folder of these holds no books
// "Romans", "Notes on the Gospel of John" or "Romans, week 3" has nothing in its name but the book of the Bible. "The Word in the Gospel of John" has.
const PLAIN_NAME = /\b(?:the|a|an|my|our|on|in|of|to|for|by|from|and|book|books|gospel|epistles?|letters?|according|saint|st|apostle|paul|bible|study|studies|notes?|class|lectures?|lessons?|week|part|vol|volume|chapters?|overview|outline|introduction|intro|message|reading|commentary|exposition|prophet|prophecy|psalms?|first|second|third|i{1,3}|el|la|los|las|de|del|al|en|sobre|para|por|mis?|libros?|evangelio|cartas?|epistolas?|segun|san|santiago|apostol|pablo|biblia|estudios?|notas?|clases?|lecciones|leccion|semana|parte|tomo|volumen|capitulos?|introduccion|bosquejo|mensaje|lectura|comentario|profeta|salmos?|primera?|segunda?|tercera?|\d+)\b/g;
const onlyNames = (title, b) => ![enName(b), ES_BOOKS[b]].reduce((t, n) => t.replace(new RegExp(`\\b${plain(n).replace(/^\d /, "")}\\b`, "g"), " "), plain(title)).replace(PLAIN_NAME, " ").trim();

// The chapters a text goes through, one passage after another, as a commentary does: headings that name their passage, or
// numbered chapters and verses. Three headings in one book of the Bible are enough. Lines without a heading's mark, which may
// be no more than the reference under a quotation, count when there are six. Either way they stand in the Bible's own order
// and seldom skip a chapter: an article with a part on John 1, one on John 10 and one on John 17 goes through nothing.
function goneThrough(refs) {
  const by = new Map(), out = new Set(), add = (b, l) => { for (const x of l) for (let c = x.c; c <= x.c2; c++) out.add(code(b, c, 0)); };
  for (const r of refs) {
    if (r.sign?.list) continue;
    const l = by.get(r.book) || by.set(r.book, []).get(r.book), at = r.c * 1000 + r.v;
    if (l[l.length - 1]?.at !== at) l.push({ at, c: r.c, c2: Math.max(r.c, r.sign?.c2 || 0), head: !!r.sign?.head });
  }
  const rest = [];
  let books = 0;
  for (const [b, l] of by) {
    const steps = l.slice(1), next = steps.filter((x, i) => x.at > l[i].at && x.c <= l[i].c2 + 1).length;
    if ((l.filter((x) => x.head).length >= 3 || l.length >= 6) && next >= steps.length * 0.75) { books++; add(b, l); } else rest.push([b, l.filter((x) => x.head)]);
  }
  if (books > 1) for (const [b, l] of rest) add(b, l); // in a work on many books, a letter of one chapter has a heading or two
  return out;
}

// Which books of the Bible a book is about: its "bible:" property if it has one, or else its title.
const WHOLE = /^(?:(?:the )?(?:whole |holy )?bible|(?:the )?(?:old|new) testament)$/i;
function booksIn(title, text) {
  const m = /^bible:[ \t]*(.*(?:\r?\n[ \t]*-[ \t].*)*)/m.exec(text.slice(0, bodyStart(text)));
  const said = m ? m[1].split(/[\n,[\]]/).map((x) => x.replace(/^\s*-\s|["']/g, "").trim()).filter((x) => x && !WHOLE.test(x)) : [];
  const out = new Set(said.map((x) => ALIAS.get(squash(x)) ?? (LANG === "es" ? findBook(x) : -1)).filter((x) => x >= 0));
  return out.size ? out : titleBooks(title);
}

// A line that says which passage the text below it is on: "Romans 5:12–21", "(27:1–31:55)", "The Servant (49:1–50:11)", "Chapters 32–37".
// "Not right after one of these", which patterns can't say for themselves on an iPad or iPhone before iOS 16.4: one such
// pattern anywhere would keep the whole plugin from opening there. Every match of re, but for those that stand right after `not`.
function* notAfter(not, re, text) {
  const x = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
  for (let m; (m = x.exec(text)); ) { if (m.index && not.test(text.slice(Math.max(0, m.index - 2), m.index))) x.lastIndex = m.index + 1; else yield m; }
}
const ROMANS = /^c{0,1}(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})$/i; // not "XXXVL", a misread one
const ENDS = /[\dIVXLC][a-d]?[\s*_)\].,;:]*$/;
const PASSAGE = /(?:(chap(?:ters?|s?\.)|psalms?)\s*)?(\d{1,3}|[IVXLC]{1,7}(?=[.:,\s]|$))(?:\s?([:.,])\s?(\d{1,3})[a-d]?)?(?:\s?[-–—]+\s?(?:chap(?:ters?|s?\.)\s*)?(?:(\d{1,3})\s?[:.]\s?)?(\d{1,3})[a-d]?)?((?:, ?\d{1,3}[a-d]?(?:[-–]\d{1,3})?)*)$/i;
const FIRST = { i: 1, ii: 2, iii: 3, first: 1, second: 2, third: 3 };
function endsInBook(s) {
  const w = (LANG === "es" ? unaccented(s) : s).replace(/[\s:.,]+$/, "").split(/[\s([—–]+/);
  for (const k of [3, 2, 1]) {
    const x = w.slice(-k);
    if (x.length < k || !/^[A-Z1-3]/.test(x[0]) || !x.every((y) => /^[\w.]+$/.test(y))) continue;
    if (k > 1 && FIRST[x[0].toLowerCase()]) x[0] = String(FIRST[x[0].toLowerCase()]);
    const key = squash(x.join("")), b = key.length > 2 ? ALIAS.get(key) ?? (LANG === "es" ? SPANISH.get(key) : undefined) : undefined;
    if (b !== undefined) return { book: b, alone: w.filter(Boolean).length === k };
  }
  return null;
}
function labels(on, text, from) {
  const out = [], own = on.size === 1 ? [...on][0] : -1;
  for (let at = from, stop; at < text.length; at = stop + 1) {
    stop = text.indexOf("\n", at);
    if (stop < 0) stop = text.length;
    const head = text[at] === "#";
    if (stop - at < 3 || stop - at > (head ? 200 : 90)) continue;
    const line = text.slice(at, stop);
    if (!ENDS.test(line) || line.startsWith("[^") || (line.startsWith("# ") && !text.slice(from, at).trim())) continue; // the last is the book's own title
    const s = line.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/\[\^[^\]]*\]/g, "").replace(/^[#\s*_([]+|[\s*_)\].,;:]+$/g, "")
      .replace(/(\d{1,3}:\d{1,3})[-–]\d{1,3}\s?[-–—]\s?(\d{1,3}:)(?:\d{1,3}[-–])?(\d{1,3})$/, "$1–$2$3"); // "2:25–29—3:1–20"
    const x = notAfter(/[A-Za-z\d:.]$/, PASSAGE, s).next().value;
    if (!x) continue;
    const psalm = /^p/i.test(x[1] || ""), before = s.slice(0, x.index), named = psalm ? { book: 18, alone: !before.trim() } : before ? endsInBook(before) : null;
    const digits = /\d/.test(x[2]);
    let book = named ? named.book : own, c = digits ? +x[2] : roman(x[2]), v = +(x[4] || 0), c2 = +(x[5] || 0), v2 = +(x[6] || 0);
    if (!digits && !ROMANS.test(x[2])) continue;
    if (x[1] && x[4] && x[3] !== ":" && !x[6]) continue; // "CHAPTER I. 7": the 7 is a page
    if (book < 0 || (x[3] === "," && !named) || (!digits && !x[1] && !(named && x[4])) || (!head && before && !(named && named.alone))) continue;
    if (!named) { // without the book's name it must look like a passage: "49:1–6" in brackets or alone, or "Chapters 32–37"
      if (x[1] ? own === 18 || !(v || v2) : x[3] !== ":" || (before && !/[([]\s*$/.test(before))) continue;
      if (!head && !x[1] && !/^[\s*_]*[([]/.test(line) && (x[7] || line.includes("[^"))) continue; // "5:1, 23", in an index
    }
    if (oneChapter(book) && !v && (c > 1 || v2)) { v = c; c = 1; c2 = 0; } // "Jude 3–4"
    if (!v2) { c2 = c; v2 = v || 999; } else if (!v && !c2) { c2 = v2; v2 = 999; } else c2 ||= c; // "5", "32–37", "5:12–21"
    if (c < 1 || c2 > BOOKS[book][2] || c2 < c || (c2 === c && v2 < v) || v > 176) continue;
    if (x[7] && parseInt(x[7].match(/\d+/g).pop()) > (v2 === 999 ? c2 : v2) + 40) continue; // "3:1, 291": a page, in an index
    out.push({ book, c, v, c2, v2, at, end: stop, head });
  }
  // One passage after another with nothing between them is a list of contents, not the place itself.
  for (let i = 0; i < out.length; ) {
    let j = i + 1, steps = 0;
    while (j < out.length && out[j].at - out[j - 1].end < 250 && out[j].book === out[j - 1].book && out[j].c * 1000 + out[j].v >= out[j - 1].c * 1000 + out[j - 1].v) { if (out[j].c * 1000 + out[j].v > out[j - 1].c2 * 1000 + out[j - 1].v2 - 1) steps++; j++; }
    if (steps >= 3) for (let k = i; k < j; k++) out[k].list = true;
    i = j;
  }
  return out;
}

// A commentary seldom names its own book: Hodge on Romans says "CHAPTER XII." and then "Verse 1.", others open a paragraph
// with "6:4". These are read as the passages they are. Chapters count only where numbered verses follow, so another book's
// own chapters don't.
const OWN = /^(?:#{1,6}[ \t]+)?[*_([]{0,4}(?:(chap(?:ter|\.)?|psalm)[ \t]+(\d{1,3}|[IVXLC]{1,7})\b[^\n]{0,80}$|(?:verses?|ver\.|vv?\.|vs\.)[ \t]*(\d{1,3})\b(?:[ \t]*[-–—,&][ \t]*(\d{1,3})\b)?|(\d{1,3}):(\d{1,3})(?:[-–](\d{1,3})\b(?!:))?(?=[*_)\]]{0,3}[.:]?[ \t]+[^\d\s,;.–-][^\n]{15}))/gim; // not "6:4 247", from an index
function ownRefs(on, text, from, onRef) {
  const signs = labels(on, text, from);
  for (const x of signs) onRef({ book: x.book, c: x.c, v: x.v, to: x.c2 === x.c ? Math.min(176, x.v2) : x.v, at: x.at, end: x.end, sign: x });
  if (on.size !== 1) return;
  const [book] = on, last = BOOKS[book][2], all = [...text.slice(from).matchAll(OWN)], verses = all.filter((m) => m[3]).length;
  for (const m of all) if (m[1]) { const n = /\d/.test(m[2]) ? +m[2] : roman(m[2]), psalm = /^p/i.test(m[1]); m.n = n >= 1 && n <= last && psalm === (book === 18) && (psalm || verses > 2) ? n : 0; }
  const heads = all.filter((m) => m.n);
  heads.forEach((m, i) => { const p = heads[i - 1]?.n || 0, next = heads[i + 1]?.n || 999; if (p <= next && next < m.n) m.n = 0; }); // "Psalm 50." in the middle of Psalm 3
  let c = last === 1 && verses > 2 ? 1 : 0, now = c, k = 0;
  for (const m of all) {
    const at = from + m.index, end = at + m[0].length;
    while (k < signs.length && signs[k].at < at) { if (signs[k].book === book && !signs[k].list) now = signs[k].c; k++; }
    if (m[1]) {
      const n = m.n;
      if (n) now = n;
      if (!n || n === c) continue; // the same again is the head of a page
      onRef({ book, c: (c = n), v: 0, to: 0, at, end, own: true });
    } else if (m[5]) {
      if (+m[5] >= 1 && +m[5] <= last && +m[6] > 0 && +m[6] <= 176) onRef({ book, c: +m[5], v: +m[6], to: Math.min(176, Math.max(+m[6], +(m[7] || 0))), at, end, own: true });
    } else if (now && +m[3] > 0 && +m[3] <= 176) onRef({ book, c: now, v: +m[3], to: Math.min(176, Math.max(+m[3], +(m[4] || 0))), at, end, own: true });
  }
}
const ownTitle = (name) => name.replace(/^.*? - /, "");

// The words of a large collection, kept as a small table of bits. It never misses a word that is there; about
// one time in a hundred it says yes to a word that isn't, which costs only a look inside that file.
const BITS = 10, PROBES = 5;
const strideOf = (x) => (Math.imul(x ^ (x >>> 15), 0x85ebca6b) | 1) >>> 0; // never below zero: a table has no such places, and the word would be lost
function wordBits(words) {
  const m = new Uint32Array(Math.max(32, Math.ceil((words.size * BITS) / 32))), n = m.length * 32;
  for (const x of words) { const step = strideOf(x); for (let i = 0; i < PROBES; i++) { const at = (x + i * step) % n; m[at >>> 5] |= 1 << (at & 31); } }
  return m;
}
function inBits(m, x) {
  const n = m.length * 32, step = strideOf(x);
  for (let i = 0; i < PROBES; i++) { const at = (x + i * step) % n; if (!(m[at >>> 5] & (1 << (at & 31)))) return false; }
  return true;
}

const READ = LANG === "es" ? 7.5 : 7; // goes up when files need reading again. In Spanish more names of books are found, so the notes are read once more
// What was read the time before is read again only when it has one of the words that are understood since (at 7, USFM_ONLY).
const SINCE = Object.keys(USFM_ONLY).map((w) => hashWord(w));
const readWell = (r) => r.x === READ || (r.x === READ - 1 && !SINCE.some((x) => (r.b ? inBits(r.b, x) : has(r.w, x))));
// far: a file outside the vault. There can be a gigabyte of them, so their words are kept as bits.
function indexFile(name, text, far, on = booksIn(ownTitle(name), text)) {
  const words = new Set(), refs = new Set(), main = new Set();
  const addWord = (u, len, pre) => { words.add(u); if (len >= 4) words.add((pre ^ PREFIX) >>> 0); };
  walk(name, addWord, (r) => { refCodes(main, r); refCodes(refs, r); }, true);
  walk(text, addWord, (r) => refCodes(refs, r));
  const parts = [];
  ownRefs(on, text, bodyStart(text), (r) => { parts.push(r); refCodes(refs, r); for (let c = r.c + 1; c <= r.sign?.c2; c++) refs.add(code(r.book, c, 0)); });
  const fm = text.slice(0, bodyStart(text)), sc = /^scripture:(.*(?:\r?\n[ \t]+-.*)*)/m.exec(fm);
  if (sc) walk(sc[1].replace(/\b([a-z])/g, (m) => m.toUpperCase()), null, (r) => refCodes(main, r));
  const pack = (s) => Uint32Array.from(s).sort();
  const rec = { x: READ, r: pack(refs), t: pack(main), g: pack(goneThrough(parts)) }; // g: the chapters it goes through
  return far ? { ...rec, b: wordBits(words) } : { ...rec, w: pack(words) };
}

function lowerBound(arr, x) {
  let lo = 0, hi = arr.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m; }
  return lo;
}
const has = (arr, x) => { const i = lowerBound(arr, x); return i < arr.length && arr[i] === x; };
const hasRange = (arr, lo, hi) => { const i = lowerBound(arr, lo); return i < arr.length && arr[i] <= hi; };

// ---------------------------------------------------------------- queries

const NO_MARKS = new RegExp(`[${DOTS}]`, "g"), NO_WORD = new RegExp(`[^a-z0-9${OTHERS}]+`, "g");
const plain = (s) => s.normalize("NFD").replace(NO_MARKS, "").toLowerCase().replace(/ς/g, "σ").replace(NO_WORD, " ").trim();
const STOP = new Set("a an and are as at be but by for from has have he her him his i in is it its me my not of on or our she so that the their them they this to was we were what when which who will with you your".split(" ").concat(LANG === "es" ? "el la los las un una unos unas de del y e o u que en al con por para su sus se lo le les es son fue mi tu no si como".split(" ") : []));

function parseTerms(q) {
  const terms = [];
  q.replace(/[“”]/g, '"').replace(/"([^"]*)"?|(\S+)/g, (_, phrase, word) => {
    const n = plain(phrase !== undefined ? phrase : word);
    if (n) terms.push({ words: n.split(" "), star: !!word && word.endsWith("*"), quoted: phrase !== undefined });
    return "";
  });
  // "evil is evidence for God" should not hinge on "is" and "for".
  const strong = terms.filter((t) => t.quoted || t.words.length > 1 || !STOP.has(t.words[0]));
  return strong.length ? strong : terms;
}

const NOT_HERE = /^(?:ESV|NIV|NASB|CSB|NLT|NKJV|NRSV|RSV|LSB|NET|MSG|AMP)$/i; // Bibles under copyright, which can only come from their owner
function parseQuery(raw) {
  const q = raw.trim();
  // "john 3:16 in greek" is "john 3:16 greek".
  let words = q.replace(/\s+(?:in|en)\s+(?:the\s+|el\s+|la\s+)?([a-z]+)$/i, (m, w) => (BIBLE_ALIAS.has(w.toLowerCase()) ? ` ${w}` : m)).split(/\s+/).filter(Boolean);
  const bibles = [];
  while (words.length && BIBLE_ALIAS.has(words[0].toLowerCase())) bibles.push(BIBLE_ALIAS.get(words.shift().toLowerCase()));
  while (words.length && BIBLE_ALIAS.has(words[words.length - 1].toLowerCase())) bibles.push(BIBLE_ALIAS.get(words.pop().toLowerCase()));
  const rest = words.join(" ");
  const ref = parseRef(rest);
  if (bibles.length && (!rest || ref)) return { q, bibles, ref, terms: [] };
  // "niv luke 15" where there is no NIV: the passage, in the Bible that is open.
  const named = words.filter((w) => !NOT_HERE.test(w) || BIBLE_ALIAS.has(w.toLowerCase())).join(" "), spot = named !== rest && /\d/.test(named) ? parseRef(named) : null;
  if (spot) return { q, bibles, ref: spot, terms: [] };
  if (ref && !ref.bare) return { q, bibles: [], ref, terms: [] };
  // "calvin luke 15": words plus a passage.
  const m = /^(.+?)\s+((?:[1-3]\s?)?[a-zà-öø-ÿ]+\.?\s*\d+(?:[:.]\d+(?:[-–]\d+)?)?)$/i.exec(q);
  const tail = m && !/"/.test(q) ? parseRef(m[2]) : null;
  if (tail) return { q, bibles: [], ref: null, tail, terms: parseTerms(m[1]) };
  return { q, bibles: [], ref, terms: parseTerms(q) };
}

const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const ACCENT = { a: "aàáâãäå", c: "cç", e: "eèéêë", i: "iìíîï", n: "nñ", o: "oòóôõö", u: "uùúûü", s: "sſ" };
const DRESSED = new Map(); // each letter of another alphabet, with the ways it is written with an accent or a breathing
OTHER.forEach((c, i) => { if (c > 1) DRESSED.set(c, (DRESSED.get(c) || "") + String.fromCharCode(i + 0x300)); });
const loose = (w) => w.replace(/[aceinous]/g, (c) => `[${ACCENT[c]}]`).replace(/[\u0370-\u1fff]/g, (c) => `[${DRESSED.get(c.charCodeAt(0)) || c}][${DOTS}]*`);
const LETTERS_ = `A-Za-z0-9${OTHERS}`;
const edge = (w, last) => (/[\u0370-\u1fff]/.test(last ? w.slice(-1) : w[0]) ? (last ? `(?![${LETTERS_}])` : "") : "\\b"); // the front of a Greek or Hebrew word is looked at in termHits
const termSource = (t) => `${edge(t.words[0])}${t.words.map((w) => loose(reEsc(w))).join(`[^${LETTERS_}]{1,12}`)}${t.star ? "" : edge(t.words[t.words.length - 1], true)}`;
const OTHER_FIRST = /^[\u0370-\u1fff]/, INSIDE_WORD = new RegExp(`[${LETTERS_}]$`, "i");
// Every place the words stand in a text, each at the beginning of a word.
function* termHits(terms, text, from = 0) {
  if (!terms.length) return;
  const re = new RegExp(terms.map(termSource).join("|"), "gi"); re.lastIndex = from;
  for (let m; (m = re.exec(text)); ) { if (m.index && OTHER_FIRST.test(m[0]) && INSIDE_WORD.test(text[m.index - 1])) re.lastIndex = m.index + 1; else yield m; }
}

const hasWord = (rec, x) => (rec.b ? inBits(rec.b, x) : has(rec.w, x));
const canMatch = (rec, terms) => terms.every((t) => t.words.every((w, i) =>
  t.star && i === t.words.length - 1 ? w.length < 4 || hasWord(rec, hashPrefix(w)) : hasWord(rec, hashWord(w))));

const FAR_MOST = 200; // books shown from outside the vault for one search
const SPAN = 350; // words of a search must fall within about a paragraph
function findPassages(text, from, terms) {
  const lists = [];
  for (const t of terms) {
    const at = [];
    for (const m of termHits([t], text, from)) { at.push([m.index, m.index + m[0].length]); if (at.length >= 4000) break; }
    if (!at.length) return [];
    lists.push(at);
  }
  if (lists.length === 1) return lists[0].map(([s, e]) => ({ at: s, end: e, span: 0 }));
  const all = lists.flatMap((l, k) => l.map(([s, e]) => ({ s, e, k }))).sort((a, b) => a.s - b.s);
  const seen = new Array(lists.length).fill(0), out = [];
  let need = lists.length, lo = 0;
  for (let hi = 0; hi < all.length; hi++) {
    if (seen[all[hi].k]++ === 0) need--;
    while (need === 0) {
      const span = all[hi].e - all[lo].s;
      const last = out[out.length - 1];
      if (span <= SPAN) {
        if (last && all[lo].s < last.end) { if (span < last.span) out[out.length - 1] = { at: all[lo].s, end: all[hi].e, span }; }
        else out.push({ at: all[lo].s, end: all[hi].e, span });
      }
      if (--seen[all[lo].k] === 0) need++;
      lo++;
    }
  }
  return out;
}

const tidy = (s) => s.replace(/^source-note::.*$/gm, " ")
  .replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
  .replace(/^[ \t]*(?:>[ \t]*)*(?:\d{1,3}\\?[.)]|[a-z]\.|[-*+])[ \t]+/gm, " ").replace(/<!--.*?-->/gs, " ").replace(/<[^>]{1,300}>/g, "").replace(/[*_`#>|\\~]+/g, "").replace(/\s+/g, " ").trim();

function snippet(text, from, hit) {
  const top = /^\s*#{1,2} +[^\n]*\n/.exec(text.slice(from, from + 300)); // the title, which is shown just above
  if (top && hit.at >= from + top[0].length) from += top[0].length;
  let s = Math.max(from, hit.at - 90), e = Math.min(text.length, Math.max(hit.end, hit.at + 40) + 170);
  if (s > from) s = Math.min(hit.at, text.indexOf(" ", s) + 1 || s);
  if (e < text.length) e = Math.max(hit.end, text.lastIndexOf(" ", e));
  const near = Math.max(from, s - 800); // neither end may fall inside a link
  for (const m of text.slice(near, e + 800).matchAll(/!?\[\[[^\]\n]*\]\]|!?\[[^\]\n]*\]\((?:<[^>\n]*>|[^)\n]*)\)/g)) {
    const a = near + m.index, z = a + m[0].length;
    if (a < s && z > s) s = z <= hit.at ? z : a;
    if (a < e && z > e) e = a >= hit.end ? a : z;
  }
  return `${s > from ? "… " : ""}${tidy(text.slice(s, e))}${e < text.length ? " …" : ""}`;
}

// ---------------------------------------------------------------- names of files

const smallCaps = (slug) => String(slug).split(/[-\s]+/).filter(Boolean).map((w) => (/^(?!dr$|st$|mr$|jr$|sr$|ng$)[bcdfghjklmnpqrstvwxz]{2,3}$/.test(w) ? w.toUpperCase().replace(/(.)(?!$)/g, "$1. ") + "." : /^[a-z]$/.test(w) ? `${w.toUpperCase()}.` : w[0].toUpperCase() + w.slice(1))).join(" ");

function nameFile(path, fm) {
  const bits = path.split("/");
  let base = bits[bits.length - 1].replace(NAMED, ""), part = 0;
  const far = path[0] === "/", dir = bits.slice(0, -1).join("/"); // on a shelf outside the vault, two folders can each have a "Notes.md"
  const only = /^Part (\d+)$/.exec(base);
  if (only) { part = +only[1]; base = bits[bits.length - 2].replace(/\s[-—] Parts$/, ""); }
  else base = base.replace(/ — Part (\d+)$/, (_, n) => { part = +n; return ""; });
  base = base.replace(/\+/g, " ").replace(/\s+/g, " ").trim();
  const src = far ? "books" : sourceOf(path);
  let title = base, author = "";
  const dash = base.indexOf(" - ");
  if (dash > 0 && (src === "books" || part)) { author = base.slice(0, dash).replace(/^([^,]+), (.+)$/, "$2 $1"); title = base.slice(dash + 3); }
  if (fm) {
    if (fm.title && !part && (far ? dash <= 0 : src !== "books") && !/^Microsoft Word - /.test(fm.title)) title = String(fm.title);
    if (!author && fm.author) { const by = String((Array.isArray(fm.author) ? fm.author[0] : fm.author) ?? "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").trim(); author = /[^a-z-]/.test(by) ? by : smallCaps(by); }
  }
  title = title.replace(/\s+—\s+(?=[0-9a-f]*\d)[0-9a-f]{10}$/, "");
  return { title, author, part, work: far ? `far|${only ? bits.slice(0, -2).join("/") : dir}|${base}` : `${src}|${base}` };
}


// ---------------------------------------------------------------- storage of the index

class Store {
  constructor(name) { this.name = name; }
  open() {
    return (this.db ??= new Promise((ok, no) => {
      const r = indexedDB.open(this.name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore("files", { keyPath: "p" });
      // The plugin of before an update still has it open. Without letting go, an index that is cleared later would never be gone, and the next one never open.
      r.onsuccess = () => { const db = r.result; db.onversionchange = () => { db.close(); this.db = null; }; ok(db); };
      r.onerror = () => no(r.error);
      setTimeout(() => no(new Error("the index doesn't open")), 20000); // searching works without it
    }));
  }
  async run(mode, fn) {
    const db = await this.open();
    return new Promise((ok, no) => {
      const tx = db.transaction("files", mode), out = fn(tx.objectStore("files"));
      tx.oncomplete = () => ok(out && out.result);
      tx.onerror = tx.onabort = () => no(tx.error);
    });
  }
  all() { return this.run("readonly", (s) => s.getAll()); }
  put(recs) { return this.run("readwrite", (s) => { recs.forEach((r) => s.put(r)); }); }
  drop(paths) { return this.run("readwrite", (s) => { paths.forEach((p) => s.delete(p)); }); }
  clear() { return this.run("readwrite", (s) => s.clear()); }
  async remove() { const db = await this.db?.catch(() => null); this.open = () => Promise.reject(new Error(_t("the index was cleared"))); db?.close(); indexedDB.deleteDatabase(this.name); }
}

const pause = () => new Promise((r) => setTimeout(r, 0));

// A heading that only numbers the one after it: "Chapter 3", "IV", "Part One", "WCF", "Appendix B:".
const LABEL = /^(wcf|wlc|wsc|chapter|chap\.?|part|book|section|lesson|study|week|day|unit|appendix|lecture|sermon|session|question)?\s*(\d{1,3}|[ivxlc]{1,7}|[a-h]|(?:twenty|thirty|forty|fifty)?[- ]?(?:one|two|three|four|five|six|seven|eight|nine)|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty)?[.:]?$/i;

// "CENTURY1": a footnote's number left on the end of a heading.
const unstick = (t) => t.replace(/\b([A-Za-z]{4,})\d{1,2}(?=[\s.,;:]|$)/g, (all, w) => (SPANISH.has(w.toLowerCase()) || findBook(w) < 0 ? w : all));
// "Verse 4" or "CHAPTER II." on a line of its own, where a heading would be.
const PLAIN_HEAD = /^[*_]{0,3}(?:(?:verses?|ver\.?)[ \t]+\d{1,3}(?:[ \t]*[-–,&][ \t]*\d{1,3})*|(?:chapter|chap\.?|part|book|section|lecture|sermon)[ \t]+(?:\d{1,3}|[IVXLC]{1,7}))\.?[*_]{0,3}[ \t]*$/gim;
const plainHeads = (text, from) => [...text.matchAll(PLAIN_HEAD)].filter((m) => m.index >= from && /(?:^|\n)[ \t]*\r?\n$/.test(text.slice(Math.max(0, m.index - 40), m.index)) && /^\r?\n[ \t]*(?:\r?\n|$)/.test(text.slice(m.index + m[0].length, m.index + m[0].length + 40)));
// The name of a chapter, when it stands on the line below "Chapter III" and not in the heading.
function titleLine(text, end) {
  const m = /^\s*\n([^\n]+)(?=\n[ \t]*\r?(?:\n|$)|$)/.exec(text.slice(end, end + 400)), raw = m && m[1].trim();
  if (!raw || /^(?:[-+>|!#]|\d+[.)] |\[|\* )/.test(raw)) return "";
  const t = unstick(tidy(raw));
  if (t.length < 3 || t.length > 90 || /[,;:]$/.test(t) || /[.?!]["”’)]? +[A-Z]/.test(t.slice(4))) return "";
  return !/[.!]$/.test(t) || t === t.toUpperCase() || /^(?:of|on|concerning|how|wherein|in which|containing)\b/i.test(t) ? t.replace(/\.$/, "") : "";
}

// The notes of a text, "[^3]: ...", wherever they stand: under their paragraph, or all together at the end. A long book is
// shown a piece at a time, and each piece is given the notes its own marks ask for.
const NOTE = /^\[\^([^\]\s]+)\]:[^\n]*(?:\n(?!\[\^[^\]\s]+\]:|#{1,6} |[>|])[ \t]*\S[^\n]*|\n[ \t]*\n(?: {4}|\t)[^\n]*)*/gm;
const MARK = /\[\^([^\]\s]+)\]/g;
class Notes {
  constructor(text, from) {
    this.text = text;
    this.all = text.includes("[^") ? [...text.matchAll(NOTE)].filter((m) => m.index >= from).map((m) => ({ id: m[1].toLowerCase(), name: m[1], at: m.index, end: m.index + m[0].length })) : [];
    this.starts = new Map(this.all.map((x) => [x.at, x]));
    this.ids = new Map([...this.all].reverse().map((x) => [x.id, x]));
    this.marks = new Map(); // where each is mentioned
    if (this.all.length) for (const m of text.matchAll(MARK)) if (m.index >= from && !this.starts.has(m.index)) { const k = m[1].toLowerCase(); (this.marks.get(k) || this.marks.set(k, []).get(k)).push(m.index); }
  }
  holding(at) {
    let lo = 0, hi = this.all.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.all[m].at <= at) lo = m + 1; else hi = m; }
    const x = this.all[lo - 1];
    return x && at < x.end && this.marks.has(x.id) ? x : null;
  }
  // The mark a note belongs to: the last one above it.
  markOf(x) { const l = this.marks.get(x.id); return l.findLast((i) => i < x.at) ?? l[0]; }
  // The end of a run of notes that starts just after a place.
  past(at) {
    for (let j = at; ; ) {
      let k = j;
      while (k < this.text.length && /\s/.test(this.text[k])) k++;
      const x = this.starts.get(k);
      if (!x) return k >= this.text.length ? k : j;
      j = x.end;
    }
  }
  piece(a, b) {
    if (!this.all.length) return this.text.slice(a, b);
    let out = "", i = a;
    for (const x of this.all) {
      if (x.end <= a || x.at >= b) continue;
      out += this.text.slice(i, Math.max(i, x.at));
      if (!this.marks.has(x.id)) out += `\\${this.text.slice(Math.max(a, x.at), x.end)}`; // nothing points to it: shown where it stands
      i = Math.min(b, x.end);
    }
    out += this.text.slice(i, b);
    const want = new Set(), look = (t) => { for (const m of t.matchAll(MARK)) { const x = this.ids.get(m[1].toLowerCase()); if (x && !want.has(x) && this.marks.has(x.id)) { want.add(x); look(this.text.slice(x.at + x.name.length + 4, x.end)); } } };
    look(out);
    return want.size ? `${out}\n\n${[...want].map((x) => this.text.slice(x.at, x.end)).join("\n\n")}` : out;
  }
}

// ---------------------------------------------------------------- the library

class Library {
  constructor(plugin) {
    this.plugin = plugin;
    this.app = plugin.app;
    this.recs = new Map();
    this.store = new Store(`${EDITION.id}-${this.app.appId || "vault"}`);
    this.bibles = new Map();
    this.outside = [];
    this.progress = null;
    this.listeners = new Set();
  }
  tell() { this.listeners.forEach((f) => f()); }
  asset(name) { return `${this.plugin.manifest.dir}/${name}`; }

  async start() {
    await Promise.all([this.loadOutside(), this.plugin.pdfs?.start().catch(() => {})]);
    try { for (const r of (await this.store.all()) || []) this.recs.set(r.p, r); } catch (e) { console.error("Library: saved index unavailable", e); }
    await this.refresh();
  }

  wanted() { return [...this.app.vault.getMarkdownFiles().filter((f) => sourceOf(f.path)), ...(this.plugin.pdfs?.files() || [])]; }
  // Every other file of the vault that can be opened, found by name only.
  unsearched(all) { return (this.app.vault.getFiles?.() || this.app.vault.getMarkdownFiles()).filter((f) => READABLE.test(f.path) && !NOT_READ.has(f.path) && !(BIBLE_ROOTS.size && inBible(f.path)) && !sourceOf(f.path) && !isPrivate(f.path) && !(!all && EDITION.everywhere && leftOut(f.path)) && !f.path.startsWith("Bible/")); }

  // A file as it was indexed. The words of a PDF change without the PDF when they are taken out in a better way.
  when(f) { return this.plugin.pdfs?.when(f) ?? f.stat.mtime; }

  async refresh() {
    if (this.busy) { this.again = true; return; }
    this.busy = true;
    try {
      const inside = this.wanted(), files = [...inside, ...(await this.outsideFiles())], keep = new Set(files.map((f) => f.path));
      const gone = [...this.recs.keys()].filter((p) => !keep.has(p));
      gone.forEach((p) => this.recs.delete(p));
      const put = (b) => this.store.put(b).catch((e) => { if (!this.unkept) console.error("Library: the index can't be kept, so it is read again next time", this.unkept = e); }); // searching works without it
      if (gone.length) await this.store.drop(gone).catch(() => {});
      const todo = files.filter((f) => { const r = this.recs.get(f.path); return !r || !readWell(r) || r.m !== this.when(f) || (f.path[0] === "/" && !r.b); });
      // Small notes first, so what the reader wrote is searchable within seconds.
      const far = (f) => (f.path[0] === "/" ? 1 : 0);
      todo.sort((a, b) => far(a) - far(b) || a.stat.size - b.stat.size);
      let batch = [], tick = performance.now();
      for (let i = 0; i < todo.length; i++) {
        this.progress = todo.length > 20 ? { done: i, of: todo.length } : null;
        try { batch.push(await this.indexOne(todo[i])); } catch (e) { console.error("Library: could not read", todo[i].path, e); }
        if (batch.length >= 60) { await put(batch); batch = []; }
        if (performance.now() - tick > 40) { this.tell(); await pause(); tick = performance.now(); }
      }
      if (batch.length) await put(batch);
    } finally {
      this.busy = false; this.progress = null; this.works = null; this._heads = null; this._on = null; this._about = null; this.tell();
    }
    if (this.again) { this.again = false; return this.refresh(); }
  }

  async indexOne(f) {
    const text = await this.read(f.path);
    const on = await this.booksOf(f.path, text), far = f.path[0] === "/", rec = { p: f.path, m: this.when(f), ...indexFile(f.basename, text, far, on) };
    if (String([...on]) !== String([...titleBooks(ownTitle(f.basename))])) rec.on = [...on];
    if (far) for (const m of text.slice(0, bodyStart(text)).matchAll(/^(title|author): *["']?(.+?)["']? *$/gm)) (rec.n ??= {})[m[1]] = JSON.parse(JSON.stringify(m[2])); // Obsidian reads these only for its own notes. A fresh copy: a cut piece would keep the whole book in memory
    this.recs.set(f.path, rec);
    return rec;
  }

  // A split book's own page says what the book is about, for all its parts.
  booksOf(path, text) {
    const page = path.replace(/ — Part \d+(?=\.\w+$)/, ""), title = ownTitle(page.split("/").pop().replace(NAMED, ""));
    if (page === path) return booksIn(title, text);
    const kept = (this._about ??= new Map());
    if (!kept.has(page)) kept.set(page, this.read(page).then((t) => booksIn(title, t), () => titleBooks(title)));
    return kept.get(page);
  }

  async rebuild() { this.recs.clear(); await this.store.clear().catch(() => {}); await this.refresh(); }

  frontmatter(path) {
    const f = path.startsWith("/") ? null : this.app.vault.getAbstractFileByPath(path);
    return (f && this.app.metadataCache.getFileCache(f)?.frontmatter) || null;
  }
  describe(path) {
    const fm = this.frontmatter(path), n = nameFile(path, path[0] === "/" ? this.recs.get(path)?.n : fm);
    const src = path.startsWith("/") ? "books" : sourceOf(path);
    let flag = "";
    if (fm && fm["candidate-status"]) flag = "Unreviewed AI candidate";
    else if (fm && fm["untrusted-source"]) flag = "Unreviewed article";
    return { ...n, path, src, flag, date: fm && fm.date ? String(fm.date).replace(/^(\d{4}-\d\d-\d\d).*$/s, "$1") : "", about: fm && fm.description ? String(fm.description) : "", keys: fm && Array.isArray(fm.keywords) ? fm.keywords.join(" ") : "" };
  }
  async read(path) {
    if (isPrivate(path)) throw new Error(_t("this folder is private and the Library never opens it"));
    if (path.startsWith("/")) return require("fs").promises.readFile(path, "utf8");
    if (NAMED.test(path) && !READABLE.test(path)) return this.plugin.pdfs.read(path);
    const f = this.app.vault.getAbstractFileByPath(path);
    if (!f) throw new Error(_t("{0} is no longer in the vault", path));
    return this.app.vault.cachedRead(f);
  }

  // Books and notes by name, with the parts of a split book joined into one entry.
  allWorks() {
    if (this.works) return this.works;
    const map = new Map();
    for (const path of [...this.wanted().map((f) => f.path), ...this.outside]) {
      let d; try { d = this.describe(path); } catch (e) { console.error("Library: file left out", path, e); continue; } // one bad file must not hide the rest
      let w = map.get(d.work);
      if (!w) map.set(d.work, (w = { key: d.work, title: d.title, author: d.author, src: d.src, outside: path.startsWith("/"), shelf: this.shelfOf(path)?.name || "", parts: [], on: d.src === "books" ? titleBooks(d.title) : null, words: plain(`${d.author} ${d.title}`).split(" ") }));
      w.parts.push({ path, part: d.part });
      const on = w.on && this.recs.get(path)?.on;
      if (on) w.on = new Set(on);
    }
    for (const w of map.values()) {
      w.parts.sort((a, b) => a.part - b.part);
      if (w.parts.some((p) => p.part)) w.parts = w.parts.filter((p) => p.part); // drop the cover note of a split book
    }
    return (this.works = map);
  }
  findWorks(q, max) {
    const want = plain(q).split(" ").filter((w) => w && !STOP.has(w));
    if (!want.length || want.join("").length < 2) return [];
    const opened = this.plugin.data.opened, out = [];
    for (const w of this.allWorks().values()) {
      if (!want.every((x) => w.words.some((y) => y.startsWith(x)))) continue;
      const exact = want.filter((x) => w.words.includes(x)).length;
      out.push({ w, s: (w.src === "books" ? 40 : 0) + exact * 10 + Math.min(20, (opened[w.key] || 0) * 4) - w.words.length / 2 });
    }
    return out.sort((a, b) => b.s - a.s).slice(0, max).map((x) => x.w);
  }

  // ------------------------------------------------------------ Scripture

  async prime() {
    return (this._prime ??= (async () => {
      if (HOME.file) return this.app.vault.adapter.read(this.asset(`bibles/${HOME.file}.json`)).then(JSON.parse).catch((e) => { console.error("Library: no Bible text", e); return BOOKS.map(() => []); });
    })());
  }
  async bible(id) {
    if (id === "prime") return this.prime();
    if (!this.bibles.has(id)) this.bibles.set(id, this.app.vault.adapter.read(this.asset(`bibles/${id}.json`)).then(JSON.parse).then((books) => { if (BIBLE.get(id)?.joined) for (const verses of books.flat()) verses.joined = true; return books; }));
    return this.bibles.get(id);
  }
  async searchBible(id, terms, max = Infinity) {
    const books = await this.bible(id), hits = [];
    const run = (ts) => {
      const res = ts.map((t) => { if (OTHER_FIRST.test(t.words[0])) return { test: (x) => !termHits([t], x).next().done }; return new RegExp(termSource(t), "i"); });
      books.forEach((chs, b) => chs.forEach((vs, c) => vs.forEach((t, v) => { if (t && res.every((r) => r.test(t))) hits.push({ book: b, chapter: c + 1, from: v + 1, to: together(vs, v + 1)[1], text: t }); })));
    };
    run(terms);
    if (!hits.length && terms.length) run(openEnded(terms));
    return { total: hits.length, hits: hits.slice(0, max) };
  }

  // ------------------------------------------------------------ Greek and Hebrew

  // One book's original words. A few are kept in memory; the rest reload in a moment.
  words(b) {
    const m = (this._words ??= new Map());
    let w = m.get(b);
    if (w) m.delete(b); else w = this.app.vault.adapter.read(this.asset(`words/${String(b + 1).padStart(2, "0")}.json`)).then(JSON.parse).then((W) => this.wordsInSpanish(b, W));
    m.set(b, w);
    if (m.size > 6) m.delete(m.keys().next().value);
    return w;
  }
  // In Spanish the meanings of the words are laid over the English ones. A word that has none there keeps its English one.
  async inSpanish(name) { return LANG === "es" && this.spanishHere !== false ? this.app.vault.adapter.read(this.asset(`spanish/${name}.json`)).then(JSON.parse).catch(() => null) : null; }
  async wordsInSpanish(b, W) {
    const S = await this.inSpanish(String(b + 1).padStart(2, "0")); if (!S) return W;
    const g = [...S.g], kept = new Map(), english = (i) => { if (!kept.has(i)) kept.set(i, g.push(W.g[i]) - 1); return kept.get(i); };
    const lay = (toks, s) => { const fits = s?.length === toks.length / 2; for (let i = 0; i < toks.length; i += 2) toks[i + 1] = fits && s[i / 2] >= 0 ? s[i / 2] : english(toks[i + 1]); };
    W.c.forEach((vs, c) => vs.forEach((x, v) => lay(x[0], S.c[c]?.[v]))); for (const c in W.z || {}) lay(W.z[c], S.z?.[c]);
    W.g = g; return W;
  }
  async lexiconInSpanish(L) {
    const S = await this.inSpanish("lexicon"); if (!S) return L;
    for (const [id, x] of Object.entries(L)) { const [means, entry] = S[id] || []; if (means) x[2] = means; x[4] = [entry, x[4] && _t("<i>In English:</i> {0}", x[4])].filter(Boolean).join("\n"); }
    return L;
  }
  // Which original word stands behind each English one, for the Bibles that have that: chapters of verses, [word, original word, …].
  links(id) {
    const file = id === "prime" ? HOME.file : id;
    const m = (this._links ??= new Map());
    // The others get theirs on this device (match.js). While they are being made there are none.
    if (!LINKED.has(file)) { if (!this.linkable(id)) return Promise.resolve(null); if (!m.has(id)) m.set(id, this.madeLinks(id).then((l) => { if (!l && m.get(id) === was) m.delete(id); return l; })); const was = m.get(id); return was; }
    if (!m.has(file)) m.set(file, this.app.vault.adapter.read(this.asset(`links/${file}.json`)).then(JSON.parse).catch(() => null));
    return m.get(file);
  }
  async linksAt(id, b, c, v) {
    if (BIBLE.get(id)?.own && ["el", "he"].includes(BIBLE.get(id).lang)) return this.ownWords(id, b, c, v);
    return (await this.links(id))?.[b]?.[c - 1]?.[v - 1] || [];
  }
  // A Greek or Hebrew Bible someone added: its words set beside ours, so that each opens its word study. Words that stand
  // in the same order are found by their letters, without accents; one that is spelled a little otherwise by its place.
  async ownWords(id, b, c, v) {
    const [W, mine] = await Promise.all([this.words(b).catch(() => null), this.bible(id)]), toks = W?.c[c - 1]?.[v - 1]?.[0]; if (!toks) return [];
    const A = letterWords(mine[b]?.[c - 1]?.[v - 1] || "").filter((w) => w.k >= 0).map((w) => bareGreek(w.w)), B = Array.from({ length: toks.length / 2 }, (_, i) => bareGreek(W.f[toks[2 * i]][0])), n = A.length, m = B.length, out = [];
    const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n; i--; ) for (let j = m; j--; ) L[i][j] = A[i] && A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const between = (i, i2, j, j2) => { for (; i < i2; i++) { let best = -1, least = 0.45; for (let k = j; k < j2; k++) { const d = apart(A[i], B[k]) / Math.max(A[i].length, B[k].length, 1); if (d < least) { least = d; best = k; } } if (best >= 0) { out.push(i, best); j = best + 1; } } };
    if (L[0][0] < Math.min(n, m) * 0.4) return []; // another verse than ours, by this Bible's own numbers
    let i = 0, j = 0, i0 = 0, j0 = 0;
    while (i < n && j < m) if (A[i] && A[i] === B[j]) { between(i0, i, j0, j); out.push(i, j); i0 = ++i; j0 = ++j; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
    between(i0, n, j0, m);
    return out;
  }
  // id -> [word, spelling in English letters, meaning, part of speech, entry, shared id, uses]
  lexicon() { return (this._lex ??= this.app.vault.adapter.read(this.asset("words/lexicon.json")).then((t) => this.lexiconInSpanish(JSON.parse(t))).then((L) => (this.lex = L))); }

  // Greek or Hebrew words for what was typed: G5485, χάρις, charis, chesed, or an English meaning.
  findLemmas(q, max) {
    if (!this.lex || !q || /["*]/.test(q)) return [];
    if (!this.lemmas) {
      const seen = new Set();
      this.lemmas = [];
      for (const [id, x] of Object.entries(this.lex)) {
        if (seen.has(x[5])) continue;
        seen.add(x[5]);
        this.lemmas.push({ id, x, orig: x[0].normalize("NFD").replace(/[^\u0370-\u03ff\u05d0-\u05ea]/g, "").toLowerCase(), say: spoken(x[1], id[0] === "H"), means: (LANG === "es" ? x[2].split(", ") : [x[2].replace(/^to /, "")]).map(plain) });
      }
    }
    const num = /^([gh])0*(\d{1,4})[a-z]?$/i.exec(q), script = q.normalize("NFD").replace(/[^\u0370-\u03ff\u05d0-\u05ea]/g, "").toLowerCase();
    const want = plain(q).replace(/^to /, "");
    let hits;
    if (num) { const key = num[1].toUpperCase() + num[2].padStart(4, "0"); hits = this.lemmas.filter((l) => l.id.startsWith(key)); }
    else if (script) hits = this.lemmas.filter((l) => l.orig === script);
    else if (!want || want.includes(" ") && want.length > 24) return [];
    else {
      const h1 = spoken(want, true), g1 = spoken(want, false), said = this.lemmas.filter((l) => l.say === (l.id[0] === "H" ? h1 : g1));
      const means = this.lemmas.filter((l) => l.means.includes(want) && l.x[3] !== "name").sort((a, b) => b.x[6] - a.x[6]);
      hits = [...said.sort((a, b) => b.x[6] - a.x[6]).slice(0, 2), ...means.filter((l) => l.id[0] === "G").slice(0, 1), ...means.filter((l) => l.id[0] === "H").slice(0, 1)];
    }
    return [...new Set(hits)].slice(0, max);
  }

  // Where every word is used, built the first time a word study asks.
  useIndex() {
    return (this._uses ??= (async () => {
      const lex = await this.lexicon(), map = new Map();
      for (let b = 0; b < 66; b++) {
        const W = JSON.parse(await this.app.vault.adapter.read(this.asset(`words/${String(b + 1).padStart(2, "0")}.json`)));
        const lists = W.f.map((f) => { const k = lex[f[2]]?.[5] || f[2]; let l = map.get(k); if (!l) map.set(k, (l = [])); return l; });
        const add = (toks, c, v) => { for (let i = 0; i < toks.length; i += 2) lists[toks[i]].push(code(b, c, v), i / 2); };
        W.c.forEach((vs, c) => { if (W.z?.[c + 1]) add(W.z[c + 1], c + 1, 0); vs.forEach((x, v) => add(x[0], c + 1, v + 1)); });
        await pause();
      }
      return map;
    })());
  }
  async wordUses(id, read = "prime") {
    const at = (await this.useIndex()).get(id) || [], prime = await this.bible(read), home = await this.links(read), out = [], forms = new Map();
    let W, book = -1;
    for (let i = 0; i < at.length; i += 2) {
      const b = Math.floor(at[i] / 1e6), chapter = Math.floor(at[i] / 1000) % 1000, v = at[i] % 1000;
      if (b !== book) { W = await this.words(b); book = b; }
      const page = prime[b][chapter - 1], text = (v && page?.[together(page, v)[0] - 1]) || "", links = (v && (HOME.file || read !== "prime" ? home?.[b]?.[chapter - 1]?.[v - 1] : W.c[chapter - 1][v - 1][1])) || [], spans = [];
      const ks = new Set(links.filter((x, j) => j % 2 === 0 && links[j + 1] === at[i + 1]));
      if (ks.size) for (const w of letterWords(text)) if (ks.has(w.k)) { const last = spans[spans.length - 1]; if (last && !/[^\s’'-]/.test(text.slice(last[1], w.s))) last[1] = w.e; else spans.push([w.s, w.e]); }
      const said = spans.map(([s, e]) => text.slice(s, e).replace(/[’']s$/, "")).join(" … "), as = said.toLowerCase();
      if (as) { const f = forms.get(as) || new Map(); f.set(said, (f.get(said) || 0) + 1); forms.set(as, f); }
      out.push({ book: b, chapter, v, i: at[i + 1], text, spans, as });
    }
    const shown = new Map([...forms].map(([k, f]) => [k, [...f].sort((a, b) => b[1] - a[1])[0][0]])); // "LORD", not "lord"
    for (const u of out) if (u.as) u.as = shown.get(u.as);
    return out;
  }

  // ------------------------------------------------------------ finding words or a passage inside a book

  async searchIn(work, terms) {
    const hits = [];
    for (const p of work.parts) {
      const text = await this.read(p.path), from = bodyStart(text);
      for (const x of findPassages(text, from, terms)) { hits.push({ ...x, path: p.path, part: p.part, snippet: snippet(text, from, x) }); if (hits.length >= 2000) return hits; }
      await pause();
    }
    return hits;
  }
  // How much a book has to say on a passage: how often it cites it, and whether the book is about that part of Scripture.
  weigh(rec, b, lo, hi) {
    const n = lowerBound(rec.r, hi + 1) - lowerBound(rec.r, lo), on = this.allWorks().get(this.describe(rec.p).work)?.on;
    return (on?.size ? (on.has(b) ? 60 + n * 3 : n * 0.3) : n) + (hasRange(rec.t, lo, hi) ? 100 : 0);
  }

  workOf(path) { return this.allWorks().get(this.describe(path).work) || null; }
  async placeIn(work, ref) {
    const lo = code(ref.book, ref.chapter, 0), hi = code(ref.book, ref.chapter, 999), v = ref.from || 0, hits = [], on = work.on || titleBooks(work.title);
    let about = null;
    for (const p of work.parts) {
      const rec = this.recs.get(p.path), main = !!rec && hasRange(rec.t, lo, hi);
      if (main) about ??= p.path;
      if (rec && !main && !hasRange(rec.r, lo, hi)) continue;
      const text = await this.read(p.path), from = bodyStart(text), here = [];
      walk(text.slice(from), null, (r) => { if (r.book === ref.book && r.c === ref.chapter) here.push({ path: p.path, at: from + r.at, v: r.v || 0, to: Math.max(r.v || 0, r.to || 0) }); });
      ownRefs(on, text, from, (r) => {
        const s = r.sign;
        if (r.book !== ref.book || (s ? s.c > ref.chapter || s.c2 < ref.chapter : r.c !== ref.chapter)) return;
        here.push(s ? { path: p.path, at: r.at, v: s.c < ref.chapter ? 0 : s.v, to: s.c2 > ref.chapter ? 999 : s.v2, sign: s } : { path: p.path, ...r });
      });
      here.sort((a, b) => a.at - b.at);
      here.forEach((x, i) => {
        const line = text.lastIndexOf("\n", x.at) + 1, near = here.slice(i + 1, i + 9).filter((y) => y.at - x.at < 4000).length;
        x.s = x.sign ? near * 0.15 : (x.own ? (x.v || v ? 6 : 9) : /^#{1,6} /.test(text.slice(line, line + 7)) ? 4 : x.at - line < 6 ? 2 : 0) + near * 0.4;
        if (/^#{1,6} /.test(text.slice(line, line + 7))) x.at = line;
      });
      hits.push(...here);
    }
    if (!hits.length) return about && { path: about, at: 0, ref: { book: ref.book, chapter: ref.chapter, from: 0, to: 0 } };
    // How well a line that names its passage suits: one that begins with the verse asked for is best, then the shortest that holds it.
    const suits = ({ v: a, to, sign: s }) => {
      const want = v || 1, first = Math.max(1, a);
      if (s.list) return -6;
      if (want >= first && want <= to) return s.c === ref.chapter && first === want ? 14.5 - Math.min(4, Math.max(0, s.c2 - s.c - 1) * 0.6) : s.c === ref.chapter ? (a ? 10.5 : 9) - Math.min(3, (want - first) * 0.1) : 10 - Math.min(6, (ref.chapter - s.c) * 0.4 + (s.c2 - s.c) * 0.2);
      return first <= want ? 8 - Math.min(4, (want - to) * 0.12) : 6 - Math.min(6, (first - want) * 0.3);
    };
    const fit = (x) => (x.sign ? suits(x) : !v ? 0 : x.v && x.v <= v && x.to >= v ? 5 : x.v && x.v <= v ? 2 - (v - x.v) * 0.12 : !x.v ? 0 : -2 - (x.own ? Math.min(4, (x.v - v) * 0.1) : 0));
    const best = hits.reduce((a, b) => (b.s + fit(b) > a.s + fit(a) ? b : a));
    return { path: best.path, at: best.at, ref: { book: ref.book, chapter: ref.chapter, from: best.v, to: best.to > 176 ? best.v : best.to } };
  }
  // What the library has on one chapter: sermons preached on it, and commentaries that have it.
  onChapter(b, c) {
    const lo = code(b, c, 0), hi = code(b, c, 999), key = `${lo}|${this.recs.size}|${!!this.busy}`;
    if (this._on?.key === key) return this._on;
    const sermons = [], books = [];
    let any = 0;
    for (const rec of this.recs.values()) {
      if (!hasRange(rec.r, lo, hi) && !hasRange(rec.t, lo, hi)) continue;
      any++;
      const src = sourceOf(rec.p), main = hasRange(rec.t, lo, hi);
      if (src !== "books" && !(src === "sermons" && main)) continue;
      if (src === "books" && !this.commentsOn(rec, b, c)) continue;
      const n = lowerBound(rec.r, hi + 1) - lowerBound(rec.r, lo);
      (src === "books" ? books : sermons).push({ path: rec.p, n: src === "books" ? this.weigh(rec, b, lo, hi) : n });
    }
    const best = (l, max) => {
      const out = [], seen = new Set();
      for (const x of l.sort((p, q) => q.n - p.n)) {
        const d = this.describe(x.path);
        if (seen.has(d.work) || (d.author && seen.has(d.author))) continue; // one from each author
        seen.add(d.work).add(d.author || d.work);
        out.push({ ...d, n: x.n });
        if (out.length === max) break;
      }
      return out;
    };
    const notes = this.notesOn(b, c), listed = new Set(notes.map((x) => x.work));
    return (this._on = { key, notes, sermons: best(sermons, 4), books: best(books.filter((x) => !listed.has(this.describe(x.path).work)), 5), most: best(books, 1)[0], any }); // most: the one "Open a commentary" opens, listed above or not
  }
  // Whether a file is a commentary on a chapter: 3 when it is named for it, 2 when it is on that book of the Bible, 1 when it
  // goes through the chapter among others, 0 when it isn't one. How often it cites the chapter doesn't count by itself: an
  // article that says "John 1:1–18" once cites eighteen verses (a tester's articles stood under "Commentary on John 1", 2026-12-30).
  commentsOn(rec, b, c) {
    const lo = code(b, c, 0), n = lowerBound(rec.r, code(b, c, 999) + 1) - lowerBound(rec.r, lo), name = lastName(rec.p).replace(NAMED, ""), dir = rec.p.slice(0, rec.p.length - lastName(rec.p).length), fm = this.frontmatter(rec.p), s = subjectOf(name, fm, rec);
    const gone = rec.g || [], through = has(gone, lo); // no g: read by an older version, and soon read again
    if (s.chapters.some((x) => x.book === b && c >= x.from && c <= x.to)) return 3;
    // "John 12-21" in a name: a volume on ten chapters, when it has something on this one. (It is read as chapter 12 above, because a file's name can't hold a colon.)
    if (n > 3 && [...name.matchAll(/\b((?:[1-3] )?[A-Z][a-z]+)\.? (\d{1,3}) ?[-–—] ?(\d{1,3})(?![\d:])/g)].some((m) => findBook(m[1]) === b && c >= +m[2] && c <= +m[3])) return 2;
    if (s.chapters.length) return through ? 2 : 0;
    const title = `${ownTitle(name)} ${rec.n?.title || ""}`, on = new Set(rec.on?.length ? rec.on : s.books), books = dir.split("/").slice(-3).join("/");
    const said = !REVIEW.test(title) && (COMMENTS.test(title) || /comm?entar/i.test(dir) || /^comm?entar/i.test(fm?.type || ""));
    if (on.has(b)) {
      if (through) return 2;
      const i = lowerBound(gone, code(b, 0, 0)), l = lowerBound(gone, code(b + 1, 0, 0));
      if (l - i > 2 && (lo < gone[i] || lo > gone[l - 1])) return 0; // the volume or the part on other chapters
      return (n > 3 || fm?.type === "commentary") && (said || onlyNames(ownTitle(name), b) || (sourceOf(rec.p) === "books" && !PAPERS.test(books) && !REVIEW.test(title))) ? 2 : 0;
    }
    if (through) return 1;
    // One on the whole Bible, or one that doesn't say in its name what it is on: then most of what it cites is that book of the Bible.
    return !on.size && said && n > 7 && (ON_ALL.test(title) || (lowerBound(rec.r, code(b + 1, 0, 0)) - lowerBound(rec.r, code(b, 0, 0))) * 2 > rec.r.length) ? 1 : 0;
  }
  // The vault's own notes and commentaries on a chapter: first those named for it, then those on its book of the Bible, then
  // others that go through it. Sermons have a list of their own; quotes, illustrations and prayers don't count.
  notesOn(b, c) {
    const lo = code(b, c, 0), hi = code(b, c, 999), found = new Map();
    for (const rec of this.recs.values()) {
      const src = rec.p[0] === "/" ? null : sourceOf(rec.p);
      if (src !== "books" && src !== "study" && src !== "other") continue;
      const rank = this.commentsOn(rec, b, c);
      if (!rank) continue;
      const n = lowerBound(rec.r, hi + 1) - lowerBound(rec.r, lo), fm = this.frontmatter(rec.p), d = this.describe(rec.p);
      if (fm?.title && fm.type === "commentary") d.title = String(fm.title);
      const key = plain(d.title), was = found.get(key); // a split book, or a second copy, is one row
      if (!was || rank > was.rank || (rank === was.rank && n > was.n)) found.set(key, { ...d, n, rank });
    }
    return [...found.values()].sort((x, y) => y.rank - x.rank || y.n - x.n || (x.title < y.title ? -1 : 1));
  }
  headingsOf(work) {
    const m = (this._heads ??= new Map());
    let x = m.get(work.key);
    if (!x) { x = this.headings(work.parts); m.set(work.key, x); x.catch(() => m.delete(work.key)); if (m.size > 8) m.delete(m.keys().next().value); }
    return x;
  }
  // The headings of a book. "WCF", "1" and "Of the Holy Scripture", set one under the other, are one heading.
  async headings(parts) {
    let all = [];
    const out = [], texts = new Map();
    for (const p of parts) {
      const text = await this.read(p.path), from = bodyStart(text);
      texts.set(p.path, text);
      let end = -1;
      for (const m of text.matchAll(/^(#{1,4}) +(.+)$/gm)) {
        const t = unstick(tidy(m[2]).replace(/[*_#]+/g, "").trim());
        if (m.index < from || !t || / — Part \d+$/.test(t)) continue;
        if (p !== parts[0] && end < 0 && t === all[0]?.text) { end = m.index + m[0].length; continue; } // the book's title again, at the top of each part
        all.push({ path: p.path, at: m.index, end: m.index + m[0].length, level: m[1].length, text: t, next: end >= 0 && !text.slice(end, m.index).trim() }); // next: nothing stands between it and the one before
        end = m.index + m[0].length;
        if (all.length >= 6000) break;
      }
    }
    // Some books number their verses or chapters on plain lines, and have next to no headings.
    if (all.length < 3) {
      const lines = [...texts].flatMap(([path, text]) => plainHeads(text, bodyStart(text)).map((m) => ({ path, at: m.index, end: m.index + m[0].length, level: 4, text: tidy(m[0]).replace(/\.$/, "") })));
      if (lines.length > 2) { const order = new Map(parts.map((p, i) => [p.path, i])); all = [...all, ...lines].sort((a, b) => order.get(a.path) - order.get(b.path) || a.at - b.at); }
    }
    for (let i = 0; i < all.length; i++) {
      const x = { ...all[i] }, label = LABEL.exec(x.text);
      let words = label ? x.text.replace(/[:.]$/, "") : "", bare = !!label && !label[1];
      if (label && label[1] && !label[2] && all[i + 1]?.next && all[i + 1].path === x.path && LABEL.exec(all[i + 1].text)?.[2] && !LABEL.exec(all[i + 1].text)[1]) words += ` ${all[++i].text.replace(/[:.]$/, "")}`; // "WCF" + "1"
      const y = all[i + 1];
      if (words && y?.next && y.path === x.path && !LABEL.test(y.text)) { x.text = `${words}${bare ? "." : ":"} ${y.text}`; x.level = Math.min(x.level, y.level); i++; } else if (words) { const t = titleLine(texts.get(x.path), all[i].end); x.text = t ? `${words}${bare ? "." : ":"} ${t}` : words; }
      out.push(x);
    }
    return out;
  }

  // ------------------------------------------------------------ searching documents

  async searchDocs(query, src, live, onHits) {
    let { terms } = query;
    const ref = query.ref && !query.ref.bare ? query.ref : query.tail;
    const lo = ref && code(ref.book, ref.chapter, ref.from), hi = ref && code(ref.book, ref.chapter, ref.from ? ref.to : 999);
    const mine = [...this.recs.values()].filter((r) => (r.p[0] === "/" ? "far" : sourceOf(r.p)) === src && (!ref || hasRange(r.r, lo, hi)));
    let cand = mine.filter((r) => canMatch(r, terms));
    if (!cand.length && terms.length) { terms = openEnded(terms); cand = mine.filter((r) => canMatch(r, terms)); }
    // Hundreds of large books can cite one passage. The likeliest are read now; the rest open at the passage when chosen.
    let rest = [];
    const far = ref ? cand.filter((r) => r.p[0] === "/") : [];
    if (far.length > 40) {
      const rank = new Map(far.map((r) => [r, this.weigh(r, ref.book, lo, hi)]));
      far.sort((a, b) => rank.get(b) - rank.get(a));
      rest = far.slice(40);
      const later = new Set(rest);
      cand = cand.filter((r) => !later.has(r));
    }
    // A common word is in nearly every book of a large collection: those named for it come first, and the search stops at FAR_MOST.
    if (src === "far" && !ref) { const named = new Map(cand.map((r) => [r, terms.filter((t) => t.words.every((w) => ` ${plain(r.p.split("/").pop())} `.includes(` ${w} `))).length])); cand.sort((a, b) => named.get(b) - named.get(a)); }
    const out = rest.map((r) => ({ ...this.describe(r.p), r })).filter((d) => this.allWorks().get(d.work)?.parts.some((x) => x.path === d.path))
      .map(({ r, ...d }) => ({ ...d, score: -60 + Math.min(20, this.weigh(r, ref.book, lo, hi) / 10), hits: [], best: null, terms: [], snippet: "", unread: true }));
    let tick = performance.now();
    for (const rec of cand) {
      if (!live()) return null;
      if (src === "far" && !ref && out.length >= FAR_MOST) { out.capped = true; break; }
      const d = this.describe(rec.p), work = this.allWorks().get(d.work);
      if (work && !work.parts.some((x) => x.path === rec.p)) continue; // cover note of a split book
      let text;
      try { text = await this.read(rec.p); } catch { continue; }
      const from = bodyStart(text), nameWords = plain(`${d.title} ${d.author} ${d.keys}`);
      const named = terms.length > 0 && terms.every((t) => ` ${nameWords} `.includes(` ${t.words.join(" ")}${t.star ? "" : " "}`));
      let hits, score = named ? 60 : 0;
      if (ref) {
        hits = [];
        walk(text.slice(from), null, (r) => {
          if (r.book === ref.book && r.c === ref.chapter && (!ref.from || (r.v && r.v <= ref.to && r.to >= ref.from))) hits.push({ at: from + r.at, end: from + r.end, span: 0 });
        });
        if (work) ownRefs(work.on || titleBooks(work.title), text, from, (r) => { if (r.c === ref.chapter && r.book === ref.book && (ref.from ? r.v && r.v <= ref.to && r.to >= ref.from : !r.v)) hits.push({ at: r.at, end: r.end, span: 0 }); });
        hits.sort((a, b) => a.at - b.at);
        if (hasRange(rec.t, lo, hi)) score += 100;
        else if (work?.on?.has(ref.book)) score += 45;
        if (terms.length && !named && !findPassages(text, from, terms).length) score -= 20;
      } else hits = findPassages(text, from, terms);
      if (!hits.length && !named && !(ref && score >= 100)) {
        if (ref) continue;
        // All the words are in the note, but far apart: only worth showing for very short notes.
        if (text.length > 3000 || terms.length < 2 || terms.some((t) => t.words.length > 1)) continue;
        score -= 40;
      }
      const best = hits.length ? hits.reduce((a, b) => (b.span < a.span ? b : a)) : null;
      if (best) score += 30 - Math.min(25, best.span / 14) + Math.min(10, Math.log2(hits.length + 1) * 2);
      if (d.flag === "Unreviewed article") score -= 5;
      out.push({ ...d, score, hits, best, terms, snippet: best ? snippet(text, from, best) : d.about || tidy(text.slice(from, from + 240)) });
      if (performance.now() - tick > 16) { onHits(out); await pause(); tick = performance.now(); }
    }
    return out;
  }


}

const openEnded = (terms) => terms.map((t, i) => (i === terms.length - 1 ? { ...t, star: true } : t));

// Transliterations differ between books, so "hesed", "chesed" and "khesed" all meet here.
function spoken(s, hebrew) {
  s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
  if (hebrew) s = s.replace(/ch|kh/g, "h").replace(/ts|tz/g, "z").replace(/th/g, "t").replace(/ph/g, "f").replace(/w/g, "v").replace(/q/g, "k").replace(/ei|ey/g, "e").replace(/h$/, "");
  return s.replace(/([a-z])\1/g, "$1");
}

// ---------------------------------------------------------------- small DOM helpers

function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split(".");
  const el = document.createElement(name || "div");
  if (cls.length) el.className = cls.join(" ");
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "text") el.textContent = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
const icon = (name) => { const s = h("span.lib-icon", { "aria-hidden": "true" }); setIcon(s, name); return s; };
const iconButton = (name, label, onclick, cls = "") => h(`button.lib-ib${cls}`, { type: "button", "aria-label": label, onclick }, icon(name));

function marked(text, terms) {
  const el = h("span");
  if (!terms.length) { el.textContent = text; return el; }
  let at = 0;
  for (const m of termHits(terms, text)) {
    if (!m[0]) break;
    el.append(text.slice(at, m.index), h("mark", { text: m[0] }));
    at = m.index + m[0].length;
  }
  el.append(text.slice(at));
  return el;
}
const nf = new Intl.NumberFormat("en-US");
const plural = (n, one, many = severalOf(one)) => `${nf.format(n)} ${n === 1 ? one : many}`;

