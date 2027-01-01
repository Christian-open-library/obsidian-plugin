// Where the library's commentaries speak of each verse, as the library worked it out beforehand: a file on its website for each
// book of the Bible, 1 for Genesis to 66 for Revelation. With it a commentary opens at its comment without a search.
//
// The file: { made, book, works: { work: { chapter: "1-4 c120.k3f;5 n121.9ab@6-8;9-39 0" } } }. Each piece has the verses (0 for
// the chapter as a whole), then a letter with the number of the passage and the end of printOf of its text, three letters:
//   c the comment itself   n the nearest one, with the verses it is on   p the beginning of the chapter   m a mention
// and 0 where the book has nothing. What isn't in the file isn't known, and is looked for. A long book of the Bible is in parts:
// { made, book, parts: [50, 100, 150] }, the last chapter of each, and the works are in 19-1.json, 19-2.json and on.

const PLACES_AT = "https://christianopenlibrary.org/places/", PLACES_MADE = 1, PLACES_WAIT = 4000;
const A_PIECE = /^(\d{1,3})(?:-(\d{1,3}))? (?:0|([cnpm])(\d{1,5})\.([0-9a-z]{1,8})(?:@(\d{1,3})(?:-(\d{1,3}))?)?)$/;

class Places {
  constructor() { this.files = new Map(); this.old = new Set(); this.given = new Map(); } // old: works that were set anew since the file was made. given: the passages it led to, and how their text begins
  // One file, asked for once a week while Obsidian is open. null when the website has none. An answer that fails is asked for again next time.
  file(name, book) {
    const had = this.files.get(name); if (had && Date.now() - had.at < WEEK) return had;
    const x = requestUrl({ url: `${PLACES_AT}${name}.json`, throw: false }).then((r) => {
      if (r.status === 404) return null; if (r.status !== 200) throw new Error(`it answered ${r.status}`);
      const d = JSON.parse(r.text); return d?.made === PLACES_MADE && d.book === book + 1 ? d : null;
    }).catch((e) => { this.files.delete(name); console.error("Library: where the commentaries speak of a verse", e); return null; });
    x.at = Date.now(); this.files.set(name, x); return x;
  }
  async whole(book, chapter) {
    const d = await this.file(`${book + 1}`, book); if (!Array.isArray(d?.parts)) return d;
    const i = d.parts.findIndex((last) => chapter <= last); return i < 0 ? null : this.file(`${book + 1}-${i + 1}`, book);
  }
  // What the file says on a place: a passage as placeInLive gives it, null when the book has nothing there, undefined when it isn't known.
  async on({ find: ref, work, vols }) {
    let bell; const late = new Promise((go) => { bell = window.setTimeout(go, PLACES_WAIT); }), d = await Promise.race([this.whole(ref.book, ref.chapter), late]); window.clearTimeout(bell);
    const mine = (vols?.length > 1 ? vols : [work]).filter((w) => d?.works?.[w]); if (!mine.length || mine.some((w) => this.old.has(w))) return undefined; // a volume that isn't there is on other books of the Bible
    const to = Math.max(ref.from || 0, ref.to || 0), all = mine.map((w) => this.row(d.works[w][ref.chapter], w, ref)), at = (v) => all.map((l) => l.find((x) => x.a <= v && x.z >= v));
    const here = at(ref.from || 0), comment = here.find((x) => x?.how === "c"); if (comment) return this.give(comment.hit);
    for (let v = (ref.from || 0) + 1; ref.from && v <= to; v++) { const x = at(v).find((y) => y?.how === "c"); if (x) return this.give(x.hit); } // of several verses, the first with a comment
    if (here.includes(undefined)) return undefined;
    return this.give(["n", "p", "m"].map((how) => here.find((x) => x.how === how)).find(Boolean)?.hit);
  }
  give(hit) { if (!hit) return null; this.given.set(hit.ref, hit.print); return hit; }
  // A passage it led to, as it was read: false when it isn't the one meant, or is gone. What the file says on that work isn't used any more then.
  same(ref, text) { if (!this.given.has(ref) || (text && this.given.get(ref) === printOf(text).slice(-3))) return true; this.old.add(Math.floor(+ref.slice(1) / 1e5)); this.given.delete(ref); return false; }
  row(text, work, ref) {
    return String(text || "").split(";").map((s) => A_PIECE.exec(s)).filter(Boolean).map(([, a, z, how = "", n, print, from, to]) => {
      const hit = how && { ref: `P${work}${n.padStart(5, "0")}`, work, known: true, print };
      if (how === "n") { if (!from) return null; hit.instead = { ...ref, from: +from, to: +(to || from) }; } else if (how === "p") hit.part = true; else if (how === "m") hit.mention = true;
      return { a: +a, z: +(z || a), how, hit };
    }).filter(Boolean);
  }
}
