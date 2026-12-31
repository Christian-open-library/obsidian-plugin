// ---------------------------------------------------------------- a Bible someone owns, as an e-book, a document or a database
// mybibles.js reads the formats made for Bibles. Here are the ones people really have: an EPUB from a shop or a publisher, a Word file,
// a web page, plain text with the verses running on, and the databases of e-Sword, MySword and MyBible. A window of its own asks
// for the file. It adds a Bible or says why it can't, and never puts a Bible on the list of books instead.

const BIBLE_BOOK = /\.(?:k?epub|docx|x?html?)$/i, BIBLE_DATA = /\.(?:bblx|bbli|mybible|sqlite3?|db3?)$/i, BIBLE_TEXT = /\.(?:txt|text|md|markdown)$/i;
const namesBible = (t) => !/comment|diction|companion|handbook|concordance|introduc|guide|story|stories|lexicon|atlas/i.test(t) && (/bible|testament|scripture|biblia|psalter/i.test(t) || !!versionIn(t.replace(/\.\w+$/, "")));
const onlyVersion = (t) => t.length < 60 && namesBible(t) && (!!versionIn(t) || /\bbible\W*$/i.test(t));
const COUNT_FROM = BOOKS.reduce((l, [, , n]) => [...l, l[l.length - 1] + n], [0]), verseCount = (b, c) => (c >= 1 && c <= BOOKS[b][2] ? KJV_COUNTS.charCodeAt(COUNT_FROM[b] + c - 1) - 256 : 0);

// ------------------------------------------------------------ databases (SQLite): only whole tables are read, and nothing is run

class TableFile {
  constructor(buf) {
    this.b = buf; this.v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const size = this.v.getUint16(16); this.page = size === 1 ? 65536 : size; this.room = this.page - buf[20];
    if (this.page < 512 || this.room < 480) throw new Error("not a database that can be read");
    this.words = new TextDecoder({ 2: "utf-16le", 3: "utf-16be" }[this.v.getUint32(56)] || "utf-8");
  }
  static is(buf) { return buf.length > 512 && String.fromCharCode(...buf.subarray(0, 15)) === "SQLite format 3"; }
  number(at) { let n = 0; for (let i = 0; i < 8; i++) { const x = this.b[at + i]; n = n * 128 + (x & 127); if (x < 128) return [n, at + i + 1]; } return [n * 256 + this.b[at + 8], at + 9]; }
  // The rows of the table whose first page this is.
  *rows(first) {
    const todo = [first], seen = new Set();
    while (todo.length) {
      const n = todo.pop(), at = (n - 1) * this.page, top = at + (n === 1 ? 100 : 0), kind = this.b[top], cells = this.v.getUint16(top + 3); if (seen.has(n) || n < 1 || at + this.page > this.b.length) continue; seen.add(n);
      const cell = (i) => at + this.v.getUint16(top + (kind === 5 ? 12 : 8) + 2 * i);
      if (kind === 5) { todo.push(this.v.getUint32(top + 8)); for (let i = cells - 1; i >= 0; i--) todo.push(this.v.getUint32(cell(i))); } else if (kind === 13) for (let i = 0; i < cells; i++) yield this.row(cell(i));
    }
  }
  row(at) {
    const [size, a] = this.number(at), [id, from] = this.number(a), most = this.room - 35; if (size > 5e6) return [];
    let raw = this.b.subarray(from, from + size);
    if (size > most) { // a long row goes on in pages of its own
      const least = Math.floor(((this.room - 12) * 32) / 255) - 23, k = least + ((size - least) % (this.room - 4)), here = k <= most ? k : least; raw = new Uint8Array(size); raw.set(this.b.subarray(from, from + here));
      let got = here, next = this.v.getUint32(from + here); for (let i = 0; next && got < size && i < 1e4; i++) { const p = (next - 1) * this.page; if (p + this.page > this.b.length) break; const part = this.b.subarray(p + 4, p + 4 + Math.min(size - got, this.room - 4)); raw.set(part, got); got += part.length; next = this.v.getUint32(p); }
    }
    const v = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), read = (p) => { let n = 0; for (let i = 0; i < 9; i++) { const x = raw[p + i]; n = n * 128 + (x & 127); if (x < 128) return [n, p + i + 1]; } return [n, p + 9]; }, out = []; let [end, p] = read(0), d = end;
    while (p < end) {
      let kind; [kind, p] = read(p); const n = kind >= 12 ? (kind - (kind % 2 ? 13 : 12)) / 2 : [0, 1, 2, 3, 4, 6, 8, 8, 0, 0][kind] || 0;
      if (d + n > raw.length) break;
      out.push(kind === 0 ? null : kind === 7 ? v.getFloat64(d) : kind === 8 ? 0 : kind === 9 ? 1 : kind < 7 ? raw.subarray(d, d + n).reduce((x, y, i) => x * 256 + (i || y < 128 ? y : y - 256), 0) : kind % 2 ? this.words.decode(raw.subarray(d, d + n)) : raw.subarray(d, d + n)); d += n;
    }
    out.id = id; return out;
  }
  tables() {
    const out = [];
    for (const [kind, name, , first, sql] of this.rows(1)) {
      if (kind !== "table" || !(first > 0)) continue;
      const inside = String(sql).replace(/^[^(]*\(/, "").replace(/\)[^)]*$/, "").replace(/\([^()]*\)/g, ""), cols = inside.split(",").map((x) => /^\s*["'`[]?([\w ]+?)["'`\]]?(?:\s|$)/.exec(x)?.[1] || "").filter((x) => !/^(?:primary|unique|check|foreign|constraint)$/i.test(x));
      out.push({ name: String(name), first, cols });
    }
    return out;
  }
}
// MyBible numbers the books by tens, with gaps where other churches' books stand.
const BY_TENS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 190, 220, 230, 240, 250, 260, 290, 300, 310, 330, 340, 350, 360, 370, 380, 390, 400, 410, 420, 430, 440, 450, 460, ...Array.from({ length: 27 }, (_, i) => 470 + 10 * i)];
// The words of a verse as these programs keep them: with rich text, tags of their own or the numbers of Strong.
const fromRtf = (t) => (/\\[a-z]+\d*|\\'/.test(t) ? t.replace(/\{\\(?:super|\*)[^{}]*\}|\\super\b[^\\{}]*(?=\\|\}|$)/g, "").replace(/\\'([0-9a-f]{2})/gi, (_, x) => new TextDecoder("windows-1252").decode(new Uint8Array([parseInt(x, 16)]))).replace(/\\u(-?\d+)\s?\??/g, (_, n) => String.fromCharCode(+n < 0 ? +n + 65536 : +n)).replace(/\\(?:par|line|tab)\b\s?/g, " ").replace(/\\[a-z]+-?\d*\s?/gi, "").replace(/[{}]/g, "") : t);
const dataWords = (t) => fromRtf(theWordPage(t)).replace(/<(S|f|m|n|num|not|sup)>[^<]*<\/\1>/gi, "").replace(/<h>(.*?)<\/h>/gi, (_, x) => hide("h", x)).replace(/<pb\s*\/?>/gi, hide("P")).replace(/<(\/?)J>/g, (_, x) => hide(x ? "c" : "C")).replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, "\"");
function bibleFromData(buf) {
  const file = new TableFile(buf), tables = file.tables(), is = (cols, re) => cols.findIndex((c) => re.test(c)), list = []; let label = "";
  const t = tables.map((x) => ({ ...x, b: is(x.cols, /^(?:book(?:_?(?:number|num|id|no))?|b)$/i), c: is(x.cols, /^(?:chapter(?:_?(?:number|num))?|c)$/i), v: is(x.cols, /^(?:verse(?:_?(?:number|num))?|v)$/i), t: is(x.cols, /^(?:scripture|text|verse_?text|content|words|t)$/i) })).find((x) => x.b >= 0 && x.c >= 0 && x.v >= 0 && x.t >= 0);
  for (const x of tables) if (/^(?:details|info|meta)/i.test(x.name)) for (const r of file.rows(x.first)) { if (/^(?:description|title|name|short_?title|abbreviation)$/i.test(r[0])) label += ` ${r[1]}`; else x.cols.forEach((c, i) => { if (/^(?:description|title|abbreviation|name)$/i.test(c) && typeof r[i] === "string") label += ` ${r[i].slice(0, 80)}`; }); }
  if (!t) return null;
  const rows = [...file.rows(t.first)], tens = rows.some((r) => +r[t.b] > 99) && rows.every((r) => +r[t.b] % 10 === 0 || +r[t.b] > 460), had = new Set(), name = rows.some((r) => typeof r[t.b] === "string" && /\p{L}/u.test(r[t.b]));
  // Some files hold every verse more than once. The first is kept.
  for (const r of rows) { const place = `${r[t.b]} ${r[t.c]} ${r[t.v]}`; if (had.has(place)) continue; had.add(place); const b = tens ? BY_TENS.indexOf(+r[t.b]) : name ? anyBook(r[t.b]) : +r[t.b] >= 1 && +r[t.b] <= 66 ? +r[t.b] - 1 : -1, w = r[t.t]; if (w != null) list.push([b, r[t.c], r[t.v], dataWords(typeof w === "string" ? w : decodeText(w))]); }
  // A version that is sold can be in there without being readable.
  const some = unhide(list.slice(0, 400).map((x) => x[3]).join("")), letters = (some.match(/[\p{L}\s.,;:'’"“”!?()-]/gu) || []).length; if (some.length && letters < some.length * 0.8) throw new PlainError(_t("The words in that file are locked by the program it comes from. It opens only there."));
  return { list, label: label.trim() };
}

// ------------------------------------------------------------ a book: headings, and verses that run on

// "The First Epistle of Paul the Apostle to the Corinthians", "The Fourth Book of Moses, called Numbers"
function longBook(t) {
  t = t.replace(/\s+/g, " ").trim(); if (t.length > 110) return -1;
  const nth = /\b(?:(first|1st|i)|(second|2nd|ii)|(third|3rd|iii))\b/i.exec(t), last = /\b(samuel|kings|chronicles|corinthians|thessalonians|timothy|peter|john)\W*$/i.exec(t.replace(/,? (?:commonly|otherwise) called.*$/i, ""));
  if (nth && last) return findBook(`${nth[1] ? 1 : nth[2] ? 2 : 3} ${last[1]}`);
  const m = /\bcalled (?:the )?(\w+)\W*$/i.exec(t) || /\b(?:epistle|letter)\b.*\b(?:to|of) (?:the )?(?:st\.? |saint )?(\w+)\W*$/i.exec(t) || /\b(?:gospel|book|prophecy|lamentations|proverbs|acts|song|revelation|ecclesiastes)\b.*\b(?:according to|of) (?:the )?(?:prophet )?(?:st\.? |saint )?(\w+)\W*$/i.exec(t);
  const own = /^(?:the )?(lamentations|proverbs|acts|song of (?:solomon|songs)|revelation|ecclesiastes)\b/i.exec(t.replace(/^the book of (?:the )?/i, "")); if (own) return findBook(own[1]);
  return m ? findBook(m[1]) : -1;
}
const chapterRoman = (s) => { if (!/^[ivxlc]+$/i.test(s)) return +s || 0; const n = [...s.toLowerCase()].map((c) => ({ i: 1, v: 5, x: 10, l: 50, c: 100 })[c]); return n.reduce((sum, x, i) => sum + (x < (n[i + 1] || 0) ? -x : x), 0); };
const BLOCK = /^(?:p|div|li|h[1-6]|tr|td|th|section|article|blockquote|body|ul|ol|dl|dt|dd|table|tbody|header|main|center|pre)$/i, NO_WORDS = /^(?:script|style|svg|img|nav|aside|head|title|audio|video|iframe|object|math|rt|rp)$/i;
const NOTE_CLASS = /(?:^|[-_\s])(?:foot|end)?notes?(?:$|[-_\s\d])|foot-?note|cross-?ref|xref|\btnav\b|copyright/i, HEAD_CLASS = /(?:^|[-_\s])(?:heading|head|title|subhead|subtitle|section(?:head|title)?|chapter-?(?:label|title|head|number)?|mt\d?|ms?\d?|s\d?|mr|sr|book-?(?:name|title)?)(?:$|[-_\s])/i;
const NUMBER = /^[\s[(]*(?:(\d{1,3})\s?[:.]\s?)?(\d{1,3})[\s\])]*[.:]?\s*$/;
// The page of an e-book as blocks. In each: words, and the numbers that stand by themselves in a small or bold piece of print.
function htmlBlocks(html) {
  const doc = xml(html.replace(/<(a|span|div|p|sup|b|i|em|strong|td|li|title|script|style)\b([^<>]*)\/>/gi, "<$1$2></$1>"), "text/html"), out = []; let now = null;
  const cls = (x) => `${x.getAttribute("class") || ""} ${x.getAttribute("epub:type") || ""}`, start = (head) => { now = { head, bits: [] }; out.push(now); };
  const go = (el, head, link) => {
    for (const x of el.childNodes) {
      if (x.nodeType === 3) { if (x.data) now.bits.push(x.data); continue; }
      if (x.nodeType !== 1 || NO_WORDS.test(x.localName) || NOTE_CLASS.test(cls(x)) || /^(?:pagebreak|toc)$|page-?num/i.test(cls(x).trim())) continue;
      if (x.localName === "br") { now.bits.push("\n"); continue; }
      if (BLOCK.test(x.localName)) { const own = /^h[1-6]$/i.test(x.localName) || (HEAD_CLASS.test(cls(x)) && x.textContent.length < 160); start(head || own); go(x, head || own, link); start(head); continue; }
      const to = link || (x.localName === "a" ? x.hasAttribute("href") : !!x.querySelector("a[href]")), said = x.textContent, n = said.length < 12 && NUMBER.exec(said);
      if (n) { if (!(to && /[[(*]/.test(said))) now.bits.push({ c: +n[1] || 0, v: +n[2], begins: /chap/i.test(cls(x)) }); continue; } // [1] that leads somewhere is a footnote
      if (x.localName === "sup" && said.trim().length < 5) continue;
      go(x, head, to);
    }
  };
  if (doc.body) { start(false); go(doc.body, false, false); }
  return out.filter((b) => b.bits.some((x) => typeof x !== "string" || x.trim()));
}
// A Word document in the same way: a number is one when it is set small, bold or coloured by itself.
function documentBlocks(doc) {
  return tags(doc, "p").map((p) => ({ head: tags(p, "pStyle").some((s) => /^(?:heading|title|subtitle)/i.test(attr(s, "val"))), bits: tags(p, "r").flatMap((r) => { const t = tags(r, "t").map((x) => x.textContent).join(""), n = tags(r, "rPr").length && NUMBER.exec(t); return n ? [{ c: +n[1] || 0, v: +n[2] }] : tags(r, "br").length ? ["\n", t] : t ? [t] : []; }) })).filter((b) => b.bits.length);
}
const lineBlocks = (text) => text.split(/\r?\n/).filter((l) => l.trim()).map((l) => ({ head: /^#{1,6}\s/.test(l), bits: [l.replace(/^#{1,6}\s+/, "").replace(/<sup[^>]*>|<\/sup>|\*\*/g, " ")] }));

// Numbers in the run of the words count only where none are set apart, except the one a line begins with. Each keeps its words, in case it is none.
const setNumbers = (blocks, marked) => blocks.map((B) => ({ ...B, bits: B.bits.flatMap((x, i) => {
  if (typeof x !== "string") return [x]; const out = []; let from = 0;
  for (const m of x.matchAll(/(^|[\s.,;:!?"”’)\]])([[(]?(?:(\d{1,3})[:.])?(\d{1,3})[\])]?[.:]?)(?=[\s\u00a0]*["“‘'(—–[-]?\p{L})/gu)) { const at = m.index + m[1].length; if (marked && (i || x.slice(0, at).trim())) continue; out.push(x.slice(from, at), { c: +m[3] || 0, v: +m[4], raw: m[2] }); from = m.index + m[0].length; }
  return [...out, x.slice(from)].filter((y) => y !== "");
}) }));
// Goes through the blocks once. A number is a verse only when it is the one that comes next, or begins the next chapter where this one ends.
function versesRunning(blocks) {
  const books = [], isMark = (x) => typeof x !== "string"; blocks = setNumbers(blocks, blocks.reduce((n, B) => n + B.bits.filter(isMark).length, 0) > 60); const marks = blocks.flatMap((B) => B.bits.filter(isMark)); let at = 0; for (const B of blocks) { B.at = at; at += B.bits.filter(isMark).length; } let b = -1, c = 0, v = 0, on = false, said = "", lead = "", before = "", all = 0, page = [];
  const keep = () => { if (b >= 0 && c && v && unhide(said).trim()) page[v - 1] = said.replace(/\s+/g, " ").trim(); said = ""; };
  const shut = () => { keep(); if (b >= 0 && c && page.length) { const B = (books[b] ??= []), size = (l) => (l || []).join("").length; if (size(page) > size(B[c - 1])) B[c - 1] = page; } page = []; v = 0; on = false; lead = ""; before = ""; };
  const chapter = (n) => { shut(); c = n; on = true; }, full = () => c > 0 && v >= verseCount(b, c) - 3, book = (n) => { shut(); b = n; c = 0; };
  const verse = (n) => { keep(); v = n; on = true; said = before; before = ""; };
  const first = () => { if (b === 18 && /\p{L}/u.test(lead)) before = hide("u", unhide(lead)) + before; lead = ""; verse(1); };
  // The numbers after this one go on from it, so it isn't a stray one.
  const goesOn = (n) => { for (let i = at + 1, got = 0; i < at + 9; i++) { const x = marks[i]?.v; if (x > n && x <= n + 2 && ++got && (n = x)) if (got === 2) return true; } return false; };
  // Takes a number as a verse or a chapter, or says no.
  const take = ({ c: cc, v: n, raw, begins }, fresh) => {
    if (b < 0) return false; const last = verseCount(b, c), more = c < BOOKS[b][2];
    if (cc) { if (cc === c && (n > v ? n <= v + 4 : n === v && !unhide(said).trim())) { if (!v && n === 1) first(); else verse(n); return true; } if (cc === c + 1 && n <= 2 && more && (!c || full())) { chapter(cc); verse(n); return true; } return false; }
    if (!c) { if (n !== 1) return false; c = 1; first(); return true; }
    if (!v) { if (n === 1 || n === c) { first(); return true; } if (n === 2 && /\p{L}/u.test(lead)) { const t = lead; lead = ""; verse(1); said += t; verse(2); return true; } return false; }
    if (n === 1 && v === 1 && !/\p{L}/u.test(unhide(said))) return true; // the chapter's number stood before it
    const sure = !raw || fresh, next = (n === c + 1 || n === 1) && more; if (next && n === c + 1 && (begins || v >= last)) { chapter(c + 1); verse(1); return true; }
    if (n === v + 1 && n <= last + 1) { verse(n); return true; }
    if (next && (full() || (sure && v > 1 && goesOn(1)))) { chapter(c + 1); verse(1); return true; }
    if (n > v && n <= last && ((sure && n <= v + 3) || (goesOn(n) && (sure || n <= v + 3)))) { verse(n); return true; } // some versions leave a verse out
    return false;
  };
  const words = (t) => { all += t.length; if (!on || b < 0) return; if (v) said += t; else lead += t; };
  for (const B of blocks) {
    at = B.at - 1; const text = B.bits.map((x) => (typeof x === "string" ? x : x.raw || ` ${x.c ? `${x.c}:` : ""}${x.v} `)).join("").replace(/\s+/g, " ").trim(); if (!text) continue;
    if (!/\p{L}/u.test(text)) { // numbers only: a chapter, a verse in a column of its own, or a row of links
      const m = /^\W*(\d{1,3})\W*$/.exec(text); if (!m || b < 0) continue; const n = +m[1];
      if (v && n === v + 1 && n <= verseCount(b, c)) verse(n); else if (n <= BOOKS[b][2] && ((n === 1 && !c) || (n === c + 1 && (!v || full())))) chapter(n); else if (!v && c && n === 1) first();
      continue;
    }
    if (text.length < 110) {
      const ch = /^(?:chapter|psalm|cap[ií]tulo|salmo|chapitre|kapitel)\s+(\d{1,3}|[ivxlc]+)\W*$/i.exec(text), m = /^(.*?\p{L}[.)]?)[\s:–—-]*(?:chapter\s*|psalm\s*)?(\d{1,3})?$/iu.exec(text);
      if (ch && (b >= 0 || /^(?:psalm|salmo)/i.test(text))) { const n = chapterRoman(ch[1]); if (/^(?:psalm|salmo)/i.test(text) && b !== 18) book(18); if (n >= 1 && n <= BOOKS[b][2]) { if (n !== c || v) chapter(n); continue; } }
      const short = text.length < 40 && m ? bookIn(m[1]) : -1, x = short >= 0 ? short : B.head || b < 0 || !v || full() ? longBook(m?.[2] ? m[1] : text) : -1, n = +m?.[2] || 0;
      if (x >= 0 && n <= BOOKS[x][2] && (B.head || b < 0 || !v || full() || n)) { if (x === b && (!n || n === c)) { if (n && !v) on = true; continue; } if (x !== b) book(x); if (n && n !== c) chapter(n); continue; }
    }
    if (B.head && !B.bits.some((x) => typeof x !== "string" && !x.raw)) { if (b >= 0) before = hide("h", text); continue; }
    if (v && c === BOOKS[b]?.[2] && v >= verseCount(b, c) && B.head) { on = false; continue; }
    const go = on && v ? ` ${hide("P")}` : hide("P"); let fresh = true; if (on && v) said += go; else if (b >= 0) before += before.endsWith(go) ? "" : go;
    for (const x of B.bits) {
      if (typeof x === "string") { words(x); if (x.trim()) fresh = false; continue; }
      at++; if (take(x, fresh)) { fresh = false; continue; }
      if (fresh && v && (!x.raw || x.c)) { on = false; break; } // a list of footnotes begins with a number that doesn't come next
      if (x.raw) { words(x.raw); fresh = false; }
    }
    if (on && v) said += " ";
  }
  shut();
  return { books, all };
}
// A Bible has the right number of verses in most of its chapters. Notes on one, or a story, don't.
function soundBible({ books, all }) {
  let right = 0, chapters = 0, letters = 0; const long = [];
  books.forEach((B, b) => B?.forEach((C, c) => { if (!C?.length) return; chapters++; if (Math.abs(C.length - verseCount(b, c + 1)) <= 2 && C.filter(Boolean).length >= C.length * 0.85) right++; for (const t of C) if (t) { const n = unhide(t).length; letters += n; long.push(n); } }));
  const n = long.length; long.sort((a, b) => a - b);
  return n >= 20 && right >= chapters * 0.7 && long[n >> 1] < 330 && (n >= 300 || letters > all * 0.6) ? n : 0;
}
// Reads one file of these kinds. Null when there is no Bible in it.
async function bibleFromBook(buf, name) {
  if (TableFile.is(buf)) { const got = bibleFromData(buf); if (!got) return null; const books = [], put = putIn(books); LOST.clear(); for (const x of got.list) put(...x); const n = countVerses(books); return n >= 20 ? { books, verses: n, label: `${got.label} ${name}`, long: 0 } : null; }
  let blocks = [], label = name;
  if (/\.k?epub$/i.test(name)) { const pages = await epubPages(buf); for (const [i, t] of pages.entries()) { blocks.push(...htmlBlocks(t)); if (i % 20 === 19) await new Promise((r) => setTimeout(r)); } label = `${(await readEbook(buf, name)).title} ${name}`; }
  else if (/\.docx$/i.test(name)) { const [p] = await openZip(buf, /^word\/document\.xml$/); if (p) blocks = documentBlocks(xml(p.data)); }
  else if (/\.x?html?$/i.test(name)) blocks = htmlBlocks(decodeText(buf));
  else if (/\.zip$/i.test(name)) { const parts = (await openZip(buf, /\.x?html?$/i)).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })); for (const p of parts) blocks.push(...htmlBlocks(decodeText(p.data))); }
  else if (BIBLE_TEXT.test(name)) blocks = lineBlocks(decodeText(buf));
  if (blocks.length < 3) return null;
  const got = versesRunning(blocks), n = soundBible(got); return n ? { books: got.books, verses: n, label, long: 0 } : null;
}

// ------------------------------------------------------------ the window

const ONLY_THERE = [[/\.(?:lbx\w*|logos4|lbs\w*|lbsxls)$/i, "Logos"], [/\.(?:azw\d?|kfx|mobi|prc)$/i, "Kindle"], [/\.(?:ot\w?i|oti|pdb)$/i, "Olive Tree"], [/\.(?:atext|accordance|acclib)$/i, "Accordance"]];
const BIBLES_THAT_WORK = _t("E-books without a lock (EPUB). Word files and plain text. Bibles from e-Sword or MySword or MyBible. These formats also work: USFM, USX, OSIS, Zefania, theWord, JSON, CSV.");
// Why a file can't be used as a Bible, and what to do instead.
function whyNoBible(f, e) {
  const app = ONLY_THERE.find(([re]) => re.test(f.name))?.[1], lost = lostBooks();
  if (app) return _t("{0} opens only in {1}. {2} doesn't let other programs read its Bibles.", f.name, app, app);
  if (e instanceof Locked) return _t("{0} is locked by the store it came from. It opens only in the store's own app.", f.name);
  if (e instanceof PlainError) return e.message;
  if (PDF.test(f.name)) return _t("A PDF can't be used as a Bible. Its verses can't be told apart. You can read it as a book under “Add books and files”.");
  if (lost.length > 2) return _t("This looks like a Bible, but the names of its books weren't understood: {0}. {1}", lostList(lost), BOOK_NAMES_THAT_WORK);
  return _t("No Bible was found in {0}. Each verse needs its number. Each chapter needs its book and number.", f.name);
}
class OwnBibleModal extends (Modal || class {}) {
  constructor(plugin, done, files) { super(plugin.app); this.plugin = plugin; this.done = done; this.files = files; }
  onOpen() {
    const { contentEl, plugin } = this, note = h("p.lib-own-said", { role: "status" }), file = h("input", { type: "file", multiple: "" }), folder = h("input", { type: "file", webkitdirectory: "" }); let run = 0;
    const take = async (list) => {
      const files = [...list], mine = ++run; file.value = ""; folder.value = ""; if (!files.length) return;
      note.classList.add("lib-busy"); note.textContent = _t("Reading…"); await new Promise((r) => setTimeout(r, 30));
      let got = null, wrong = null; try { got = await bibleInFiles(files, true); } catch (e) { wrong = e; console.error("Library: not a Bible", e); }
      if (mine !== run || !contentEl.isConnected) return;
      note.classList.remove("lib-busy"); if (!got) { note.textContent = files.length > 1 && !(wrong instanceof PlainError || wrong instanceof Locked) && !lostBooks().length ? _t("No Bible was found in those files.") : whyNoBible(files[0], wrong); return; }
      this.close(); new BibleModal(plugin, got, (id) => openOwnBible(plugin, id, got, this.done)).open();
    };
    file.addEventListener("change", () => take(file.files)); folder.addEventListener("change", () => take(folder.files));
    contentEl.addEventListener("dragover", (e) => e.preventDefault()); contentEl.addEventListener("drop", (e) => { if (e.dataTransfer?.files.length) { e.preventDefault(); take(e.dataTransfer.files); } });
    contentEl.classList.add("lib-root", "lib-copy", "lib-own", "lib-own-bible");
    contentEl.append(h("h2", { text: _t("Add your own Bible") }), h("p.lib-own-p", { text: _t("Choose the file your Bible is in. You can then read it here like the others.") }),
      h("div.lib-own-put", null, h("button.lib-btn.lib-main", { type: "button", text: _t("Choose the file"), onclick: () => file.click() }), onTouch() ? "" : h("button.lib-btn", { type: "button", text: _t("Choose a folder"), onclick: () => folder.click() }), file, folder), note,
      h("h3.lib-h", { text: _t("What works") }), h("p.lib-own-p", { text: _t("{0} A Bible kept in Obsidian as notes is found by itself.", BIBLES_THAT_WORK) }),
      h("h3.lib-h", { text: _t("A Bible you bought in an app") }), h("p.lib-own-p", { text: _t("Logos and Kindle and Olive Tree keep their Bibles locked. They open only there. You may be able to read the same version here over the internet. That takes a key from a Bible service.") }),
      h("div.lib-own-put", null, h("button.lib-btn", { type: "button", text: _t("Connect a Bible service"), onclick: () => { this.close(); new ServiceModal(plugin, (id) => this.done?.(id)).open(); } })),
      h("p.lib-own-safe", { text: _t("Everything is read on this {0}. Nothing is sent anywhere.", device()) }));
    if (this.files?.length) take(this.files);
  }
  onClose() { this.contentEl.replaceChildren(); }
}
// `done` says true when it has put the new Bible where it belongs itself.
function openOwnBible(plugin, id, got, done) {
  if (done?.(id) === true) return;
  plugin.app.workspace.getLeavesOfType(VIEW)[0]?.view?.go?.({ kind: "bible", ...firstIn(got.books, strip(plugin.data.last || { book: 42, chapter: 1, from: 0, to: 0 })), bibles: [id] });
}
Object.assign(module.exports.test, { unhideText: (t) => unhide(t), TableFile, bibleFromBook, versesRunning, htmlBlocks, lineBlocks, soundBible, longBook, whyNoBible, OwnBibleModal });
