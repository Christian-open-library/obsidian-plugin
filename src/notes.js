
// ---------------------------------------------------------------- Bible verses inside your own notes
// A reference in a note ("Romans 8:28") can be pointed at to read it, and opened from there. Typing --rom 8:28 offers
// the verse itself. The note is never changed by this, except when you choose something from that list.

const { EditorSuggest } = require("obsidian");
const module_ = (name) => { try { return require(name); } catch { return null; } };

// Books as people write them, each with a capital. Short forms that are also plain words (Is, Am) are left out.
const NOTE_BOOKS = (() => {
  const out = new Set([_t("Psalms"), "Song of Songs"]), skip = new Set(["is", "am", "re", "so", "act", "pp", "eve"]);
  for (const [name, short] of BOOKS) {
    out.add(name.replace(/^\d /, ""));
    for (const a of short.split(" ")) { const w = a.replace(/^\d/, ""); if (w.length > 1 && !skip.has(w)) out.add(w[0].toUpperCase() + w.slice(1)); }
  }
  if (LANG === "es") for (const name of [...ES_BOOKS.map((x) => x.replace(/^\d /, "")), "Salmos", "Cantar de los Cantares", "Hechos de los Apóstoles", ..."Gn Ex Éx Lv Dt Jos Jue Rt Esd Neh Est Sal Ecl Cnt Jer Lm Ez Dn Os Jl Abd Jon Miq Nah Hab Sof Hag Zac Mal Mr Mc Lc Hch Ro Gá Ef Fil Flp Stg Ap Co Cor Ts Ti Tes".split(" ")]) out.add(name).add(unaccented(name));
  return [...out].sort((a, b) => b.length - a.length).map((x) => x.replace(/ /g, "\\s"));
})();
// The whole name of a book, in either language.
const wholeName = (b, said) => [enName(b), ...(LANG === "es" ? [ES_BOOKS[b], "Salmos", "Cantar de los Cantares"] : [])].some((n) => squash(unaccented(n)).replace(/^\d/, "") === squash(unaccented(said)));
const NOTE_REF = new RegExp(`(?:([1-3]|I{1,3})(?:\\.?[ªº])?\\s?)?(${NOTE_BOOKS.join("|")})(?!\\p{L})\\.?\\s?(\\d{1,3})(?:(?::\\s?|\\.(?=\\d))(\\d{1,3})(?:\\s?[-–—]\\s?(\\d{1,3})(?![\\d:.]\\d|\\d))?)?(?![\\p{N}]|:\\d)`, "gu");
// The references in a piece of text: where each begins and ends, and what it is.
function noteRefs(text) {
  const out = [];
  if (!/\d/.test(text)) return out;
  for (const m of notAfter(/[\p{L}\p{N}]$/u, NOTE_REF, text)) {
    const tail = `${m[3]}${m[4] ? `:${m[4]}${m[5] ? `-${m[5]}` : ""}` : ""}`, num = m[1] ? m[1].replace(/^I+$/, (x) => String(x.length)) : "";
    let at = m.index, ref = parseRef(`${num ? `${num} ` : ""}${m[2]} ${tail}`);
    if (!ref && num) { ref = parseRef(`${m[2]} ${tail}`); at = m.index + m[0].indexOf(m[2]); }
    if (!ref || ref.bare) continue;
    // With no verse, only the whole name of a book counts, and not one that is also a common word.
    if (!m[4] && !oneChapter(ref.book) && (!wholeName(ref.book, m[2]) && !/^psalm/i.test(m[2]) || /^(Mark|Numbers|Marcos|N[uú]meros)$/.test(m[2]))) continue;
    out.push({ at, end: m.index + m[0].length, ref });
  }
  return out;
}
const noteRefOf = (el) => { const [book, chapter, from, to] = el.dataset.libRef.split(".").map(Number); return { book, chapter, from, to }; };
const noteRefKey = (r) => [r.book, r.chapter, r.from, r.to].join(".");

// The small card with the verse in it.
class VersePeek {
  constructor(plugin) { this.plugin = plugin; }
  over(el) {
    clearTimeout(this.hiding);
    if (this.el === el && this.card) return;
    clearTimeout(this.showing);
    this.showing = setTimeout(() => this.show(el).catch((e) => console.error("Library: verse not shown", e)), this.card ? 60 : 280);
  }
  out() { clearTimeout(this.showing); clearTimeout(this.hiding); this.hiding = setTimeout(() => this.hide(), 220); }
  hide() { clearTimeout(this.showing); clearTimeout(this.hiding); this.card?.remove(); this.card = null; this.el = null; }
  async show(el) {
    const { plugin } = this, ref = noteRefOf(el), doc = el.ownerDocument, turn = (this.turn = (this.turn || 0) + 1);
    if (plugin.bare) return;
    const vs = (await plugin.lib.bible(spanishBible() || "prime"))[ref.book]?.[ref.chapter - 1] || [];
    if (turn !== this.turn || !el.isConnected) return;
    const a = ref.from || 1, z = Math.min(ref.from ? ref.to : vs.length, vs.length, a + 9), more = Math.min(ref.from ? ref.to : vs.length, vs.length) > z;
    if (a > vs.length) return;
    this.hide();
    this.el = el;
    const text = h("p.lib-peek-t"), go = (f) => (e) => { this.hide(); f(e).catch((err) => { console.error("Library: open from note", err); new Notice(_t("That couldn't be opened.")); }); };
    for (let v = together(vs, a)[0]; v <= z; v++) if (vs[v - 1]) { const [n, m] = together(vs, v); text.append(z > a || m > n ? h("sup", { text: `${verseNumbers(n, m)} ` }) : "", `${vs[v - 1]} `); }
    if (more) text.append("…");
    this.card = h("div.lib-root.lib-peek", { onmouseenter: () => clearTimeout(this.hiding), onmouseleave: () => this.out() },
      h("p.lib-peek-r", null, h("b", { text: refText(ref) }), h("span", { text: BIBLE.get("prime").tag })), text,
      h("p.lib-peek-a", null, h("button.lib-btn", { type: "button", text: _t("Open"), onclick: go((e) => plugin.openRef(ref, Keymap.isModEvent(e))) }), h("button.lib-btn", { type: "button", text: _t("Old writers on this"), onclick: go(async () => (await plugin.show()).writers(ref)) })));
    doc.body.append(this.card);
    const r = [...el.getClientRects()].pop() || el.getBoundingClientRect(), box = this.card.getBoundingClientRect(), win = doc.defaultView;
    this.card.style.left = `${Math.max(8, Math.min(r.left, win.innerWidth - box.width - 8))}px`;
    this.card.style.top = `${r.bottom + 6 + box.height > win.innerHeight && r.top - 6 - box.height > 0 ? r.top - 6 - box.height : r.bottom + 6}px`;
  }
}

// Reading view: the words become something to point at and click.
function markNote(root, plugin) {
  const doc = root.ownerDocument, walk = doc.createTreeWalker(root, 4), all = [];
  for (let n; (n = walk.nextNode());) if (!n.parentElement?.closest("a, code, pre, .lib-root, .lib-noted, .math, .frontmatter, button, textarea")) all.push(n);
  for (const n of all) {
    const found = noteRefs(n.data);
    if (!found.length) continue;
    const bits = [];
    let at = 0;
    for (const x of found) { bits.push(n.data.slice(at, x.at), h("span.lib-noted", { "data-lib-ref": noteRefKey(x.ref), role: "link", tabindex: "0", text: n.data.slice(x.at, x.end) })); at = x.end; }
    n.replaceWith(...bits, n.data.slice(at));
  }
}
// The editor: the same marks, drawn over the words without touching them.
function noteEditor(plugin) {
  const view = module_("@codemirror/view"), state = module_("@codemirror/state"), lang = module_("@codemirror/language"), { editorInfoField } = require("obsidian");
  if (!view || !state) return null;
  const draw = (v) => {
    const b = new state.RangeSetBuilder(), path = editorInfoField && v.state.field(editorInfoField, false)?.file?.path;
    if (!plugin.data.notes.show || plugin.bare || (path && isPrivate(path))) return b.finish();
    const tree = lang?.syntaxTree?.(v.state), dull = (at) => { for (let n = tree?.resolveInner(at, 1); n; n = n.parent) if (/code|link|url|frontmatter|math|comment/i.test(n.name)) return true; return false; };
    let done = 0; // a long line can be in several of the pieces on the screen, and is marked once
    for (const { from, to } of v.visibleRanges) {
      for (let at = from; at <= to;) {
        const line = v.state.doc.lineAt(at);
        if (line.number > done) for (const x of noteRefs(line.text)) if (!dull(line.from + x.at + 1)) b.add(line.from + x.at, line.from + x.end, view.Decoration.mark({ class: "lib-noted", attributes: { "data-lib-ref": noteRefKey(x.ref) } }));
        done = Math.max(done, line.number); at = line.to + 1;
      }
    }
    return b.finish();
  };
  return view.ViewPlugin.fromClass(class { constructor(v) { this.marks = draw(v); } update(u) { if (u.docChanged || u.viewportChanged || lang?.syntaxTree?.(u.startState) !== lang?.syntaxTree?.(u.state)) this.marks = draw(u.view); } }, { decorations: (x) => x.marks });
}

// --rom 8:28 in a note offers the verse in each Bible that is here, or only the reference.
const NOTE_ASK = /(?:^|[\s(])--((?:[1-3]|i{1,3}\s)?\s?[a-zà-ÿ][a-zà-ÿ .]*?\.?\s?\d{1,3}(?::\d{1,3}(?:[-–]\d{0,3})?)?)$/i;
// The plugin "Bible Reference" answers to the same two hyphens. Where it is on, it keeps them, unless ours is asked for.
const otherVerses = (app) => !!app.plugins?.enabledPlugins?.has?.("obsidian-bible-reference");
const offersVerses = (plugin) => plugin.data.notes.type && (!otherVerses(plugin.app) || !!plugin.data.notes.both);
class VerseSuggest extends (EditorSuggest || class {}) {
  constructor(plugin) { super(plugin.app); this.plugin = plugin; }
  onTrigger(cursor, editor, file) {
    if (!offersVerses(this.plugin) || this.plugin.bare || (file && isPrivate(file.path))) return null;
    const m = NOTE_ASK.exec(editor.getLine(cursor.line).slice(0, cursor.ch));
    const ref = m && parseRef(m[1].replace(/[-–]$/, ""));
    return ref && !ref.bare ? { start: { line: cursor.line, ch: cursor.ch - m[1].length - 2 }, end: cursor, query: m[1] } : null;
  }
  async getSuggestions(ctx) {
    const ref = parseRef(ctx.query.replace(/[-–]$/, "")), out = [];
    if (!ref) return out;
    for (const b of BIBLES.filter((x) => !x.orig).slice(0, 5)) {
      const vs = (await this.plugin.lib.bible(b.id).catch(() => []))[ref.book]?.[ref.chapter - 1] || [];
      const said = vs[together(vs, ref.from || 1)[0] - 1]; if (said) out.push({ ref, id: b.id, title: `${refText(ref)}, ${b.tag}`, text: said });
    }
    if (out.length) out.push({ ref, id: "", title: refText(ref), text: _t("Only the reference") });
    return out;
  }
  renderSuggestion(x, el) { el.classList.add("lib-ask"); el.append(h("b", { text: x.title }), h("span", { text: x.text.length > 110 ? `${x.text.slice(0, 108)}…` : x.text })); }
  async selectSuggestion(x) {
    const { editor, start, end } = this.context;
    let put = refText(x.ref);
    if (x.id) {
      const vs = (await this.plugin.lib.bible(x.id))[x.ref.book][x.ref.chapter - 1], lo = code(x.ref.book, x.ref.chapter, x.ref.from || 1), hi = code(x.ref.book, x.ref.chapter, Math.min(x.ref.from ? x.ref.to : vs.length, vs.length));
      const got = await compose(this.plugin.lib, [x.id], [{ lo, hi }], { ...copyOpts(this.plugin.data), layout: "run", ref: "after" });
      if (!got) return;
      put = `${editor.getLine(start.line).slice(0, start.ch).trim() ? "\n\n" : ""}${got.note}\n\n`;
    }
    editor.replaceRange(put, start, end);
    const lines = put.split("\n");
    editor.setCursor({ line: start.line + lines.length - 1, ch: lines[lines.length - 1].length + (lines.length > 1 ? 0 : start.ch) });
  }
}

// The note someone is working on: the last one they were in, while it is still open. "Add to" puts verses and quotes
// at the end of it, so a sermon or a study fills up as they read. In a sermon note they go with what is saved for it.
const OpenNote = {
  app: null, last: "",
  pathOf: (leaf) => leaf?.view?.file?.path || leaf?.getViewState?.().state?.file || "",
  file() {
    const open = (this.app?.workspace.getLeavesOfType("markdown") || []).map((l) => this.pathOf(l)).filter((p) => p && !isPrivate(p));
    const f = this.app?.vault.getAbstractFileByPath(open.includes(this.last) ? this.last : open[0] || "");
    return f?.extension === "md" ? f : null;
  },
  async add(md) {
    const file = this.file();
    if (!file) return void new Notice(_t("Open a note first, then add to it."));
    try { await this.app.vault.process(file, (t) => (SermonNote.on(this.app, file) || savedPart(t) ? intoSaved(t, md) : `${t.trimEnd()}${t.trim() ? "\n\n" : ""}${md.trim()}\n`)); new Notice(_t("Added to {0}", file.basename)); } catch (e) { console.error("Library: add to note", e); new Notice(_t("That couldn't be added to the note.")); }
  },
};

function setUpNotes(plugin) {
  OpenNote.app = plugin.app;
  plugin.registerEvent(plugin.app.workspace.on("active-leaf-change", (leaf) => { plugin.peek?.hide(); if (leaf?.view?.getViewType?.() === "markdown") OpenNote.last = OpenNote.pathOf(leaf); }));
  plugin.registerEvent(plugin.app.workspace.on("file-open", (f) => { plugin.peek?.hide(); if (f?.extension === "md") OpenNote.last = f.path; }));
  plugin.data.notes = { show: true, type: true, ...plugin.data.notes };
  plugin.openRef = async (ref, mod) => (await plugin.show()).go({ kind: "bible", ...ref }, { newTab: !!mod });
  const peek = (plugin.peek = new VersePeek(plugin)), at = (e) => e.target?.closest?.(".lib-noted[data-lib-ref]");
  plugin.register(() => peek.hide());
  plugin.registerMarkdownPostProcessor?.((el, ctx) => { if (plugin.data.notes.show && !plugin.bare && !isPrivate(ctx?.sourcePath || "") && !el.closest?.(".lib-root, .lib-chunk") && !(plugin.drawing && !el.closest?.(".markdown-preview-view, .markdown-rendered"))) markNote(el, plugin); });
  const ed = noteEditor(plugin);
  if (ed) plugin.registerEditorExtension?.(ed);
  if (EditorSuggest) plugin.registerEditorSuggest?.(new VerseSuggest(plugin));
  const watch = (doc) => {
    plugin.registerDomEvent(doc, "mouseover", (e) => { const el = at(e); if (el) peek.over(el); });
    plugin.registerDomEvent(doc, "mouseout", (e) => { const el = at(e); if (el && !el.contains(e.relatedTarget)) peek.out(); });
    // In the editor a plain click puts the cursor there, as it should. With Cmd or Ctrl it opens.
    const open = (e, el) => { e.preventDefault(); e.stopPropagation(); peek.hide(); plugin.openRef(noteRefOf(el)).catch((err) => { console.error("Library: open from note", err); new Notice(_t("That couldn't be opened.")); }); };
    plugin.registerDomEvent(doc, "click", (e) => { const el = at(e); if (el && (!el.closest(".cm-editor") || Keymap.isModEvent(e))) open(e, el); }, true);
    plugin.registerDomEvent(doc, "keydown", (e) => { if (e.key === "Escape") peek.hide(); const el = e.key === "Enter" && at(e); if (el && !el.closest(".cm-editor")) open(e, el); });
    plugin.registerDomEvent(doc, "scroll", (e) => { if (peek.card && !peek.card.contains(e.target)) peek.hide(); }, true);
  };
  watch(document);
  plugin.registerEvent(plugin.app.workspace.on("window-open", (w) => watch(w.doc || w.win?.document)));
}
function notesSettings(el, tab) {
  const { plugin } = tab, set = (k) => (t) => t.setValue(plugin.data.notes[k]).onChange((v) => { plugin.data.notes[k] = v; plugin.keep(); });
  new Setting(el).setName(_t("Verses in your notes")).setDesc(_t("Point at a reference such as Romans 8:28 in any note to read it. Notes already open change when you open them again.")).addToggle(set("show"));
  new Setting(el).setName(_t("Type a verse into a note")).setDesc(_t("Type two hyphens and a reference, like --rom 8:28, and choose the verse from the list.{0}", otherVerses(plugin.app) ? _t(" This is off by itself while your Bible Reference plugin is on, because that one uses the two hyphens too.") : ""))
    .addToggle((t) => t.setValue(offersVerses(plugin)).onChange((v) => { plugin.data.notes.type = v; if (v && otherVerses(plugin.app)) plugin.data.notes.both = true; else delete plugin.data.notes.both; plugin.keep(); }));
}

Object.assign(module.exports.test, { noteRefs, NOTE_ASK, offersVerses, OpenNote });
