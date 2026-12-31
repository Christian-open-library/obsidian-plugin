// ---------------------------------------------------------------- iPads and other tablets
// Two pages fit on a tablet, held upright too, but then not the whole menu as well. What differs there, and nowhere else:
// - with two pages upright the menu is its row of pictures; opened, it lies over the page and goes away with a choice;
// - no page can be dragged so small that it holds a word or two to the line;
// - a finger that slides over a page or misses the line between two doesn't pull in Obsidian's own side panels or commands;
// - "A commentary beside it" is beside it;
// - over a page stand the tabs and one row: back, where you are, and a few pictures. Everything else is by its name behind the
//   three dots. A row for searching comes when it is asked for, and goes again.
// The sizes are in styles.css, the block "a tablet's own measures".

const onTablet = () => onTouch() && !onPhone();
const TIGHT = 900, PAGE_LEAST = 290;
{
  const { smallSide, toggleSide, showSide, spread, dragged2, go, commentary, setLayout, presets } = LibraryView.prototype;
  const least = (view) => { const w = view.panesEl.clientWidth, n = view.panes.length; return !onTablet() || !w || n < 2 ? 0 : Math.min(1 / n, PAGE_LEAST / w); };
  const keep = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  Object.assign(LibraryView.prototype, {
    // Two pages and not the room for the whole menu beside them.
    tight() { const w = this.contentEl.clientWidth; return onTablet() && w > NARROW && w < TIGHT && this.panes.length > 1; },
    smallSide() { return this.tight() ? !this.sideOver : smallSide.call(this); },
    fitSide() {
      if (!onTablet() || !this.sideEl) return;
      const tight = this.tight(), c = this.contentEl.classList, small = this.smallSide();
      if (!tight) this.sideOver = false;
      c.toggle("lib-noside", small); c.toggle("lib-over", tight && !!this.sideOver); c.toggle("lib-tight", tight); this.nameSide();
      if (tight && small && this.shown) { this.wasFor = this.shown; this.setQuery(""); } // the pictures stand where the finds were
    },
    openSide() { this.sideOver = true; this.fitSide(); if (this.wasFor) { this.setQuery(this.wasFor); this.wasFor = ""; } },
    shutSide() { if (!this.sideOver) return; this.sideOver = false; this.input.blur(); this.fitSide(); },
    toggleSide() { if (!this.tight()) return toggleSide.call(this); return this.sideOver ? this.shutSide() : this.openSide(); },
    showSide() { if (!this.tight()) return showSide.call(this); this.openSide(); },
    go(place, how) { this.shutSide(); return go.call(this, place, how); },
    setLayout(layout) { this.shutSide(); return setLayout.call(this, layout); },

    // How the pages share the width: as they were dragged, but never less than a page can be read at.
    spread() {
      const { ratio, thirds } = this.opts, lo = least(this);
      if (lo && this.panes.length === 2) this.opts.ratio = keep(ratio || 0.5, lo, 1 - lo);
      if (lo && this.panes.length === 3) { const [a, b] = thirds || [0.36, 0.34], x = keep(a, lo, 1 - 2 * lo); this.opts.thirds = [x, keep(b, lo, 1 - lo - x)]; }
      spread.call(this);
      for (const [k, v] of [["ratio", ratio], ["thirds", thirds]]) { if (v === undefined) delete this.opts[k]; else this.opts[k] = v; } // turned back, it is as it was dragged
      this.fitSide();
    },
    dragged2(grip, x) { const lo = least(this); return dragged2.call(this, grip, lo ? keep(x, lo, 1 - lo) : x); },

    async commentary() {
      const lead = this.reader?.place?.kind === "bible" ? this.reader : this.leader();
      if (!onTablet() || this.narrow() || this.panes.length > 1 || !lead) return commentary.call(this);
      const book = lead.pane.readers.filter((r) => ["doc", "live"].includes(r.group)).sort((a, b) => (b.used || 0) - (a.used || 0))[0];
      if (book) { this.addPane().adopt(book); lead.pane.show(lead); }
      this.wantBeside = true;
      try { return await commentary.call(this); } finally { this.wantBeside = false; }
    },
    presets() { // each of these is two pages by its name
      const set = presets.call(this);
      if (!onTablet()) return set;
      return Object.fromEntries(Object.entries(set).map(([k, run]) => [k, async () => { this.wantBeside = k !== "bible" && !this.narrow(); try { return await run(); } finally { this.wantBeside = false; } }]));
    },

    // Which word to look up, asked first: the dictionaries are thousands of pages.
    askWord(book) {
      const m = new Modal(this.app), box = h("input.lib-ref-box", { type: "text", spellcheck: "false", autocomplete: "off", "aria-label": _t("A word or a name"), placeholder: _t("A word or a name") });
      const look = () => { const term = box.value.trim(); if (!term) return box.focus(); m.close(); this.go({ kind: "define", term }); };
      box.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); look(); } });
      m.contentEl.classList.add("lib-root", "lib-copy");
      m.contentEl.append(h("h2", { text: _t("Look up a word or a name") }), box, h("div.lib-ask-acts", null, h("button.lib-btn.lib-main", { type: "button", text: _t("Look it up"), onclick: look }), book && h("button.lib-more", { type: "button", text: _t("Open Easton's Bible Dictionary"), onclick: () => { m.close(); this.openBook(book, null, {}); } })));
      m.open(); box.focus();
    },
  });
}

Object.assign(Reader.prototype, {
  tabletFrame({ lead, parts, more, trail, where, extra }) {
    const bible = !where, kind = this.place?.kind, finds = ["find", "livefind"].includes(kind), read = parts.Read || [];
    const close = () => { find.hidden = true; search.setAttribute("aria-pressed", "false"); }, search = iconButton("search", bible ? _t("Search the Bible") : _t("Search this book"), () => { if (!find.hidden) return close(); find.hidden = false; search.setAttribute("aria-pressed", "true"); box.focus(); });
    const find = h("div.lib-bar2.lib-find-row", { role: "group", "aria-label": _t("tool|Search"), hidden: !finds }, parts.Search, read.filter((x) => x?.classList?.contains("lib-steps")), iconButton("x", _t("Close"), close, ".lib-row-x")), box = find.querySelector("input");
    if (finds) box.value = this.place.q || "";
    search.setAttribute("aria-pressed", String(finds));
    const look = h("details.lib-look.lib-aa", null, h("summary", { "aria-label": _t("Text size and display"), title: _t("Text size and display") }, icon("a-large-small")), h("div", null, parts.Display));
    look.querySelector(".lib-size").prepend(h("span", { text: _t("Text size") }));
    look.querySelectorAll("label[title]").forEach((l) => { l.lastChild.textContent = l.title; }); // there is room for the whole name
    const steps = read.flatMap((x) => x?.steps || []);
    const list = () => [...steps, null, ...toolRows(read).map((x) => (bible && x[0] === _t("Contents") ? [_t("Books and chapters"), ...x.slice(1)] : x)), null, ...toolRows(parts.Guides), null,
      this.future.length ? [_t("Forward"), "chevron-right", () => this.forward()] : false, ...(typeof more === "function" ? more() : more)].filter((x) => x !== false);
    if (!bible) { // the title of the book, and under it where in the book this is
      const go = () => (["toc", "livetoc"].includes(this.place?.kind) && this.past.length ? this.back() : where());
      lead = h("div.lib-where.lib-where-book", { role: "button", tabindex: "0", title: _t("Contents"), onclick: go, onkeydown: (e) => { if (e.key === "Enter") go(); } }, h("i.lib-follows", { title: _t("Follows your Bible") }, icon("link")), trail);
    }
    this.barEl.classList.toggle("lib-linked", !!this.isLinked());
    this.barEl.replaceChildren(h("div.lib-bar1", null, this.nav(), lead, h("div.lib-acts", null, extra || "", search, look, this.moreTool(list))), find);
  },
  // What narrows a list has its row only while it is wanted. Its button is lit while the list is narrowed.
  tuckRow() {
    if (!onTablet()) return;
    const [bar, row] = this.barEl.children, { tradition, period } = this.opts.live;
    const show = () => { row.classList.toggle("lib-tucked", !this.narrowing); b.setAttribute("aria-expanded", String(!!this.narrowing)); };
    const b = iconButton("sliders-horizontal", _t("Only some traditions or years"), () => { this.narrowing = !this.narrowing; show(); }, `.lib-tuck${tradition || period ? ".lib-on-now" : ""}`);
    bar.insertBefore(b, bar.querySelector(".lib-dots-btn")); show();
  },
});

function fitTablet(view) {
  if (!onTablet()) return;
  const el = view.contentEl;
  el.dataset.ignoreSwipe = "true"; // Obsidian's word for: this movement isn't mine
  el.append(h("div.lib-side-back", { onclick: () => view.shutSide() }));
  view.sideEl.querySelector(".lib-box").addEventListener("click", () => { if (view.tight() && !view.sideOver) { view.openSide(); view.input.focus(); } });
  let wide = 0;
  const room = new ResizeObserver(() => { if (el.clientWidth === wide) return; wide = el.clientWidth; view.spread(); });
  room.observe(el); view.register(() => room.disconnect());
}
