// ---------------------------------------------------------------- a free Bible as notes
// Some people want the Bible itself in their vault: a note for each chapter, to link to, to search and to see in the graph.
// The notes are plain Markdown and stay when this plugin goes. Only the free Bibles are written, a note that is there already
// is never touched, and the Library knows these notes as a Bible, not as notes on one.

const NOTES_OF = "bible-notes"; // the property of the folder's first note that says which Bible this is
const bibleNotesDir = (name) => `${_t("Bibles")}/${name}`;
const bookIn_ = (lang, b) => (lang === "es" ? ES_BOOKS[b] : BOOKS[b][0]);
// Every note of a Bible, as [path, text]. mark goes after each chapter's name when the vault has notes of these names already.
function chapterNotes(books, { id, name, about, lang, mark = "" }) {
  const dir = bibleNotesDir(name), title = (b, c) => `${bookIn_(lang, b)} ${c}${mark}`, out = [], list = [];
  books.forEach((B, b) => {
    const n = B?.length || 0; if (!n) return;
    const place = (b === 18 ? (lang === "es" ? "Salmos" : _t("Psalms")) : bookIn_(lang, b)), links = [];
    B.forEach((verses, i) => {
      const c = i + 1; if (!verses?.some(Boolean)) return;
      const near = [B[i - 1]?.some(Boolean) && `← [[${title(b, c - 1)}]]`, B[i + 1]?.some(Boolean) && `[[${title(b, c + 1)}]] →`].filter(Boolean).join(" · "), body = [];
      for (let v = 1; v <= verses.length; v++) { const [a, z] = together(verses, v); if (a !== v || !verses[v - 1]) continue; body.push(`###### ${z > a ? `${a}-${z}` : a}\n${escMd(oneLine(unhide(verses[v - 1])))}`); }
      out.push([`${dir}/${String(b + 1).padStart(2, "0")} ${place}/${title(b, c)}.md`, `${near ? `${near}\n\n` : ""}# ${title(b, c)}\n\n${body.join("\n\n")}\n`]);
      links.push(`[[${title(b, c)}|${c}]]`);
    });
    if (links.length) list.push(`**${place}** ${links.join(" ")}`);
  });
  // The first note comes last: once it is there, all the others are.
  out.push([`${dir}/${name}.md`, `---\n${NOTES_OF}: ${id}\n---\n\n# ${name}\n\n${about}\n\n${list.join("\n\n")}\n`]);
  return out;
}
const creditOf = (id) => (id === "nbv" ? NBV_CREDIT : id === "kjv" ? _t("This Bible is in the public domain. In the United Kingdom the rights belong to the Crown.") : _t("This Bible is in the public domain."));
// Which free Bible the notes in a folder are, when this plugin wrote them.
function notesWritten(app, root) {
  if (!root) return "";
  const f = app.vault.getAbstractFileByPath(`${root}/${root.split("/").pop()}.md`), id = f && app.metadataCache.getFileCache(f)?.frontmatter?.[NOTES_OF];
  return FREE.some((x) => x[0] === id) ? id : "";
}
async function writeBibleNotes(plugin, id, say = () => {}) {
  const { app, lib, data } = plugin, { vault } = app, free = FREE.find((x) => x[0] === id); if (!free || !lib.has(id)) return null;
  const books = await lib.bible(id), lang = ["valera", "nbv"].includes(id) ? "es" : "", name = free[1], dir = bibleNotesDir(name), tag = BIBLE.get(id)?.tag || id.toUpperCase();
  // Other notes called "Romans 8", such as somebody's own on that chapter, keep the short name to themselves.
  const names = new Set(vault.getMarkdownFiles().filter((f) => !f.path.startsWith(`${dir}/`)).map((f) => f.path.split("/").pop().slice(0, -3).toLowerCase()));
  const had = vault.getMarkdownFiles().some((f) => f.path.startsWith(`${dir}/`) && f.path.endsWith(` (${tag}).md`)), taken = had || books.some((B, b) => B?.some((_, i) => names.has(`${bookIn_(lang, b)} ${i + 1}`.toLowerCase())));
  const notes = chapterNotes(books, { id, name, about: `${free[2]}. ${creditOf(id)}`, lang, mark: taken ? ` (${tag})` : "" });
  // Known before the first one is written, so they are never taken for another Bible or for notes on a passage.
  const x = chapterName(notes[0][0]), key = `${x.root}|${x.rest.toLowerCase()}`; data.bibleNotes = { ...data.bibleNotes, [id]: key }; useRoots(plugin); plugin.keep();
  const folder = async (path) => { const bits = path.split("/").slice(0, -1); for (let i = 1; i <= bits.length; i++) { const d = bits.slice(0, i).join("/"); if (!vault.getAbstractFileByPath(d)) await vault.createFolder(d).catch((e) => { if (!vault.getAbstractFileByPath(d)) throw e; }); } };
  let made = 0;
  for (let i = 0; i < notes.length; i++) {
    const [path, text] = notes[i];
    if (!vault.getAbstractFileByPath(path)) { await folder(path); await vault.create(path, text); made++; }
    if (i % 20 === 0) { say(i, notes.length); await new Promise((r) => setTimeout(r)); }
  }
  return { made, all: notes.length, dir, first: notes[notes.length - 1][0] };
}

class BibleNotesModal extends (Modal || class {}) {
  constructor(plugin, after) { super(plugin.app); this.plugin = plugin; this.after = after; }
  onOpen() {
    const { contentEl, plugin } = this, { lib } = plugin, here = FREE.filter(([id]) => PACKS[id]);
    contentEl.classList.add("lib-root", "lib-copy", "lib-own");
    const pick = h("select.dropdown", { "aria-label": _t("Which Bible") }, here.map(([id, name]) => h("option", { value: id, text: name }))), said = h("p.lib-own-p", { role: "status" }), go = h("button.lib-btn.lib-main", { type: "button", text: _t("Write the notes") });
    pick.value = here.find(([id]) => plugin.data.bibles?.includes(id))?.[0] || here.find(([id]) => lib.has(id))?.[0] || here[0][0];
    contentEl.append(h("h2", { text: _t("A Bible as notes") }), h("p.lib-own-p", { text: _t("This puts a whole Bible in your vault, with a note for each chapter. You can link to it, search it and write in it like any other note. The notes are yours and stay if you remove this plugin.") }),
      h("p.lib-own-p", { text: _t("It's about 1,200 notes and 5 MB. If your vault syncs, the first sync takes a while.") }), h("div.lib-bible-notes", null, pick, go), said);
    go.onclick = async () => {
      go.disabled = pick.disabled = true;
      const id = pick.value, name = FREE.find((x) => x[0] === id)[1];
      try {
        if (!lib.has(id) && !(await getPacks(plugin, [id], (t) => { said.textContent = t; }))) { go.disabled = pick.disabled = false; return; }
        const got = await writeBibleNotes(plugin, id, (i, n) => { said.textContent = _t("Writing {0} of {1} notes. Leave Obsidian open.", nf.format(i), nf.format(n)); });
        said.replaceChildren(got.made ? _t("{0} is in your vault, in the folder “{1}”. ", name, got.dir) : _t("{0} was in your vault already. ", name), h("button.lib-more", { type: "button", text: _t("Open it"), onclick: () => { this.close(); plugin.app.workspace.openLinkText(got.first.replace(/\.md$/, ""), "", "tab"); } }));
        go.parentElement.hidden = true;
      } catch (e) { console.error("Library: Bible as notes", e); said.textContent = _t("The notes couldn't all be written. Press the button again to go on where it stopped."); go.disabled = pick.disabled = false; }
    };
  }
  onClose() { this.contentEl.replaceChildren(); this.after?.(); }
}
function setUpBibleNotes(plugin) {
  plugin.addCommand({ id: "bible-notes", name: _t("Put a Bible in this vault as notes"), callback: () => new BibleNotesModal(plugin).open() });
}
function bibleNotesSettings(el, tab) {
  new Setting(el).setName(_t("A Bible as notes")).setDesc(_t("Puts a free Bible in your vault with a note for each chapter. You can link to it and search it like any other note.")).addButton((b) => b.setButtonText(_t("Choose a Bible")).onClick(() => new BibleNotesModal(tab.plugin, () => tab.display()).open()));
}
Object.assign(module.exports.test, { chapterNotes, writeBibleNotes });
