// ---------------------------------------------------------------- iPads, iPhones and other touch screens
// Everything that is different there, in one place. On a computer nothing here runs. What changes with it:
// - signing in comes back by a link that opens Obsidian, because nothing on a phone can wait at an address of its own;
// - holding a word lets the system choose it, and the bar of tools stands at the foot of the page, clear of the system's own;
// - what is copied is handed over while the finger is still on the button, which is the only time the system takes it;
// - how the screen is laid out is kept on the device, so a phone doesn't rearrange the computer that shares its notes.

const onTouch = () => !!Platform?.isMobile, onPhone = () => !!Platform?.isMobile && !!Platform.isPhone;
// "this computer", or what it is.
const device = () => (!onTouch() ? _t("touch|computer") : Platform.isIosApp ? (Platform.isTablet ? "iPad" : "iPhone") : Platform.isTablet ? "tablet" : _t("touch|phone"));

// ------------------------------------------------------------ signing in
// The browser is another app here, and the system may close Obsidian while it is open: someone reads a code in their mail,
// and comes back to an Obsidian that starts again. So what the sign-in needs to be finished is put away in Obsidian's
// secret store, for twenty minutes, and wiped the moment it is used. The way back is obsidian://christian-library-signed-in.
// Any app or page can open such a link, so it counts only with the random word this device made for this one sign-in and
// the library's own name on it; and the code in it is worth nothing without the second random word, which never leaves here.

const BACK = "christian-library-signed-in", PENDING = `${KEYCHAIN}-pending`, SIGN_IN_FOR = 20 * 60000;

// Whether a sign-in may come back by a link. On a computer it does when the plugin's own number is used (Live.isOwn()).
const byLink = () => onTouch() || !!EDITION.app;

Object.assign(Live.prototype, {
  // The sign-in that is under way, if there is one. Give it something to put away, or null to wipe it.
  underWay(x) {
    const store = this.app.secretStorage;
    if (x !== undefined) { this.asked = x; try { store.setSecret(PENDING, x ? JSON.stringify(x) : ""); } catch (e) { console.error("Library: the sign-in can't be put away; it holds while Obsidian stays open", e); } return x; }
    if (this.asked) return this.asked;
    try { return JSON.parse(store.getSecret(PENDING) || "null"); } catch { return null; }
  },
  // What signInWith() has found out goes in; it ends when the link has come back and the library has answered.
  async signInByLink({ step, code, done, fail, about, at, state, proof, hash, opened = (page) => new Notice(signInTip(page, this), 20000) }) {
    const back = `obsidian://${BACK}`, app = await step(this.newApp(at, back)), page = this.signInPage(at, app, back, hash, state, about);
    const mine = this.underWay({ state, proof, back, host: this.host, client: app.client_id, token: at.token_endpoint, issuer: at.issuer, own: !!at.own, named: at.authorization_response_iss_parameter_supported === true, resource: about.resource, until: Date.now() + SIGN_IN_FOR });
    const late = setTimeout(() => fail(new LiveError("signin", _t("Signing in took too long. Try again."))), SIGN_IN_FOR);
    this.waiting = { done, fail };
    try { openBrowser(page); opened?.(page); await code; }
    finally { clearTimeout(late); this.waiting = null; this.finishing = null; if (this.asked === mine) this.underWay(null); }
  },
  // The link has come back, to the Obsidian that was waiting for it or to one that has started again since.
  async cameBack(q) {
    const p = this.underWay(), say = (t) => { if (this.waiting) this.waiting.fail(new LiveError("signin", t)); else new Notice(t, 8000); };
    if (!p || typeof q?.state !== "string" || q.state !== p.state || p.host !== this.host) { // not this device's sign-in: whatever is under way stays as it is
      if (!this.waiting) new Notice(this.on ? _t("You're signed in already.") : _t("That sign-in has ended. Press Sign in to start again."), 8000);
      return;
    }
    this.underWay(null); // it counts once, whatever comes of it
    if (!(p.until > Date.now())) return say(_t("Signing in took too long. Try again."));
    if (!q.code || typeof q.code !== "string" || (q.iss ? q.iss !== p.issuer : p.named) || !this.good(p.token)) return say(_t("You weren't signed in. Try again."));
    const turn = (this.finishing = {});
    try {
      const got = await this.trade(p, q.code);
      if (this.finishing !== turn) return; // stopped meanwhile
      this.signedIn({ host: p.host, client: p.client, token: p.token, resource: p.resource, ...got });
      if (this.waiting) return this.waiting.done();
      new Notice(_t("You're signed in to the Christian Open Library."));
      await this.plugin.show();
    } catch (e) {
      console.error("Library: sign-in", e);
      if (this.finishing === turn) say(e.kind === "offline" ? e.message : _t("Signing in didn't finish. Try again."));
    } finally { if (this.finishing === turn) this.finishing = null; }
  },
  // An app that has just come to the front often finds its first request cut off, so it asks more than once.
  async trade(p, code) {
    for (let i = 0; ; i++) {
      try { return await this.token(p.token, { grant_type: "authorization_code", code, client_id: p.client, code_verifier: p.proof, ...(p.own ? {} : { redirect_uri: p.back, resource: p.resource }) }); }
      catch (e) { if (e.kind !== "offline" || i > 1) throw e; await nap(1200 * (i + 1)); }
    }
  },
});

// While the browser is open: what to do there, and a button for when it didn't open by itself.
const signInTip = (page, live, bySelf) => {
  const d = document.createDocumentFragment(), link = (text, onclick) => h("button.lib-more.lib-open-page", { type: "button", text, onclick });
  d.append(onTouch() ? _t("Sign in on the page that opens. When it asks to go back to Obsidian, tap Open. ") : bySelf ? _t("Your browser is open again. Finish signing in there, then come back here. The page may call this app unverified. You can allow it. ") : live?.otherWay ? _t("Your browser is open. Sign in there, and let it open Obsidian when it asks. ") : _t("Your browser is open. Finish signing in there, then come back here. "), link(_t("Open the page"), () => openBrowser(page)));
  if (!onTouch() && !bySelf && live?.otherWay) d.append(" ", link(_t("Obsidian didn't open?"), () => live.otherWay?.()));
  return d;
};
function whileSigningIn(say, live) {
  if (!byLink()) { say.textContent = _t("Your browser is open. Finish signing in there, then come back here."); return undefined; }
  say.textContent = _t("Opening the sign-in page…");
  return (page, bySelf) => say.replaceChildren(signInTip(page, live, bySelf));
}

// ------------------------------------------------------------ what belongs to this screen
// A vault can be the same on a computer and a phone, and with it the plugin's settings file. The open tabs, the widths and
// the size of the letters are this screen's own: they stay on the device, and what the file says about them is left as it was.

const SCREEN = ["layout", "last", "closed", "side", "sideIn", "hideSide", "beside", "ratio", "thirds", "size", "noTools", "noTrail"], SCREEN_KEY = "christian-library-screen";
// A computer keeps only the open pages to itself. Otherwise its settings file would be written anew with every page turned.
const screenKeys = () => (onTouch() ? SCREEN : ["layout", "last"]);
function takeScreen(plugin) {
  const d = plugin.data, mine = plugin.app.loadLocalStorage?.(SCREEN_KEY);
  plugin.theirs = {};
  for (const k of screenKeys()) if (k in d) plugin.theirs[k] = d[k];
  // The first time, it opens where the computer was reading, with one page on it. A phone keeps its few lines for the text.
  const own = mine || (onTouch() ? { last: d.last, size: d.size, ...(onPhone() ? { noTools: true, noTrail: true } : null) } : { last: d.last, layout: d.layout });
  for (const k of screenKeys()) { if (own[k] === undefined) delete d[k]; else d[k] = JSON.parse(JSON.stringify(own[k])); }
  if (!d.size) d.size = DEFAULTS.size;
}
// What goes into the settings file.
function toShare(plugin) {
  const out = { ...plugin.data }, mine = {};
  for (const k of screenKeys()) { if (out[k] !== undefined) mine[k] = out[k]; if (plugin.theirs && k in plugin.theirs) out[k] = plugin.theirs[k]; else delete out[k]; }
  plugin.app.saveLocalStorage?.(SCREEN_KEY, mine);
  return out;
}
// Settings of this screen, which another device's file never changes and which are no news for it (src/synced.js).
const staysHere = (k) => screenKeys().includes(k);
// Turned off or removed, the plugin leaves nothing of its own on this device but the notes. The index of the vault goes when
// it is turned off (it is made anew when it comes back). The sign-in and this screen's tabs go only when it is removed.
function leaveNothing(plugin) {
  const { app, manifest, lib, live } = plugin, here = () => app.plugins?.plugins?.[manifest.id];
  setTimeout(async () => { // later, because an update turns it off and on again at once
    try {
      if (here()) return;
      await lib.store.remove();
      if (!manifest.dir || await app.vault.adapter.exists(manifest.dir) || here()) return;
      await Sources.set(app, false).catch((e) => console.error("Library: AGENTS.md", e)); // its links would lead nowhere now
      live.underWay(null); live.hold(null); for (const k of new Set([...lib.online.values()].map((x) => x.about.secret))) app.secretStorage?.deleteSecret?.(k);
      for (const k of [KEYCHAIN, PENDING]) app.secretStorage?.deleteSecret?.(k);
      for (const k of [SCREEN_KEY, HAD, "christian-library-bibles-read", "christian-open-library-bible-device", PDF_NOW]) app.saveLocalStorage?.(k, null);
      for (const k of [LANGUAGE_KEPT, FOUND]) window.localStorage.removeItem(k);
    } catch (e) { console.error("Library: something was left behind", e); }
  }, 10000);
}
// Whether this device was signed in before, so that a phone isn't told that a sign-in has run out which only the computer had.
const HAD = "christian-library-signed-before";
const signedBefore = (plugin) => plugin.app.loadLocalStorage?.(HAD) ?? (onTouch() ? false : !!plugin.data.live.had);
const noteSignedIn = (plugin, yes) => { plugin.app.saveLocalStorage?.(HAD, yes); if (!onTouch()) { plugin.data.live.had = yes; plugin.keep(); } };

// ------------------------------------------------------------ one page at a time
// Where there is no room for two pages side by side, all of them are tabs of one. A tablet turned on its side gets them back.

const NARROW = 720; // as in styles.css
{
  const { presets, setLayout } = LibraryView.prototype, { drawStrip } = Pane.prototype;
  Object.assign(LibraryView.prototype, {
    narrow() { const w = this.contentEl.clientWidth; return onTouch() && w > 0 && w <= NARROW; },
    fold() {
      if (this.narrow()) {
        if (this.panes.length < 2) return;
        const { beside } = this.opts;
        this.folded = this.panes.slice(1).map((p) => p.readers.slice());
        this.split(false); this.opts.beside = beside; this.drawLinks();
      } else if (this.folded && onTouch() && this.contentEl.clientWidth) {
        const sets = this.folded, front = this.reader; this.folded = null;
        for (const set of sets) {
          const here = set.filter((r) => r.pane === this.panes[0] && this.readers().includes(r));
          if (!here.length || here.length >= this.panes[0].readers.length) continue;
          const p = this.addPane(); here.forEach((r) => p.adopt(r));
        }
        if (front) this.focusPane(front.pane);
        this.drawLinks(); this.saveLayout();
      }
    },
    setLayout(layout) { this.folded = null; setLayout.call(this, layout); this.fold(); },
    presets() {
      const set = presets.call(this);
      if (!onTouch()) return set;
      const two = set.two;
      // Two Bibles in one page: each verse in both, one under the other.
      set.two = () => { if (!this.narrow()) return two(); this.bibleOnly(); const r = this.panes[0].cur, b = [...new Set([r.bibles[0], ...compared(), "kjv"])].filter((x) => BIBLE.has(x)).slice(0, 2); return r.go({ ...strip(r.place), kind: "bible", bibles: b }, { keep: true }); };
      return Object.fromEntries(Object.entries(set).map(([k, run]) => [k, async () => { const x = await run(); this.fold(); return x; }]));
    },
  });
  Pane.prototype.drawStrip = function () {
    drawStrip.call(this);
    if (!onTouch()) return;
    const on = this.strip.querySelector('.lib-t[aria-selected="true"]');
    if (on) { const a = on.getBoundingClientRect(), b = this.strip.getBoundingClientRect(); if (a.left < b.left) this.strip.scrollLeft -= b.left - a.left + 8; else if (a.right > b.right - 88) this.strip.scrollLeft += a.right - b.right + 96; }
  };
}

// ------------------------------------------------------------ what stands over a page on a phone
// One row: the menu, back, where you are, and three dots with everything else under its name. Where you are is a button to the
// books and chapters, or to the contents of a book. Only a search box and the size of the letters open a row of their own.

const PHONE_WORDS = new Map([[_t("Copy"), _t("Copy verses")], [_t("Passage"), _t("Passage guide")], [_t("Exegesis"), _t("Exegesis guide")], [_t("Sermon"), _t("Sermon guide")]]);
const toolRows = (tools = []) => tools.map((x) => (typeof x?.row === "function" ? x.row() : x?.row)).filter(Boolean).map(([t, ic, run]) => [PHONE_WORDS.get(t) || t, ic, run]);
Object.assign(Reader.prototype, {
  phoneFrame({ lead, parts, more, trail, where, extra }) {
    const bible = this.place?.kind === "bible" || !where, close = () => rows.forEach((r) => { r.hidden = true; });
    const row = (n) => h("div.lib-bar2.lib-phone-row", { role: "group", "aria-label": _t(`tool|${n}`), hidden: true }, parts[n], iconButton("x", _t("Close"), close, ".lib-row-x"));
    const rows = ["Search", "Display"].map(row), open = (i) => () => { close(); rows[i].hidden = false; rows[i].querySelector("input[type=text]")?.focus(); };
    const named = (n) => toolRows(parts[n]);
    const list = () => [...named("Read").map((x) => (bible && x[0] === _t("Contents") ? [_t("Books and chapters"), ...x.slice(1)] : x)), null, ...named("Guides"), null, [bible ? _t("Search the Bible") : _t("Search this book"), "search", open(0)], [_t("Text size and display"), "a-large-small", open(1)], null,
      this.future.length ? [_t("Forward"), "chevron-right", () => this.forward()] : false, ...(typeof more === "function" ? more() : more)].filter((x) => x !== false);
    if (!bible) { // the title of the book, and under it where in the book this is
      const go = () => (["toc", "livetoc"].includes(this.place?.kind) && this.past.length ? this.back() : where());
      lead = [h("div.lib-where.lib-where-book", { role: "button", tabindex: "0", title: _t("Contents"), onclick: go, onkeydown: (e) => { if (e.key === "Enter") go(); } }, trail)];
    }
    this.barEl.replaceChildren(h("div.lib-bar1", null, this.nav(), ...lead, extra || "", this.moreTool(list)), ...rows);
  },
  // The passage, as a button to the books and chapters. A passage can be typed there too.
  passageButton(name) { return h("button.lib-where", { type: "button", "aria-label": _t("Choose a book and chapter"), onclick: () => this.go({ kind: "contents", book: this.place.book }) }, h("span", { text: name }), icon("chevron-down")); },
  // What drops down from a tool on a computer has a sheet of its own here. `box` fills `list` when it is opened.
  phoneSheet(title, list, box) {
    const m = new Modal(this.app);
    m.contentEl.classList.add("lib-root", "lib-copy", "lib-sheet");
    list.addEventListener("click", (e) => { if (e.target.closest("button, a")) m.close(); });
    box.addEventListener("toggle", () => { m.contentEl.append(h("h2", { text: title }), list); m.open(); }, { once: true });
    box.open = true;
    if (!box.isConnected) box.dispatchEvent(new Event("toggle"));
  },
});
Object.assign(LibraryView.prototype, {
  // The last rows of the menu, each by its name. On a wider screen these are the two rows of buttons under it.
  phoneFoot() {
    const row = (ic, t, run) => this.goRow(ic, t, "", run, { leaves: true });
    const [t, ic, run] = this.account();
    return [
      row("layout-panel-left", _t("Layouts"), () => this.layoutMenu({ target: this.listEl })),
      row("settings", _t("Settings"), () => this.settings()),
      row("list-checks", _t("Setup guide"), () => this.startSetup()),
      row("message-square", _t("Send an idea or a problem"), () => new IdeasModal(this.plugin).open()),
      row("heart", _t("Support the library"), () => openBrowser(GIVE.page)),
      row(ic, t, run),
    ];
  },
});

// ------------------------------------------------------------ choosing words

// What a view listens for on a touch screen. The system chooses the words and draws its handles; when they have come to
// rest, the bar comes up.
// Obsidian brings its bar back at any press of the mouse, and a tap counts as one. A tap on this bar shouldn't.
function hideNav(bar) { document.body.classList.add("is-hidden-nav"); bar.onmousedown = (e) => e.stopPropagation(); }
function fitTouch(view) {
  if (!onTouch()) return;
  const doc = view.contentEl.ownerDocument;
  let late = 0, wide = 0;
  const room = new ResizeObserver(() => { const w = view.contentEl.clientWidth; if (w === wide) return; wide = w; view.fold(); });
  room.observe(view.contentEl); view.register(() => room.disconnect());
  view.register(() => doc.querySelectorAll(".lib-m2, .lib-m2-back").forEach((x) => x.remove())); // a menu doesn't outlive its page
  view.registerDomEvent(doc, "selectionchange", () => {
    clearTimeout(late);
    late = setTimeout(() => {
      const s = doc.getSelection(), at = s?.rangeCount && !s.isCollapsed && String(s).trim() ? s.getRangeAt(0).commonAncestorContainer : null;
      for (const r of view.readers()) { if (at && !r.el.hidden && r.pageEl.contains(at)) r.copying.wordsChosen(); else r.copying.wordsLeft(); }
    }, 280);
  });
  // On a phone Obsidian's own bar floats over the foot of the page. It goes away while someone reads on, and comes back as
  // they turn back or tap, the way it does over a note.
  if (onPhone()) {
    let y = null; const { body } = doc, on = (type, fn) => view.registerDomEvent(view.contentEl, type, fn, { passive: true });
    on("touchstart", (e) => { const el = e.touches.length === 1 && e.target.closest?.(".lib-page"); y = el && el.scrollHeight - el.clientHeight > 200 ? e.touches[0].clientY : null; });
    on("touchmove", (e) => {
      const now = e.touches[0].clientY; if (y === null || Math.abs(now - y) < 14 || view.readers().some((r) => r.copying.barEl)) return;
      body.classList.toggle("is-hidden-nav", now < y); y = now;
    });
    view.register(() => body.classList.remove("is-hidden-nav"));
  }
  // A phone can end an app without a word while it is out of sight, so what was marked in the last moment is saved as it goes.
  view.registerDomEvent(doc, "visibilitychange", () => { if (doc.visibilityState === "hidden") view.plugin.keepNow(true); });
}

Object.assign(Copying.prototype, {
  wordsChosen() {
    const s = winNow().getSelection();
    this.held = s.getRangeAt(0).cloneRange();
    this.showBar();
    // The system's own Copy asks for the words at once and doesn't wait, so they are made ready.
    const words = String(s), c = this.bible ? this.chosen() : null;
    this.ready = null;
    if (c) this.chosenOut(c).then((out) => { if (out) this.ready = { words, out }; }).catch((e) => console.error("Library: words not made ready", e));
  },
  wordsLeft() { if (this.barEl?.dataset.words) this.hideBar(); },
  // A press on a button can let go of the words that were chosen. They are taken up again before anything is done with them.
  regain() {
    const s = winNow().getSelection(), r = this.held;
    if (!onTouch() || !r || !s.isCollapsed || r.collapsed || !this.reader.pageEl.contains(r.commonAncestorContainer)) return;
    s.removeAllRanges(); s.addRange(r);
  },
  // The system's own Copy: Scripture with its reference, a book's words as they stand.
  copyNow(e) {
    const words = String(winNow().getSelection()), out = !words || !e.clipboardData ? null : this.bible ? (this.ready?.words === words ? this.ready.out : null) : this.chosenQuote() ? this.quoteOut(true)?.out : null;
    if (!out) return; // the system copies the plain words itself
    e.preventDefault(); e.stopPropagation();
    e.clipboardData.setData("text/html", out.html); e.clipboardData.setData("text/plain", out.text);
  },
  // What the right-click menu says about the word under the pointer, for a word that was held or tapped.
  async wordsUnder(c) {
    const { reader } = this, none = { rows: [], printed: null }, said = String(winNow().getSelection()).trim(), one = /^[\p{L}\p{M}’'-]+$/u.test(said);
    if (!this.bible) return none;
    let sec, v, toks = null, word = "";
    if (c) {
      if (c.cut.size !== 1) return none;
      const [[k, [a, z]]] = c.cut, p = uncode(k), first = winNow().getSelection().getRangeAt(0).startContainer;
      v = p.v; sec = reader.sections.find((s) => s.book === p.book && s.chapter === p.chapter); word = one ? said.replace(/[’']s$/, "") : "";
      if (!sec) return none;
      if (c.id === "inter") toks = z - a < 4 ? Array.from({ length: z - a }, (_, i) => a + i) : null;
      else if (c.id === "orig") { const el = (first.nodeType === 3 ? first.parentElement : first)?.closest?.("[data-i]"); toks = one && el ? [+el.dataset.i] : null; word = ""; }
      else {
        const on = reader.versionWords(sec, v, c.id).filter((w) => w.at < z && w.at + w.e - w.s > a);
        if (on.length && on.length < 4) { const l = await this.lib.linksAt(c.id, sec.book, sec.chapter, v); toks = [...new Set(on.flatMap((w) => l.flatMap((x, i) => (i % 2 === 0 && x === w.k ? [l[i + 1]] : []))))]; }
      }
    } else { const s = reader.sel; if (!s?.at) return none; ({ sec, at: v, toks } = s); word = reader.tapped || ""; }
    const slow = new Promise((r) => setTimeout(r, 900, []));
    return { rows: await Promise.race([this.wordRows(sec, v, toks), slow]).catch(() => []), printed: this.printedRow(word) };
  },
  async wordMenu(c, x, y) { const w = await this.wordsUnder(c); return this.showMenu(c, w.rows, w.printed, x, y); },
});

// ------------------------------------------------------------ copying
// The system takes what is copied only while the finger's press is being answered. So a copy is asked for at once, with the
// promise of the words, and the words follow when they are ready. A system that won't take a promise gets them plain, or as
// a page would copy them.

async function handOver(coming, kind, what) {
  const out = Promise.resolve(coming), as = (type, get) => ({ [type]: out.then((o) => { if (!o) throw new Error(_t("nothing to copy")); return new Blob([get(o)], { type }); }) }), clip = navigator.clipboard;
  out.catch(() => {});
  try {
    if (clip?.write && typeof ClipboardItem !== "undefined") {
      const parts = kind === "rich" ? { ...as("text/html", (o) => o.html), ...as("text/plain", (o) => o.text) } : as("text/plain", (o) => o[kind]);
      for (const p of Object.values(parts)) p.catch(() => {});
      await clip.write([new ClipboardItem(parts)]);
    } else throw new Error(_t("no clipboard"));
  } catch (e) {
    const o = await out.catch((x) => void console.error("Library: copy", x));
    if (!o) return void new Notice(_t("There is nothing here to copy."));
    const plainText = kind === "rich" ? o.text : o[kind];
    if (!oldCopy(kind === "rich" ? o.html : "", plainText)) try { await clip.writeText(plainText); } catch (x) { console.error("Library: copy", e, x); return void new Notice(_t("Couldn't copy. Tap it once more.")); }
  }
  new Notice(_t("Copied {0}{1}", typeof what === "function" ? what() : what, { rich: "", text: _t(" as plain text"), note: _t(" for a note") }[kind]));
}
function oldCopy(html, text) {
  const doc = winNow().document; let done = false;
  const give = (e) => { e.preventDefault(); e.stopImmediatePropagation(); if (html) e.clipboardData.setData("text/html", html); e.clipboardData.setData("text/plain", text); done = true; };
  doc.addEventListener("copy", give, true);
  try { doc.execCommand("copy"); } catch { /* not here */ } finally { doc.removeEventListener("copy", give, true); }
  return done;
}
