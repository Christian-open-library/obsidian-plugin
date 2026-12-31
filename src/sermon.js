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

const SermonNote = {
  made: new Map(), line: Promise.resolve(),
  folders: () => (SOURCES.find((s) => s.id === "sermons")?.folders || []).filter(Boolean),
  folder(vault) { const all = this.folders(); return all.find((f) => vault.getAbstractFileByPath(f)) || all[0] || "Sermons"; },
  top: (app, f) => app.metadataCache.getFileCache(f)?.frontmatter || {},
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
      const file = this.find(app, ref) || app.vault.getAbstractFileByPath(await reader.newSermonNote(ref, id));
      await app.vault.process(file, (t) => (holds(savedIn(t), key) ? t : intoSaved(t, md)));
      new Notice(_t("Saved to “{0}”", file.basename));
      return true;
    }).catch((e) => { console.error("Library: save for the sermon", e); new Notice(_t("That couldn't be saved to the note.")); return false; });
    this.line = job;
    return job;
  },
};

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
Object.assign(module.exports.test, { intoSaved, savedIn, holds, nextSunday, SermonNote, quoteOf });
