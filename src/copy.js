// ---------------------------------------------------------------- copying Scripture and quotes
// Pick verses (click, Shift+click, Cmd+click, Cmd+A) or drag over words, then copy them formatted, plain, or as a
// quote for a note. view.js calls this file through `reader.copying`; everything else here stands alone.

const { Menu, Modal } = require("obsidian");
const winNow = () => (typeof activeWindow !== "undefined" && activeWindow) || window; // a tab can stand in a window of its own

const COPY_LAYOUTS = [["run", _t("Running text")], ["lines", _t("One verse per line")], ["printed", _t("As printed")]];
const COPY_REFS = [["after", _t("After")], ["before", _t("Before")], ["none", _t("None")]];
const COPY_DEFAULTS = { layout: "run", ref: "after", numbers: true, heads: false, notes: false };
const copyOpts = (data) => ({ ...COPY_DEFAULTS, ...data.copy });
const uncode = (x) => ({ book: Math.floor(x / 1e6), chapter: Math.floor(x / 1000) % 1000, v: x % 1000 });
const escHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// Words put into a note as words: nothing in them can become a code block, a link, a picture, a heading or a command.
const escMd = (s) => String(s ?? "").replace(/[\\*_[\]<>`~$]/g, "\\$&").replace(/<%/g, "<\\%").replace(/%%/g, "\\%\\%").replace(/==/g, "\\=\\=").replace(/^([ \t]*)([-+=|#])/gm, "$1\\$2").replace(/^([ \t]*\d{1,9})([.)])(?=\s|$)/gm, "$1\\$2").replace(/(\s)#(?=[\p{L}\p{N}_/-])/gu, "$1\\#");
const yamlText = (s) => JSON.stringify(String(s ?? "")).replace(/<%/g, "<\\u0025"); // a value at the top of a note
const safeUrl = (u) => (/^https:\/\/[^\s<>"'`\\]+$/.test(u || "") ? u.replace(/[()[\]]/g, (c) => `%${c.charCodeAt(0).toString(16)}`) : "");
const copyTag = (id, b) => (BIBLE.get(id).orig ? (b > 38 ? _t("Greek") : _t("Hebrew")) : BIBLE.get(id).tag);

// Every verse from one to another, across chapters and books.
function versesBetween(prime, a, z) {
  if (a > z) [a, z] = [z, a];
  const out = [], s = uncode(a), e = uncode(z);
  for (let b = s.book; b <= e.book; b++) {
    const c1 = b === s.book ? s.chapter : 1, c2 = b === e.book ? e.chapter : BOOKS[b][2];
    for (let c = c1; c <= c2; c++) {
      const n = Math.max(prime[b]?.[c - 1]?.length || 0, b === e.book && c === e.chapter ? e.v : 0);
      for (let v = b === s.book && c === s.chapter ? s.v : 1; v <= (b === e.book && c === e.chapter ? e.v : n); v++) out.push(code(b, c, v));
    }
  }
  return out;
}
// Verses joined into unbroken passages. A new book always starts a new passage.
function verseRuns(codes, prime) {
  const runs = [];
  let last = null;
  for (const x of [...codes].sort((a, b) => a - b)) {
    const p = uncode(x);
    if (!p.v) continue;
    const on = last && last.book === p.book && (last.chapter === p.chapter ? p.v === last.v + 1 : p.chapter === last.chapter + 1 && p.v === 1 && last.v >= (prime?.[last.book]?.[last.chapter - 1]?.length || Infinity));
    if (on) { runs[runs.length - 1].hi = x; } else runs.push({ lo: x, hi: x });
    last = p;
  }
  return runs;
}
function runText({ lo, hi }) {
  const a = uncode(lo), z = uncode(hi);
  return a.chapter === z.chapter ? refText({ book: a.book, chapter: a.chapter, from: a.v, to: z.v }) : `${bookName(a.book)} ${a.chapter}:${a.v}–${z.chapter}:${z.v}`;
}
// "Romans 8:28, 31–32; 9:1"
function runsText(runs) {
  let last = null, out = "";
  for (const r of runs) {
    const a = uncode(r.lo), full = runText(r), z = uncode(r.hi);
    if (!last) out = full;
    else if (last.book !== a.book) out += `; ${full}`;
    else out += last.chapter === a.chapter ? `, ${full.slice(full.indexOf(`${a.chapter}:${a.v}`, bookName(a.book).length) + String(a.chapter).length + 1)}` : `; ${full.slice(bookName(a.book).length + 1)}`;
    last = z;
  }
  return out;
}
// What is typed in the copy window: "Rom 8:28-39", "Rom 8:38-9:2", "Rom 8:28, 31-32; 9:1", "Psalm 23".
function parsePassages(text, prime) {
  const codes = [];
  let book = -1, chapter = 0, comma = false;
  const last = (b, c) => prime[b]?.[c - 1]?.length || 0;
  for (const bit of unaccented(text).split(/([;,])/)) {
    if (bit === ";" || bit === ",") { comma = bit === ","; continue; }
    const s = bit.trim();
    if (!s) continue;
    let a, z, m;
    const cross = /^(.*\d+\s*[:.]\s*\d+)\s*[-–—]\s*(\d+)\s*[:.]\s*(\d+)$/.exec(s);
    const start = cross ? cross[1] : s;
    const span = !cross && /^((?:[1-3]\s*)?[a-z][a-z. ]*?)\s*(\d+)\s*[-–—]\s*(\d+)$/i.exec(s), sb = span ? findBook(span[1]) : -1;
    if (sb >= 0) { // "3 John 2-4" is verses, "Psalm 23-24" is chapters
      const one = oneChapter(sb), c1 = one ? 1 : +span[2], c2 = one ? 1 : +span[3];
      if (+span[3] < +span[2] || !last(sb, c1) || !last(sb, c2) || (one && +span[2] > last(sb, 1))) return null;
      codes.push(...versesBetween(prime, code(sb, c1, one ? +span[2] : 1), code(sb, c2, one ? Math.min(+span[3], last(sb, 1)) : last(sb, c2))));
      book = sb; chapter = c2;
      continue;
    }
    let r = parseRef(start);
    if (!r && book >= 0 && (m = /^(\d+)(?:\s*[:.]\s*(\d+)(?:\s*[-–—]\s*(\d+))?|\s*[-–—]\s*(\d+))?$/.exec(start))) {
      if (m[2]) r = { book, chapter: +m[1], from: +m[2], to: Math.max(+m[2], +(m[3] || 0)) };
      else if (comma && chapter) r = { book, chapter, from: +m[1], to: Math.max(+m[1], +(m[4] || 0)) };
      else if (!m[4]) r = { book, chapter: +m[1], from: 0, to: 0 };
    }
    if (!r || !last(r.book, r.chapter)) return null;
    ({ book, chapter } = r);
    a = code(book, chapter, r.from || 1);
    if (cross) { chapter = +cross[2]; if (!last(book, chapter)) return null; z = code(book, chapter, Math.min(+cross[3], last(book, chapter))); } else z = code(book, chapter, Math.min(r.from ? r.to : 999, last(book, chapter)));
    if (r.from > last(r.book, r.chapter) || z < a) return null;
    codes.push(...versesBetween(prime, a, z));
  }
  return codes.length ? [...new Set(codes)] : null;
}

// ------------------------------------------------------------ from the Bible's data to blocks of text
// A block is a heading, a table of words, or lines of pieces: {num}, {t, red} or {note}.

// A Bible with a page of its own keeps its paragraphs, poetry, headings and footnotes: they are read from the page the reader itself sets.
function pageBlocks(b, c, detail, take) {
  const out = [], used = new Map(), seen = new Set();
  let heads = [];
  for (const el of Reader.prototype.typeset({ chapter: c, detail }).children) {
    const stanza = el.matches(".lib-stanza");
    if (!stanza && !el.matches(".lib-p")) { heads.push({ kind: el.matches(".lib-head") ? "head" : "sub", text: el.textContent }); continue; }
    const lines = [];
    for (const l of stanza ? el.children : [el]) {
      const line = { in: l.matches(".lib-in1") ? 1 : l.matches(".lib-in2") ? 2 : 0, bits: [] };
      for (const n of l.children) {
        const v = +n.dataset.v, w = take(v), at = used.get(v) || 0;
        if (n.matches(".lib-fn")) { if (w && at >= w[0] && at <= w[1] && (at || !w[0])) line.bits.push({ note: tidy(detail.notes.get(n.dataset.n) || "") }); continue; }
        if (!n.matches(".lib-v")) continue;
        const t = n.textContent;
        used.set(v, at + t.length);
        const s = w ? Math.max(0, w[0] - at) : 0, e = w ? Math.min(t.length, w[1] - at) : 0;
        if (e <= s) { heads = []; continue; }
        if (heads.length) { if (!s) { if (lines.length || line.bits.length) out.push({ kind: "text", stanza, lines: lines.splice(0) }); out.push(...heads); } heads = []; }
        if (!seen.has(v)) { seen.add(v); line.bits.push({ num: v, c }); }
        line.bits.push({ t: t.slice(s, e), red: n.matches(".lib-woc") });
      }
      if (line.bits.some((x) => x.t)) lines.push(line);
    }
    if (lines.length) out.push({ kind: "text", stanza, lines });
  }
  return out;
}
const origText = (words, toks) => { let s = ""; for (let i = 0; i < (toks || []).length; i += 2) { const w = words.f[toks[i]][0]; s += w + (w.endsWith("\u05be") ? "" : " "); } return s; };

async function runBlocks(lib, id, run, prime, cut) {
  const a = uncode(run.lo), z = uncode(run.hi), b = a.book, out = [], bible = BIBLE.get(id);
  const words = bible.orig ? await lib.words(b) : null, text = bible.orig ? null : bible.net ? await lib.online.get(id).passage(run) : await lib.bible(id);
  for (let c = a.chapter; c <= z.chapter; c++) {
    const lo = c === a.chapter ? a.v : 1, hi = c === z.chapter ? z.v : 999;
    const take = (v) => (v >= lo && v <= hi ? cut?.get(code(b, c, v)) || (cut ? null : [0, Infinity]) : null);
    const detail = lib.keepsPage(id) ? await lib.pageFor(id, b, c) : null;
    if (detail) { out.push(...pageBlocks(b, c, detail, take)); continue; }
    const line = { in: 0, bits: [] }, rows = [], n = words ? words.c[c - 1].length : (text[b]?.[c - 1] || []).length;
    for (let v = lo; v <= Math.min(hi, n); v++) {
      const w = take(v), toks = words?.c[c - 1][v - 1]?.[0];
      if (!w) continue;
      if (id === "inter") {
        for (let i = w[0]; i < Math.min(w[1], (toks || []).length / 2); i++) { const f = words.f[toks[2 * i]]; rows.push({ num: i === w[0] ? v : 0, c, cells: [bare(f[0]), f[1], words.g[toks[2 * i + 1]], words.p[f[3]] || ""] }); }
        continue;
      }
      const t = (words ? origText(words, toks) : text[b][c - 1][v - 1] || "").slice(w[0], w[1]).trim();
      if (t) line.bits.push({ num: v, to: words ? v : together(text[b][c - 1], v)[1], c }, { t });
    }
    if (rows.length) out.push({ kind: "table", rows });
    if (line.bits.length) out.push({ kind: "text", lines: [line] });
  }
  return out;
}

// Puts the blocks in the chosen layout, then writes them three ways at once.
function layOut(blocks, how) {
  const out = [];
  for (const x of blocks) {
    if (x.kind === "head" || x.kind === "sub") { if (how.heads) out.push(x); continue; }
    if (x.kind === "table" || how.layout === "printed") { out.push(x); continue; }
    let last = out[out.length - 1];
    if (last?.kind !== "text") out.push((last = { kind: "text", lines: [{ in: 0, bits: [] }] }));
    for (const p of x.lines.flatMap((l) => l.bits)) {
      if (how.layout === "lines" && p.num && last.lines[last.lines.length - 1].bits.length) last.lines.push({ in: 0, bits: [] });
      last.lines[last.lines.length - 1].bits.push(p);
    }
  }
  return out;
}
function writeRun(blocks, run, id, how, notes) {
  const a = uncode(run.lo), z = uncode(run.hi), one = run.lo === run.hi || (BIBLE.get(id).joined && blocks.length === 1 && blocks[0].lines?.length === 1 && blocks[0].lines[0].bits.filter((x) => x.num).length === 1), lang = BIBLE.get(id).orig ? (a.book > 38 ? "el" : "he") : "";
  const html = [], text = [], md = [], attr = lang === "he" ? ' lang="he" dir="rtl"' : lang ? ` lang="${lang}"` : "";
  let chapter = a.chapter;
  const label = (p) => { const n = verseNumbers(p.num, p.to), s = p.c === chapter ? n : `${p.c}:${n}`; chapter = p.c; return s; };
  for (const x of layOut(blocks, how)) {
    if (x.kind === "head" || x.kind === "sub") {
      const t = x.kind === "head" ? "b" : "i";
      html.push(`<p><${t}>${escHtml(x.text)}</${t}></p>`); text.push(x.text); md.push(x.kind === "head" ? `**${escMd(x.text)}**` : `*${escMd(x.text)}*`);
      continue;
    }
    if (x.kind === "table") {
      const rows = x.rows.map((r) => [...(how.numbers && !one ? [r.num ? label({ num: r.num, c: r.c }) : ""] : []), ...r.cells]);
      const first = how.numbers && !one ? 1 : 0;
      html.push(`<table><tbody>${rows.map((r) => `<tr>${r.map((s, i) => `<td${i === first ? attr : ""}>${escHtml(s)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      text.push(rows.map((r) => r.join("\t")).join("\n"));
      const names = [...(first ? [_t("Verse")] : []), a.book > 38 ? _t("Greek") : _t("Hebrew"), _t("Sounds like"), _t("Meaning"), _t("Form")], row = (r) => `| ${r.map((s) => s.replace(/\|/g, "\\|")).join(" | ")} |`;
      md.push([row(names), row(names.map(() => "---")), ...rows.map(row)].join("\n"));
      continue;
    }
    const lines = x.lines.map((l) => {
      let ht = "", tx = "", m = "";
      for (const p of l.bits) {
        if (p.num) {
          if (tx && !/\s$/.test(tx)) { ht += " "; tx += " "; m += " "; }
          if (how.numbers && !one) { const n = label(p); ht += `<sup>${n}</sup>&nbsp;`; tx += `${n} `; m += `<sup>${n}</sup> `; }
        } else if (p.t) {
          const t = escHtml(p.t);
          ht += p.red && how.red ? `<span style="color:#b3261e">${t}</span>` : t; tx += p.t; m += escMd(p.t);
        } else if (p.note && how.notes) { const n = notes.push(p.note); ht += `<sup><i>[${n}]</i></sup>`; tx += `[${n}]`; m += `<sup>[${n}]</sup>`; }
      }
      const pad = x.stanza && how.layout === "printed" ? l.in : 0;
      return { html: "&emsp;".repeat(pad * 2) + ht.trim(), text: "    ".repeat(pad) + tx.trim(), md: "&emsp;".repeat(pad * 2) + m.trim() };
    });
    html.push(`<p${attr}>${lines.map((l) => l.html).join("<br>")}</p>`); text.push(lines.map((l) => l.text).join("\n")); md.push(lines.map((l) => l.md).join("\n"));
  }
  if (how.ref !== "none") {
    const tag = copyTag(id, a.book), r = runText(run), ref = `${r}, ${tag}`, link = `${r}, ${escMd(tag)}`;
    if (how.ref === "before") { html.unshift(`<p><b>${escHtml(ref)}</b></p>`); text.unshift(ref); md.unshift(`**${link}**`); }
    else {
      const inline = how.layout === "run" && html.length === 1 && html[0].startsWith("<p");
      if (inline) { html[0] = html[0].replace(/<\/p>$/, () => `${lang === "he" ? `<bdi dir="ltr"> (${escHtml(ref)})</bdi>` : ` (${escHtml(ref)})`}</p>`); text[0] += ` (${ref})`; } else { html.push(`<p>(${escHtml(ref)})</p>`); text.push(`(${ref})`); }
      md.push(`— ${link}`);
    }
  }
  return { html: html.join(""), text: text.join("\n\n"), md: md.join("\n\n") };
}
// A passage that begins or ends inside verses that stand together takes in all of them.
async function wholeRun(lib, id, run) {
  if (!BIBLE.get(id).joined) return run;
  const text = await lib.bible(id), end = (x, i) => { const p = uncode(x); return code(p.book, p.chapter, together(text[p.book]?.[p.chapter - 1], p.v)[i]); };
  return { lo: end(run.lo, 0), hi: end(run.hi, 1) };
}
// ids: versions, in order. runs: passages. cut: for chosen words, which part of each verse.
async function compose(lib, ids, runs, how, cut) {
  const prime = await lib.prime(), notes = [], parts = [];
  for (const part of runs) for (const id of ids) {
    const run = await wholeRun(lib, id, part), blocks = await runBlocks(lib, id, run, prime, cut);
    if (blocks.some((x) => x.kind === "text" || x.kind === "table")) parts.push(writeRun(blocks, run, id, how, notes));
  }
  if (!parts.length) return null;
  if (notes.length) parts.push({ html: notes.map((n, i) => `<p><small>[${i + 1}] ${escHtml(n)}</small></p>`).join(""), text: notes.map((n, i) => `[${i + 1}] ${n}`).join("\n"), md: notes.map((n, i) => `[${i + 1}] ${escMd(n)}`).join("\n") });
  return { html: parts.map((p) => p.html).join(""), text: parts.map((p) => p.text).join("\n\n"), note: asQuote(parts.map((p) => p.md).join("\n\n")) };
}
const asQuote = (md) => md.split("\n").map((l) => (l ? `> ${l}` : ">")).join("\n");

// kind: "rich" puts both forms on the clipboard and the other app takes the one it can use; "text" is never styled; "note" is Markdown.
// out can still be on its way.
async function putOnClipboard(out, kind, what) {
  if (onTouch() && kind !== "add") return handOver(out, kind, what);
  out = await out;
  if (!out) return void new Notice(_t("There is nothing here to copy."));
  if (kind === "add") return OpenNote.add(out.note);
  try {
    if (kind === "rich") await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([out.html], { type: "text/html" }), "text/plain": new Blob([out.text], { type: "text/plain" }) })]);
    else await navigator.clipboard.writeText(out[kind]);
    new Notice(_t("Copied {0}{1}", what, { rich: "", text: _t(" as plain text"), note: _t(" for a note") }[kind]));
  } catch (e) { console.error("Library: copy", e); new Notice(_t("Couldn't copy. Click the page and try again.")); }
}

// Only a quote's length of a library book goes into a note, a canvas or a question.
const tooLong = (x) => x.live && x.text.split(/\s+/).length > LIVE_MAX.words && (new Notice(_t("That's longer than a quote. Choose up to {0} words.", LIVE_MAX.words)), true);

// ------------------------------------------------------------ choosing and copying in one tab

// Words off a printed page: its lines run on, and a word parted at the end of one is whole again.
const printedWords = (t) => t.replace(/(\p{Ll})[-\u00ad\u2010][ \t]*\r?\n\s*(?=\p{Ll})/gu, "$1").replace(/\s+/g, " ").trim();

class Copying {
  constructor(reader) {
    this.reader = reader;
    this.lib = reader.lib;
    this.codes = new Set();
    this.id = null;
    this.lib.prime().then((x) => { this.prime = x; }).catch(() => {});
    const page = reader.pageEl, el = reader.el;
    page.addEventListener("mousedown", (e) => this.onDown(e));
    page.addEventListener("contextmenu", (e) => this.onMenu(e));
    page.addEventListener("dragstart", (e) => reader.view.plugin.dragFrom?.(reader, e));
    page.addEventListener("dragend", () => reader.view.plugin.dragOver?.());
    page.addEventListener("scroll", () => { if (!onTouch()) this.hideBar(); }, { passive: true }); // on a touch screen it stands clear of the page
    page.addEventListener("mouseup", () => setTimeout(() => this.showBar(), 0));
    el.addEventListener("copy", (e) => this.onCopy(e));
    el.addEventListener("keydown", (e) => this.onKey(e));
  }
  get bible() { return this.reader.place?.kind === "bible"; }
  get how() { return { ...copyOpts(this.reader.opts), red: !!this.reader.opts.redLetters }; }
  get runs() { return verseRuns(this.codes, this.prime); }
  get label() { return runsText(this.runs); }
  has(sec, v) { return this.codes.has(code(sec.book, sec.chapter, v)); }
  // This verse, and the ones it stands together with in the Bible on the page: they are chosen as one.
  with(x) {
    const p = uncode(x), sec = this.reader.bibles.length === 1 && this.reader.sections.find((s) => s.book === p.book && s.chapter === p.chapter), [a, z] = sec ? together(sec.texts[0].verses, p.v) : [p.v, p.v];
    return Array.from({ length: z - a + 1 }, (_, i) => code(p.book, p.chapter, a + i));
  }
  choose(codes) { this.codes = new Set([...codes].flatMap((x) => this.with(x))); }

  // ---- whole verses

  // how: "" chooses this verse alone, "run" everything from the last one chosen to here, "add" adds it or takes it out.
  // Gives back the part in this chapter that the verse belongs to, or null when nothing is left.
  pick(sec, v, how, id) {
    const x = code(sec.book, sec.chapter, v), same = !this.from || uncode(this.from).book * 1000 + uncode(this.from).chapter === sec.book * 1000 + sec.chapter;
    if (id) this.id = id;
    if (how === "run" && this.from && this.codes.size && (this.prime || same)) this.choose(versesBetween(this.prime || [], this.from, x));
    else if (how === "add" && this.codes.has(x)) { for (const y of this.with(x)) this.codes.delete(y); this.from = Math.max(0, ...this.codes); } else { if (how !== "add") this.codes.clear(); this.choose([...this.codes, x]); this.from = x; }
    this.show();
    if (!this.codes.size) return null;
    const at = this.codes.has(x) ? x : this.from, p = uncode(at), home = this.reader.sections.find((s) => s.book === p.book && s.chapter === p.chapter);
    if (!home) return null;
    let from = p.v, to = p.v;
    while (this.has(home, from - 1) && from > 1) from--;
    while (this.has(home, to + 1)) to++;
    return { sec: home, from, to };
  }
  pickChapter() {
    const { reader } = this, p = reader.place, sec = reader.sections.find((s) => s.book === p.book && s.chapter === p.chapter);
    if (!sec || !this.prime) return;
    winNow().getSelection().removeAllRanges();
    this.codes = new Set(versesBetween(this.prime, code(p.book, p.chapter, 1), code(p.book, p.chapter, this.prime[p.book][p.chapter - 1].length)));
    this.from = code(p.book, p.chapter, 1);
    this.id = null;
    this.show();
    reader.sel = { sec, from: 1, to: this.codes.size, toks: null, at: 0 };
    return (reader.trayDone = reader.showTray(reader.sel));
  }
  clear() { this.held = this.ready = null; this.codes.clear(); this.from = 0; this.id = null; this.hideBar(); this.show(); }
  show(only) {
    for (const x of only ? [only] : this.reader.sections) x.el.querySelectorAll(".lib-v, .lib-row, .lib-vn").forEach((el) => el.classList.toggle("lib-sel", this.has(x, +el.dataset.v)));
  }
  version() {
    const ids = this.reader.bibles;
    return this.id && ids.includes(this.id) ? this.id : ids.find((i) => !BIBLE.get(i).orig) || ids[0];
  }
  tag() { const x = this.runs[0]; return x ? copyTag(this.version(), uncode(x.lo).book) : ""; }
  async copyVerses(kind, id = this.version(), runs = this.runs) {
    if (!runs.length) return void new Notice(_t("Choose a verse first."));
    await putOnClipboard(compose(this.lib, [id], runs, this.how), kind, `${runsText(runs)}, ${copyTag(id, uncode(runs[0].lo).book)}`);
  }
  options(runs = this.runs, id = this.version()) { new CopyModal(this.reader.app, this.reader.view.plugin, { runs, ids: [id] }).open(); }

  // The buttons in the tray under the page.
  addButton(kind) {
    const file = OpenNote.file();
    if (!file) return "";
    return h("button.lib-btn.lib-add", { type: "button", title: _t("Put this at the end of {0}", file.basename), onclick: () => { this.hideBar(); kind(); } }, _t("Add to "), h("span", { text: `“${file.basename}”` }));
  }
  trayButtons() {
    const b = (text, title, onclick) => h("button.lib-btn", { type: "button", text, title, onclick });
    return [b(this.reader.bibles.length > 1 ? _t("Copy {0}", this.tag()) : _t("Copy"), _t("Formatted text (Cmd+C)"), () => this.copyVerses("rich")), EDITION.plain ? b(_t("Copy plain"), _t("Unformatted text"), () => this.copyVerses("text")) : "", this.addButton(() => this.copyVerses("add")),
      iconButton("ellipsis", _t("More ways to copy"), (e) => this.verseMenu(e))];
  }

  // ---- words dragged over

  cell(target) { const p = target.closest?.(".lib-row > p"); return p ? [...p.parentElement.children].indexOf(p) - 1 : -1; }
  versionAt(target) { const i = this.cell(target); return i < 0 ? null : this.reader.bibles[i]; }
  // The chosen words: which version, and which part of each verse. Footnote numbers and letters are never among them.
  chosen() {
    const s = winNow().getSelection(), { reader } = this;
    if (!s || s.isCollapsed || !s.rangeCount || !this.bible) return null;
    const r = s.getRangeAt(0);
    if (!reader.flow || !r.intersectsNode(reader.flow)) return null;
    const cut = new Map();
    let col = +(reader.pageEl.dataset.col ?? -1), whole = true;
    if (col < 0) col = Math.max(0, this.cell(r.startContainer.nodeType === 3 ? r.startContainer.parentElement : r.startContainer));
    const id = reader.bibles[col] || reader.bibles[0];
    for (const sec of reader.sections) {
      if (!r.intersectsNode(sec.el)) continue;
      const at = new Map(), part = (v, n0, s0, e0) => {
        const k = code(sec.book, sec.chapter, v), was = cut.get(k);
        if (e0 > s0) cut.set(k, [Math.min(was?.[0] ?? Infinity, n0 + s0), Math.max(was?.[1] ?? 0, n0 + e0)]);
      };
      const touch = (v, node) => {
        const n0 = at.get(v) || 0;
        at.set(v, n0 + node.length);
        if (r.intersectsNode(node)) part(v, n0, node === r.startContainer ? r.startOffset : 0, node === r.endContainer ? r.endOffset : node.length);
      };
      const flat = sec.el.matches(".lib-chapter");
      for (const el of sec.el.querySelectorAll(flat ? ".lib-v" : ".lib-row")) {
        const v = +el.dataset.v;
        if (!v) continue;
        const box = flat ? el : el.children[col + 1];
        if (id === "inter") { [...box.children].forEach((w, i) => { if (r.intersectsNode(w)) part(v, i, 0, 1); }); at.set(v, box.children.length); continue; }
        const tw = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
        for (let n; (n = tw.nextNode()); ) touch(v, n);
      }
      for (const [v, n] of at) { const w = cut.get(code(sec.book, sec.chapter, v)); if (w && (w[0] > 1 || w[1] < n - 1)) whole = false; }
    }
    if (!cut.size) return null;
    // A drag that ends on the space before a verse has not chosen that verse.
    for (const k of [...cut.keys()]) if (id !== "inter" && !this.wordsOf(k, id, cut.get(k)).trim()) cut.delete(k);
    return cut.size ? { id, cut, whole, runs: verseRuns(cut.keys(), this.prime), few: cut.size === 1 && !whole } : null;
  }
  wordsOf(k, id, [a, z]) {
    const p = uncode(k), sec = this.reader.sections.find((s) => s.book === p.book && s.chapter === p.chapter), t = sec?.texts.find((x) => x.id === id)?.verses[p.v - 1];
    return t === undefined ? "?" : t.slice(a, z);
  }
  // A few words from one verse are copied alone; more than that keeps its numbers and reference.
  chosenOut(c, withRef = !c.few) { return compose(this.lib, [c.id], c.runs, withRef ? this.how : { ...this.how, ref: "none", notes: false, heads: false }, c.cut); }
  async copyChosen(kind, c = this.chosen(), withRef = !c?.few) {
    if (!c) return;
    await putOnClipboard(this.chosenOut(c, withRef), kind, c.few ? _t("your selection") : `${runsText(c.runs)}, ${copyTag(c.id, uncode(c.runs[0].lo).book)}`);
  }

  // ---- books and notes

  // whole: a drag that began or ended inside a word takes in all of it, as a quote should.
  chosenQuote(whole) {
    const s = winNow().getSelection(), page = this.reader.pageEl;
    if (!s || s.isCollapsed || !s.rangeCount || !page.contains(s.getRangeAt(0).commonAncestorContainer)) return null;
    const r = s.getRangeAt(0).cloneRange(), { startContainer: a, endContainer: z } = r, in_ = (n, i) => n.nodeType === 3 && i > 0 && i < n.length && /[\p{L}\p{M}\p{N}’']/u.test(n.data[i - 1]) && /[\p{L}\p{M}\p{N}’']/u.test(n.data[i]);
    if (whole) { while (in_(a, r.startOffset)) r.setStart(a, r.startOffset - 1); while (in_(z, r.endOffset)) r.setEnd(z, r.endOffset + 1); }
    const box = h("div", null, r.cloneContents());
    if (this.reader.place?.kind === "pdf") { const text = String(r).trim() && printedWords(String(s)); return text ? { html: escHtml(text), text } : null; }
    if (whole && String(r) !== String(s.getRangeAt(0))) { s.removeAllRanges(); s.addRange(r); }
    return { ...this.cleaned(box), text: String(s).trim() };
  }
  cleaned(box) {
    box.querySelectorAll("button, .lib-pn").forEach((x) => x.remove());
    box.querySelectorAll("a").forEach((x) => { if (!/^https?:/.test(x.getAttribute("href") || "")) x.replaceWith(...x.childNodes); });
    box.querySelectorAll("*").forEach((x) => { for (const a of [...x.attributes]) if (!["href", "src", "lang", "dir"].includes(a.name)) x.removeAttribute(a.name); });
    return { html: box.innerHTML.trim(), text: box.textContent.trim() };
  }
  // The chosen words of a book or a note, ready to copy, with who said them.
  quoteOut(bareWords = false) {
    const { reader } = this, b = reader.place?.kind === "live" ? reader.quoteFrom() : null, d = reader.place?.path ? reader.lib.describe(reader.place.path) : null, mine = this.chosenQuote(!bareWords);
    const q = mine || (reader.spot ? this.cleaned(reader.spot.cloneNode(true)) : null);
    if (!q?.text) return void new Notice(_t("Select the words you want first."));
    if (!/^<(p|h\d|ul|ol|blockquote|div|table)\b/i.test(q.html)) q.html = `<p>${q.html}</p>`;
    let out = { html: q.html, text: q.text, note: asQuote(escMd(q.text)) };
    if (d && !bareWords) {
      const part = d.part ? _t(", part {0}", d.part) : "", by = [d.author, d.title].filter(Boolean).join(", ") + part;
      const { app } = reader, f = d.path.startsWith("/") ? null : app.vault.getAbstractFileByPath(d.path), link = f ? ` ([[${app.metadataCache.fileToLinktext?.(f, "", true) || d.path.split("/").pop().replace(/\.md$/, "")}${reader.place.kind === "pdf" ? `#page=${reader.place.page}` : ""}]])` : "";
      out = { html: `${out.html}<p>— ${d.author ? `${escHtml(d.author)}, ` : ""}<i>${escHtml(d.title)}</i>${part}</p>`, text: `${out.text}\n\n— ${by}`, note: `${out.note}\n>\n> — ${escMd(by)}${link}` };
    }
    if (b && !bareWords) out = { html: `${out.html}<p>— ${escHtml(reader.quoteBy(b))}${b.scan ? _t(", <a href=\"{0}\">printed page</a>", escHtml(b.scan)) : ""}</p>`, text: `${out.text}\n\n— ${reader.quoteBy(b)}`, note: reader.quoteNote(q.text, b) };
    const by = b ? reader.quoteBy(b) : d ? [d.author, d.title].filter(Boolean).join(", ") : "";
    return { out, text: q.text, by, live: !!b, said: `${mine ? _t("your selection") : _t("the paragraph")}${(d || b) && !bareWords ? _t(" with its source") : ""}` };
  }
  async copyQuote(kind = "rich", bareWords = false) {
    const x = this.quoteOut(bareWords);
    if (!x) return;
    if (kind === "add" && tooLong(x)) return;
    await putOnClipboard(x.out, kind, x.said);
  }

  // ---- dragging
  // Inside one verse a drag chooses words. Once it reaches another verse, or when it began on a verse number, it chooses
  // whole verses. Holding Option keeps to the exact words. Only one of the two is ever marked on the page.

  startDrag(e, verse) {
    this.endDrag();
    this.dragged = false; // tells the click that follows a drag to do nothing
    const page = this.reader.pageEl, box = page.getBoundingClientRect();
    if (e.button !== 0 || e.shiftKey || e.ctrlKey || Keymap.isModEvent(e) || e.clientX - box.left >= page.clientWidth || e.target.closest(".lib-xr, .lib-fn, .lib-ref, a, button")) return;
    // Between two lines, or beside them, a drag begins at the nearest verse.
    const home = this.reader.sections.find((s) => s.el === e.target.closest("[data-c]")), { sec, v } = home && +verse?.dataset.v ? { sec: home, v: +verse.dataset.v } : this.verseNear(e.clientX, e.clientY) || {};
    if (!sec) return;
    const doc = page.ownerDocument, off = new AbortController(), on = (el, type, f) => el.addEventListener(type, f, { signal: off.signal, passive: true });
    this.drag = { sec, v, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, clicks: e.detail, id: this.versionAt(e.target), number: !!e.target.closest(".lib-vn, .lib-num"), words: e.altKey, off };
    on(doc, "mousemove", (m) => { if (m.buttons & 1) this.moveDrag(m.clientX, m.clientY); else this.dropDrag(); });
    on(doc, "mouseup", (m) => { if (m.button === 0) this.dropDrag(); });
    on(this.reader.pageEl, "scroll", () => { const d = this.drag; if (d?.on) this.moveDrag(d.px, d.py); });
  }
  moveDrag(x, y) {
    const d = this.drag, { pageEl: page } = this.reader;
    if (!d) return;
    d.px = x; d.py = y;
    if (!d.on) {
      if (Math.hypot(x - d.x, y - d.y) < 5) return; // a click with a small slip is still a click
      d.on = true;
      this.codes.clear(); this.from = 0;
      this.show();
    }
    if (d.words) return;
    const at = this.verseNear(x, y) || d.at || d, whole = d.number || at.v !== d.v || at.sec !== d.sec;
    if (whole && !(d.whole && d.at?.v === at.v && d.at?.sec === at.sec)) {
      const a = code(d.sec.book, d.sec.chapter, d.v), z = code(at.sec.book, at.sec.chapter, at.v);
      this.choose(this.prime || at.sec === d.sec ? versesBetween(this.prime || [], a, z) : [a]);
      this.show();
    } else if (!whole && d.whole) { this.codes.clear(); this.show(); }
    d.at = at; d.whole = whole;
    page.classList.toggle("lib-choosing", whole);
    // The browser scrolls by itself when words are being dragged over, but not from a verse number.
    if (d.number && !d.rolling) {
      const roll = () => {
        const b = page.getBoundingClientRect(), by = d.py < b.top + 24 ? d.py - b.top - 24 : d.py > b.bottom - 24 ? d.py - b.bottom + 24 : 0;
        if (this.drag !== d || !by) { d.rolling = 0; return; }
        page.scrollTop += Math.max(-18, Math.min(18, by / 2));
        d.rolling = requestAnimationFrame(roll);
      };
      d.rolling = requestAnimationFrame(roll);
    }
  }
  dropDrag() {
    const d = this.drag, { reader } = this;
    this.endDrag();
    if (!d) return;
    if (!d.on) { if (d.clicks < 2) winNow().getSelection().removeAllRanges(); else if (String(winNow().getSelection()).trim()) reader.closeTray(); return; } // a double-click chooses the word, not the verse too
    if (!d.whole && !d.words && Math.hypot(d.px - d.x, d.py - d.y) < 14 && String(winNow().getSelection()).trim().length < 2) return void winNow().getSelection().removeAllRanges(); // one letter is a slip too: the click goes on to choose the verse
    this.dragged = true;
    if (!d.whole) return void reader.closeTray();
    winNow().getSelection().removeAllRanges();
    this.codes = new Set([code(d.sec.book, d.sec.chapter, d.v)]);
    this.from = code(d.sec.book, d.sec.chapter, d.v);
    this.id = d.id;
    reader.pageEl.focus({ preventScroll: true });
    reader.selectVerse(d.at.sec, d.at.v, "run", null, d.id, true);
  }
  endDrag() { this.drag?.off.abort(); this.drag = null; this.reader.pageEl.classList.remove("lib-choosing"); }
  // The verse nearest a point. near: only if the point is this close to its words, so that blank paper stays blank.
  verseNear(x, y, near = Infinity) {
    const { reader } = this, box = reader.pageEl.getBoundingClientRect();
    x = Math.max(box.left + 1, Math.min(box.right - 1, x)); y = Math.max(box.top + reader.headOf(reader.sections[0]) + 1, Math.min(box.bottom - 1, y));
    let best = null, least = near;
    for (const sec of reader.sections) {
      const s = sec.el.getBoundingClientRect();
      if (s.bottom < box.top || s.top > box.bottom) continue;
      for (const el of sec.el.querySelectorAll(".lib-v, .lib-row")) {
        if (!+el.dataset.v) continue;
        for (const r of el.getClientRects()) {
          const far = Math.hypot(Math.max(r.left - x, 0, x - r.right) / 4, Math.max(r.top - y, 0, y - r.bottom)); // the line matters more than the place in it
          if (far < least) { least = far; best = { sec, v: +el.dataset.v }; if (!far) return best; }
        }
      }
    }
    return best;
  }

  // ---- mouse, keys, menus

  onDown(e) {
    this.hideBar(); this.held = null;
    this.had = String(winNow().getSelection());
    if (!this.bible) return;
    const page = this.reader.pageEl, col = this.cell(e.target), verse = e.target.closest("[data-v]");
    this.startDrag(e, verse);
    // A drag stays in the version where it began.
    if (e.button === 0 && !(e.shiftKey && this.had)) { if (col >= 0 && this.reader.bibles.length > 1) page.dataset.col = col; else delete page.dataset.col; void getComputedStyle(e.target).userSelect; } // settled before the browser starts the drag
    // Shift+click and Cmd+click choose verses; without this they would stretch a text selection.
    if (e.button === 0 && !e.ctrlKey && verse && !this.had && (e.shiftKey || Keymap.isModEvent(e))) { e.preventDefault(); page.focus({ preventScroll: true }); }
  }
  onCopy(e) {
    if (e.target.closest?.("input, textarea")) return;
    if (onTouch()) return this.copyNow(e);
    const words = String(winNow().getSelection()), c = this.chosen();
    const job = c ? () => this.copyChosen("rich", c) : !words && this.bible && this.codes.size ? () => this.copyVerses("rich") : ["doc", "live", "pdf"].includes(this.reader.place?.kind) && this.chosenQuote() ? () => this.copyQuote("rich", true) : null;
    if (!job) return;
    e.preventDefault();
    e.stopPropagation();
    this.done = job();
  }
  onKey(e) {
    if (e.target.closest("input, textarea, select")) return;
    if (e.key === "Escape" && this.barEl && !this.codes.size) { e.stopPropagation(); return this.hideBar(); }
    if (e.key === "Escape" && (this.codes.size || !this.reader.trayEl.hidden)) { e.stopPropagation(); this.reader.closeTray(); }
    else if (e.key.toLowerCase() === "a" && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      if (this.bible) this.pickChapter(); else winNow().getSelection().selectAllChildren(this.reader.pageEl);
    }
  }
  menu(e, items) {
    const m = new Menu();
    for (const it of items) it ? m.addItem((x) => x.setTitle(it[0]).setIcon(it[1]).onClick(it[2])) : m.addSeparator();
    m.showAtMouseEvent(e);
  }
  // The bar over chosen words and the right-click menu are in menus.js.
  hideBar() { if (this.barEl && onPhone()) document.body.classList.remove("is-hidden-nav"); this.barEl?.remove(); this.barEl = null; }
}

// ------------------------------------------------------------ the copy window: any passage, any version, with a preview

class CopyModal extends Modal {
  constructor(app, plugin, start = {}) {
    super(app);
    this.plugin = plugin;
    this.lib = plugin.lib;
    this.runs = start.runs || [];
    this.ids = start.ids?.length ? start.ids : ["prime"];
    this.editor = start.editor || null;
  }
  onOpen() {
    const el = this.contentEl;
    this.modalEl?.classList.add("lib-copy-modal");
    this.titleEl?.setText?.(_t("Copy Bible verses"));
    el.classList.add("lib-root", "lib-copy");
    const how = () => copyOpts(this.plugin.data), set = (k, v) => { this.plugin.data.copy = { ...how(), [k]: v }; this.plugin.keep(); draw(); };
    this.box = h("input.lib-ref-box", { type: "text", spellcheck: "false", autocomplete: "off", "aria-label": _t("Passage"), placeholder: _t("Romans 8:28-39") });
    this.box.value = runsText(this.runs);
    this.box.addEventListener("input", () => { clearTimeout(this.typing); this.typing = setTimeout(() => { this.typing = null; this.read(); }, 200); });
    this.box.addEventListener("keydown", async (e) => { if (e.key !== "Enter") return; e.preventDefault(); await this.ready(); this.take("rich"); });
    const versions = h("div.lib-copy-set"), layouts = h("div.lib-copy-set"), refs = h("div.lib-copy-set"), checks = h("div.lib-copy-set");
    const chip = (text, on, onclick) => h("button.lib-chip", { type: "button", "aria-pressed": String(on), text, onclick });
    const draw = () => {
      const o = how();
      versions.replaceChildren(...BIBLES.map((b) => chip(b.id === "orig" ? _t("Greek/Hebrew") : b.tag, this.ids.includes(b.id), () => { const next = this.ids.includes(b.id) ? this.ids.filter((x) => x !== b.id) : [...this.ids, b.id]; if (next.length) this.ids = next; draw(); })));
      layouts.replaceChildren(...COPY_LAYOUTS.map(([k, t]) => chip(t, o.layout === k, () => set("layout", k))));
      refs.replaceChildren(...COPY_REFS.map(([k, t]) => chip(t, o.ref === k, () => set("ref", k))));
      checks.replaceChildren(...[["numbers", _t("Verse numbers")], ["heads", _t("Headings")], ["notes", _t("Footnotes")]].map(([k, t]) => chip(t, o[k], () => set(k, !o[k]))));
      return (this.drawn = this.preview());
    };
    this.view = h("div.lib-copy-view", { "aria-live": "polite", tabindex: "0" });
    const go = (text, kind, main) => h(`button.lib-btn${main ? ".lib-main" : ""}`, { type: "button", text, onclick: () => this.take(kind) });
    this.acts = h("div.lib-copy-acts", null, this.editor ? go(_t("Insert in note"), "insert") : "", go(_t("Copy for a note"), "note"), go(_t("Copy plain"), "text"), go(_t("Copy"), "rich", true));
    el.replaceChildren(this.box, h("div.lib-copy-grid", null, h("span", { text: _t("Version") }), versions, h("span", { text: _t("Layout") }), layouts, h("span", { text: _t("copy|Reference") }), refs, h("span", { text: _t("Include") }), checks), this.view, this.acts);
    draw();
    if (!onTouch()) setTimeout(() => { this.box.focus(); this.box.select(); }, 30); // a keyboard on the screen would cover the preview
  }
  onClose() { clearTimeout(this.typing); this.contentEl.replaceChildren(); }
  read() { return (this.reading = this.readNow()); }
  async readNow() {
    let words = this.box.value.trim().split(/\s+/);
    const ids = [], isId = (w) => w && BIBLE_ALIAS.has(w.toLowerCase());
    while (words.length > 1 && isId(words[0])) ids.push(BIBLE_ALIAS.get(words.shift().toLowerCase()));
    while (words.length > 1 && isId(words[words.length - 1])) ids.push(BIBLE_ALIAS.get(words.pop().toLowerCase()));
    if (ids.length) { this.ids = [...new Set(ids)]; this.contentEl.querySelectorAll(".lib-copy-set")[0].querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String(this.ids.includes(BIBLES[i].id)))); }
    const prime = await this.lib.prime();
    this.runs = verseRuns(parsePassages(words.join(" "), prime) || [], prime);
    return (this.drawn = this.preview());
  }
  async preview() {
    const run = (this.turn = (this.turn || 0) + 1);
    const out = this.runs.length ? await compose(this.lib, this.ids, this.runs, { ...copyOpts(this.plugin.data), red: !!this.plugin.data.redLetters }) : null;
    if (run !== this.turn) return;
    this.out = out;
    this.acts.querySelectorAll("button").forEach((b) => { b.disabled = !out; });
    if (out) this.view.replaceChildren(...new DOMParser().parseFromString(out.html, "text/html").body.childNodes);
    else this.view.replaceChildren(h("p.lib-empty", { text: this.box.value.trim() ? _t("Type a passage, such as Romans 8:28-39 or Romans 8:28, 31-32; 9:1.") : _t("Type a passage to see it here.") }));
  }
  // What stands in the window once everything typed and pressed in it has been answered.
  async ready() {
    if (this.typing) { clearTimeout(this.typing); this.typing = null; this.read(); }
    for (let r, d; r !== this.reading || d !== this.drawn; ) { r = this.reading; d = this.drawn; await r; await d; }
    return this.out;
  }
  async take(kind) {
    const what = () => `${runsText(this.runs)}, ${this.ids.map((i) => copyTag(i, uncode(this.runs[0].lo).book)).join(_t(" and "))}`;
    if (onTouch() && kind !== "insert") { await putOnClipboard(this.ready(), kind, what); return this.close(); } // asked for while the press is being answered
    if (!(await this.ready())) return;
    if (kind === "insert") { this.editor.replaceSelection(this.out.note); this.close(); return; }
    await putOnClipboard(this.out, kind, what());
    this.close();
  }
}

// The passage a Bible tab is at, when no verse in it is chosen.
const openRuns = (p) => [{ lo: code(p.book, p.chapter, p.from || p.at || 1), hi: code(p.book, p.chapter, p.to || p.at || 1) }];
// Works from anywhere in Obsidian, with the Library open or not. Give it a hotkey in Obsidian's settings.
function addCopyCommand(plugin) {
  plugin.addCommand({ id: "copy-verses", name: _t("Copy Bible verses"), callback: () => {
    const view = plugin.app.workspace.getLeavesOfType(VIEW)[0]?.view, c = view?.reader?.copying, bible = view?.leader && (view.reader?.place?.kind === "bible" ? view.reader : view.leader()), editor = plugin.app.workspace.activeEditor?.editor;
    new CopyModal(plugin.app, plugin, { runs: c?.codes.size ? c.runs : bible ? openRuns(bible.place) : [], ids: [c?.codes.size ? c.version() : bible?.bibles[0] || "prime"], editor }).open();
  } });
}
