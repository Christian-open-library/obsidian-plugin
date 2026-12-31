// ---------------------------------------------------------------- setting up, a step at a time
// It opens by itself the first time, over the page. Only the Bible has to be chosen; the rest can be passed over, and
// "Setup guide" in the menu with the three dots brings it back. Closed half way, it opens again where it was.

const SETUP = [_t("Bible"), _t("setup|Library"), _t("Your books"), "Copilot", _t("setup|Layout"), _t("setup|Support")];
// The support page. Its words are part of the plugin and are never fetched. Giving never opens or changes anything.
const GIVE = { page: "https://christianopenlibrary.org/support", cost: _t("With 10,000 users the server costs are at least $1,500 a month."), ask: _t("please consider giving $10 a month to keep it going.") };
// How each kind of AI is connected in Copilot 4.2, in the words on its own buttons (its docs: getting-started.md and agents.md, read 2026-12-29).
const COPILOT_AI = [
  ["chatgpt", "ChatGPT", _t("It uses the ChatGPT account you have."), [_t("Under Select your agent, choose Codex and press Configure."), _t("Press Download & install, then Sign in with your browser."), _t("Choose Codex again and press Start chat.")]],
  ["claude", "Claude", _t("It uses your Claude account through Claude Code, an app that has to be on this computer. That takes a paid Claude plan."), [_t("Under Select your agent, choose Claude and press Configure."), _t("Press Auto-detect. If Claude Code is missing, Copilot shows the command that installs it."), _t("Press Sign in with your browser, then Start chat.")]],
  ["key", _t("Another AI"), _t("You need a key from its maker, such as Google, OpenAI or OpenRouter. They may charge you for what you use."), [_t("Under Select your agent, choose OpenCode and press Configure, then Download & install."), _t("In Obsidian's settings, open Copilot, then BYOK. Press Add a provider, choose yours and paste the key."), _t("Tick a model and press Save. Then go back to the chat and press Start chat.")]],
];
// How the library is added to each. Claude and ChatGPT keep it with the account, so it is done once, on the web. For any other AI Copilot adds it itself
// (its docs: connectors.md, read 2026-12-30: for paying Supporters).
const ADD_LIBRARY = {
  chatgpt: { ask: _t("Add the library to ChatGPT"), steps: [_t("Press Add to ChatGPT. The page that opens has the same button."), _t("Choose Connect and sign in the way you do here."), _t("Come back and start a new chat in Copilot.")], button: _t("Add to ChatGPT"), page: "https://christianopenlibrary.org/setup.html#chatgpt" },
  claude: { ask: _t("Add the library to Claude"), steps: [_t("Press Add to Claude. The page that opens has the same button."), _t("Choose Connect and sign in the way you do here."), _t("Come back and start a new chat in Copilot. When it asks to use the library, press Allow always.")], button: _t("Add to Claude"), page: "https://christianopenlibrary.org/setup.html#claude" },
  key: { ask: _t("Add the library to Copilot"), steps: [_t("Press Copy the library's address."), _t("In Obsidian's settings, open Copilot, then Connectors. Copilot has this only for its paying Supporters."), _t("Press Add custom connector, paste, and press Add. Then log in the way you do here."), _t("Start a new chat in Copilot.")], button: _t("Copy the library's address"), copy: JSON.stringify({ mcpServers: { "christian-open-library": { url: `${LIVE_HOST}/mcp` } } }, null, 2) },
};
const TEST_QUESTION = _t("Search the Christian Open Library: what does J. C. Ryle say true holiness is? Quote him word for word.");
const passed = (n) => onTouch() && SETUP[n] === "Copilot"; // it runs on computers only
const JOHN = { book: 42, chapter: 1, from: 0, to: 0 };
// The Berean Standard Bible answers to another name while it is the one whose verses are counted.
const bibleKey = (id) => (HOME.file && id === HOME.id ? HOME.file : id), keyBible = (id) => (HOME.file === id ? HOME.id : id);

Object.assign(LibraryView.prototype, {
  welcome() {
    const { plugin } = this, had = this.contentEl.querySelector(".lib-welcome");
    if (plugin.bare === undefined) return; // which Bibles are here isn't known yet
    if (!this.setup && (plugin.bare || plugin.fresh)) this.setup = { step: typeof plugin.data.setup === "number" ? plugin.data.setup : 0 };
    if (!this.setup) { had?.remove(); this.coverUp(false); return News.tell(plugin); }
    if (plugin.bare) this.setup.step = 0;
    if (passed(this.setup.step)) this.setup.step++; // left there on a computer
    // A Bible in the vault may be found a moment after this page is first drawn.
    // The page with the code box shows none of them and stays, with what is typed in it.
    const key = (this.setup.step === 1 ? [1] : [this.setup.step, plugin.bare, BIBLES.map((b) => b.id), (plugin.data.myBibles || []).map((x) => x.id)]).join();
    if (had && (had.dataset.key === key || had.dataset.busy)) return;
    this.drawSetup(key);
  },
  // What is under the guide can't be reached while it is open.
  coverUp(on) { for (const x of this.contentEl.children) if (!x.classList.contains("lib-welcome")) x.inert = on; },
  startSetup() { this.setup = { step: 0, again: true }; this.contentEl.querySelector(".lib-welcome")?.remove(); this.welcome(); },
  step(n) {
    const { plugin } = this;
    if (passed(n)) n += n > this.setup.step ? 1 : -1;
    this.setup.step = n;
    if (!this.setup.again) { plugin.data.setup = n; plugin.keep(); }
    this.welcome();
    this.contentEl.querySelector(".lib-welcome h2")?.focus();
  },
  endSetup() {
    const { plugin } = this;
    this.stopSetup?.(); this.setup = null; plugin.fresh = false; plugin.data.setup = "done"; plugin.data.news = NEWS[0][0]; plugin.keep();
    for (const { view } of plugin.app.workspace.getLeavesOfType(VIEW)) view?.welcome?.();
    this.welcome();
  },

  drawSetup(key) {
    this.stopSetup?.(); this.stopSetup = null;
    this.contentEl.querySelector(".lib-welcome")?.remove();
    const { plugin, setup } = this, n = setup.step, said = h("p.lib-own-said", { role: "status" }), body = h("div.lib-setup"), acts = h("div.lib-setup-acts");
    const page = h("div.lib-welcome", { "data-key": key, role: "dialog", "aria-labelledby": "lib-setup-h" }, h("div", null,
      h("nav.lib-setup-at", null, SETUP.map((t, i) => passed(i) ? "" : h("button", { type: "button", text: t, "aria-current": i === n ? "step" : null, "data-done": i < n ? "1" : null, disabled: plugin.bare && i ? "" : null, onclick: () => this.step(i) }))), body, h("div.lib-setup-foot", null, said, acts))); // what happens is told beside the button, always in sight
    const go = h("button.lib-btn.lib-main", { type: "button", text: _t("Next") }), link = (text, onclick) => h("button.lib-more", { type: "button", text, onclick });
    const title = (t, about) => body.append(h("h2", { id: "lib-setup-h", text: t, tabindex: "-1" }), h("p.lib-own-p", { text: about }));
    // One of several, the way a form has it.
    const choice = (rows, at, picked) => {
      const box = h("div.lib-welcome-b", { role: "radiogroup", "aria-labelledby": "lib-setup-h" });
      for (const [id, name, about] of rows) box.append(h("button.lib-welcome-r", { type: "button", role: "radio", "aria-checked": String(id === at), onclick: (e) => { for (const b of box.children) b.setAttribute("aria-checked", String(b === e.currentTarget)); picked(id); } }, h("b", { text: name }), about ? h("span", { text: about }) : ""));
      body.append(box);
      return box;
    };
    const ctx = { page, body, said, go, link, title, choice };
    [this.setupBible, this.setupLibrary, this.setupBooks, this.setupCopilot, this.setupLayout, this.setupSupport][n].call(this, ctx);
    if (n) acts.append(link(_t("Back"), () => this.step(n - 1)));
    acts.append(h("span"), ctx.skip || "", go);
    if (!plugin.bare && n < SETUP.length - 1) acts.insertBefore(h("div.lib-setup-end", null, link(setup.again ? _t("Close the guide") : _t("Skip the rest"), () => { if (setup.again) return this.endSetup(); setup.layout = "bible"; this.step(SETUP.length - 1); })), onPhone() ? go : null);
    this.contentEl.append(page);
    this.coverUp(true);
  },

  setupBible({ page, body, said, go, link, title, choice }) {
    if (spanishOn()) body.append(languageChoice(this.plugin, () => !!this.setup?.again));
    const { plugin, setup } = this, own = (plugin.data.myBibles || []).map((x) => [x.id, x.name, plugin.bare ? _t("Already in your vault. The Berean Standard Bible comes with it") : _t("Your own copy")]), mine = new Set(own.map((x) => x[0]));
    for (const x of onlineBibles(plugin, plugin.data.myBibles || [])) if (!mine.has(x.id)) { own.push([x.id, x.name, _t("Read over the internet with your own key{0}", plugin.bare ? _t(". The Berean Standard Bible comes with it") : "")]); mine.add(x.id); }
    const here = plugin.bare ? [] : BIBLES.filter((b) => !b.orig && !mine.has(b.id)).map((b) => FREE.find((x) => x[0] === bibleKey(b.id)) || [bibleKey(b.id), b.name, ""]), had = new Set(here.map((x) => x[0]));
    const more = FREE.filter((x) => PACKS[x[0]] && !had.has(x[0]) && !(plugin.bare && x[0] === "vulgate")), rows = [...own, ...here, ...more].sort((a, b) => (LANG === "es" ? ["nbv", "valera"].indexOf(b[0]) - ["nbv", "valera"].indexOf(a[0]) : 0)), fresh = own.find((x) => setup.own && !setup.own.has(x[0]));
    setup.own = mine;
    if (fresh) setup.bible = fresh[0];
    if (!rows.some((x) => x[0] === setup.bible)) setup.bible = plugin.bare || !setup.again ? own[0]?.[0] || (LANG === "es" ? "valera" : "bsb") : bibleKey(plugin.data.bibles?.[0] || HOME.id);
    if (!rows.some((x) => x[0] === setup.bible)) setup.bible = rows[0][0];
    // The Berean Standard Bible is always there: it is the one whose verses are counted.
    const need = () => [...new Set([setup.bible, ...(plugin.bare ? ["bsb"] : [])])].filter((x) => PACKS[x] && !had.has(x) && !mine.has(x)), label = () => { const x = need(); go.textContent = x.length ? _t("Download and go on ({0})", megabytes(x)) : _t("Next"); };
    title(_t("Choose your Bible"), _t("{0} without the internet. {1}", onlineBibles(plugin, []).length ? _t("The ones you download stay on this {0} and work", device()) : _t("It stays on this {0} and works", device()), more.length ? _t("You can add the others later.") : _t("You can switch between them any time.")));
    const names = choice(rows, setup.bible, (id) => { setup.bible = id; label(); }), other = link(_t("Add your own Bible from a file"), () => new OwnBibleModal(plugin, (id) => { setup.bible = id; this.contentEl.querySelector(".lib-welcome")?.remove(); this.welcome(); return true; }).open());
    body.append(other);
    for (const x of onlineToAdd(plugin)) body.append(link(_t("Read the {0} with a free key of your own", x.tag), () => new OnlineModal(plugin, plugin.lib.online.get(x.id), (id) => { setup.bible = id; this.contentEl.querySelector(".lib-welcome")?.remove(); this.welcome(); }).open()));
    body.append(link(_t("Connect another Bible service"), () => new ServiceModal(plugin, (id) => { setup.bible = id; this.contentEl.querySelector(".lib-welcome")?.remove(); this.welcome(); }).open()));
    label();
    go.addEventListener("click", async () => {
      const all = [...page.querySelectorAll("button")], off = all.filter((b) => b.disabled);
      page.dataset.busy = "1"; for (const b of all) b.disabled = true; said.classList.add("lib-busy");
      const slow = setTimeout(() => { said.textContent += _t(" Your connection is slow, so this may take a minute."); }, 9000), got = await getPacks(plugin, need(), (t) => { said.textContent = t; });
      clearTimeout(slow); said.classList.remove("lib-busy"); delete page.dataset.busy; for (const b of all) b.disabled = off.includes(b);
      if (!got) { go.textContent = _t("Try again"); return; }
      const id = keyBible(setup.bible);
      plugin.data.bibles = [id]; plugin.keep();
      const r = this.readers().find((x) => x.place?.kind === "bible");
      if (r && r.bibles[0] !== id) { r.bibles = [id]; r.go({ ...r.place }, { keep: true }); }
      getStudy(plugin);
      this.step(1);
    });
  },

  setupLibrary(ctx) {
    const { plugin, setup } = this, { live } = plugin, { page, body, said, go, link, title } = ctx, here = () => page.isConnected && this.setup?.step === 1, anew = () => { this.contentEl.querySelector(".lib-welcome")?.remove(); this.welcome(); };
    go.addEventListener("click", () => this.step(2));
    const heard = (f) => { live.listeners.add(f); this.stopSetup = () => { live.listeners.delete(f); live.cancel?.(); }; };
    // Signed in, but the library hasn't let this person in yet: the code from the invitation.
    if (live.on && live.uninvited) {
      title(CODE_ASK, CODE_ABOUT);
      body.append(codeBox(live, () => { setup.letIn = true; anew(); }));
      go.classList.remove("lib-main"); go.textContent = _t("Not now");
      return heard(() => { if (here() && !live.on) anew(); });
    }
    if (live.on && setup.letIn) return title(_t("You're in"), _t("On your other devices, sign in with the same email address."));
    title(_t("Sign in to the library"), _t("Commentaries, sermons and books by the Church Fathers, the Reformers, the Puritans and thousands of others open beside the passage you are reading."));
    if (live.on) {
      body.append(h("p.lib-setup-ok", null, icon("check"), h("span", { text: _t("You're signed in.") })));
      live.invitation().then((got) => { if (got !== true && here()) { if (live.uninvited) anew(); else said.textContent = got.message; } }, () => {});
      return;
    }
    setup.letIn = false;
    body.append(h("p.lib-own-p", { text: _t("It's free. You sign in once, in your browser, and books open here as you read them.") }), h("p.lib-own-p", { text: SAME_ADDRESS }));
    const stop = link(_t("Cancel"), () => live.cancel?.()), sign = h("button.lib-btn.lib-main", { type: "button", text: _t("Sign in") });
    stop.hidden = true; body.append(h("p.lib-live-acts", null, sign, stop));
    go.classList.remove("lib-main"); go.textContent = _t("Not now");
    sign.addEventListener("click", async () => {
      sign.disabled = true; stop.hidden = false; const opened = whileSigningIn(said, live);
      try { await live.signIn(opened); } catch (e) {
        if (e.kind !== "cancel") console.error("Library: sign-in", e);
        said.textContent = e.kind === "cancel" ? "" : e instanceof LiveError ? e.message : _t("Signing in didn't work. Try again.");
        sign.disabled = false; stop.hidden = true;
      }
    });
    // Signed in, the guide goes on by itself, unless the library asks for a code first.
    heard(async () => {
      if (!live.on || !here()) return;
      stop.hidden = true; said.textContent = _t("You're signed in. One moment…");
      const got = await live.invitation().catch(() => true);
      if (here() && live.on) { if (got === true) this.step(2); else anew(); }
    });
  },

  setupBooks({ body, go, title }) {
    const { plugin } = this, count = h("p.lib-setup-ok"), add = (how) => () => new OwnedModal(plugin, () => tell(), null, how).open();
    const tell = async () => {
      const list = await plugin.owned.load().catch(() => []), files = [...this.lib.allWorks().values()].filter((w) => w.src === "books").length + unread(plugin).length, n = list.length + files;
      count.replaceChildren(...(n ? [icon("check"), h("span", { text: _t("{0} so far{1}.", plural(n, _t("plural|book")), list.length ? `: ${[...new Set(list.map((x) => x.app))].map((a) => `${nf.format(list.filter((x) => x.app === a).length)} ${said(a)}`).join(", ")}${files ? _t(", {0} in Obsidian", nf.format(files)) : ""}` : _t(", in Obsidian")) })] : []));
      go.textContent = n ? _t("Next") : _t("Not now"); go.classList.toggle("lib-main", !!n);
    };
    const row = (ic, name, about, onclick) => h("button.lib-mine-at", { type: "button", onclick }, h("span.lib-mine-i", null, icon(ic)), h("span", null, h("b", { text: name }), h("i", { text: about })));
    title(_t("Add the books you own"), _t("They show up beside the verses they are about. You also see where to find each one. You can add more at any time."));
    body.append(h("div.lib-setup-rows", null,
      row("camera", _t("Scan your bookshelf"), onTouch() ? _t("Take a photo of a shelf, or choose one you have. The titles are read from the spines.") : _t("Take photos with your phone and get them onto this computer. The titles are read from the spines."), add("photo")),
      Platform.isDesktopApp && !onTouch() ? row("folder-search", _t("Find books on this computer"), _t("Looks for e-books and long PDFs in Documents, Downloads and other usual places. You choose which to add."), add("look")) : "",
      row("library", "Logos", _t("Logos can save your library as a file. See how to do it and add the file here."), add("Logos")),
      row("tablet-smartphone", _t("Kindle and other apps"), _t("Shows how to bring in the list from each one."), add()),
      row("file-plus-2", _t("Files or a list you already have"), _t("Add e-books or PDFs or Word files. You can also paste in a list of titles."), add("files"))), count, h("p.lib-own-safe", { text: _t("Everything is read on this {0}. Nothing is sent anywhere.", device()) }));
    go.addEventListener("click", () => this.step(3));
    tell();
  },

  // Copilot is someone else's plugin. The guide opens its page and says which buttons to press; nothing is installed or set from here,
  // but for the few lines in AGENTS.md when someone asks for them (src/links.js).
  setupCopilot({ body, go, link, title }) {
    const { app, setup } = this, top = h("div"), how = h("div"), has = () => Copilot.has(app);
    title(_t("Ask an AI about what you read"), _t("Copilot is a free plugin that puts an AI beside your Bible and your notes. You connect the AI you already use."));
    let was = -1;
    const drawTop = () => {
      const now = has();
      if (now === was) return;
      was = now;
      top.replaceChildren(now === 2 ? h("p.lib-setup-ok", null, icon("check"), h("span", { text: _t("Copilot is on.") })) : h("p.lib-live-acts", null, h("button.lib-btn.lib-main", { type: "button", text: now ? _t("Turn on Copilot") : _t("Get Copilot"), onclick: () => window.open("obsidian://show-plugin?id=copilot") })), now === 2 ? "" : h("p.lib-own-p", { text: now ? _t("Press Enable on the page that opens, then close that window.") : _t("On the page that opens, press Install, then Enable. Then close that window to come back here.") }));
      go.textContent = now === 2 ? _t("Next") : _t("Not now"); go.classList.toggle("lib-main", now === 2);
      how.hidden = now !== 2;
    };
    const steps = h("ol.lib-own-how"), about = h("p.lib-own-p"), open = h("button.lib-btn", { type: "button", text: _t("Open Copilot Chat"), onclick: () => { if (!Copilot.open(app)) new Notice(_t("Click the Copilot icon in the narrow bar on the far left.")); } });
    const add = h("div"), pick = (id) => {
      setup.ai = id;
      const x = COPILOT_AI.find((y) => y[0] === id), a = ADD_LIBRARY[id];
      about.textContent = x[2]; steps.replaceChildren(...[_t("Press Open Copilot Chat."), ...x[3]].map((t) => h("li", { text: t })));
      add.replaceChildren(h("p.lib-own-q", { text: a.ask }), h("p.lib-own-p", { text: _t("Then it can search the books and quote them. You can skip this. Copilot still answers, but not from the library.") }), h("ol.lib-own-how", null, a.steps.map((t) => h("li", { text: t }))),
        h("p.lib-live-acts", null, h("button.lib-btn", { type: "button", text: a.button, onclick: async () => { if (a.page) return openBrowser(a.page); await navigator.clipboard.writeText(a.copy); new Notice(_t("Copied. Paste it in Copilot's settings.")); } }), link(_t("Ask a test question"), async () => Copilot.ask(app, TEST_QUESTION + await askLinks(app)))),
        h("p.lib-own-p", { text: _t("If the answer has a link to Ryle's book, the library is connected.") }));
      for (const b of kinds.children) b.setAttribute("aria-pressed", String(b.dataset.ai === id));
    };
    const kinds = h("div.lib-copy-set", { role: "group", "aria-labelledby": "lib-setup-ai" }, COPILOT_AI.map((x) => h("button.lib-chip", { type: "button", text: x[1], "data-ai": x[0], onclick: () => pick(x[0]) })));
    const here = h("div"), drawHere = (on) => here.replaceChildren(on ? h("p.lib-setup-ok", null, icon("check"), h("span", { text: _t("Copilot's sources open here.") })) : h("p.lib-live-acts", null, h("button.lib-btn", { type: "button", text: _t("Open sources here"), onclick: async (e) => { e.currentTarget.disabled = true; try { await Sources.set(app, true); } catch (x) { console.error("Library: AGENTS.md", x); new Notice(_t("AGENTS.md couldn't be changed.")); } drawHere(await Sources.on(app).catch(() => false)); } })));
    how.append(h("p.lib-own-q", { id: "lib-setup-ai", text: _t("Which AI do you use?") }), kinds, about, steps, h("p.lib-live-acts", null, open), add,
      h("p.lib-own-q", { text: _t("Open its sources here") }), h("p.lib-own-p", { text: _t("Copilot then links each quotation to its page in this plugin. It can also find your sermon notes and add to them when you ask. This adds a few lines to the note AGENTS.md, which Copilot reads. You can turn it off in the settings.") }), here,
      h("p.lib-own-p.lib-setup-tip", { text: _t("While you read, right-click a verse and press Explain. Or choose some words and press Ask.") }));
    drawHere(false); Sources.on(app).then(drawHere, () => {});
    body.append(top, how, h("p.lib-own-safe", { text: _t("Copilot is made by Brevilabs. What you ask it goes to the AI you choose.") }));
    pick(setup.ai || "chatgpt"); drawTop();
    const timer = setInterval(drawTop, 1000); this.stopSetup = () => clearInterval(timer);
    go.addEventListener("click", () => this.step(4));
  },

  setupLayout({ go, title, choice, body }) {
    const { setup } = this, { live } = this.plugin, signed = live.on && !live.uninvited;
    setup.layout ??= setup.again ? "keep" : signed && !onPhone() ? "commentary" : "bible";
    title(_t("How should it open?"), _t("You can change this any time under Layouts, at the {0} of the menu.", onPhone() ? _t("setup|end") : _t("setup|bottom")));
    choice([...(setup.again ? [["keep", _t("As it is now"), _t("Your open tabs stay")]] : []), ["commentary", _t("Bible and a commentary"), _t("The commentary follows your Bible as you move{0}", signed ? "" : live.on ? _t(". It asks for your code first") : _t(". It asks you to sign in first"))], ["guide", _t("Bible and a passage guide"), _t("What there is on the passage, on one page")], ["bible", _t("Bible by itself"), ""], ["two", _t("Two Bibles side by side"), ""]], setup.layout, (id) => { setup.layout = id; });
    body.append(h("p.lib-own-p.lib-setup-tip", { text: onTouch() ? _t("While you read, tap a verse for its commentaries and guides. Hold a word to choose it, then tap More.") : _t("While you read, right-click a verse for its commentaries and for passage, exegesis and sermon guides.") }));
    go.addEventListener("click", () => this.step(5));
  },

  // The last page. "Skip the rest" comes here too, so everyone sees it once. One press goes on without giving.
  setupSupport({ body, said, go, title }) {
    const { setup } = this;
    title(_t("Help pay for the library"), _t("One person runs this library. {0}", GIVE.cost));
    body.append(h("p.lib-own-p", { text: _t("If it helps you, {0}", GIVE.ask) }),
      h("p.lib-live-acts", null, h("button.lib-btn", { type: "button", text: _t("Support the library"), onclick: () => { openBrowser(GIVE.page); said.textContent = _t("It opens in your browser."); } })),
      h("p.lib-own-safe", { text: _t("Everything works the same either way. Gifts are not tax-deductible.") }));
    go.textContent = setup.again ? _t("Done") : _t("Start reading");
    go.addEventListener("click", () => this.finishSetup(setup.layout || "keep"));
  },

  async finishSetup(layout) {
    const { opts } = this;
    if (layout !== "keep") {
      if (this.setup.again) opts.closed = this.layoutNow();
      else this.setLayout({ active: 0, panes: [{ tabs: [{ place: { kind: "bible", ...JOHN }, bibles: opts.bibles }], cur: 0 }] });
    }
    const first = !this.setup.again;
    this.endSetup();
    if (onPhone()) this.contentEl.classList.add("lib-reading"); // it was opened from the menu; what comes next is the page
    // The first time, Obsidian's list of files makes room if the window is small. Its own button brings it back.
    if (first && this.contentEl.clientWidth < 900) this.app.workspace.leftSplit?.collapse?.();
    if (layout !== "keep") await this.presets()[layout]();
  },
});

function setUpGuide(plugin) {
  plugin.registerObsidianProtocolHandler?.("christian-open-library-language", (q) => languageLink(plugin, q));
  plugin.addCommand({ id: "setup", name: _t("Setup guide"), callback: () => openGuide(plugin) });
  // Turned on for the first time, it opens by itself.
  plugin.fresh = !!EDITION.setup && plugin.data.setup !== "done" && (plugin.data.setup !== undefined || !plugin.data.last);
  if (plugin.fresh) plugin.app.workspace.onLayoutReady(() => plugin.open().catch((e) => console.error("Library: not opened", e)));
}
// ---------------------------------------------------------------- English or Spanish

// Each language is named in its own words, so that it is found from the other.
const LANGUAGES = [["en", "English"], ["es", "Español"]];
// The texts are read when the plugin starts, so it is started again. `then` does what is wanted next, with the plugin as it is afterwards.
async function useLanguage(plugin, to, then) {
  const { app, manifest: { id } } = plugin, { plugins } = app;
  try { if (to) window.localStorage.setItem(LANGUAGE_KEPT, to); else window.localStorage.removeItem(LANGUAGE_KEPT); } catch {}
  // A download that is still coming in would be lost to the plugin when it starts again, so it is waited for.
  const wanted = () => (plugin.turning || obsidianLang()) !== LANG, busy = () => plugin.getting || plugin.lib?.coming?.size, waits = "turning" in plugin;
  plugin.turning = to; if (waits) return;
  // One change at a time: a second one while the plugin is still starting would leave it off.
  return (window[LANGUAGE_KEPT] = Promise.resolve(window[LANGUAGE_KEPT]).then(async () => {
    if (wanted() && busy()) { new Notice(_t("The language changes as soon as the download is done.")); while (busy()) await new Promise((r) => setTimeout(r, 200)); if (plugins.plugins[id] !== plugin) return; }
    if (!wanted()) { delete plugin.turning; return; }
    try {
      const open = app.workspace.getLeavesOfType(VIEW).length;
      await plugin.keepLast();
      await plugins.disablePlugin(id); await plugins.enablePlugin(id);
      const now = plugins.plugins[id]; if (!now) throw new Error("not started again");
      if (open) await now.open();
      await then?.(now);
    } catch (e) { console.error("Library: language", e); new Notice(_t("Close Obsidian and open it again to change the language.")); } finally { delete plugin.turning; }
  }));
}
const languageChoice = (plugin, again) => h("div.lib-setup-lang", { role: "group", "aria-label": _t("Language") }, LANGUAGES.map(([id, name]) => h("button", { type: "button", text: name, lang: id, "aria-pressed": String(id === LANG), onclick: () => { if (id !== LANG) { const more = again(); useLanguage(plugin, id, (now) => more && openGuide(now)); } } })));
function languageSetting(el, plugin) {
  if (!spanishOn()) return;
  let own = ""; try { own = window.localStorage.getItem(LANGUAGE_KEPT) || ""; } catch {}
  new Setting(el).setName(_t("Language / Idioma")).setDesc(_t("For the menus, buttons and messages. Each book and Bible stays in the language it is written in.")).addDropdown((d) => {
    d.addOption("", _t("The same as Obsidian")); for (const [id, name] of LANGUAGES) d.addOption(id, name);
    d.setValue(own).onChange((to) => useLanguage(plugin, to, () => plugin.app.setting?.openTabById?.(plugin.manifest.id)));
  });
}
// obsidian://christian-open-library-language?to=es is Spanish on this device, ?to=en is English, whatever Obsidian speaks.
async function languageLink(plugin, q) {
  const to = q?.to === "es" ? "es" : q?.to === "en" ? "en" : ""; if (!to) return;
  try { if (to === "es") window.localStorage.setItem(SPANISH_KEPT, "on"); } catch {}
  if (to === LANG) await plugin.open(); else await useLanguage(plugin, to, (now) => now.open());
  try { if (to === "en") { window.localStorage.removeItem(SPANISH_KEPT); if (SPANISH_OPEN) window.localStorage.setItem(LANGUAGE_KEPT, "en"); else window.localStorage.removeItem(LANGUAGE_KEPT); } } catch {}
}

async function openGuide(plugin) {
  await plugin.open();
  plugin.app.setting?.close?.();
  plugin.app.workspace.getLeavesOfType(VIEW)[0]?.view?.startSetup?.();
}
Object.assign(module.exports.test, { useLanguage, languageLink });
