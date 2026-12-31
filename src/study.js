// ---------------------------------------------------------------- one word on every page, and layouts as small drawings
// A word clicked in one page is shown in all of them: the other Bibles, the Greek or Hebrew, and the word study beside them.
// view.word = { book, chapter, v, toks }: the word now chosen, by its place among the original words of its verse.

Object.assign(LibraryView.prototype, {
  fronts() { return this.panes.map((p) => p.cur).filter(Boolean); },
  wordPage() { return this.fronts().find((r) => r.place?.kind === "word") || null; },
  async shareWord(from, word) {
    this.word = word;
    for (const r of this.fronts()) if (r !== from && r.place?.kind === "bible") r.takeWord();
    const page = this.wordPage();
    if (!page || !word?.toks?.length || !word.v) return;
    const W = await this.lib.words(word.book), id = W.f[W.c[word.chapter - 1][word.v - 1][0][2 * word.toks[0]]]?.[2];
    if (this.word !== word || !id) return;
    if (page.place.id === id) return page.atUse?.();
    if (this.lib.lex?.[id] || (await this.lib.lexicon())[id]) await page.go({ kind: "word", id });
  },
  // The next or the last place that has the word now studied, shown in the Bible beside it.
  stepUse(d) { return this.wordPage()?.stepUse?.(d); },
  async goToUse(u) {
    const r = this.fronts().find((x) => x.place?.kind === "bible" && !x.link) || this.leader();
    if (!r || r.el.hidden) return this.go({ kind: "bible", book: u.book, chapter: u.chapter, from: u.v, to: u.v });
    const late = this.toUse, mine = (this.toUse = {}); // pressed again before the page was there: only the last one counts
    try {
      if (late || !r.sections.some((s) => s.book === u.book && s.chapter === u.chapter)) await r.go({ kind: "bible", book: u.book, chapter: u.chapter, from: 0, to: 0, at: u.v || 1 });
      const sec = r.sections.find((s) => s.book === u.book && s.chapter === u.chapter);
      if (!sec || this.toUse !== mine) return null;
      r.nearTo(sec, u.v);
      return await r.selectVerse(sec, u.v, "", [u.i], undefined, true);
    } finally { if (this.toUse === mine) this.toUse = null; }
  },

  // How wide each page is: two share the width by one number, three by two.
  spread() {
    const n = this.panes.length, a = this.opts.ratio || 0.5, [x, y] = this.opts.thirds || [0.36, 0.34], w = n === 3 ? [x, y, 1 - x - y] : n === 2 ? [a, 1 - a] : [1];
    this.panes.forEach((p, i) => { p.el.style.flexGrow = String((w[i] ?? 1) * 100); });
    this.panesEl.classList.toggle("lib-two", n > 1); this.panesEl.classList.toggle("lib-three", n > 2);
  },
  // The line between two pages, dragged to x (0 to 1 of the width).
  dragged2(grip, x) {
    const i = [...this.panesEl.querySelectorAll(":scope > .lib-grip-mid")].indexOf(grip), keep = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    if (this.panes.length < 3) { this.opts.ratio = keep(x, 0.25, 0.75); return; }
    const [a, b] = this.opts.thirds || [0.36, 0.34];
    this.opts.thirds = i === 0 ? [keep(x, 0.2, a + b - 0.2), a + b - keep(x, 0.2, a + b - 0.2)] : [a, keep(x, a + 0.2, 0.8) - a];
  },

  // The Bible, the same passage word by word, and the study of one word, all moving together.
  async studyLayout() {
    this.bibleOnly();
    const lead = this.panes[0].cur, p = strip(lead.place), at = lead.place.at || p.from || 1, wide = this.panesEl.clientWidth >= 860, own = this.opts.bibles;
    await lead.done;
    const inter = this.addPane(), r = inter.add({ bibles: ["inter"], link: true });
    r.link = true; inter.show(r);
    await r.go({ kind: "bible", book: p.book, chapter: p.chapter, from: 0, to: 0, ...(at > 1 ? { at } : null), bibles: ["inter"] }, { keep: true, followed: true });
    this.opts.bibles = own;
    const [W, lex] = await Promise.all([this.lib.words(p.book), this.lib.lexicon()]), verse = W.c[p.chapter - 1]?.[at - 1]?.[0] || [];
    const each = verse.flatMap((_, i) => (i % 2 ? [] : [[i / 2, W.f[verse[i]][2]]])).filter(([, id]) => lex[id]), pick = each.find(([, id]) => /noun/i.test(lex[id][3]) && lex[id][6] > 4) || each[0];
    if (pick) {
      const pane = wide ? this.addPane() : inter, w = pane.add({});
      pane.show(w);
      await w.go({ kind: "word", id: pick[1] }, { keep: true });
    }
    this.focusPane(this.panes[0]); this.drawLinks(); this.saveLayout();
    const sec = lead.sections[0];
    if (pick && sec && wide) await lead.selectVerse(sec, at, "", [pick[0]], undefined, true);
    lead.pageEl.focus({ preventScroll: true });
  },

  // ------------------------------------------------------------ the layouts, drawn small

  layoutMenu(e) {
    this.layEl?.remove();
    const { opts } = this, set = this.presets(), kept = opts.layouts || [], root = this.contentEl, here = this.leader()?.place || opts.last || { book: 42 };
    const kind = (t) => (t?.place?.kind === "bible" ? (t.bibles?.[0] === "inter" ? "inter" : (t.bibles || []).length > 1 ? "two" : "text") : { word: "word", define: "word", guide: "guide", library: "shelf", mine: "shelf", contents: "shelf" }[t?.place?.kind] || "book");
    const draw = (cols) => h("span.lib-lay-d", { "aria-hidden": "true" }, cols.map((k) => h("i", { "data-k": k })));
    const shut = () => { this.layEl?.remove(); this.layEl = null; off.abort(); }, off = new AbortController(), go = (run) => () => { shut(); Promise.resolve(run()).catch((err) => { console.error("Library: layout", err); new Notice(_t("That layout couldn't be opened.")); }); };
    const card = (name, cols, run) => h("button.lib-lay-c", { type: "button", onclick: go(run) }, draw(cols), h("span", { text: name }));
    const name = () => [...new Set(this.fronts().map((r) => r.title.split(":")[0]))].join(_t(" and "));
    const line = (text, ic, run) => h("button.lib-lay-l", { type: "button", onclick: go(run) }, icon(ic), h("span", { text }));
    this.layEl = h("div.lib-lay", { role: "dialog", "aria-label": _t("Layouts"), tabindex: "-1" },
      h("div.lib-lay-g", null,
        card(_t("Bible"), ["text"], set.bible), card(_t("study|Commentary"), ["text", "book"], set.commentary), card(_t("Passage guide"), ["text", "guide"], set.guide), card(_t("Two Bibles"), ["text", "text"], set.two),
        BIBLE.has("inter") ? card(_t("{0} study", origName(here.book)), ["text", "inter", "word"], set.study) : ""),
      kept.length ? h("p.lib-lay-h", { text: _t("Yours") }) : "",
      kept.length ? h("div.lib-lay-g", null, kept.map((x) => card(x.name, x.layout.panes.map((p) => kind(p.tabs[p.cur] || p.tabs[0])), () => this.setLayout(JSON.parse(JSON.stringify(x.layout)))))) : "",
      h("div.lib-lay-f", null,
        line(_t("Keep the pages open now"), "plus", () => { const x = { name: name(), layout: this.layoutNow() }; opts.layouts = [x, ...kept.filter((y) => y.name !== x.name)].slice(0, 8); this.plugin.keep(); new Notice(_t("Kept as “{0}”. It's under Layouts.", x.name)); }),
        line(_t("Close all tabs"), "copy-x", () => this.closeAll()),
        opts.closed ? line(_t("Bring back the closed tabs"), "undo-2", () => { const x = opts.closed; opts.closed = null; this.setLayout(x); }) : "",
        kept.length ? line(_t("Forget the kept ones"), "trash-2", () => { opts.layouts = []; this.plugin.keep(); }) : ""));
    root.append(this.layEl);
    const a = (e.currentTarget || e.target).getBoundingClientRect(), box = root.getBoundingClientRect(), b = this.layEl.getBoundingClientRect();
    this.layEl.style.left = `${Math.max(8, Math.min(a.left - box.left, box.width - b.width - 8))}px`;
    this.layEl.style.top = `${Math.max(8, Math.min(a.top - box.top - b.height - 6, box.height - b.height - 8))}px`;
    const doc = root.ownerDocument, on = (type, f) => doc.addEventListener(type, f, { capture: true, signal: off.signal });
    on("pointerdown", (x) => { if (!this.layEl?.contains(x.target)) shut(); });
    on("keydown", (x) => { if (x.key === "Escape") { x.preventDefault(); x.stopPropagation(); shut(); } });
    this.layEl.querySelector("button").focus({ preventScroll: true });
  },
});

const presetsBefore = LibraryView.prototype.presets;
LibraryView.prototype.presets = function () { return { ...presetsBefore.call(this), study: () => this.studyLayout() }; };

Object.assign(Reader.prototype, {
  // Shows the word chosen in another page, if its verse is on this one.
  async takeWord() {
    const w = this.view.word;
    this.sections.forEach((s) => s.el.querySelectorAll(".lib-on").forEach((x) => x.classList.remove("lib-on")));
    this.wordRanges = [];
    const sec = w?.toks?.length && this.sections.find((s) => s.book === w.book && s.chapter === w.chapter);
    if (!sec) return this.view.paint();
    this.nearTo(sec, w.v);
    return this.markAll(sec, w.v, w.toks);
  },
  // The same word in every version on the page.
  async markAll(sec, v, toks) {
    const run = (this.marking = (this.marking || 0) + 1), links = await Promise.all(this.bibles.map((id) => (v && !BIBLE.get(id)?.orig ? this.lib.linksAt(id, sec.book, sec.chapter, v) : [])));
    if (run !== this.marking || !sec.el.isConnected) return;
    const out = [];
    this.bibles.forEach((id, i) => { if (links[i]?.length) { this.markWord(sec, v, toks, links[i], id); out.push(...this.wordRanges); } });
    if (!out.length) this.markWord(sec, v, toks, [], this.bibles[0]);
    else { this.wordRanges = out; this.view.paint(); }
  },
  // Moves the page only when the verse isn't already in sight.
  nearTo(sec, v) {
    const el = sec.el.querySelector(`.lib-vn[data-v="${v}"], .lib-num[data-v="${v}"], .lib-row[data-v="${v}"]`);
    if (!el) return;
    const a = el.getBoundingClientRect(), box = this.pageEl.getBoundingClientRect();
    if (a.top < box.top + this.headOf(sec) + 4 || a.bottom > box.bottom - 70) { this.quiet = performance.now() + 400; this.scrollTo(sec, v, 0.3); }
  },
  // The next verse or the one before, into the next chapter when this one ends.
  async stepVerse(d) {
    const p = this.place, s = this.sel, prime = await this.lib.prime(), here = s ? { book: s.sec.book, chapter: s.sec.chapter, v: s.at || 1 } : { book: p.book, chapter: p.chapter, v: (p.at || p.from || 1) - (d > 0 ? 1 : 0) };
    let { book, chapter } = here, v = here.v + d;
    if (v < 1 || v > (prime[book]?.[chapter - 1]?.length || 0)) {
      const n = nextChapter(book, chapter, d);
      if (!n) return;
      ({ book, chapter } = n); v = d > 0 ? 1 : prime[book][chapter - 1].length;
    }
    if (!this.sections.some((x) => x.book === book && x.chapter === chapter)) await this.go({ kind: "bible", book, chapter, from: 0, to: 0, ...(v > 1 ? { at: v } : null) }, { keep: true });
    const sec = this.sections.find((x) => x.book === book && x.chapter === chapter);
    if (!sec) return;
    if (this.sel?.from === v && this.sel.sec === sec) return;
    this.nearTo(sec, v);
    this.trayEl.hidden = true;
    return this.selectVerse(sec, v, "", null, undefined, true);
  },
  onStudyKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return false;
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key], kind = this.place?.kind;
    if (step && this.view.wordPage() && (kind === "word" || (kind === "bible" && (this.sel?.toks || this.view.toUse)))) { this.view.stepUse(step); return true; }
    if (kind === "bible" && (e.key === "j" || e.key === "k")) { this.stepVerse(e.key === "j" ? 1 : -1); return true; }
    return false;
  },

  // ------------------------------------------------------------ in the word study

  // Which use this is, and the way to the next. found: every use, in Bible order. Returns the row of buttons.
  useSteps(found, list) {
    const uses = found.filter((u) => u.v), say = h("span.lib-step-n"), here = () => { const w = this.view.word; return w ? uses.findIndex((u) => u.book === w.book && u.chapter === w.chapter && u.v === w.v && w.toks?.includes(u.i)) : -1; };
    let i = here();
    const show = () => {
      say.textContent = i < 0 ? plural(uses.length, _t("plural|use")) : _t("{0} of {1}", nf.format(i + 1), nf.format(uses.length));
      const u = uses[i];
      this.pageEl.querySelectorAll(".lib-chart button").forEach((b) => b.classList.toggle("lib-now", !!u && +b.dataset.b === u.book));
      list().querySelectorAll(".lib-use").forEach((b) => b.classList.toggle("lib-now", !!u && b.dataset.at === `${u.book} ${u.chapter} ${u.v}`));
    };
    this.atUse = () => { i = here(); show(); };
    this.stepUse = (d) => {
      if (!uses.length) return null;
      if (i < 0) { const w = this.view.word || this.view.leader()?.place, c = w ? w.book * 1e6 + w.chapter * 1e3 + (w.v || w.at || 1) : 0, next = uses.findIndex((u) => u.book * 1e6 + u.chapter * 1e3 + u.v > c); i = d > 0 ? (next < 0 ? 0 : next) : (next < 0 ? uses.length : next) - 1; if (i < 0) i = uses.length - 1; } else i = (i + d + uses.length) % uses.length;
      show();
      return this.view.goToUse(uses[i]);
    };
    show();
    return h("div.lib-steps", null, iconButton("chevron-left", _t("The use before this one"), () => this.stepUse(-1)), say, iconButton("chevron-right", _t("The next use"), () => this.stepUse(1)));
  },
  // How often each book of that Testament has it. A click keeps the list to one book.
  useChart(found, id, pick) {
    const [a, z] = id[0] === "G" ? [39, 65] : [0, 38], n = new Map();
    for (const u of found) n.set(u.book, (n.get(u.book) || 0) + 1);
    const top = Math.max(1, ...n.values()), most = [...n].sort((x, y) => y[1] - x[1])[0];
    const bar = (b) => h("button", { type: "button", "data-b": b, disabled: !n.get(b), title: `${wholeBook(b)}: ${plural(n.get(b) || 0, _t("plural|use"))}`, "aria-pressed": "false", onclick: (e) => { const on = e.currentTarget.getAttribute("aria-pressed") !== "true"; this.pageEl.querySelectorAll(".lib-chart button").forEach((x) => x.setAttribute("aria-pressed", "false")); e.currentTarget.setAttribute("aria-pressed", String(on)); pick(on ? b : null); } }, h("i", { style: `height:${n.get(b) ? Math.max(4, (n.get(b) / top) * 100).toFixed(1) : 0}%` }));
    return h("div.lib-chart", null, h("h3.lib-h", { text: most ? _t("Most often in {0}", wholeBook(most[0])) : _t("Where it stands") }), h("div.lib-chart-b", null, Array.from({ length: z - a + 1 }, (_, i) => bar(a + i))), h("div.lib-chart-f", null, h("span", { text: bookName(a) }), h("span", { text: bookName(z) })));
  },
});
