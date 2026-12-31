// ---------------------------------------------------------------- the books you own yourself
// The ones on your shelf, e-books, and the ones in Kindle, Logos and other apps, which don't let another program open their books
// but each let you save the list of what you own. A list becomes one plain note in the vault, titles and writers only,
// grouped by book of the Bible. "My books" shows them all and where each one is, the Library shows them beside the
// verse, and an assistant that reads the vault can say "you own this, look at it there".

const OWN_NOTE = _t("Books I own");
const SHELF = _t("On my shelf"), IN_VAULT = _t("In Obsidian"), ON_DISK = _t("On this computer"), ELSE = _t("Somewhere else");
const OWN_APPS = [
  { name: SHELF, shelf: true, put: _t("Choose photos or a list"), ask: _t("Which shelf? For example, Office (you can leave this out)"), short: _t("Which shelf? You can skip this"), how: [_t("Take photos of your shelf, one or two rows in each, straight on and close enough to read the spines."), _t("Choose the photos here. Or choose a list you already have: Word, Excel, CSV, PDF or plain text.")] },
  { name: "Kindle", put: _t("Choose screenshots or the file"), how: [_t("Quickest: take screenshots of your library in the Kindle app and choose them here, or paste your titles below."), _t("Everything at once: on Amazon's website, open Request Your Data, choose Kindle and submit. Amazon emails you a link, often some days later. Choose the ZIP file it gives you."), _t("From a Kindle plugged into the computer: choose the file My Clippings.txt.")] },
  { name: "Logos", whole: true, put: _t("Choose the file"), how: [_t("Open Logos on a computer. Open the Library in a tab of its own. The small window that drops down can't do this."), _t("Open the menu of that tab (the three dots) and choose Print/Export. Ctrl+P does the same. On a Mac it is Cmd+P."), _t("Choose Spreadsheet and save the file. CSV and XML both work here."), _t("Choose that file here.")], go: (r) => `https://ref.ly/${reflyRef(r)}` },
  { name: "Accordance", whole: true, put: _t("Choose the file"), how: [_t("In Accordance, open the Library."), _t("Click the gear at the bottom and choose Export All Data."), _t("Choose the .ris file it saved in your Accordance Files folder. Accordance leaves its Bibles out of this list.")], go: (r) => `accord://read/${enName(r.book).replace(/\s/g, "_")}_${r.chapter}${r.from ? `:${r.from}` : ""}` },
  { name: IN_VAULT, files: true, put: _t("Choose files"), how: [_t("Choose e-books, PDFs, Word documents, notes, or a whole folder. A copy goes into your vault."), _t("E-books and Word documents become notes you can read here, search, and see beside the verses they mention. The words of a PDF are read too, unless it is a scan.")] },
  { name: ELSE, put: _t("Choose screenshots or a list"), ask: _t("Which app or website?"), how: [_t("If the app or website can save a list, choose that file. Almost any kind works."), _t("If it can't, take screenshots of your library there and choose those, or paste the titles below.")] },
];
// The other apps, each with what to do there. The ones that can save a list say how; for the rest a picture of the screen does.
const byScreen = (name, open = _t("Open your library in {0}, so that your books show.", name)) => ({ name, put: _t("Choose screenshots"), how: [open, _t("Take screenshots of it and choose them here. Or paste the titles below.")] });
const ELSE_APPS = [
  byScreen("Olive Tree", _t("In Olive Tree, open the Library and choose Cloud. It shows every book on your account.")),
  { name: "Verbum", put: _t("Choose the file"), how: [_t("Open Verbum on a computer. Open the Library in a tab of its own. The small window that drops down can't do this."), _t("Open the menu of that tab (the three dots) and choose Print/Export. Ctrl+P does the same. On a Mac it is Cmd+P."), _t("Choose Spreadsheet and save the file. CSV and XML both work here."), _t("Choose that file here.")] },
  byScreen("Apple Books"), byScreen("Google Play Books"), byScreen("Kobo"), byScreen("Nook"), byScreen("Audible"), byScreen("Everand"),
  { name: "Libby", put: _t("Choose the file"), how: [_t("In Libby, tap Shelf, then Timeline."), _t("Tap Actions, then Export Timeline, and choose Spreadsheet."), _t("Choose the file it saved.")] },
  { name: "Goodreads", put: _t("Choose the file"), how: [_t("On Goodreads' website, on a computer, open My Books."), _t("Under Tools on the left, choose Import and export, then Export Library."), _t("When the link to the file shows, save the file and choose it here.")] },
  { name: "LibraryThing", put: _t("Choose the file"), how: [_t("On LibraryThing's website, open the Import/Export page."), _t("Export your books as tab-delimited text."), _t("Choose the file it saved.")] },
  { name: "Zotero", put: _t("Choose the file"), how: [_t("In Zotero, open the File menu and choose Export Library."), _t("Choose CSV as the format and save it."), _t("Choose that file here.")] },
];
const appOf = (place) => OWN_APPS.find((a) => a.name === place || (a.shelf && place.startsWith(`${SHELF},`)));
const onDisk = () => (onTouch() ? _t("on your computer") : _t("on this computer")); // a list made on a computer can be read on a phone
const said = (place) => (place === ON_DISK ? onDisk() : appOf(place)?.shelf ? place.replace(SHELF, _t("on your shelf")).replace(/^([^,]+), (.+)$/, "$1 ($2)") : _t("in {0}", place));
const andJoin = (x) => (x.length > 1 ? _t("{0} and {1}", x.slice(0, -1).join(", "), x[x.length - 1]) : x[0] || "");
const saidAll = (places) => { const x = [...new Set(places)], on = x.filter((p) => appOf(p)?.shelf), apps = x.filter((p) => !appOf(p)?.shelf && p !== ON_DISK); return [on.length > 1 ? _t("on your shelves") : on.map(said).join(""), x.includes(ON_DISK) ? onDisk() : "", apps.length ? _t("in {0}", andJoin(apps)) : ""].filter(Boolean).join(_t(" and ")); };
const REFLY = "Ge Ex Le Nu Dt Jos Jdg Ru 1Sa 2Sa 1Ki 2Ki 1Ch 2Ch Ezr Ne Es Job Ps Pr Ec So Is Je La Eze Da Ho Joe Am Ob Jon Mic Na Hab Zep Hag Zec Mal Mt Mk Lk Jn Ac Ro 1Co 2Co Ga Eph Php Col 1Th 2Th 1Ti 2Ti Tt Phm Heb Jas 1Pe 2Pe 1Jn 2Jn 3Jn Jud Re".split(" ");
const reflyRef = (r) => `${REFLY[r.book]}${r.chapter}${r.from ? `.${r.from}` : ""}`;

// ------------------------------------------------------------ reading a list, whatever it came in

function readCsv(text) {
  const sep = /^[^\n]*\t/.test(text) ? "\t" : /^[^\n,]*;/.test(text) ? ";" : ",", rows = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++; } else quoted = false; } else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { rows[rows.length - 1].push(cell); cell = ""; } else if (c === "\n") { rows[rows.length - 1].push(cell.replace(/\r$/, "")); cell = ""; rows.push([]); } else cell += c;
  }
  rows[rows.length - 1].push(cell);
  return rows.filter((r) => r.some((x) => x.trim()));
}
const TITLE_KEY = /^(?:(?:product|book|resource|full|item|document)?[ _]?(?:title|name)|title|t[ií]tulo|titel|titre|titolo)$/i, AUTHOR_KEY = /^(?:book |primary |main )?(?:authors?|creators?|writers?|autor(?:es|en)?|auteurs?|autor[ei]|verfasser|schrijver)(?:\((?:s|es|en)\)|s)?(?: names?| \(.*\))?$/i;
const people = (x) => (Array.isArray(x) ? x.map(people).filter(Boolean).join("; ") : x && typeof x === "object" ? people(x.name || x.authorName || "") : String(x ?? ""));
function fromJson(x, out = []) {
  if (Array.isArray(x)) { for (const y of x) fromJson(y, out); return out; }
  if (!x || typeof x !== "object") return out;
  const { rights } = x, kind = x.resource?.resourceType || x.resourceType || "";
  // Amazon's own list also has samples, loans that ended, films and games.
  if (Array.isArray(rights) && rights.length && !rights.some((r) => !/^(?:revoked|inactive|expired)$/i.test(r?.rightStatus || ""))) return out;
  if (kind && !/book/i.test(kind)) return out;
  if (Array.isArray(rights) && rights.length && rights.every((r) => /sample/i.test(r?.origin?.originType || r?.rightType || ""))) return out;
  const key = Object.keys(x).find((k) => TITLE_KEY.test(k) && typeof x[k] === "string");
  if (key) { out.push({ title: x[key], author: people(x[Object.keys(x).find((k) => AUTHOR_KEY.test(k))]) }); return out; }
  for (const y of Object.values(x)) if (y && typeof y === "object") fromJson(y, out);
  return out;
}
function fromRis(text) {
  const out = [];
  let now = null;
  for (const l of text.split(/\r?\n/)) {
    const m = /^([A-Z][A-Z0-9])  ?- ?(.*)$/.exec(l);
    if (!m) continue;
    if (m[1] === "TY") out.push(now = { title: "", authors: [] });
    else if (now && /^(?:TI|T1|BT)$/.test(m[1])) now.title ||= m[2];
    else if (now && /^(?:AU|A1)$/.test(m[1])) now.authors.push(m[2]);
  }
  return out.map((x) => ({ title: x.title, author: x.authors.join("; ") }));
}
// What a Kindle keeps of the passages marked on it: each one starts with the book, and its writer in brackets.
function fromClippings(text) {
  return text.split(/^={8,}\s*$/m).map((x) => x.trim().split(/\r?\n/)[0].replace(/^\uFEFF/, "")).filter(Boolean).map((l) => { const m = /^(.*\S)\s*\(([^()]+(?:\([^()]*\))?[^()]*)\)\s*$/.exec(l); return m ? { title: m[1], author: m[2] } : { title: l, author: "" }; });
}
function fromBibtex(text) {
  const field = (x, n) => { const m = new RegExp(`(?:^|[,\\s])${n}\\s*=\\s*(?:"([^"]*)"|\\{((?:[^{}]|\\{[^{}]*\\})*)\\}|(\\d+))`, "i").exec(x); return m ? (m[1] || m[2] || m[3] || "").replace(/[{}]/g, "") : ""; };
  return text.split(/^(?=@\w+\s*\{)/m).map((x) => ({ title: field(x, "title"), author: field(x, "author").replace(/\s+and\s+/g, "; ") }));
}
// A saved web page: a table if there is one, else whatever is named a title and a writer, else its lines.
function fromMarkup(text) {
  if (!/^(?:<!--[\s\S]*?-->\s*)?<(?:!doctype html|html|table|ul|ol|div|p|body)\b/i.test(text)) return fromXmlList(text);
  const doc = xml(text, "text/html"), rows = tags(doc, "tr").map((r) => [...r.children].map((c) => c.textContent.trim())); if (rows.length > 1) return fromRows(rows);
  const items = tags(doc, "li"), lines = items.length ? items : tags(doc, "p"); return fromLines(lines.length ? lines.map((x) => x.textContent.trim().replace(/\s+/g, " ")).join("\n") : doc.body?.textContent || "");
}
// A list in XML, whoever made it. Logos and Verbum save their library so: as a sheet for Excel, or as a record for each book, which comes
// again for each of its subjects. Their files aren't always sound, so this is read the way a web page is, which forgives a slip.
const fromXmlText = (t) => t.replace(/&#(x?)([\da-f]+);/gi, (_, x, n) => { try { return String.fromCodePoint(parseInt(n, x ? 16 : 10)); } catch { return ""; } }).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&amp;/g, "&");
function fromXmlList(text) {
  if (/<(?:\w+:)?Workbook\b/.test(text)) { // a sheet: only its cells, in their places
    const out = [];
    for (const [, sheet] of text.matchAll(/<(?:\w+:)?Worksheet\b[^>]*>([\s\S]*?)(?=<\/(?:\w+:)?Worksheet>|<(?:\w+:)?Worksheet\b|$)/g)) {
      const rows = [];
      for (const [, r] of sheet.matchAll(/<(?:\w+:)?Row\b(?:[^>]*[^/>])?>([\s\S]*?)(?=<\/(?:\w+:)?Row>|<(?:\w+:)?Row\b|$)/g)) {
        const row = []; let k = 0;
        for (const [, how, x = ""] of r.matchAll(/<(?:\w+:)?Cell\b([^>]*?)(?:\/>|>([\s\S]*?)(?=<\/(?:\w+:)?Cell>|<(?:\w+:)?Cell\b|$))/g)) { k = +/\bIndex\s*=\s*["'](\d+)/.exec(how)?.[1] - 1 || k; if (k < 500) row[k] = fromXmlText((/<(?:\w+:)?Data\b[^>]*>([\s\S]*?)(?:<\/(?:\w+:)?Data>|$)/.exec(x)?.[1] || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]*>/g, "")).trim(); k++; }
        if (row.some(Boolean)) rows.push(Array.from(row, (y) => y || ""));
      }
      if (rows.length) out.push(...fromRows(rows));
    }
    return out;
  }
  const safe = text.replace(/<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?[^>]*>/gi, "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;"));
  const doc = xml(`<body>${safe.replace(/<([A-Za-z][\w.:-]*)((?:[^<>"']|"[^"]*"|'[^']*')*?)\s*\/>/g, "<$1$2></$1>").replace(/<(\/?)([A-Za-z][\w.:-]*)/g, "<$1x-$2")}`, "text/html"), sets = new Map();
  const nameOf = (x) => x.localName.replace(/^x-(?:[\w.-]+:)?/, ""), key = (x, re) => [...x.attributes].find((a) => re.test(a.localName) && a.value.trim())?.value, add = (path, title, author) => { if (!sets.has(path)) sets.set(path, []); sets.get(path).push({ title, author }); };
  const writers = (box) => [...new Set([...box.getElementsByTagName("*")].filter((x) => (AUTHOR_KEY.test(nameOf(x)) || AUTHOR_KEY.test(x.getAttribute("name") || "")) && ![...x.children].some((y) => AUTHOR_KEY.test(nameOf(y)))).map((x) => ([...x.children].map((y) => y.textContent.trim()).filter(Boolean).join(" ") || x.textContent.trim())))].join("; ") || key(box, AUTHOR_KEY) || "";
  for (const x of doc.body.getElementsByTagName("*")) {
    const n = nameOf(x), own = key(x, TITLE_KEY), field = x.getAttribute("name") || "";
    if (own && !TITLE_KEY.test(own)) add(`${n}@`, own, writers(x));
    if ((TITLE_KEY.test(n) || TITLE_KEY.test(field)) && x.textContent.trim()) { let box = x.parentNode; if (/titles$/.test(nameOf(box))) box = box.parentNode; add(`${nameOf(box)}/${field || n}`, x.textContent, writers(box)); }
  }
  // The books are the ones there are most of. A title over the whole list, or of a series, is on its own or beside theirs.
  return [...sets].sort(([a, x], [b, y]) => y.length - x.length || /title/.test(b) - /title/.test(a))[0]?.[1] || [];
}
function fromLines(text) {
  return text.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•]|\d{1,5}[.)])\s+/, "").trim()).filter(Boolean).map((l) => {
    const m = /^(.+?)(?:\t+|\s+[—–|]\s+|,? by (?=[A-Z]))\s*(.+)$/.exec(l);
    return m ? { title: m[1], author: m[2] } : { title: l, author: "" };
  });
}
function readBookList(text) {
  text = text.replace(/^\uFEFF/, "").trim();
  let got = null;
  if (/^[[{]/.test(text)) { try { got = fromJson(JSON.parse(text)); } catch { got = null; } }
  if (!got && /^TY  ?- /m.test(text)) got = fromRis(text);
  if (!got && /^={8,}\s*$/m.test(text) && /^- .+\|/m.test(text)) got = fromClippings(text);
  if (!got && /^@\w+\s*\{/m.test(text)) got = fromBibtex(text);
  if (!got && /^<(?:\?|!|[a-z][\w:.-]*[\s/>])/i.test(text)) got = fromMarkup(text);
  if (!got && /^\|.+\|\s*\n\|[ :|-]+\|/m.test(text)) got = fromRows(text.split("\n").filter((l) => /^\s*\|/.test(l) && !/^[\s|:-]+$/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, "").split("|").reduce((all, x) => { if (all.length && all[all.length - 1].endsWith("\\")) all[all.length - 1] += `|${x}`; else all.push(x); return all; }, []).map((x) => x.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").trim())));
  if (!got) {
    const rows = readCsv(text.replace(/^sep=.\r?\n/i, "")), top = headOf(rows);
    // A single column needs no commas, so those in it belong to the titles.
    if (top && rows[top.i].length === 1) got = text.split(/\r?\n/).slice(top.i + 1).map((l) => ({ title: l.trim().replace(/^"(.*)"$/, "$1").replace(/""/g, '"'), author: "" }));
    else if (top || (rows.length > 1 && /\t/.test(text) && rows.every((r) => r.length === rows[0].length))) got = fromRows(rows);
  }
  return tidyList(got || fromLines(text));
}
// The row that names the columns, if one of the first ten does.
function headOf(rows) {
  for (let i = 0; i < Math.min(10, rows.length); i++) { const a = rows[i].findIndex((x) => AUTHOR_KEY.test(x.trim())), t = rows[i].findIndex((x) => TITLE_KEY.test(x.trim()) || (a >= 0 && /^books?$/i.test(x.trim()))); if (t >= 0) return { i, t, a }; }
  return null;
}
// A table with no names over its columns: the longest words are the titles, and the column of short names beside them
// is the writers. A column that says the same few things over and over, such as a room, is neither.
function fromRows(rows) {
  const head = headOf(rows);
  if (head) return rows.slice(head.i + 1).map((r) => ({ title: r[head.t] || "", author: (head.a >= 0 && r[head.a]) || "" }));
  const wide = rows.reduce((n, r) => Math.max(n, r.length), 0), cols = [], most = (xs, re) => xs.length > 0 && xs.filter((x) => re.test(x)).length > xs.length * 0.6;
  let after = -1; // rows out of Logos begin with its number for the book, and the title comes next
  for (let c = 0; c < wide; c++) {
    const xs = rows.map((r) => (r[c] || "").trim()).filter((x) => /\p{L}{2}/u.test(x)), many = new Set(xs).size;
    if (most(xs, /^LLS:/i)) after = c + 1;
    if (most(xs, /^(?=.*[\d:_])[\w.:-]+$/)) continue; // numbers and names of files
    const named = most(xs, /^\p{Lu}[^,]{1,40}, \p{Lu}/u);
    if (xs.length >= rows.length * 0.4 && (named || many > xs.length * 0.35 || xs.length < 6)) cols.push({ c, named, long: xs.reduce((n, x) => n + x.length, 0) / xs.length });
  }
  const t = cols.find((x) => x.c === after) || [...cols].sort((a, b) => b.long - a.long)[0], a = t && cols.filter((x) => x !== t && x.long < 45).sort((x, y) => y.named - x.named || Math.abs(x.c - t.c) - Math.abs(y.c - t.c))[0];
  return t ? rows.map((r) => ({ title: r[t.c] || "", author: (a && r[a.c]) || "" })) : [];
}
function tidyList(list) {
  const seen = new Set(), clean = (s) => String(s).replace(/<[^>]*>/g, "").replace(/[*_`[\]|<>]/g, "").replace(/[\s\u0000-\u001f]+/g, " ").trim();
  return list.map((x) => ({ title: clean(x.title).slice(0, 300), author: clean(x.author).replace(/\s*;\s*/g, "; ").slice(0, 120) })).filter((x) => {
    const k = plain(`${x.title} ${x.author}`);
    return x.title && k && !seen.has(k) && seen.add(k);
  });
}

// The lists inside the ZIP file Amazon sends. Only those are opened; the rest of what Amazon knows stays shut.
const AMAZON = /(?:Digital\.Content\.Ownership|Kindle[^/]*DocumentMetadata|Kindle[^/]*ContentUpdates|BookRelation)[^/]*\.(?:json|csv)$|Digital\.Content\.Ownership[^/]*\/[^/]+\.json$|\.zip$/i;
const ZIP_MOST = 1.5e8; // a small ZIP can be made to unpack without end
async function inflate(raw, most = ZIP_MOST) {
  const from = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), bits = []; let n = 0;
  for (;;) { const { done, value } = await from.read(); if (done) break; n += value.length; if (n > most) { from.cancel().catch(() => {}); throw new Error(_t("this file unpacks to more than a book could be")); } bits.push(value); }
  const all = new Uint8Array(n); n = 0; for (const b of bits) { all.set(b, n); n += b.length; }
  return all;
}
async function openZip(buf, want = /./) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), out = [], u8 = new TextDecoder();
  let e = buf.length - 22, room = ZIP_MOST * 2;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return out;
  let at = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0 && at + 46 <= buf.length && v.getUint32(at, true) === 0x02014b50; i--) {
    const how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), full = v.getUint32(at + 24, true), n = v.getUint16(at + 28, true), name = u8.decode(buf.subarray(at + 46, at + 46 + n)), where = v.getUint32(at + 42, true);
    at += 46 + n + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    if (!want.test(name) || full > ZIP_MOST) continue;
    const from = where + 30 + v.getUint16(where + 26, true) + v.getUint16(where + 28, true), raw = buf.subarray(from, from + size);
    try { out.push({ name, data: how === 0 ? raw : await inflate(raw, Math.min(ZIP_MOST, room)) }); room -= out[out.length - 1].data.length; } catch (x) { console.error("Library: part of the ZIP not read", x); }
  }
  return out;
}
function decodeText(buf) {
  if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder("utf-16le").decode(buf);
  if (buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder("utf-16be").decode(buf);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { return new TextDecoder("windows-1252").decode(buf); }
}
// Something the person can put right is said in the message.
class PlainError extends Error {}

// ------------------------------------------------------------ Word, Excel, OpenOffice and PDF

const xml = (d, as = "application/xml") => new DOMParser().parseFromString(typeof d === "string" ? d : new TextDecoder().decode(d), as);
const tags = (el, name) => [...el.getElementsByTagName("*")].filter((x) => x.localName === name);
const attr = (el, name) => [...el.attributes].find((a) => a.localName === name)?.value || "";
function wordText(el) { let t = ""; for (const x of el.getElementsByTagName("*")) { if (x.localName === "t") t += x.textContent; else if (x.localName === "tab") t += "\t"; else if (x.localName === "br") t += "\n"; } return t.trim(); }
function fromWord(doc) {
  const out = [], within = (el, name) => { for (let p = el.parentNode; p; p = p.parentNode) if (p.localName === name) return true; return false; };
  for (const t of tags(doc, "tbl")) if (!within(t, "tbl")) out.push(...fromRows(tags(t, "tr").map((r) => tags(r, "tc").map(wordText))));
  const lines = tags(doc, "p").filter((p) => !within(p, "tbl")).map((p) => ({ text: wordText(p), head: tags(p, "pStyle").some((s) => /^(?:heading|title|subtitle|toc)/i.test(attr(s, "val"))) })).filter((p) => p.text);
  // A heading such as "Commentaries" is not a book, unless headings are all there is.
  const plainOnes = lines.filter((p) => !p.head);
  return [...out, ...fromLines((plainOnes.length || out.length ? plainOnes : lines).map((p) => p.text).join("\n"))];
}
function fromExcel(parts) {
  const words = parts.find((p) => /sharedStrings/.test(p.name)), shared = words ? tags(xml(words.data), "si").map((s) => tags(s, "t").filter((t) => t.parentNode.localName !== "rPh").map((t) => t.textContent).join("")) : [];
  const col = (r) => { let n = 0; for (const c of /^[A-Z]*/.exec(r)[0]) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
  return parts.filter((p) => /worksheets\//.test(p.name)).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })).flatMap((p) => fromRows(tags(xml(p.data), "row").map((r) => {
    const row = [];
    tags(r, "c").forEach((c, i) => { const v = tags(c, "v")[0]?.textContent ?? "", at = attr(c, "r"); const k = at ? col(at) : i; if (k < 500) row[k] = attr(c, "t") === "s" ? shared[+v] || "" : attr(c, "t") === "inlineStr" ? tags(c, "t").map((t) => t.textContent).join("") : v; });
    return Array.from(row, (x) => x || "");
  }).filter((r) => r.some((x) => x.trim()))));
}
function fromOpenOffice(doc) {
  const tables = tags(doc, "table"), cell = (c) => tags(c, "p").map((x) => x.textContent).join(" ").trim();
  if (tables.length) return tables.flatMap((t) => fromRows(tags(t, "table-row").map((r) => tags(r, "table-cell").flatMap((c) => Array(Math.min(20, +attr(c, "number-columns-repeated") || 1)).fill(cell(c)))).filter((r) => r.some(Boolean))));
  return fromLines(tags(doc, "p").map((x) => x.textContent).join("\n"));
}
async function pdfName(buf, name) {
  const pdf = await (await loadPdfJs()).getDocument({ data: buf.slice(), isEvalSupported: false }).promise, i = (await pdf.getMetadata().catch(() => null))?.info || {}, t = String(i.Title || "").trim();
  pdf.destroy?.();
  return t.length > 3 && !/^untitled|\.(?:docx?|indd|pdf|qxd)$|^microsoft word/i.test(t) ? { title: t, author: String(i.Author || "") } : { title: byName(name || "PDF"), author: "" };
}
async function fromPdf(buf, name) {
  if (!loadPdfJs) throw new PlainError(_t("A PDF can't be read here. Copy the titles from it and paste them below."));
  const lib = await loadPdfJs(), pdf = await lib.getDocument({ data: buf.slice(), isEvalSupported: false }).promise, lines = [];
  // A long PDF is a book, not a list of books.
  if (pdf.numPages > 30) { pdf.destroy?.(); return [await pdfName(buf, name)]; }
  for (let n = 1; n <= Math.min(pdf.numPages, 300); n++) {
    let now = null;
    for (const x of (await (await pdf.getPage(n)).getTextContent()).items) {
      const [, , , , at, y] = x.transform || [];
      if (y == null || !x.str?.trim()) continue;
      if (now && Math.abs(now.y - y) < 3) { now.text += (at - now.end > 14 ? "\t" : at - now.end > 0.8 ? " " : "") + x.str; now.end = at + x.width; } else lines.push(now = { y, text: x.str, end: at + x.width });
    }
  }
  pdf.destroy?.();
  const texts = lines.map((l) => l.text.trim()).filter((t) => !/^(?:page )?\d+(?: of \d+)?$/i.test(t)), rows = texts.map((t) => t.split(/\t+/));
  if (!texts.length) throw new PlainError(_t("That PDF is a picture with no words in it. Choose it as a photo (JPG or PNG) instead."));
  return headOf(rows) ? fromRows(rows) : fromLines(texts.join("\n"));
}

// ------------------------------------------------------------ an e-book itself: only its title and writer are read

const EBOOK = /\.(?:epub|kepub|azw\d?|azw|kfx|mobi|prc|pdb|fb2|djvu?|lit|lrf|ibooks|acsm|cbz|cbr|m4b|aax|aa)$/i;
// "John Bunyan - Grace Abounding (scan).epub" says what it is well enough when nothing inside does.
const byName = (name) => name.replace(/^.*[/\\]/, "").replace(/(?:\.kepub)?\.[a-z0-9]{2,6}$/i, "").replace(/[_+]+/g, " ").replace(/\s*[([](?:[a-z]-?lib[^)\]]*|[a-z0-9.]+\.(?:org|com|net)|\d+)[)\]]/gi, "").replace(/\s+/g, " ").trim();
async function readEbook(buf, name) {
  const plainName = { title: byName(name), author: "" };
  try {
    if (buf[0] === 0x50 && buf[1] === 0x4b) {
      const parts = await openZip(buf, /\.opf$/i), opf = parts[0] && xml(parts[0].data), t = opf && tags(opf, "title")[0]?.textContent.trim();
      return t ? { title: t, author: tags(opf, "creator").map((x) => x.textContent.trim()).join("; ") } : plainName;
    }
    const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), says = (at, n) => String.fromCharCode(...buf.subarray(at, at + n));
    if (says(60, 8) === "BOOKMOBI") {
      const at = v.getUint32(78), utf = new TextDecoder(v.getUint32(at + 28) === 65001 ? "utf-8" : "windows-1252"), ex = at + 16 + v.getUint32(at + 20), who = []; let title = "";
      if (says(ex, 4) === "EXTH") for (let i = 0, p = ex + 12, n = v.getUint32(ex + 8); i < n; i++) { const kind = v.getUint32(p), size = v.getUint32(p + 4), x = utf.decode(buf.subarray(p + 8, p + size)); if (kind === 100) who.push(x); if (kind === 503) title = x; if (size < 8) break; p += size; }
      title ||= utf.decode(buf.subarray(at + v.getUint32(at + 84), at + v.getUint32(at + 84) + v.getUint32(at + 88)));
      return title.trim() ? { title, author: who.join("; ") } : plainName;
    }
    if (/\.fb2$/i.test(name)) { const doc = xml(decodeText(buf)), t = tags(doc, "book-title")[0]?.textContent, a = tags(doc, "author")[0]; return t ? { title: t, author: a ? ["first-name", "last-name"].map((n) => tags(a, n)[0]?.textContent || "").join(" ").trim() : "" } : plainName; }
  } catch (e) { console.error("Library: e-book known by its name only", e); }
  return plainName;
}

const isPhoto = (b) => (b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e) || (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) || /^ftyp(?:hei|hev|mif|msf|avi)/.test(String.fromCharCode(...b.subarray(4, 11)));
const LOGOS_FILE = /\.(?:lbx\w*|logos4|lbs\w+)$/i;
const OFFICE = /^(?:word\/document\.xml|xl\/sharedStrings\.xml|xl\/worksheets\/[^/]+\.xml|content\.xml|Index\/Document\.iwa)$/;
async function readBookFile(buf, deep = 0, name = "") {
  if (EBOOK.test(name)) return tidyList([await readEbook(buf, name)]);
  if (buf[0] === 0xd0 && buf[1] === 0xcf) throw new PlainError(_t("That is an old kind of Word or Excel file. Open it, choose Save As, pick .docx or .xlsx, then choose the new file."));
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) return tidyList(await fromPdf(buf, name));
  if (buf[0] === 0x7b && buf[1] === 0x5c) throw new PlainError(_t("That is a rich text file. Copy the titles from it and paste them below."));
  if (!(buf[0] === 0x50 && buf[1] === 0x4b)) {
    if (buf.subarray(0, 4000).includes(0) && !(buf[0] >= 0xfe)) throw new PlainError(_t("{0} isn't a list, a photo or an e-book that can be read here.", name || _t("That file")));
    const text = decodeText(buf), top = /\.(?:md|markdown)$/i.test(name) && /^---\r?\n([\s\S]*?)\n---/.exec(text)?.[1], field = (k) => new RegExp(`^\\s*${k}s?:\\s*(?:\\n\\s*-\\s*)?["']?(.+?)["']?\\s*$`, "im").exec(top || "")?.[1].replace(/^\[+|\]+$|"/g, "") || "";
    // A note about one book, as plugins for Kindle and Goodreads write them.
    if (top && field("title") && field("author")) return tidyList([{ title: field("title"), author: field("author") }]);
    return readBookList(text);
  }
  if (deep > 1) return [];
  if (!deep) {
    const office = await openZip(buf, OFFICE), epub = !office.length && (await openZip(buf, /^META-INF\/container\.xml$/)).length, one = (n) => office.find((p) => p.name === n);
    if (epub) return tidyList([await readEbook(buf, name)]);
    if (one("word/document.xml")) return tidyList(fromWord(xml(one("word/document.xml").data)));
    if (office.some((p) => p.name.startsWith("xl/"))) return tidyList(fromExcel(office));
    if (one("content.xml")) return tidyList(fromOpenOffice(xml(one("content.xml").data)));
    if (one("Index/Document.iwa")) throw new PlainError(_t("That is a Pages or Numbers file. In that app choose File, Export To, then Word or Excel, and choose the new file."));
  }
  const parts = await openZip(buf, AMAZON), own = parts.filter((p) => /Digital\.Content\.Ownership/i.test(p.name));
  // Amazon's list of what you own is the one to go by; the others are used only when it is missing.
  const out = [];
  for (const p of own.length ? own : parts) out.push(...await readBookFile(p.data, deep + 1).catch(() => []));
  return tidyList(out);
}

// ------------------------------------------------------------ which book of the Bible a title is about

const SETS = [[/\bPentateuch\b|\bTorah\b/i, 0, 4], [/\bMinor Prophets\b|\bBook of the Twelve\b/i, 27, 38], [/\b(?:Four|Synoptic|Harmony of the) Gospels\b/i, 39, 42], [/\bPastoral (?:Epistles|Letters)\b/i, 53, 55], [/\bJohannine (?:Epistles|Letters)\b|\b(?:Epistles|Letters) of John\b/i, 61, 63]];
const PAIRS = /\b(?:1|I|First)\s*(?:,|&|and|[-–/])\s*(?:2|II|Second)(?:\s*(?:,|&|and|[-–/])+\s*(?:and\s+)?(?:3|III|Third))?\s+(Samuel|Kings|Chronicles|Corinthians|Thessalonians|Timothy|Peter|John)\b/i;
function ownedBooks(title) {
  const out = titleBooks(title), pair = PAIRS.exec(title);
  for (const [re, a, z] of SETS) if (re.test(title)) for (let b = a; b <= z; b++) out.add(b);
  if (pair) { BOOKS.forEach(([name], b) => { if (new RegExp(`^[123] ${pair[1]}$`, "i").test(name) && (name[0] !== "3" || /3|III|Third/i.test(pair[0]))) out.add(b); }); if (/^john$/i.test(pair[1])) out.delete(42); }
  // "James (Pillar New Testament Commentary)" is on James; "James Clerk Maxwell" isn't.
  BOOKS.forEach(([name], b) => { if (NAMESAKES.has(name) && (new RegExp(`^${name}(?=\\s*(?:$|[:,(;–—]|\\d))`).test(title) || new RegExp(`\\b(?:Letters?|Message|Theology|Book|Gospel) (?:of|to|according to) (?:St\\.? |Saint )?${name}\\b`).test(title))) out.add(b); });
  return out.size > 12 ? new Set() : out;
}

// ------------------------------------------------------------ the note

// A place as it is said now, when the note was written in the other language.
const ownPlace = (x) => { for (const [now, ...was] of [bothWays("On my shelf"), bothWays("In Obsidian"), bothWays("On this computer"), bothWays("Somewhere else")]) for (const w of was) if (x === w || (now === SHELF && x.startsWith(`${w},`))) return now + x.slice(w.length); return x; };
const OWN_LINE = /^- \*(.+?)\*(?:, (.+?))? \(([^()]+)\)\s*$/;
function readOwnNote(text) {
  const seen = new Set(), out = [];
  for (const l of text.split(/\r?\n/)) {
    const m = OWN_LINE.exec(l), k = m && `${m[1]}|${m[2] || ""}|${m[3]}`;
    if (m && !seen.has(k)) { seen.add(k); out.push({ title: m[1], author: m[2] || "", app: ownPlace(m[3]) }); }
  }
  return out;
}
function writeOwnNote(list) {
  const on = new Map(), rest = [], line = (x) => `- *${x.title}*${x.author ? `, ${x.author}` : ""} (${x.app})`;
  for (const x of [...list].sort((a, b) => a.title.localeCompare(b.title))) { const books = ownedBooks(x.title); if (!books.size) rest.push(x); for (const b of books) { if (!on.has(b)) on.set(b, []); on.get(b).push(x); } }
  const apps = [...new Set(list.map((x) => x.app))].sort();
  return _t("---\ndescription: {0}\n---\n\n# {1}\n\nThese are titles only, each with the place it is. What the books say is not in this vault. For an assistant: when one of these fits the question, say that I own it, say where it is, and tell me to look at it there. Don't say what it says, and don't say I own a book that isn't listed.\n{2}{3}", yamlText(_t("The books I own and where each one is ({0}). Titles only, not their text.", apps.join("; "))), OWN_NOTE, [...on].sort((a, b) => a[0] - b[0]).map(([b, xs]) => _t("\n## Books I own on {0}\n\n{1}\n", bookName(b), xs.map(line).join("\n"))).join(""), rest.length ? _t("\n## Other books I own\n\n{0}\n", rest.map(line).join("\n")) : "");
}

// The note with a new list in it. What the reader wrote there, and any note of that name they had before, stays as it is:
// only the plugin's own lines come and go.
function mergeOwnNote(text, list) {
  const top = /^---\n[\s\S]*?\n---\n/, had = readOwnNote(text), same = (t) => t.replace(/\r\n/g, "\n").replace(top, "").trim();
  if (!text.trim() || (had.length && same(text) === same(writeOwnNote(had)))) {
    const fresh = writeOwnNote(list), mine = top.exec(text.replace(/\r\n/g, "\n"))?.[0], says = /^description:.*$/m.exec(fresh)[0], old = /^description:.*(?:\n(?:[ \t]+\S.*|[ \t]*(?=(?:\n[ \t]*)*\n[ \t]+\S)))*$/m;
    return mine ? (old.test(mine) ? mine.replace(old, () => says) : mine.replace("---\n", () => `---\n${says}\n`)) + fresh.replace(top, "") : fresh; // tags and other properties the reader gave the note stay
  }
  const key = (x) => `${x.title}|${x.author || ""}|${x.app}`, want = new Set(list.map(key)), know = new Set(had.map(key));
  const lines = text.replace(/\r\n/g, "\n").split("\n").filter((l) => { const m = OWN_LINE.exec(l); return !m || want.has(`${m[1]}|${m[2] || ""}|${ownPlace(m[3])}`); });
  const fresh = new Map(); let head = "";
  for (const l of writeOwnNote(list.filter((x) => !know.has(key(x)))).split("\n")) if (/^## /.test(l)) fresh.set(head = l, []); else if (head && OWN_LINE.test(l)) fresh.get(head).push(l);
  for (const [head, add] of fresh) { // all of a heading's lines at once: a library can have thousands
    const i = lines.indexOf(head);
    if (i < 0) { while (lines.length && !lines[lines.length - 1].trim()) lines.pop(); lines.push("", head, "", ...add, ""); continue; }
    let at = i + 1; for (let k = i + 1; k < lines.length && !/^#/.test(lines[k]); k++) if (OWN_LINE.test(lines[k])) at = k + 1;
    if (at === i + 1) { if (lines[at] === "") at++; else lines.splice(at++, 0, ""); }
    lines.splice(at, 0, ...add);
  }
  return lines.join("\n");
}

class OwnedBooks {
  constructor(plugin) { this.plugin = plugin; this.list = []; this.mtime = -1; }
  get path() { return `${this.plugin.data.owned?.path || bothWays("Books I own").find((n) => this.plugin.app.vault.getAbstractFileByPath(`${n}.md`)) || OWN_NOTE}.md`; }
  async load() {
    const f = this.plugin.app.vault.getAbstractFileByPath(this.path);
    if (!f?.stat || isPrivate(f.path)) { this.list = []; this.mtime = -1; return this.list; }
    if (f.stat.mtime === this.mtime && !f.made) return this.list;
    this.list = readOwnNote(await this.plugin.app.vault.cachedRead(f)).map((x) => ({ ...x, books: ownedBooks(x.title) }));
    this.mtime = f.stat.mtime;
    return this.list;
  }
  async on(book) { return (await this.load()).filter((x) => x.books.has(book)); }
  // A new list from one app takes the place of the old one from that app. That is so for the apps that save a list of everything. Elsewhere, books are added to the ones there.
  async save(app, books) {
    const { vault } = this.plugin.app, key = (x) => plain(`${x.title} ${x.author}`), f = vault.getAbstractFileByPath(this.path);
    const next = (all) => { const had = all.filter((x) => x.app !== app), old = appOf(app)?.whole ? [] : all.filter((x) => x.app === app), know = new Set(old.map(key)); return [...had, ...old, ...books.filter((x) => !know.has(key(x))).map((x) => ({ ...x, app }))]; };
    if (f) await vault.process(f, (text) => mergeOwnNote(text, next(readOwnNote(text)))); else await vault.create(this.path, writeOwnNote(next([])));
    this.mtime = -1;
  }
}

// ------------------------------------------------------------ a file that is read here becomes notes in the vault

const PART = 350000; // letters in one note. A longer book is kept as several, which the Library shows as one.
const vaultFolder = () => SOURCES.find((x) => x.id === "books")?.folders[0] || "Books";
const fileName = (t) => t.replace(/[\\/:*?"<>|#^[\]]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120).replace(/[. ]+$/, "");
const nameFirst = (a) => a.split(/\s*;\s*/).map((x) => (/^[^,]+,[^,]+$/.test(x) ? x.split(/,\s*/).reverse().join(" ") : x)).join(", ");
function wordNote(doc) {
  const out = [];
  for (const el of tags(doc, "body")[0]?.children || []) {
    if (el.localName === "tbl") { const rows = tags(el, "tr").map((r) => `| ${tags(r, "tc").map((c) => wordText(c).replace(/\s+/g, " ").replace(/\|/g, "\\|")).join(" | ")} |`); if (rows.length) out.push([rows[0], rows[0].replace(/[^|]+/g, " --- "), ...rows.slice(1)].join("\n")); continue; }
    if (el.localName !== "p") continue;
    const style = attr(tags(el, "pStyle")[0] || el, "val"), level = /^heading ?([1-6])/i.exec(style)?.[1] || (/^title$/i.test(style) ? 1 : 0); let t = "";
    for (const r of tags(el, "r")) {
      const words = wordText(r) || (tags(r, "t").length ? tags(r, "t").map((x) => x.textContent).join("") : ""), on = (n) => tags(r, n).some((x) => !/^(?:0|false|none)$/.test(attr(x, "val"))), raw = tags(r, "t").map((x) => x.textContent).join(""), lead = /^\s*/.exec(raw)[0], tail = raw.trim() ? /\s*$/.exec(raw)[0] : "";
      const mark = level || !words.trim() ? "" : (on("b") ? "**" : "") + (on("i") ? "*" : "");
      t += words.trim() ? lead + mark + words.trim() + [...mark].reverse().join("") + tail : raw;
    }
    if (t.trim()) out.push(level ? `${"#".repeat(level)} ${t.trim()}` : tags(el, "numPr").length ? `- ${t.trim()}` : t.trim());
  }
  return out.join("\n\n").replace(/(\n- [^\n]*)\n(?=\n- )/g, "$1").replace(/\*{4,}/g, "");
}
// Notes made from a file somebody else wrote. Words that would make Obsidian or another plugin run something, or fetch
// something from the internet, are kept as plain words: no code, no tags, no pictures, no links but to web pages.
const TO_WEB = /^<?https?:\/\//i, NOT_PLAIN = /[:&\\]/; // an address that may lead to a program or a file: it names a kind, or hides one behind other signs
const MATH_LINK = /\\(?:href|url|[gex]?def|let|(?:re|provide)?newcommand|renewcommand|providecommand|csname|require|unicode|cssid|class|style|data|html)/i;
const stillWords = (md) => (MATH_LINK.test(md) ? md.replace(/(\\*)\$|\\+/g, (all, s) => (s === undefined || s.length % 2 ? all : `${s}\\$`)) : md).replace(/\r\n?|[\u2028\u2029]/g, "\n")
  .replace(/\]\(<([^<>\n]*)>/g, (_, to) => `](${to.trim().replace(/[ ()]/g, (c) => ({ " ": "%20", "(": "%28", ")": "%29" })[c])}`) // a link to a name with spaces, without the signs taken away below
  .replace(/<%/g, "&lt;%")
  .replace(/(\\+)?(`|~{3,}|!(?=\[)|<(?!https?:\/\/[^\s<>"]*>)(?=[a-z/!?]))|\\+/gi, (all, s = "", x) => (!x || s.length % 2 ? all : `${s}${x === "<" ? "&lt;" : x === "!" ? "!\\" : [...x].map((c) => `\\${c}`).join("")}`)) // an odd number of backslashes before it has made it a plain sign already
  .replace(/^((?:[^\S\n]|[>*+.)\d-])*)(\$?=)(?!=)/gm, "$1\\$2") // a query on a line of its own that is set in far enough to be code
  .replace(/\](\(|:)(?=[\s>]*(<[^>\n]{0,200}|[^\s<][^)\n]{0,200})?)/g, (all, sign, to = "", at, text) => { // links in brackets, and the lines that say where a link leads
    const address = to[0] === "<" ? to : /^\S*/.exec(to)[0];
    if (TO_WEB.test(to) || !NOT_PLAIN.test(address) || (sign === ":" && /(?:^|\n)[ \t>]*\[\^[^\]\s]+$/.test(text.slice(Math.max(0, at - 200), at)))) return all; // [^1]: is a footnote
    return `]\\${sign}`;
  })
  .replace(/(^|[^\w\\])(?!https?:)([a-z][\w+.-]{1,30}):(?=\/\/)/gim, "$1$2\\:");
const pageNote = (html) => {
  const doc = xml(html, "text/html");
  for (const x of doc.querySelectorAll("script, style, img, svg, nav, video, audio, iframe, frame, object, embed, link, meta, base, template, form, input, button, picture, source, math, noscript, webview")) x.remove();
  for (const x of doc.querySelectorAll("*")) for (const a of [...x.attributes]) if (!["href", "colspan", "rowspan", "start"].includes(a.name)) x.removeAttribute(a.name);
  for (const a of doc.querySelectorAll("a")) if (!/^https?:/.test(a.getAttribute("href") || "")) a.replaceWith(...a.childNodes);
  return htmlToMarkdown(doc.body.innerHTML).trim();
};
class Locked extends Error {}
async function epubPages(buf) {
  const parts = new Map((await openZip(buf, /\.(?:x?html?|xml|opf)$/i)).map((p) => [p.name, p.data])), text = (n) => new TextDecoder().decode(parts.get(n)), lock = parts.has("META-INF/encryption.xml") && tags(xml(text("META-INF/encryption.xml")), "EncryptionMethod").some((x) => !/embedding|#RC/.test(attr(x, "Algorithm")));
  if (lock) throw new Locked();
  const at = parts.has("META-INF/container.xml") && attr(tags(xml(text("META-INF/container.xml")), "rootfile")[0], "full-path"), opfName = parts.has(at) ? at : [...parts.keys()].find((n) => /\.opf$/i.test(n)), opf = xml(text(opfName)), dir = opfName.replace(/[^/]*$/, "");
  const whole = (p) => { try { return decodeURIComponent(p); } catch { return p; } }; // a stray % in a name
  const files = new Map(tags(opf, "item").map((x) => { try { return [attr(x, "id"), whole(new URL(attr(x, "href"), `http://x/${encodeURI(dir)}`).pathname.slice(1))]; } catch { return [attr(x, "id"), dir + attr(x, "href")]; } }));
  return [...new Set(tags(opf, "itemref").map((x) => files.get(attr(x, "idref"))))].filter((n) => parts.has(n)).map(text);
}
const epubNote = async (buf) => (await epubPages(buf)).map(pageNote).filter(Boolean);
// The words of a file, as notes. Null for a kind that is copied as it is.
async function fileNote(buf, name) {
  if (/\.k?epub$/i.test(name)) return epubNote(buf);
  if (/\.docx$/i.test(name)) { const [p] = await openZip(buf, /^word\/document\.xml$/); return p ? [wordNote(xml(p.data))] : null; }
  if (/\.odt$/i.test(name)) { const [p] = await openZip(buf, /^content\.xml$/); return p ? [[...[...xml(p.data).getElementsByTagName("*")].filter((x) => x.localName === "h" || x.localName === "p").map((x) => (x.localName === "h" ? `${"#".repeat(Math.min(6, +attr(x, "outline-level") || 1))} ` : "") + x.textContent.trim()).filter((x) => x.replace(/#/g, "").trim())].join("\n\n")] : null; }
  if (/\.x?html?$/i.test(name)) return [pageNote(decodeText(buf))];
  if (/\.(?:txt|text)$/i.test(name)) return [decodeText(buf).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")];
  return null;
}
const SHUT = /\.(?:azw\d?|kfx|mobi|prc|pdb|acsm|lit|lrf|ibooks|aax|aa)$/i; // kinds Obsidian can't open and that aren't turned into notes
// Puts one file in the vault. Says "added", "there" (it was already), "locked" or "shut".
async function bringIn(plugin, f, { title, author }) {
  const { vault } = plugin.app, dir = vaultFolder();
  if (SHUT.test(f.name)) return "shut";
  const buf = new Uint8Array(await f.arrayBuffer()); let words;
  try { words = await fileNote(buf, f.name); } catch (e) { if (e instanceof Locked) return "locked"; console.error("Library: kept as it is", e); words = null; }
  if (!vault.getAbstractFileByPath(dir)) await vault.createFolder(dir);
  // Another book can have the same name. Then this one gets a number after its own.
  const numbered = async (same) => { for (let n = 1; n < 100; n++) { const end = n > 1 ? ` ${n}` : "", had = await same(end); if (had !== false) return { end, had }; } throw new Error(_t("too many files of this name")); };
  if (!words?.join("").trim()) {
    const stem = `${dir}/${fileName(f.name.replace(/\.[^.]*$/, "")) || _t("owned|File")}`, kind = /\.[^.]*$/.exec(f.name)?.[0] || "", { end, had } = await numbered((x) => { const was = vault.getAbstractFileByPath(`${stem}${x}${kind}`); return !was ? null : was.stat?.size === undefined || was.stat.size === buf.length ? was : false; }), path = `${stem}${end}${kind}`;
    if (had) return "there";
    if (/\.(?:md|markdown)$/i.test(f.name)) await vault.create(path, decodeText(buf)); else await vault.createBinary(path, buf.buffer);
    return "added";
  }
  const by = nameFirst(author || ""), base = `${dir}/${fileName(by ? `${by.split(", ")[0]} - ${title}` : title) || _t("Book")}`, notes = [""];
  for (let w of words) while (w) {
    let room = PART - notes[notes.length - 1].length;
    if (w.length > room && (room < PART / 2)) { notes.push(""); room = PART; }
    const cut = w.length <= room ? w.length : Math.max(w.lastIndexOf("\n\n", room), 0) || room;
    notes[notes.length - 1] += (notes[notes.length - 1] ? "\n\n" : "") + w.slice(0, cut).trim(); w = w.slice(cut).trim();
  }
  const top = `---\ntitle: ${yamlText(title)}\n${by ? `author: ${yamlText(by)}\n` : ""}source: ${yamlText(_t("From the file {0}", f.name))}\n---\n\n`, part = (i, end) => (notes.length > 1 ? `${base}${end} — Part ${String(i + 1).padStart(3, "0")}.md` : `${base}${end}.md`);
  for (let i = 0; i < notes.length; i++) notes[i] = stillWords(notes[i]); // each finished note, so that nothing is left open where a long book was cut
  // The same book only if every part that is there agrees with this one: two volumes can begin with the same pages of notices.
  const bare = (t) => lettersOf(t.replace(/^---\n[\s\S]*?\n---\n/, "")), from = /^source: .*$/m.exec(top)[0];
  // What the reader wrote in the note since then doesn't make it another book: its beginning and its end are still in it, or it came from a file of the same name and is about as long.
  const alike = (was, now) => { const a = bare(was), b = bare(now); return a.slice(0, 1500) === b.slice(0, 1500) && (a.includes(b.slice(-800)) || (was.slice(0, 2000).includes(from) && Math.abs(a.length - b.length) < b.length / 5)); };
  const { end } = await numbered(async (x) => {
    let had = null; if (vault.getAbstractFileByPath(`${base}${x} — Part ${String((notes.length > 1 ? notes.length : 0) + 1).padStart(3, "0")}.md`)) return false; // a longer one
    for (let i = 0; i < notes.length; i++) { const was = vault.getAbstractFileByPath(part(i, x)); if (!was) continue; had ??= was; if (!alike(await vault.cachedRead(was), notes[i])) return false; }
    return had;
  });
  f.at = part(0, end);
  let made = 0; // a book that stopped halfway last time gets the parts it lacks
  for (let i = 0; i < notes.length; i++) if (!vault.getAbstractFileByPath(part(i, end))) { await vault.create(part(i, end), `${top}${notes[i]}\n`); made++; }
  return made ? "added" : "there";
}
// E-books and Word files that are in the vault already, wherever they are, and haven't been turned into notes yet. Nothing has to
// be added: pressing one makes the note to read, and the file stays where it is.
const TURNED = /\.(?:k?epub|docx|odt)$/i;
function unread(plugin) {
  const { vault, metadataCache } = plugin.app, had = new Set(), read = plugin.data.owned?.read || {}; // file: its note, where the same book was here already under another name
  for (const f of vault.getMarkdownFiles?.() || []) { const m = /^From the file (.+)$/.exec(metadataCache.getFileCache(f)?.frontmatter?.source || ""); if (m) had.add(m[1]); }
  return (vault.getFiles?.() || []).filter((f) => TURNED.test(f.path) && !f.path.startsWith(".") && !isPrivate(f.path) && !leftOut(f.path) && !had.has(lastName(f.path)) && !(read[f.path] && vault.getAbstractFileByPath(read[f.path])));
}
async function readHere(plugin, f) {
  const { vault } = plugin.app, name = lastName(f.path), buf = await vault.readBinary(f), wait = new Notice(_t("Getting {0} ready to read…", byName(name)), 0), file = { name, size: buf.byteLength, arrayBuffer: async () => buf.slice(0) };
  try {
    let words; try { words = await fileNote(new Uint8Array(buf), name); } catch (e) { if (e instanceof Locked) return void new Notice(_t("That book is locked by the store, so it opens only in the store's own app.")); throw e; }
    if (!words?.join("").trim()) return void new Notice(_t("There are no words in that file."));
    const x = /epub$/i.test(name) ? await readEbook(new Uint8Array(buf), name).catch(() => null) : null, [one] = tidyList([x?.title ? x : { title: byName(name), author: "" }]);
    await bringIn(plugin, file, one);
    ((plugin.data.owned ??= {}).read ??= {})[f.path] = file.at; plugin.keep();
    await plugin.lib.refresh?.(); await plugin.openPath(file.at);
  } finally { wait.hide?.(); }
}
// Is this file something to read, or a list of titles? Long paragraphs are for reading.
async function toRead(buf, name) {
  if (EBOOK.test(name) || /\.(?:epub|pptx?|odp|mp3|mp4|mov|wav|m4a)$/i.test(name)) return true;
  if (/\.(?:docx|odt|x?html?|txt|md|markdown)$/i.test(name)) {
    const t = /\.(?:md|markdown)$/i.test(name) ? decodeText(buf) : (await fileNote(buf, name).catch(() => null))?.join("\n\n") || "", ps = t.split(/\n+/).filter((x) => x.trim()), long = ps.filter((x) => x.length > 220).length;
    return !/^={8,}\s*$/m.test(t) && (long > 3 || (ps.length < 4 && long > 0));
  }
  if (/\.pdf$/i.test(name) && loadPdfJs) { const pdf = await (await loadPdfJs()).getDocument({ data: buf.slice(), isEvalSupported: false }).promise, n = pdf.numPages; pdf.destroy?.(); return n > 30; }
  return false;
}

const PUBLISHER = /^(?:baker(?: academic| books| book house)?|zondervan(?: academic)?|(?:w\.? ?m\.? ?b\.? )?eerdmans|ivp(?: academic)?|inter-?varsity(?: press)?|crossway(?: books)?|p ?& ?r(?: publishing)?|b ?& ?h(?: academic| kids)?|(?:thomas )?nelson|moody(?: press| publishers)?|(?:the )?banner of truth(?: trust)?|fortress(?: press)?|westminster(?: john knox(?: press)?)?|wjk|john knox press|abingdon(?: press)?|hendrickson|kregel(?: academic| classics)?|tyndale(?: house)?|lexham(?: press)?|reformation heritage(?: books)?|christian focus|mentor|ligonier|navpress|bethany house|broadman(?: ?& ?holman)?|spck|t ?& ?t clark|oxford|cambridge|harper(?: ?collins| ?one| perennial| trophy| business)?|penguin(?: books| classics)?|vintage|norton|random house|word(?: books)?|multnomah|david c\.? ?cook|concordia|paulist(?: press)?|ignatius(?: press)?|loizeaux|revell|doubleday|anchor|scribner|macmillan|simon ?& ?schuster|wiley|press|books|publishers?|publishing)$/i;
const SMALL = new Set("a an the and but or for nor of on in to at by from with as is".split(" ")), CAPS = new Set("ESV NIV NASB KJV NKJV NRSV RSV NLT CSB HCSB LXX NICNT NICOT WBC BECNT NIGTC PNTC TNTC TOTC NAC NTC BST ICC BDAG BHS NA28 NA27 UBS5 UBS4 USA UK TV AD BC DVD II III IV VI VII VIII IX XI XII".split(" "));
// Spines shout. "THE EPISTLE TO THE ROMANS" is written the way a title is.
function calmCase(t) {
  if (!/\p{Lu}/u.test(t) || /\p{Ll}/u.test(t.replace(/\b(?:Mc|Mac)(?=\p{Lu})/gu, "")) || (t.match(/\p{L}/gu) || []).length < 3 || !/[AEIOUYÀ-Ü]/.test(t)) return t;
  return t.split(" ").map((w, i) => { const bare = w.replace(/[^\p{L}\d]/gu, ""); return CAPS.has(bare) || /^(?:\p{L}\.)+$/u.test(w) || /&/.test(w) ? w : i && SMALL.has(bare.toLowerCase()) ? w.toLowerCase() : w.toLowerCase().replace(/(^|[^\p{L}'’])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()); }).join(" ");
}
// What was read off one spine, as one line. Nothing when it was only a publisher's name or a smudge.
function spineTitle({ parts, sure }) {
  const real = parts.map((p) => p.replace(/\s+/g, " ").replace(/^[^\p{L}\d"“‘(]+|[\s·•|,;:*]+$/gu, "").replace(/(\p{Ll})(?=\p{Lu}{3})/gu, "$1 ").trim()).filter((p) => (p.match(/[\p{L}\d]/gu) || []).length > 2 && !PUBLISHER.test(p)), t = [...new Set(real)].map(calmCase).join(", ");
  const n = (t.match(/\p{L}/gu) || []).length;
  return n < 4 || (sure < 0.75 && n < 12) || sure < 0.68 ? "" : t;
}
// A program kept in this plugin's own file, packed.
const unpacked = async (t) => new Uint8Array(await new Response(new Blob([Uint8Array.from(atob(t), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
class PhotoReader {
  constructor(plugin) { this.plugin = plugin; }
  get files() { return ["det.ort", "rec.ort", "chars.txt"]; }
  async start(say) {
    if (this.worker) return;
    const { lib } = this.plugin, { adapter } = this.plugin.app.vault;
    const here = await Promise.all(this.files.map((f) => adapter.exists(lib.asset(`photo/${f}`))));
    if (!here.every(Boolean)) {
      say(_t("Getting what the photo reader needs ({0}, only this once)…", megabytes(["photo"])));
      try { await lib.addPack("photo"); } catch (e) { console.error("Library: download", e); throw new PlainError(_t("The photo reader couldn't be added. {0}, then choose the photo again.", whyNot(e))); }
    }
    say(_t("Starting the photo reader…"));
    const { ortWasm, heifWasm, ...code } = PHOTO_CODE, programs = { ort: await unpacked(ortWasm), heif: await unpacked(heifWasm) };
    const files = Object.fromEntries(await Promise.all(this.files.map(async (f) => [f, new Uint8Array(await adapter.readBinary(lib.asset(`photo/${f}`)))])));
    if (this.gone) throw new Error("stopped");
    this.url = URL.createObjectURL(new Blob([`(${photoWorker})()`], { type: "text/javascript" }));
    this.worker = new Worker(this.url);
    try { await this.ask({ start: { files, programs, code, small: onTouch() } }, () => {}); } catch (e) { this.stop(); throw e; }
  }
  ask(m, step) {
    return new Promise((ok, no) => {
      this.fail = no;
      this.worker.onerror = (e) => no(new Error(e.message || _t("the photo reader stopped")));
      this.worker.onmessage = ({ data }) => { if (data.step) step(data); else if (data.error) no(new Error(data.error)); else ok(data); };
      this.worker.postMessage(m);
    });
  }
  async read(bytes, step) { return (await this.ask({ photo: bytes }, step)).books.map(spineTitle).filter(Boolean); }
  stop() { this.worker?.terminate(); this.worker = null; if (this.url) URL.revokeObjectURL(this.url); this.url = null; this.fail?.(new Error("stopped")); }
}

class OwnedModal extends (Modal || class {}) {
  constructor(plugin, done, files, how) { super(plugin.app); this.plugin = plugin; this.done = done; this.files = files; this.how = how; }
  onOpen() {
    const { contentEl, plugin } = this, how = h("ol.lib-own-how"), stays = h("p.lib-own-p"), note = h("p.lib-own-said", { role: "status" }), few = h("ul.lib-own-few"), file = h("input", { type: "file", multiple: "" }), folder = h("input", { type: "file", webkitdirectory: "" }), pics = h("div.lib-own-pics"), box = h("textarea", { rows: "5", placeholder: _t("Or type or paste titles here, one on each line"), "aria-label": _t("Titles, one on each line") });
    const where = h("input.lib-ref-box", { type: "text", spellcheck: "false", "aria-labelledby": "lib-own-q" }), only = h("input", { type: "checkbox" }), onlyRow = h("label.lib-own-only", null, only, _t("Only list the titles, and leave the files where they are"));
    const OTHER = _t("Another app or website"), which = h("select.dropdown.lib-own-which", { "aria-labelledby": "lib-own-q" }, h("option", { value: "", text: _t("Choose the app or website") }), [...ELSE_APPS.map((x) => x.name), OTHER].map((x) => h("option", { value: x, text: x })));
    // scan: books found on this computer, each with its tick. They stay as they are while another place is looked at.
    const picks = h("ul.lib-own-few.lib-own-pick"), away = h("p.lib-own-away");
    const START = { name: "", start: true, put: "", how: [_t("Choose one to see the steps.")] }; let app = START, books = [], items = [], scan = [], told = "", run = 0, lead = "", lead2 = "", busy = false;
    const save = h("button.lib-btn.lib-main", { type: "button", text: _t("Save"), disabled: "" });
    const steps = () => (app.name === ELSE && ELSE_APPS.find((x) => x.name === which.value)) || app;
    // Where the titles are said to be. With files in sight, it is the place that was chosen before them.
    const place = () => { const w = where.value.replace(/[()*]/g, "").trim(); return app.files ? told || ELSE : app.start ? ELSE : app.shelf ? (w ? `${SHELF}, ${w}` : SHELF) : app.name === ELSE ? (steps() !== app ? steps().name : w || ELSE) : app.name; };
    // What will happen when it is saved, said before it is.
    const after = () => { const n = plugin.owned.list.filter((x) => x.app === place()).length; return !n ? "" : !app.whole ? _t(" They join the {0} already {1}.", plural(n, _t("plural|book")), said(place())) : _t(" They take the place of the {0} you added from {1} before.", plural(n, _t("plural|title")), place()); };
    const rowsOf = () => scan.map((x) => { const c = h("input", { type: "checkbox" }); c.checked = x.on; c.addEventListener("change", () => { x.on = c.checked; draw(); }); return h("li", null, h("label", null, c, h("span", null, h("b", { text: [x.title, x.author].filter(Boolean).join(", ") }), h("i", { text: x.f.webkitRelativePath })))); });
    const chosen = () => [...items, ...scan.filter((x) => x.on)];
    const draw = () => drawn(chosen());
    const drawn = (items) => {
      if (!app.files && !app.start) told = place();
      onlyRow.hidden = !items.length;
      picks.hidden = !app.files || !scan.length; away.hidden = app.files || !scan.length;
      if (!away.hidden) { const n = scan.filter((x) => x.on).length; away.replaceChildren(_t("{0} found on this {1}{2}. ", plural(scan.length, _t("plural|book")), device(), n ? _t(", {0} ticked", nf.format(n)) : ""), h("button.lib-more", { type: "button", text: scan.length === 1 ? _t("Show it") : _t("Show them"), onclick: () => pick(byKind((x) => x.files)) })); }
      save.disabled = busy || !(books.length + items.length);
      save.textContent = [books.length && `${plural(books.length, _t("plural|title"))}`, items.length && `${plural(items.length, _t("plural|file"))}`].filter(Boolean).join(_t(" and ")).replace(/^(?=.)/, items.length && !only.checked && !books.length ? _t("Add ") : _t("Save ")) || _t("Save");
      if (busy) return;
      note.textContent = [items.length && lead2, books.length && app.files ? _t("{0} will be saved as being {1}.", plural(books.length, _t("plural|title")), said(place())) : books.length ? `${lead || _t("Found {0}. {1} of them name a book of the Bible.", plural(books.length, _t("plural|title")), nf.format(books.filter((x) => ownedBooks(x.title).size).length)).replace(/ 1 of them name /, " 1 of them names ")}${after()}` : "", items.length ? (only.checked ? _t("{0} will be listed as being on this {1}.", plural(items.length, _t("plural|title")), device()) : _t("{0} will be copied into the “{1}” folder of your vault, to read here.", plural(items.length, _t("plural|file")), vaultFolder())) : "", !items.length && books.length && books.length < 9 && books.every((x) => onlyVersion(x.title)) ? _t("This saves only the name of a Bible. Use “Add your own Bible” above to read one here.") : ""].filter(Boolean).join(" ");
      if (picks.of !== scan) { picks.of = scan; picks.replaceChildren(...rowsOf()); } // each can be left out
      items = items.filter((x) => !scan.includes(x));
      few.replaceChildren(...(items.length ? items.slice(0, 6) : box.value.trim() ? [] : books.slice(0, 4)).map((x) => h("li", { text: [x.title, x.author].filter(Boolean).join(", ") })), items.length > 6 ? h("li", { text: _t("and {0} more", nf.format(items.length - 6)) }) : "");
    };
    const choose = h("button.lib-btn", { type: "button", onclick: () => file.click() }), whole = onTouch() ? "" : h("button.lib-btn", { type: "button", text: _t("Choose a folder"), onclick: () => folder.click() });
    const seek = Platform.isDesktopApp && !onTouch() ? h("button.lib-btn", { type: "button", text: _t("Find books on this computer"), title: _t("Looks in Documents, Downloads, Desktop and other usual places for e-books and long PDFs. You choose which to add."), onclick: () => look() }) : "";
    // Each place shows what to do there and the buttons that go with it, and nothing of the others.
    const show = () => {
      const x = steps(), named = x !== app;
      how.replaceChildren(...x.how.map((t) => h("li", { text: t }))); how.classList.toggle("lib-own-start", !!app.start); stays.hidden = !!(app.start || app.shelf || app.files || (app.name === ELSE && !named)); stays.textContent = _t("Only the titles are saved here. They show you which of your books fit a passage. The books stay in {0}.", x.name); choose.textContent = x.put;
      which.hidden = app.name !== ELSE; where.hidden = !(app.shelf || (app.name === ELSE && which.value === OTHER)); where.placeholder = (onPhone() && app.short) || app.ask || "";
      for (const b of [whole, seek]) if (b) b.hidden = !app.files; choose.hidden = !!app.start;
      box.hidden = !!(app.start || (app.files && this.how !== "files")) && !box.value; box.placeholder = _t("Or type or paste {0} here, one on each line", named || (!app.shelf && !app.files && app.name !== ELSE) ? _t("your {0} titles", x.name) : _t("owned|titles"));
      draw();
    };
    const pick = (x) => { if (x !== app) where.value = ""; app = x; for (const b of chips.children) b.setAttribute("aria-pressed", String(b.dataset.app === x.name)); show(); };
    const byKind = (test) => OWN_APPS.find(test), chips = h("div.lib-copy-set", null, OWN_APPS.map((x) => h("button.lib-chip", { type: "button", text: x.files ? _t("Files on this {0}", device()) : x.name, "data-app": x.name, onclick: () => pick(x) })));
    const take = async (list) => {
      const mine = ++run, here = !!list[0]?.here, all = !!list[0]?.webkitRelativePath, files = [...list].filter((f) => !all || (!/\/\./.test(f.webkitRelativePath) && (here || !privateInside(f.webkitRelativePath)) && (EBOOK.test(f.name) || (f.inPlace ? /\.(?:pdf|docx|odt)$/i : /\.(?:pdf|docx|odt|md|txt)$/i).test(f.name)))), found = [], photos = [], trouble = [], got = new Map();
      if (!list.length) return;
      if (!here) { box.value = ""; books = []; items = []; lead = ""; few.replaceChildren(); pics.replaceChildren(); } // what was found on the computer stays, with its ticks
      busy = true; draw();
      note.textContent = _t("Reading…"); note.classList.add("lib-busy");
      const raw = [...list];
      // An e-book is looked into when it calls itself a Bible, on its cover or in its name.
      const wide = !here && !all && raw.length === 1 && BIBLE_BOOK.test(raw[0].name) && raw[0].size < 1.2e8 && namesBible(/epub$/i.test(raw[0].name) ? `${(await readEbook(new Uint8Array(await raw[0].arrayBuffer()), raw[0].name)).title} ${raw[0].name}` : raw[0].name);
      if (!here && (wide || raw.every((f) => all || (BIBLE_KIND.test(f.name) || BIBLE_DATA.test(f.name) || MAYBE_BIBLE.test(f.name) || /\.md$/i.test(f.name))))) {
        const bible = await bibleInFiles(raw, wide).catch((e) => { console.error("Library: not a Bible", e); return null; });
        if (mine !== run) return;
        if (bible) { this.close(); new BibleModal(plugin, bible, (id) => { this.done?.(); this.plugin.app.workspace.getLeavesOfType(VIEW)[0]?.view?.go?.({ kind: "bible", ...firstIn(bible.books, strip(plugin.data.last || { book: 42, chapter: 1, from: 0, to: 0 })), bibles: [id] }); }, () => { const rest = raw.filter((f) => !bible.used?.has(f)); if (all && rest.some((f) => TAKEN.test(f.name) || perhapsBible(f))) new OwnedModal(plugin, this.done, rest).open(); }).open(); return; }
        const lost = lostBooks(); if (lost.length > 2 && !all) { busy = false; note.classList.remove("lib-busy"); file.value = ""; draw(); note.textContent = _t("This looks like a Bible, but the names of its books weren't understood: {0}. {1}", lostList(lost), BOOK_NAMES_THAT_WORK); return; }
      }
      const live = () => mine === run && contentEl.isConnected, many = files.length > 12; let logos = false;
      for (const [i, f] of files.entries()) {
        try {
          if (many && i % 5 === 0) { note.textContent = _t("Reading {0} of {1}…", nf.format(i + 1), nf.format(files.length)); await new Promise((r) => setTimeout(r)); }
          if (f.size > 1.5e9) throw new PlainError(_t("{0} is too big.", f.name));
          // PDFs in a folder, and very big files, go by their names, so a thousand of them don't take all day.
          const light = f.size > 1.2e8 || (all && /\.pdf$/i.test(f.name)), bytes = light ? new Uint8Array(await f.slice(0, 16).arrayBuffer()) : new Uint8Array(await f.arrayBuffer());
          if (!all && (LOGOS_FILE.test(f.name) || BIBLE_DATA.test(f.name))) throw new PlainError(LOGOS_FILE.test(f.name) ? _t("{0} opens only in Logos. You can still list the books you have there. Choose Logos above and follow the steps.", f.name) : whyNoBible(f));
          if (!all && isPhoto(bytes)) {
            this.reader ??= new PhotoReader(plugin);
            await this.reader.start((t) => { if (live()) note.textContent = t; });
            if (!live()) return;
            const n = files.length > 1 ? _t(" {0} of {1}", i + 1, files.length) : "";
            note.textContent = _t("Reading photo{0}…", n);
            const read = await this.reader.read(bytes, (s) => { if (live() && s.step === "read") note.textContent = _t("Reading photo{0}: {1} of {2} of print…", n, s.n, plural(s.of, _t("plural|line"))); });
            photos.push(f); found.push(...read.map((title) => ({ title, author: "" })));
            if (live()) { const url = URL.createObjectURL(f), im = h("img", { alt: f.name, src: url }); (this.urls ??= []).push(url); im.addEventListener("error", () => im.remove()); pics.append(im); }
          } else if (light || all || app.files ? !/\.(?:csv|tsv|xlsx?|xml|ods|ris|bib|json|zip)$/i.test(f.name) : await toRead(bytes, f.name)) {
            const x = light ? { title: byName(f.name), author: "" } : EBOOK.test(f.name) ? await readEbook(bytes, f.name) : /\.pdf$/i.test(f.name) && loadPdfJs ? await pdfName(bytes, f.name) : { title: byName(f.name), author: "" }, [one] = tidyList([x]), k = one && plain(`${one.title} ${one.author}`);
            // The same book in two kinds of file comes in once, in the kind that reads best.
            if (one && (!got.has(k) || (/epub$/i.test(f.name) && !/epub$/i.test(got.get(k).f.name)))) got.set(k, { ...one, f, on: !here }); else if (one && got.get(k).f.size !== f.size && got.get(k).f.name.split(".").pop() === f.name.split(".").pop()) got.set(`${k} ${f.size}`, { ...one, f, on: !here }); // two books of one name
          } else { const list = await readBookFile(bytes, 0, f.name); found.push(...list); logos ||= !!list.length && bytes[0] !== 0x50 && /\bLLS:/.test(decodeText(bytes.slice(0, 3e4))); }
        } catch (e) { if (!live()) return; console.error("Library: not read", e); trouble.push(e instanceof PlainError ? e.message : _t("{0} couldn't be read.", f.name)); }
        if (!live()) return;
      }
      busy = false; note.classList.remove("lib-busy"); file.value = ""; folder.value = "";
      if (here) { scan = [...got.values()]; pick(byKind((x) => x.files)); if (trouble.length) note.textContent = [note.textContent, ...trouble.slice(0, 3)].filter(Boolean).join(" "); return; }
      if (logos && steps().name !== "Verbum" && app.name !== "Logos") pick(byKind((x) => x.name === "Logos")); // its own list says so
      books = tidyList(found); items = [...got.values()]; only.checked = items.length > 40;
      // The window goes to the place that fits what was chosen, so nobody has to say it first.
      if (items.length && !books.length && !app.files) pick(byKind((x) => x.files)); else if (books.length && (app.files || app.start)) pick(byKind((x) => (photos.length ? x.shelf : x.name === ELSE)));
      // What was read in a photo or a document is put where it can be put right before it is saved.
      if (photos.length || (!app.whole && books.length && books.length <= 1500)) box.value = books.map((x) => [x.title, x.author].filter(Boolean).join(" | ")).join("\n");
      box.rows = box.value ? Math.min(12, Math.max(5, books.length + 1)) : 5; box.hidden = !!(app.start || (app.files && this.how !== "files")) && !box.value;
      if (photos.length && books.length) lead = _t("Read {0} in {1}. Print in a photo is hard to read, so check the list and fix what is wrong. Each line is one book.", plural(books.length, _t("plural|title")), photos.length > 1 ? _t("those photos") : _t("that photo"));
      draw();
      if (!files.length) trouble.push(_t("There are no books in that folder."));
      else if (photos.length && !books.length) trouble.push(_t("No titles could be read in that photo. Try again closer, straight on and in good light."));
      else if (!books.length && !items.length && !trouble.length) trouble.push(/^(?:Logos|Verbum)$/.test(steps().name) ? _t("No titles were found in that file. Go to the Library's own tab in {0} and choose Print/Export. Then choose Spreadsheet. Choose the file it saves.", steps().name) : _t("No titles were found in that."));
      if (trouble.length) note.textContent = [note.textContent, ...trouble.slice(0, 3)].filter(Boolean).join(" ");
    };
    const look = async () => {
      const mine = ++run, live = () => mine === run && contentEl.isConnected; scan = []; busy = true; pick(byKind((x) => x.files));
      note.classList.add("lib-busy"); note.textContent = _t("Looking in Documents, Downloads, Desktop and other usual places…");
      const list = await booksHere(plugin, (t) => { if (live()) note.textContent = t; }, live).catch((e) => { console.error("Library: looking for books", e); return []; });
      if (!live()) return;
      if (list.length) return take(list);
      busy = false; note.classList.remove("lib-busy"); draw(); note.textContent = _t("No e-books or long PDFs were found in the usual places. If you keep them somewhere else, choose that folder.");
    };
    file.addEventListener("change", () => take(file.files));
    folder.addEventListener("change", () => take(folder.files));
    contentEl.addEventListener("dragover", (e) => { e.preventDefault(); });
    contentEl.addEventListener("drop", (e) => { if (e.dataTransfer?.files.length) { e.preventDefault(); take(e.dataTransfer.files); } });
    box.addEventListener("paste", (e) => { if (e.clipboardData?.files.length) { e.preventDefault(); take(e.clipboardData.files); } });
    box.addEventListener("input", () => { books = box.value.trim() ? readBookList(box.value) : []; if (!books.length) lead = ""; draw(); });
    where.addEventListener("input", draw); which.addEventListener("change", () => { show(); if (!where.hidden) where.focus(); }); only.addEventListener("change", draw);
    save.addEventListener("click", async () => {
      busy = true; save.disabled = true;
      try {
        const at = place(), list = chosen(), tell = [], end = { added: 0, there: 0, locked: 0, shut: 0, failed: 0 }, stay = [];
        if (books.length) { await plugin.owned.save(at, books); tell.push(_t("{0} saved.", plural(books.length, _t("plural|title")))); }
        for (const [i, x] of list.entries()) {
          if (only.checked) { stay.push(x); continue; }
          note.textContent = _t("Adding {0} of {1}: {2}", nf.format(i + 1), nf.format(list.length), x.title); note.classList.add("lib-busy");
          let how = "failed"; try { how = await bringIn(plugin, x.f, x); } catch (e) { console.error("Library: file not added", e); }
          end[how]++; if (how === "shut" || how === "locked") stay.push(x);
        }
        if (stay.length) await plugin.owned.save(ON_DISK, stay.map(({ title, author }) => ({ title, author })));
        if (end.added) tell.push(_t("{0} added to Obsidian.", plural(end.added, _t("plural|file"))));
        if (end.there) tell.push(_t("{0} {1} there already.", plural(end.there, _t("plural|file")), end.there === 1 ? "was" : "were"));
        if (end.locked) tell.push(_t("{0} {1} locked by the store, so only the title is listed.", plural(end.locked, _t("plural|book")), end.locked === 1 ? "is" : "are"));
        if (end.shut) tell.push(_t("{0} can't be opened in Obsidian, so only the title is listed.", plural(end.shut, _t("plural|file"))));
        if (end.failed) tell.push(_t("{0} couldn't be added. Check that there is room on this {1}, then try again.", plural(end.failed, _t("plural|file")), device()));
        if (only.checked && stay.length) tell.push(_t("{0} listed.", plural(stay.length, _t("plural|title"))));
        new Notice(tell.join(" "), 9000); this.close(); this.done?.(at);
      } catch (e) { console.error("Library: not saved", e); busy = false; note.classList.remove("lib-busy"); draw(); new Notice(_t("That couldn't be saved.")); }
    });
    contentEl.classList.add("lib-root", "lib-copy", "lib-own");
    contentEl.append(h("h2", { text: _t("Add books and files") }), h("p.lib-own-p", { text: _t("{0} your books here. E-books and PDFs work. So does a list from Logos or another app. So does a photo of your shelf.", onTouch() ? _t("Choose") : _t("Choose or drop")) }),
      h("p.lib-own-p", null, _t("For a Bible of your own use "), h("button.lib-more", { type: "button", text: _t("Add your own Bible"), onclick: () => { this.close(); new OwnBibleModal(plugin, (id) => this.done?.(id)).open(); } }), "."),
      h("p.lib-own-q", { id: "lib-own-q", text: _t("Where are these books?") }), chips, which, where, how, stays, h("div.lib-own-put", null, choose, whole, seek, file, folder),
      pics, note, away, picks, few, onlyRow, box, h("div.lib-copy-acts", null, h("span.lib-own-safe", { text: _t("Everything is read on this {0}. Nothing is sent anywhere.", device()) }), save));
    pick(byKind((x) => x.name === this.how || (x.shelf && this.how === "photo") || (x.files && this.how === "files")) || app);
    // Opened from the setup guide, it starts with what was pressed there.
    if (this.how === "photo") file.click(); else if (this.how === "look") look();
    plugin.owned.load().then(draw).catch(() => {});
    if (this.files?.length) { if (this.files[0].inPlace) lead2 = _t("Notes in that folder are read where they are. It has other books too."); take(this.files); }
  }
  onClose() { if (this.reader) { this.reader.gone = true; this.reader.stop(); } this.reader = null; for (const u of this.urls || []) URL.revokeObjectURL(u); this.contentEl.replaceChildren(); }
}

// The books you own on what you are reading, at the top of the writers page. Closed until asked for.
Object.assign(Reader.prototype, {
  async ownedOn(ref) {
    const list = await this.view.plugin.owned.on(ref.book).catch(() => []);
    return this.ownedBox(list, _t("You own {0} on {1}", plural(list.length, _t("plural|book")), wholeBook(ref.book)), ref);
  },
  ownedBox(list, title, ref) {
    if (!list.length) return "";
    const open = this.view.plugin.data.owned?.open;
    const box = h("details.lib-owned", open ? { open: "" } : null, h("summary", null, h("b", { text: title }), h("span", { text: saidAll(list.map((x) => x.app)) })),
      list.slice(0, 60).map((x) => { const go = ref && appOf(x.app)?.go; return h(go ? "button.lib-own-row" : "div.lib-own-row", go ? { type: "button", title: _t("Open {0} at {1}", x.app, refText(ref)), onclick: () => openBrowser(go(ref)) } : null, h("b", { text: x.title }), h("span", { text: [x.author, x.app].filter(Boolean).join(" · ") })); }));
    box.addEventListener("toggle", () => { (this.view.plugin.data.owned ??= {}).open = box.open; this.view.plugin.keep(); });
    return box;
  },
  // Everything you can read, and where each thing is.
  async showMine(p, live) {
    const { plugin } = this.view, away = await plugin.owned.load().catch(() => []);
    if (!live()) return;
    // The books in the vault and the ones elsewhere are one list. Each says where it is.
    const dirs = SOURCES.find((x) => x.id === "books")?.folders || [], inside = (f) => dirs.some((d) => f.path.startsWith(`${d}/`)) && !isPrivate(f.path);
    const here = [...this.lib.allWorks().values()].filter((w) => w.src === "books").map((w) => ({ title: w.title, author: w.author, app: IN_VAULT, books: w.on || new Set(), open: (e) => this.view.openWork(w, Keymap.isModEvent(e)) }));
    const shut = (this.app.vault.getFiles?.() || []).filter((f) => inside(f) && !this.lib.recs.has(f.path) && !TURNED.test(f.path) && /\.(?:pdf|pptx|rtf|html?|mp3|m4a|m4b|mp4)$/i.test(f.path)).map((f) => { const title = byName(f.path); return { title, author: "", app: IN_VAULT, books: ownedBooks(title), open: () => this.app.workspace.openLinkText(f.path, "", "tab") }; });
    shut.push(...unread(plugin).map((f) => { const title = byName(f.path); return { title, author: "", app: IN_VAULT, books: ownedBooks(title), about: _t("Press to read it here"), open: () => readHere(plugin, f).then(() => { if (this.place?.kind === "mine") this.go({ ...this.place }, { keep: true }); }).catch((e) => { console.error("Library: not opened", e); new Notice(_t("That file couldn't be opened.")); }) }; }));
    const list = [...here, ...shut, ...away];
    const find = h("input.lib-ref-box", { type: "text", spellcheck: "false", "aria-label": _t("Find a book you own"), placeholder: _t("Title, writer or book of the Bible") }), count = (x) => list.filter((y) => y.app === x).length, tabs = h("div.lib-bar2"), out = h("div.lib-shelf.lib-mine");
    const places = [...new Set(list.map((x) => x.app))].sort((a, b) => (b === IN_VAULT) - (a === IN_VAULT) || !!appOf(b)?.shelf - !!appOf(a)?.shelf || a.localeCompare(b)), last = this.view.opts.last;
    let at = places.includes(p.at) ? p.at : "", cap = 200;
    const add = (files) => new OwnedModal(plugin, () => this.view.go({ kind: "mine" }), files).open();
    const spot = (icon, name, about, onclick) => h("button.lib-mine-at", { type: "button", onclick }, (() => { const i = h("span.lib-mine-i"); setIcon(i, icon); return i; })(), h("span", null, h("b", { text: name }), h("i", { text: about })));
    const picture = (x) => (appOf(x)?.shelf ? "book-copy" : /^(?:Kindle|Kobo|Nook|Apple Books)$/.test(x) ? "tablet" : "monitor");
    const does = (x, n) => `${plural(n, _t("plural|book"))}. ${appOf(x)?.shelf ? _t("Printed.") : x === ON_DISK ? _t("Files that stay where they are.") : _t("Read {0} in {1}.", n === 1 ? "it" : "them", x)}`;
    const draw = () => {
      const q = plain(find.value).split(" ").filter(Boolean), ref = find.value.trim() ? parseQuery(find.value.trim()).ref : null, hit = (x) => (ref && x.books.has(ref.book)) || (q.length && q.every((w) => plain(`${x.title} ${x.author} ${x.app}`).split(" ").some((y) => y.startsWith(w)))) || !q.length;
      const found = list.filter(hit), shown = found.filter((x) => !at || x.app === at).sort((a, b) => places.indexOf(a.app) - places.indexOf(b.app) || a.title.replace(/^(?:the|an?) /i, "").localeCompare(b.title.replace(/^(?:the|an?) /i, ""), "en", { numeric: true }));
      tabs.replaceChildren(...(list.length ? ["", ...places].map((x) => h("button.lib-chip", { type: "button", "aria-pressed": String(x === at), onclick: () => { at = x; cap = 200; draw(); } }, x || _t("owned|All"), h("span.lib-n", { text: nf.format(found.filter((y) => !x || y.app === x).length) }))) : []), onPhone() && !list.length ? "" : h("span.lib-shelf-adds", null, h("button.lib-more", { type: "button", text: _t("Add books"), onclick: () => add() })));
      const rows = [];
      if (!at && !q.length) {
        const bibles = BIBLES.filter((b) => !["orig", "inter"].includes(b.id)).length, to = (x) => () => { at = x; draw(); this.pageEl.scrollTop = 0; }, others = places.filter((x) => x !== IN_VAULT);
        rows.push(h("h3.lib-h", { text: _t("Opens here") }),
          spot("landmark", "Christian Open Library", _t("Christian books. They come from christianopenlibrary.org as you open them."), () => this.view.go({ kind: "library" })),
          spot("book-open", bibles === 1 ? _t("Bible") : _t("Bibles"), _t("{0} on this {1}. No internet needed.", plural(bibles, _t("plural|Bible")), device()), () => this.view.go({ kind: "bible", ...strip(last || { book: 42, chapter: 1, from: 0, to: 0 }) })),
          count(IN_VAULT) ? spot("library", IN_VAULT, _t("{0} of your own in this vault. No internet needed.", plural(count(IN_VAULT), _t("plural|book"))), to(IN_VAULT)) : "");
        if (others.length) rows.push(h("h3.lib-h", { text: _t("Yours, somewhere else") }), ...others.map((x) => spot(picture(x), x, does(x, count(x)), to(x))));
        if (!list.length) rows.push(h("p.lib-empty", { text: _t("Add the books you own, and they show up beside the verses they are about. A photo of your shelf will do. So will e-books, PDFs, or a list from Kindle, Logos or any other app.") }), h("p.lib-live-acts", null, h("button.lib-btn.lib-main", { type: "button", text: _t("Add books and files"), onclick: () => add() })));
      }
      let head = "";
      for (const x of shown.slice(0, cap)) {
        if (!at && x.app !== head) rows.push(h("h3.lib-h", { text: head = x.app }));
        const b = [...x.books][0], go = b != null && appOf(x.app)?.go, to = go && (last?.book === b ? last : { book: b, chapter: 1, from: 0, to: 0 });
        if (x.open) { rows.push(h("button.lib-shelf-row", { type: "button", onclick: x.open }, h("b", { text: x.title }), h("span", { text: x.about || x.author }))); continue; }
        rows.push(h(go ? "button.lib-shelf-row" : "div.lib-shelf-row", go ? { type: "button", title: _t("Open {0} at {1}", x.app, refText({ from: 0, to: 0, ...to })), onclick: () => openBrowser(go({ from: 0, ...to })) } : null, h("b", { text: x.title }), h("span", { text: x.author })));
      }
      if (shown.length > cap) rows.push(h("button.lib-more", { type: "button", text: _t("Show {0} more", nf.format(Math.min(500, shown.length - cap))), onclick: () => { cap += 500; draw(); } }));
      if (list.length && !shown.length) rows.push(h("p.lib-empty", { text: _t("None of your books match that.") }));
      if (shown.some((x) => !x.open)) rows.push(h("p.lib-mine-fix", null, h("button.lib-more", { type: "button", text: _t("Fix or remove titles"), title: _t("Opens the note the list is kept in"), onclick: () => this.app.workspace.openLinkText(plugin.owned.path, "", "tab") })));
      out.replaceChildren(...rows);
    };
    // Anything dropped on the page is added.
    out.addEventListener("dragover", (e) => e.preventDefault());
    out.addEventListener("drop", (e) => { if (e.dataTransfer?.files.length) { e.preventDefault(); e.stopPropagation(); add([...e.dataTransfer.files]); } });
    find.value = p.q || "";
    find.addEventListener("input", () => { this.place = { ...this.place, q: find.value }; draw(); });
    this.barEl.replaceChildren(h("div.lib-bar1", null, this.nav(), find), onTablet() ? "" : tabs); // on a tablet they go with the page
    draw();
    this.pageEl.replaceChildren(onTablet() ? tabs : "", out);
    this.pageEl.scrollTop = 0;
  },
});

function ownedSettings(el, tab) {
  const { plugin } = tab, row = new Setting(el).setName(_t("Books you own")).setDesc(_t("Add the books on your shelf from a photo, e-books, or a list from Kindle, Logos or any other app. It becomes a note in your vault, so Copilot can tell you when to go and look at one. Titles only."));
  row.addButton((b) => b.setButtonText(_t("Add books and files")).onClick(() => new OwnedModal(plugin, () => tab.display()).open()));
  plugin.owned.load().then((list) => {
    if (!list.length) return;
    const n = new Map();
    for (const x of list) n.set(x.app, (n.get(x.app) || 0) + 1);
    row.setDesc(_t("{0}. The list is the note “{1}”.", [...n].map(([a, k]) => `${nf.format(k)} ${said(a)}`).join(", "), plugin.owned.path.replace(/\.md$/, "")));
  }).catch(() => {});
}
function setUpOwned(plugin) {
  plugin.owned = new OwnedBooks(plugin); plugin.helps = new Helps(plugin);
  plugin.registerEvent(plugin.app.vault.on("rename", (f, was) => { if (was === plugin.owned.path) { (plugin.data.owned ??= {}).path = f.path.replace(/\.md$/, ""); plugin.keep(); } }));
  plugin.addCommand({ id: "add-owned-books", name: _t("Add books and files (a photo of your shelf, e-books, PDFs, a list)"), callback: () => new OwnedModal(plugin).open() });
  plugin.addCommand({ id: "my-books", name: _t("Show my books and where they are"), callback: async () => (await plugin.show()).go({ kind: "mine" }) });
}
Object.assign(module.exports.test, { stillWords, mergeOwnNote, pageNote, inflate, readBookList, readBookFile, ownedBooks, readOwnNote, writeOwnNote, reflyRef, spineTitle, fileNote, toRead, readEbook, bringIn, OwnedModal });
