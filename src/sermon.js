// ---------------------------------------------------------------- for the sermon: what is saved for it
// "Save" beside a result in the Sermon guide puts it into the sermon note on that passage, word for word, with where it is from.

function sentencesOf(text) { // [{ at, s }]
  const out = [], re = /[.?!]["”’']*\s+(?=["“‘'(]*\s?[A-Z])/g;
  let from = 0;
  for (const m of text.matchAll(re)) {
    if (/(?:^|[\s("“])(?:Mr|Mrs|Dr|Rev|St|Messrs|Gen|Col|Capt|Bp|Hon|Prof|vs?|ver|vol|ch|chap|p|pp|No|[A-Z])\.\s+$/.test(text.slice(from, m.index + m[0].length)) && m[0][0] === ".") continue;
    out.push({ at: from, s: text.slice(from, m.index + m[0].length) }); from = m.index + m[0].length;
  }
  if (from < text.length) out.push({ at: from, s: text.slice(from) });
  return out;
}
// ==== notes
// A sermon note is a plain note in the sermons folder with the passage at its top. What is saved for it goes to the end of
// one part of that note, and nothing else in the note is touched.

const SAVED = _t("Saved for this sermon"), SAVED_EVER = bothWays("Saved for this sermon").join("|"); // a note may have been begun in the other language
function savedPart(text) { // [first line under the heading, the line after its last] or null
  const lines = text.split("\n"), at = lines.findIndex((l) => new RegExp(`^#{1,6}\\s+(?:${SAVED_EVER})\\s*$`, "i").test(l));
  if (at < 0) return null;
  const deep = /^#+/.exec(lines[at])[0].length, next = lines.findIndex((l, i) => i > at && new RegExp(`^#{1,${deep}}\\s`).test(l));
  return { lines, from: at + 1, to: next < 0 ? lines.length : next };
}
const savedIn = (text) => { const p = savedPart(text); return p ? p.lines.slice(p.from, p.to).join("\n") : ""; };
// Whether something is saved there already. "John 3:1" isn't in "John 3:16", in "John 3:1–5" or in "1 John 3:1".
function holds(saved, key) {
  for (let i = saved.indexOf(key); i >= 0; i = saved.indexOf(key, i + 1)) if (!/^(?:\d|[-–—]\d)/.test(saved.slice(i + key.length)) && !/(?:[\p{L}\p{N}]|\d\s)$/u.test(saved.slice(Math.max(0, i - 2), i))) return true;
  return false;
}
function intoSaved(text, md) {
  const p = savedPart(text), put = md.trim();
  if (!p) return `${text.trimEnd()}${text.trim() ? "\n\n" : ""}## ${SAVED}\n\n${put}\n`;
  let to = p.to;
  while (to > p.from && !p.lines[to - 1].trim()) to--;
  const rest = p.lines.slice(p.to).join("\n");
  return `${p.lines.slice(0, to).join("\n")}\n\n${put}\n${rest ? `\n${rest}` : ""}`;
}
const dayOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysOn = (n, d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const nextSunday = (d = new Date()) => daysOn(7 - d.getDay(), d);

// What the reader has set for them, in data.sermon: template (the path of a note), folders, books (a folder for each book).
const SermonNote = {
  made: new Map(), line: Promise.resolve(), plugin: null,
  own() { return this.plugin?.data.sermon || {}; },
  chosen() { return (this.own().folders || []).filter((f) => f && !isPrivate(`${f}/`)); },
  usual: () => (SOURCES.find((s) => s.id === "sermons")?.folders || []).filter(Boolean),
  folders() { return [...new Set([...this.chosen(), ...this.usual()])]; }, // where they are looked for: the older ones stay known
  folder(vault) { const all = this.usual(); return all.find((f) => vault.getAbstractFileByPath(f)) || all[0] || "Sermons"; },
  // Where a new one goes. With more than one folder chosen the reader says which; "" when they turned away.
  async where(app, book) {
    const mine = this.chosen(), folder = mine.length > 1 ? await new Promise((done) => new PickOne(app, _t("Where does this note go?"), () => mine, done).open()) : mine[0] || this.folder(app.vault);
    return folder && this.own().books ? `${folder}/${bookFolder(app.vault, folder, book)}` : folder || "";
  },
  // What a property says, however its name is written. Obsidian makes no difference between "Date" and "date".
  top(app, f) { const t = app.metadataCache.getFileCache(f)?.frontmatter || {}, of = (k) => t[k] ?? t[Object.keys(t).find((x) => x.toLowerCase() === k)]; return { passage: of("passage"), date: of("date") }; },
  // The passage a note is for, when it is a sermon note.
  on(app, f) {
    if (f?.extension !== "md" || isPrivate(f.path) || !this.folders().some((d) => f.path.startsWith(`${d}/`))) return null;
    const said = this.top(app, f).passage;
    return (said && parseRef(String(said))) || this.made.get(f.path) || null;
  },
  // The one being worked on for a passage: the one that is open, else the latest whose day isn't long past.
  find(app, ref) {
    const open = OpenNote.file()?.path, old = dayOf(daysOn(-14)), same = (r) => r.from === ref.from && r.to === ref.to;
    const meets = (r) => r && r.book === ref.book && r.chapter === ref.chapter && (!r.from || !ref.from || (r.from <= Math.max(ref.to, ref.from) && Math.max(r.to, r.from) >= ref.from));
    return app.vault.getMarkdownFiles().map((f) => ({ f, r: this.on(app, f), day: String(this.top(app, f).date || "9999").slice(0, 10) }))
      .filter((x) => meets(x.r) && (x.f.path === open || !(x.day < old)))
      .sort((a, b) => (b.f.path === open) - (a.f.path === open) || same(b.r) - same(a.r) || (a.day < b.day ? 1 : a.day > b.day ? -1 : 0) || b.f.stat.mtime - a.f.stat.mtime)[0]?.f || null;
  },
  // key: what shows that it is there already.
  save(reader, ref, id, key, make) {
    const job = this.line.then(async () => {
      const { app } = reader, md = await make();
      if (!md) return false;
      const path = this.find(app, ref)?.path || (await reader.newSermonNote(ref, id)), file = path && app.vault.getAbstractFileByPath(path);
      if (!file) return false;
      await app.vault.process(file, (t) => (holds(savedIn(t), key) ? t : intoSaved(t, md)));
      new Notice(_t("Saved to “{0}”", file.basename));
      return true;
    }).catch((e) => { console.error("Library: save for the sermon", e); new Notice(_t("That couldn't be saved to the note.")); return false; });
    this.line = job;
    return job;
  },
};

// ==== the reader's own template and folders
// A list to choose one from. done gets what was chosen, or nothing when it was closed.
class PickOne extends (SuggestModal || class {}) {
  constructor(app, hint, list, done) { super(app); this.list = list; this.done = done; this.setPlaceholder(hint); }
  getSuggestions(q) { const want = q.toLowerCase().split(" ").filter(Boolean); return (this.all ??= this.list()).filter((x) => want.every((w) => x.toLowerCase().includes(w))); }
  renderSuggestion(x, el) { el.textContent = x.replace(/\.md$/, ""); }
  onChooseSuggestion(x) { this.done(x); }
  onClose() { super.onClose?.(); setTimeout(() => this.done("")); } // Obsidian closes it first and says what was chosen after
}

// The folder for a book of the Bible: one that is there under any of its names ("1 Thess", "1 and 2 Cor", "45 Romans"), else a new one.
function booksNamed(name) {
  const s = name.replace(/^\d\d\s*[-.]?\s*/, ""), two = /^([1-3])\s*(?:and|y|&|,|-|–)\s*([1-3])\s+(.+)$/i.exec(s);
  return (two ? [`${two[1]} ${two[3]}`, `${two[2]} ${two[3]}`] : [s]).map(findBook).filter((b) => b >= 0);
}
function bookFolder(vault, folder, book) {
  const there = (vault.getAbstractFileByPath(folder)?.children || []).filter((x) => x.children).map((x) => ({ name: x.name || lastName(x.path), books: booksNamed(x.name || lastName(x.path)) })).filter((x) => x.books.includes(book));
  return there.sort((a, b) => a.books.length - b.books.length)[0]?.name || bookName(book).replace(/^(Psalm|Salmo)$/, "$1s");
}

// A note made from the reader's template. At its top stand always the passage, the chapter and the day, by which the note is
// found again. The rest is theirs, with what stands in {{ }} filled in: Obsidian's own title, date and time, and passage and verses.
function fromTemplate(text, x) {
  text = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const m = /^---[ \t]*\n([\s\S]*?\n)??---[ \t]*(?:\n|$)/.exec(text), body = m ? text.slice(m[0].length) : text, head = (m?.[1] || "").split("\n").slice(0, -1);
  const missing = [];
  for (const [k, v] of [["passage", yamlText(x.passage)], ["chapter", yamlText(x.chapter)], ["date", x.day]]) {
    const at = head.findIndex((l) => new RegExp(`^${k}[ \\t]*:`, "i").test(l));
    if (at < 0) { missing.push(`${k}: ${v}`); continue; }
    let to = at + 1; while (to < head.length && /^(?:[ \t]|-[ \t])/.test(head[to])) to++; // a list under it goes too
    head.splice(at, to - at, `${head[at].slice(0, k.length)}: ${v}`);
  }
  head.unshift(...missing);
  const now = window.moment?.(), as = now ? x.formats || {} : null, fill = (t) => t.replace(/\{\{\s*(passage|title|date|time)\s*(?::([^}]*))?\}\}/gi, (all, k, how) => {
    k = k.toLowerCase();
    if (k === "passage") return x.passage;
    if (k === "title") return x.title;
    if (!as) return k === "date" ? dayOf(new Date()) : new Date().toTimeString().slice(0, 5);
    return now.format(how?.trim() || (k === "date" ? as.date || "YYYY-MM-DD" : as.time || "HH:mm"));
  });
  // The verses are a quotation of their own on a line of their own; within a line they are only words.
  const line = x.verses.replace(/^> ?/gm, "").replace(/\s+/g, " ").trim(), filled = fill(body).replace(/^[ \t]*(?:>[ \t]*)?\{\{\s*verses\s*\}\}[ \t]*$/gim, () => x.verses).replace(/\{\{\s*verses\s*\}\}/gi, () => line);
  return `---\n${head.map((l) => fill(l)).join("\n")}\n---\n${filled.replace(/\s*$/, "")}\n`;
}

function sermonSettings(el, tab) {
  const { plugin } = tab, { app } = plugin, { vault } = app, own = SermonNote.own(), { template = "", folders = [] } = own;
  const set = async (x) => {
    plugin.data.sermon = { ...own, ...x }; plugin.lib.useFolders(); plugin.keep(); tab.display();
    if (!x.folders) return;
    await plugin.lib.refresh();
    if (await Sources.on(app)) await Sources.set(app, true); // Copilot's lines name the folders
  };
  const off = (b, what, f) => b.setIcon("x").setTooltip(_t("Remove {0}", what)).onClick(f), notes = () => { const first = (p) => /(?:^|\/)_?(?:templates?|plantillas?)\//i.test(p); return vault.getMarkdownFiles().map((f) => f.path).filter((p) => !isPrivate(p)).sort((a, b) => first(b) - first(a) || a.localeCompare(b)); };
  const dirs = () => [...new Set([...(vault.getAllLoadedFiles?.() || []).filter((f) => f.children && f.path !== "/").map((f) => f.path), ...vault.getMarkdownFiles().flatMap((f) => { const d = f.path.split("/").slice(0, -1); return d.map((_, i) => d.slice(0, i + 1).join("/")); })])].filter((f) => !isPrivate(`${f}/`) && !folders.includes(f)).sort((a, b) => a.localeCompare(b));
  new Setting(el).setName(_t("Your own template for sermon notes")).setDesc(_t("Start each sermon note from a note of yours, such as a worksheet. Where you write {{verses}} in it, the words of the passage are put in. {{passage}}, {{title}}, {{date}} and {{time}} are filled in too."))
    .addButton((b) => b.setButtonText(_t("Choose a note")).onClick(() => new PickOne(app, _t("A note to start from"), notes, (p) => p && set({ template: p })).open()));
  if (template) new Setting(el).setName(template.replace(/\.md$/, "")).addExtraButton((b) => off(b, lastName(template).replace(/\.md$/, ""), () => set({ template: "" })));
  new Setting(el).setName(_t("Folders for sermon notes")).setDesc(folders.length > 1 ? _t("You are asked which one each time you start a note.") : folders.length ? _t("New sermon notes go here. Add another and you are asked each time.") : _t("New sermon notes go in “{0}”. You can choose a folder of your own. With more than one you are asked each time.", SermonNote.folder(vault)))
    .addButton((b) => b.setButtonText(_t("Add a folder")).onClick(() => new PickOne(app, _t("A folder in this vault"), dirs, (f) => f && set({ folders: [...folders, f] })).open()));
  for (const f of folders) new Setting(el).setName(f).addExtraButton((b) => off(b, f, () => set({ folders: folders.filter((x) => x !== f) })));
  new Setting(el).setName(_t("A folder for each book of the Bible")).setDesc(_t("A note on Romans 8 then goes in a folder called Romans. One you already have is used.")).addToggle((t) => t.setValue(!!own.books).onChange((v) => set({ books: v })));
}

// As much of a passage as a quote may be, ended at a sentence.
function quoteOf(text) {
  const n = (s) => s.split(/\s+/).filter(Boolean).length;
  let out = "";
  for (const { s } of sentencesOf(text)) { if (out && n(out) + n(s) > LIVE_MAX.words) break; out += s; }
  out = out.trim();
  if (n(out) > LIVE_MAX.words) out = out.split(/\s+/).slice(0, LIVE_MAX.words).join(" ");
  return /[.?!:;]["”’')\]]*$/.test(out) ? out : `${out} …`;
}

Object.assign(Reader.prototype, {
  // What goes into the note for one of the library's passages, from where its row begins.
  hitNote(x, text) {
    return `${this.quoteNote(quoteOf(text), { ...x, page: (x.pages || "").replace(/^pp?\. /, "") })}${x.note ? `\n>\n> ${escMd(x.note)}` : ""}`;
  },
});
Object.assign(module.exports.test, { intoSaved, savedIn, holds, nextSunday, SermonNote, quoteOf, PickOne, bookFolder, fromTemplate, sermonSettings });
