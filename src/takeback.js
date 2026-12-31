// ---------------------------------------------------------------- "My highlights" works both ways
// A line the reader takes out of that note takes the highlight off the page, and another color in it changes the page too.
// Only what is typed here counts: a note that comes from another device, or was moved or lost, never takes a highlight away.
// Undo brings the line back, and the highlight with it.

const TYPED_FOR = 15000, AT_ONCE = 20; // Obsidian saves a note two seconds after the typing stops
// The highlights a note holds, line by line: { line, lo, hi, words, colour } for a verse, { line, head, words, colour } for a book.
function marksIn(text) {
  const lines = asLines(text), out = []; let head = "";
  lines.forEach((l, i) => {
    if (/^## /.test(l)) head = l.trimEnd();
    if (!l.startsWith("- ")) return;
    const m = readMark(lines, i), w = m ? null : HL_WORDS.exec(l), line = l.trimEnd();
    if (m?.colour) out.push({ line, lo: m.lo, hi: m.hi, words: noSpace(unEsc(m.words)), colour: m.colour });
    else if (w && head) out.push({ line, head, words: noSpace(unEsc(w[1])), said: w[1], colour: hlColour(w[2]) + 1 });
  });
  return out;
}
// A line that is only half gone, or being changed: something new in the note still has a good part of it.
function halfThere(e, fresh) {
  const bare = (l) => l.replace(/^[\s>]*(?:[-*+]|\d+[.)])?\s*(?:\[.\]\s+)?/, "").trim(), t = bare(e.line);
  return fresh.some((l) => { const a = bare(l); let k = 0; while (k < a.length && a[k] === t[k]) k++; return (a.length > 5 && t.includes(a)) || a.includes(t) || k >= Math.min(12, t.length) || (a.length > 24 && t.endsWith(a.slice(-24))); });
}
// What changed between two readings of the note: gone and other are highlights to take off or to change, half is still being typed.
function marksChanged(was, text) {
  const now = marksIn(text), left = [...now], missing = [], gone = [], other = [], half = [], old = new Set(was.map((e) => e.line)), all = asLines(text).map((l) => l.trimEnd()).filter(Boolean), fresh = all.filter((l) => !old.has(l));
  for (const e of was) { let i = left.findIndex((x) => x.line === e.line && x.head === e.head); if (i < 0) i = left.findIndex((x) => x.line === e.line); if (i >= 0) left.splice(i, 1); else missing.push(e); }
  for (const e of missing) {
    const i = left.findIndex((x) => x.lo === e.lo && x.hi === e.hi && x.head === e.head && x.words === e.words);
    if (i >= 0) { const [x] = left.splice(i, 1); if (x.colour !== e.colour) other.push([e, x.colour]); } else if (halfThere(e, fresh)) half.push(e); else gone.push(e);
  }
  return { now, gone, other, half, lines: new Set(all) };
}

Object.assign(HighlightNote.prototype, {
  watch() {
    const { plugin, app } = this, mine = (path) => this.on && path === this.path; let wait = 0;
    this.taken = [];
    plugin.register(() => clearTimeout(wait));
    plugin.registerEvent(app.workspace.on("editor-change", (editor, info) => {
      if (!mine(info?.file?.path) || editor?.hasFocus?.() === false) return;
      this.typed = Date.now();
      this.base ??= app.vault.read(info.file).then(marksIn, () => null); // as it is on the disk, from before these words are saved
    }));
    plugin.registerEvent(app.vault.on("modify", (f) => {
      if (!this.base || !mine(f?.path)) return;
      if (Date.now() - this.typed > TYPED_FOR) { this.base = null; return; } // not typed here
      clearTimeout(wait); wait = setTimeout(() => this.then(() => this.follow().catch((e) => { this.base = null; console.error("Library: a change in the highlights note", e); })), 500);
    }));
  },
  async follow() {
    const was = await this.base, file = this.file(); if (!was || !file) { this.base = null; return; }
    const { now, gone, other, half, lines } = marksChanged(was, await this.app.vault.read(file)), back = this.taken.filter((t) => lines.has(t.line));
    this.base = Promise.resolve([...now, ...half]);
    // A note that was emptied, or lost a great part, may be a slip. The page stays as it is.
    if (gone.length > AT_ONCE || (gone.length > 1 && !now.length)) { new Notice(_t("Your highlights on the page are as they were. To take one off, take out its line, a few at a time.")); this.base = Promise.resolve(now); return; }
    let n = 0, more = 0;
    for (const t of back) { this.taken.splice(this.taken.indexOf(t), 1); t.back(); more++; }
    for (const e of gone) { const k = await this.kept(e); if (!k) continue; k.take(); this.taken.push({ line: e.line, back: k.back }); n++; }
    for (const [e, colour] of other) { const k = await this.kept(e); if (k) { k.colour(colour); more++; } }
    if (this.taken.length > 200) this.taken.splice(0, this.taken.length - 200);
    if (n || more) redrawMarks(this.plugin);
    if (n) new Notice(n > 1 ? _t("{0} highlights are off the page too. Undo in the note brings them back.", n) : _t("That highlight is off the page too. Undo in the note brings it back."));
  },
  // Where the highlight of a line is kept: { take, back, colour }. null when it isn't there any more.
  async kept(e) {
    const { plugin } = this, { marks = {}, wordMarks = {}, bookMarks = {} } = plugin.data, now = (kind) => (plugin.data[kind] ??= {}); // settings from another device can take the place of these before an undo
    // In a list of highlights: out of it, and into it again.
    const inList = (kind, key, x) => ({
      take: () => { const all = now(kind); all[key] = (all[key] || []).filter((y) => y !== x); if (!all[key].length) delete all[key]; },
      back: () => { const list = (now(kind)[key] ??= []); if (!list.some((y) => String(y) === String(x))) list.push(x); },
    });
    if (e.head) {
      for (const [key, list] of Object.entries(bookMarks)) { const h = this.headOf(key); if (!h) continue; const [head, is = (l) => l === head] = h, x = is(e.head) && list.find((y) => y[0] === e.colour && sameKept(e.said, y)); if (x) return { ...inList("bookMarks", key, x), colour: (n) => { x[0] = n; } }; }
      return null;
    }
    if (e.lo === e.hi) for (const x of wordMarks[e.lo] || []) {
      const id = keyBible(x[0]); if (x[3] !== e.colour || !BIBLE.has(id) || isNet(id)) continue;
      if (noSpace(shorten(await this.words(id, e.lo, e.lo, new Map([[e.lo, [x[1], x[2]]]])))) === e.words) return { ...inList("wordMarks", e.lo, x), colour: (n) => { x[3] = n; } };
    }
    const codes = Object.keys(marks).map(Number).filter((c) => c >= e.lo && c <= e.hi);
    if (!codes.length || codes.some((c) => marks[c] !== e.colour)) return null;
    return { take: () => { for (const c of codes) delete marks[c]; }, back: () => { for (const c of codes) now("marks")[c] ??= e.colour; }, colour: (n) => { for (const c of codes) marks[c] = n; } };
  },
});
{
  const { write } = HighlightNote.prototype;
  // What this plugin writes itself is no change of the reader's.
  HighlightNote.prototype.write = async function (change) {
    await write.call(this, change);
    if (this.base) { const f = this.file(); this.base = f ? this.app.vault.read(f).then(marksIn, () => null) : null; }
  };
}
Object.assign(module.exports.test, { marksIn, marksChanged });
