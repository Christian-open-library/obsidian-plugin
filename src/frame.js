// ---------------------------------------------------------------- what stands around a page: the toolbar over it, and the menu at the left
// Set out the way Bible software on a computer usually is, so someone who knows one of those finds things where they expect them.

const cover = (r) => h("i.lib-cover", { "data-g": r.group, "aria-hidden": "true" }, icon(TAB_ICON[r.group]));

Object.assign(Reader.prototype, {
  // lead: what stands first (a version, a passage box). parts: { Read: [tools], Search: [tools] }, one row shown at a time. trail: where this is.
  frame({ lead, parts, more = [], trail, where, extra }) {
    if (onPhone()) return this.phoneFrame({ lead, parts, more, trail, where, extra }); // touch.js
    if (onTablet()) return this.tabletFrame({ lead, parts, more, trail, where, extra }); // tablet.js
    const names = Object.keys(parts), data = this.opts;
    if (!names.includes(this.part)) this.part = names[0];
    const rows = names.map((n) => h("div.lib-bar2", { role: "group", "data-part": n }, parts[n]));
    const tabs = names.map((n) => h("button.lib-part", { type: "button", role: "tab", text: _t(`tool|${n}`), onclick: () => { const same = this.part === n; this.part = n; if (data.noTools || same) this.view.setLook("noTools", same && !data.noTools); show(); if (n === "Search") rows[names.indexOf(n)].querySelector("input")?.focus(); } }));
    const show = () => names.forEach((n, i) => { rows[i].hidden = n !== this.part; tabs[i].setAttribute("aria-selected", String(n === this.part)); });
    show();
    this.trailEl = h("div.lib-trail", null, trail, iconButton("x", _t("Hide this line"), () => this.view.setLook("noTrail", true)));
    this.barEl.replaceChildren(h("div.lib-bar1", null, this.nav(), h("div.lib-lead", null, lead), h("div.lib-parts", { role: "tablist" }, tabs),
      iconButton("circle-chevron-up", _t("Show or hide the tools"), () => this.view.setLook("noTools", !data.noTools), ".lib-fold"),
      this.moreTool(() => [...names.map((n, i) => [_t(`tool|${n}`), ["book-open-text", "search", "compass", "a-large-small"][["Read", "Search", "Guides", "Display"].indexOf(n)] || "circle", () => { this.view.setLook("noTools", false); tabs[i].click(); }]).filter((_, i) => !tabs[i].offsetWidth), null,
        ...(typeof more === "function" ? more() : more), null, [data.noTrail ? _t("Show the line under the tools") : _t("Hide the line under the tools"), "text-cursor-input", () => this.view.setLook("noTrail", !data.noTrail)]])),
      ...rows, this.trailEl);
  },

  // Where this tab has been, latest first.
  historyTool() {
    const list = h("div.lib-hist"), box = h("details.lib-look.lib-drop", null, h("summary.lib-tool", { "aria-label": _t("frame|History"), title: _t("Where this tab has been") }, icon("history"), h("span", { text: _t("frame|History") }), icon("chevron-down")), list);
    box.addEventListener("toggle", () => {
      if (!box.open) return;
      const seen = new Set([this.nameOf(this.place)]), rows = [];
      for (const p of [...this.future, ...this.past.slice().reverse()]) {
        const name = this.nameOf(p);
        if (seen.has(name) || rows.length === 15) continue;
        seen.add(name);
        rows.push(h("button.lib-hist-row", { type: "button", text: name, onclick: () => this.go(p) }));
      }
      list.replaceChildren(...(rows.length ? rows : [h("p.lib-empty", { text: _t("Nothing yet in this tab.") })]));
    });
    box.row = [_t("frame|History"), "history", () => this.phoneSheet(_t("frame|History"), list, box)];
    return box;
  },
  stepTool(label, back, on, step) {
    const el = h("div.lib-step", null, iconButton("arrow-left", back, () => step(-1)), h("span.lib-tool-t", { text: label }), iconButton("arrow-right", on, () => step(1)));
    el.steps = [[on, "arrow-right", () => step(1)], [back, "arrow-left", () => step(-1)]];
    return el;
  },
  displayTools(...extra) {
    return [h("div.lib-shown", null, ...extra, this.toggle(_t("My theme"), "myTheme", _t("Font and color of my theme"))), h("div.lib-size", null, iconButton("a-arrow-down", _t("Smaller text"), () => this.view.resize(-1)), iconButton("a-arrow-up", _t("Larger text"), () => this.view.resize(1)))];
  },
  // What a book is, where its words came from, and what else can be done with it.
  infoTool(fill) {
    const list = h("div.lib-info"), box = h("details.lib-look.lib-drop.lib-drop-end", null, h("summary.lib-tool", { "aria-label": _t("Info"), title: _t("About this book") }, icon("info"), h("span", { text: _t("Info") })), list);
    box.addEventListener("toggle", () => { if (box.open) list.replaceChildren(...fill().filter(Boolean)); });
    box.row = [_t("About this book"), "info", () => this.phoneSheet(_t("About this book"), list, box)];
    return box;
  },
  // Tabs that move together: the Bible leads, and what is linked to it follows.
  isLinked() { return this.link || (this.place?.kind === "bible" && this.view.leader() === this && this.view.readers().some((r) => r !== this && r.link)); },
  linkTool() {
    const on = !!this.isLinked(), run = () => this.view.linkUp(this), b = h("button.lib-tool.lib-linker", { type: "button", "data-tool": "link", "aria-pressed": String(on), title: _t("The book beside your Bible follows along to the passage you open"), onclick: run }, icon("link"), h("span", { text: _t("Follow") }));
    b.row = () => (this.place?.kind === "bible" && this.view.readers().length < 2 ? null : [this.isLinked() ? _t("Stop following along") : this.place?.kind === "bible" ? _t("Let the open book follow along") : _t("Follow my Bible"), "link", run]);
    return b;
  },
  searchTools(label, placeholder, run) {
    const box = h("input.lib-ref-box.lib-words", { type: "text", spellcheck: "false", autocomplete: "off", "aria-label": label, placeholder });
    const go = () => { const q = box.value.trim(); if (q) run(q); };
    box.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } if (e.key === "Escape") { box.value = ""; this.pageEl.focus(); e.stopPropagation(); } });
    return [box, h("button.lib-btn", { type: "button", text: _t("tool|Search"), onclick: go })];
  },

  bibleBar(p) {
    const on = this.bibles, { view } = this, spot = () => this.guideRef();
    this.boxEl = onTouch() ? this.passageButton(this.nameOf(p)) : this.refBox(this.nameOf(p), _t("Passage"), _t("Passage"), (q) => this.go({ kind: "bible", ...strip(q.ref), bibles: q.bibles.length ? q.bibles : undefined }));
    this.verEl = this.versionTool(p);
    this.crumbEl = h("div.lib-crumb");
    this.frame({
      lead: [this.verEl, this.boxEl], trail: this.crumbEl,
      parts: {
        Read: [this.stepTool(_t("Chapter"), _t("Previous chapter"), _t("Next chapter"), (d) => this.stepChapter(d)), h("i.lib-sep"),
          this.tool("table-of-contents", _t("Contents"), () => this.go({ kind: "contents", book: this.place.book })), this.historyTool(), h("i.lib-sep"), this.linkTool(),
          this.tool("copy", _t("Copy"), () => this.copying.options(this.copying.codes.size ? undefined : openRuns(this.place)), { title: _t("Copy verses") })],
        Search: this.searchTools(_t("Words in the Bible"), _t("Words in the {0}", tagOf(this.localBible(), p.book)), (q) => { view.showSide(); view.setQuery(q); view.tab = "bible"; view.draw(); }),
        Guides: [this.tool("compass", _t("Passage"), () => view.guide("passage", spot())), this.tool("scroll", _t("Exegesis"), () => view.guide("exegesis", spot())), this.tool("mic", _t("Sermon"), () => view.guide("sermon", spot())), h("i.lib-sep"), this.tool("feather", _t("Old writers"), () => view.writers(spot()))],
        Display: this.displayTools(this.toggle(_t("Letters"), "xrefs", _t("Cross-reference letters")), this.toggle(_t("Headings"), "heads", _t("Section headings")), this.toggle(_t("Verse per line"), "verseLines", _t("One verse per line")), this.toggle(_t("Red letters"), "redLetters", _t("Words of Christ in red")),
          ...(on.includes("inter") ? [this.toggle(_t("Dictionary form"), "inLemma", _t("Interlinear: dictionary form")), this.toggle(_t("Parsing"), "inParse", _t("Interlinear: parsing"))] : [])),
      },
    });
    this.drawTrail();
  },
  localBible() { return this.bibles.find((b) => BIBLE.has(b) && !BIBLE.get(b).orig && !BIBLE.get(b).net) || "prime"; },
  drawTrail() {
    const p = this.place;
    if (p?.kind !== "bible" || !this.crumbEl) return;
    const part = SECTIONS.find(([, a, b]) => p.book >= a && p.book <= b)?.[0], to = (place) => () => this.go(place);
    this.crumbEl.replaceChildren(h("button", { type: "button", text: part, onclick: to({ kind: "contents" }) }), h("button", { type: "button", text: p.book === 18 ? _t("Psalms") : bookName(p.book), onclick: to({ kind: "contents", book: p.book }) }), h("span", { text: oneChapter(p.book) ? _t("Chapter 1") : `${p.book === 18 ? "Psalm" : _t("Chapter")} ${p.chapter}` }));
  },
  bookTrail(title, by) { return [(this.titleEl = h("div.lib-doc-title", { title: [title, by].filter(Boolean).join(", ") }, h("b", { text: title }), h("span", { text: by }))), this.crumbEl || "", this.sayEl]; },

  // One of the open library's books, linked to the Bible. It asks the library, so it waits until the reader has settled on a verse.
  followLive(ref, asked) {
    clearTimeout(this.settling);
    const code = [ref.book, ref.chapter, ref.from].join(" ");
    if (this.followed === code) return;
    this.settling = setTimeout(async () => {
      const p = this.place, x = this.view.plugin.catalog.byId(p?.work);
      if (!this.link || !this.el.isConnected || p?.kind !== "live" || !this.live.on) return;
      this.followed = code;
      const say = (t) => { if (this.sayEl) this.sayEl.textContent = t; };
      let hit;
      try { hit = await this.placeInLive({ find: ref, work: p.work, vols: x?.vols, author: x?.author, itself: !asked }); } catch (e) {
        if (e.kind === "rest") { this.link = false; this.view.drawLinks(); say(_t("Not following, to leave room for the books you open today")); } else console.error("Library: link", e);
        return;
      }
      if (this.place !== p && this.place?.work !== p.work) return;
      if (hit?.unsure || hit?.mention) return say(_t("Can't tell where {0} is in this book", refText(ref)));
      if (!hit) return say(_t("Nothing here on {0}", refText(ref)));
      const el = this.pageEl.querySelector(`[data-ref="${hit.ref}"]`), at = hit.instead || (hit.part ? { ...ref, from: 0 } : ref);
      if (el && hit.work === this.place.work) { this.pageEl.scrollTop += (verseSpot(el, at.from) || el).getBoundingClientRect().top - this.pageEl.getBoundingClientRect().top - 12; this.place.ref = hit.ref; } else await this.go({ kind: "live", work: hit.work, ref: hit.ref, verse: at.from }, { keep: true });
      say(hit.instead ? _t("Nothing on {0}. At {1}", refText(ref), refText(at)) : hit.part ? _t("At {0}", refText({ ...ref, from: 0, to: 0 })) : _t("At {0}", refText(ref)));
    }, asked ? 200 : 1600);
  },
});

Object.assign(LibraryView.prototype, {
  setLook(key, on) { this.opts[key] = on; this.plugin.keep(); this.applyLook(); },
  drawLinks() {
    for (const r of this.readers()) { r.barEl.querySelector('[data-tool="link"]')?.setAttribute("aria-pressed", String(!!r.isLinked())); r.barEl.classList.toggle("lib-linked", !!r.isLinked()); }
    this.panes.forEach((p) => p.drawStrip());
  },
  // On a book: it follows the Bible. On the Bible: the book beside it does.
  linkUp(r) {
    const others = this.readers().filter((x) => x !== r), can = (x) => ["bible", "doc", "live", "writers"].includes(x.place?.kind);
    if (r.link) r.link = false;
    else if (r.isLinked()) others.forEach((x) => (x.link = false));
    else if (r.place?.kind !== "bible") {
      const lead = this.leader(r);
      if (!lead) return void new Notice(_t("Open your Bible beside it first."));
      this.linkTo(r, lead);
    } else {
      const x = this.panes.filter((p) => p !== r.pane).map((p) => p.cur).find(can) || others.filter(can).sort((a, b) => (b.used || 0) - (a.used || 0))[0];
      if (!x) return void new Notice(_t("Open a book or a second Bible beside this one first."));
      x.place.kind === "bible" ? this.linkTo(r, x) : this.linkTo(x, r); // of two Bibles, the one pressed follows
    }
    this.drawLinks(); this.saveLayout();
  },
  linkTo(r, lead) { r.link = true; r.followed = ""; r.follow(spotOf(lead.place), true).catch?.((e) => console.error("Library: link", e)); },

  // The whole set of tabs, put away or brought back.
  layoutNow() { this.saveLayout(); return JSON.parse(JSON.stringify(this.opts.layout)); },
  setLayout(layout) {
    this.run++;
    this.panes.forEach((p) => p.readers.forEach((r) => { r.showing++; clearTimeout(r.settling); r.leaving?.(); }));
    this.panes = []; this.active = null;
    this.panesEl.replaceChildren(); this.word = null;
    this.opts.layout = layout;
    this.restore();
    this.drawLinks(); this.refreshStart(); this.saveLayout();
  },
  closeAll() {
    this.opts.closed = this.layoutNow();
    this.setLayout({ active: 0, panes: [{ tabs: [{ place: { kind: "contents" }, bibles: this.opts.bibles }], cur: 0 }] });
  },
  bibleOnly() {
    const lead = this.reader?.place?.kind === "bible" && !this.reader.link ? this.reader : this.leader() || this.reader, place = { kind: "bible", ...strip((lead?.place?.kind === "bible" && lead.place) || this.opts.last || { book: 42, chapter: 1, from: 0, to: 0 }) };
    this.setLayout({ active: 0, panes: [{ tabs: [{ place, bibles: lead?.bibles || this.opts.bibles }], cur: 0 }] });
    return spotOf(place);
  },
  presets() {
    return {
      bible: () => this.bibleOnly(),
      commentary: () => { this.bibleOnly(); return this.commentary(); },
      guide: () => this.guide("passage", this.bibleOnly()),
      two: () => { this.bibleOnly(); this.split(true); const a = this.panes[0].cur, b = this.panes[1].cur, more = [...compared(), ...BIBLES.filter((x) => !x.orig && !x.lang && x.id !== "vulgate").map((x) => x.id)].find((x) => !a.bibles.includes(x)); b.link = true; this.focusPane(this.panes[0]); this.drawLinks(); this.saveLayout(); const lead = a.bibles; return b.go({ ...strip(a.place), kind: "bible", ...(more ? { bibles: [more] } : null) }, { keep: true }).then(() => { this.opts.bibles = lead; this.saveLayout(); }); },
    };
  },
  // Signing in or out, by what is so now.
  account() {
    const { plugin } = this;
    return plugin.live.on ? [_t("Sign out"), "log-out", () => plugin.live.signOut()] : [_t("Sign in to the Christian Open Library"), "log-in", async () => { try { await plugin.live.signIn(); await nowSignedIn(plugin); } catch (x) { if (x.kind !== "cancel") new Notice(x instanceof LiveError ? x.message : _t("Signing in didn't work. Try again.")); } }];
  },
  settings() { this.app.setting?.open?.(); this.app.setting?.openTabById?.(this.plugin.manifest?.id); },
  footEl() {
    const row = (ic, text, run) => h("button.lib-go.lib-big", { type: "button", title: text, onclick: run }, icon(ic), h("span.lib-go-t", { text })), { plugin } = this;
    return h("div.lib-foot", null, row("layout-panel-left", _t("Layouts"), (e) => this.layoutMenu(e)), row("settings", _t("Settings"), () => this.settings()),
      h("div.lib-foot-row", null,
        iconButton("ellipsis-vertical", _t("More"), (e) => this.reader.copying.menu(e, [[_t("Add books and files"), "plus", () => new OwnedModal(plugin, () => this.refreshStart()).open()], [_t("Setup guide"), "list-checks", () => this.startSetup()], [_t("Send an idea or a problem"), "message-square", () => new IdeasModal(plugin).open()], [_t("Support the library"), "heart", () => openBrowser(GIVE.page)]])),
        iconButton("circle-user-round", _t("The Christian Open Library: sign in or out"), (e) => this.reader.copying.menu(e, [plugin.live.on && [_t("Signed in to the Christian Open Library"), "check", () => {}], plugin.live.on && plugin.live.uninvited && [CODE_ASK, "key-round", () => new CodeModal(plugin).open()], this.account()].filter(Boolean)), ".lib-user")));
  },

  // ------------------------------------------------------------ the menu with nothing typed

  drawStart() {
    this.tabsEl.replaceChildren();
    const lead = this.reader?.place?.kind === "bible" ? this.reader : this.leader(), here = lead?.place || this.opts.last || { book: 41, chapter: 15, from: 0, to: 0 };
    this.rows = [];
    const out = [], top = this.listEl.scrollTop, spot = spotOf(here), at = () => lead?.guideRef?.() || spot;
    const block = (label, rows, cls) => { rows = rows.filter(Boolean); if (rows.length) { if (label) out.push(h("h3.lib-h", { text: label })); out.push(...rows.map((r) => { if (cls) r.el.classList.add(cls); return r.el; })); this.rows.push(...rows); } };
    const big = (g, ic, t, open, note) => { const r = this.goRow(ic, t, "", open, { leaves: true }); r.el.title = note || t; r.el.dataset.g = g; return r; };
    block("", [
      big("library", "library", _t("tool|Library"), (mod) => this.go({ kind: "library" }, { newTab: mod })),
      big("bible", "book-open", _t("Bible"), (mod) => this.go({ kind: "bible", ...strip(here) }, { newTab: mod })),
      big("guide", "compass", _t("tool|Guides"), (mod) => this.guide("passage", at(), mod), _t("Passage, exegesis and sermon guides on {0}", refText(spot))),
      big("writers", "feather", _t("Old writers"), (mod) => this.writers(spot, mod), _t("Who wrote about {0}", refText(spot))),
      big("mine", "book-copy", _t("My books"), (mod) => this.go({ kind: "mine" }, { newTab: mod })),
    ], "lib-big");
    out.push(h("hr.lib-rule"));
    const words = this.plugin.catalog.byId(669);
    block(_t("From here"), [
      this.goRow("message-square-text", _t("A commentary beside it"), "", () => this.commentary(), { leaves: true }),
      compared().length > 1 && this.goRow("arrow-left-right", _t("Bibles side by side"), "", (mod) => this.go({ kind: "bible", ...strip(here), bibles: compared() }, { newTab: mod }), { leaves: true }),
      BIBLE.has("inter") && this.goRow("languages", _t("{0} word by word", origName(here.book)), "", (mod) => this.go({ kind: "bible", ...strip(here), bibles: ["inter"] }, { newTab: mod }), { leaves: true }),
      words && this.goRow("case-sensitive", _t("Look in a dictionary"), "", (mod) => (mod ? this.openBook(words, null, { newTab: mod }) : this.askWord(words)), { leaves: true }),
      this.goRow("plus", _t("Add books and files"), "", () => new OwnedModal(this.plugin, () => this.refreshStart()).open(), { leaves: true }),
    ], "lib-small");
    out.push(h("hr.lib-rule"));
    // What stands on the shelves on the chapter being read: the reader's own first, then the open library's.
    const near = this.lib.onChapter(here.book, here.chapter), q = `${bookName(here.book)} ${here.chapter}`;
    const own = near.notes.map((x) => () => this.passageRow(x.src === "books" ? "book" : "file-text", { ...x, author: x.author || x.path.split("/")[0] }, here)), theirs = this.shelfOn(spot).map((x) => () => this.bookRow(x, spot));
    const many = own.length + theirs.length, few = own.slice(0, theirs.length ? 3 : 5), shown = this.allNotes === q ? [...own, ...theirs] : [...few, ...theirs.slice(0, 7 - few.length)];
    block(_t("Commentary on {0}", q), shown.map((f) => f()));
    if (!many && EDITION.vaultFirst) out.push(h("h3.lib-h", { text: _t("Commentary on {0}", q) }), h("p.lib-empty", { text: this.lib.busy ? _t("Reading your notes…") : _t("Nothing on this chapter yet.") }));
    else if (many > shown.length) out.push(h("button.lib-more", { type: "button", text: _t("Show {0} more", many - shown.length), onclick: () => { this.allNotes = q; this.drawStart(); } }));
    block(EDITION.sermons.replace("%", q), near.sermons.slice(0, 3).map((x) => this.passageRow("mic", x, here)));
    const works = this.lib.allWorks();
    block(_t("Kept"), this.opts.pins.map((k) => works.get(k)).filter(Boolean).map((w) => this.workRow(w)));
    block(_t("Recent searches"), this.opts.recent.slice(0, 4).map((r) => this.goRow("history", r, "", () => this.setQuery(r), { leaves: true })));
    if (onPhone()) { out.push(h("hr.lib-rule")); block("", this.phoneFoot(), "lib-small"); }
    this.listEl.replaceChildren(...out);
    this.markOpen();
    this.listEl.scrollTop = top;
  },
  // A page of its own for a book, so the ones already open stay: a third page where there is room, or else a tab next to them.
  pageBeside() {
    const n = this.panes.length; this.opts.beside = true;
    if (n < 2 ? !this.narrow?.() && this.panesEl.clientWidth >= 600 : n < 3 && this.panesEl.clientWidth >= 900) return this.addPane();
    return this.panes.slice().reverse().find((p) => p.cur?.group !== "bible") || this.panes[n - 1];
  },
  // "Open beside what is open". A commentary on the passage follows the Bible from there on, and so do the other ones on it.
  async openBeside(open, how) {
    const lead = this.reader?.place?.kind === "bible" && !this.reader.link ? this.reader : this.leader();
    await open("beside");
    const r = this.reader, p = lead && spotOf(lead.place);
    if (how !== "follow" || !p || !["doc", "live"].includes(r?.place?.kind)) return;
    const on = ({ place: x }) => (x?.kind === "doc" ? this.lib.workOf(x.path)?.on?.has(p.book) : x?.kind === "live" && this.shelfOn(p).some((y) => y.work === x.work));
    for (const x of this.fronts()) if (x === r || on(x)) { x.link = true; x.followed = [p.book, p.chapter, p.from].join(" "); }
    this.drawLinks(); this.saveLayout();
  },
  // Which of the big ones is the page now in front.
  markOpen() { const g = this.reader?.group; this.listEl.querySelectorAll(".lib-big").forEach((x) => x.classList.toggle("lib-now", x.dataset.g === g)); },
  // The book with most to say on the passage now open, beside it and linked to it: the reader's own, or else the library's.
  async commentary() {
    const lead = this.reader?.place?.kind === "bible" ? this.reader : this.leader(), here = spotOf(lead?.place || this.opts.last || { book: 41, chapter: 15 });
    const x = this.lib.onChapter(here.book, here.chapter).most, w = x && this.lib.workOf(x.path), hit = w && (await this.lib.placeIn(w, here)), theirs = !x && this.shelfOn(here)[0];
    if (!x && !theirs) return void new Notice(this.lib.busy ? _t("Your library is still being read. Try again in a moment.") : _t("No book in your library dwells on {0} {1}.", bookName(here.book), here.chapter));
    await (x ? this.go({ kind: "doc", path: hit?.path || x.path, at: hit?.at || 0 }) : this.openBook(theirs, here));
    const r = this.reader;
    if (r.place?.kind === "doc" || r.place?.kind === "live") { r.link = true; r.followed = [here.book, here.chapter, here.from].join(" "); this.drawLinks(); if (hit) r.sayEl.textContent = _t("At {0}", refText(hit.ref)); this.saveLayout(); }
  },
});
