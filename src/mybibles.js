// ---------------------------------------------------------------- a Bible someone already has
// Many people keep a Bible in their vault as notes, one for each chapter or book, or have one as a file. The ones in the
// vault are found by their names, checked by their verses and used by themselves. Nothing in the notes is changed: the
// text is read once into the plugin's own folder, and again when the notes change. pages.js keeps what the page looks like.

const KNOWN = [
  ["ESV", "English Standard Version"], ["NIV", "New International Version"], ["NIRV", "New International Reader's Version"], ["TNIV", "Today's New International Version"], ["NASB95", "New American Standard Bible 1995"], ["NASB20", "New American Standard Bible 2020"], ["NASB", "New American Standard Bible"], ["NASU", "New American Standard Bible 1995"],
  ["CSB", "Christian Standard Bible"], ["HCSB", "Holman Christian Standard Bible"], ["NLT", "New Living Translation"], ["NKJV", "New King James Version"], ["NRSVUE", "New Revised Standard Version Updated Edition"], ["NRSV", "New Revised Standard Version"], ["RSV2CE", "Revised Standard Version, Second Catholic Edition"], ["RSVCE", "Revised Standard Version, Catholic Edition"], ["RSV", "Revised Standard Version"],
  ["LSB", "Legacy Standard Bible"], ["NET", "New English Translation"], ["AMP", "Amplified Bible"], ["MSG", "The Message"], ["CEV", "Contemporary English Version"], ["GNT", "Good News Translation"], ["GNB", "Good News Bible"], ["NCV", "New Century Version"], ["WEB", "World English Bible"], ["WEBUS", "World English Bible"], ["LEB", "Lexham English Bible"], ["LSV", "Literal Standard Version"], ["MEV", "Modern English Version"], ["TLB", "The Living Bible"],
  ["NAB", "New American Bible"], ["NABRE", "New American Bible, Revised Edition"], ["NJB", "New Jerusalem Bible"], ["NEB", "New English Bible"], ["REB", "Revised English Bible"], ["CJB", "Complete Jewish Bible"], ["TLV", "Tree of Life Version"], ["JPS", "Jewish Publication Society Bible"], ["KJV", "King James Version"], ["AKJV", "Authorized King James Version"], ["BSB", "Berean Standard Bible"], ["ASV", "American Standard Version"], ["YLT", "Young's Literal Translation"],
  ["RVR1960", "Reina-Valera 1960"], ["RVR60", "Reina-Valera 1960"], ["RV1909", "Reina-Valera 1909"], ["NVI", "Nueva Versión Internacional"], ["LBLA", "La Biblia de las Américas"], ["NBLA", "Nueva Biblia de las Américas"], ["NTV", "Nueva Traducción Viviente"], ["NBV", "Nueva Biblia Viva"], ["LSG", "Louis Segond"], ["ELB", "Elberfelder Bibel"], ["LUT", "Lutherbibel"], ["SCH2000", "Schlachter 2000"], ["ARA", "Almeida Revista e Atualizada"], ["ACF", "Almeida Corrigida Fiel"], ["NVT", "Nova Versão Transformadora"], ["HSV", "Herziene Statenvertaling"], ["NBG", "NBG-vertaling 1951"], ["SBLGNT", "SBL Greek New Testament"], ["THGNT", "Tyndale House Greek New Testament"], ["NA28", "Nestle-Aland 28"], ["NA27", "Nestle-Aland 27"], ["UBS5", "UBS Greek New Testament"], ["TR", "Textus Receptus"], ["RP", "Byzantine Greek New Testament"], ["LXX", _t("Septuagint")], ["WLC", "Westminster Leningrad Codex"], ["BHS", "Biblia Hebraica Stuttgartensia"], ["CUV", "Chinese Union Version"], ["KRV", "Korean Revised Version"],
];
// The version a file or folder names, in short letters or in full.
function versionIn(text) {
  const words = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  return KNOWN.find(([tag]) => words.includes(` ${tag.toLowerCase()} `)) || [...KNOWN].sort((a, b) => b[1].length - a[1].length).find(([, name]) => words.includes(` ${name.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `)) || null;
}

// "The Revelation of John", "Gospel of Matthew", and small slips such as "Collosians", which are common in shared Bibles.
const apart = (a, b) => { let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; } return row[b.length]; };
function nearBook(s) {
  const plain = s.replace(/^the /i, "").replace(/^(?:gospel|book|epistle|letter|prophecy)s? (?:of |to (?:the )?|according to )?(?:st\.? |saint )?/i, "").replace(/ of (?:st\.? |saint )?(?:john|solomon|songs|jesus christ|the apostles|jeremiah|moses|david)\b.*$/i, "").replace(/ of songs$/i, ""), b = plain !== s ? findBook(plain) : -1;
  if (b >= 0) return b;
  const key = squash(s), num = /^\d*/.exec(key)[0], w = key.slice(num.length);
  if (w.length < 6 || !/^[a-z]+$/.test(w)) return -1;
  return BOOKS.findIndex(([name]) => { const k = squash(name), n = /^\d*/.exec(k)[0], x = k.slice(n.length); return n === num && x[0] === w[0] && Math.abs(x.length - w.length) <= 2 && apart(x, w) <= (w.length >= 9 ? 2 : 1); });
}
const bookIn = (s) => {
  if (/^\W*0?[1-4][\W_]*esdras/i.test(s)) return -1; // 1 and 2 Esdras are not Ezra
  s = s.replace(/^\s*\d{1,3}\s*[-_.–]\s*(?=\S)/, "").replace(/^\s*0\d\s+(?=\S)/, "").replace(/_/g, " ").trim();
  let b = findBook(s);
  // "43 John" is the forty-third book, while "1 John" is John's first letter.
  if (b < 0) { const m = /^(\d{1,2})\s+(.+)$/.exec(s); if (m) b = findBook(m[2]); if (b < 0) b = nearBook(s); if (b < 0 && m) b = nearBook(m[2]); }
  return b >= 0 && squash(s).replace(/^\d+/, "").length >= 2 ? b : -1;
};
// What a note's name says: which book and chapter, and what is left over, such as a version's letters.
function chapterName(path) {
  const bits = path.replace(/\.[^./]+$/, "").split("/"), name = bits[bits.length - 1].replace(/_/g, " ").trim(), up = bits[bits.length - 2] || "", root = (n) => bits.slice(0, n).join("/");
  const cut = (n) => { while (n > 0 && /^(?:the )?(?:old|new) testament\b|^(?:ot|nt)$|^\d*\s*[-.]?\s*(?:old|new) testament$|^(?:books?|chapters?|law|history|poetry|wisdom|prophets|gospels|epistles|letters|pentateuch)$/i.test(bits[n - 1].replace(/^\d+\s*[-.]?\s*/, ""))) n--; return n; };
  const upBook = up ? bookIn(up) : -1, only = /^(?:chapter|ch\.?|kapitel|cap(?:ítulo)?\.?)?\s*0*(\d{1,3})$/i.exec(name);
  if (only && upBook >= 0) return { book: upBook, chapter: +only[1], root: root(cut(bits.length - 2)), rest: "" };
  // "Genesis 1", "Gen-01", "01 - Genesis 001", "1 Samuel 3 (NIV)", "NIV Genesis 1"
  const m = /^(.*?[a-zà-ÿ.])[\s\-–.]*0*(\d{1,3})(?!\d)(?:\s*[([\-–,]?\s*([a-z0-9 ]{2,40}?)[)\]]?)?$/i.exec(name);
  if (m) {
    let left = m[1], rest = m[3] || "", b = bookIn(left);
    if (b < 0) { const v = /^\W*([A-Za-z0-9]{2,8})[\s)\]\-–]+(.+)$/.exec(left); if (v && versionIn(v[1])) { rest = v[1]; b = bookIn(left = v[2]); } }
    if (b >= 0 && +m[2] >= 1 && +m[2] <= BOOKS[b][2] + 1) return { book: b, chapter: +m[2], root: root(cut(upBook === b ? bits.length - 2 : bits.length - 1)), rest };
  }
  // A whole book in one note
  const w = /^(.+?)(?:\s*[([\-–]\s*([a-z0-9]{2,8})[)\]]?)?$/i.exec(name), b = w ? bookIn(w[1].replace(/^\d{2}(?=[a-z])/i, "")) : -1;
  return b >= 0 && (squash(w[1].replace(/^\W*\d{1,2}\s*[-.–]?\s*(?=[a-z])/i, "")).length > 2 || USFM[w[1].toUpperCase()] === b || /^ps$/i.test(w[1])) ? { book: b, chapter: 0, root: root(cut(b === upBook ? bits.length - 2 : bits.length - 1)), rest: w[2] || "" } : null;
}

// ------------------------------------------------------------ verses out of a note

const justWords = (t) => t.replace(/\[\[[GH]\d+[a-z]?\]\]|[{<([][GH]\d{1,5}[a-z]?[})>\]]|<S>\d+<\/S>/gi, "").replace(/<!--[\s\S]*?-->|%%[\s\S]*?%%/g, " ").replace(/\[\^[^\]]+\]/g, "").replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, (_, x) => (/^(?:[a-z]|\d+|[*†‡])$/i.test(x.trim()) ? "" : x)).replace(/\[([^\]]*)\]\([^)]*\)/g, (_, x) => (/^(?:[a-z]|\d+|[*†‡])$/i.test(x.trim()) ? "" : x)).replace(/<sup[^>]*>.*?<\/sup>/gi, "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/(^|\s)\^[\w-]+\s*$/gm, " ").replace(/^#{1,6}\s.*$/gm, " ").replace(/^\s*(?:>|[-*+]\s)\s?/gm, "").replace(/^\s*(?:---+|\*\*\*+|___+)\s*$/gm, " ").replace(/^\s*(?:←|<<|»|→|>>).*$/gm, " ").replace(/(\*\*|__|==|~~)(?=\S)(.+?)\1/g, "$2").replace(/(^|[\s"“‘(—])[*_](?=\S)([^*_\n]+?)[*_](?=[\s.,;:!?"”’)—]|$)/g, "$1$2").replace(/\\([^\w\s])/g, "$1").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").replace(/\s+([,.;:!?])/g, "$1").trim();
const SUPER = "⁰¹²³⁴⁵⁶⁷⁸⁹", unSuper = (s) => [...s].map((c) => SUPER.indexOf(c)).join("");
// The ways people mark a verse, each giving where the mark is and the verse it names.
const MARKSOwn = [
  /^#{1,6}[ \t]*(?:\[+)?(?:[1-3]?[ \t]?[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .]*?[ \t]+)?(?:\d{1,3}[:.])?[vV]?(?:erse)?[ \t.]?(\d{1,3})(?:\]+)?\b[ \t.:]*(?:\^[\w-]+)?/gm,
  /<sup[^>]*>\s*(?:<[^>]+>|\*\*|\[){0,8}\s*(\d{1,3})\s*(?:<\/[^>]+>|\*\*|\]|&nbsp;){0,8}\s*<\/sup>/gi,
  /(?:\*\*|__)\s*\[?(?:\d{1,3}:)?(\d{1,3})\]?[.:]?\s*(?:\*\*|__)/g,
  /^[ \t]*(?:[-*>+][ \t]+)*(?:\*\*|__)?(?:[1-3]?[ \t]?[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ ]*?[ \t]+)?\d{1,3}[:.](\d{1,3})(?:\*\*|__)?\b[ \t.:\-–|]*/gm,
  /\\?\[(\d{1,3})\\?\](?!\()/g,
  /\[(?:\*\*|\\\[)?(?:\d{1,3}:)?(\d{1,3})(?:\*\*|\\\])?\]\([^)\s]*(?:\s"[^"]*")?\)/g,
  /\^(\d{1,3})\^/g,
  /([⁰¹²³⁴⁵⁶⁷⁸⁹]{1,3})/g,
  /\[\[[^\]|]*[#^|]\^?v?(\d{1,3})(?:\|[^\]]*)?\]\]/g,
  /^[ \t]*(?:[-*>+][ \t]+)*(\d{1,3})[).:\]]?[ \t]+(?=\S)/gm,
  /(?:^|[\s.,;:!?"”’)])(\d{1,3})(?=[ \u00a0]?["“‘'(—–-]?\p{L})/gmu,
];
const evenLinks = (t) => (t.split("[[").length - t.split("]]").length > 50 ? t.replaceAll("[[", "") : t); // and so would thousands of links that never end
const fewSpaces = (t) => evenLinks(t).replace(/[ \t\u00a0]{4,}/g, "    "); // a line with thousands of spaces would take minutes to look through
function versesOf(text, want = 0) {
  text = fewSpaces(text).replace(/^\uFEFF/, "").replace(/^---\r?\n[\s\S]*?\n---\s*\n?/, "").replace(/\r/g, "").replace(/^\[\^[^\]]+\]:.*$/gm, "").replace(/^#{1,3}[ \t]+\S.{0,80}$/gm, (l) => { const m = /^#+\s+(.*\S)\s\s*\d{1,3}$/.exec(l.replace(/\s+/g, " ").trim()); return m && bookIn(m[1]) >= 0 ? "" : l; });
  let best = [], score = 0;
  for (const re of MARKSOwn) {
    const at = [];
    let last = 0;
    for (const m of text.matchAll(re)) {
      const v = +(SUPER.includes(m[1][0]) ? unSuper(m[1]) : m[1]);
      // The next verse, or one or two later where a version leaves a verse out.
      if (v === 1 && last === 1) { at[0] = { v, from: m.index, to: m.index + m[0].length }; continue; } // the first was the chapter's own heading
      if (v === 2 && last === 2 && at.length === 1) at[0].v = 1; // the chapter's number stood where the first verse's would
      if (v === last + 1 || (v === 2 && at.length === 1 && at[0].v === 1 && last === 2) || (v > last && v <= last + 3 && last)  || (!last && v === 2)) { at.push({ v, from: m.index, to: m.index + m[0].length }); last = v; }
    }
    if (!at.length) continue;
    const out = [];
    at.forEach((x, i) => { out[x.v - 1] = versePage(text.slice(x.to, i + 1 < at.length ? at[i + 1].from : text.length)); });
    if (out.length) out[out.length - 1] = out[out.length - 1].replace(/(?:\s|\u0001[PhuwlE][^\u0002]*\u0002)+$/, ""); // nothing comes after them
    // The first verse often goes without its number, or has the chapter's.
    const over = versePage(text.slice(0, at[0].from), true);
    if (at[0].v === 2) { const first = over.replace(/^((?:\u0001[^\u0002]*\u0002|\s)*)\d{1,3}\s*/, "$1"); if (unhide(first).trim().length > 8) out[0] = first; } else if (at[0].v === 1) out[0] = `${(over.match(HIDDEN_MARK) || []).filter((x) => "huwl".includes(x[1])).join("")}${out[0]}`;
    const n = out.filter((t) => { const l = t ? unhide(t).length : 0; return l > 3 && l < 900; }).length;
    if (n > score) { score = n; best = out; }
    if (want && n >= want - 1) break;
  }
  return Array.from(best, (t) => t || "");
}
// Verses given at their end, as "In the beginning God created… ^1".
function versesByBlock(text) {
  const out = [];
  for (const m of fewSpaces(text).replace(/^---\r?\n[\s\S]*?\n---\s*\n?/, "").matchAll(/^(.*\S)[ \t]+\^v?(\d{1,3})[ \t]*$/gm)) if (!out[m[2] - 1]) out[m[2] - 1] = justWords(m[1].replace(/^\W*\d{1,3}\W*\s*/, ""));
  return Array.from(out, (t) => t || "");
}
const chapterVerses = (text, want) => { const a = versesOf(text, want), n = (x) => x.filter(Boolean).length; if (want && n(a) >= want - 1) return a; const b = versesByBlock(text); return n(b) > n(a) ? b : a; };
// A whole book in one note: cut at the headings that count 1, 2, 3.
function bookChapters(text, b) {
  text = fewSpaces(text);
  const at = [];
  for (const level of [1, 2, 3, 4]) {
    at.length = 0;
    for (const l of text.matchAll(new RegExp(`^#{${level}}[ \\t][^\\n]{0,200}$`, "gm"))) { const n = /(?:^|\s)0*(\d{1,3})$/.exec(l[0].trimEnd()), m = n && { 1: n[1], index: l.index, 0: l[0] }; if (!m) continue; if (+m[1] === at.length + 1) at.push({ from: m.index, to: m.index + m[0].length }); }
    if (at.length >= Math.max(1, BOOKS[b][2] - 1)) break;
  }
  return at.length ? at.map((x, i) => text.slice(x.to, at[i + 1]?.from)) : BOOKS[b][2] === 1 ? [text] : [];
}

// ------------------------------------------------------------ Bibles in the vault

const inBible = (path) => { for (const [root, rest] of BIBLE_ROOTS.values()) if ((!root || path.startsWith(`${root}/`)) && /\.md$/i.test(path)) { if (root && path === `${root}/${root.split("/").pop()}.md`) return true; if (root && /\/footnotes?\b/i.test(path.slice(root.length))) return true; const x = chapterName(path); if (x && x.root === root && x.rest.toLowerCase() === rest) return true; } return false; };
function vaultBibles(files) {
  const sets = new Map();
  for (const f of files) {
    if (isPrivate(f.path) || leftOut(f.path)) continue;
    const x = chapterName(f.path);
    if (!x) continue;
    const k = `${x.root}|${x.rest.toLowerCase()}`;
    if (!sets.has(k)) sets.set(k, { key: k, root: x.root, rest: x.rest, files: [], books: new Set() });
    const s = sets.get(k); s.files.push({ f, ...x }); s.books.add(x.book);
  }
  // One gospel's worth of chapters is enough to be a Bible, or five whole books.
  return [...sets.values()].filter((s) => s.files.filter((x) => x.chapter).length >= 20 || s.files.filter((x) => !x.chapter).length >= 5);
}
const countVerses = (books) => books.reduce((n, B) => n + (B || []).reduce((m, C) => m + (C || []).filter(Boolean).length, 0), 0);
const whole = (books) => BOOKS.map(([, , n], b) => Array.from({ length: Math.max(n, books[b]?.length || 0) }, (_, c) => Array.from(books[b]?.[c] || [], (t) => t || "")));

// Notes with a numbered list in each look like chapters. In a Bible the chapters end at the right verse, in any language.
async function endsRight(lib, books) {
  const known = await lib?.prime?.().catch(() => null); if (!known?.some((B) => B?.length)) return true;
  let same = 0, all = 0;
  books.forEach((B, b) => B?.forEach((C, c) => { const n = known[b]?.[c]?.length; if (!n || !C?.some(Boolean)) return; all++; if (Math.abs(C.length - n) <= 2) same++; }));
  return !all || same >= all * 0.6;
}
async function readVaultBible(app, set, go = () => {}, lib = null) {
  const books = [], names = new Map(), spots = new Map();
  // Footnotes can be in notes of their own, such as "Footnotes for John 3".
  const open = async (name) => {
    const k = name.split("/").pop().replace(/\.md$/i, "").toLowerCase();
    if (!names.size) for (const f of app.vault.getMarkdownFiles?.() || []) if (!isPrivate(f.path) && !privateName(f.path)) names.set(lastName(f.path).replace(/\.md$/i, "").toLowerCase(), f);
    if (!spots.has(k)) { if (spots.size > 40) spots.clear(); spots.set(k, names.has(k) ? noteSpots(await app.vault.cachedRead(names.get(k))) : null); }
    return spots.get(k);
  }, read = async (f) => notesPage(await app.vault.cachedRead(f), open);
  // Three chapters are looked at first. Notes about a chapter are not a Bible.
  const tries = [...set.files].sort((a, b) => a.f.path.localeCompare(b.f.path)).filter((x, i, l) => [0, l.length >> 1, l.length - 1].includes(i)); let good = 0;
  for (const x of tries) { const t = await read(x.f), v = x.chapter ? chapterVerses(t) : bookChapters(t, x.book).flatMap((c) => chapterVerses(c)), n = v.filter(Boolean).length; if (n >= 5 || (n >= 2 && n >= v.length - 1)) good++; }
  if (good < Math.min(2, tries.length)) return null;
  let i = 0;
  for (const x of set.files) {
    const text = await read(x.f);
    if (x.chapter) { const v = chapterVerses(text); if (!(books[x.book]?.[x.chapter - 1]?.filter(Boolean).length >= v.filter(Boolean).length)) (books[x.book] ??= [])[x.chapter - 1] = v; } else bookChapters(text, x.book).forEach((c, n) => { (books[x.book] ??= [])[n] ??= chapterVerses(c); });
    if (++i % 25 === 0) { go(i, set.files.length); await new Promise((r) => setTimeout(r)); }
  }
  const n = countVerses(books);
  if (n < 300 || !(await endsRight(lib, books))) return null;
  const all = whole(books); return { page: takeMarks(all), books: all, verses: n };
}
// Three verses of some well-known versions, as fingerprints, for a Bible whose folder doesn't say which it is: John 3:16, Romans 1:1
// and, where those two aren't enough, Exodus 20:2. One verse alone proves nothing: the Legacy Standard Bible has John 3:16 word for
// word as the New American Standard of 1995 has it, and the Revised Standard as the English Standard.
const VERSE_PRINTS = [["ESV", "ie4mru", "i6y35e"], ["RSV", "ie4mru", "1lp7a3o"], ["NIV", "1sryb7k", "za5wrj"], ["NLT", "1yx8o9g", "1ei43sa"], ["CSB", "1tm2xg6", "rk29pz"], ["HCSB", "1tm2xg6", "frncfy"], ["NASB95", "zf33nf", "18p5myz"], ["LSB", "zf33nf", "a8f1nx"], ["NASB20", "oqew3q", "18p5myz"], ["NKJV", "1j9yqz", "ns963e"], ["KJV", "lbvc06", "th85bc"], ["ASV", "114acy1", "th85bc", "15rle3n"]];
const verseHash = (t) => { let a = 0x811c9dc5; for (const c of t.toLowerCase().replace(/[^a-z]/g, "")) a = Math.imul(a ^ c.charCodeAt(0), 0x01000193) >>> 0; return a.toString(36); };
function toldByVerses(books) {
  const [john, romans, exodus] = [[42, 2, 15], [44, 0, 0], [1, 19, 1]].map(([b, c, v]) => books[b]?.[c]?.[v] || "");
  const x = VERSE_PRINTS.find(([tag, j, r, e]) => j === verseHash(john) && (r === verseHash(romans) || (tag === "LSB" && /yahweh/i.test(exodus))) && (!e || !exodus || e === verseHash(exodus)) && (tag !== "NASB95" || !/yahweh/i.test(exodus)));
  return x ? KNOWN.find(([tag]) => tag === x[0]) : null;
}
const scriptOf = (books) => { const t = unhide(books.flatMap((B) => (B || []).slice(0, 1).flatMap((C) => (C || []).slice(0, 2))).join(" ")).slice(0, 3000), l = (t.match(/\p{L}/gu) || []).length || 1; return (t.match(/[\u0370-\u03ff\u1f00-\u1fff]/g) || []).length > l * 0.6 ? "el" : (t.match(/[\u05d0-\u05ea]/g) || []).length > l * 0.6 ? "he" : (t.match(/[\u0700-\u074f\u0600-\u06ff]/g) || []).length > l * 0.6 ? "ar" : ""; };
const tellBible = (books) => { const tongue = scriptOf(books); if (tongue === "el") return books[0]?.[0]?.length ? ["LXX", _t("Greek Old Testament")] : [_t("My Greek"), _t("Greek New Testament")]; if (tongue === "he") return [_t("My Hebrew"), _t("Hebrew Bible")]; return toldByVerses(books); };
// What the folder or the first note calls it. A folder further out has to write a short name as one: "Web" is a folder, WEB is a Bible.
function saidVersion(app, set) {
  const fm = app.metadataCache.getFileCache(set.files[0].f)?.frontmatter || {}, [last, ...out] = set.root.split("/").reverse();
  for (const s of [set.rest, last, ...out, fm.translation, fm.version, fm.bible]) { const v = typeof s === "string" && s && versionIn(s); if (v && (!out.includes(s) || new RegExp(`(?<![A-Za-z0-9])${v[0]}(?![A-Za-z0-9])`).test(s) || s.toLowerCase().includes(v[1].toLowerCase()))) return v; }
  return null;
}
async function nameVaultBible(app, set, books = []) {
  const told = saidVersion(app, set) || tellBible(books); if (told) return told;
  const last = set.root.split("/").pop() || "";
  return /^(?:the |my |holy )*bibles?$/i.test(last) || !last ? [_t("Mine"), _t("Bible in my vault")] : [last.length <= 10 ? last : last.split(/\s+/).map((w) => w[0]).join("").toUpperCase().slice(0, 6), last];
}

Object.assign(Library.prototype, {
  async keepBible({ books, page = null, name, tag, from = "", key = "", stamp = "" }) {
    const { plugin } = this, { adapter } = this.app.vault, list = (plugin.data.myBibles ??= []), had = key && list.find((x) => x.key === key), slug = squash(tag) || "mine";
    let id = had?.id || `own-${slug}`; for (let i = 2; !had && list.some((x) => x.id === id); i++) id = `own-${slug}${i}`;
    const dir = this.asset("bibles"); if (!(await adapter.exists(dir))) await adapter.mkdir(dir);
    await adapter.write(this.asset(`bibles/${id}.json`), JSON.stringify(books));
    await this.keepPage(id, page); await this.dropLinks(id); const lang = scriptOf(books); if (had) Object.assign(had, { stamp, lang }); else list.push({ id, name, tag, from, key, stamp, lang, named: 1 });
    this.bibles.delete(id); plugin.keep(); await plugin.findBibles();
    return id;
  },
  async forgetBible(id) {
    const { plugin } = this, x = plugin.data.myBibles.find((y) => y.id === id), { adapter } = this.app.vault;
    plugin.data.myBibles = plugin.data.myBibles.filter((y) => y.id !== id);
    if (x?.key) (plugin.data.notBibles ??= []).push(x.key); // so it isn't found again by itself
    if (await adapter.exists(this.asset(`bibles/${id}.json`))) await adapter.remove(this.asset(`bibles/${id}.json`)); await this.keepPage(id); await this.dropLinks(id);
    this.bibles.delete(id); plugin.keep(); useRoots(plugin); await plugin.findBibles(); await this.refresh();
  },
});
function useRoots(plugin) { BIBLE_ROOTS.clear(); for (const x of plugin.data.myBibles || []) if (x.key) { const i = x.key.lastIndexOf("|"); BIBLE_ROOTS.set(x.key, [x.key.slice(0, i), x.key.slice(i + 1)]); } for (const key of Object.values(plugin.data.bibleNotes || {})) { const i = key.lastIndexOf("|"); BIBLE_ROOTS.set(key, [key.slice(0, i), key.slice(i + 1)]); } }
// Until 0.9.12 a Bible was named by John 3:16 alone. A name given that way, that its other verses don't bear out, is put right, once.
async function rightName(plugin, set, x) {
  if (x.named) return null; const print = VERSE_PRINTS.find(([tag]) => tag === x.tag), was = KNOWN.find(([tag]) => tag === x.tag);
  if (!print || x.name !== was[1] || saidVersion(plugin.app, set)) { x.named = 1; return null; }
  const books = await plugin.lib.bible(x.id).catch(() => null); if (!books) return null;
  x.named = 1; plugin.keep(); if (verseHash(books[42]?.[2]?.[15] || "") !== print[1] || toldByVerses(books)?.[0] === x.tag) return null;
  [x.tag, x.name] = await nameVaultBible(plugin.app, set, books); return [was[1], x.name];
}
// Looks through the names in the vault for a Bible, reads a new one, and reads one again whose notes have changed.
async function meetBibles(plugin, say = (t) => new Notice(t, 8000)) {
  const { app, data, lib } = plugin, new_ = [], put = [], KEY = "christian-library-bibles-read", here = app.loadLocalStorage?.(KEY) || {}; // which state of the notes this device has read: a sync tool may give the same notes another date on each
  for (const set of vaultBibles(app.vault.getMarkdownFiles())) {
    const ours = notesWritten(app, set.root); if (ours) { // written by this plugin, from a Bible that is here
      (data.bibleNotes ??= {})[ours] = set.key; const twice = (data.myBibles || []).find((x) => x.key === set.key); if (twice) await lib.forgetBible(twice.id); // an earlier version, on another device, took them for one more
      continue;
    }
    const had = (data.myBibles || []).find((x) => x.key === set.key), stamp = `2 ${set.files.length} ${Math.max(...set.files.map((x) => x.f.stat.mtime))}`;
    const right = had && await rightName(plugin, set, had).catch((e) => { console.error("Library: name of a Bible not checked", e); return null; }); if (right) put.push(right);
    if ((data.notBibles || []).includes(set.key) || (had && [had.stamp, here[had.id]].includes(stamp) && await app.vault.adapter.exists(lib.asset(`bibles/${had.id}.json`)))) continue; // the settings can come to a phone without the Bible itself
    const got = await readVaultBible(app, set, undefined, lib).catch((e) => { console.error("Library: Bible in the vault not read", set.root, e); return null; });
    if (!got) { if (!had) { (data.notBibles ??= []).push(set.key); plugin.keep(); } continue; }
    const [tag, name] = had ? [had.tag, had.name] : await nameVaultBible(app, set, got.books);
    here[await lib.keepBible({ books: got.books, page: got.page, name, tag, from: set.root || _t("your vault"), key: set.key, stamp: (onTouch() && had?.stamp) || stamp })] = stamp; app.saveLocalStorage?.(KEY, here);
    if (!had) new_.push({ tag, name, root: set.root, verses: got.verses });
  }
  useRoots(plugin);
  if (put.length) { plugin.keep(); await plugin.findBibles(); await lib.refresh(); for (const [was, name] of put) say(_t("Your Bible was called {0} by mistake. It is called {1} now. You can change the name in the settings.", was, name)); }
  if (new_.length && !plugin.bare) say(_t("Found in your vault: {0}. Open {1} from the row of Bibles. You can change the name in the settings.", andJoin(new_.map((x) => x.name)), new_.length > 1 ? "them" : "it"));
  return new_;
}

// ------------------------------------------------------------ a Bible in a file

const USFM = Object.fromEntries("GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(" ").map((x, i) => [x, i]));
// The names in a file that weren't understood, each with its number of verses, so that the reader hears of what is missing.
const LOST = new Map(); let unknown = "";
const lostBooks = () => [...LOST].filter(([, n]) => n > 9).map(([k]) => k); // the shortest book has 13 verses
const lostList = (l) => (l.length > 4 ? _t("{0} and {1} more", l.slice(0, 3).join(", "), l.length - 3) : l.join(", "));
const BOOK_NAMES_THAT_WORK = _t("Files with English or Spanish names, or the usual codes, such as GEN and JHN, work.");
const BOOK_SAID = new Map(), anyBook = (x) => {
  unknown = "";
  if (typeof x === "number" || /^\d{1,2}$/.test(x)) return +x >= 1 && +x <= 66 ? +x - 1 : -1;
  const k = String(x).trim(); if (!BOOK_SAID.has(k)) { if (BOOK_SAID.size > 999) BOOK_SAID.clear(); const w = k.replace(/^(first|second|third)\s+(?=\S)/i, (_, x) => `${{ f: 1, s: 2, t: 3 }[x[0].toLowerCase()]} `), b = USFM[w.toUpperCase()] ?? { EZE: 25, SOS: 21, JOE: 28, NAH: 33, CANTICLES: 21 }[w.toUpperCase()] ?? findBook(w); BOOK_SAID.set(k, b < 0 && w.length < 60 && !/gr(?:eek)?\b|greek|^(?:the )?(?:letter|epistle) of jer/i.test(w) ? nearBook(w) : b); }
  const b = BOOK_SAID.get(k); if (b < 0) unknown = k.slice(0, 40); return b;
};
// How many verses each chapter has in the King James order, for files that are only one verse on each line (theWord).
const KJV_COUNTS = "ğęĘĚĠĖĘĖĝĠĠĔĒĘĕĐěġĦĒĢĘĔŃĢģĮĖģīķĠĔğĝīĤĞėėĹĦĢĢĜĢğĖġĚĖęĖğėĞęĠģĝĊĳĖğěĤĐěęĚĤğġĒĨĥĕīĮĦĒģėģģĦĝğīĦđĐđģēĞĦĤĘĔįĈĻĹġĢĐĞĥěĘġĬėķĮĢĶĢĳığěřĚėĤģĐġĭĩĲčĠĖĝģĩĞęĒŁėğĨĐĶĪĸĝĢčĮĥĝıġęĚĔĝĖĠĠĒĝėĖĔĖĕĔėĞęĖēēĚńĝĔĞĴĝČĒĘđĘďěĚģěīėĘġďĿĊĒĜĳĉĭĢĐġĤėğĘğĨęģĹĒĨďęĔĔğčğĞİęĖėĒĖĜĤĕĖČĕđĖěěďęėĴģėĺĞĘĪďėĝĖĬęČęċğčěĠħČęėĝĒčēěğħġĥėĝġīĚĖĳħęĵĮĜĢĒĦĳłĜĝīġĢğĢĢĘĮĕīĝĵĒęěĬěġĔĝĥĤĕĕęĝĦĔĩĥĥĕĚĔĥĔĞĶķĘīĚőĨĨĬĎįĨĎđĝīěđēĈĞēĠğğĠĢĕĞđĒđĖĎĪĖĒğēėĐĖďēĎēĢċĥĔČĕěĜėĉěĤěĕġęġěėċņčĘđĖĜĤďĬċĔĠėēēŉĒĦħĤįğĖėďđĎĎĊđĠăĖčĚĕěĞĕĖģĖĔęĜĖģĖĐĕĝĝĢĞđęĆĎėĜęğĨĖġĥĐġĘĩĞĘĢđĆČĈĈČĊđĉĔĒćĈĆćąċďĲĎĉčğĆĊĖČĎĉċČĘċĖĖĜČĨĖčđčċąĚđċĉĎĔėēĉĆćėčċċđČĈČċĊčĔćģĤąĘĔĜėĊČĔňčēĐĈĒČčđćĒĴđĐďąėċčČĉĉąĈĜĖģĭİīčğćĊĊĉĈĒēĂĝưćĈĉĄĈąĆąĆĈĈăĒăăĕĚĉĈĘčĊćČďĕĊĔĎĉĆġĖģěėģěĤĒĠğĜęģġġĜĘĝĞğĝģĢĜĜěĜěġğĒĚĖĐĔČĝđĒĔĊĎđđċĐĐččĎğĖĚĆĞčęĖĕĢĐĆĖĠĉĎĎćęĆđęĒėČĕčĝĘġĉĔĘđĊĖĦĖĈğĝęĜĜęčďĖĚċėďČđčČĕĎĕĖċČēČęĘēĥęğğĞĢĖĚęėđěĖĕĕěėďĒĎĞĨĊĦĘĖđĠĘĨĬĚĖēĠĕĜĒĐĒĖčĞąĜćįħĮŀĢĖĖłĖĖĜĊěđđĎěĒċĖęĜėėĈĿĘĠĎıĠğıěđĕĤĚĕĚĒĠġğďĦĜėĝıĚĔěğęĘėģĕıĞĥğĜĜěěĕĭčċėąēďċĐĎđďČĎĐĉĔĠĕďĐďčěĎđĎďĕđĊĊċĐčČčďĐĔďčēđĔēĒďĔďėĕčĊĎċďĎėđČđĎĉĕĎđĒĆęėđęİĢĝĢĦĪĞĲĺĤħĜěģĞĢĮĮħĳĮŋłĔĭĜģĩīĸĥĦĲĴġĬĥňįĔŐĴĦĬħıĲĸľĪĶĻģģĠğĥīİįĦŇĸĵĳęĤĶįŇĵĻĩĪĹĲĦğěġĚĨĪğęĚįĚĥĪďļĨīİĞęĴĜĩĨĢĜĩĦĨĞģěěĠĬğĠĝğęĕėęħġĕĤĕĎėġěğĐėĕčĔĨčěġĢğčĨĺĘĘđĒĒĕĒĐĘďĒġĕĎĘĕĝğĚĒėĖĕĠġĘĞĞĕėĝėęĒĊĔčĒĜČđĒĔďĐĐęĕĒĚđĖĐďďęĎĒēĐĎĔĜčĜħĨĝęěĚĒđĔęęĖēĎĕĖĒĊĝĘĕĕčĎęĔĝĖċĎđđčĕċēđĒĔĈĕĒĘĕďěĕ";
// Hebrew Bibles, and German ones after them, begin some chapters a verse or more away from the English ones, and count a
// psalm's title as its first verse. Set to the English numbers, such a Bible stands beside the others verse by verse.
function sameNumbers(books) {
  let at = 0;
  BOOKS.forEach(([, , cs], b) => {
    const want = Array.from({ length: cs }, () => KJV_COUNTS.charCodeAt(at++) - 256), B = books[b]; if (!B?.length) return;
    const size = Array.from({ length: Math.max(cs, B.length) }, (_, c) => B[c]?.length || 0), sum = (l) => l.reduce((x, y) => x + y, 0);
    if (b === 18) { // Psalms: a title that is counted joins the first verse
      const more = size.map((n, c) => n - want[c]); if (more.length !== cs || more.filter((d) => d === 1 || d === 2).length < 40) return;
      more.forEach((d, c) => { if (d === 1 || d === 2) B[c] = [B[c].slice(0, d + 1).filter(Boolean).join(" "), ...B[c].slice(d + 1)]; }); return;
    }
    // From the first chapter that differs to the one where the count is the same again, the verses are cut anew.
    for (let c = 0; c < size.length; c++) {
      if (size[c] === (want[c] || 0)) continue;
      const end = (sum(size) === sum(want) ? [1, 2, 3, 4] : [1]).map((k) => c + k).find((e) => e < size.length && sum(size.slice(c, e + 1)) === sum(Array.from({ length: e + 1 - c }, (_, k) => want[c + k] || 0))); if (!end) continue;
      const all = size.slice(c, end + 1).flatMap((n, k) => Array.from({ length: n }, (_, v) => B[c + k]?.[v] || "")); let i = 0;
      for (let k = c; k <= end; k++) B[k] = all.slice(i, (i += want[k] || 0));
      c = end;
    }
    while (B.length > cs && !B[B.length - 1]?.length) B.pop();
  });
  return books;
}
function versesInOrder(lines) {
  const from = { 31102: [0, 66], 23145: [0, 39], 7957: [39, 66] }, n = Object.keys(from).map(Number).sort((a, b) => b - a).find((x) => lines.length >= x && (lines.length < x + 200 || !lines[x].trim())); if (!n) return null;
  let i = 0, at = 0; const out = [], [lo, hi] = from[n];
  BOOKS.forEach(([, , cs], b) => { for (let c = 1; c <= cs; c++, at++) for (let v = 1; v <= KJV_COUNTS.charCodeAt(at) - 256; v++) if (b >= lo && b < hi) out.push([b, c, v, theWordPage(lines[i++])]); });
  return out;
}
// Puts one verse in its place, without the tags and numbers that stand in its words.
const putIn = (books) => (b, c, v, t) => { c = +c; v = +v; if (b < 0 && unknown && c > 0 && v > 0) LOST.set(unknown, (LOST.get(unknown) || 0) + 1); if (b < 0 || !(c > 0 && c < 152) || !(v > 0 && v < 180)) return; t = String(t).replace(/<S>\d+<\/S>|[{<([][GH]\d{1,5}[a-z]?[})>\]]/gi, "").replace(/<[^>]+>/g, " ").replace(/([\u0591-\u05ea])\/(?=[\u05d0-\u05ea])/g, "$1").replace(/\s+/g, " ").trim(); if (t) { const C = ((books[b] ??= [])[c - 1] ??= []); C[v - 1] = C[v - 1] ? `${C[v - 1]} ${t}` : t; } };
const bookTable = (text) => /^\W*LLS:/.test(text) || headOf(readCsv(text.slice(0, 2e4)))?.a >= 0;
function bibleFrom(text, name = "") {
  const books = [], put = putIn(books);
  text = text.replace(/^\uFEFF/, "").trim();
  if (/^\\id\s+\w{3}/m.test(text)) {
    for (const part of text.split(/^(?=\\id\s)/m)) {
      const b = USFM[/^\\id\s+(\w{3})/.exec(part)?.[1].toUpperCase()] ?? -1; if (b < 0) continue;
      const marks = (t) => (t.match(HIDDEN_MARK) || []).join(""); // before a chapter's first verse
      let c = 0, before = ""; for (const m of usfmPage(part).matchAll(/\\c\s+(\d+)([^\\]*)|\\v\s+(\d+)(?:-\d+)?\S*\s+([^\\]*)/g)) if (m[1]) { c = m[1]; before = marks(m[2]); } else { put(b, c, m[3], before + m[4]); before = ""; }
    }
  } else if (/^</.test(text)) {
    const doc = xml(text), vs = tags(doc, "verse"), kind = doc.documentElement.localName === "usfx" ? "usfx" : doc.getElementsByTagName("VERS").length ? "zefania" : vs.some((v) => attr(v, "sID") || attr(v, "osisID")) ? "osis" : vs.some((v) => attr(v, "style") === "v" || attr(v, "sid")) ? "usx" : "";
    if (kind) xmlPage(doc, kind, put);
    else for (const n of ["note", "title"]) for (const x of tags(doc, n)) x.remove();
    if (!kind) for (const v of vs) { const c = v.parentNode, b = c.parentNode; put(anyBook(attr(b, "number") || attr(b, "name") || attr(b, "n")), attr(c, "number") || attr(c, "n"), attr(v, "number") || attr(v, "n"), v.textContent); }
  } else if (/^(?:\{|\[\s*[[{"\]])/.test(text)) {
    let j; try { j = JSON.parse(text); } catch { return null; }
    const flat = Array.isArray(j) && typeof (j.find?.(Boolean) || {}) === "object" ? j : j.verses || j.resultset?.row?.map((r) => ({ book: r.field[1], chapter: r.field[2], verse: r.field[3], text: r.field[4] })) || null;
    if (Array.isArray(flat) && flat[0] && ("verse" in flat[0] || "v" in flat[0]) && !Array.isArray(flat[0].verse)) for (const x of flat) put(anyBook(x.book_id ?? x.book_name ?? x.bookname ?? x.book ?? x.b), x.chapter ?? x.c, x.verse ?? x.v, x.text ?? x.t ?? "");
    else {
      const list = Array.isArray(j) ? j : j.books || j.bible || j, each = (x, f) => (Array.isArray(x) ? x.forEach((y, i) => f(y?.chapter ?? y?.verse ?? y?.number ?? y?.num ?? i + 1, y)) : x && typeof x === "object" ? Object.entries(x).forEach(([k, y]) => f(k, y)) : null);
      const book = (key, x) => { const b = anyBook(x?.name ?? x?.book ?? x?.bookName ?? x?.abbrev ?? x?.abbreviation ?? key); each(Array.isArray(x) || !x?.chapters ? x : x.chapters, (c, y) => each(Array.isArray(y) || !y?.verses ? y : y.verses, (v, t) => { if (typeof t === "string" || t?.text) put(b, c, v, t.text ?? t); })); };
      if (Array.isArray(list)) list.forEach((x, i) => book(i + 1, x)); else for (const [k, x] of Object.entries(list)) book(k, x);
    }
  } else {
    // One verse on a line: "Genesis 1:1 In the beginning", or a table of book, chapter, verse and words.
    // Or with the book, or the book and chapter, as a heading over them.
    const lines = text.split(/\r?\n/), top = lines.slice(0, 400), full = top.filter((l) => l.trim()).length, many = (re) => { const n = top.filter((l) => re.test(l)).length; return n > 50 || (n >= 20 && n >= full * 0.6); }, under = /^\W*\d{1,3}[:.](\d{1,3})(?!\d)\W*\s(.+)$/, word = /^(\d{2})(\d{2})(\d{2}) \S+ \S+ (\S+)(?: |$)/, inOrder = top.some((l) => /\d/.test(l.slice(0, 12))) ? null : versesInOrder(lines), one = /^[^A-Za-z0-9À-ÿ]*((?:[1-3]\s?|I{1,3}\s)?[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .]*?)\.?\s*(\d{1,3})[:.](\d{1,3})\W{0,3}\s+(.+)$/;
    if (inOrder) inOrder.forEach((x) => put(...x));
    else if (many(one)) for (const l of lines) { const m = one.exec(l); if (m) put(anyBook(m[1]), m[2], m[3], m[4]); }
    else if (top.filter((l) => word.test(l)).length > 200) for (const l of lines) { const m = word.exec(l); if (m) put(38 + +m[1], m[2], m[3], m[4]); } // MorphGNT: a word on each line, Matthew is 01
    else if (many(under)) {
      let b = -1, heads = []; const begun = new Set(); // a second 1:1 under the same name is the next book, whose name wasn't understood
      for (const l of lines) {
        const m = under.exec(l), c = m && /(\d{1,3})[:.]/.exec(l);
        if (m) { if (+c[1] === 1 && +m[1] === 1) { if (b < 0 || begun.has(b)) { b = -1; unknown = (heads[0] || "").slice(0, 40); } begun.add(b); } put(b, c[1], m[1], m[2]); heads = []; }
        else if (l.length < 60 && /\p{L}/u.test(l) && !/^\W*chapter\b/i.test(l)) { const said = l.replace(/^[#*_=\s]+|[*_=:\s]+$/g, "").replace(/\s+\d{1,3}$/, ""), x = anyBook(said); if (x >= 0) b = x; else heads.push(said); }
      }
    }
    // A list of someone's books has years in it that look like a chapter and a verse. Its writers and titles say what it is.
    else for (const r of lines.length > 20 && !bookTable(text) ? readCsv(text) : []) { const i = r.findIndex((x, k) => /^\d+$/.test(x.trim()) && +x < 151 && /^\d+$/.test((r[k + 1] || "").trim()) && +r[k + 1] < 177 && (r[k + 2] || "").trim().length > 1 && !/^\d+$/.test(r[k + 2].trim())); if (i < 0) continue; const b = [r[i - 1], r[i - 2]].map((x) => (x == null || !x.trim() ? -1 : anyBook(x.trim()))).find((x) => x >= 0); if (b != null) put(b, r[i], r[i + 1], r[i + 2]); else { unknown = ([r[i - 1], r[i - 2]].find((x) => /\p{L}{2}/u.test(x || "")) || "").trim().slice(0, 40); put(-1, r[i], r[i + 1], ""); } }
  }
  const n = countVerses(books);
  return n ? { books, verses: n, long: plainLong(text) } : null;
}
const plainLong = (t) => t.replace(/<[^>]*>|^\\\w+.*$|"[\w ]+":|\s+/gm, "").length;
// Many files can make one Bible: a folder of notes, or a ZIP with a file for each book.
// `wide`: e-books, documents, web pages and databases are looked into as well (bringbible.js), whatever they are called.
async function bibleInFiles(files, wide = false) {
  const books = [], used = new Set(); let label = "", shut = null; LOST.clear();
  const join = (g) => g.books.forEach((B, b) => B?.forEach((C, c) => { if (C?.length) ((books[b] ??= [])[c] ??= C); }));
  // The same chapters again are another Bible. It is left for its own turn.
  const another = (gs) => { let had = 0, all = 0; for (const g of gs) g.books.forEach((B, b) => B?.forEach((C, c) => { if (C?.length) { all++; if (books[b]?.[c]) had++; } })); return had > all / 2 || (countVerses(books) && scriptOf(books) !== scriptOf(gs[0].books)); }; // or in other letters
  const notes = files.filter((f) => /\.(?:md|markdown)$/i.test(f.name)), sets = notes.length > 4 ? vaultBibles(notes.map((f) => ({ path: f.webkitRelativePath || f.name, file: f }))) : [];
  if (sets.length) {
    const set = sets.sort((a, b) => b.files.length - a.files.length)[0], got = await readVaultBible({ vault: { cachedRead: (f) => f.file.text(), getMarkdownFiles: () => notes.map((f) => ({ path: f.webkitRelativePath || f.name, file: f })) } }, set); label = `${set.rest} ${set.root.split("/").reverse().join(" ")}`;
    return got && { ...got, label, used: new Set(set.files.map((x) => x.f.file)) };
  }
  // A single letter or gospel is a Bible of its own when there is little else in the file than its verses.
  let long = 0; const mostly = () => books.reduce((n, B) => n + (B || []).reduce((m, C) => m + unhide((C || []).join("")).length, 0), 0) > long * 0.6;
  for (const f of files) {
    if (f.size < 1.2e8 && !privateInside(f.webkitRelativePath || f.name) && (BIBLE_DATA.test(f.name) || (BIBLE_BOOK.test(f.name) && (wide || namesBible(f.name))))) {
      const g = await bibleFromBook(new Uint8Array(await f.arrayBuffer()), f.name).catch((e) => { if (e instanceof PlainError || e instanceof Locked) shut ??= e; else console.error("Library: not a Bible", f.name, e); return null; });
      if (g && !another([g])) { join(g); used.add(f); label ||= g.label; }
      continue;
    }
    if (f.size > 1.2e8 || !/\.(?:usfm|sfm|usfx?|usx|osis|xml|json|csv|tsv|txt|md|ont|ot|nt|zip|dbl)$/i.test(f.name) || privateInside(f.webkitRelativePath || f.name)) continue;
    const buf = new Uint8Array(await f.arrayBuffer()), gs = [];
    if (buf[0] === 0x50 && buf[1] === 0x4b) { if (/\.(?:zip|usfx?|dbl)$/i.test(f.name)) for (const p of await openZip(buf, /\.(?:usfm|sfm|usx|xml|osis|json|csv|tsv|txt|ont|ot|nt)$/i)) { const g = bibleFrom(decodeText(p.data), p.name); if (g?.verses > 4) gs.push(g); } } else if (/\.(?:usfm|sfm|usx|osis|xml|json|csv|tsv|txt|md|ont|ot|nt)$/i.test(f.name) && buf.length > 800) { const g = bibleFrom(decodeText(buf), f.name); if (g?.verses > 4) gs.push(g); }
    // Verses that run on, or web pages in a ZIP.
    if (!gs.length || gs.reduce((n, g) => n + g.verses, 0) < 20) { const g = (BIBLE_TEXT.test(f.name) || /\.zip$/i.test(f.name)) && buf.length > 800 && !lostBooks().length ? await bibleFromBook(buf, f.name).catch(() => null) : null; if (g) gs.splice(0, gs.length, g); }
    if (!gs.length || another(gs)) continue;
    gs.forEach(join); used.add(f); label ||= f.name; long += gs.reduce((n, g) => n + g.long, 0);
  }
  const n = countVerses(books);
  if (n < 300 && (n < 20 || !mostly())) { if (shut && wide) throw shut; return null; }
  const all = whole(sameNumbers(books)); return { page: takeMarks(all), books: all, verses: n, label, used, lost: lostBooks() };
}
// The place that was open, or the beginning of what this Bible has when it hasn't got that.
const firstIn = (books, last) => { const has = (b, c) => books[b]?.[c - 1]?.some(Boolean); if (has(last.book, last.chapter)) return last; const book = books.findIndex((B) => B?.some((C) => C?.some(Boolean))); return book < 0 ? last : { book, chapter: 1 + books[book].findIndex((C) => C?.some(Boolean)), from: 0, to: 0 }; };
class BibleModal extends (Modal || class {}) {
  constructor(plugin, got, done, after) { super(plugin.app); this.plugin = plugin; this.got = got; this.done = done; this.after = after; }
  onOpen() {
    const { got, plugin, contentEl } = this, v = versionIn(got.label.replace(/\.[^.]+$/, "")) || tellBible(got.books), n = got.books.filter((B) => B.some((C) => C.some(Boolean))).length, at = [42, 0].find((b) => got.books[b]?.[0]?.[0]) ?? got.books.findIndex((B) => B[0]?.[0]);
    const name = h("input.lib-ref-box", { type: "text", "aria-label": _t("mybibles|Name"), placeholder: _t("For example, New American Standard Bible") }), tag = h("input.lib-ref-box", { type: "text", "aria-label": _t("Short name"), placeholder: _t("Short name, for example NASB"), maxlength: "10" });
    name.value = v?.[1] || ""; tag.value = v?.[0] || "";
    const lost = (n < 66 && got.lost) || [], go = h("button.lib-btn.lib-main", { type: "button", text: lost.length ? _t("Add {0}", n === 1 ? _t("this book") : _t("these {0} books", n)) : _t("Add this Bible") }), check = () => { go.disabled = !name.value.trim() && !tag.value.trim(); };
    name.addEventListener("input", check); tag.addEventListener("input", check); check();
    go.addEventListener("click", async () => {
      go.disabled = true;
      try { const t = tag.value.trim() || name.value.trim().slice(0, 8), id = await plugin.lib.keepBible({ books: got.books, page: got.page, name: name.value.trim() || t, tag: t, from: _t("a file") }); this.close(); this.done?.(id); new Notice(_t("{0} is ready.", t)); } catch (e) { console.error("Library: Bible not added", e); go.disabled = false; new Notice(_t("That Bible couldn't be added.")); }
    });
    contentEl.classList.add("lib-root", "lib-copy", "lib-own");
    contentEl.append(h("h2", { text: _t("This is a Bible") }), lost.length ? h("p.lib-own-lost", { role: "alert", text: _t("Only {0} of the 66 books could be read. These names weren't understood: {1}. {2}", n, lostList(lost), BOOK_NAMES_THAT_WORK) }) : "", h("p.lib-own-p", { text: _t("{0}{1} verses. {2} 1:1 reads: “{3}”", lost.length ? "" : `${n < 66 ? _t("{0} of the 66 books", n) : plural(n, _t("plural|book"))}, `, nf.format(got.verses), bookName(at), got.books[at][0][0].slice(0, 160)) }), name, tag, h("div.lib-copy-acts", null, go));
  }
  onClose() { this.contentEl.replaceChildren(); this.after?.(); }
}

function setUpMyBibles(plugin) { useRoots(plugin); }
function myBibleSettings(el, tab) {
  const { plugin } = tab;
  const again = async () => { plugin.keep(); await plugin.findBibles(); await plugin.lib.refresh(); tab.display(); }, field = (s, label, size, value, set) => s.addText((t) => { t.setValue(value); t.inputEl.size = size; t.inputEl.setAttribute("aria-label", label); t.inputEl.addEventListener("change", async () => { const v = t.getValue().trim(); if (v) { set(v); await again(); } else t.setValue(value); }); });
  for (const x of plugin.data.myBibles || []) {
    const s = new Setting(el).setName(x.name).setDesc(x.key ? _t("From your vault: {0}. Its name and short name can be changed here.", x.from) : _t("Added from a file. Its name and short name can be changed here."));
    field(s, _t("Name for {0}", x.name), 24, x.name, (v) => { x.name = v.slice(0, 80); x.named = 2; }); // 2: in someone's own words
    field(s, _t("Short name for {0}", x.name), 8, x.tag, (v) => { const known = versionIn(v); x.tag = v.slice(0, 12); if (known && x.named !== 2) x.name = known[1]; x.named ||= 1; });
    s.addExtraButton((b) => b.setIcon("x").setTooltip(_t("Stop using {0}", x.name)).onClick(async () => { await plugin.lib.forgetBible(x.id); tab.display(); }));
  }
  new Setting(el).setName(_t("A Bible of your own")).setDesc(_t("A Bible kept in this vault as notes is found by itself. You can also add one from a file. The window that opens says which files work."))
    .addButton((b) => b.setButtonText(_t("Look in my vault")).onClick(async () => { b.setDisabled(true); plugin.data.notBibles = []; const got = await meetBibles(plugin); if (!got.length) new Notice(_t("No other Bible was found in your vault.")); tab.display(); }))
    .addButton((b) => b.setButtonText(_t("Add from a file")).onClick(() => new OwnBibleModal(plugin, () => tab.display()).open()));
}
Object.assign(module.exports.test, { bookOf: anyBook, chapterName, chapterVerses: (t, n) => chapterVerses(t, n).map((v) => unhide(v).trim()), bookChapters, vaultBibles, bibleFrom, versionIn, meetBibles, readVaultBible, bibleInFiles, lostBooks, BibleModal, scriptOf, tellBible, sameNumbers });
