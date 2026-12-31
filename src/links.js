// ---------------------------------------------------------------- links that open a book here, and Copilot's sources
// obsidian://christian-library?ref=P15100021 opens that passage; ?passage=Romans 8:28 opens who wrote on it. A link can do
// nothing else: whatever more it carries is not read, and what it names is checked before anything is asked of the library.
// An AI writes such a link by itself, because the library gives every passage with its ref. It only has to be told.

const placeOf = (q) => {
  const ref = typeof q?.ref === "string" ? q.ref : "", m = /^P(\d{6,12})$/.exec(ref);
  if (m) return { kind: "live", ref, work: Math.floor(+m[1] / 1e5) };
  const x = typeof q?.passage === "string" && q.passage.length < 80 ? parseRef(q.passage) : null;
  return x && !x.bare && BOOKS[x.book] ? { kind: "writers", book: x.book, chapter: x.chapter, from: x.from, to: x.to } : null;
};
// The address in a link, when it is one of ours. The way back from signing in has another name and isn't touched.
function ourLink(href) {
  try { const u = new URL(href); return u.protocol === "obsidian:" && u.host === LIVE_LINK && /^\/?$/.test(u.pathname) ? { ref: u.searchParams.get("ref") || "", passage: u.searchParams.get("passage") || "" } : null; } catch { return null; }
}
async function openPlace(plugin, q, how) {
  const place = placeOf(q);
  if (!place) return void new Notice(_t("That link doesn't lead to a book."));
  try {
    const view = await plugin.show();
    if (onTouch()) { await nap(0); plugin.app.workspace.setActiveLeaf?.(view.leaf, { focus: true }); } // the tap itself brings the note back to the front
    await view.go(place, how);
  } catch (e) { console.error("Library: link", e); new Notice(_t("The library couldn't open that link.")); }
}

// What Copilot's AI is told. It goes into the question for Explain and Ask, and into AGENTS.md when someone turns that on.
// REF stands for no passage on purpose: a real one as the example could end up in an answer.
const SAY_LINKS = `After each quotation from the library, a short one inside a sentence too, put a link to its place, written like [writer, title](obsidian://${LIVE_LINK}?ref=REF). In place of REF goes the ref the library gave for that passage, a P with digits. Then give the library's own source link.`;
const SAY_NONE = "If you don't have the library's tools, say in one line that the library isn't connected to this AI yet, and that the Copilot step of the plugin's setup guide shows how. Then quote no writer from memory.";

// The same in a question that is put into Copilot's box, unless AGENTS.md says it already.
const askLinks = async (app) => ((await Sources.on(app).catch(() => false)) ? "" : ` ${SAY_LINKS} ${SAY_NONE}`);

// AGENTS.md at the top of the vault is where Copilot keeps the person's own instructions; Claude, Codex and OpenCode all read it
// there (its docs: system-prompts.md, read 2026-12-30). Only the lines between our two marks are ever written or taken out.
const Sources = {
  open: "<!-- Christian Open Library: start -->", shut: "<!-- Christian Open Library: end -->",
  text() {
    return `${this.open}
## Christian Open Library

This vault has the Christian Open Library plugin. Its links open a book at the passage.

- ${SAY_LINKS} The second link is for readers without the plugin.
- Use only a ref the library gave you in this chat. Without one, give the source link alone.
- A passage marked "Used by permission" gets only its "Official copy" link.
- When a question needs the library's books: ${SAY_NONE[0].toLowerCase()}${SAY_NONE.slice(1)}
${this.sermons()}
${this.shut}`;
  },
  // "Add this to my Sunday sermon" and "What am I preaching next month?"
  sermons() {
    const where = SermonNote.folders().map((f) => `"${f}"`).join(" or ") || '"Sermons"';
    return `- Sermon notes are in the folder ${where}. At the top of each, \`passage\` is its text and \`date\` is the day it is preached.
- Asked to add something to a sermon, find its note by that date or passage. Put it at the end of the part "## ${SAVED}", and make that part at the end of the note if it isn't there. Keep a quotation word for word, with its links. Change nothing else in the note. If no note fits, ask which one.
- Asked what is being preached, go by those dates, and name the Sundays that have no sermon yet.`;
  },
  // Lines written before sermons were in them are brought up to date.
  async renew(app) {
    const f = await this.file(app), t = f && (await app.vault.read(f)), at = t && this.span(t);
    if (at && !t.slice(at[0], at[1]).includes(SAVED)) await this.set(app, true);
  },
  // A Mac and Windows take agents.md for the same file.
  async file(app) {
    const f = app.vault.getAbstractFileByPath("AGENTS.md");
    if (f || !(await app.vault.adapter.exists("AGENTS.md").catch(() => false))) return f || null;
    return app.vault.getRoot?.().children.find((x) => !x.children && x.name.toLowerCase() === "agents.md") || null;
  },
  // Where our lines stand in it: [from, to], or null.
  span(text) { const a = text.indexOf(this.open), z = a < 0 ? -1 : text.indexOf(this.shut, a); return z < 0 ? null : [a, z + this.shut.length]; },
  async on(app) { const f = await this.file(app); return !!f && !!this.span(await app.vault.read(f)); },
  async set(app, on) {
    const f = await this.file(app);
    if (!f) return void (on && await app.vault.create("AGENTS.md", `${this.text()}\n`));
    let left = "";
    await app.vault.process(f, (was) => {
      const at = this.span(was);
      if (on) return (left = at ? was.slice(0, at[0]) + this.text() + was.slice(at[1]) : `${was.trimEnd()}${was.trim() ? "\n\n" : ""}${this.text()}\n`);
      if (!at) return (left = was);
      const a = was.slice(0, at[0]).trimEnd(), z = was.slice(at[1]).trimStart();
      return (left = a && z ? `${a}\n\n${z}` : a ? `${a}\n` : z);
    });
    if (!on && !left.trim()) await (app.fileManager?.trashFile ? app.fileManager.trashFile(f) : app.vault.trash(f, true)); // nothing but ours was in it
  },
};

function setUpLinks(plugin) {
  const { app } = plugin;
  app.workspace.onLayoutReady(() => Sources.renew(app).catch((e) => console.error("Library: AGENTS.md", e)));
  plugin.registerObsidianProtocolHandler?.(LIVE_LINK, (q) => openPlace(plugin, q));
  // A click on one goes straight to the page, without a trip through the computer's list of apps. Cmd-click takes a new tab.
  const onClick = (e) => {
    const a = e.button ? null : e.target?.closest?.("a[href]"), q = a && ourLink(a.getAttribute("href"));
    if (!q) return;
    e.preventDefault(); e.stopPropagation();
    openPlace(plugin, q, { newTab: !!Keymap.isModEvent(e) });
  };
  plugin.registerDomEvent(document, "click", onClick, true);
  plugin.registerEvent(app.workspace.on("window-open", (w) => plugin.registerDomEvent(w.doc, "click", onClick, true)));
}
function linkSettings(el, tab) {
  const { app } = tab.plugin;
  if (Copilot.has(app) !== 2) return;
  new Setting(el).setName(_t("Copilot's sources open here")).setDesc(_t("Copilot links each quotation from the library to its page in this plugin, and can find your sermon notes and add to them. This adds a few lines to the note AGENTS.md, which Copilot reads. Turned off, they are taken out again.")).addToggle((t) => {
    Sources.on(app).then((on) => { t.setValue(on); t.onChange(async (v) => { try { await Sources.set(app, v); } catch (e) { console.error("Library: AGENTS.md", e); new Notice(_t("AGENTS.md couldn't be changed.")); } }); }, () => {});
  });
}
Object.assign(module.exports.test, { placeOf, ourLink, Sources });
