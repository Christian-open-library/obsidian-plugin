
// ---------------------------------------------------------------- the highlights, in a note of the reader's own
// The colours on the page are kept with this plugin's settings, which go when the plugin is removed. So every highlight is
// also a line in "My highlights", a note like any other: a heading for each book, and the words, where they stand and their
// colour under it. Only lines this plugin wrote, and that nobody has added to since, are changed or taken out again.

const HL_NAME = _t("My highlights"), HL_EN = ["yellow", "green", "blue", "red", "orange", "underlined"], HL_COLOURS = HL_EN.map((c) => _t(`colour|${c}`)), HL_ONE = [...new Set([...HL_COLOURS, ...HL_EN, ...HL_EN.map((c) => ES[`colour|${c}`])])].join("|");
const hlColour = (w) => [HL_COLOURS, HL_EN, HL_EN.map((c) => ES[`colour|${c}`])].reduce((n, l) => (n < 0 ? l.indexOf(w) : n), -1);
const HL_TOP = _t("What you highlight in the Library is kept here too. You can write in this note, and what you write stays.\n");
const HL_VERSE = new RegExp(`^- ([^“”]+) “(.*)” \\(([^()]*), (${HL_ONE})\\)((?: \\[\\[[^\\[\\]]*\\]\\])?)[ \\t]*$`), HL_WORDS = new RegExp(`^- “(.*)” \\((${HL_ONE})(?:, \\[[^\\[\\]]*\\]\\(obsidian:[^()\\s]*\\))?\\)[ \\t]*$`);
const oneLine = (s) => String(s ?? "").replace(/\s+/g, " ").trim(), noSpace = (s) => String(s ?? "").replace(/\s+/g, "");
const unEsc = (s) => s.replace(/\\([\\*_[\]<>`~$%=+#|.)-])/g, "$1");
const shorten = (s) => { const w = oneLine(s).split(" "); return w.length > LIVE_MAX.words ? `${w.slice(0, LIVE_MAX.words).join(" ")}…` : w.join(" "); };
const bookHead = (b) => `## ${b === 18 ? _t("Psalms") : bookName(b)}`, bookHeads = (b) => [bookHead(b), `## ${b === 18 ? _t("Psalms") : enName(b)}`, `## ${b === 18 ? "Salmos" : ES_BOOKS[b]}`];
// The folder for notes on the Bible: the reader's own for that, or one that says what it is.
const notesFolder = (vault) => EDITION.folders.find((f) => f.id === "study")?.folders.find((f) => f && vault.getAbstractFileByPath(f)) || bothWays("Bible notes").find((f) => vault.getAbstractFileByPath(f)) || _t("Bible notes");
// "Notes on Romans 8", and "Notas sobre Romanos 8" for a note made while the plugin was in Spanish.
const noteNames = (b, c) => [...new Set([_t("Notes on {0}", `${bookName(b)} ${c}`), `Notes on ${enName(b)} ${c}`, ...(LANG === "es" ? [`Notas sobre ${ES_BOOKS[b]} ${c}`] : [])])];
// The reader's note on a chapter, wherever they keep it: "Notes on Romans 8", or one they call "Romans 8".
function chapterNote(app, book, chapter) {
  const at = `${bookName(book)} ${chapter}`;
  for (const name of [...noteNames(book, chapter), at]) { const f = app.metadataCache.getFirstLinkpathDest?.(name, ""); if (f?.extension === "md" && f.basename === name && !isPrivate(f.path)) return f; }
  return null;
}
const chapterLink = (app, book, chapter) => { const f = chapterNote(app, book, chapter); return f ? `[[${f.basename}]]` : ""; };
// A writer's name as a link, so that everything saved from one writer is found together.
const authorLink = (name) => { const n = oneLine(String(name || "").replace(/[[\]|#^\\/:]/g, " ")); return !n || /^(anon|anonymous|unknown|various)\b/i.test(n) ? String(name || "") : `[[${n}]]`; };

// What a line says: the verses it is on, for a line on the Bible. mine: it is just as this plugin writes it.
function readMark(lines, i) {
  const line = lines[i], m = HL_VERSE.exec(line), at = m ? m[1] : /^- ([^“”]+) “/.exec(line)?.[1], r = at && parseRef(at);
  if (!r || r.bare || !r.from) return null;
  const alone = !/^[ \t]+\S/.test(lines[i + 1] || "");
  return { i, at, lo: code(r.book, r.chapter, r.from), hi: code(r.book, r.chapter, r.to || r.from), words: m ? m[2] : line, tag: m?.[3], colour: m ? hlColour(m[4]) + 1 : 0, mine: !!m && alone };
}
const markLines = (lines) => lines.map((l, i) => (l.startsWith("- ") ? readMark(lines, i) : null)).filter(Boolean);
const recolour = (line, n) => line.replace(new RegExp(`(” \\((?:[^()]*, )?)(${HL_ONE})(?=[,)])`), (_, a) => a + HL_COLOURS[n - 1]);
// Where a heading's part of the note begins and ends.
function partOf(lines, is) {
  const a = lines.findIndex((l) => /^## /.test(l) && is(l.trimEnd()));
  if (a < 0) return null;
  let z = a + 1; while (z < lines.length && !/^#{1,2} /.test(lines[z])) z++;
  return [a, z];
}
const bibleBook = (l) => (/^## /.test(l) ? BOOKS.findIndex((_, b) => bookHeads(b).includes(l.trimEnd())) : -1);
// A new line goes under its heading, before the first one that comes after it.
function putMark(lines, head, is, line, later) {
  let part = partOf(lines, is);
  if (!part) {
    const b = bibleBook(head); let at = lines.length;
    if (b >= 0) { // the books of the Bible in their order, before the other books
      const next = lines.findIndex((l) => bibleBook(l) > b), last = lines.findLastIndex((l) => bibleBook(l) >= 0), first = lines.findIndex((l) => /^## /.test(l));
      at = next >= 0 ? next : last >= 0 ? partOf(lines, (l) => bibleBook(l) === bibleBook(lines[last]))[1] : first >= 0 ? first : lines.length;
    }
    while (at > 0 && !lines[at - 1].trim()) { lines.splice(at - 1, 1); at--; }
    lines.splice(at, 0, ...(at ? [""] : []), head, "", ""); if (at + 3 >= lines.length) lines.length = at + (at ? 3 : 2) + 1;
    part = partOf(lines, is);
  }
  const [a, z] = part;
  let at = -1, end = a + 1;
  for (let i = a + 1; i < z; i++) { if (at < 0 && later(lines, i)) at = i; if (lines[i].trim()) end = i + 1; }
  if (at < 0) { at = end; if (at === a + 1) { if (lines[at] === undefined || lines[at].trim()) lines.splice(at, 0, ""); at++; } }
  lines.splice(at, 0, line);
  if (lines[at + 1] !== undefined && /^#{1,2} /.test(lines[at + 1])) lines.splice(at + 1, 0, "");
}
// A heading of ours with nothing left under it goes too.
function dropEmpty(lines, is) { const p = partOf(lines, is); if (p && !lines.slice(p[0] + 1, p[1]).some((l) => l.trim())) lines.splice(p[0], p[1] - p[0]); }
const asLines = (text) => text.replace(/\r\n/g, "\n").split("\n"), asNote = (lines, was) => { const t = `${lines.join("\n").trimEnd()}\n`; return /\r\n/.test(was) ? t.replace(/\n/g, "\r\n") : t; };

// verses: every verse to look at again. want: what is highlighted in them now, { lo, hi, at, words, n, line }.
function changeVerses(text, verses, want) {
  const lines = asLines(text), on = (m) => { for (let c = m.lo; c <= m.hi; c++) if (verses.has(c)) return true; return false; }, all = markLines(lines).filter(on), gone = new Set(), books = new Set();
  const left = [...want];
  for (const m of all) if (!m.mine) { // somebody wrote something here: the line stays, in the colour the words have now
    const words = noSpace(unEsc(m.words));
    for (const w of [...left]) if (w.lo >= m.lo && w.hi <= m.hi && words.includes(noSpace(w.words))) { if (w.lo === m.lo && w.hi === m.hi) lines[m.i] = recolour(lines[m.i], w.n); left.splice(left.indexOf(w), 1); }
  }
  for (const m of all) if (m.mine) {
    const w = left.find((x) => x.lo === m.lo && x.hi === m.hi && noSpace(x.words) === noSpace(unEsc(m.words))) || null;
    if (w) { lines[m.i] = w.line; left.splice(left.indexOf(w), 1); } else gone.add(m.i);
    books.add(uncode(m.lo).book);
  }
  const kept = lines.filter((_, i) => !gone.has(i));
  for (const w of left) { const own = bookHeads(uncode(w.lo).book), head = own[0]; putMark(kept, head, (l) => own.includes(l), w.line, (ls, i) => { const m = ls[i].startsWith("- ") && readMark(ls, i); return m && (m.lo > w.lo || (m.lo === w.lo && m.hi > w.hi)); }); }
  for (const b of books) dropEmpty(kept, (l) => bookHeads(b).includes(l));
  return asNote(kept, text);
}
// gone: highlights taken away, as they are kept (see markQuote). add: [{ n, words, line, ref }]. is: whether a heading is this book's.
function changeWords(text, head, is, gone, add) {
  const lines = asLines(text), left = [...add];
  const same = (words, x) => { const w = noSpace(unEsc(words)), a = noSpace(x[3]), z = noSpace(x[4]); return w.startsWith(a.slice(0, w.endsWith("…") ? w.length - 1 : undefined)) && (w.endsWith(z) || w.endsWith("…")); };
  for (const x of gone) {
    const p = partOf(lines, is); if (!p) break;
    for (let i = p[0] + 1; i < p[1]; i++) {
      const m = HL_WORDS.exec(lines[i]), at = m ? m[1] : /^- “(.*?)” \(/.exec(lines[i])?.[1];
      if (at === undefined || !same(at, x)) continue;
      const again = left.find((y) => noSpace(y.words) === noSpace(unEsc(at)));
      if (again) { lines[i] = recolour(lines[i], again.n); left.splice(left.indexOf(again), 1); } else if (m && !/^[ \t]+\S/.test(lines[i + 1] || "")) lines.splice(i, 1);
      break;
    }
  }
  for (const w of left) {
    const p = partOf(lines, is);
    if (p && lines.slice(p[0], p[1]).some((l) => { const at = /^- “(.*?)” \(/.exec(l)?.[1]; return at !== undefined && noSpace(unEsc(at)) === noSpace(w.words); })) continue; // there already
    putMark(lines, head, is, w.line, (ls, i) => { const r = w.ref && /^- .*\?ref=(P\d+)/.exec(ls[i])?.[1]; return !!r && r > w.ref; });
  }
  if (gone.length) dropEmpty(lines, is);
  return asNote(lines, text);
}

class HighlightNote {
  constructor(plugin) { this.plugin = plugin; this.app = plugin.app; this.queue = Promise.resolve(); this.know(); }
  get opts() { return (this.plugin.data.hlNote ??= {}); }
  get on() { return !this.opts.off; }
  get path() { const dir = notesFolder(this.app.vault); return `${this.opts.path || bothWays("My highlights").map((n) => `${dir}/${n}`).find((p) => this.app.vault.getAbstractFileByPath(`${p}.md`)) || `${dir}/${HL_NAME}`}.md`; }
  file() { const f = this.app.vault.getAbstractFileByPath(this.path); return f?.extension === "md" ? f : null; }
  know() { NOT_READ.clear(); NOT_READ.add(this.path); } // it isn't one of the reader's notes on a passage
  // One change after another, and a fault in one doesn't stop the next.
  then(f) { const p = this.queue.then(() => (this.on && !isPrivate(this.path) ? f() : null)); this.queue = p.catch((e) => { console.error("Library: highlights note", e); if (!this.said) { this.said = true; new Notice(_t("Your highlight is kept, but it couldn't be written to the note “My highlights”.")); } }); return this.queue; }
  async write(change) {
    const { vault } = this.app, { path } = this, file = this.file();
    if (file) return void (await vault.process(file, change));
    const text = change(HL_TOP);
    if (asLines(text).every((l) => !l.startsWith("- "))) return;
    const dir = path.split("/").slice(0, -1); for (let i = 1; i <= dir.length; i++) { const d = dir.slice(0, i).join("/"); if (!vault.getAbstractFileByPath(d)) await vault.createFolder(d); }
    await vault.create(path, text);
    this.opts.path = path.replace(/\.md$/, ""); this.know(); this.plugin.keep();
    new Notice(_t("Your highlights are now also in a note: {0}.", HL_NAME));
  }
  // The words of some verses in a Bible, or of a part of one verse.
  async words(id, lo, hi, cut) { return oneLine((await compose(this.plugin.lib, [id], [{ lo, hi }], { ...COPY_DEFAULTS, layout: "run", ref: "none", numbers: false }, cut))?.text); }
  tagOf(id, book) { return escMd(oneLine(copyTag(id, book).replace(/[()“”]/g, " "))); }
  verseLine(x, id) {
    const p = uncode(x.lo), link = chapterLink(this.app, p.book, p.chapter);
    return `- ${x.at} “${escMd(x.words)}” (${this.tagOf(id, p.book)}, ${HL_COLOURS[x.n - 1]})${link ? ` ${link}` : ""}`;
  }
  // What is highlighted in these verses: { want, lost }. lost: verses whose Bible isn't here, so their lines are left alone.
  async wanted(verses, id) {
    const { marks = {}, wordMarks = {} } = this.plugin.data, want = [], lost = new Set(), whole = BIBLE.has(id) && !BIBLE.get(id).orig && !isNet(id) ? id : BIBLES.find((b) => !b.orig && !b.net)?.id, list = [...verses].sort((a, b) => a - b);
    const put = async (lo, hi, n, id, cut) => {
      let words = ""; try { words = id && BIBLE.has(id) && !isNet(id) ? shorten(await this.words(id, lo, hi, cut)) : ""; } catch (e) { console.error("Library: words of a highlight", e); }
      if (!words) { for (let c = lo; c <= hi; c++) lost.add(c); return; }
      const a = uncode(lo), x = { lo, hi, n, words, at: refText({ book: a.book, chapter: a.chapter, from: a.v, to: hi % 1000 }) }; x.line = this.verseLine(x, id); want.push(x);
    };
    for (let i = 0; i < list.length;) {
      const n = marks[list[i]]; let j = i; if (!HL_COLOURS[n - 1]) { i++; continue; }
      while (list[j + 1] === list[j] + 1 && marks[list[j + 1]] === n) j++;
      await put(list[i], list[j], n, whole); i = j + 1;
    }
    for (const c of list) for (const [key, a, z, n] of [...(wordMarks[c] || [])].sort((x, y) => x[1] - y[1])) if (HL_COLOURS[n - 1]) await put(c, c, n, keyBible(key), new Map([[c, [a, z]]]));
    return { want: want.filter((x) => { for (let c = x.lo; c <= x.hi; c++) if (lost.has(c)) return false; return true; }).sort((a, b) => a.lo - b.lo), lost };
  }
  // Verses whose highlight changed, in the Bible that was open.
  verses(codes, id) { return this.then(async () => { const f = this.file(); if (!f) return this.everything(id); return this.renew(new Set(codes), id, await this.app.vault.read(f)); }); }
  async renew(verses, id, text) {
    for (const m of markLines(asLines(text))) { let hit = false; for (let c = m.lo; c <= m.hi; c++) hit ||= verses.has(c); if (hit && m.mine) for (let c = m.lo; c <= m.hi; c++) verses.add(c); }
    // The line before or after, when it has the same colour now: they become one.
    const { marks = {} } = this.plugin.data, touches = (m, c, on) => verses.has(c) && marks[c] === m.colour && marks[on] === m.colour && BIBLE.has(id) && m.tag === this.tagOf(id, uncode(c).book);
    const beside = markLines(asLines(text)).filter((m) => m.mine && !verses.has(m.lo) && (touches(m, m.lo - 1, m.lo) || touches(m, m.hi + 1, m.hi)));
    for (const m of beside) for (let c = m.lo; c <= m.hi; c++) verses.add(c);
    const { want, lost } = await this.wanted(verses, id); for (const c of lost) verses.delete(c);
    if (verses.size) await this.write((t) => changeVerses(t, verses, want));
  }
  // The heading of a book that is read here, and how it is known again.
  headOf(key) {
    const live = /^w(\d+)$/.exec(key), { lib, catalog } = this.plugin;
    if (live) { const b = catalog?.byId?.(+live[1]) || this.plugin.data.live?.books?.[live[1]]; return b?.title ? [`## ${escMd(oneLine([b.author, b.title].filter(Boolean).join(", ")))}`] : null; }
    const f = key[0] === "/" ? null : this.app.vault.getAbstractFileByPath(key);
    if (f) return [`## [[${this.app.metadataCache.fileToLinktext?.(f, this.path, true) || f.basename}]]`, (l) => { const m = /^## \[\[([^\]|#]+)/.exec(l); return !!m && this.app.metadataCache.getFirstLinkpathDest(m[1], this.path)?.path === key; }];
    if (key[0] !== "/" || !lib) return null;
    const d = lib.describe(key); return [`## ${escMd(oneLine([d.author, d.title].filter(Boolean).join(", ")))}`];
  }
  wordsLine(n, words, ref, page) { if (!/^P\d{6,14}$/.test(ref || "")) ref = ""; return `- “${escMd(words)}” (${HL_COLOURS[n - 1]}${ref ? `, [${page ? `p. ${escMd(oneLine(page))}` : _t("highlights|open")}](${liveLink(ref)})` : ""})`; }
  // Words highlighted in a book: gone, as they were kept; add: [{ n, text, ref, page }].
  book(key, head, gone, add) {
    return this.then(async () => {
      const [h, is = (l) => l === h] = head || this.headOf(key) || []; if (!h) return;
      const all = add.map((x) => { const words = shorten(x.text); return { n: x.n, words, ref: x.ref, line: this.wordsLine(x.n, words, x.ref, x.page) }; });
      if (!this.file()) { await this.everything(); gone = [...gone, ...add.map((x) => x.kept)]; } // the new one stands there by its beginning and end, and is written out in full
      await this.write((t) => changeWords(t, h, is, gone, all));
    });
  }
  // All of it, from what is highlighted: the first time, and when the note is gone or was switched off for a while.
  async everything(id = this.plugin.data.bibles?.find((b) => BIBLE.has(b) && !BIBLE.get(b).orig && !isNet(b))) { // in the Bible that is read
    const { marks = {}, wordMarks = {}, bookMarks = {} } = this.plugin.data, f = this.file(), text = f ? await this.app.vault.read(f) : HL_TOP, verses = new Set([...Object.keys(marks), ...Object.keys(wordMarks)].map(Number));
    for (const m of markLines(asLines(text))) for (let c = m.lo; c <= m.hi; c++) verses.add(c);
    const { want, lost } = await this.wanted(verses, id); for (const c of lost) verses.delete(c);
    const books = Object.entries(bookMarks).filter(([k]) => k[0] === "/" || /^w\d+$/.test(k) || sourceOf(k)).map(([k, list]) => {
      const head = this.headOf(k); if (!head) return null;
      const [h, is = (l) => l === h] = head;
      return [h, is, list.filter((x) => HL_COLOURS[x[0] - 1]).map(([n, ref, , a, z, len]) => { const words = oneLine(len <= a.length ? a.slice(0, len) : len <= a.length + z.length ? a + z.slice(a.length + z.length - len) : `${a.trimEnd()} … ${z.trimStart()}`); return { n, words, ref, line: this.wordsLine(n, words, ref) }; })];
    }).filter((x) => x?.[2].length);
    if (!want.length && !books.length) return;
    await this.write((t) => books.reduce((t, [h, is, add]) => changeWords(t, h, is, [], add), changeVerses(t, verses, want)));
  }
  // Once, for someone who highlighted before there was such a note.
  first() { if (this.opts.path || this.file() || !["marks", "wordMarks", "bookMarks"].some((k) => Object.keys(this.plugin.data[k] || {}).length)) return null; return this.then(() => (this.file() ? null : this.everything())); }
  async open() { if (!this.file()) await this.then(() => this.everything()); if (!this.file()) return void new Notice(_t("There is no note of your highlights yet.")); await this.app.workspace.openLinkText(this.path.replace(/\.md$/, ""), "", "tab"); }
}

{
  const { markVerses, markWords, writeNote } = Copying.prototype;
  Object.assign(Copying.prototype, {
    markVerses(all, n) { markVerses.call(this, all, n); this.reader.view.plugin.highlights?.verses(all, this.version()); },
    markWords(c, n) { markWords.call(this, c, n); if (!c.whole && c.id !== "inter") this.reader.view.plugin.highlights?.verses([...c.cut.keys()], this.version()); },
    // A new note on a chapter: the highlights in that chapter lead to it from now on.
    async writeNote(runs = this.runs, words = "") {
      const { plugin } = this.reader.view, p = uncode(runs[0].lo), had = chapterNote(plugin.app, p.book, p.chapter);
      await writeNote.call(this, runs, words);
      if (!had && plugin.highlights?.file()) { const { marks = {}, wordMarks = {} } = plugin.data, here = [...new Set([...Object.keys(marks), ...Object.keys(wordMarks)].map(Number))].filter((c) => Math.floor(c / 1000) === code(p.book, p.chapter, 0) / 1000); if (here.length) plugin.highlights.verses(here, this.version()); }
    },
  });
}
function setUpHighlights(plugin) {
  const own = (plugin.highlights = new HighlightNote(plugin));
  plugin.registerEvent(plugin.app.vault.on("rename", (f, was) => { const to = was === own.path ? f.path : own.path.startsWith(`${was}/`) ? f.path + own.path.slice(was.length) : ""; if (/\.md$/.test(to)) { own.opts.path = to.replace(/\.md$/, ""); own.know(); plugin.keep(); } }));
  plugin.addCommand({ id: "highlights", name: _t("Open my highlights"), callback: () => own.open().catch((e) => { console.error("Library: highlights", e); new Notice(_t("That note couldn't be opened.")); }) });
}
function highlightSettings(el, tab) {
  const own = tab.plugin.highlights;
  new Setting(el).setName(_t("Highlights in a note")).setDesc(_t("What you highlight is also written to “{0}”. It is a normal note and it stays when you remove this plugin.", own.path.replace(/\.md$/, "")))
    .addButton((b) => b.setButtonText(_t("Open")).onClick(() => own.open()))
    .addToggle((t) => t.setValue(own.on).onChange((v) => { if (v) delete own.opts.off; else own.opts.off = true; tab.plugin.keep(); if (v) own.then(() => own.everything()); }));
}
Object.assign(module.exports.test, { changeVerses, changeWords, HL_TOP });
