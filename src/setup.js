// ---------------------------------------------------------------- setting up, a step at a time
// It opens by itself the first time, over the page. Only the Bible has to be chosen; the rest can be passed over, and
// "Setup guide" in the menu with the three dots brings it back. Closed half way, it opens again where it was.

const SETUP = ["Bible", "Library", "Your books", "Copilot", "Layout", "Support"];
// The support page. Its words are part of the plugin and are never fetched. Giving never opens or changes anything.
const GIVE = { page: "https://christianopenlibrary.org/support", cost: "With 10,000 users the server costs are at least $1,500 a month.", ask: "please consider giving $10 a month to keep it going." };
// How each kind of AI is connected in Copilot 4.2, in the words on its own buttons (its docs: getting-started.md and agents.md, read 2026-12-29).
const COPILOT_AI = [
  ["chatgpt", "ChatGPT", "It uses the ChatGPT account you have.", ["Under Select your agent, choose Codex and press Configure.", "Press Download & install, then Sign in with your browser.", "Choose Codex again and press Start chat."]],
  ["claude", "Claude", "It uses your Claude account through Claude Code, an app that has to be on this computer. That takes a paid Claude plan.", ["Under Select your agent, choose Claude and press Configure.", "Press Auto-detect. If Claude Code is missing, Copilot shows the command that installs it.", "Press Sign in with your browser, then Start chat."]],
  ["key", "Another AI", "You need a key from its maker, such as Google, OpenAI or OpenRouter. They may charge you for what you use.", ["Under Select your agent, choose OpenCode and press Configure, then Download & install.", "In Obsidian's settings, open Copilot, then BYOK. Press Add a provider, choose yours and paste the key.", "Tick a model and press Save. Then go back to the chat and press Start chat."]],
];
// How the library is added to each. Claude and ChatGPT keep it with the account, so it is done once, on the web. For any other AI Copilot adds it itself
// (its docs: connectors.md, read 2026-12-30: for paying Supporters).
const ADD_LIBRARY = {
  chatgpt: { ask: "Add the library to ChatGPT", steps: ["Press Add to ChatGPT. The page that opens has the same button.", "Choose Connect and sign in the way you do here.", "Come back and start a new chat in Copilot."], button: "Add to ChatGPT", page: "https://christianopenlibrary.org/setup.html#chatgpt" },
  claude: { ask: "Add the library to Claude", steps: ["Press Add to Claude. The page that opens has the same button.", "Choose Connect and sign in the way you do here.", "Come back and start a new chat in Copilot. When it asks to use the library, press Allow always."], button: "Add to Claude", page: "https://christianopenlibrary.org/setup.html#claude" },
  key: { ask: "Add the library to Copilot", steps: ["Press Copy the library's address.", "In Obsidian's settings, open Copilot, then Connectors. Copilot has this only for its paying Supporters.", "Press Add custom connector, paste, and press Add. Then log in the way you do here.", "Start a new chat in Copilot."], button: "Copy the library's address", copy: JSON.stringify({ mcpServers: { "christian-open-library": { url: `${LIVE_HOST}/mcp` } } }, null, 2) },
};
const TEST_QUESTION = "Search the Christian Open Library: what does J. C. Ryle say true holiness is? Quote him word for word.";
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
    const go = h("button.lib-btn.lib-main", { type: "button", text: "Next" }), link = (text, onclick) => h("button.lib-more", { type: "button", text, onclick });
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
    if (n) acts.append(link("Back", () => this.step(n - 1)));
    acts.append(h("span"), ctx.skip || "", go);
    if (!plugin.bare && n < SETUP.length - 1) acts.insertBefore(h("div.lib-setup-end", null, link(setup.again ? "Close the guide" : "Skip the rest", () => { if (setup.again) return this.endSetup(); setup.layout = "bible"; this.step(SETUP.length - 1); })), onPhone() ? go : null);
    this.contentEl.append(page);
    this.coverUp(true);
  },

  setupBible({ page, body, said, go, link, title, choice }) {
    const { plugin, setup } = this, own = (plugin.data.myBibles || []).map((x) => [x.id, x.name, plugin.bare ? "Already in your vault. The Berean Standard Bible comes with it" : "Your own copy"]), mine = new Set(own.map((x) => x[0]));
    for (const x of onlineBibles(plugin, plugin.data.myBibles || [])) if (!mine.has(x.id)) { own.push([x.id, x.name, `Read over the internet with your own key${plugin.bare ? ". The Berean Standard Bible comes with it" : ""}`]); mine.add(x.id); }
    const here = plugin.bare ? [] : BIBLES.filter((b) => !b.orig && !mine.has(b.id)).map((b) => FREE.find((x) => x[0] === bibleKey(b.id)) || [bibleKey(b.id), b.name, ""]), had = new Set(here.map((x) => x[0]));
    const more = FREE.filter((x) => PACKS[x[0]] && !had.has(x[0]) && !(plugin.bare && x[0] === "vulgate")), rows = [...own, ...here, ...more], fresh = own.find((x) => setup.own && !setup.own.has(x[0]));
    setup.own = mine;
    if (fresh) setup.bible = fresh[0];
    if (!rows.some((x) => x[0] === setup.bible)) setup.bible = plugin.bare || !setup.again ? own[0]?.[0] || "bsb" : bibleKey(plugin.data.bibles?.[0] || HOME.id);
    if (!rows.some((x) => x[0] === setup.bible)) setup.bible = rows[0][0];
    // The Berean Standard Bible is always there: it is the one whose verses are counted.
    const need = () => [...new Set([setup.bible, ...(plugin.bare ? ["bsb"] : [])])].filter((x) => PACKS[x] && !had.has(x) && !mine.has(x)), label = () => { const x = need(); go.textContent = x.length ? `Download and go on (${megabytes(x)})` : "Next"; };
    title("Choose your Bible", `${onlineBibles(plugin, []).length ? `The ones you download stay on this ${device()} and work` : `It stays on this ${device()} and works`} without the internet. ${more.length ? "You can add the others later." : "You can switch between them any time."}`);
    const names = choice(rows, setup.bible, (id) => { setup.bible = id; label(); }), other = link("Use a Bible file you already have", () => new OwnedModal(plugin, () => this.welcome()).open());
    body.append(other);
    for (const x of onlineToAdd(plugin)) body.append(link(`Read the ${x.tag} with a free key of your own`, () => new OnlineModal(plugin, plugin.lib.online.get(x.id), (id) => { setup.bible = id; this.contentEl.querySelector(".lib-welcome")?.remove(); this.welcome(); }).open()));
    body.append(link("Connect another Bible service", () => new ServiceModal(plugin, (id) => { setup.bible = id; this.contentEl.querySelector(".lib-welcome")?.remove(); this.welcome(); }).open()));
    label();
    go.addEventListener("click", async () => {
      const all = [...page.querySelectorAll("button")], off = all.filter((b) => b.disabled);
      page.dataset.busy = "1"; for (const b of all) b.disabled = true; said.classList.add("lib-busy");
      const slow = setTimeout(() => { said.textContent += " Your connection is slow, so this may take a minute."; }, 9000), got = await getPacks(plugin, need(), (t) => { said.textContent = t; });
      clearTimeout(slow); said.classList.remove("lib-busy"); delete page.dataset.busy; for (const b of all) b.disabled = off.includes(b);
      if (!got) { go.textContent = "Try again"; return; }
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
      go.classList.remove("lib-main"); go.textContent = "Not now";
      return heard(() => { if (here() && !live.on) anew(); });
    }
    if (live.on && setup.letIn) return title("You're in", "On your other devices, sign in with the same email address.");
    title("Sign in to the library", "Commentaries, sermons and books by the Church Fathers, the Reformers, the Puritans and thousands of others open beside the passage you are reading.");
    if (live.on) {
      body.append(h("p.lib-setup-ok", null, icon("check"), h("span", { text: "You're signed in." })));
      live.invitation().then((got) => { if (got !== true && here()) { if (live.uninvited) anew(); else said.textContent = got.message; } }, () => {});
      return;
    }
    setup.letIn = false;
    body.append(h("p.lib-own-p", { text: "It's free. You sign in once, in your browser, and books open here as you read them." }), h("p.lib-own-p", { text: SAME_ADDRESS }));
    const stop = link("Cancel", () => live.cancel?.()), sign = h("button.lib-btn.lib-main", { type: "button", text: "Sign in" });
    stop.hidden = true; body.append(h("p.lib-live-acts", null, sign, stop));
    go.classList.remove("lib-main"); go.textContent = "Not now";
    sign.addEventListener("click", async () => {
      sign.disabled = true; stop.hidden = false; const opened = whileSigningIn(said, live);
      try { await live.signIn(opened); } catch (e) {
        if (e.kind !== "cancel") console.error("Library: sign-in", e);
        said.textContent = e.kind === "cancel" ? "" : e instanceof LiveError ? e.message : "Signing in didn't work. Try again.";
        sign.disabled = false; stop.hidden = true;
      }
    });
    // Signed in, the guide goes on by itself, unless the library asks for a code first.
    heard(async () => {
      if (!live.on || !here()) return;
      stop.hidden = true; said.textContent = "You're signed in. One moment…";
      const got = await live.invitation().catch(() => true);
      if (here() && live.on) { if (got === true) this.step(2); else anew(); }
    });
  },

  setupBooks({ body, go, title }) {
    const { plugin } = this, count = h("p.lib-setup-ok"), add = (how) => () => new OwnedModal(plugin, () => tell(), null, how).open();
    const tell = async () => {
      const list = await plugin.owned.load().catch(() => []), files = [...this.lib.allWorks().values()].filter((w) => w.src === "books").length + unread(plugin).length, n = list.length + files;
      count.replaceChildren(...(n ? [icon("check"), h("span", { text: `${plural(n, "book")} so far${list.length ? `: ${[...new Set(list.map((x) => x.app))].map((a) => `${nf.format(list.filter((x) => x.app === a).length)} ${said(a)}`).join(", ")}${files ? `, ${nf.format(files)} in Obsidian` : ""}` : ", in Obsidian"}.` })] : []));
      go.textContent = n ? "Next" : "Not now"; go.classList.toggle("lib-main", !!n);
    };
    const row = (ic, name, about, onclick) => h("button.lib-mine-at", { type: "button", onclick }, h("span.lib-mine-i", null, icon(ic)), h("span", null, h("b", { text: name }), h("i", { text: about })));
    title("Add the books you own", "They show up beside the verses they are about, with where to find each one. Add as many as you like now, and more whenever you want.");
    body.append(h("div.lib-setup-rows", null,
      row("camera", "Scan your bookshelf", onTouch() ? "Take a photo of a shelf, or choose one you have. The titles are read from the spines." : "Take photos with your phone and get them onto this computer. The titles are read from the spines.", add("photo")),
      Platform.isDesktopApp && !onTouch() ? row("folder-search", "Find books on this computer", "Looks for e-books and long PDFs in Documents, Downloads and other usual places. You choose which to add.", add("look")) : "",
      row("tablet-smartphone", "Kindle, Logos, Accordance and other apps", "Shows how to bring in the list from each one.", add("Kindle")),
      row("file-plus-2", "Files, or a list you already have", "E-books, PDFs, Word, Excel, or titles you paste in.", add("files"))), count, h("p.lib-own-safe", { text: `Everything is read on this ${device()}. Nothing is sent anywhere.` }));
    go.addEventListener("click", () => this.step(3));
    tell();
  },

  // Copilot is someone else's plugin. The guide opens its page and says which buttons to press; nothing is installed or set from here,
  // but for the few lines in AGENTS.md when someone asks for them (src/links.js).
  setupCopilot({ body, go, link, title }) {
    const { app, setup } = this, top = h("div"), how = h("div"), has = () => Copilot.has(app);
    title("Ask an AI about what you read", "Copilot is a free plugin that puts an AI beside your Bible and your notes. You connect the AI you already use.");
    let was = -1;
    const drawTop = () => {
      const now = has();
      if (now === was) return;
      was = now;
      top.replaceChildren(now === 2 ? h("p.lib-setup-ok", null, icon("check"), h("span", { text: "Copilot is on." })) : h("p.lib-live-acts", null, h("button.lib-btn.lib-main", { type: "button", text: now ? "Turn on Copilot" : "Get Copilot", onclick: () => window.open("obsidian://show-plugin?id=copilot") })), now === 2 ? "" : h("p.lib-own-p", { text: now ? "Press Enable on the page that opens, then close that window." : "On the page that opens, press Install, then Enable. Then close that window to come back here." }));
      go.textContent = now === 2 ? "Next" : "Not now"; go.classList.toggle("lib-main", now === 2);
      how.hidden = now !== 2;
    };
    const steps = h("ol.lib-own-how"), about = h("p.lib-own-p"), open = h("button.lib-btn", { type: "button", text: "Open Copilot Chat", onclick: () => { if (!Copilot.open(app)) new Notice("Click the Copilot icon in the narrow bar on the far left."); } });
    const add = h("div"), pick = (id) => {
      setup.ai = id;
      const x = COPILOT_AI.find((y) => y[0] === id), a = ADD_LIBRARY[id];
      about.textContent = x[2]; steps.replaceChildren(...["Press Open Copilot Chat.", ...x[3]].map((t) => h("li", { text: t })));
      add.replaceChildren(h("p.lib-own-q", { text: a.ask }), h("p.lib-own-p", { text: "Then it can search the books and quote them. You can skip this. Copilot still answers, but not from the library." }), h("ol.lib-own-how", null, a.steps.map((t) => h("li", { text: t }))),
        h("p.lib-live-acts", null, h("button.lib-btn", { type: "button", text: a.button, onclick: async () => { if (a.page) return openBrowser(a.page); await navigator.clipboard.writeText(a.copy); new Notice("Copied. Paste it in Copilot's settings."); } }), link("Ask a test question", async () => Copilot.ask(app, TEST_QUESTION + await askLinks(app)))),
        h("p.lib-own-p", { text: `If the answer has a link to Ryle's book, the library is connected.` }));
      for (const b of kinds.children) b.setAttribute("aria-pressed", String(b.dataset.ai === id));
    };
    const kinds = h("div.lib-copy-set", { role: "group", "aria-labelledby": "lib-setup-ai" }, COPILOT_AI.map((x) => h("button.lib-chip", { type: "button", text: x[1], "data-ai": x[0], onclick: () => pick(x[0]) })));
    const here = h("div"), drawHere = (on) => here.replaceChildren(on ? h("p.lib-setup-ok", null, icon("check"), h("span", { text: "Copilot's sources open here." })) : h("p.lib-live-acts", null, h("button.lib-btn", { type: "button", text: "Open sources here", onclick: async (e) => { e.currentTarget.disabled = true; try { await Sources.set(app, true); } catch (x) { console.error("Library: AGENTS.md", x); new Notice("AGENTS.md couldn't be changed."); } drawHere(await Sources.on(app).catch(() => false)); } })));
    how.append(h("p.lib-own-q", { id: "lib-setup-ai", text: "Which AI do you use?" }), kinds, about, steps, h("p.lib-live-acts", null, open), add,
      h("p.lib-own-q", { text: "Open its sources here" }), h("p.lib-own-p", { text: "Copilot then links each quotation to its page in this plugin. It can also find your sermon notes and add to them when you ask. This adds a few lines to the note AGENTS.md, which Copilot reads. You can turn it off in the settings." }), here,
      h("p.lib-own-p.lib-setup-tip", { text: "While you read, right-click a verse and press Explain. Or choose some words and press Ask." }));
    drawHere(false); Sources.on(app).then(drawHere, () => {});
    body.append(top, how, h("p.lib-own-safe", { text: "Copilot is made by Brevilabs. What you ask it goes to the AI you choose." }));
    pick(setup.ai || "chatgpt"); drawTop();
    const timer = setInterval(drawTop, 1000); this.stopSetup = () => clearInterval(timer);
    go.addEventListener("click", () => this.step(4));
  },

  setupLayout({ go, title, choice, body }) {
    const { setup } = this, { live } = this.plugin, signed = live.on && !live.uninvited;
    setup.layout ??= setup.again ? "keep" : signed && !onPhone() ? "commentary" : "bible";
    title("How should it open?", `You can change this any time under Layouts, at the ${onPhone() ? "end" : "bottom"} of the menu.`);
    choice([...(setup.again ? [["keep", "As it is now", "Your open tabs stay"]] : []), ["commentary", "Bible and a commentary", `The commentary follows your Bible as you move${signed ? "" : live.on ? ". It asks for your code first" : ". It asks you to sign in first"}`], ["guide", "Bible and a passage guide", "What there is on the passage, on one page"], ["bible", "Bible by itself", ""], ["two", "Two Bibles side by side", ""]], setup.layout, (id) => { setup.layout = id; });
    body.append(h("p.lib-own-p.lib-setup-tip", { text: onTouch() ? "While you read, tap a verse for its commentaries and guides. Hold a word to choose it, then tap More." : "While you read, right-click a verse for its commentaries and for passage, exegesis and sermon guides." }));
    go.addEventListener("click", () => this.step(5));
  },

  // The last page. "Skip the rest" comes here too, so everyone sees it once. One press goes on without giving.
  setupSupport({ body, said, go, title }) {
    const { setup } = this;
    title("Help pay for the library", `One person runs this library. ${GIVE.cost}`);
    body.append(h("p.lib-own-p", { text: `If it helps you, ${GIVE.ask}` }),
      h("p.lib-live-acts", null, h("button.lib-btn", { type: "button", text: "Support the library", onclick: () => { openBrowser(GIVE.page); said.textContent = "It opens in your browser."; } })),
      h("p.lib-own-safe", { text: "Everything works the same either way. Gifts are not tax-deductible." }));
    go.textContent = setup.again ? "Done" : "Start reading";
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
  plugin.addCommand({ id: "setup", name: "Setup guide", callback: () => openGuide(plugin) });
  // Turned on for the first time, it opens by itself.
  plugin.fresh = !!EDITION.setup && plugin.data.setup !== "done" && (plugin.data.setup !== undefined || !plugin.data.last);
  if (plugin.fresh) plugin.app.workspace.onLayoutReady(() => plugin.open().catch((e) => console.error("Library: not opened", e)));
}
async function openGuide(plugin) {
  await plugin.open();
  plugin.app.setting?.close?.();
  plugin.app.workspace.getLeavesOfType(VIEW)[0]?.view?.startSetup?.();
}
