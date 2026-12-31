// ---------------------------------------------------------------- shelves: folders and files the person chooses, anywhere on the computer

const ELSEWHERE = () => !!node("fs") && !Platform?.isWin; // Windows writes its paths another way, not done yet
const home = () => node("os")?.homedir() || "";
const fullPath = (p) => p.replace(/^~(?=\/|$)/, home).replace(/(.)\/+$/, "$1");
const shortPath = (p) => (home() && p.startsWith(`${home()}/`) ? `~${p.slice(home().length)}` : p);

// Miyo, a free app that Copilot also uses, reads chosen folders on this computer. If it is here and the person wants it,
// it is asked only for the names of those folders, and for searches by meaning.
function miyo(args, timeout) {
  return new Promise((ok, no) => {
    const cp = node("child_process"), bin = `${home()}/.miyo/bin/miyo`;
    if (!cp) return no(new Error(_t("Miyo can't be reached here")));
    cp.execFile(bin, args, { timeout, maxBuffer: 3e7 }, (e, out) => (e ? no(e) : ok(out)));
  });
}

const aVault = async (p) => { // the folder, or one it is in, is an Obsidian vault
  for (let d = fullPath(p); d.length > 1; d = d.slice(0, d.lastIndexOf("/"))) if (await node("fs")?.promises.stat(`${d}/.obsidian`).then(() => true, () => false)) return true;
  return false;
};

Object.assign(Library.prototype, {
  // [{ path, name, skip }]. Until the person changes the list, it is the folders they already chose in Miyo.
  // Another Obsidian vault among those is only offered, in the settings: it is somebody's notes, not a shelf of books.
  miyo() { return this.plugin.data.miyo ?? EDITION.meaning; },
  shelves() { return !ELSEWHERE() ? [] : this.plugin.data.shelves || (this.miyo() ? this.plugin.data.fromMiyo || [] : []).filter((f) => !f.vault); },
  shelfOf(path) {
    if (path[0] !== "/") return null;
    let best = null, size = 0;
    for (const s of this.shelves()) { const f = fullPath(s.path); if ((path === f || path.startsWith(`${f}/`)) && f.length > size) { best = s; size = f.length; } }
    return best;
  },
  outsideName() { const s = this.shelves(); return s.length === 1 ? s[0].name : _t("My shelves"); },
  // Everything that can hold a result, in the order it is shown.
  groups() { return [...SOURCES, { id: "far", label: this.outsideName(), short: this.shelves().length === 1 ? this.outsideName() : _t("Shelves") }]; },

  async askMiyo() {
    try {
      this.miyoFolders = JSON.parse(await miyo(["folders", "--json"], 5000)).folders.filter((f) => f.absolute_path && !f.chat_platform);
      this.plugin.data.fromMiyo = await Promise.all(this.miyoFolders.filter((f) => !this.inVault(f.absolute_path) && !isPrivate(`${f.absolute_path}/`) && !(EDITION.everywhere && privateName(`${f.absolute_path}/`))).map(async (f) => ({ path: shortPath(f.absolute_path), name: f.name, skip: f.exclude_folders || [], vault: await aVault(f.absolute_path) })));
    } catch { this.miyoFolders ??= []; } // not installed or not running: the last list it gave still stands
  },

  // Finds the files on every shelf. A shelf can also be a single file.
  async loadOutside() {
    if (!this.miyoFolders && this.miyo()) await this.askMiyo();
    const fs = node("fs")?.promises, out = new Set(), vault = this.vaultPath();
    this.shelfCount = new Map();
    for (const s of this.shelves()) {
      const root = fullPath(s.path), skip = new Set((s.skip || []).map((x) => `${root}/${x}`)), had = out.size;
      const look = async (dir, deep) => {
        for (const e of await fs.readdir(dir, { withFileTypes: true })) {
          const p = `${dir}/${e.name}`;
          if (e.name[0] === "." || e.name === "node_modules" || p === vault || skip.has(p) || isPrivate(`${p}/`) || (e.isDirectory() && EDITION.everywhere && privateName(`${p.slice(root.length)}/`))) continue;
          if (e.isDirectory()) { if (deep < 12) await look(p, deep + 1).catch((x) => console.error("Library: folder not read", p, x)); } else if (READABLE.test(e.name) && out.size < 40000) out.add(p);
        }
      };
      try {
        if (isPrivate(`${root}/`)) continue;
        if ((await fs.stat(root)).isDirectory()) await look(root, 0); else if (READABLE.test(root)) out.add(root);
        this.shelfCount.set(s.path, out.size - had);
      } catch (e) { this.shelfCount.set(s.path, -1); console.error("Library: shelf not found", root, e); }
    }
    this.outside = [...out];
    this.works = null;
    this.watchShelves();
  },
  // New, changed and removed files are picked up a few seconds later.
  watchShelves() {
    this.stopWatching();
    const fs = node("fs");
    if (!fs?.watch) return;
    this.watchers = this.shelves().flatMap((s) => {
      try {
        const w = fs.watch(fullPath(s.path), { recursive: true }, (_, name) => { if (name && this.inVault(`${fullPath(s.path)}/${name}`)) return; if (name && !READABLE.test(name) && /\.\w{1,5}$/.test(name)) return; clearTimeout(this.changed); this.changed = setTimeout(() => this.reshelve(), 4000); });
        w.on("error", () => w.close());
        return [w];
      } catch { return []; }
    });
  },
  stopWatching() { clearTimeout(this.changed); for (const w of this.watchers || []) w.close(); this.watchers = []; },
  async reshelve() { await this.loadOutside(); await this.refresh(); },

  // Puts a folder or file on the shelf. Returns what to tell the person.
  async addShelf(path) {
    if (!ELSEWHERE()) return _t("Folders outside the vault don't work on Windows yet. Put the files in your vault instead.");
    const root = fullPath(path.trim()), data = this.plugin.data;
    if (root[0] !== "/" || root[1] === "/") return _t("Type the whole path, starting with / or ~.");
    if (isPrivate(`${root}/`)) return _t("That folder is private. The Library never reads it.");
    let s;
    try { s = await node("fs").promises.stat(root); } catch { return _t("There is nothing at {0}.", path); }
    if (root === "/" || (home() && `${home()}/`.startsWith(`${root}/`))) return _t("That is the whole computer, or your whole home folder. Choose the folder your books are in.");
    if (!s.isDirectory() && !READABLE.test(root)) return _t("The Library reads Markdown and plain text files.");
    if (this.inVault(root)) return this.addFolder(root.slice(this.vaultPath().length + 1));
    if (this.shelves().some((x) => root === fullPath(x.path) || root.startsWith(`${fullPath(x.path)}/`))) return _t("{0} is already on your shelves.", lastName(root));
    const name = lastName(root).replace(READABLE, "");
    data.shelves = [...this.shelves().filter((x) => !fullPath(x.path).startsWith(`${root}/`)), { path: shortPath(root), name }];
    this.plugin.keep();
    await this.loadOutside();
    this.refresh();
    const n = this.shelfCount.get(shortPath(root)) || 0;
    return n ? _t("Added {0}: {1}", name, plural(n, _t("plural|note"))) : _t("Added {0}. New notes in it are picked up by themselves.", name);
  },
  async removeShelf(path) {
    this.plugin.data.shelves = this.shelves().filter((x) => x.path !== path);
    this.plugin.keep();
    await this.reshelve();
  },

  // The same shape as Obsidian's own files.
  async outsideFiles() {
    if (!this.outside.length || !ELSEWHERE()) return [];
    const { stat } = require("fs").promises, out = [];
    for (let i = 0; i < this.outside.length; i += 64)
      out.push(...(await Promise.all(this.outside.slice(i, i + 64).map(async (path) => { try { const s = await stat(path); return { path, basename: path.split("/").pop().replace(READABLE, ""), stat: { mtime: Math.floor(s.mtimeMs), size: s.size } }; } catch { return null; } }))).filter(Boolean));
    return out;
  },

  // Miyo runs on this Mac; nothing leaves it.
  async searchMeaning(q, folders) {
    const found = JSON.parse(await miyo(["search", "--json", "-n", "40", ...(folders ? folders.flatMap((f) => ["--folder", f]) : ["--source", "documents"]), q.replace(/^[-\s]+/, "")], 45000)), out = [], seen = new Set();
    for (const r of found.results) {
      const path = this.resolve(r.path);
      if (!path || seen.has(path)) continue;
      seen.add(path);
      const body = String(r.content || "").replace(/^NOTE BLOCK CONTENT:\s*/, "");
      out.push({ ...this.describe(path), chunk: body, hits: [], best: null, terms: [], snippet: tidy(body).slice(0, 260) });
    }
    return out;
  },
  // Miyo gives a path that starts with the name of one of its own folders.
  resolve(p) {
    const f = (this.miyoFolders || []).filter((x) => p.startsWith(`${x.name}/`)).sort((a, b) => b.name.length - a.name.length)[0];
    if (f) {
      const full = `${f.absolute_path}${p.slice(f.name.length)}`, base = this.vaultPath();
      if (!base || !full.startsWith(`${base}/`)) return this.outside.includes(full) ? full : null;
      p = full.slice(base.length + 1);
    }
    const own = `${this.app.vault.getName?.() || ""}/`;
    if (own.length > 1 && p.startsWith(own)) p = p.slice(own.length);
    if (p[0] !== "/" && sourceOf(p)) return this.app.vault.getAbstractFileByPath(p) ? p : null;
    for (const x of this.recs.keys()) if (x.endsWith(`/${p}`)) return x;
    return null;
  },
});
Object.assign(LibraryView.prototype, {
  async meaning() {
    const id = this.run;
    this.wantsMeaning = false;
    const own = SOURCES.filter((s) => s.id === "sermons" || s.id === "quotes").flatMap((s) => s.folders);
    this.groups.set("meaning", { busy: true, hits: [] });
    this.draw();
    for (const [key, folders] of [["meaning", own], ["meaningBooks", null]]) {
      let g;
      try {
        let hits = await this.lib.searchMeaning(this.shown, folders);
        if (!folders) hits = hits.filter((x) => x.src !== "sermons" && x.src !== "quotes");
        g = { hits, total: hits.length };
      } catch (e) { console.error("Library: meaning search failed", e); g = { hits: [], total: 0, error: _t("Miyo didn't answer. Check that the Miyo app is running, then try again.") }; }
      if (id !== this.run) return;
      this.groups.set(key, g);
      this.draw();
      if (g.error) return;
    }
  },
});

// The computer's own window for choosing a folder to add, or a file to open.
async function pick(plugin, folder) {
  if (!ELSEWHERE()) return void new Notice(_t("Files outside the vault don't work on Windows yet. Put them in your vault instead."));
  const dialog = window.electron?.remote?.dialog || node("electron")?.remote?.dialog;
  if (!dialog) return void new Notice(_t("This version of Obsidian can't show the file window. Type the path in the Library's settings."));
  const r = await dialog.showOpenDialog({ title: folder ? _t("Add a folder to the Library") : _t("Open a file in the Library"), buttonLabel: folder ? _t("Add") : _t("Open"), properties: folder ? ["openDirectory"] : ["openFile"], filters: folder ? [] : [{ name: _t("Markdown and text"), extensions: ["md", "markdown", "txt"] }] });
  const path = !r.canceled && r.filePaths[0];
  if (!path) return false;
  if (folder) {
    new Notice(await plugin.lib.addShelf(path));
    const more = !plugin.lib.shelfOf(fullPath(path)) ? [] : await alsoIn(fullPath(path)).catch((e) => { console.error("Library: folder not looked through", e); return []; });
    if (more.length) new OwnedModal(plugin, null, more).open();
    return true;
  }
  await plugin.openPath(path);
  return true;
}

EDITION.parts.push({
  setUp(plugin) {
    if (onTouch()) return; // there is nothing outside the vault to open
    plugin.addCommand({ id: "open-file", name: _t("Open a file from this computer"), callback: () => pick(plugin, false) });
    plugin.addCommand({ id: "add-folder", name: _t("Add a folder from this computer"), callback: () => pick(plugin, true) });
    plugin.register(() => plugin.lib.stopWatching());
  },
  async settings(el, tab) {
    if (!ELSEWHERE()) return;
    const { plugin } = tab, { lib } = plugin, gone = (b, what, f) => b.setIcon("x").setTooltip(_t("Remove {0}", what)).onClick(async () => { await f(); tab.display(); });
    new Setting(el).setName(_t("Folders outside this vault")).setDesc(_t("Notes and text files anywhere on this computer. They are read where they are and never changed, and new ones are picked up by themselves. E-books, PDFs and Bibles in the folder are offered to you when you add it."))
      .addButton((b) => b.setButtonText(_t("Add a folder")).onClick(() => pick(plugin, true).then((ok) => ok && tab.display())));
    for (const s of lib.shelves()) {
      const n = lib.shelfCount?.get(s.path);
      new Setting(el).setName(s.name).setDesc(`${s.path}: ${n === undefined ? _t("not read yet") : n < 0 ? _t("not found") : plural(n, _t("plural|file"))}`).addExtraButton((b) => gone(b, s.name, () => lib.removeShelf(s.path)));
    }
    let typed = ""; const slot = h("div.lib-miyo");
    new Setting(el).setName(_t("Add by path")).setDesc(_t("A folder, or one Markdown or text file.")).addText((t) => t.setPlaceholder("~/Books").onChange((v) => { typed = v; })).addButton((b) => b.setButtonText(_t("Add")).onClick(async () => { if (!typed.trim()) return; new Notice(await lib.addShelf(typed)); tab.display(); }));
    const more = (lib.miyo() ? plugin.data.fromMiyo || [] : []).filter((m) => !lib.shelves().some((s) => s.path === m.path));
    for (const m of more) new Setting(el).setName(m.name).setDesc(_t("{0}: in Miyo, not on your shelves", m.path)).addButton((b) => b.setButtonText(_t("Add")).onClick(async () => { new Notice(await lib.addShelf(m.path)); tab.display(); }));
    el.append(slot);
    if (!lib.miyo() && !(await node("fs")?.promises.stat(`${home()}/.miyo/bin/miyo`).then(() => true, () => false))) return;
    new Setting(slot).setName(_t("Search by meaning")).setDesc(_t("With Miyo, the app on this computer. It finds a passage when you only half remember the words. The folders you chose in Miyo go on your shelves too. Nothing leaves this computer."))
      .addToggle((t) => t.setValue(!!lib.miyo()).onChange(async (on) => { plugin.data.miyo = on; plugin.keep(); lib.miyoFolders = null; await lib.reshelve(); tab.display(); }));
  },
});
