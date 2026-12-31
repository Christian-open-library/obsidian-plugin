// ---------------------------------------------------------------- a note of one's own works as it does in Obsidian
// A box that is ticked here is ticked in the note, a tag opens Obsidian's search, and words dragged from a page into a note
// bring their source along.

// Changes a note: through Obsidian's own editor where it is open, so undo and words not saved yet are safe, else in the file.
// change: the text it has, to the text it should have, or null when that can't be done for certain. Gives whether it was done.
async function changeNote(app, path, change) {
  const file = app.vault.getAbstractFileByPath(path); if (!file) return false;
  for (let k = 0; k < 3; k++) { // again, when the note was changed in the meantime
    const view = app.workspace.getLeavesOfType("markdown").map((l) => l.view).find((v) => v?.file?.path === path && v.editor && v.getMode?.() === "source"), text = view ? view.editor.getValue() : await app.vault.read(file), now = await change(text);
    if (now === null) return false;
    if (now === text) return true;
    if (!view) { let done = false; await app.vault.process(file, (t) => { done = t === text; return done ? now : t; }); if (done) return true; continue; }
    if (view.editor.getValue() !== text) continue;
    let a = 0, z = 0; while (text[a] === now[a]) a++; while (z < Math.min(text.length, now.length) - a && text[text.length - 1 - z] === now[now.length - 1 - z]) z++;
    view.editor.transaction({ changes: [{ from: view.editor.offsetToPos(a), to: view.editor.offsetToPos(text.length - z), text: now.slice(a, now.length - z) }] });
    await view.save?.();
    return true;
  }
  return false;
}

// ------------------------------------------------------------ boxes to tick

const TICK = "input.task-list-item-checkbox", TICK_LINE = /^((?:[ \t]*>)*[ \t]*(?:[-*+]|\d+[.)])[ \t]+\[)(.)\](?=[ \t]+\S)/, NOT_MINE = ".internal-embed, .markdown-embed, .dataview, [class*='block-language-']";
// Every line of a note with a box, and where the mark in its box stands. What looks like one in code is none.
function tickLines(text) {
  const out = []; let at = 0, code = "";
  for (const line of text.split("\n")) {
    const fence = /^(?:[ \t]*>)*[ \t]*(`{3,}|~{3,})/.exec(line), m = TICK_LINE.exec(line);
    if (code) { if (fence && fence[1].startsWith(code)) code = ""; } else if (fence) code = fence[1]; else if (m && at >= bodyStart(text)) out.push({ at: at + m[1].length, start: at, line });
    at += line.length + 1;
  }
  return out;
}
// The words beside a box, without those of the boxes under it.
function besideBox(box) { const li = box.closest("li").cloneNode(true); li.querySelectorAll(`ul, ol, ${NOT_MINE}`).forEach((x) => x.remove()); return seenOn(li).s; }
Object.assign(Reader.prototype, {
  async tick(box) {
    const { app } = this.view, { path } = this.place, on = box.checked, li = box.closest("li"), page = box.closest(".lib-doc"), chunk = box.closest(".lib-chunk"), words = besideBox(box), all = (el) => [...el.querySelectorAll(TICK)].filter((x) => !x.closest(NOT_MINE));
    li.classList.toggle("is-checked", on); li.dataset.task = on ? "x" : "";
    const asDrawn = async (x) => (await drawn(app, path, x.line)).s === words;
    const find = async (text) => {
      const lines = tickLines(text), here = chunk ? lines.filter((x) => x.start >= +chunk.dataset.a && x.start < +chunk.dataset.b) : [], boxes = chunk ? all(chunk) : [], x = here.length === boxes.length && here[boxes.indexOf(box)];
      if (x && await asDrawn(x)) return x;
      // The note has changed since the page was drawn: the only line that says this, when there is only one box that does.
      if (all(page).filter((y) => besideBox(y) === words).length !== 1) return null;
      const same = []; for (const y of lines) if (noSpace(y.line).includes(words.slice(0, 4)) && await asDrawn(y)) same.push(y);
      return same.length === 1 ? same[0] : null;
    };
    let done = false;
    try { done = await changeNote(app, path, async (text) => { const x = await find(text); return x && text.slice(0, x.at) + (on ? "x" : " ") + text.slice(x.at + 1); }); } catch (e) { console.error("Library: box in a note", e); }
    if (done) return;
    box.checked = !on; li.classList.toggle("is-checked", !on); li.dataset.task = on ? "" : "x";
    new Notice(_t("That box couldn't be changed in your note. Press Edit to do it there."));
  },
});
{
  const { onClick } = Reader.prototype;
  Reader.prototype.onClick = function (e) {
    const box = this.place?.kind === "doc" && e.target.closest?.(TICK), tag = e.target.closest?.("a.tag");
    if (box) {
      if (box.closest(".dataview, [class*='block-language-'], .plugin-tasks-list-item")) return; // another plugin's, and it does this itself
      if (!canEdit(this.place.path) || box.closest(NOT_MINE)) return void e.preventDefault(); // no box to tick, so it doesn't look ticked
      const { plugin } = this.view; plugin.ticking = (plugin.ticking || Promise.resolve()).then(() => this.tick(box)); return; // one after another
    }
    if (tag && tag.textContent.trim()[0] === "#") { e.preventDefault(); return void window.open(`obsidian://search?vault=${encodeURIComponent(this.view.app.vault.getName())}&query=${encodeURIComponent(`tag:${tag.textContent.trim()}`)}`); }
    return onClick.call(this, e);
  };
}

// ------------------------------------------------------------ dragging words or verses into a note

// What is being dragged from this page: its words, and the same for a note, with where it is from.
Copying.prototype.dragOut = function (e) {
  const { reader } = this, sel = winNow().getSelection();
  if (reader.place?.kind === "bible") {
    const c = this.chosen(); if (c) return { label: runsText(c.runs), note: this.chosenOut(c, true) };
    if (this.codes.size > 1 && e.target.closest?.(".lib-sel")) return { label: this.label, note: compose(this.lib, [this.version()], this.runs, this.how), verses: true };
    return null;
  }
  if (!["doc", "live"].includes(reader.place?.kind) || !sel || sel.isCollapsed || !reader.pageEl.contains(sel.anchorNode)) return null;
  const x = this.quoteOut(); return x && !tooLong(x) ? { label: x.by || "", note: x.out } : null;
};
// Whether a press is on words that are chosen already. Then it is the beginning of a drag, and not of a new choice.
Copying.prototype.onChosen = function (e) {
  const s = winNow().getSelection(); if (e.button !== 0 || e.shiftKey || onTouch()) return false;
  if (!s || s.isCollapsed || !s.rangeCount) return this.codes.size > 1 && !!e.target.closest?.('.lib-sel[draggable="true"]') && !Keymap.isModEvent(e);
  return [...s.getRangeAt(0).getClientRects()].some((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
};
{
  const { onDown, show } = Copying.prototype;
  Copying.prototype.onDown = function (e) {
    if (this.bible && this.onChosen(e)) { this.hideBar(); this.had = ""; return; }
    return onDown.call(this, e);
  };
  // Verses that were chosen together can be taken hold of. One verse alone can't: there a drag chooses some of its words.
  Copying.prototype.show = function (only) {
    show.call(this, only);
    const on = this.codes.size > 1 && !onTouch();
    for (const x of only ? [only] : this.reader.sections) x.el.querySelectorAll(".lib-v, .lib-row").forEach((el) => { if (on && el.classList.contains("lib-sel")) el.draggable = true; else el.removeAttribute("draggable"); });
  };
}
function setUpTicks(plugin) {
  const { workspace } = plugin.app;
  let held = null;
  plugin.dragFrom = (reader, e) => {
    held = null; const x = reader.copying.dragOut(e); if (!x) return;
    reader.copying.endDrag(); reader.copying.hideBar();
    held = x; Promise.resolve(x.note).catch(() => {});
    if (x.verses) e.dataTransfer?.setData("text/plain", x.label); // for another app: which verses. For chosen words the browser gives the words
    if (e.dataTransfer) e.dataTransfer.effectAllowed = "copyMove";
    if (x.label && e.dataTransfer?.setDragImage) { const doc = reader.pageEl.ownerDocument, chip = h("div.lib-chip-drag", { text: x.label.length > 60 ? `${x.label.slice(0, 58)}…` : x.label }); doc.body.append(chip); e.dataTransfer.setDragImage(chip, -8, -8); setTimeout(() => chip.remove(), 0); }
  };
  plugin.dragOver = () => { held = null; };
  plugin.registerEvent(workspace.on("editor-drop", (e, editor) => {
    const x = held; held = null;
    if (!x || e.defaultPrevented) return;
    e.preventDefault();
    const { cm } = editor, i = cm?.posAtCoords?.({ x: e.clientX, y: e.clientY }, false), line = typeof i === "number" ? editor.offsetToPos(i).line : editor.lastLine();
    Promise.resolve(x.note).then((out) => {
      if (!out?.note) return void new Notice(_t("There is nothing here to copy."));
      dropAt(editor, line, out.note);
      editor.focus();
    }).catch((err) => { console.error("Library: dropped into a note", err); new Notice(_t("That couldn't be added to the note.")); });
  }));
}
// The quote stands by itself, under the line it was dropped on.
function dropAt(editor, line, md) {
  line = Math.min(line, editor.lastLine());
  const top = editor.getValue(), head = top.startsWith("---\n") || top.startsWith("---\r\n") ? top.slice(0, bodyStart(top)).split("\n").length - 2 : -1; if (line <= head) line = head; // never into the note's own head
  const here = editor.getLine(line), next = line < editor.lastLine() ? editor.getLine(line + 1) : "", blank = !here.trim(), above = blank && line > 0 && editor.getLine(line - 1).trim();
  const put = `${blank ? (above ? "\n" : "") : "\n\n"}${md.trim()}${next.trim() || line === editor.lastLine() ? "\n" : ""}`, at = { line, ch: here.length };
  editor.replaceRange(put, blank ? { line, ch: 0 } : at, at);
  editor.setCursor({ line: Math.min(line + put.trimEnd().split("\n").length, editor.lastLine()), ch: 0 });
}
Object.assign(module.exports.test, { tickLines, changeNote, dropAt });
