// ---------------------------------------------------------------- the vault's own folders, "go to", the interlinear and the commands

const needStudy = (plugin) => { if (plugin.getting) return void new Notice(_t("The Greek and Hebrew are still on their way. Try again in a minute.")); new Notice(_t("The Greek and Hebrew aren't here yet. Getting them now.")); getStudy(plugin); };
const node = (name) => { if (onTouch()) return null; try { return require(name); } catch { return null; } };
const lastName = (p) => p.split("/").filter(Boolean).pop() || p;

Object.assign(Library.prototype, {
  vaultPath() { return this.app.vault.adapter.getBasePath?.() || ""; },
  inVault(p) { const v = this.vaultPath(); return !!v && (p === v || p.startsWith(`${v}/`)); },

  // Books outside the vault are outside.js's work. Without it there are none.
  miyo() { return false; },
  shelves() { return []; },
  shelfOf() { return null; },
  groups() { return SOURCES; },
  async loadOutside() { this.works = null; },
  async outsideFiles() { return []; },

  // A folder of this vault that isn't searched yet.
  async addFolder(folder) {
    if (!folder || isPrivate(folder)) return folder ? _t("That folder is private. The Library never reads it.") : _t("This whole vault can't be added at once. Choose folders in it.");
    if (sourceOf(`${folder}/x.md`)) return _t("{0} is already searched.", folder);
    const data = this.plugin.data;
    data.folders = [...(data.folders || []).filter((f) => !f.startsWith(`${folder}/`)), folder];
    data.leftOut = (data.leftOut || []).filter((f) => f !== folder);
    this.useFolders();
    this.plugin.keep();
    await this.refresh();
    return _t("Added {0}", lastName(folder));
  },
  async removeFolder(folder) {
    this.plugin.data.folders = (this.plugin.data.folders || []).filter((f) => f !== folder);
    this.useFolders();
    this.plugin.keep();
    await this.refresh();
  },
  async leaveOut(folder, out = true) {
    const { data } = this.plugin; data.leftOut = [...(data.leftOut || []).filter((f) => f !== folder), ...(out ? [folder] : [])];
    if (out) data.folders = (data.folders || []).filter((f) => f !== folder && !f.startsWith(`${folder}/`)); // left out means all of it
    this.useFolders(); this.plugin.keep(); await this.refresh();
  },
  useFolders() { LEFT.clear(); for (const f of this.plugin.data.leftOut || []) LEFT.add(f); ADDED.clear(); for (const f of this.plugin.data.folders || []) if (!isPrivate(f)) ADDED.add(f); PREACHED_IN.clear(); for (const f of this.plugin.data.sermon?.folders || []) if (f) PREACHED_IN.add(f); },
  // Folders of the vault that could be added.
  freeFolders() {
    const out = new Set();
    for (const f of this.unsearched(true)) for (let i = f.path.indexOf("/"); i > 0; i = f.path.indexOf("/", i + 1)) out.add(f.path.slice(0, i));
    return [...out].sort((a, b) => a.localeCompare(b));
  },

  // Files of the vault that aren't searched, by name.
  findFiles(q, max) {
    const want = plain(q).split(" ").filter(Boolean);
    if (want.join("").length < 3) return [];
    const out = [];
    for (const f of this.unsearched()) {
      const words = plain(f.path.split("/").pop().replace(READABLE, "")).split(" ");
      if (want.every((x) => words.some((y) => y.startsWith(x)))) out.push({ f, s: words.length - want.filter((x) => words.includes(x)).length * 3 });
    }
    return out.sort((a, b) => a.s - b.s).slice(0, max).map((x) => x.f);
  },
  // Books and notes that treat a passage, the fullest treatment first.
  worksOn(ref, wanted) {
    const lo = code(ref.book, ref.chapter, ref.from || 0), hi = code(ref.book, ref.chapter, ref.from ? ref.to : 999), best = new Map();
    for (const rec of this.recs.values()) {
      if (!hasRange(rec.r, lo, hi) && !hasRange(rec.t, lo, hi)) continue;
      const w = this.workOf(rec.p);
      if (!w || !wanted(w) || !w.parts.some((x) => x.path === rec.p)) continue;
      const n = this.weigh(rec, ref.book, lo, hi);
      if (!(best.get(w)?.n >= n)) best.set(w, { w, n, main: hasRange(rec.t, lo, hi) || !!w.on?.has(ref.book), path: rec.p });
    }
    return [...best.values()].sort((a, b) => b.n - a.n);
  },

  // The file a link in a shelf's file points to, or null.
  async findLinked(file, from) {
    try { file = decodeURIComponent(file); } catch { /* an unescaped % */ }
    const bits = from.split("/").slice(0, -1);
    for (const x of file.split("/")) if (x === "..") bits.pop(); else if (x && x !== ".") bits.push(x);
    const here = bits.join("/"), known = new Set(this.outside);
    for (const p of READABLE.test(here) ? [here] : [`${here}.md`, here]) if (known.has(p)) return p;
    const name = lastName(file).replace(READABLE, "").toLowerCase(), shelf = this.shelfOf(from);
    const same = this.outside.filter((p) => lastName(p).replace(READABLE, "").toLowerCase() === name);
    return same.find((p) => this.shelfOf(p) === shelf) || same[0] || null;
  },
});

// Pictures beside a file outside the vault. They are lifted out before the text is drawn and put back after.
function takePictures(text, path) {
  const pics = [], dir = path.slice(0, path.lastIndexOf("/"));
  const hold = (all, alt, src) => {
    if (/^[a-z][a-z0-9+.-]+:|^[/\\]{2}/i.test(src)) return all;
    let p = src.split("#")[0];
    try { p = decodeURIComponent(p); } catch { /* an unescaped % */ }
    if (!/\.(?:png|jpe?g|gif|svg|webp|avif|bmp)$/i.test(p) || /^[/\\]{2}|\0/.test(p)) return all;
    pics.push({ alt, src: `${Platform?.resourcePathPrefix || "file:///"}${(p[0] === "/" ? p : `${dir}/${p}`).slice(1).split("/").map(encodeURIComponent).join("/")}` });
    return `\ue000${pics.length - 1}\ue001`;
  };
  text = text.replace(/!\[([^\]\n]*)\]\((?:<([^>\n]+)>|([^()\s]+))[^)\n]*\)/g, (all, alt, a, b) => hold(all, alt, a || b)).replace(/!\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]/g, (all, src, alt) => hold(all, alt || "", src));
  return { text, put(root) {
    if (!pics.length) return;
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
    for (let n; (n = tw.nextNode()); ) if (n.data.includes("\ue000")) nodes.push(n);
    for (const n of nodes) n.replaceWith(...n.data.split(/(\ue000\d+\ue001)/).filter(Boolean).map((bit) => { const x = bit[0] === "\ue000" && pics[parseInt(bit.slice(1), 10)]; return x ? h("img", { src: x.src, alt: /^(?:image|dec|shape description\b.*)$/i.test(x.alt) ? "" : x.alt, loading: "lazy" }) : bit; }));
  } };
}

// ---------------------------------------------------------------- "go to": one set of choices, for the sidebar and for the box over any note

const names = (ids, b) => ids.map((i) => tagOf(i, b)).join(", ");
const HERE = { book: 41, chapter: 15, from: 0, to: 0 };
const openBible = (r, bibles) => (view, mod) => view.go({ kind: "bible", ...strip(r), bibles }, { newTab: mod });
const openWork = (w) => (view, mod) => view.openWork(w, mod);
const openFile = (path) => (view, mod) => view.go({ kind: "doc", path, at: 0 }, { newTab: mod });
const workItem = (w) => ({ ic: w.src === "books" ? "book" : "file-text", title: w.title, note: w.author || (w.outside ? w.shelf : SOURCES.find((s) => s.id === w.src).short), run: openWork(w), extra: { stack: true } });

function quickItems(lib, raw, place, shown) {
  const cmp = typeof raw === "string" && /^\s*(?:compare|parallel)\s+(.+)$/i.exec(raw), q = typeof raw === "string" ? parseQuery(cmp && parseRef(cmp[1]) ? cmp[1] : raw) : raw;
  const out = [], here = place || HERE, first = q.q.split(/\s+/)[0].toLowerCase(), asked = /^(?:compare|parallel)$/.test(first) && (q.ref || q.tail);
  if ((cmp && q.ref) || asked) { const r = q.ref || q.tail; return [{ ic: "arrow-left-right", title: _t("{0} compared", refText(r)), note: names(compared(), r.book), run: openBible(r, compared()) }]; }
  const local = q.bibles, target = q.ref || here;
  if (local.length || (q.ref && !q.bibles.length)) out.push({ ic: "book-open", title: refText(target), note: names(local.length ? local : shown, target.book), run: openBible(target, local.length ? local : undefined) });
  if (q.ref && !q.ref.bare && !q.bibles.length) out.push(
    ...(BIBLE.has("inter") ? [{ ic: "align-justify", title: _t("{0} interlinear", refText(q.ref)), note: _t("{0} word by word", origName(q.ref.book)), run: openBible(q.ref, ["inter"]), wide: true }] : []),
    { ic: "arrow-left-right", title: _t("{0} compared", refText(q.ref)), note: names(compared(), q.ref.book), run: openBible(q.ref, compared()), wide: true });
  if (q.bibles.length || (q.ref && !q.ref.bare) || /"/.test(q.q)) return out;
  const want = plain(q.q).split(" ");
  for (const b of BIBLES) {
    const words = plain(`${b.tag} ${b.name} bible`).split(" ");
    if (want.join("").length < 2 || !want.every((x) => words.some((y) => y.startsWith(x)))) continue;
    out.push({ ic: "book-open", title: b.name, note: tagOf(b.id, here.book), run: openBible(here, b.id === "orig" ? ["prime", "orig"] : [b.id]) });
  }
  for (const w of lib.findWorks(q.q, 5)) out.push(workItem(w));
  // Then the open library's, but for those that stand in the vault.
  for (const x of lib.plugin.catalog?.find(q.q, 12).filter((x) => !lib.ownCopies(x).some((m) => m.named)).slice(0, 5) || []) out.push({ ic: "book", title: x.title, note: x.author, run: (view, mod) => { view.remember(); return view.openBook(x, null, { newTab: mod }); }, extra: { stack: true } });
  for (const l of lib.findLemmas(q.q, 4)) out.push({ ic: "languages", title: `${l.x[0]}  ${l.x[1]}`, note: l.x[2], run: (view, mod) => view.go({ kind: "word", id: l.id }, { newTab: mod }) });
  for (const f of lib.findFiles(q.q, 4)) out.push({ ic: "file-text", title: f.basename, note: f.path.split("/").slice(0, -1).join("/") || _t("Vault"), run: openFile(f.path), extra: { stack: true } });
  return out;
}

// With nothing typed: the passage now open three ways, then what is kept and what is opened most.
function startItems(lib, data, place, shown) {
  const here = place || HERE, works = lib.allWorks(), seen = new Set();
  const often = Object.entries(data.opened).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  return [
    { ic: "book-open", title: refText(strip(here)), note: names(shown, here.book), run: openBible(here) },
    ...(BIBLE.has("inter") ? [{ ic: "align-justify", title: _t("{0} {1} interlinear", bookName(here.book), here.chapter), note: _t("{0} word by word", origName(here.book)), run: openBible(here, ["inter"]) }] : []),
    { ic: "arrow-left-right", title: _t("{0} {1} compared", bookName(here.book), here.chapter), note: names(compared(), here.book), run: openBible(here, compared()) },
    ...[...data.pins, ...often].filter((k) => works.has(k) && !seen.has(k) && seen.add(k)).slice(0, 12).map((k) => workItem(works.get(k))),
  ];
}

class QuickOpen extends (SuggestModal || class {}) {
  constructor(plugin) {
    super(plugin.app);
    this.plugin = plugin;
    this.limit = 40;
    this.setPlaceholder(_t("Passage, translation, book or file"));
    this.setInstructions?.([{ command: "john 3:16 greek", purpose: _t("a passage in a translation") }, { command: "↵", purpose: "open" }, { command: "⌘↵", purpose: _t("open in a new tab") }]);
    this.scope?.register(["Mod"], "Enter", (e) => { this.selectActiveSuggestion?.(e); return false; });
    this.modalEl?.classList.add("lib-quick");
  }
  getSuggestions(q) {
    const { lib, data } = this.plugin, view = this.plugin.app.workspace.getLeavesOfType(VIEW)[0]?.view, lead = view?.leader && (view.reader?.place?.kind === "bible" ? view.reader : view.leader());
    const place = lead?.place || data.last, shown = data.bibles.filter((b) => BIBLE.has(b));
    return q.trim() ? quickItems(lib, q, place, shown.length ? shown : ["prime"]) : startItems(lib, data, place, shown.length ? shown : ["prime"]);
  }
  renderSuggestion(x, el) { el.classList.add("lib-quick-row"); el.append(icon(x.ic), h("span.lib-quick-t", { text: x.title }), h("span.lib-quick-n", { text: x.note })); }
  onChooseSuggestion(x, e) {
    const mod = !!Keymap.isModEvent(e);
    this.plugin.show().then(async (view) => { await x.run(view, mod); view.reader?.pageEl.focus({ preventScroll: true }); }).catch((err) => { console.error("Library: go to", err); new Notice(_t("That couldn't be opened.")); });
  }
}

// ---------------------------------------------------------------- the Library page: every title, by shelf

Object.assign(Reader.prototype, {
});

Object.assign(LibraryView.prototype, {
  // A link inside a book: to a heading in it, or to another file on the same shelf.
  async openInside(href, from, mod, words = "") {
    const cut = href.indexOf("#"), file = cut < 0 ? href : href.slice(0, cut), mark = cut < 0 ? "" : href.slice(cut + 1);
    const path = file ? await this.lib.findLinked(file, from) : from;
    if (!path) return void new Notice(_t("That link leads to a file that isn't on your shelves."));
    if (!mark) return this.go({ kind: "doc", path, at: 0 }, { newTab: mod });
    let name = mark;
    try { name = decodeURIComponent(mark); } catch { /* an unescaped % */ }
    const heads = await this.lib.headingsOf(this.lib.workOf(path) || { key: path, parts: [{ path, part: 0 }] }), bareWords = (s) => plain(s).replace(/^(?:(?:chapter|part|section) )?(?:\d+|[ivxlc]+) /, "");
    const said = bareWords(words), at = heads.find((x) => plain(x.text) === plain(name)) || (said && (heads.find((x) => bareWords(x.text) === said) || (said.length > 7 && heads.find((x) => plain(x.text).includes(said)))));
    if (at) return this.go({ kind: "doc", path: at.path, at: at.at }, { newTab: mod });
    // No heading says it: a line that says the same as the link, and nothing else.
    if (said.length > 3) for (const x of (this.lib.workOf(path) || { parts: [{ path }] }).parts) {
      const text = await this.lib.read(x.path);
      for (const m of text.matchAll(/^[^\n[]{3,200}$/gm)) if (bareWords(tidy(m[0])) === said) return this.go({ kind: "doc", path: x.path, at: m.index }, { newTab: mod });
    }
    if (path[0] !== "/" && (file || mark[0] === "^")) return this.app.workspace.openLinkText(href, from, "tab");
    if (file) return this.go({ kind: "doc", path, at: 0 }, { newTab: mod });
    new Notice(_t("This book doesn't say where that link goes. Try Contents."));
  },
  // The first forty books citing a passage are read at once. Any other is read when its row is drawn or opened.
  async readNow(d) {
    if (!d.unread) return;
    const ref = this.query.ref || this.query.tail, w = this.lib.workOf(d.path), hit = ref && w && (await this.lib.placeIn({ ...w, parts: w.parts.filter((x) => x.path === d.path) }, ref));
    d.unread = false;
    if (!hit) return;
    const text = await this.lib.read(d.path), at = { at: hit.at, end: hit.at + 1 };
    d.best = at;
    d.snippet = snippet(text, bodyStart(text), at);
  },
  readLater(d, el) {
    const run = this.run;
    this.reading = (this.reading || Promise.resolve()).then(async () => {
      if (run !== this.run || !el.isConnected) return;
      await this.readNow(d);
      el.replaceChildren(marked(d.snippet, d.terms));
      await pause();
    }).catch((e) => console.error("Library: could not read", d.path, e));
  },
});

// ---------------------------------------------------------------- the interlinear

const SHORT = { noun: "noun", feminine: "fem", masculine: "masc", neuter: "neut", singular: "sg", plural: "pl", dual: "dual", nominative: "nom", genitive: "gen", dative: "dat", accusative: "acc", vocative: "voc", absolute: "abs", construct: "constr", definite: "def",
  present: "pres", imperfect: "impf", future: "fut", aorist: "aor", perfect: "perf", pluperfect: "plup", active: "act", middle: "mid", passive: "pass", deponent: "dep", indicative: "ind", subjunctive: "subj", optative: "opt", imperative: "impv", infinitive: "inf", participle: "ptc", consecutive: "consec",
  pronoun: "pron", adjective: "adj", preposition: "prep", conjunction: "conj", adverb: "adv", particle: "part", personal: "pers", demonstrative: "dem", relative: "rel", interrogative: "interr", possessive: "poss", reflexive: "refl", indefinite: "indef", reciprocal: "recip", numerical: "num" };
const shortParse = (p) => p.replace(/definite article/, "art").replace(/ either gender/g, "").replace(/either gender /g, "").replace(/([123])(?:st|nd|rd)(?: singular)?(?: person)+/g, "$1").replace(/middle or passive/g, "mid/pass").replace(/conjunction\+/g, "conj ").replace(/[a-z]+/gi, (w) => SHORT[w] || w).replace(/,/g, "").replace(/\s+/g, " ").trim();
// One word: as it stands, how it sounds, its dictionary form, what it means here, and its parsing.
function interWord(i, form, gloss, parse, lex, he) {
  return h("span.lib-iw", { "data-i": i, title: _parse(parse) || null }, h("b", { text: form[0] }), h("i", { dir: "ltr", text: form[1] }),
    h("em.lib-iw-l", { lang: he ? "he" : "el", text: lex?.[0] || "\u00a0" }), h("span", { dir: "ltr", text: gloss || "\u00a0" }), h("small.lib-iw-p", { dir: "ltr", text: _short(shortParse(parse || "")) || "\u00a0" }));
}

// ---------------------------------------------------------------- commands, menus and settings

function setUpShelves(plugin) {
  const { app, lib } = plugin;
  lib.useFolders();
  // The Library's page, opened if it isn't yet.
  plugin.show = async () => {
    const { workspace } = app;
    let leaf = workspace.getLeavesOfType(VIEW)[0];
    if (!leaf) { leaf = workspace.getLeaf("tab"); await leaf.setViewState({ type: VIEW, active: true }); }
    await leaf.loadIfDeferred?.();
    workspace.revealLeaf(leaf);
    return leaf.view;
  };
  plugin.openPath = async (path) => {
    if (/^(?:[/\\]{2}|\\)/.test(path)) return void new Notice(_t("The Library doesn't open files on another computer."));
    if (lib.inVault(path)) path = path.slice(lib.vaultPath().length + 1);
    if (isPrivate(path)) return void new Notice(_t("That folder is private. The Library never opens it."));
    if (!READABLE.test(path) && !lib.recs.has(path)) return void new Notice(PDF.test(path) ? _t("The words of this PDF aren't here yet, or it is a scan with no words in it.") : _t("The Library reads Markdown and plain text files."));
    const view = await plugin.show();
    return view.go({ kind: "doc", path, at: 0 });
  };
  const bible = (bibles) => async () => {
    if (bibles[0] === "inter" && !BIBLE.has("inter")) return void needStudy(plugin); const view = await plugin.show(), lead = view.reader?.place?.kind === "bible" ? view.reader : view.leader(); return view.go({ kind: "bible", ...strip(lead?.place || plugin.data.last || HERE), bibles }); };
  plugin.addCommand({ id: "go-to", name: _t("Go to a passage, translation, book or file"), callback: () => new QuickOpen(plugin).open() });
  plugin.addCommand({ id: "interlinear", name: _t("Open the Greek and Hebrew interlinear"), callback: bible(["inter"]) });
  plugin.addCommand({ id: "compare", name: _t("Compare translations"), callback: () => bible(compared())() });
  plugin.registerEvent(app.workspace.on("file-menu", (menu, file) => {
    if (!file?.path || file.path === "/" || isPrivate(file.path)) return;
    if (file.children && EDITION.everywhere) { const f = file.path, no = (plugin.data.leftOut || []).includes(f), out = no || !sourceOf(`${f}/x.md`); menu.addItem((m) => m.setTitle(out ? _t("Search this folder in the library") : _t("Leave this folder out of the library")).setIcon("library").onClick(async () => { if (out && !no) new Notice(await lib.addFolder(f)); else await lib.leaveOut(f, !out); })); }
    else if (file.children) { if (!sourceOf(`${file.path}/x.md`)) menu.addItem((m) => m.setTitle(_t("Search this folder in the Library")).setIcon("library").onClick(async () => new Notice(await lib.addFolder(file.path)))); }
    else if (READABLE.test(file.path) || (PDF.test(file.path) && lib.recs.has(file.path))) menu.addItem((m) => m.setTitle(_t("Open in the Library")).setIcon("library").onClick(() => plugin.openPath(file.path)));
  }));
  for (const x of EDITION.parts) x.setUp(plugin);
}

// The passage a link to a chapter names: [[Psalm 121#3]] is verse 3. When the link's words give a range in that chapter
// ("Psalm 121:3-4"), the whole range. Null for a link to a note.
function linkedPassage(app, href, words) {
  let link = href;
  try { link = decodeURIComponent(href); } catch { /* an unescaped % */ }
  const [name, mark = ""] = link.split("#"), file = app.metadataCache.getFirstLinkpathDest(name.replace(/^\/+/, ""), "");
  const typed = file ? null : parseRef(name); // no such note: [[Psalm 121:3]]
  const ref = typed && !typed.bare ? typed : null;
  if (!ref || !BOOKS[ref.book]) return null;
  if (/^\d+$/.test(mark)) ref.from = ref.to = +mark;
  const said = parseRef(words || "");
  return said && said.book === ref.book && said.chapter === ref.chapter && said.from && (!ref.from || said.from === ref.from) ? { ...ref, from: said.from, to: said.to } : ref;
}

// A Bible link clicked in one of Copilot's panes opens here. With Cmd or the middle button it does what it always did, and
// links to notes are left to Copilot.
function catchCopilotLinks(plugin) {
  const { app } = plugin;
  const onClick = (e) => {
    if (e.button || Keymap.isModEvent(e)) return;
    const a = e.target?.closest?.("a.internal-link");
    if (!a?.closest('.workspace-leaf-content[data-type^="copilot"]')) return;
    const ref = linkedPassage(app, a.getAttribute("data-href") || a.getAttribute("href") || "", a.textContent);
    if (!ref) return;
    e.preventDefault();
    e.stopPropagation();
    plugin.show().then((view) => view.go({ kind: "bible", ...ref, bibles: ["prime"] })).catch((err) => { console.error("Library: link from Copilot", err); new Notice(_t("The Library couldn't open that passage.")); });
  };
  plugin.registerDomEvent(document, "click", onClick, true);
  plugin.registerEvent(app.workspace.on("window-open", (w) => plugin.registerDomEvent(w.doc, "click", onClick, true)));
}

class PickFolder extends (SuggestModal || class {}) {
  constructor(tab, out) { super(tab.app); this.tab = tab; this.out = out; this.setPlaceholder(_t("A folder in this vault")); }
  getSuggestions(q) { const want = q.toLowerCase(); const { lib, app } = this.tab.plugin, all = this.out ? [...new Set(app.vault.getMarkdownFiles().filter((f) => sourceOf(f.path)).flatMap((f) => { const d = f.path.split("/").slice(0, -1); return d.map((_, i) => d.slice(0, i + 1).join("/")); }))].sort((a, b) => a.localeCompare(b)) : lib.freeFolders(); return all.filter((f) => f.toLowerCase().includes(want)); }
  renderSuggestion(f, el) { el.textContent = f; }
  async onChooseSuggestion(f) { if (this.out) await this.tab.plugin.lib.leaveOut(f); else new Notice(await this.tab.plugin.lib.addFolder(f)); this.tab.display(); }
}

function shelfSettings(el, tab) {
  const { plugin } = tab, { lib } = plugin, gone = (b, what, f) => b.setIcon("x").setTooltip(_t("Remove {0}", what)).onClick(async () => { await f(); tab.display(); });
  const mine = PRIVATE.filter((f) => plugin.app.vault.getAbstractFileByPath(f) || plugin.app.vault.getMarkdownFiles().some((x) => x.path.startsWith(`${f}/`)));
  if (EDITION.everywhere) {
    new Setting(el).setName(_t("Folders in this vault")).setDesc(_t("Your whole vault is searched, and stays on this {0}. Folders with names like Private, Journal or Meetings are left out unless you add them, and you can leave out any other.", device())).addButton((b) => b.setButtonText(_t("Add a folder")).onClick(() => new PickFolder(tab).open())).addButton((b) => b.setButtonText(_t("Leave one out")).onClick(() => new PickFolder(tab, true).open()));
    for (const f of plugin.data.folders || []) new Setting(el).setName(f).setDesc(_t("Added")).addExtraButton((b) => gone(b, f, () => lib.removeFolder(f)));
    if (PRIVATE.length) new Setting(el).setName(_t("Never read")).setDesc(_t("{0}, wherever they are.", PRIVATE.join(_t(" and "))));
    for (const f of plugin.data.leftOut || []) new Setting(el).setName(f).setDesc(_t("Left out")).addExtraButton((b) => gone(b, f, () => lib.leaveOut(f, false)));
  } else new Setting(el).setName(_t("Folders in this vault")).setDesc(_t("Searched: {0}.{1}", [...FOLDER_SOURCE.keys()].filter((f) => f && lib.wanted().some((x) => x.path.startsWith(`${f}/`))).join(", ") || _t("none yet"), mine.length ? _t(" {0} {1} never read.", mine.join(_t(" and ")), mine.length > 1 ? "are" : "is") : ""))
    .addButton((b) => b.setButtonText(_t("Add a folder")).onClick(() => new PickFolder(tab).open()));
  if (!EDITION.everywhere) for (const f of plugin.data.folders || []) new Setting(el).setName(f).addExtraButton((b) => gone(b, f, () => lib.removeFolder(f)));
  for (const x of EDITION.parts) x.settings(el, tab);

}
