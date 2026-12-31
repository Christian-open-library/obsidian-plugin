
// ---------------------------------------------------------------- highlighting verses, and writing a note on one
// Highlights are kept with this plugin's settings, by verse, so they show in every translation. A note on a verse is an
// ordinary note in the vault, one for each chapter.

const MARKS = [_t("Yellow"), _t("Green"), _t("Blue"), _t("Red"), _t("Orange"), _t("Underline")], MARK_ORDER = [1, 5, 2, 3, 4, 6]; // kept by number, so the order here never changes

// Keeps what is highlighted now, and shows it on every page that is open.
function redrawMarks(plugin) {
  plugin.keep();
  for (const { view } of plugin.app.workspace.getLeavesOfType(VIEW)) { for (const r of view?.readers?.() || []) if (r.place?.kind === "bible") r.copying.show(); view?.paint?.(); }
}
{
  const { show, trayButtons } = Copying.prototype;
  Object.assign(Copying.prototype, {
    show(only) {
      show.call(this, only);
      const marks = this.reader.view.plugin.data.marks || {};
      for (const x of only ? [only] : this.reader.sections) x.el.querySelectorAll(".lib-v, .lib-row").forEach((el) => {
        const m = marks[code(x.book, x.chapter, +el.dataset.v)];
        for (let i = 1; i <= MARKS.length; i++) el.classList.toggle(`lib-mk${i}`, m === i);
      });
    },
    trayButtons() {
      const [last, ...rest] = trayButtons.call(this).reverse();
      return [...rest.reverse(), iconButton("highlighter", _t("Highlight"), (e) => this.markMenu(e)), onPhone() ? "" : h("button.lib-btn", { type: "button", text: _t("Write a note"), onclick: () => this.writeNote().catch((err) => { console.error("Library: note", err); new Notice(_t("That note couldn't be opened.")); }) }), last];
    },
    markMenu(e) {
      const all = this.wholeCodes(), had = all.some((c) => this.reader.view.plugin.data.marks?.[c]);
      this.menu(e, [...MARK_ORDER.map((n) => [MARKS[n - 1], "highlighter", () => this.markVerses(all, n)]), ...(had ? [null, [_t("Take the highlight off"), "x", () => this.markVerses(all, 0)]] : [])]);
    },
    wholeCodes(runs) { return runs ? versesBetweenRuns(runs, this.prime) : [...this.codes].filter((c) => c % 1000); },
    markVerses(all, n) {
      const { plugin } = this.reader.view, m = (plugin.data.marks ??= {});
      for (const c of all) { if (n) m[c] = n; else { delete m[c]; delete plugin.data.wordMarks?.[c]; } }
      this.marked();
    },
    marked() { redrawMarks(this.reader.view.plugin); },
    // Only the words chosen, in the version they were chosen in: [version, from, to, colour], counted in letters from the start of the verse.
    markWords(c, n) {
      if (c.whole || c.id === "inter") return this.markVerses([...c.cut.keys()], n);
      const all = (this.reader.view.plugin.data.wordMarks ??= {}), id = bibleKey(c.id);
      for (const [k, [a, z]] of c.cut) {
        const kept = (all[k] || []).flatMap((x) => (x[0] !== id || x[2] <= a || x[1] >= z ? [x] : [...(x[1] < a ? [[id, x[1], a, x[3]]] : []), ...(x[2] > z ? [[id, z, x[2], x[3]]] : [])]));
        if (n) kept.push([id, a, z, n]);
        if (kept.length) all[k] = kept; else delete all[k];
      }
      this.marked();
    },
    hasMark(c) {
      const { marks = {}, wordMarks = {} } = this.reader.view.plugin.data;
      return c.cut ? [...c.cut].some(([k, [a, z]]) => marks[k] || (wordMarks[k] || []).some((x) => x[0] === bibleKey(c.id) && x[1] < z && x[2] > a)) : c.some((k) => marks[k]);
    },
    // In a book: the words' beginning and end are remembered, with a little of what stands before, and found again on the page.
    bookBlocks() {
      const { place, pageEl } = this.reader;
      return place?.kind === "live" ? [...pageEl.querySelectorAll(".lib-psg[data-ref]")].map((el) => [el, el.dataset.ref]) : place?.kind === "doc" ? [...pageEl.querySelectorAll(".lib-doc")].map((el) => [el, ""]) : [];
    },
    bookKey() { const p = this.reader.place; return p?.kind === "live" ? `w${p.work}` : p?.path || ""; },
    markQuote(n) {
      const s = winNow().getSelection(), r = s?.rangeCount ? s.getRangeAt(0) : null, all = (this.reader.view.plugin.data.bookMarks ??= {}), key = this.bookKey();
      if (!r || s.isCollapsed || !key) return;
      let list = all[key] || [];
      const gone = [], add = [], b = this.reader.place.kind === "live" ? this.reader.quoteFrom() : null;
      for (const [el, ref] of this.bookBlocks()) {
        if (!r.intersectsNode(el)) continue;
        const { text, nodes } = plainNodes(el), at = (box, off, last) => { let v = last ? 0 : text.length; for (const x of nodes) if (x.n === box) return x.at + off; else if (r.intersectsNode(x.n)) v = last ? Math.max(v, x.at + x.n.length) : Math.min(v, x.at); return v; };
        const a = at(r.startContainer, r.startOffset, false), z = at(r.endContainer, r.endOffset, true);
        if (z - a < 1 || !text.slice(a, z).trim()) continue;
        list = list.filter((x) => { const w = x[1] === ref && markSpan(text, x); const stays = !w || w[1] <= a || w[0] >= z; if (!stays) gone.push(x); return stays; });
        if (n) { const kept = [n, ref, text.slice(Math.max(0, a - 24), a), text.slice(a, Math.min(z, a + 60)), text.slice(Math.max(a, z - 40), z), z - a]; list.push(kept); add.push({ n, ref, kept, text: spaced(nodes, a, z), page: ref && ref === b?.ref ? b.page : el.dataset.page || "" }); }
      }
      if (list.length) all[key] = list; else delete all[key];
      this.marked();
      if (gone.length || add.length) this.reader.view.plugin.highlights?.book(key, null, gone, add);
    },
    quoteMarked() {
      const s = winNow().getSelection(), r = s?.rangeCount ? s.getRangeAt(0) : null, list = this.reader.view.plugin.data.bookMarks?.[this.bookKey()] || [];
      return !!r && list.some((x) => this.bookBlocks().some(([el, ref]) => { if (ref !== x[1] || !r.intersectsNode(el)) return false; const g = markRange(plainNodes(el), x); return g && r.compareBoundaryPoints(Range.END_TO_START, g) < 0 && r.compareBoundaryPoints(Range.START_TO_END, g) > 0; }));
    },
    // Everything highlighted by the word on this page: [colour, range]
    markedRanges() {
      const { reader } = this, { wordMarks = {}, bookMarks = {} } = reader.view.plugin.data, out = [];
      if (reader.place?.kind === "bible") for (const [k, list] of Object.entries(wordMarks)) {
        const p = uncode(+k), sec = reader.sections.find((s) => s.book === p.book && s.chapter === p.chapter);
        if (sec) for (const [id, a, z, n] of list) { const shown = reader.bibles.find((b) => bibleKey(b) === id); if (shown) out.push(...spanRanges(reader.versionNodes(sec, p.v, shown), a, z).map((r) => [n, r])); }
      } else { const list = bookMarks[this.bookKey()]; if (list?.length) for (const [el, ref] of this.bookBlocks()) { const mine = list.filter((x) => x[1] === ref); if (!mine.length) continue; const t = plainNodes(el); for (const x of mine) { const r = markRange(t, x); if (r) out.push([x[0], r]); } } }
      return out;
    },
    async writeNote(runs = this.runs, words = "") {
      const { app } = this.reader.view, { vault } = app, a = uncode(runs[0].lo), name = `${bookName(a.book)} ${a.chapter}`, at = runsText(runs), said = words ? `> ${escMd(words)}\n\n` : "";
      const folder = notesFolder(vault), own = noteNames(a.book, a.chapter).map((n) => app.metadataCache.getFirstLinkpathDest?.(n, "")).find((f) => f?.extension === "md" && !isPrivate(f.path)), path = own ? own.path : _t("{0}/Notes on {1}.md", folder, name); // also when it was moved
      if (isPrivate(path)) return;
      let file = vault.getAbstractFileByPath(path);
      if (!file && !vault.getAbstractFileByPath(folder)) await vault.createFolder(folder);
      if (!file) file = await vault.create(path, `---\nscripture: ${name}\n---\n\n## ${at}\n\n${said}`);
      else if (!new RegExp(`^## ${at.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "m").test(await vault.cachedRead(file))) await vault.append(file, `\n## ${at}\n\n${said}`);
      else if (said) await vault.process(file, (t) => { const at_ = new RegExp(`^## ${at.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[ \\t]*$`, "m").exec(t), from = at_ ? at_.index + at_[0].length : t.length, next = t.slice(from).search(/^#{1,2} /m), end = next < 0 ? t.length : from + next; return t.includes(said.trim()) ? t : `${t.slice(0, end).trimEnd()}\n\n${said}${next < 0 ? "" : `\n${t.slice(end)}`}`; });
      await app.workspace.openLinkText(`${path.replace(/\.md$/, "")}#${at.replace(/:/g, " ")}`, "", "split");
    },
  });
}
const versesBetweenRuns = (runs, prime) => runs.flatMap((r) => (r.lo === r.hi ? [r.lo] : versesBetween(prime || [], r.lo, r.hi))).filter((c) => c % 1000);
// The words of a passage of a book, without page numbers and buttons, and where each piece of them stands.
function plainNodes(el) {
  const nodes = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let text = "";
  for (let n; (n = w.nextNode()); ) if (!n.parentElement.closest(".lib-pn, button, .lib-more")) { nodes.push({ n, at: text.length }); text += n.data; }
  return { text, nodes };
}
// The same words with a space between two paragraphs, as they are read.
function spaced(nodes, a, z) {
  let out = "", was = null;
  for (const { n, at } of nodes) { const s = n.data.slice(Math.max(0, a - at), Math.max(0, z - at)); if (!s) continue; const box = n.parentElement.closest("p, li, h1, h2, h3, h4, h5, h6, blockquote, td, div"); out += (was && box !== was ? " " : "") + s; was = box; }
  return out;
}
function markSpan(text, [, , pre, head, tail, len]) {
  let a = text.indexOf(pre + head);
  if (a >= 0) a += pre.length; else if (head.length > 30) a = text.indexOf(head);
  if (a < 0) return null;
  const e = text.indexOf(tail, Math.max(a, a + len - tail.length - 4));
  return e < 0 || e + tail.length - a > len + 60 ? [a, a + head.length] : [a, e + tail.length];
}
function markRange({ text, nodes }, x) {
  const w = markSpan(text, x);
  if (!w) return null;
  const r = document.createRange(), a = nodes.findLast((n) => n.at <= w[0]), z = nodes.findLast((n) => n.at < w[1]);
  r.setStart(a.n, w[0] - a.at); r.setEnd(z.n, w[1] - z.at);
  return r;
}
function spanRanges(nodes, a, z) {
  const out = [];
  let at = 0;
  for (const n of nodes) { const s = Math.max(0, a - at), e = Math.min(n.length, z - at); if (e > s) { const r = document.createRange(); r.setStart(n, s); r.setEnd(n, e); out.push(r); } at += n.length; }
  return out;
}
{
  const { paint } = LibraryView.prototype;
  LibraryView.prototype.paint = function () {
    paint.call(this);
    const { win, all } = this.inWindow(), by = MARKS.map(() => []);
    if (!win?.CSS?.highlights) return;
    const { CSS, Highlight } = win;
    for (const r of all) for (const [n, range] of r.copying.markedRanges()) by[n - 1]?.push(range);
    by.forEach((l, i) => { const g = new Highlight(...l); g.priority = -1; CSS.highlights.set(`lib-mk${i + 1}`, g); }); // under the marks for a search or a word
  };
}
function setUpMarks(plugin) { for (const k of ["marks", "wordMarks", "bookMarks"]) plugin.data[k] = { ...plugin.data[k] }; }
