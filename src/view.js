// ---------------------------------------------------------------- one tab: a Bible, a book, a word study

const GROUP = { bible: "bible", contents: "bible", doc: "doc", toc: "doc", find: "doc", pdf: "doc", word: "word", define: "word", library: "library", writers: "writers", open: "open", live: "live", livetoc: "live", livefind: "live", scan: "live", mine: "mine", guide: "guide" };
const TAB_ICON = { bible: "book-open", doc: "book", word: "languages", library: "library", writers: "feather", open: "landmark", live: "scroll-text", mine: "book-copy", guide: "compass" };
const isNT = (b) => b > 38;
const origName = (b) => (isNT(b) ? _t("Greek") : _t("Hebrew"));
const bare = (w) => w.replace(/[\s.,;·\u0387\u05be\u05c3]+$/, "");
const tagOf = (id, b) => (id === "orig" ? origName(b) : BIBLE.get(id).tag);

// The links to the Greek and Hebrew number the words of a verse by letters only; figures such as 3,000 are counted apart.
// Any alphabet will do. Chinese, Thai and their like are written without spaces, so there the system says where a word ends.
// The worker in match.js uses this too, so it leans on nothing outside itself.
function letterWords(text) {
  let k = 0, n = 0; const out = [];
  for (const m of text.matchAll(/\d[\d,]*|[\u0370-\u03ff\u1f00-\u1fff][\u0300-\u036f\u0370-\u03ff\u1f00-\u1fff\u2019\u02bc]*|[\u05d0-\u05ea][\u0591-\u05bd\u05bf-\u05c7\u05d0-\u05ea]*|\p{L}[\p{L}\p{M}]*/gu)) {
    if (/\d/.test(m[0])) out.push({ k: -1 - n++, s: m.index, e: m.index + m[0].length, w: m[0] });
    else if (/[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]/.test(m[0]) && typeof Intl.Segmenter === "function") for (const x of new Intl.Segmenter(undefined, { granularity: "word" }).segment(m[0])) out.push({ k: k++, s: m.index + x.index, e: m.index + x.index + x.segment.length, w: x.segment });
    else out.push({ k: k++, s: m.index, e: m.index + m[0].length, w: m[0] });
  }
  return out;
}
function nextChapter(b, c, d) {
  c += d;
  if (c < 1) return b > 0 ? { book: b - 1, chapter: BOOKS[b - 1][2] } : null;
  if (c > BOOKS[b][2]) return b < 65 ? { book: b + 1, chapter: 1 } : null;
  return { book: b, chapter: c };
}
// Lexicon entries carry only <b> and <i>.
const tongue = (lang) => (lang ? { lang, dir: /^(?:he|ar)$/.test(lang) ? "rtl" : "ltr" } : null); // a Bible in another language
function rich(text) {
  const out = [];
  let tag = null;
  for (const bit of text.split(/(<\/?[bi]>)/)) {
    if (/^<[bi]>$/.test(bit)) tag = bit[1];
    else if (/^<\//.test(bit)) tag = null;
    else if (bit) out.push(tag ? h(tag, { text: bit }) : bit);
  }
  return out;
}

// A footnote, with its *italics* and without its links.
function noteText(text) {
  return text.replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/\s+/g, " ").trim().split(/\*([^*]+)\*/).map((bit, i) => (i % 2 ? h("i", { text: bit }) : bit)).filter((x) => x !== "");
}

// Marks, in each English version after the first, the words the first one doesn't have at that place.
function markDiffs(sec) {
  const cols = sec.texts.flatMap((t, i) => (BIBLE.get(t.id).orig || BIBLE.get(t.id).lang || t.id === "vulgate" ? [] : [i])), out = (sec.diffs = []);
  const words = (p) => { const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT), all = []; for (let n; (n = w.nextNode()); ) for (const m of n.data.matchAll(/[\p{L}\p{N}]+(?:[’'][\p{L}]+)*/gu)) all.push({ n, s: m.index, e: m.index + m[0].length, k: m[0].toLowerCase().replace(/'/g, "’") }); return all; };
  for (const row of sec.el.querySelectorAll(".lib-row")) {
    if (row.dataset.v === "0") continue;
    const ps = [...row.children].slice(1), a = ps[cols[0]] && words(ps[cols[0]]);
    if (!a?.length) continue;
    for (const c of cols.slice(1)) {
      const b = words(ps[c]), W = a.length + 1, L = new Uint16Array(W * (b.length + 1));
      for (let i = b.length - 1; i >= 0; i--) for (let j = a.length - 1; j >= 0; j--) L[i * W + j] = b[i].k === a[j].k ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
      let run = null;
      for (let i = 0, j = 0; i < b.length; i++) {
        while (j < a.length && b[i].k !== a[j].k && L[i * W + j + 1] >= L[(i + 1) * W + j] && L[i * W + j + 1] > 0) j++;
        if (j < a.length && b[i].k === a[j].k) { j++; run = null; continue; }
        if (run && run.endContainer === b[i].n) run.setEnd(b[i].n, b[i].e); else { run = document.createRange(); run.setStart(b[i].n, b[i].s); run.setEnd(b[i].n, b[i].e); out.push(run); }
      }
    }
  }
}

// What a tab can show, and what draws it.
const SHOWS = { bible: "showBible", contents: "showContents", doc: "showDoc", toc: "showToc", find: "showFind", pdf: "showPdf", word: "showWord", define: "showDefine", library: "showLibrary", writers: "showWriters", live: "showLive", livetoc: "showLiveToc", livefind: "showLiveFind", scan: "showScan", mine: "showMine", guide: "showGuide" };

class Reader {
  constructor(pane, saved = {}) {
    this.pane = pane;
    this.view = pane.view;
    this.lib = this.view.lib;
    this.app = this.view.app;
    this.past = [];
    this.future = [];
    this.place = null;
    this.todo = saved.place || null; // opened the first time the tab is shown
    const want = saved.bibles || this.opts.bibles;
    this.bibles = want.filter((b) => BIBLE.has(b));
    if (!this.view.plugin.sawBibles && this.bibles.length < want.length) this.wished = want; // at the start, before one's own Bibles have been found
    if (!this.bibles.length) this.bibles = ["prime"];
    this.link = !!saved.link;
    this.sections = [];
    this.ranges = [];
    this.wordRanges = [];
    this.showing = 0;
    this.barEl = h("div.lib-bar");
    this.pageEl = h("div.lib-page", { tabindex: "0" });
    this.trayEl = h("section.lib-tray", { hidden: true });
    this.el = h("div.lib-reader", { hidden: true, role: "tabpanel" }, this.barEl, this.pageEl, this.trayEl);
    this.pageEl.addEventListener("scroll", () => this.onScroll(), { passive: true });
    // Keep the same words in view when the page changes width.
    new ResizeObserver(() => {
      const w = this.pageEl.clientWidth, a = this.anchor;
      if (w && this.width && w !== this.width && a) this.stay(a);
      if (w) this.width = w;
      if (w && !this.wasShown) this.pageEl.onscroll?.(); // back on the screen: what was waiting for that loads now
      this.wasShown = !!w;
    }).observe(this.pageEl);
    this.pageEl.addEventListener("wheel", (e) => { this.quiet = 0; if (e.deltaY < 0 && this.pageEl.scrollTop < 500) this.grow(-1); }, { passive: true });
    this.pageEl.addEventListener("click", (e) => this.onClick(e));
    this.pageEl.addEventListener("mouseover", (e) => { if (!this.copying.drag?.on) this.view.hover(e, this); });
    this.pageEl.addEventListener("mouseout", () => this.view.unhover());
    this.pageEl.addEventListener("keydown", (e) => {
      if (this.place?.kind === "word" && this.onStudyKey(e)) return e.preventDefault();
      if (e.metaKey || e.ctrlKey || e.altKey || GROUP[this.place?.kind] !== "bible") return;
      this.quiet = 0;
      if (this.onStudyKey(e)) return e.preventDefault();
      if (e.key === "ArrowRight") this.stepChapter(1);
      else if (e.key === "ArrowLeft") this.stepChapter(-1);
    });
    this.copying = new Copying(this);
  }
  get opts() { return this.view.opts; }
  get group() { return GROUP[(this.place || this.todo)?.kind] || "bible"; }
  get title() {
    return this.titleOf(this.place || this.todo);
  }
  titleOf(p) {
    if (!p) return _t("New tab");
    if (p.kind === "bible") return `${bookName(p.book)} ${p.chapter} ${this.bibles.map((b) => tagOf(b, p.book)).join(", ")}`;
    if (p.kind === "contents") return _t("Bible");
    if (p.kind === "word") { const x = this.lib.lex?.[p.id]; return x ? `${x[0]} ${x[1]}` : _t("Word study"); }
    if (p.kind === "define") return `“${p.term}”`;
    if (p.kind === "library" || p.kind === "open") return _t("view|Library");
    if (p.kind === "mine") return _t("My books");
    if (p.kind === "guide") return `${GUIDES[p.which]?.[1] || _t("Passage")}: ${refText({ book: p.book, chapter: p.chapter, from: p.from || 0, to: p.to || 0 })}`;
    if (p.kind === "writers") return _t("Writers on {0}", refText({ book: p.book, chapter: p.chapter, from: p.from || 0, to: p.to || 0 }));
    if (p.work) return this.liveName(p).title || _t("Book");
    return this.lib.describe(p.path).title;
  }
  saved() {
    const p = this.place || this.todo;
    if (!p) return null;
    const { hits, terms, chunk, ref, head, left, asked, ...place } = p; // search results are not kept between sessions
    if (left !== undefined) place.at = left;
    if (p.work) place.ref = ref; // a place in one of the open library's books is its passage
    return { place, bibles: this.wished || this.bibles, link: this.link || undefined };
  }

  go(place, how = {}) {
    if (place.kind === "open" || !Object.hasOwn(SHOWS, place.kind)) place = { kind: "library", q: place.q || "" }; // a tab from before the shelves, or from a later version
    if (place.bibles) { const known = place.bibles.filter((b) => BIBLE.has(b)); this.bibles = known.length ? known : ["prime"]; this.wished = null; this.opts.bibles = this.bibles; }
    if (!how.keep && this.place) { this.past.push(this.place); if (this.past.length > 60) this.past.shift(); this.future = []; }
    const { bibles, ...clean } = place;
    if (clean.kind === "doc" && clean.left !== undefined) { clean.at = clean.left; delete clean.left; } // come back to: where the reading had got to
    this.place = clean;
    this.todo = null;
    if (place.kind === "bible") this.opts.last = { kind: "bible", ...strip(place) };
    const id = ++this.showing, live = () => id === this.showing;
    this.trayEl.hidden = true;
    this.sel = null;
    this.copying.clear();
    this.sections = [];
    this.ranges = [];
    this.wordRanges = [];
    this.el.dataset.kind = this.group;
    this.view.hidePop();
    this.pageEl.onscroll = null;
    this.leaving();
    clearTimeout(this.settling);
    this.pane.drawStrip();
    this.view.markOpen();
    this.view.saveLayout();
    return (this.done = this[SHOWS[place.kind]](clean, live)
      .then(() => { if (live()) { this.view.paint(); if (place.kind === "bible" && !how.followed) this.view.moved(this, null, true); } })
      .catch((e) => { console.error("Library reader", e); if (live()) this.pageEl.replaceChildren(h("p.lib-empty", { text: _t("This couldn't be opened: {0}", e.message) })); }));
  }
  leaving() { this.owner?.unload(); this.owner = null; }
  back() { const p = this.past.pop(); if (p) { this.future.push(this.place); return this.go(p, { keep: true }); } }
  forward() { const p = this.future.pop(); if (p) { this.past.push(this.place); return this.go(p, { keep: true }); } }

  // ------------------------------------------------------------ toolbar

  nav() {
    const b = iconButton("chevron-left", _t("Back"), () => this.back()), f = iconButton("chevron-right", _t("Forward"), () => this.forward());
    b.disabled = !this.past.length; f.disabled = !this.future.length;
    return h("div.lib-nav", null, iconButton(onPhone() ? "menu" : "list", _t("Menu"), () => this.view.contentEl.classList.remove("lib-reading"), ".lib-only-narrow"), b, f);
  }
  // Everything that isn't needed on the page itself.
  moreTool(items = []) {
    return iconButton("ellipsis-vertical", _t("More"), (e) => {
      const list = (typeof items === "function" ? items() : items).filter((x) => x !== false);
      this.copying.menu(e, list.filter((x, i) => x || (i && list[i - 1] && i < list.length - 1)));
    }, ".lib-dots-btn");
  }
  nameOf(p) {
    if (p.kind === "bible") return refText({ book: p.book, chapter: p.chapter, from: p.from || (p.at > 1 ? p.at : 0), to: p.to || p.at || 0 });
    if (p.kind === "contents") return _t("Books of the Bible");
    if (p.kind === "toc") return _t("Contents of {0}", this.titleOf(p).split(" - ")[0]);
    if (p.kind === "livetoc") return _t("Contents of {0}", this.titleOf(p));
    if (p.kind === "scan") return _t("{0}: printed page", this.titleOf(p));
    if (p.kind === "pdf") return _t("{0}: page {1}", this.titleOf(p).split(" - ")[0], p.page || 1);
    if (p.kind === "find" || p.kind === "livefind") return _t("“{0}” in {1}", p.q, this.titleOf(p).split(" - ")[0]);
    return this.titleOf(p).split(" - ")[0] + (p.head ? `: ${p.head}` : "");
  }
  tool(ic, label, onclick, extra) { const b = h("button.lib-tool", { type: "button", onclick, ...extra }, icon(ic), h("span", { text: label })); b.row = [label, ic, onclick]; return b; }
  refBox(value, label, placeholder, onRef) {
    const box = h("input.lib-ref-box", { type: "text", spellcheck: "false", autocomplete: "off", "aria-label": label, placeholder });
    box.value = value;
    box.addEventListener("focus", () => box.select());
    box.addEventListener("keydown", async (e) => {
      if (e.key === "Escape") { box.value = value; this.pageEl.focus(); e.stopPropagation(); }
      if (e.key !== "Enter") return;
      const q = parseQuery(box.value);
      if (!q.ref) return void new Notice(_t("Type a passage, such as John 3:16."));
      await onRef(q);
      this.pageEl.focus();
    });
    return box;
  }
  atPassage(text) { if (this.boxEl.matches("button")) this.boxEl.firstChild.textContent = text; else this.boxEl.value = text; }
  // The version being read. A press opens the list: one choice, or several side by side.
  versionTool(p) {
    const on = this.bibles, name = h("summary.lib-ver", { "aria-label": _t("Bible version"), text: on.map((b) => tagOf(b, p.book)).join(", ") }), list = h("div.lib-vers"), box = h("details.lib-look.lib-versions", null, name, list);
    const fill = () => {
      const beside = this.beside || on.length > 1, many = h("input", { type: "checkbox", id: `lib-beside-${++uid}` });
      many.checked = beside;
      many.addEventListener("change", () => { this.beside = many.checked; if (!many.checked && on.length > 1) return this.go({ ...this.place, bibles: [on[0]] }, { keep: true }); fill(); });
      const row = (b) => h("button.lib-chip", { type: "button", "aria-pressed": String(on.includes(b.id)), "data-id": b.id, onclick: async () => {
        let next = !beside ? [b.id] : on.includes(b.id) ? on.filter((x) => x !== b.id) : [...on, b.id];
        if (!next.length) next = [b.id];
        await this.go({ ...this.place, bibles: next }, { keep: true });
        if (beside) this.verEl.open = true; // still choosing
      } }, h("span", { text: b.orig ? (b.id === "orig" ? origName(p.book) : b.name) : b.name.replace(/ \d{4}$/, "") }), icon(on.includes(b.id) ? "check" : "minus"));
      const spare = this.lib.toAdd(), keyed = onlineToAdd(this.view.plugin);
      list.replaceChildren(h("label.lib-beside", { for: many.id }, many, _t("Side by side")),
        beside && this.english().length > 1 && window.CSS?.highlights ? h("label.lib-diffs", null, (() => { const c = h("input", { type: "checkbox" }); c.checked = !!this.opts.diffs; c.addEventListener("change", () => { this.opts.diffs = c.checked; this.view.plugin.keep(); if (c.checked) for (const s of this.sections) markDiffs(s); this.view.paint(); }); return c; })(), _t("Underline the differences")) : "",
        h("div.lib-vers-l", null, BIBLES.map(row)),
        this.place?.kind === "bible" ? h("div.lib-vers-l", null, h("h3.lib-h", { text: _t("Add to this {0}", device()) }), spare.map(([id, t]) => h("button.lib-chip", { type: "button", "data-add": id, onclick: async () => { box.open = false; if (await getPacks(this.view.plugin, [id]) && this.place?.kind === "bible") this.go({ ...this.place, bibles: beside ? [...this.bibles, id] : [id] }, { keep: true }); } }, h("span", { text: t }), h("i", { text: megabytes([id]) }))),
          keyed.map((x) => h("button.lib-chip", { type: "button", "data-add": x.id, onclick: () => { box.open = false; new OnlineModal(this.view.plugin, this.lib.online.get(x.id), (id) => { if (this.place?.kind === "bible") this.go({ ...this.place, bibles: beside ? [...this.bibles, id] : [id] }, { keep: true }); }).open(); } }, h("span", { text: x.name }), h("i", { text: _t("needs a key") }))),
          h("button.lib-chip", { type: "button", "data-add": "service", onclick: () => { box.open = false; new ServiceModal(this.view.plugin, (id) => { if (this.place?.kind === "bible") this.go({ ...this.place, bibles: beside ? [...this.bibles, id] : [id] }, { keep: true }); }).open(); } }, h("span", { text: _t("Another Bible") }), h("i", { text: _t("from a service") })),
          h("button.lib-chip", { type: "button", "data-add": "file", onclick: () => { box.open = false; new OwnBibleModal(this.view.plugin, (id) => { if (this.place?.kind !== "bible" || !beside) return false; this.go({ ...this.place, bibles: [...this.bibles, id] }, { keep: true }); return true; }).open(); } }, h("span", { text: _t("Your own Bible") }), h("i", { text: _t("from a file") }))) : "");
    };
    box.addEventListener("toggle", () => { if (box.open) fill(); });
    fill();
    return box;
  }
  toggle(label, key, title) {
    const id = `lib-${key}-${++uid}`, box = h("input", { type: "checkbox", id });
    box.checked = !!this.opts[key];
    box.addEventListener("change", () => { this.opts[key] = box.checked; this.view.plugin.keep(); this.view.applyLook(); });
    return h("label", { for: id, title: title || label }, box, label);
  }

  // ------------------------------------------------------------ Scripture

  async showContents(place) {
    this.boxEl = this.refBox("", _t("Passage"), onPhone() ? _t("Passage, such as John 3:16") : _t("Type a passage, or choose a book"), (q) => this.go({ kind: "bible", ...strip(q.ref), bibles: q.bibles.length ? q.bibles : undefined }));
    this.barEl.replaceChildren(h("div.lib-bar1", null, this.nav(), this.boxEl));
    const wrap = h("div.lib-contents");
    const openBook = place.book ?? -1;
    for (const [label, a, b] of SECTIONS) {
      const list = h("div.lib-books");
      for (let i = a; i <= b; i++) {
        const nums = h("div.lib-chapters", { hidden: i !== openBook });
        const fill = () => { if (!nums.childElementCount) for (let c = 1; c <= BOOKS[i][2]; c++) nums.append(h("button", { type: "button", text: String(c), "aria-label": `${bookName(i)} ${c}`, onclick: () => this.go({ kind: "bible", book: i, chapter: c, from: 0, to: 0 }) })); };
        if (i === openBook) fill();
        const btn = h("button.lib-book", { type: "button", "aria-expanded": String(i === openBook), text: wholeBook(i), onclick: () => {
          if (oneChapter(i)) return this.go({ kind: "bible", book: i, chapter: 1, from: 0, to: 0 });
          const was = nums.hidden;
          wrap.querySelectorAll(".lib-chapters").forEach((x) => (x.hidden = true));
          wrap.querySelectorAll(".lib-book").forEach((x) => x.setAttribute("aria-expanded", "false"));
          fill(); nums.hidden = !was; btn.setAttribute("aria-expanded", String(was));
        } });
        list.append(btn, nums);
      }
      wrap.append(h("section", null, h("h3.lib-h", { text: label }), list));
    }
    this.pageEl.replaceChildren(wrap);
    this.pageEl.scrollTop = 0;
    wrap.querySelector('[aria-expanded="true"]')?.scrollIntoView({ block: "center" });
  }

  stepChapter(d) {
    const p = this.place, n = p && nextChapter(p.book, p.chapter, d);
    if (n) this.go({ kind: "bible", ...n, from: 0, to: 0 }, { keep: true });
  }

  async showBible(p, live) {
    this.bibleBar(p);
    const first = await this.section(p.book, p.chapter);
    if (!live()) return;
    this.sections = [first];
    this.flow = h("div.lib-flow", null, first.el);
    this.pageEl.replaceChildren(this.flow);
    this.quiet = performance.now() + 500; // our own scrolling is not the reader's
    this.pageEl.scrollTop = 0;
    if (p.from) {
      const from = this.standsAt(first, p.from); first.el.querySelectorAll("[data-v]").forEach((el) => { if (+el.dataset.v >= from && +el.dataset.v <= p.to) el.classList.add("lib-found"); });
      this.scrollTo(first, p.from, 0.16);
    } else if (p.at > 1) this.scrollTo(first, p.at, 0.02);
    await this.grow(1);
    this.lib.linkSoon(this.bibles);
    if (live() && p.from) this.scrollTo(first, p.from, 0.16); // a verse near the end needed the next chapter below it
  }
  // On a page of one Bible, the verse whose number is there: 11 for 12, where 11 and 12 stand together.
  standsAt(sec, v) { return sec.texts.length === 1 ? together(sec.texts[0].verses, v)[0] : v; }
  scrollTo(sec, v, share) {
    const near = Math.min(v, ...sec.texts.map((t) => together(t.verses, v)[0])); v = sec.texts.length > 1 && v - near > 3 ? v : near; // side by side too, unless they are many
    const el = sec.el.querySelector(`.lib-vn[data-v="${v}"], .lib-num[data-v="${v}"], .lib-row[data-v="${v}"]`), box = this.pageEl.getBoundingClientRect();
    if (el) this.pageEl.scrollTop += el.getBoundingClientRect().top - box.top - Math.max(box.height * share, this.headOf(sec) + 6);
  }
  // The names above side-by-side versions stay at the top of the page, so verses must stop below them.
  headOf(sec) { return sec?.el.querySelector(":scope > .lib-colhead")?.offsetHeight || 0; }

  // One chapter, ready to place on the page.
  async section(b, c) {
    const ids = this.bibles, orig = ids.some((i) => BIBLE.get(i).orig);
    const [detail, sets, words, ...texts] = await Promise.all([null, Promise.all(ids.map((i) => this.lib.setting(i, b, c))), orig ? this.lib.lexicon().catch(() => null).then(() => this.lib.words(b)) : null, ...ids.map((i) => (BIBLE.get(i).orig ? null : this.lib.bible(i)))]);
    const sec = { book: b, chapter: c, detail, sets, words, page: ids[0] === "prime" && detail ? detail : sets.find((x) => x?.notes.size || x?.verses.some((v) => v.xrefs.length)) || sets[0] };
    sec.texts = ids.map((id, i) => ({ id, verses: texts[i]?.[b]?.[c - 1] || [] }));
    if (ids.length > 1) sec.el = this.columns(sec, ids.includes("prime"));
    else sec.el = sets[0] ? this.typeset({ chapter: c, detail: sets[0], lang: this.lib.ownBible(ids[0]) ? BIBLE.get(ids[0]).lang || "" : BIBLE.get(ids[0])?.net ? this.lib.online.get(ids[0]).about.lang : BIBLE.get(ids[0]).lang || "en" }) : this.columns(sec, ids[0] === "prime");
    sec.el.dataset.b = b;
    sec.el.dataset.c = c;
    this.copying.show(sec);
    if (this.opts.diffs && this.english().length > 1) { markDiffs(sec); this.view.paint(); }
    return sec;
  }
  // The one whose words stand beside a reference.
  nearby() { return spanishBible(this.bibles) || this.english()[0] || "prime"; }
  english() { return this.bibles.filter((b) => !BIBLE.get(b).orig && !BIBLE.get(b).net && !BIBLE.get(b).lang && b !== "vulgate"); }
  // Reading runs on into the next chapter, or back into the one before.
  async grow(d) {
    const edge = this.sections[d > 0 ? this.sections.length - 1 : 0], n = edge && nextChapter(edge.book, edge.chapter, d), id = this.showing;
    if (!n || this.growing === id) return;
    this.growing = id;
    try {
      const s = await this.section(n.book, n.chapter), page = this.pageEl;
      if (id !== this.showing) return;
      const add = (el, top) => { const was = page.scrollHeight, y = page.scrollTop; top ? this.flow.prepend(el) : this.flow.append(el); if (top) page.scrollTop = y + page.scrollHeight - was; };
      add(s.el, d < 0);
      d > 0 ? this.sections.push(s) : this.sections.unshift(s);
      if (this.sections.length > 7) {
        const gone = d > 0 ? this.sections.shift() : this.sections.pop();
        const was = page.scrollHeight, y = page.scrollTop;
        gone.el.remove();
        if (d > 0) page.scrollTop = y - (was - page.scrollHeight);
      }
    } finally { if (this.growing === id) this.growing = 0; }
  }
  hold(el) { const r = el?.getBoundingClientRect(); this.anchor = el ? { el, dy: r.top - this.pageEl.getBoundingClientRect().top, high: r.height } : null; }
  // Back to where the page was held. Of a paragraph that began above the page, the same share of it stays above.
  stay(a) {
    if (!a?.el.isConnected) return;
    const r = a.el.getBoundingClientRect();
    this.quiet = performance.now() + 300;
    this.pageEl.scrollTop += r.top - this.pageEl.getBoundingClientRect().top - (a.dy < 0 && a.high ? (a.dy * r.height) / a.high : a.dy);
  }
  onScroll() {
    if (this.place?.kind === "doc" && !this.holding) {
      this.holding = true;
      requestAnimationFrame(() => { this.holding = false; const b = this.pageEl.getBoundingClientRect(); this.hold(this.el.ownerDocument.elementFromPoint(b.left + b.width / 2, b.top + 30)?.closest(".lib-doc p, .lib-doc li, .lib-doc :is(h1, h2, h3, h4)")); this.drawCrumb(); this.markPlace(); });
    }
    if (!["bible", "doc", "pdf"].includes(this.place?.kind) && !this.holding) {
      this.holding = true;
      requestAnimationFrame(() => { this.holding = false; const b = this.pageEl.getBoundingClientRect(), el = b.width && this.el.ownerDocument.elementFromPoint(b.left + b.width / 2, b.top + 30)?.closest("p, li, h1, h2, h3, h4, button, section"); if (b.width) this.hold(el && this.pageEl.contains(el) ? el : null); });
    }
    if (this.place?.kind !== "bible" || this.ticking) return;
    this.ticking = true;
    requestAnimationFrame(() => {
      this.ticking = false;
      if (this.place?.kind !== "bible" || !this.sections.length || this.el.hidden) return;
      const page = this.pageEl, y = page.scrollTop, up = y < (this.lastY || 0);
      this.lastY = y;
      if (page.scrollHeight - y - page.clientHeight < 1400) this.grow(1);
      const calm = performance.now() < this.quiet;
      if (!calm && up && y < 500) this.grow(-1);
      const edge = page.getBoundingClientRect().top + 14;
      const sec = this.sections.findLast((s) => s.el.getBoundingClientRect().top <= edge + 50) || this.sections[0], top = edge + this.headOf(sec);
      const nums = (sec.nums ??= [...sec.el.querySelectorAll(".lib-vn[data-v], .lib-num[data-v]")]);
      let a = 0, b = nums.length - 1;
      while (a < b) { const m = (a + b) >> 1; if (nums[m].getBoundingClientRect().bottom >= top) b = m; else a = m + 1; }
      this.hold(nums[a]);
      if (calm) return;
      const at = nums[a] ? +nums[a].dataset.v : 1, moved = sec.book !== this.place.book || sec.chapter !== this.place.chapter;
      if (!moved && at === this.place.at) return;
      this.place = moved ? { kind: "bible", book: sec.book, chapter: sec.chapter, from: 0, to: 0, at } : { ...this.place, from: 0, to: 0, at };
      this.opts.last = { kind: "bible", ...strip(this.place) };
      if (document.activeElement !== this.boxEl || onTouch()) this.atPassage(refText({ book: sec.book, chapter: sec.chapter, from: at, to: at }));
      if (moved) { this.pane.drawStrip(); this.drawTrail(); }
      this.view.moved(this);
    });
  }

  // One chapter set as in a printed Bible: paragraphs, poetry lines, headings.
  typeset({ chapter, detail, lang = "en" }) {
    const page = h("article.lib-chapter", lang ? { lang } : null);
    let block = null, line = null, verse = false, needBlock = true, needLine = false, lineCls = "", cont = false, red = false, added = false, notes = 0, letters = 0;
    const holder = () => {
      if (needBlock || !block) {
        block = h(verse ? "div.lib-stanza" : `p.lib-p${cont ? ".lib-cont" : ""}`);
        page.append(block);
        needBlock = false; line = null;
        if (verse) needLine = true;
      }
      if (verse && (needLine || !line)) { line = h(`div.lib-line${lineCls}`); block.append(line); needLine = false; }
      return verse ? line : block;
    };
    detail.verses.forEach((v, vi) => {
      if (v.heads.length) { for (const x of v.heads) page.append(h(x.kind === "head" ? "h3.lib-head" : `p.lib-${x.kind}`, { text: x.text })); needBlock = true; }
      const kind = { n: "note", s: "who", x: "xref" }, order = { n: -1, s: 50, x: 90 };
      const evs = [...(detail.events.get(v.v) || []).map((e, i) => ({ ...e, o: i })), ...v.marks.map((m, i) => ({ n: m.n, k: kind[m.kind], val: m.val, o: order[m.kind] + (m.kind === "n" ? 0 : i) }))].sort((a, b) => a.n - b.n || a.o - b.o);
      let i = 0, n = 0, buf = "", numbered = false, held = [];
      const flush = () => {
        if (!buf) return;
        const to = holder();
        if (!numbered) {
          to.append(vi === 0 && v.v < 3 ? h("b.lib-num", { "data-v": v.v, "aria-label": _t("Chapter {0}", chapter), text: String(chapter) }) : h("sup.lib-vn", { "data-v": v.v, text: verseNumbers(v.v, v.to) }), vi === 0 && v.v < 3 && v.to > v.v ? h("sup.lib-vn", { "data-v": v.v, text: verseNumbers(v.v, v.to) }) : "", ...held);
          numbered = true;
        }
        to.append(h(`span.lib-v${red ? ".lib-woc" : ""}${added ? ".lib-added" : ""}`, { "data-v": v.v, text: buf }));
        buf = "";
      };
      const sup = (el) => { if (numbered) holder().append(el); else held.push(el); };
      const apply = (e) => {
        flush();
        if (e.k === "P" || e.k === "S") { verse = false; needBlock = true; cont = e.k === "S"; }
        else if (e.k === "G") { verse = true; needBlock = true; }
        else if ("LIJD".includes(e.k)) { if (!verse) { verse = true; needBlock = true; } needLine = true; lineCls = { L: "", I: ".lib-in1", J: ".lib-in2", D: ".lib-declares" }[e.k]; }
        else if (e.k === "C") red = true;
        else if (e.k === "c") red = false;
        else if (e.k === "A") added = true;
        else if (e.k === "a") added = false;
        else if (e.k === "E") needBlock = true;
        else if (e.k === "head" || e.k === "sub") { page.append(h(e.k === "head" ? "h3.lib-head" : "p.lib-sub", { text: e.val })); needBlock = true; }
        else if (e.k === "who") { page.append(h("p.lib-who", { text: e.val })); needBlock = true; }
        else if (e.k === "note") sup(h("sup.lib-fn", { "data-v": v.v, "data-n": e.val, text: String(++notes) }));
        else if (e.k === "xref" && v.xrefs.some((x) => x.mark === e.val)) sup(h("sup.lib-xr", { "data-v": v.v, "data-x": e.val, text: String.fromCharCode(97 + (letters++ % 26)) }));
      };
      for (const ch of v.text) {
        if (ch === " ") { while (i < evs.length && evs[i].k === "note" && evs[i].n <= n) apply(evs[i++]); }
        else { while (i < evs.length && evs[i].n <= n && !(evs[i].k === "note" && ".,;:?!’”)".includes(ch))) apply(evs[i++]); n++; } // a footnote number follows the punctuation
        buf += ch;
      }
      flush();
      while (i < evs.length) apply(evs[i++]);
      const last = verse ? line : block;
      if (last) last.append(" ");
    });
    return page;
  }

  // Versions side by side, verse by verse. Greek and Hebrew can be plain text or word by word.
  columns(sec, withHeads) {
    const { book, chapter, detail, words, texts } = sec, he = !isNT(book), W = words?.c[chapter - 1] || [];
    const max = Math.max(1, W.length, ...texts.map((c) => c.verses.length)), n = texts.length;
    const grid = h(`article.lib-cols${texts.some((c) => c.id === "inter") ? ".lib-wide" : ""}`, { style: `--n:${n}` });
    if (n > 1) grid.append(h("div.lib-colhead", null, h("span"), texts.map((c) => h("span", { text: c.id === "orig" ? origName(book) : BIBLE.get(c.id).name }))));
    grid.append(h("h2.lib-chap", { text: `${bookName(book)} ${chapter}` }));
    const heads = withHeads && detail ? detail : sec.sets.find((x) => x?.verses.some((y) => y.heads.some((z) => z.kind === "head")));
    const cell = (id, toks) => {
      const el = h(`p.lib-orig${id === "inter" ? ".lib-inter" : ""}`, { lang: he ? "he" : "el", dir: he ? "rtl" : "ltr" });
      for (let i = 0; i < (toks || []).length / 2; i++) {
        const f = words.f[toks[2 * i]], g = words.g[toks[2 * i + 1]];
        if (id === "inter") el.append(interWord(i, f, g, words.p[f[3]], this.lib.lex?.[f[2]], he));
        else el.append(h("span.lib-ow", { "data-i": i, text: f[0] }), f[0].endsWith("\u05be") ? "" : " ");
      }
      return el;
    };
    const title = words?.z?.[chapter], subs = texts.map((c, i) => (withHeads && c.id === "prime" && detail ? detail : sec.sets[i])?.verses[0]?.heads.filter((x) => x.kind === "sub").map((x) => x.text).join(" ") || ""), titled = title || (!detail && subs.some(Boolean));
    if (titled) grid.append(h("div.lib-row", { "data-v": 0 }, h("span.lib-vn"), texts.map((c, i) => (BIBLE.get(c.id).orig ? cell(c.id, title) : h("p.lib-sub", { text: subs[i] })))));
    for (let v = 1; v <= max; v++) {
      if (heads) for (const x of heads.verses.find((d) => d.v === v)?.heads || []) if (!(titled && x.kind === "sub")) grid.append(h(x.kind === "head" ? "h3.lib-head" : `p.lib-${x.kind}`, { text: x.text }));
      grid.append(h("div.lib-row", { "data-v": v }, h("span.lib-vn", { "data-v": v, text: String(v) }),
        texts.map((c) => (BIBLE.get(c.id).orig ? cell(c.id, W[v - 1]?.[0]) : h("p", { ...(c.verses.length ? tongue(BIBLE.get(c.id).lang) : null), "data-tag": n > 1 && together(c.verses, v)[0] === v ? BIBLE.get(c.id).tag : null, "data-with": together(c.verses, v)[0] === v && together(c.verses, v)[1] > v ? verseNumbers(...together(c.verses, v)) : null, text: c.verses[v - 1] || (v === 1 && !c.verses.length ? _t("This Bible doesn't have {0} {1}.", bookName(book), chapter) : "") })))));
    }
    return grid;
  }

  // ------------------------------------------------------------ clicking a verse or a word

  async onClick(e) {
    const ref = e.target.closest(".lib-ref");
    if (ref) return void this.view.go({ kind: "bible", ...refOf(ref) }, { newTab: Keymap.isModEvent(e) });
    const inner = e.target.closest("a.internal-link");
    if (inner) { e.preventDefault(); return void this.view.openLink(inner.dataset.href || inner.getAttribute("href") || inner.textContent, this.place.path, Keymap.isModEvent(e), inner.textContent); }
    if (this.copying.dragged) { this.copying.dragged = false; return; }
    if (e.target.closest(".lib-xr, .lib-fn")) return void this.view.hover(e, this, true);
    const note = e.target.closest("a.footnote-link");
    if (note) { e.preventDefault(); return void (note.matches(".footnote-backref") ? noteOf(note)?.scrollIntoView({ block: "center" }) : this.view.hover(e, this, true)); }
    const art = e.target.closest("[data-c]"), el = e.target.closest("[data-v]"), sec = art && this.sections.find((s) => s.el === art);
    if (!sec || String(winNow().getSelection())) return;
    const gap = !el && e.target.closest(".lib-p, .lib-stanza") ? this.copying.verseNear(e.clientX, e.clientY, 9) : null; // between two lines
    if (!el && gap?.sec !== sec) return;
    const v = el ? +el.dataset.v : gap.v, tok = e.target.closest("[data-i]");
    let toks = tok ? [+tok.dataset.i] : null;
    if (onTouch()) this.tapped = tok ? "" : wordHere(e);
    const how = !v ? "" : e.shiftKey ? "run" : Keymap.isModEvent(e) ? "add" : "";
    if (!toks && !how) toks = await this.toksAt(e, sec, v);
    this.selectVerse(sec, v, how, how ? null : toks, this.copying.versionAt(e.target));
  }
  // The Greek or Hebrew words behind the English one under the pointer.
  async toksAt(e, sec, v, id = this.copying.versionAt(e.target) || this.bibles[0]) {
    const k = this.wordAt(e, sec, v, id);
    if (k === null) return null;
    const l = await this.lib.linksAt(id, sec.book, sec.chapter, v);
    this.coming = l.length ? null : await this.lib.wordsComing(id).then((x) => x && { ...x, k, id, sec, v }); // its links are made now, if they weren't yet
    return [...new Set(l.flatMap((x, i) => (i % 2 === 0 && x === k ? [l[i + 1]] : [])))];
  }
  // One version's words for a verse, piece by piece as they stand on the page.
  versionNodes(sec, v, id) {
    const out = [], col = this.bibles.indexOf(id), els = sec.el.matches(".lib-chapter") ? sec.el.querySelectorAll(`.lib-v[data-v="${v}"]`) : [...sec.el.querySelectorAll(`.lib-row[data-v="${v}"]`)].map((r) => r.children[col + 1]).filter(Boolean);
    for (const el of els) { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode()); ) out.push(n); }
    return out;
  }
  // Its words, numbered as the word links number them: { n, s, e, k, at } with at counted from the start of the verse.
  versionWords(sec, v, id) {
    const out = [];
    let k = 0, n0 = 0;
    for (const n of this.versionNodes(sec, v, id)) { const l = letterWords(n.data); for (const w of l) out.push({ n, s: w.s, e: w.e, k: w.k < 0 ? -1 : k + w.k, at: n0 + w.s }); k += l.filter((w) => w.k >= 0).length; n0 += n.length; }
    return out;
  }
  wordAt(e, sec, v, id) {
    const r = winNow().document.caretRangeFromPoint?.(e.clientX, e.clientY), w = r && this.versionWords(sec, v, id).find((x) => x.n === r.startContainer && x.s <= r.startOffset && r.startOffset <= x.e);
    return w && w.k >= 0 ? w.k : null;
  }
  markWord(sec, v, toks, links, id) {
    sec.el.querySelectorAll(".lib-on").forEach((x) => x.classList.remove("lib-on"));
    this.wordRanges = [];
    if (toks?.length) {
      const ks = new Set(links.flatMap((x, i) => (i % 2 === 1 && toks.includes(x) ? [links[i - 1]] : [])));
      for (const w of this.versionWords(sec, v, id)) if (ks.has(w.k)) { const r = document.createRange(); r.setStart(w.n, w.s); r.setEnd(w.n, w.e); this.wordRanges.push(r); }
      for (const i of toks) sec.el.querySelectorAll(`.lib-row[data-v="${v}"] [data-i="${i}"]`).forEach((x) => x.classList.add("lib-on"));
    }
    this.view.paint();
  }
  // how: "" this verse alone, "run" through to this verse, "add" this verse as well (or not, if it was chosen)
  // quiet: chosen by dragging, so the small bar comes up and the details under the page stay away
  selectVerse(sec, v, how, toks, id, quiet) {
    const s = this.sel;
    if (!how && s && s.sec === sec && s.from === v && this.copying.codes.size === this.copying.with(code(sec.book, sec.chapter, v)).length && s.to === s.from + this.copying.codes.size - 1 && String(s.toks || "") === String(toks || "")) return this.closeTray();
    const part = this.copying.pick(sec, v, how, id);
    if (!part) return this.closeTray();
    this.sel = { ...part, toks: toks?.length ? toks : null, at: v, id: id || this.bibles[0] };
    if (this.place.kind === "bible") {
      const here = { book: sec.book, chapter: sec.chapter, from: v || 1, to: v || 1 }, moved = sec.book !== this.place.book || sec.chapter !== this.place.chapter;
      this.place = { kind: "bible", ...here, from: 0, to: 0, at: here.from };
      this.opts.last = { kind: "bible", ...strip(this.place) };
      this.atPassage(refText(here));
      if (moved) { this.pane.drawStrip(); this.drawTrail(); }
      this.view.moved(this, here, true);
    }
    if (toks?.length && this.view.wordPage()) quiet = true; // the word study beside it says all that and more
    this.view.shareWord(this, toks?.length && !how ? { book: sec.book, chapter: sec.chapter, v, toks } : null).catch((e) => console.error("Library: word", e));
    if (quiet) { this.trayEl.hidden = true; return this.markAll(sec, v, this.sel.toks); }
    return (this.trayDone = this.showTray(this.sel));
  }
  closeTray() {
    this.sel = null; this.trayEl.hidden = true; this.wordRanges = []; this.copying.clear();
    this.pageEl.querySelectorAll(".lib-sel, .lib-on").forEach((el) => el.classList.remove("lib-sel", "lib-on"));
    this.view.paint();
  }

  async showTray(s) {
    const { sec } = s, r = { book: sec.book, chapter: sec.chapter, from: s.from, to: s.to }, lib = this.lib;
    const [prime, W, lex] = await Promise.all([lib.prime(), s.toks ? lib.words(sec.book) : null, s.toks ? lib.lexicon() : null]);
    if (this.sel !== s) return;
    const near = await lib.bible(this.nearby()).catch(() => prime); if (this.sel !== s) return;
    const lo = code(r.book, r.chapter, r.from), hi = code(r.book, r.chapter, r.to);
    const single = this.copying.codes.size <= r.to - r.from + 1; // one passage inside one chapter
    let cites = 0;
    if (r.from && single) for (const rec of lib.recs.values()) if (hasRange(rec.r, lo, hi)) cites++;
    const mine = this.sections.flatMap((x) => (x.page?.verses || []).filter((v) => this.copying.has(x, v.v)).map((v) => ({ ...v, from: x.page.notes }))), own = joinRefs(mine.flatMap((v) => v.xrefs)).slice(0, 80);
    const refs = own.length || !r.from || !single || r.to - r.from > 9 ? own : (await Promise.all(Array.from({ length: r.to - r.from + 1 }, (_, i) => lib.crossRefs(r.book, r.chapter, r.from + i)))).flat().filter((x, i, all) => all.findIndex((y) => refText(y) === refText(x)) === i).slice(0, 40);
    if (this.sel !== s) return;
    const notes = mine.flatMap((v) => v.marks.filter((m) => m.kind === "n").map((m) => v.from.get(m.val))).filter(Boolean);
    const vs = s.toks && (r.from ? W.c[r.chapter - 1][r.from - 1] : [W.z[r.chapter], []]);
    await this.markAll(sec, s.from, s.toks);
    if (this.sel !== s) return;
    const helps = [], cards = (s.toks || []).map((i) => {
      const f = W.f[vs[0][2 * i]], g = W.g[vs[0][2 * i + 1]], x = lex[f[2]];
      if (!x) return h("div.lib-card", null, h("p.lib-card-w", null, h("b", { lang: isNT(r.book) ? "el" : "he", text: bare(f[0]) }), h("i", { text: f[1] }), h("span", { text: g })));
      const uses = x[6], def = x[4].replace(/<\/?[bi]>/g, "").replace(/\s+/g, " "), mine = h("div");
      helps.push(ownShort(this.view.plugin, f[2], x, (path, at) => this.view.go({ kind: "doc", path, at })).then((l) => mine.replaceWith(...l), (e) => console.error("Library: own dictionaries", e)));
      return h("div.lib-card", null,
        h("p.lib-card-w", null, h("b", { lang: isNT(r.book) ? "el" : "he", text: bare(f[0]) }), h("i", { text: f[1] }), h("span", { text: g })),
        h("p.lib-card-m", { text: _parse(W.p[f[3]] || "") }),
        h("p.lib-card-d", null, _t("From "), h("b", { lang: isNT(r.book) ? "el" : "he", text: x[0] }), h("i", { text: ` ${x[1]}` }), `, “${x[2]}”`, def && def.length < 240 && def !== x[2] ? `: ${def}` : ""), mine,
        h("button.lib-btn", { type: "button", onclick: () => this.view.go({ kind: "word", id: f[2] }) }, uses > 1 ? _t("Word study: all {0} uses", nf.format(uses)) : _t("Word study: used only here")));
    });
    // The word pressed has nothing behind it yet. It is shown as soon as it does, if the same verse is still open.
    const soon = this.coming; this.coming = null;
    if (soon && !s.toks && soon.sec === sec && soon.v === s.at) {
      const line = h("div.lib-card", null, h("p.lib-card-m.lib-soon", { role: "status", text: soon.text })); cards.push(line);
      soon.then.then(async () => { if (this.sel !== s) return; const l = await this.lib.linksAt(soon.id, sec.book, sec.chapter, soon.v), t = [...new Set(l.flatMap((x, i) => (i % 2 === 0 && x === soon.k ? [l[i + 1]] : [])))]; if (this.sel !== s) return; if (t.length) this.selectVerse(sec, soon.v, "", t, soon.id); else line.remove(); }).catch((e) => console.error("Library: word", e));
    }
    if (helps.length) { await Promise.race([Promise.all(helps), new Promise((r) => setTimeout(r, 200))]); if (this.sel !== s) return; } // the owner's own dictionaries, there at once when they were read before
    this.trayEl.replaceChildren(
      h("div.lib-tray-top", null, h("b", { text: r.from ? this.copying.label : _t("{0} {1}, title", bookName(r.book), r.chapter) }),
        r.from ? h("button.lib-btn.lib-main", { type: "button", text: _t("Passage guide"), onclick: () => this.view.guide("passage", this.guideRef()) }) : "",
        r.from && single && cites ? h("button.lib-btn", { type: "button", onclick: () => { this.view.showSide(); this.view.setQuery(refText(r).replace("–", "-")); } }, _t("In {0}: {1}", EDITION.mine, nf.format(cites))) : "",
        r.from ? this.copying.trayButtons() : "", iconButton("x", _t("Close"), () => this.closeTray())),
      h("div.lib-tray-body", null, r.from ? this.commentators(r) : "", cards,
        notes.length ? h("div.lib-notes", null, h("h3.lib-h", { text: notes.length > 1 ? _t("Footnotes") : _t("Footnote") }), notes.map((n) => h("p", null, noteText(n)))) : "",
        r.from && refs.length ? h("div.lib-xrefs", null, h("h3.lib-h", { text: _t("Cross-references") }), refs.map((x) => this.view.refRow(x, near, prime))) : ""));
    this.trayEl.hidden = false; if (onTouch()) this.copying.hideBar(); // one thing at the foot at a time
    const chosen = [...sec.el.querySelectorAll(`.lib-sel[data-v="${s.at}"]`)], box = this.pageEl.getBoundingClientRect(), head = this.headOf(sec), top = box.top + head + 6;
    this.quiet = performance.now() + 300;
    if (!chosen.length) return;
    const first = chosen[0].getBoundingClientRect().top, down = Math.max(0, chosen[chosen.length - 1].getBoundingClientRect().bottom + 24 - box.bottom);
    if (first >= top) this.pageEl.scrollTop += Math.min(down, first - top); // clear of the details below, never under the names above
    else if (head) this.pageEl.scrollTop += Math.max(first - top, -head - 6);
  }

  // Who comments on the verse chosen, by name. Each opens the book there.
  commentators(ref) {
    const seen = new Set(), short = (a) => a.replace(/ *\([^)]*\)/g, "").replace(/^Carl Friedrich Keil and Franz Delitzsch$/, _t("Keil and Delitzsch")), list = this.view.shelfOn(ref).filter((x) => x.shelf !== "Sermons" && !/^Anon/.test(x.author) && !seen.has(x.author) && seen.add(x.author));
    if (!list.length) return "";
    const near = this.lib.onChapter(ref.book, ref.chapter), all = near.notes.length + near.books.length + this.view.shelfOn(ref).length; // what the page it opens lists, two books by one writer too
    return h("div.lib-by", null, h("h3.lib-h", { text: _t("Commentaries") }), h("p", null, list.slice(0, 7).map((x) => h("button.lib-by-n", { type: "button", title: x.title, text: short(x.author), onclick: (e) => this.view.openBook(x, ref, { newTab: Keymap.isModEvent(e) }) })),
      list.length > 7 ? h("button.lib-by-n.lib-by-all", { type: "button", text: _t("All {0}", nf.format(all)), onclick: (e) => this.view.go({ kind: "library", q: `${bookName(ref.book)} ${ref.chapter}` }, { newTab: Keymap.isModEvent(e) }) }) : ""));
  }

  // What to show when the pointer rests on a cross-reference, a footnote or a passage in a book.
  async popFor(el) {
    const read = spanishBible(this.bibles) || "prime", [near, prime] = await Promise.all([this.lib.bible(read), this.lib.prime()]);
    if (el.matches(".footnote-link")) {
      const x = noteOf(el)?.cloneNode(true);
      x?.querySelectorAll(".footnote-backref").forEach((y) => y.remove());
      x?.querySelectorAll("a, .lib-ref").forEach((y) => y.replaceWith(...y.childNodes));
      return x ? [...x.childNodes] : null;
    }
    if (el.matches(".lib-ref")) { const r = refOf(el); return [h("b", { text: `${refText(r)}, ${BIBLE.get(read)?.tag || HOME.tag}` }), h("p", { text: verseText(near, r, 6) })]; }
    const art = el.closest("[data-c]"), sec = this.sections.find((s) => s.el === art), v = sec?.page?.verses.find((x) => x.v === +el.dataset.v);
    if (!v) return null;
    if (el.matches(".lib-fn")) return [h("p", null, noteText(sec.page.notes.get(el.dataset.n) || ""))];
    return joinRefs(v.xrefs.filter((x) => x.mark === el.dataset.x)).map((x) => this.view.refRow(x, near, prime));
  }

  // Follows the passage open in the Bible.
  async follow(ref, asked) {
    if (this.el.hidden) { this.pending = ref; return; }
    this.pending = null;
    if (this.group === "bible") {
      const p = this.place, sec = this.sections.find((s) => s.book === ref.book && s.chapter === ref.chapter);
      if (sec && p?.kind === "bible") { this.quiet = performance.now() + 400; if (ref.from > 1) this.scrollTo(sec, ref.from, 0.02); else this.pageEl.scrollTop = sec === this.sections[0] ? 0 : this.pageEl.scrollTop + sec.el.getBoundingClientRect().top - this.pageEl.getBoundingClientRect().top; this.place = { kind: "bible", ...ref, from: 0, to: 0, at: ref.from }; this.boxEl.value = refText(ref); this.pane.drawStrip(); this.drawTrail(); return; }
      return this.go({ kind: "bible", book: ref.book, chapter: ref.chapter, from: 0, to: 0, ...(ref.from > 1 ? { at: ref.from } : null) }, { keep: true, followed: true });
    }
    if (this.group === "writers") { // only once the reader has stopped at a verse: each new one asks the library
      const p = this.place || {};
      clearTimeout(this.settling);
      if (p.book === ref.book && p.chapter === ref.chapter && (p.from || 0) === ref.from && (p.to || 0) === ref.to) return;
      this.settling = setTimeout(() => { if (this.link && this.el.isConnected) this.go({ kind: "writers", book: ref.book, chapter: ref.chapter, from: ref.from, to: ref.to, itself: true }, { keep: true }); }, asked ? 250 : 900);
      return;
    }
    if (this.place?.kind === "live") return this.followLive(ref, asked);
    if (!["doc", "pdf"].includes(this.place?.kind)) return;
    const work = this.lib.workOf(this.place.path), hit = work && (await this.lib.placeIn(work, ref));
    if (!hit) { if (this.sayEl) this.sayEl.textContent = _t("Nothing here on {0} {1}", bookName(ref.book), ref.chapter); return; }
    if (this.place.kind === "pdf" && hit.path === this.place.path) { this.turnTo?.(Pdfs.page(await this.lib.read(hit.path), hit.at)); if (this.sayEl) this.sayEl.textContent = _t("At {0}", refText(hit.ref)); return; }
    if (hit.path === this.place.path && hit.at === this.place.at) return;
    await this.go({ kind: "doc", path: hit.path, at: hit.at }, { keep: true });
    if (this.sayEl) this.sayEl.textContent = _t("At {0}", refText(hit.ref));
  }

  // ------------------------------------------------------------ word study

  async showWord(p, live) {
    const lex = await this.lib.lexicon(), x = lex[p.id];
    if (!x) throw new Error(_t("this word isn't in the lexicon"));
    if (!live()) return;
    const [word, translit, gloss, pos, def, id, n] = x, lang = id[0] === "G" ? "el" : "he";
    this.pane.drawStrip();
    let stepEl;
    this.atUse = this.stepUse = null;
    this.barEl.replaceChildren(h("div.lib-bar1", null, this.nav(), h("div.lib-doc-title", null, h("b", { text: _t("Word study") })), (stepEl = h("div.lib-steps"))));
    const uses = h("div.lib-uses", null, h("p.lib-empty", { text: _t("Finding every use…") })), body = h("div.lib-def"), mine = h("div");
    const lines = def.split("\n").filter(Boolean);
    let few = 0; for (let n = 0; few < lines.length && few < 7 && (n += lines[few].length) < 700; ) few++; // the first of a long entry: where the word stands should be in sight without scrolling
    few = Math.max(1, few);
    const fill = (all) => body.replaceChildren(...(all ? lines : lines.slice(0, few)).map((l) => { const e = h("p", null, rich(l)); linkRefs(e, true); return e; }), !all && lines.length > few ? h("button.lib-more", { type: "button", text: _t("Show the whole entry"), onclick: () => fill(true) }) : "");
    fill(false);
    this.pageEl.replaceChildren(h("article.lib-word", null,
      h("h2", null, h("span", { lang, text: word }), h("i", { text: translit })),
      h("p.lib-word-g", { text: gloss }),
      h("p.lib-word-m", { text: [_parse(pos), _t("Strong's {0}", id.replace(/([GH])0*/, "$1")), plural(n, _t("plural|use"))].filter(Boolean).join(" · ") }), body, mine, uses));
    this.pageEl.scrollTop = 0;
    ownHelps(this.view.plugin, id, x, (path, at) => this.view.go({ kind: "doc", path, at })).then((e) => { if (e && live()) mine.replaceWith(e); }).catch((e) => console.error("Library: own dictionaries", e));
    const read = spanishBible(this.bibles) || "prime", { tag } = BIBLE.get(read) || HOME, found = await this.lib.wordUses(id, read);
    if (!live()) return;
    const by = new Map();
    for (const u of found) by.set(u.as, (by.get(u.as) || 0) + 1);
    const ways = [...by].filter(([k]) => k).sort((a, b) => b[1] - a[1]), top = ways[0]?.[1] || 1, none = by.get("") || 0;
    let pick = null, inBook = null, cap = 50, wide = false;
    const list = h("div"), bars = h("div.lib-ways");
    const draw = () => {
      const used = found.filter((u) => (pick === null || u.as === pick) && (inBook === null || u.book === inBook)), hits = [];
      for (const u of used) { // a verse that has the word twice is listed once
        const last = hits[hits.length - 1];
        if (last && last.book === u.book && last.chapter === u.chapter && last.v === u.v) last.spans = [...last.spans, ...u.spans]; else hits.push({ ...u });
      }
      const count = nf.format(used.length) + (hits.length < used.length ? _t(" in {0}", plural(hits.length, _t("plural|verse"))) : "");
      bars.replaceChildren(...ways.slice(0, wide ? 200 : 8).map(([k, c]) => h("button.lib-way", { type: "button", "aria-pressed": String(pick === k), onclick: () => { pick = pick === k ? null : k; cap = 50; draw(); } }, h("span", { text: k }), h("i", { style: `width:${Math.max(2, (c / top) * 100).toFixed(1)}%` }), h("b", { text: nf.format(c) }))),
        !wide && ways.length > 8 ? h("button.lib-more", { type: "button", text: _t("Show {0} more", nf.format(ways.length - 8)), onclick: () => { wide = true; draw(); } }) : "",
        none ? h("p.lib-ways-none", { text: _t("{0} not tied to a single {1} word", plural(none, _t("plural|use")), tag) }) : "");
      list.replaceChildren(h("h3.lib-h", { text: `${pick === null ? (inBook === null ? _t("Every use") : _t("Uses")) : _t("Translated “{0}”", pick)}${inBook === null ? "" : _t(" in {0}", wholeBook(inBook))}: ${count}` }),
        ...hits.slice(0, cap).map((u) => h("button.lib-use", { type: "button", "data-at": `${u.book} ${u.chapter} ${u.v}`, onclick: (e) => (Keymap.isModEvent(e) || !u.v || this.view.fronts().length < 2 ? this.view.go({ kind: "bible", book: u.book, chapter: u.chapter, from: u.v, to: u.v }, { newTab: Keymap.isModEvent(e) }) : this.view.goToUse(u)) }, h("b", { text: u.v ? refText({ ...u, from: u.v, to: u.v }) : _t("{0} {1}, title", bookName(u.book), u.chapter) }), h("span", null, boldAt(u.text, u.spans)))),
        hits.length > cap ? h("button.lib-more", { type: "button", text: _t("Show {0} more", nf.format(Math.min(200, hits.length - cap))), onclick: () => { cap += 200; draw(); } }) : "");
      this.atUse?.();
    };
    draw();
    stepEl.replaceWith(this.useSteps(found, () => list));
    const chart = this.useChart(found, id, (b) => { inBook = b; cap = 50; draw(); });
    uses.replaceChildren(chart, ...(ways.length ? [h("h3.lib-h", { text: _t("How the {0} translates it", tag) }), bars] : []), list);
  }

  // ------------------------------------------------------------ books and notes

  docBar(p, ...second) {
    const d = this.lib.describe(p.path), work = this.workHere(p);
    this.sayEl = h("span.lib-say", { "aria-live": "polite" });
    this.crumbEl = h("button.lib-crumb", { type: "button", title: _t("Contents"), onclick: () => this.go({ kind: "toc", path: this.place.path, from: this.topAt() }) });
    // One box: a passage goes to where the book treats it; any other words are searched for.
    const box = h("input.lib-ref-box", { type: "text", spellcheck: "false", autocomplete: "off", "aria-label": _t("Find a passage or words in this book"), placeholder: _t("Passage or words") });
    box.value = p.kind === "find" ? p.q : "";
    box.addEventListener("focus", () => box.select());
    box.addEventListener("keydown", async (e) => {
      if (e.key === "Escape") { box.value = ""; this.pageEl.focus(); e.stopPropagation(); }
      const q = box.value.trim();
      if (e.key !== "Enter" || !q) return;
      const { ref } = parseQuery(q);
      if (ref && !ref.bare) {
        const hit = await this.lib.placeIn(work, ref);
        if (!hit) return void new Notice(_t("This book doesn't cite {0} {1}.", bookName(ref.book), ref.chapter));
        await this.go({ kind: "doc", path: hit.path, at: hit.at });
        this.sayEl.textContent = _t("At {0}", refText(hit.ref));
      } else await this.go({ kind: "find", path: this.place.path, q });
      this.pageEl.focus();
    });
    const kept = () => this.opts.pins.includes(d.work), pin = () => { this.opts.pins = kept() ? this.opts.pins.filter((x) => x !== d.work) : [...this.opts.pins, d.work]; this.view.plugin.keep(); this.view.refreshStart(); };
    const pdf = PDF.test(p.path) && !p.path.startsWith("/"), paged = p.kind === "pdf", turn = (e) => (["doc", "pdf"].includes(this.place.kind) ? this.turnPdf(!!Keymap.isModEvent(e)) : this.go({ kind: "doc", path: p.path, at: this.topAt() }).then(() => this.place.kind === "doc" && this.turnPdf()));
    const place = p.path.startsWith("/") ? false : pdf ? [_t("Open the PDF in Obsidian"), "file-symlink", async () => this.view.openNote(`${p.path}#page=${this.place.kind === "pdf" ? this.place.page : Pdfs.page(await this.lib.read(p.path), this.topAt())}`)] : canEdit(p.path) ? [_t("Edit this note"), "pencil", () => this.editNote()] : [_t("Open the note in Obsidian"), "file-symlink", () => this.view.openNote(p.path)];
    const theirs = p.live ? [_t("The Christian Open Library's copy"), "landmark", () => this.go({ kind: "live", ref: p.live.ref, work: p.live.work, first: /00000$/.test(p.live.ref) })] : false;
    if (p.kind !== "doc") this.crumbEl = null;
    this.frame({
      lead: [cover(this), box], trail: this.bookTrail(d.title, [d.author, d.date, d.flag].filter(Boolean).join(", ")),
      parts: {
        Read: [...second, canEdit(p.path) && !onTouch() ? this.tool("pencil", _t("Edit"), () => this.editNote(), { title: _t("Edit this note in Obsidian, beside the Library") }) : pdf && !onTouch() ? this.tool("file-text", _t("PDF page"), turn, { title: paged ? _t("Back to the words") : _t("Show the page as it is printed"), "aria-pressed": String(paged) }) : "", paged ? this.stepTool(_t("Page"), _t("Previous page"), _t("Next page"), (n) => this.stepPage?.(n)) : this.stepTool(_t("Section"), _t("Previous heading"), _t("Next heading"), (n) => this.stepHeading(n)), h("i.lib-sep"), this.tool("table-of-contents", _t("Contents"), () => this.go({ kind: "toc", path: this.place.path, from: this.topAt() }), { "aria-pressed": String(p.kind === "toc") }), this.historyTool(), h("i.lib-sep"), this.linkTool(),
          this.infoTool(() => [h("b", { text: d.title }), h("p", { text: [d.author, d.date].filter(Boolean).join(", ") || _t("No writer given") }), h("p", { text: p.path.startsWith("/") ? _t("Your own copy, in a folder outside this vault.") : _t("Your own copy, in this vault.") }), h("p.lib-info-p", { text: p.path }), place && h("button.lib-more", { type: "button", text: place[0], onclick: place[2] }), theirs && h("button.lib-more", { type: "button", text: theirs[0], onclick: theirs[2] })])],
        Search: this.searchTools(_t("Words in this book"), _t("Words in this book"), (q) => this.go({ kind: "find", path: this.place.path, q })),
        Display: this.displayTools(),
      },
      where: () => this.go({ kind: "toc", path: this.place.path, from: this.topAt() }),
      more: () => [pdf && !onTouch() && ["doc", "pdf"].includes(this.place.kind) && [paged ? _t("The words in a new tab") : _t("PDF page in a new tab"), "file-text", () => this.turnPdf(true)], [_t("Copy quote with its source"), "quote", () => this.copying.copyQuote()], [kept() ? _t("Take out of the sidebar") : _t("Keep in the sidebar"), "pin", pin], theirs, place],
    });
    this.heads = null;
    const id = this.showing;
    this.headsReady = this.lib.headingsOf(work).then((x) => { if (id !== this.showing) return; this.heads = x; this.drawCrumb(); });
    return d;
  }
  workHere(p) { return this.lib.workOf(p.path) || { key: p.path, parts: [{ path: p.path, part: 0 }] }; }
  // How far into the file the top of the page is.
  topAt() {
    if (this.place?.kind !== "doc") return this.place?.from ?? 0;
    const top = this.pageEl.getBoundingClientRect().top + 60;
    let at = this.docFrom || 0;
    for (const x of this.pageEl.querySelectorAll(".lib-doc [data-at]")) { if (x.getBoundingClientRect().top > top) break; at = +x.dataset.at; }
    return at;
  }
  // Keeps the place reached in a book, to within a paragraph, so it opens there next time.
  markPlace() {
    const top = this.pageEl.getBoundingClientRect().top + 40, kept = this.opts.left;
    for (const c of this.pageEl.querySelectorAll(".lib-chunk")) {
      const r = c.getBoundingClientRect(), a = +c.dataset.a, b = +c.dataset.b;
      if (r.bottom <= top || !r.height) continue;
      this.place.left = Math.round(a + Math.max(0, (top - r.top) / r.height) * (b - a));
      const key = this.lib.describe(this.place.path).work;
      delete kept[key];
      kept[key] = [this.place.path, this.place.left];
      const all = Object.keys(kept);
      if (all.length > 300) delete kept[all[0]];
      return this.view.plugin.keep();
    }
  }
  // Which heading that is under; -1 before the first.
  headingAt(at = this.topAt()) {
    const parts = this.workHere(this.place).parts, order = new Map(parts.map((x, i) => [x.path, i])), here = order.get(this.place.path) ?? 0;
    return (this.heads || []).findLastIndex((x) => order.get(x.path) < here || (x.path === this.place.path && x.at <= at));
  }
  drawCrumb() {
    if (!this.crumbEl || this.place?.kind !== "doc") return;
    const parts = this.workHere(this.place).parts, i = parts.findIndex((x) => x.path === this.place.path), n = this.headingAt(), trail = [];
    for (let k = n, level = 9; k >= 0 && level > 1 && trail.length < 3; k--) if (this.heads[k].level < level) { trail.unshift(this.heads[k].text); level = this.heads[k].level; }
    const title = `${plain(this.lib.describe(this.place.path).title)} `, words = trail.filter((x) => !title.startsWith(`${plain(x)} `)); // the title is above already
    this.place.head = words[words.length - 1] || "";
    this.crumbEl.textContent = [parts.length > 1 ? _t("Part {0} of {1}", i + 1, parts.length) : "", ...words].filter(Boolean).join(" › ");
    this.crumbEl.hidden = !this.crumbEl.textContent;
  }
  async stepHeading(d) {
    await this.headsReady;
    if (!this.heads?.length) { // a book with no headings moves by its parts
      const parts = this.workHere(this.place).parts, x = parts[parts.findIndex((y) => y.path === this.place.path) + d];
      return x && this.go({ kind: "doc", path: x.path, at: 0 }, { keep: true });
    }
    const x = this.heads[Math.max(0, this.headingAt() + d)];
    if (x) return this.go({ kind: "doc", path: x.path, at: x.at }, { keep: true });
  }

  async showToc(p, live) {
    const heads = await this.lib.headingsOf(this.workHere(p));
    if (!live()) return;
    this.docBar(p);
    const least = Math.min(9, ...heads.map((x) => x.level));
    this.heads = heads;
    const now = p.from === undefined ? -1 : this.headingAt(p.from);
    this.pageEl.replaceChildren(h("div.lib-toc", null, heads.length ? heads.map((x, i) => h("button", { type: "button", style: `--in:${Math.min(3, x.level - least)}`, "aria-current": i === now ? "true" : null, text: x.text, onclick: () => this.go({ kind: "doc", path: x.path, at: x.at }) })) : h("p.lib-empty", { text: _t("This one has no headings.") })));
    this.pageEl.scrollTop = 0;
    this.pageEl.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "center" });
  }

  // Every place in this book with the words asked for.
  async showFind(p, live) {
    this.docBar(p);
    let terms = parseTerms(p.q);
    this.pageEl.replaceChildren(h("p.lib-empty", { text: _t("Searching this book…") }));
    const work = this.workHere(p);
    let hits = terms.length ? await this.lib.searchIn(work, terms) : [];
    if (!hits.length && terms.length) { terms = openEnded(terms); hits = await this.lib.searchIn(work, terms); }
    const heads = await this.lib.headingsOf(work);
    if (!live()) return;
    const under = (x) => heads.findLast((y) => y.path === x.path && y.at <= x.at)?.text || (x.part ? _t("Part {0}", x.part) : "");
    let cap = 100;
    const list = h("div.lib-found-list");
    const draw = () => list.replaceChildren(h("h3.lib-h", { text: hits.length ? `“${p.q}”: ${plural(hits.length, _t("plural|place"))}${hits.length >= 2000 ? _t(" or more") : ""}` : _t("“{0}” isn't in this book.", p.q) }),
      ...hits.slice(0, cap).map((x) => h("button.lib-r", { type: "button", onclick: () => this.go({ kind: "doc", path: x.path, at: x.at, hits: hits.filter((y) => y.path === x.path), terms }) }, h("span.lib-r-m", { text: under(x) }), h("p", null, marked(x.snippet, terms)))),
      hits.length > cap ? h("button.lib-more", { type: "button", text: _t("Show {0} more", nf.format(Math.min(200, hits.length - cap))), onclick: () => { cap += 200; draw(); } }) : "");
    draw();
    this.pageEl.replaceChildren(list);
    this.pageEl.scrollTop = 0;
  }

  async showDoc(p, live) {
    this.renew = null;
    let text = await this.lib.read(p.path);
    if (!live()) return;
    if (PDF.test(p.path) && !p.asText && !p.hits && !p.terms && !p.chunk && this.asPages(p.path)) { const from = p.at || 0; this.place = { kind: "pdf", path: p.path, page: Pdfs.page(text, from), from }; return this.showPdf(this.place, live); }
    let from = bodyStart(text); const hits = p.hits || [], terms = p.terms || [];
    let cur = Math.max(0, hits.findIndex((x) => x.at === p.at));
    if (!hits.length && p.chunk) { // a meaning match: find its opening words in the file
      const i = text.indexOf(p.chunk.trim().slice(0, 60));
      if (i >= 0) p = { ...p, at: i };
    }
    const count = h("span.lib-count");
    const step = (n) => { cur = (cur + n + hits.length) % hits.length; return showAt(hits[cur].at); };
    const d = this.docBar(p, hits.length > 1 ? h("div.lib-steps", null, iconButton("chevron-up", _t("Previous match"), () => step(-1)), count, iconButton("chevron-down", _t("Next match"), () => step(1))) : "");
    if (this.counted !== d.work) { this.counted = d.work; this.opts.opened[d.work] = (this.opts.opened[d.work] || 0) + 1; } // once, not each time the page is drawn anew

    this.owner?.unload(); const owner = (this.owner = Component ? new Component() : null); owner?.load(); // what other plugins put on this page stops when the page is left
    const page = h("article.lib-doc"), CHUNK = 7000; let notes = new Notes(text, from);
    const cutBack = (i) => {
      if (i <= from) return from;
      const j = text.lastIndexOf("\n\n", i), x = j < from ? null : notes.holding(j + 2);
      return j < from ? from : x ? cutBack(Math.min(j, x.at) - 1) : j + 2; // never between a paragraph and its notes
    };
    const cutOn = (i) => { const j = i >= text.length ? -1 : text.indexOf("\n\n", i); return j < 0 ? text.length : notes.past(j); };
    const render = async (a, b, cls = "") => {
      const el = h(`div.lib-chunk${cls}`, { "data-a": a, "data-b": b });
      const words = notes.piece(a, b), pics = p.path[0] === "/" ? takePictures(words, p.path) : null; // Obsidian can't find pictures outside the vault
      this.view.plugin.drawing = (this.view.plugin.drawing || 0) + 1; // the page marks its own verses
      try { await MarkdownRenderer.render(this.app, pics ? stillWords(pics.text) : /\.(?:md|markdown)$/i.test(p.path) ? words : stillWords(words), el, pics ? "" : p.path, owner || this.view); } finally { this.view.plugin.drawing--; }
      pics?.put(el);
      linkRefs(el);
      // Each heading remembers where it stands in the file, for the line above the page and the heading arrows.
      const hs = [...text.slice(a, b).matchAll(/^#{1,6} +\S.*$/gm)], els = el.querySelectorAll("h1, h2, h3, h4, h5, h6");
      if (hs.length === els.length) els.forEach((x, i) => { x.dataset.at = a + hs[i].index; });
      const ls = plainHeads(`\n\n${text.slice(a, b)}`, 0), ps = [...el.querySelectorAll("p")].filter((x) => { PLAIN_HEAD.lastIndex = 0; return PLAIN_HEAD.test(x.textContent.trim()); });
      if (ls.length === ps.length) ps.forEach((x, i) => { x.dataset.at = a + ls[i].index - 2; });
      return el;
    };
    let lo = 0, hi = 0, more = false;
    const paint = () => { this.ranges = findRanges(page, terms, p.ref); this.view.paint(); return this.ranges; };
    const earlier = h("button.lib-more", { type: "button", text: _t("Show earlier pages") });
    earlier.addEventListener("click", async () => { if (more) return; more = true; try { const a = cutBack(Math.max(from, lo - CHUNK)), el = await render(a, lo), was = this.pageEl.scrollHeight; lo = a; this.docFrom = Math.min(this.docFrom, lo); earlier.after(el); this.pageEl.scrollTop += this.pageEl.scrollHeight - was; earlier.hidden = lo <= from; paint(); } finally { more = false; } });
    // The rest of the book arrives as you read down to it.
    const extend = async () => {
      if (hi >= text.length || more || !live()) return;
      more = true;
      const a = hi, b = cutOn(hi + CHUNK); let el;
      try { el = await render(a, b); } catch (e) { console.error("Library: part of a book not drawn", e); el = h("p.lib-empty", { text: _t("This part couldn't be shown.") }); }
      more = false;
      if (!live() || hi !== a) return;
      hi = b;
      onward.before(el);
      onward.hidden = !after || hi < text.length;
      paint();
    };
    // At the end of one part of a long book, the next is one click away.
    const parts = this.workHere(p).parts, after = parts[parts.findIndex((x) => x.path === p.path) + 1];
    const onward = h("button.lib-more", { type: "button", hidden: true, text: after ? _t("Go on to part {0}", after.part) : "", onclick: () => this.go({ kind: "doc", path: after.path, at: 0 }) });
    const near = () => this.pageEl.clientHeight > 0 && this.pageEl.scrollHeight - this.pageEl.scrollTop - this.pageEl.clientHeight < 1500;
    this.pageEl.onscroll = () => { if (live() && this.place.kind === "doc" && near()) extend(); };
    let asked = 0;
    const showAt = async (at) => {
      const id = ++asked;
      if (hits.length > 1) count.textContent = _t("{0} of {1}", cur + 1, nf.format(hits.length));
      const note = notes.holding(at), mid = cutBack(note ? notes.markOf(note) : at);
      lo = cutBack(Math.max(from, mid - 2500)); hi = cutOn(mid + CHUNK);
      const before = mid > lo ? await render(lo, mid) : null, here = await render(mid, hi, ".lib-here");
      if (!live() || id !== asked) return;
      page.replaceChildren(...[earlier, before, here, onward].filter(Boolean));
      earlier.hidden = lo <= from;
      onward.hidden = !after || hi < text.length;
      this.docFrom = mid;
      const mark = note && [...here.querySelectorAll("a.footnote-link[data-footref]")].find((x) => x.dataset.footref.toLowerCase() === note.id), item = mark && noteOf(mark);
      const spot = paint().find((r) => (item || here).contains(r.startContainer));
      if (at > from) { const y = (spot || item || here).getBoundingClientRect(), box = this.pageEl.getBoundingClientRect(); this.pageEl.scrollTop += y.top - box.top - box.height * (spot ? 0.3 : 0.04); }
      this.spot = spot ? spot.startContainer.parentElement.closest("p,li,blockquote") : item || here.querySelector("p,li,blockquote");
      this.drawCrumb();
    };
    // The note was changed in Obsidian or by another device: what is on the page is drawn anew, and the reader stays where they were.
    this.renew = async () => {
      if (more) return false;
      const now = await this.lib.read(p.path);
      if (!live() || this.place.kind !== "doc" || now === text) return true;
      if (more) return false;
      const was = text, by = now.length - was.length; let same = 0; while (same < was.length && was[same] === now[same]) same++;
      const moved = (i) => (i >= was.length ? now.length : i <= same ? i : Math.max(same, i + by)), top = lo <= from, end = hi >= was.length;
      more = true; asked++;
      try {
        text = now; from = bodyStart(text); notes = new Notes(text, from);
        lo = top ? from : cutBack(moved(lo)); hi = end ? text.length : cutOn(Math.max(lo, moved(hi)));
        const el = await render(lo, hi, ".lib-here"); if (!live()) return true;
        const stay = whereOn(this.pageEl, page);
        page.replaceChildren(earlier, el, onward); earlier.hidden = lo <= from; onward.hidden = !after || hi < text.length; this.docFrom = lo;
        paint(); stay(); this.drawCrumb();
      } finally { more = false; }
      return true;
    };
    this.pageEl.replaceChildren(page);
    this.pageEl.scrollTop = 0;
    await showAt(p.at || from);
  }
}

// ---------------------------------------------------------------- a pane: a row of tabs and the one showing

class Pane {
  constructor(view) {
    this.view = view;
    this.readers = [];
    this.cur = null;
    this.strip = h("div.lib-strip", { role: "tablist" });
    this.body = h("div.lib-hold");
    this.el = h("section.lib-pane", null, this.strip, this.body);
    this.el.addEventListener("pointerdown", () => view.focusPane(this), true);
    this.el.addEventListener("dragover", (e) => { if (view.dragged) e.preventDefault(); });
    this.el.addEventListener("drop", (e) => { if (!view.dragged) return; e.preventDefault(); this.adopt(view.dragged, e.target.closest(".lib-t")?.reader); view.dragged = null; });
  }
  add(saved) {
    const r = new Reader(this, saved);
    this.readers.push(r);
    this.body.append(r.el);
    return r;
  }
  show(r) {
    this.cur?.copying.hideBar();
    this.cur = r;
    r.used = ++this.view.clock;
    this.readers.forEach((x) => (x.el.hidden = x !== r));
    if (r.todo) r.go(r.todo, { keep: true });
    else if (r.pending) r.follow(r.pending);
    this.drawStrip();
    this.view.focusPane(this);
    this.view.saveLayout();
    return r;
  }
  drop(r) {
    const i = this.readers.indexOf(r);
    this.readers.splice(i, 1);
    r.el.remove();
    if (this.cur !== r) return this.drawStrip();
    this.cur = null;
    const next = this.readers[Math.min(i, this.readers.length - 1)];
    if (next) this.show(next);
    else if (this.view.panes.length > 1) this.view.removePane(this);
    else this.show(this.add({ place: { kind: "contents" } }));
  }
  close(r) { r.showing++; r.leaving(); this.drop(r); this.view.paint(); this.view.saveLayout(); }
  // A tab dragged here, before another tab or at the end.
  adopt(r, before) {
    if (r === before) return;
    const from = r.pane;
    if (from !== this) { from.drop(r); r.pane = this; this.body.append(r.el); } else this.readers.splice(this.readers.indexOf(r), 1);
    const i = before ? this.readers.indexOf(before) : -1;
    i < 0 ? this.readers.push(r) : this.readers.splice(i, 0, r);
    this.show(r);
  }
  drawStrip() {
    const v = this.view, last = v.panes[v.panes.length - 1] === this;
    this.strip.replaceChildren(
      ...this.readers.map((r) => {
        const el = h("div.lib-t", { role: "tab", tabindex: "0", draggable: String(!onPhone()), "aria-selected": String(r === this.cur), title: r.title }, cover(r), h("span", { text: r.title }), r.isLinked() ? h("i.lib-set", { title: _t("Moves together with your Bible") }, icon("link")) : "", iconButton("x", _t("Close {0}", r.title), (e) => { e.stopPropagation(); this.close(r); }));
        el.reader = r;
        el.addEventListener("click", () => this.show(r));
        el.addEventListener("keydown", (e) => { if (e.target === el && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); this.show(r); } });
        el.addEventListener("auxclick", (e) => { if (e.button === 1) this.close(r); });
        el.addEventListener("dragstart", (e) => { v.dragged = r; e.dataTransfer?.setData("text/plain", r.title); });
        el.addEventListener("dragend", () => { v.dragged = null; });
        return el;
      }),
      iconButton("plus", _t("New tab"), () => { this.show(this.add({ place: { kind: "contents" } })); }, ".lib-plus"),
      last ? iconButton("columns-2", v.panes.length > 1 ? _t("Back to one page") : _t("Two pages side by side"), () => v.split(v.panes.length < 2), ".lib-split") : "");
  }
}

// ---------------------------------------------------------------- the view: search on the left, pages on the right

class LibraryView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.lib = plugin.lib;
    this.navigation = false;
    this.tab = "all";
    this.run = 0;
    this.clock = 0;
    this.panes = [];
    this.more = new Set();
    if (Scope) {
      // While the Library is in front, Cmd+T and Cmd+W act on its own tabs.
      this.scope = new Scope(this.app.scope);
      this.scope.register(["Mod"], "t", () => { this.active.show(this.active.add({ place: { kind: "contents" } })); return false; });
      this.scope.register(["Mod"], "w", () => { if (this.readers().length > 1) this.active.close(this.reader); else this.leaf.detach(); return false; });
    }
  }
  getViewType() { return VIEW; }
  getDisplayText() { return EDITION.name; }
  getIcon() { return "library"; }
  get opts() { return this.plugin.data; }
  get reader() { return this.active?.cur || null; }
  get place() { return this.reader?.place || null; }
  readers() { return this.panes.flatMap((p) => p.readers); }

  async onOpen() {
    const root = this.contentEl;
    root.empty ? root.empty() : (root.textContent = "");
    root.classList.add("lib-root");
    this.input = h("input.lib-q", { type: "text", spellcheck: "false", autocomplete: "off", "aria-label": _t("Search the library"), placeholder: _t("Passage, words or book") });
    this.clearBtn = iconButton("x", _t("Clear search"), () => { this.setQuery(""); this.input.focus(); }, ".lib-clear");
    this.tabsEl = h("div.lib-tabs", { role: "tablist" });
    this.listEl = h("div.lib-list", { role: "listbox" });
    this.statusEl = h("div.lib-status", { "aria-live": "polite" });
    const box = h("label.lib-box", { title: _t("Passage, words or book"), onclick: () => { if (this.opts.hideSide) { this.toggleSide(); this.input.focus(); } } }, h("i.lib-badge", null, icon("search")), h("span.lib-box-in", null, this.input, this.clearBtn));
    this.sideEl = h("aside.lib-side", null, onPhone() ? box : h("div.lib-side-top", null, box, (this.sideBtn = iconButton("chevrons-left", "", () => this.toggleSide(), ".lib-side-btn"))), this.tabsEl, this.listEl, this.statusEl, onPhone() ? "" : this.footEl());
    if (onPhone()) this.sideEl.prepend(iconButton("x", _t("Close the menu"), () => root.classList.add("lib-reading"), ".lib-side-x"));
    this.panesEl = h("main.lib-panes");
    this.popEl = h("div.lib-pop", { hidden: true, role: "tooltip" });
    root.append(this.sideEl, this.divider((x, box) => this.dragSide(x - box.left, box.width), ".lib-grip-side"), this.panesEl, this.popEl);
    this.input.addEventListener("input", () => { clearTimeout(this.typing); this.typing = setTimeout(() => this.search(), 140); });
    this.input.addEventListener("keydown", (e) => this.onKey(e));
    this.popEl.addEventListener("mouseover", () => clearTimeout(this.unpop));
    this.popEl.addEventListener("mouseout", () => this.unhover());
    root.addEventListener("pointerdown", (e) => { if (!this.popEl.contains(e.target) && !e.target.closest(".lib-xr, .lib-fn, .footnote-ref")) this.hidePop(); root.querySelectorAll(".lib-look[open]").forEach((d) => { if (!d.contains(e.target)) d.open = false; }); });
    root.addEventListener("keydown", (e) => { if (e.key === "/" && !e.target.matches("input, select, textarea")) { e.preventDefault(); this.showSide(); this.input.focus(); this.input.select(); } });
    this.applyLook();
    // A search made while the index is still being built is repeated once it is complete.
    this.onLib = () => {
      this.showStatus();
      const busy = !!this.lib.busy;
      if (this.wasBusy && !busy) { if (this.shown) this.search(); else this.drawStart(); this.panes.forEach((p) => p.drawStrip()); }
      else if (!busy && !this.lib._on) this.refreshStart(); // a note was added or changed
      this.wasBusy = busy;
    };
    this.lib.listeners.add(this.onLib);
    this.showStatus();
    this.restore();
    this.search();
    if (EDITION.vaultFirst) this.lib.lexicon().catch((e) => console.error("Library: no Greek and Hebrew data", e));
    if (!onTouch()) setTimeout(() => this.input.focus(), 60);
    fitTouch(this); fitTablet(this);
    this.welcome();
  }
  async onClose() { this.lib.listeners.delete(this.onLib); this.stopSetup?.(); this.stopSetup = null; this.run++; for (const r of this.readers()) { r.showing++; r.leaving?.(); } this.panes = []; this.paint(); }

  // ------------------------------------------------------------ tabs and panes

  restore() {
    const saved = this.opts.layout;
    for (const p of saved?.panes || []) {
      const tabs = (p.tabs || []).filter((t) => t?.place && (!t.place.path || t.place.path.startsWith("/") || this.app.vault.getAbstractFileByPath(t.place.path)));
      if (!tabs.length) continue;
      const pane = this.addPane();
      tabs.forEach((t) => pane.add(t));
      pane.first = pane.readers[p.cur] || pane.readers[0];
    }
    if (!this.panes.length) { const pane = this.addPane(); pane.first = pane.add({ place: this.opts.last || { kind: "contents" } }); }
    this.panes.slice().reverse().forEach((p) => p.show(p.first));
    this.focusPane(this.panes[saved?.active] || this.panes[0]);
    // In a narrow window there is room for the menu or the page. A page that was open is what comes up.
    this.contentEl.classList.toggle("lib-reading", this.panes.some((p) => p.cur && p.cur.place?.kind !== "contents"));
  }
  saveLayout() {
    if (!this.panes.length || !this.panes.every((p) => p.cur)) return;
    this.opts.layout = { active: this.panes.indexOf(this.active), panes: this.panes.map((p) => ({ tabs: p.readers.map((r) => r.saved()).filter(Boolean), cur: p.readers.indexOf(p.cur) })) };
    this.plugin.keep();
  }
  addPane() {
    const p = new Pane(this);
    this.panes.push(p);
    if (this.panes.length > 1) { const g = this.divider((x) => { const b = this.panesEl.getBoundingClientRect(); this.dragged2(g, (x - b.left) / b.width); }, ".lib-grip-mid"); this.panesEl.append(g); }
    this.panesEl.append(p.el);
    this.spread();
    return p;
  }
  removePane(p) {
    const line = [p.el.previousElementSibling, p.el.nextElementSibling].find((x) => x?.matches(".lib-grip-mid"));
    this.panes = this.panes.filter((x) => x !== p);
    p.el.remove(); line?.remove();
    this.spread();
    this.active = this.panes[0];
    this.focusPane(this.active);
    this.panes.forEach((x) => x.drawStrip());
  }
  split(on) {
    this.opts.beside = on;
    if (on) {
      const a = this.panes[0], b = this.addPane(), r = a.cur;
      const other = a.readers.length > 1 ? (r.group === "bible" ? a.readers.filter((x) => x !== r).sort((x, y) => (y.used || 0) - (x.used || 0))[0] : r) : null;
      if (other) b.adopt(other); else b.show(b.add({ ...r.saved(), link: false }));
      a.drawStrip();
    } else {
      const [a, ...rest] = this.panes, keep = this.active.cur;
      for (const b of rest) {
        for (const r of b.readers.slice()) { b.readers.splice(b.readers.indexOf(r), 1); r.pane = a; a.readers.push(r); a.body.append(r.el); }
        this.removePane(b);
      }
      a.show(keep);
    }
    this.saveLayout();
  }
  focusPane(p) {
    const was = this.active;
    this.active = p;
    this.panes.forEach((x) => x.el.classList.toggle("lib-active", x === p));
    if (was !== p) this.refreshStart(); else this.markOpen();
  }
  // Opens a place where it belongs: Scripture in the Bible tab, a book in the book tab, or a new tab.
  go(place, how = {}) {
    const g = GROUP[place.kind];
    this.contentEl.classList.add("lib-reading");
    let r = null;
    if (!how.newTab) {
      r = this.reader?.group === g && !(this.reader.link && g === "bible") ? this.reader : this.readers().filter((x) => x.group === g && !(x.link && g === "bible")).sort((a, b) => (b.used || 0) - (a.used || 0))[0];
      if (!r && this.place?.kind === "contents") r = this.reader;
    }
    if (!r) {
      let pane = this.active;
      if (how.newTab === "beside") pane = this.pageBeside();
      else if (g !== "bible") {
        const wide = this.wantBeside || (this.panesEl.clientWidth >= 720 && this.opts.beside !== false);
        if (this.panes.length < 2 && wide && this.reader?.group === "bible") pane = this.addPane();
        else if (this.panes.length > 1) pane = this.panes.find((p) => p.cur?.group !== "bible") || this.panes[1];
      }
      r = pane.add({ bibles: place.bibles });
    }
    r.todo = null;
    if (r.pane.cur !== r) r.pane.show(r); else { r.used = ++this.clock; this.focusPane(r.pane); }
    if (this.panes.length > 1) this.panes[0].drawStrip();
    return r.go(place, how);
  }
  // Opens a book by name: a commentary at the passage in the Bible tab, any other book where it was left.
  async openWork(w, mod) {
    const lead = this.reader?.place?.kind === "bible" ? this.reader : this.leader(), ref = lead && spotOf(lead.place);
    const hit = ref && w.on?.has(ref.book) ? await this.lib.placeIn(w, ref) : null, left = this.opts.left[w.key], was = !hit && left && w.parts.some((x) => x.path === left[0]);
    await this.go({ kind: "doc", path: hit?.path || (was ? left[0] : w.parts[0].path), at: hit?.at || (was ? left[1] : 0) }, { newTab: mod });
    if (hit && this.reader.sayEl) this.reader.sayEl.textContent = _t("At {0}", refText(hit.ref));
  }
  back() { return this.reader.back(); }
  again() { for (const r of this.readers()) r.bibles = (r.wished || r.bibles).filter((b) => BIBLE.has(b)); for (const r of this.readers()) if (!r.bibles.length) r.bibles = ["prime"]; for (const r of this.readers()) if (r.place) { const p = r.saved()?.place || r.place; if (r.el.hidden) { r.showing++; r.todo = p; r.pageEl.onscroll = null; } else r.go(r.place, { keep: true }); } this.refreshStart(); } // a tab behind another waits until it is shown
  leader(not) { return this.readers().filter((r) => r !== not && r.place?.kind === "bible" && !r.link).sort((a, b) => (b.used || 0) - (a.used || 0))[0] || null; }
  // asked: someone chose the place, so the other side follows at once. While they scroll it waits until they stop.
  moved(reader, at, asked) {
    if (reader.link) return;
    clearTimeout(this.following);
    this.following = setTimeout(() => {
      this.saveLayout();
      if (reader.place?.kind !== "bible") return;
      this.refreshStart();
      const ref = at || spotOf(reader.place);
      for (const r of this.readers()) if (r !== reader && r.link) r.follow(ref, asked).then(() => { if (this.word && r.place?.kind === "bible") return Promise.resolve(r.done).then(() => r.takeWord()); }).catch((e) => console.error("Library: link", e));
    }, asked ? 30 : 420);
  }
  openNote(path) { this.app.workspace.openLinkText(path, "", "tab"); }
  openLink(href, from, mod, words) {
    const m = /^(.+?) (\d+)(?:#(\d+))?$/.exec(href), b = m ? findBook(m[1]) : -1;
    if (b >= 0 && +m[2] <= BOOKS[b][2]) return this.go({ kind: "bible", book: b, chapter: +m[2], from: +(m[3] || 0), to: +(m[3] || 0) }, { newTab: mod });
    if (href[0] === "#" || from?.[0] === "/") return this.openInside(href, from, mod, words);
    const f = this.app.metadataCache.getFirstLinkpathDest?.(href.split("#")[0], from || "");
    if (f && sourceOf(f.path)) return this.go({ kind: "doc", path: f.path, at: 0 }, { newTab: mod });
    return this.app.workspace.openLinkText(href, from || "", "tab");
  }

  divider(set, cls) {
    const g = h(`div.lib-grip${cls}`, { role: "separator", "data-ignore-swipe": "true" });
    g.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      g.setPointerCapture?.(e.pointerId);
      const move = (x) => { set(x.clientX, this.contentEl.getBoundingClientRect()); this.applyLook(); };
      const up = () => { g.removeEventListener("pointermove", move); this.plugin.keep(); };
      g.addEventListener("pointermove", move);
      g.addEventListener("pointerup", up, { once: true });
    });
    return g;
  }
  toggleSide() { this.opts.hideSide = !this.opts.hideSide; if (this.opts.hideSide && this.shown) this.setQuery(""); this.applyLook(); this.plugin.keep(); }
  // Its edge, dragged: past halfway to the pictures it folds down to them, and dragged out again the names come back.
  dragSide(w, room) {
    if (w < 150 !== !!this.opts.hideSide) this.toggleSide();
    if (this.opts.hideSide) return;
    if (room > 960) this.opts.side = Math.round(Math.max(240, Math.min(room * 0.5, w)));
    else this.opts.sideIn = Math.round(Math.max(190, Math.min(room * 0.5, w))); // in a narrow window it has a width of its own
  }
  nameSide() { this.sideBtn?.setAttribute("aria-label", this.smallSide() ? _t("Show the names") : _t("Show only the icons")); }
  showSide() { this.contentEl.classList.remove("lib-reading"); if (this.opts.hideSide) this.toggleSide(); }
  resize(d) { this.opts.size = Math.max(14, Math.min(28, this.opts.size + d)); this.plugin.keep(); this.applyLook(); }
  smallSide() { return !!this.opts.hideSide && !onPhone(); } // the menu as a row of pictures
  applyLook() {
    const c = this.contentEl.classList, o = this.opts, s = this.contentEl.style, held = this.readers().filter((r) => !r.el.hidden && r.anchor).map((r) => [r, r.anchor]);
    this.contentEl.ownerDocument.body.classList.toggle("lib-mytheme", !!o.myTheme); // menus and cards stand outside this page
    c.toggle("lib-red", !!o.redLetters);
    c.toggle("lib-lines", !!o.verseLines);
    c.toggle("lib-noxr", o.xrefs === false);
    c.toggle("lib-nohead", o.heads === false);
    c.toggle("lib-noside", this.smallSide()); this.nameSide();
    c.toggle("lib-notools", !!o.noTools);
    c.toggle("lib-notrail", !!o.noTrail);
    c.toggle("lib-nolemma", o.inLemma === false);
    c.toggle("lib-noparse", o.inParse === false);
    s.setProperty("--lib-size", `${o.size}px`);
    s.setProperty("--lib-side", `${o.side || (onTablet() ? 236 : 270)}px`);
    s.setProperty("--lib-side-in", o.sideIn ? `${o.sideIn}px` : "");
    this.spread();
    held.forEach(([r, a]) => r.stay(a)); // larger letters or a verse to the line: the same words stay in view
  }
  // Highlights belong to the whole window, so those of every Library tab in it are set together.
  inWindow() {
    const win = this.contentEl.ownerDocument.defaultView, views = this.app.workspace.getLeavesOfType(VIEW).map((l) => l.view).filter((v) => v?.readers && v !== this && v.contentEl?.ownerDocument.defaultView === win);
    return { win, all: [this, ...views].flatMap((v) => v.readers()).filter((r) => !r.el.hidden) };
  }
  paint() {
    const { win, all } = this.inWindow();
    if (!win?.CSS?.highlights) return;
    const { CSS, Highlight } = win;
    CSS.highlights.set("lib-match", new Highlight(...all.flatMap((r) => r.ranges)));
    CSS.highlights.set("lib-diff", new Highlight(...(this.opts.diffs ? all.flatMap((r) => (r.place?.kind === "bible" ? r.sections.flatMap((s) => s.diffs || []) : [])) : [])));
    CSS.highlights.set("lib-word", new Highlight(...all.flatMap((r) => r.wordRanges)));
  }

  // ------------------------------------------------------------ the small card beside the pointer

  hover(e, reader, now) {
    const el = e.target.closest?.(".lib-xr, .lib-fn, .lib-ref, .footnote-ref a");
    if (!el) return;
    clearTimeout(this.popping); clearTimeout(this.unpop);
    this.popping = setTimeout(async () => {
      const kids = await reader.popFor(el);
      if (!kids?.length || !el.isConnected) return;
      this.popEl.replaceChildren(...kids);
      this.popEl.hidden = false;
      const box = this.contentEl.getBoundingClientRect(), a = el.getBoundingClientRect(), p = this.popEl.getBoundingClientRect();
      const below = a.bottom + 6 + p.height < box.bottom;
      this.popEl.style.left = `${Math.max(8, Math.min(box.width - p.width - 8, a.left - box.left - 20))}px`;
      this.popEl.style.top = `${below ? a.bottom - box.top + 6 : Math.max(8, a.top - box.top - p.height - 6)}px`;
    }, now ? 0 : 220);
  }
  unhover() { clearTimeout(this.popping); clearTimeout(this.unpop); this.unpop = setTimeout(() => this.hidePop(), 260); }
  hidePop() { clearTimeout(this.popping); if (this.popEl) this.popEl.hidden = true; }
  // The words of the Bible being read, or of the home Bible where that one doesn't have the verse.
  refRow(x, prime, home = prime) {
    const all = prime[x.book]?.[x.chapter - 1], has = all?.[together(all, x.from || 1)[0] - 1];
    return h("button.lib-x", { type: "button", onclick: (e) => { this.hidePop(); this.go({ kind: "bible", ...x }, { newTab: Keymap.isModEvent(e) }); } }, h("b", { text: refText(x) }), h("span", { text: verseText(has ? prime : home, x, 2) }));
  }

  showStatus() {
    const p = this.lib.progress || this.plugin.pdfs?.progress, what = this.lib.progress ? yours(EDITION.mine) : _t("your PDFs"), { getting, missed, linking } = this.plugin;
    this.statusEl.replaceChildren(getting ? h("div.lib-busy", { text: getting })
      : missed ? h("span", null, _t("The Greek and Hebrew didn't arrive. "), h("button.lib-more", { type: "button", text: _t("Try again"), onclick: missed }))
      : p
      ? h("div.lib-progress", null, h("span", { text: _t("Reading {0}: {1} of {2}", what, nf.format(p.done), nf.format(p.of)) }), h("i", { style: `width:${((p.done / p.of) * 100).toFixed(1)}%` }))
      : linking ? h("div.lib-busy", { text: linking })
      : !EDITION.vaultFirst || this.lib.recs.size ? "" // nothing to report
      : this.lib.busy !== false ? h("span", { text: _t("Getting ready") })
      : h("span", null, _t("Nothing to search yet. "), h("button.lib-more", { type: "button", text: _t("Add a folder"), onclick: () => pick(this.plugin, true) })));
  }

  // ------------------------------------------------------------ keyboard and results list

  onKey(e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!this.rows.length) return;
      const n = this.at + (e.key === "ArrowDown" ? 1 : -1);
      this.pick(Math.max(0, Math.min(this.rows.length - 1, n)), true);
    } else if (e.key === "Enter") {
      e.preventDefault();
      clearTimeout(this.typing);
      const now = () => { const r = this.rows[Math.max(0, this.at)]; if (r) r.open(Keymap.isModEvent(e)); };
      if (this.input.value.trim() !== this.shown) this.search().first.then(now); else now();
      if (this.wantsMeaning) this.meaning();
      else if (this.waiting) this.meaningNext = true; // still searching: start it when that finishes
    } else if (e.key === "Escape" && this.input.value) { e.preventDefault(); e.stopPropagation(); this.setQuery(""); }
  }
  pick(i, preview) {
    this.rows[this.at]?.el.setAttribute("aria-selected", "false");
    this.at = i;
    const r = this.rows[i];
    if (!r) return;
    r.el.setAttribute("aria-selected", "true");
    r.el.scrollIntoView({ block: "nearest" });
    if (preview && !r.leaves) { clearTimeout(this.previewing); this.previewing = setTimeout(() => r.open(false), 160); }
  }
  setQuery(q) { this.input.value = q; return this.search(); }

  row(el, open, extra) {
    const r = { el, open, ...extra };
    el.setAttribute("role", "option");
    el.setAttribute("aria-selected", "false");
    el.addEventListener("click", (e) => { this.pick(this.rows.indexOf(r), false); open(Keymap.isModEvent(e)); });
    return r;
  }

  search() {
    const raw = this.input.value.trim(), speak = LANGUAGE_ASKED.exec(raw);
    if (speak) { this.input.value = ""; languageLink(this.plugin, { to: speak[1].toLowerCase() }); return this.search(); }
    const id = ++this.run, live = () => id === this.run;
    this.shown = raw;
    this.clearBtn.hidden = !raw;
    this.groups = new Map();
    this.more.clear();
    this.wantsMeaning = this.meaningNext = false;
    this.within = "";
    this.at = -1;
    if (!raw) { this.tab = "all"; this.drawStart(); return { first: Promise.resolve(), done: Promise.resolve() }; }
    const q = (this.query = parseQuery(raw));
    this.groups.set("go", { rows: this.goRows(q) });
    this.draw();
    const first = Promise.resolve();
    const text = q.terms.length || q.tail || (q.ref && !q.ref.bare);
    const done = (async () => {
      if (!text) return;
      this.waiting = true;
      if (q.terms.length && !q.tail) {
        const id2 = this.localBibles()[0], r = await this.lib.searchBible(id2, q.terms);
        if (!live()) return;
        this.groups.set("bible", { total: r.total, hits: r.hits, all: r.hits, bible: id2 });
        this.draw();
      }
      for (const s of this.lib.groups()) {
        let last = 0;
        const show = (out, final) => {
          if (!live() || (!final && performance.now() - last < 180)) return;
          last = performance.now();
          this.groups.set(s.id, { total: out.length, capped: out.capped, hits: out.slice().sort((a, b) => b.score - a.score || (a.date < b.date ? 1 : -1)), busy: !final });
          this.draw();
        };
        const out = await this.lib.searchDocs(q, s.id, live, show);
        if (!live()) return;
        show(out, true);
      }
      this.waiting = false;
      this.wantsMeaning = this.lib.miyo() && q.terms.length > 0 && !q.tail;
      this.draw();
      if (this.meaningNext && this.wantsMeaning) this.meaning();
    })().catch((e) => { this.waiting = false; console.error("Library search failed", e); if (live()) this.listEl.append(h("p.lib-empty", { text: _t("The search stopped with an error. Try it again, or rebuild the index in the plugin's settings.") })); });
    return { first, done };
  }

  // The English versions now in use, for searching and for the label beside a passage.
  localBibles() { const l = (this.reader?.group === "bible" ? this.reader.bibles : this.opts.bibles).filter((b) => BIBLE.has(b) && !BIBLE.get(b).orig && !BIBLE.get(b).net); return l.length ? l : ["prime"]; }

  // "Go to": the same choices as the box that opens over any note (quickItems in shelf.js).
  goRows(q) {
    const lead = this.reader?.place?.kind === "bible" ? this.reader : this.leader();
    return quickItems(this.lib, q, lead?.place, this.localBibles()).filter((x) => !x.wide).map((x) => this.goRow(x.ic, x.title, x.note, (mod) => x.run(this, mod), x.extra))
      .concat(q.ref && !q.terms.length && !q.ref.bare ? [this.goRow("compass", _t("Passage guide"), "", (mod) => this.guide("passage", q.ref, mod), { leaves: true }), this.goRow("feather", _t("Old writers"), "", (mod) => this.writers(q.ref, mod), { leaves: true })] : []);
  }
  goRow(ic, title, note, open, extra) {
    const el = h(`div.lib-go${extra?.stack && note ? ".lib-go2" : ""}`, { title }, icon(ic), h("span.lib-go-t", { text: title }), h("span.lib-go-n", { text: note }));
    if (extra?.beside && !onPhone()) { el.classList.add("lib-has-beside"); el.append(iconButton("columns-2", _t("Open beside what is open"), (e) => { e.stopPropagation(); this.openBeside(open, extra.beside); }, ".lib-beside")); }
    return this.row(el, open, extra);
  }
  workRow(w) {
    const src = w.outside ? w.shelf : SOURCES.find((s) => s.id === w.src).short;
    return this.goRow(w.src === "books" ? "book" : "file-text", w.title, w.author || src, (mod) => this.openWork(w, mod), { stack: true, beside: w.src === "books" && "book" });
  }

  draw() {
    if (this.drawing) return;
    this.drawing = true;
    Promise.resolve().then(() => { this.drawing = false; if (this.shown) this.drawNow(); });
  }
  drawNow() {
    const keep = this.rows?.[this.at]?.key, top = this.listEl.scrollTop, g = this.groups, terms = this.query.terms;
    const tabs = [["all", _t("view|All"), null]], defs = [], on = this.query.ref && !this.query.ref.bare ? this.query.ref : this.query.tail, books = on ? this.shelfOn(on) : [];
    const bible = g.get("bible");
    if (bible) defs.push(["bible", _t("Scripture"), bible]);
    for (const s of this.lib.groups()) if (g.has(s.id)) defs.push([s.id, s.label, g.get(s.id), s.short]);
    if (g.has("meaning")) defs.push(["meaning", _t("Similar in meaning: my notes"), g.get("meaning"), _t("Similar notes")]);
    if (g.has("meaningBooks")) defs.push(["meaningBooks", _t("Similar in meaning: books"), g.get("meaningBooks"), _t("Similar books")]);
    for (const [id, label, x, short] of defs) if (x.total || id === this.tab) tabs.push([id, short || label, x.total, x.capped]);
    const said = tabs.map(([, label, n, capped]) => `${n === null ? _t("Everything") : label}${n === null ? "" : ` (${nf.format(n || 0)}${capped ? "+" : ""})`}`), was = this.tabsEl.firstChild;
    if (tabs.length < 2) this.tabsEl.replaceChildren();
    else if (!was || was.dataset.said !== said.join()) { // left alone while it says the same, so an open list stays open
      const s = h("select.lib-pick", { "aria-label": _t("What to show"), "data-said": said.join() }, tabs.map(([id], i) => h("option", { value: id, text: said[i] })));
      s.addEventListener("change", () => { this.tab = s.value; this.at = -1; this.listEl.scrollTop = 0; this.drawNow(); });
      this.tabsEl.replaceChildren(s);
    }
    if (this.tabsEl.firstChild) this.tabsEl.firstChild.value = this.tab;

    this.rows = [];
    const out = [], add = (r, key) => { r.key = key; this.rows.push(r); return r.el; };
    if (this.tab === "all") (g.get("go")?.rows || []).forEach((r, i) => out.push(add(r, `go${i}`)));
    if (this.tab === "all" && books.length) {
      const all = this.more.has("shelf");
      out.push(h("h3.lib-h", { text: _t("Commentary on {0} {1}", bookName(on.book), on.chapter) }), ...books.slice(0, all ? 400 : 4).map((x, i) => add(this.bookRow(x, on), `shelf${i}`)));
      if (books.length > 4 && !all) out.push(h("button.lib-more", { type: "button", text: _t("Show {0} more", books.length - 4), onclick: () => { this.more.add("shelf"); this.drawNow(); } }));
    }
    let found = this.rows.length;
    for (const [id, label, x] of defs) {
      if (this.tab !== "all" && this.tab !== id) continue;
      if (!x.hits.length && !x.busy && !x.error) continue;
      found += x.hits.length;
      const cap = this.more.has(id) ? 400 : this.tab === "all" ? (id === "bible" ? 4 : 3) : 60;
      out.push(h("h3.lib-h", null, label, x.busy ? h("span.lib-dots", { text: "searching" }) : null));
      if (x.error) out.push(h("p.lib-empty", { text: x.error }));
      if (id === "bible" && this.tab === id && x.all.length > 1) out.push(this.withinPick(x));
      const show = this.tab === "all" && id !== "bible" && !this.more.has(id) ? varied(x.hits, cap) : x.hits.slice(0, cap);
      show.forEach((hit) => out.push(add(id === "bible" ? this.verseRow(hit, terms, x.bible) : this.docRow(hit), `${id}|${hit.path || refText(hit)}`)));
      if (x.hits.length > cap) out.push(h("button.lib-more", { type: "button", text: _t("Show {0} more", nf.format(Math.min(400, x.hits.length) - cap)), onclick: () => { this.more.add(id); this.drawNow(); } }));
    }
    if (this.tab === "all" && !on && this.query.terms.length && !this.waiting) { // more by that name than the few above
      const n = this.plugin.catalog.count(this.shown);
      if (n > 5) out.push(h("button.lib-more", { type: "button", text: _t("All {0} books by that name", nf.format(n)), onclick: () => this.go({ kind: "library", q: this.shown }) }));
    }
    if (this.wantsMeaning && this.tab === "all") out.push(h("button.lib-meaning", { type: "button", onclick: () => this.meaning() }, icon("sparkles"), h("span", null, h("b", { text: _t("Search by meaning") }), _t(" for half-remembered quotes"))));
    if (!found && !this.waiting) out.unshift(h("p.lib-empty", { text: this.query.tail || this.query.ref ? _t("Nothing in {0} cites this passage.", yours(EDITION.mine)) : !this.query.terms.length ? _t("Nothing found.") : _t("No passage has these words close together. Try fewer words{0}.", this.lib.miyo() ? _t(", or search by meaning") : "") }));
    else if (this.waiting && ![...g.values()].some((x) => x.busy)) out.push(h("p.lib-empty", { text: _t("Searching…") }));
    this.listEl.replaceChildren(...out);
    this.listEl.scrollTop = top;
    const i = keep ? this.rows.findIndex((r) => r.key === keep) : -1;
    this.at = -1;
    if (i >= 0) { this.at = i; this.rows[i].el.setAttribute("aria-selected", "true"); }
  }
  // One list above the verses found: the whole Bible, a testament or a single book, each with how many it holds.
  withinPick(x) {
    const by = new Map(), nt = x.all.filter((y) => isNT(y.book)).length, opt = (value, text, n) => h("option", { value, text: `${text} (${nf.format(n)})` });
    for (const y of x.all) by.set(y.book, (by.get(y.book) || 0) + 1);
    const s = h("select.lib-pick.lib-within", { "aria-label": _t("Where to look") }, opt("", _t("Whole Bible"), x.all.length), nt && nt < x.all.length ? [opt("ot", _t("Old Testament"), x.all.length - nt), opt("nt", _t("New Testament"), nt)] : "",
      by.size > 1 ? h("optgroup", { label: _t("view|Books") }, [...by].map(([b, n]) => opt(String(b), wholeBook(b), n))) : "");
    s.value = this.within;
    s.addEventListener("change", () => {
      const w = (this.within = s.value);
      x.hits = !w ? x.all : x.all.filter((y) => (w === "ot" ? !isNT(y.book) : w === "nt" ? isNT(y.book) : y.book === +w));
      this.at = -1; this.more.delete("bible"); this.listEl.scrollTop = 0; this.drawNow(); this.listEl.querySelector(".lib-within")?.focus();
    });
    return s;
  }
  verseRow(hit, terms, bible) {
    return this.row(h("div.lib-r", null, h("div.lib-r-t", null, h("b", { text: refText(hit) }), h("span", { text: BIBLE.get(bible).tag })), h("p", null, marked(hit.text, terms))),
      (mod) => { this.remember(); this.go({ kind: "bible", book: hit.book, chapter: hit.chapter, from: hit.from, to: hit.to }, { newTab: mod }); });
  }
  docRow(d) {
    const meta = [d.author, d.part ? _t("Part {0}", d.part) : "", dayText(d.date)].filter(Boolean).join(" · ");
    const terms = d.terms, line = h("p", null, marked(d.snippet, terms));
    if (d.unread) this.readLater(d, line);
    return this.row(h("div.lib-r", null, h("div.lib-r-t", null, h("b", { text: d.title })), meta || d.flag ? h("div.lib-r-m", null, meta, d.flag ? h("em", { text: d.flag }) : null) : null, line),
      async (mod) => { this.remember(); if (d.unread) await this.readNow(d); this.go({ kind: "doc", path: d.path, at: d.best ? d.best.at : 0, hits: d.hits, terms, chunk: d.chunk, ref: (d.hits.length || d.best) && !terms.length ? this.query.ref || this.query.tail : undefined }, { newTab: mod }); });
  }
  remember() {
    const q = this.shown;
    if (!q || this.opts.recent[0] === q) return;
    this.opts.recent = [q, ...this.opts.recent.filter((x) => x !== q)].slice(0, 20);
    this.plugin.keep();
  }
  refreshStart() { if (!this.shown && this.listEl) this.drawStart(); }
  passageRow(ic, x, here) {
    return this.goRow(ic, x.title, [x.author, x.part ? _t("Part {0}", x.part) : "", dayText(x.date)].filter(Boolean).join(" · "), async (mod) => {
      const w = this.lib.workOf(x.path), hit = w && (await this.lib.placeIn({ ...w, parts: w.parts.filter((p) => p.path === x.path) }, { book: here.book, chapter: here.chapter, from: 0, to: 0 }));
      return this.go({ kind: "doc", path: x.path, at: hit ? hit.at : 0 }, { newTab: mod });
    }, { stack: true, beside: ic !== "mic" && "follow" });
  }
}

let uid = 0;
const dayText = (d) => (/^\d{4}-\d\d-\d\d$/.test(d || "") ? new Date(`${d}T12:00`).toLocaleDateString(LANG === "es" ? "es" : [], { year: "numeric", month: "short", day: "numeric" }) : d || "");
const noteOf = (a) => a.closest(".lib-chunk")?.querySelector(`[id="${CSS.escape(a.getAttribute("href").slice(1))}"]`); // from a mark to its note, and back
const spotOf = (p) => { const v = p.from || p.at || 1; return { book: p.book, chapter: p.chapter, from: v, to: v }; };
const refOf = (el) => { const [book, chapter, from, to] = el.dataset.r.split(" ").map(Number); return { book, chapter, from, to }; };
function joinRefs(xs) {
  const refs = [];
  for (const x of xs) {
    const last = refs[refs.length - 1];
    if (x.book < 0) continue;
    if (last && last.book === x.book && last.chapter === x.chapter && last.to === x.verse - 1) last.to = x.verse;
    else if (!refs.some((y) => y.book === x.book && y.chapter === x.chapter && y.from <= x.verse && y.to >= x.verse)) refs.push({ book: x.book, chapter: x.chapter, from: x.verse, to: x.verse });
  }
  return refs;
}
function verseText(prime, r, max) {
  const all = prime[r.book]?.[r.chapter - 1] || [], from = together(all, r.from || 1)[0], to = r.from ? r.to : all.length;
  return all.slice(from - 1, Math.min(to, from + max - 1)).filter((t) => t || !all.joined).join(" ") + (to > from + max - 1 ? " …" : "");
}
function boldAt(text, spans) {
  const out = [];
  let at = 0;
  for (const [s, e] of spans.slice().sort((a, b) => a[0] - b[0])) { if (s < at) continue; out.push(text.slice(at, s), h("mark", { text: text.slice(s, e) })); at = e; }
  out.push(text.slice(at));
  return out;
}
// Lexicon entries write "Ju 4" for Jude, "1 John 2:29 Jn 3:7" for two places in 1 John, and let one
// book name serve several places: "Rom 6:17 7:25", "Rom 4:4, 16".
function moreRefs(text, hits) {
  for (const m of text.matchAll(/\bJu\.? (\d{1,2})\b(?!:)/g)) hits.push({ book: 64, c: 1, v: +m[1], to: +m[1], at: m.index, end: m.index + m[0].length });
  hits.sort((a, b) => a.at - b.at);
  for (let i = 0; i < hits.length; i++) {
    const r = hits[i], before = hits[i - 1];
    if (r.book === 42 && before && before.book > 60 && before.book < 64 && /^Jn\b/.test(text.slice(r.at, r.end))) r.book = before.book;
    const rest = text.slice(r.end), place = /^([,;]? )(\d{1,3}):(\d{1,3})(?:[-–](\d{1,3}))?(?![\d:])/.exec(rest), verse = place ? null : r.v && /^(, )(\d{1,3})(?:[-–](\d{1,3}))?(?![\d:.]|\s?(?:Sam|Ki|Ch|Co|Th|Ti|Pe|Jo|Jn|Mac|Es))/.exec(rest);
    const m = place || verse;
    if (!m) continue;
    const at = r.end + m[1].length, end = r.end + m[0].length, c = place ? +m[2] : r.c, v = +(place ? m[3] : m[2]), to = Math.max(v, +(place ? m[4] : m[3]) || 0);
    if (c < 1 || c > BOOKS[r.book][2] || !v || v > 176 || (hits[i + 1] && hits[i + 1].at < end)) continue;
    hits.splice(i + 1, 0, { book: r.book, c, v, to, at, end });
  }
}
// Turns passages in a book ("Rom. 8:28") into links.
function linkRefs(root, lexicon) {
  const nodes = [], tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode()); ) if (/\d/.test(n.data) && !n.parentElement.closest("a, code, pre")) nodes.push(n);
  for (const n of nodes) {
    const hits = [], text = n.data;
    walk(text, null, (r) => { if (r.c <= BOOKS[r.book][2]) hits.push(r); });
    if (lexicon) moreRefs(text, hits);
    if (!hits.length) continue;
    const out = [];
    let at = 0;
    for (const r of hits) {
      const num = /^[1-3]/.test(bookName(r.book)) && /^[A-Za-z]/.test(text.slice(r.at)) && /(?:[1-3]|\b(?:I{1,3}|First|Second|Third))\.?\s?$/.exec(text.slice(at, r.at));
      if (num) r.at -= num[0].length; // "1 Cor", not "Cor"
      if (r.at < at) continue;
      out.push(text.slice(at, r.at), h("a.lib-ref", { "data-r": `${r.book} ${r.c} ${r.v || 0} ${r.v ? Math.max(r.v, r.to || r.v) : 0}`, text: text.slice(r.at, r.end) }));
      at = r.end;
    }
    out.push(text.slice(at));
    n.replaceWith(...out);
  }
}

// A short list should not be all one author: at most two each while others remain.
function varied(hits, n) {
  const seen = new Map(), first = [], rest = [];
  for (const x of hits) {
    const c = x.author ? seen.get(x.author) || 0 : 0;
    seen.set(x.author, c + 1);
    (c < 2 ? first : rest).push(x);
    if (first.length === n) break;
  }
  return [...first, ...rest].slice(0, n);
}
// A passage without what the page keeps beside it: the verses asked for, or the verse at the top of the page.
const strip = (r) => ({ book: r.book, chapter: r.chapter, from: r.from || 0, to: r.to || 0, ...(!r.from && r.at > 1 ? { at: r.at } : null) });

// The matching stretches of a rendered note, found without touching it.
function findRanges(root, terms, ref) {
  const nodes = [], tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let text = "";
  for (let n; (n = tw.nextNode()); ) { nodes.push([text.length, n]); text += n.data; }
  const ranges = [], add = (s, e) => {
    const find = (x) => { let a = 0, b = nodes.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (nodes[m][0] <= x) a = m; else b = m - 1; } return nodes[a]; };
    const [so, sn] = find(s), [eo, en] = find(e - 1), r = document.createRange();
    r.setStart(sn, s - so); r.setEnd(en, e - eo);
    ranges.push(r);
  };
  if (nodes.length && terms.length) for (const m of termHits(terms, text)) { if (ranges.length > 3000) break; add(m.index, m.index + m[0].length); }
  if (nodes.length && ref) walk(text, null, (r) => { if (r.book === ref.book && r.c === ref.chapter && (!ref.from || (r.v && r.v <= ref.to && r.to >= ref.from))) add(r.at, r.end); });
  return ranges;
}

// ---------------------------------------------------------------- plugin

const DEFAULTS = { bibles: ["prime"], last: null, recent: [], pins: [], opened: {}, left: {}, size: 18, verseLines: false, redLetters: false, xrefs: true, heads: true, inLemma: true, inParse: true };

class LibraryPlugin extends Plugin {
  async onload() {
    const file = await this.loadData();
    this.data = Object.assign(JSON.parse(JSON.stringify(DEFAULTS)), file); if (file) delete this.data.fresh; else this.data.fresh = true; // src/synced.js
    takeScreen(this); this.saved = JSON.parse(JSON.stringify(this.data)); this.wrote = asText(toShare(this)); // moving about alone never touches the settings file
    if (this.data.calm !== 2) { this.data.calm = 2; this.data.xrefs = true; } // once: the letters stand in the text, as in a printed reference Bible; Display turns them off
    this.lib = new Library(this);
    oneBsb();
    this.registerView(VIEW, (leaf) => new LibraryView(leaf, this));
    this.addRibbonIcon("library", _t("Open Library"), () => this.open());
    this.addCommand({ id: "open", name: _t("Open"), callback: () => this.open() });
    addCopyCommand(this);
    this.addSettingTab(new LibrarySettings(this.app, this));
    setUpMyBibles(this); setUpPdfs(this);
    setUpShelves(this);
    setUpLive(this); setUpOnline(this); setUpGuides(this);
    setUpOwned(this); setUpCatalog(this);
    setUpNotes(this); setUpEditing(this);
    setUpMarks(this); setUpHighlights(this); setUpTicks(this); setUpBibleNotes(this);
    catchCopilotLinks(this); setUpLinks(this); setUpGuide(this);
    this.registerEvent(this.app.workspace.on("quit", (tasks) => tasks.add(() => Promise.resolve(this.keepLast()))));
    this.saved = JSON.parse(JSON.stringify(this.data)); // with what the parts above filled in, which nobody chose here
    this.app.workspace.onLayoutReady(() => { // Obsidian has listed the vault's files by now, not before
      this.findBibles().then(() => { const t = setTimeout(() => this.highlights.first(), 15000); this.register(() => clearTimeout(t)); if (this.lib.has("study") ? LANG === "es" : this.data.packs && this.data.bibles?.length) getStudy(this); /* also when Obsidian was closed before they were here */ return meetBibles(this); }).catch((e) => console.error("Library: Bibles not checked", e));
      this.lib.start().catch((e) => { console.error("Library: indexing failed", e); new Notice(_t("Library couldn't finish reading your notes. Try Rebuild in its settings.")); });
      const soon = (f, was) => { if (!f || !(sourceOf(f.path) || (typeof was === "string" && sourceOf(was)))) return; clearTimeout(this.soon); this.soon = setTimeout(() => this.lib.refresh(), 3000); };
      for (const ev of ["create", "modify", "delete"]) this.registerEvent(this.app.vault.on(ev, soon));
      this.registerEvent(this.app.vault.on("rename", (f, was) => { this.moved(was, f.path); soon(f, was); }));
    });
  }
  // Lists only the versions whose text is here.
  async findBibles() {
    const there = async (name) => (await this.app.vault.adapter.exists(this.lib.asset(name)).catch(() => false)), gone = [];
    const bibles = new Set();
    for (const b of ALL_BIBLES) if (!b.orig && b !== HOME && (await there(`bibles/${b.id}.json`))) bibles.add(b.id);
    const study = await there("words/lexicon.json"); this.lib.spanishHere = await there("spanish/lexicon.json"); this.lib.websterHere = await there("dictionary/names.json");
    // Someone's own Bibles stand before the Greek and Hebrew.
    for (let i = ALL_BIBLES.length - 1; i >= 0; i--) if (ALL_BIBLES[i].own) ALL_BIBLES.splice(i, 1);
    const mine = []; for (const x of this.data.myBibles || []) if (await there(`bibles/${x.id}.json`)) mine.push({ id: x.id, name: x.name, tag: x.tag, own: true, lang: x.lang || "" });
    mine.push(...onlineBibles(this, mine));
    ALL_BIBLES.splice(ALL_BIBLES.findIndex((b) => b.orig), 0, ...mine);
    allBibles();
    oneBsb();
    for (const x of mine) { bibles.add(x.id); BIBLE_ALIAS.set(squash(x.tag), x.id); }
    for (const b of BIBLES) if (!b.orig && b !== HOME && !bibles.has(b.id)) gone.push(b.id);
    if (!study) gone.push("orig", "inter");
    gone.forEach(without);
    this.bare = !bibles.has(HOME.file);
    this.lib._prime = null;
    for (const { view } of this.app.workspace.getLeavesOfType(VIEW)) { view?.welcome?.(); const rs = view?.readers?.() || []; view?.again?.(); for (const r of rs) r.wished = null; }
    this.sawBibles = true;
  }
  // Highlights, pins, places and choices about folders are kept by path, so they go along when a note or folder is moved.
  moved(was, now) {
    const d = this.data, to = (p) => (p === was ? now : typeof p === "string" && p.startsWith(`${was}/`) ? now + p.slice(was.length) : p); let hit = false;
    const list = (o, k) => { const l = o?.[k]; if (Array.isArray(l) && l.some((x) => to(x) !== x)) { o[k] = l.map(to); hit = true; } }, keys = (o) => { for (const k of Object.keys(o || {})) if (to(k) !== k) { o[to(k)] = o[k]; delete o[k]; hit = true; } };
    list(d, "leftOut"); list(d, "folders"); list(d.sermon, "folders"); if (d.sermon?.template && to(d.sermon.template) !== d.sermon.template) { d.sermon.template = to(d.sermon.template); hit = true; } keys(d.bookMarks);
    for (const v of Object.values(d.left || {})) if (Array.isArray(v) && to(v[0]) !== v[0]) { v[0] = to(v[0]); hit = true; }
    const works = (a, z) => { const o = nameFile(a, null).work, n = nameFile(z, null).work; if (o === n) return; for (const k of ["left", "opened"]) if (d[k]?.[o] !== undefined && d[k][n] === undefined) { d[k][n] = d[k][o]; delete d[k][o]; hit = true; } if (d.pins?.includes(o)) { d.pins = [...new Set(d.pins.map((x) => (x === o ? n : x)))]; hit = true; } };
    if (NAMED.test(now)) works(was, now);
    for (const x of d.myBibles || []) if (x.key && to(x.key.slice(0, x.key.lastIndexOf("|"))) !== x.key.slice(0, x.key.lastIndexOf("|"))) { const i = x.key.lastIndexOf("|"); x.key = to(x.key.slice(0, i)) + x.key.slice(i); hit = true; }
    for (const { view } of this.app.workspace.getLeavesOfType(VIEW)) for (const r of view?.readers?.() || []) for (const p of [r.place, r.todo, ...r.past, ...r.future]) if (p?.path) p.path = to(p.path);
    if (hit) { useRoots(this); this.lib.useFolders(); this.keep(); }
  }
  // The settings file was changed by another computer (a synced vault). What was highlighted or added there joins what is here.
  async onExternalSettingsChange() {
    const theirs = await this.loadData().catch(() => null), d = this.data;
    if (!theirs || typeof theirs !== "object") return;
    if (this.theirs) { this.theirs = {}; for (const k of screenKeys()) if (k in theirs) this.theirs[k] = theirs[k]; }
    const news = joinSettings(d, this.saved, theirs), more = toTell(d) !== toTell(theirs);
    this.saved = JSON.parse(JSON.stringify(d)); this.wrote = more ? null : asText(toShare(this)); // the open pages are never in the file
    if (more) this.keep(); // something is here that the other computer lacks. The open pages alone are no reason, or the two would go on answering each other
    liveBasics(this);
    if (!news) return;
    this.lib.useFolders(); useRoots(this);
    await this.findBibles().catch(() => {}); this.lib.refresh();
    for (const { view } of this.app.workspace.getLeavesOfType(VIEW)) view?.again?.();
  }
  keepLast() { if (this.wrote === null) this.saving ||= {}; return this.keepNow(true); }
  onunload() { this.gone = true; clearTimeout(this.lib?.linkTimer); this.lib?.linker?.terminate(); clearTimeout(this.soon); this.keepLast(); document.body.classList.remove("lib-mytheme"); leaveNothing(this); if (window.CSS?.highlights) { for (let n = 1; n < 7; n++) CSS.highlights.delete(`lib-mk${n}`); CSS.highlights.delete("lib-match"); CSS.highlights.delete("lib-word"); CSS.highlights.delete("lib-diff"); } }
  keep() { clearTimeout(this.saving); this.saving = setTimeout(() => this.keepNow(), 800); }
  // How far a book was read changes with every scroll, so by itself it is saved only every five minutes, and at the end.
  keepNow(all) { if (!this.saving) return null; clearTimeout(this.saving); this.saving = null; noteGone(this.data, this.saved); const out = toShare(this), text = asText(out); if (text === this.wrote) return null; const loud = asText({ ...out, left: null, opened: null }); if (!all && loud === this.loud) { this.saving = setTimeout(() => this.keepNow(true), Math.max(800, 3e5 - (Date.now() - (this.wroteAt || 0)))); return null; } this.wrote = text; this.loud = loud; this.wroteAt = Date.now(); this.saved = JSON.parse(JSON.stringify(this.data)); return Promise.resolve(this.saveData(out)).catch((e) => { this.wrote = null; throw e; }); } // also when Obsidian closes, so nothing marked in the last moment is lost
  async open() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW)[0];
    if (!leaf) { leaf = workspace.getLeaf("tab"); await leaf.setViewState({ type: VIEW, active: true }); }
    workspace.revealLeaf(leaf);
    if (onTouch()) return; // the keyboard comes up when the box is tapped
    leaf.view?.input?.focus();
    leaf.view?.input?.select();
  }
}

class LibrarySettings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const el = this.containerEl, lib = this.plugin.lib;
    el.empty();
    new Setting(el).setName(_t("Setup guide")).setDesc(_t("Your Bible, the library, your own books and how it opens, one step at a time.")).addButton((b) => b.setButtonText(_t("Open")).onClick(() => openGuide(this.plugin)));
    versionSetting(el, this.plugin);
    languageSetting(el, this.plugin);
    liveSettings(el, this);
    bibleSettings(el, this);
    myBibleSettings(el, this);
    bibleNotesSettings(el, this);
    onlineSettings(el, this);
    ownedSettings(el, this);
    highlightSettings(el, this);
    notesSettings(el, this);
    sermonSettings(el, this);
    linkSettings(el, this);
    shelfSettings(el, this);
    new Setting(el).setName(_t("Index")).setDesc(_t("{0} files. It updates by itself; rebuild it only if a search seems to miss something.", nf.format(lib.recs.size)))
      .addButton((b) => b.setButtonText(_t("Rebuild")).onClick(async () => { b.setDisabled(true); await lib.rebuild(); this.display(); }));
    new Setting(el).setName(_t("Credits")).setDesc(`${EDITION.credits} ${NBV_CREDIT}`);
    new Setting(el).setName(_t("Recent searches")).addButton((b) => b.setButtonText(_t("Clear")).onClick(() => { this.plugin.data.recent = []; this.plugin.keep(); new Notice(_t("Recent searches cleared")); }));
  }
}

module.exports = LibraryPlugin;
module.exports.default = LibraryPlugin;
module.exports.test = { parseRef, parseQuery, parseTerms, findPassages, indexFile, walk, nameFile, snippet, tidy, sourceOf, spoken, letterWords, Library, LibraryView, Reader, CopyModal, parsePassages, verseRuns, runsText, compose, BOOKS, code, hasRange, has, isPrivate, titleLine };
