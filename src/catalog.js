// ---------------------------------------------------------------- the open library's shelves: every book it has, by name
// The list of titles and writers is the one on christianopenlibrary.org, the same as its Browse page. It is kept here, so the
// library's books stand on the shelves and beside each passage without asking anyone. The words of a book come when it is opened.

const LIST_AT = "https://christianopenlibrary.org/catalog.json", LIST_FILE = "books.json", LIST_MADE = 1, WEEK = 7 * 864e5;
// Which books can be sent to an e-reader: small files on the website, a thousand works in each, { work: the name of its page }.
// The page is the one the library's links in AI apps lead to. Opening it sends nothing; the person does that there.
const SENDS_AT = "https://christianopenlibrary.org/readers/", SEND_PAGE = "https://read.christianopenlibrary.org/get/";
const SHELVES = ["Bible commentary", "Sermons", "Theology", "Devotion and prayer", "Church history and lives", "Creeds and catechisms", "Bibles and study helps", "Hymns and poetry", "Christian life and society", "Controversy and apologetics", "Church records and order", "Literature and philosophy", "Other"];
// Writers most readers look for first. Among books on the same thing theirs come first, then the ones with the most books.
const WELL_KNOWN = ["John Calvin", "Matthew Henry", "Martin Luther", "John Chrysostom", "Augustine", "Charles Spurgeon", "Thomas Aquinas", "John Owen", "Charles Hodge", "John Gill", "Adam Clarke", "Carl Friedrich Keil and Franz Delitzsch", "J. B. Lightfoot", "B. F. Westcott", "J. C. Ryle", "Alexander MacLaren", "Alexander Maclaren", "John Wesley", "Jonathan Edwards", "George Leo Haydock", "Matthew Poole", "Frederic Godet", "Albert Barnes", "H. A. W. Meyer", "Henry Alford", "Robert Leighton", "Marvin R. Vincent", "John Bunyan", "Richard Baxter", "Thomas Watson", "Athanasius", "Jerome", "Origen", "Gregory the Great", "Richard Sibbes", "Thomas Goodwin", "Thomas Manton", "F. B. Meyer", "Andrew Murray", "George Whitefield", "John Henry Newman", "Philip Schaff", "B. B. Warfield", "Theodore Beza", "Philipp Melanchthon", "Cornelius a Lapide"];
const PICKED = { // the first few on each shelf
  "Bible commentary": [87, 587, 5541, 822, 768, 33], "Sermons": [644, 534, 3184, 6932, 840], "Theology": [594, 3226, 756, 741, 612, 30], "Devotion and prayer": [390, 3233, 5410, 678, 342, 478], "Church history and lives": [766, 786, 1742, 176, 321, 3053],
  "Creeds and catechisms": [117, 898, 3212, 714, 5042, 891], "Bibles and study helps": [669, 673, 670, 671, 4577], "Hymns and poetry": [18583, 609, 4404, 3247], "Literature and philosophy": [3172], "Controversy and apologetics": [3048],
};
const CHOICE = new Set(Object.values(PICKED).flat());
const NOT_ENGLISH = /\((?:[^)]*\b)?(?:Greek|Latin|Syriac|Hebrew|Coptic|Slavonic|German|Dutch|French)\b(?! fragments)|\b(?:in epistol\w*|homiliae|commentari\w+|enarratio\w*|opera|kommentar|der|die|das|het|een|les|des)\b/i;
const EXPOUNDS = /\bexpos\w+|commentar|lectures? (?:up)?on|annotat|homil|paraphrase|\bnotes on\b/i, WHOLE_BIBLE = /\b(?:whole|holy|entire) bible\b|\bbible commentary\b|\bcommentary on the bible$|\bold and new testaments?\b/i;

const COMING = _t("Bringing the list of the library's books…"), MISSING = _t("The list of the library's books couldn't be brought. Check your internet connection, then open this page again.");
// One part of a long page: its name, what stands beside the name, and its rows. Gives back the place for the rows.
function section(name, beside, rows = []) { const el = h("div.lib-sect-rows", null, rows); h("section.lib-sect", null, h("div.lib-sect-h", null, h("h3.lib-h", { text: name }), beside || ""), el); return el; }

// The list as the website has it, made small: [writer, title, year, shelf, tradition, number, read by computer].
function slimList(full) {
  const f = Object.fromEntries(full.fields.map((k, i) => [k, i])), traditions = [...new Set(full.works.map((w) => w[f.tradition]))], who = {}, on = {}, best = new Map(), works = [];
  for (const w of full.works) { // two copies of one edition are one book, in the copy that was typed
    const k = `${w[f.author]}|${w[f.title]}|${w[f.ocr] ? 1 : 0}`.toLowerCase(), typed = `${k.slice(0, -1)}0`;
    if (best.has(typed) || best.has(k)) continue;
    const row = [w[f.author], w[f.title], +w[f.year] || 0, Math.max(0, SHELVES.indexOf(w[f.subject]) < 0 ? SHELVES.length - 1 : SHELVES.indexOf(w[f.subject])), traditions.indexOf(w[f.tradition]), +w[f.id], w[f.ocr] ? 1 : 0], scan = best.get(`${k.slice(0, -1)}1`);
    if (scan) { Object.assign(scan, row); best.set(typed, scan); } else { works.push(row); best.set(k, row); }
    const a = full.authors?.[w[f.author]];
    if (a && !who[w[f.author]]) who[w[f.author]] = [a[0] || "", a[1] || "", +a[2] || 0];
  }
  // On the shelf by the writer's last name, and books with no name on them at the end.
  const last = new Map(), by = (a) => { let k = last.get(a); if (k === undefined) { const bare = a.replace(/\([^)]*\)|\b(?:fl\.|b\.|d\.|ca?\.).*$|\d.*$/g, "").trim(); last.set(a, (k = /^anon/i.test(a) || !bare ? "\uffff" : `${lastNameOf(bare)} ${plain(bare)}`)); } return k; }, bare = new Map();
  for (const w of works) bare.set(w, `${by(w[0])}\u0000${plain(w[1]).replace(/^(?:the|an?) /, "").replace(/\d+/g, (n) => n.padStart(4, "0"))}`);
  works.sort((a, b) => { const x = bare.get(a), y = bare.get(b); return x < y ? -1 : x > y ? 1 : a[2] - b[2]; });
  works.forEach((w, i) => {
    const shelf = SHELVES[w[3]], sermon = shelf === "Sermons";
    if (shelf !== "Bible commentary" && !sermon && !(EXPOUNDS.test(w[1]) && /Theology|Devotion/.test(shelf))) return;
    const books = titleBooks(w[1]);
    if (books.has(42) && /\bepistles? of (?:st\.? |saint )?john\b/i.test(w[1]) && !/gospel/i.test(w[1])) { books.delete(42); [61, 62, 63].forEach((b) => books.add(b)); } // his letters, not his Gospel
    if (!books.size && !sermon && WHOLE_BIBLE.test(w[1]) && !/\bvol/i.test(w[1])) return void (on.all ??= []).push([i, 0, 0]);
    if (books.size > 45) return;
    for (const b of books) (on[b] ??= []).push([i, ...(books.size === 1 ? chaptersIn(w[1], b) : [0, 0])]);
  });
  return { made: LIST_MADE, at: Date.now(), version: full.titles || "", traditions, who, on, works };
}
// The chapters a title gives: "Psalms 27-57", "the Fourth Chapter of", "John 17". None given is 0, 0: the whole book.
const NUMBERED = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"];
const numeral = (s) => { const n = { i: 1, v: 5, x: 10, l: 50, c: 100 }; let t = 0; [...s.toLowerCase()].forEach((c, i, a) => { t += n[c] < (n[a[i + 1]] || 0) ? -n[c] : n[c]; }); return t; };
// Whether a passage stands under that chapter's heading: "CHAPTER IV." with the book's name near it, or "Ephesians 4:1-16" at its head.
// one: the book is on that book of the Bible alone, so its name in the text will do. In a book on many it must stand in the heading.
function opensChapter(x, { book, chapter }, one) {
  const is = (s) => (/^\d/.test(s) ? +s : numeral(s)) === chapter, from = TITLES[book].source.replace("(?! [A-Z][a-z])", ""), name = new RegExp(from, "i"); // a heading can be in capitals
  if (oneChapter(book) && name.test(x.section)) return true;
  if ([...x.section.matchAll(/\b(?:chap(?:ter)?|psalm)\b\.? *(\d+|[ivxlc]+)\b/gi)].some((m) => is(m[1])) && name.test(one ? `${x.section} ${x.text}` : x.section)) { const l = placeLines(x.text).filter((y) => y.book === book); return !l.length || l.some((y) => y.ch <= chapter && y.last >= chapter); }
  const at = new RegExp(`${from}[.,]? *(?:chap(?:ter|\\.)? *)?(\\d+|[ivxlc]+)\\b`, "i");
  return [x.section, x.text.slice(0, 60)].some((s, i) => { const m = at.exec(s); return !!m && is(m[1]) && (!i || /^[\W\d]*$/.test(s.slice(0, m.index))); }); // the text must begin with it
}
// A sermon's or a chapter's text, given with its place: "'If children, then heirs.'—ROMANS viii. 17."
function textIs(x, { book, chapter }) {
  const m = new RegExp(`[—–-] ?(?:St\\.? )?${TITLES[book].source.replace("(?! [A-Z][a-z])", "")}[.,]? *(\\d+|[ivxlc]+)\\b`, "i").exec(x.text.slice(0, 1200));
  return !!m && (/^\d/.test(m[1]) ? +m[1] : numeral(m[1])) === chapter;
}
// A table of contents names every passage and speaks of none: by its heading, or by its lines, most of them short and ending in a page number.
const LIST_HEAD = /^\W*(?:(?:the|a|an|general|analytical|brief|short) )*(?:(?:table|index|summary) of (?:the )?)?(?:contents?\b\W*(?:(?:of|to) (?:the )?(?:\w+ )?(?:vol|book|work|part)\w*.{0,20})?|ind(?:ex|ices)\b.*)$/i;
const isList = (x) => { const s = x.section || ""; if (x.at?.many || s.split(" › ").some((h) => LIST_HEAD.test(h))) return true; const l = x.text.split("\n").map((y) => y.trim()).filter(Boolean), n = l.filter((y) => y.length < 90 && (/[^\d:. ]\W*\d{1,3}$/.test(y) || /^[ivxlc\d.,:;()\s–-]+ \d{1,3}$/i.test(y))).length;
  if (new Set(placeLines(x.text).map((p) => `${p.book} ${p.ch}`)).size > 3) return true; // "Psalm 7", "Psalm 8" and on, one under the other
  return (l.length > 6 && n > l.length / 2) || (n > 2 && /\b(?:contents|index)\b/i.test(s)); };
function chaptersIn(title, b) {
  const most = BOOKS[b][2], fit = (x, y) => (x >= 1 && y >= x && y <= most ? [x, y] : null), name = BOOKS[b][0].replace(/^\d /, "").replace(/^Psalm$/, "Psal(?:ms?|ter|me|mes)");
  const v = (s) => (/^\d/.test(s) ? +s : numeral(s));
  let m = new RegExp(`\\b${name}s?,? \\(?(?:chap(?:ters?|s?\\.) )?(\\d{1,3}|[IVXLC]+\\b)\\.?(?: ?(?:-|–|—|to) ?(\\d{1,3}|[IVXLC]+\\b))?(?![\\d:]*:)`).exec(title);
  if (m) return fit(v(m[1]), v(m[2] || m[1])) || [0, 0];
  if ((m = /\b(\d{1,3})(?:st|nd|rd|th) (?:psalm|chapter)/i.exec(title))) return fit(+m[1], +m[1]) || [0, 0];
  if ((m = new RegExp(`\\b${name},? (\\d{1,3}):\\d`, "i").exec(title))) return fit(+m[1], +m[1]) || [0, 0];
  if ((m = /\b(?:chap(?:ters?|s?\.)|psalms?) (\d{1,3}|[ivxlc]+)\b\.?(?: ?(?:-|–|—|to) ?(\d{1,3}|[ivxlc]+)\b)?/i.exec(title))) return fit(v(m[1]), v(m[2] || m[1])) || [0, 0];
  if ((m = new RegExp(`\\b(${NUMBERED.join("|")})(?: and (${NUMBERED.join("|")}))? (?:chapters?|psalm)`, "i").exec(title))) { const nth = (s) => NUMBERED.indexOf(s.toLowerCase()) + 1; return fit(nth(m[1]), nth(m[2] || m[1])) || [0, 0]; }
  return [0, 0];
}

// "Commentary on Psalms - Volume 3" and its fellows are one set.
const setName = (t) => t.replace(/[\s,;:(–-]*\b(?:vol(?:ume|s?\.)?|part|tome) ?(?:\d+|[IVXL]+)\b.*$/i, "").trim() || t;

class Catalog {
  constructor(plugin) { this.plugin = plugin; this.app = plugin.app; this.data = null; this.sends = new Map(); }
  // Asked once for each thousand works, when a book opens, so that the menu knows. Without an answer the menu leaves the row out.
  askSends(work) {
    const n = Math.floor(work / 1000); if (!(n >= 0) || this.sends.has(n)) return;
    this.sends.set(n, null);
    requestUrl({ url: `${SENDS_AT}${n}.json`, throw: false }).then((r) => { if (r.status === 404) return {}; if (r.status !== 200) throw new Error(`it answered ${r.status}`); return JSON.parse(r.text); })
      .then((x) => this.sends.set(n, x || {})).catch(() => this.sends.delete(n));
  }
  sendPage(work) { const id = this.sends.get(Math.floor(work / 1000))?.[work]; return /^[0-9a-f]{16}$/.test(id || "") ? SEND_PAGE + id : ""; }
  get path() { return `${this.plugin.manifest.dir}/${LIST_FILE}`; }
  get size() { return this.data?.works.length || 0; }
  // The list kept here, or a new one when there is none or it is a week old.
  load() {
    return (this.loading ??= (async () => {
      const { adapter } = this.app.vault;
      try { if (await adapter.exists(this.path)) this.use(JSON.parse(await adapter.read(this.path))); } catch (e) { console.error("Library: the list of books", e); }
      if (!this.data || this.data.made !== LIST_MADE || Date.now() - this.data.at > WEEK) await this.renew();
    })().catch((e) => { this.loading = null; if (!this.data) console.error("Library: the list of books couldn't be brought", e); }));
  }
  async renew() {
    const r = await requestUrl({ url: LIST_AT, throw: false });
    if (r.status !== 200) throw new Error(`the list answered ${r.status}`);
    const full = JSON.parse(r.text);
    if (!Array.isArray(full.works) || !Array.isArray(full.fields) || full.works.length < 1) throw new Error("the list isn't one");
    const slim = slimList(full);
    await this.app.vault.adapter.write(this.path, JSON.stringify(slim));
    this.use(slim);
  }
  use(data) {
    if (!Array.isArray(data?.works)) return;
    this.data = data; this.words = null; this.near = new Map();
    this.at = new Map(data.works.map((w, i) => [w[5], i]));
    const n = new Map(); for (const w of data.works) n.set(w[0], (n.get(w[0]) || 0) + 1);
    this.fame = (a) => { const k = WELL_KNOWN.indexOf(a); return k >= 0 ? k : 160 - Math.min(80, /^Anon/.test(a) ? 0 : n.get(a) || 0); };
    for (const { view } of this.app.workspace.getLeavesOfType(VIEW)) view?.gotBooks?.();
  }
  book(i) { const w = this.data.works[i]; return { work: w[5], author: w[0], title: w[1], year: w[2] ? String(w[2]) : "", shelf: SHELVES[w[3]], tradition: this.data.traditions[w[4]], who: this.data.who[w[0]]?.slice(0, 2).filter(Boolean).join(", ") || "", scan: !!w[6] }; }
  byId(id) { const i = this.at?.get(id); return i === undefined ? null : this.book(i); }
  worth(w) { return this.fame(w[0]) - (CHOICE.has(w[5]) ? 70 : 0) + (w[6] ? 25 : 0) + (NOT_ENGLISH.test(w[1]) ? 400 : 0) + (w[3] === 1 ? 60 : 0); } // which of two to show first
  // The library's commentaries on a chapter: one row for each set, the best known writers first.
  on(b, c) {
    if (!this.data) return [];
    const key = `${b}|${c}`; if (this.near.has(key)) return this.near.get(key);
    const sets = new Map();
    for (const [i, from, to] of [...(this.data.on[b] || []), ...(this.data.on.all || [])]) {
      if (from && c && (c < from || c > to)) continue;
      const w = this.data.works[i], k = `${w[0]}|${setName(w[1])}`.toLowerCase(), had = sets.get(k);
      if (had) { had.vols.push(w[5]); continue; }
      sets.set(k, { ...this.book(i), vols: [w[5]], s: this.worth(w) - (from ? 10 : 0) });
    }
    const all = [...sets.values()].sort((x, y) => x.s - y.s), first = [], rest = [], seen = new Set();
    for (const x of all) { if (x.vols.length > 1) x.title = setName(x.title); (seen.has(x.author) ? rest : first).push(x); seen.add(x.author); } // each writer once before anyone twice
    const out = [...first, ...rest]; this.near.set(key, out); return out;
  }
  count(q) { return this.counted?.q === q && this.counted.data === this.data ? this.counted.n : (this.counted = { q, data: this.data, n: this.find(q).length }).n; }
  // Books by title and writer. Every word must begin a word of theirs.
  find(q, max, test) {
    const want = plain(q).split(" ").filter(Boolean); if (!this.data || !want.length) return [];
    this.words ??= this.data.works.map((w) => ` ${plain(`${w[0]} ${w[1]}`)}`);
    const out = [], keys = want.map((w) => ` ${w}`);
    for (let i = 0; i < this.words.length; i++) {
      const t = this.words[i]; let ok = true;
      for (const k of keys) if (!t.includes(k)) { ok = false; break; }
      if (!ok) continue;
      const w = this.data.works[i]; if (test && !test(w)) continue;
      const by = ` ${plain(w[0])}`, title = ` ${plain(w[1]).replace(/^(?:the|an?) /, "")}`;
      out.push([i, this.worth(w) - (keys.some((k) => k.length > 3 && by.includes(k)) ? 120 : 0) - (title.startsWith(keys.join("")) ? 90 : 0) + title.length / 10]);
    }
    out.sort((a, b) => a[1] - b[1]); out.length = Math.min(out.length, max || 1e9);
    return out.map(([i]) => this.book(i));
  }
}

Object.assign(LibraryView.prototype, {
  gotBooks() { this.refreshStart(); for (const r of this.readers()) if (r.place?.kind === "library" && !r.el.hidden) r.go({ ...r.place }, { keep: true }); },
  // A book of the library, at a passage if one is given. The reader's own copy opens if there is one.
  async openBook(x, ref, how) {
    const { lib } = this; (lib.liveNames ??= new Map()).set(x.work, { author: x.author, title: x.title, year: x.year });
    const w = lib.ownCopies(x).find((m) => m.named)?.work;
    if (w) {
      const hit = ref && (await lib.placeIn(w, ref)), left = this.opts.left[w.key], at = hit ? [hit.path, hit.at] : left && w.parts.some((p) => p.path === left[0]) ? left : [w.parts[0].path, 0];
      return this.go({ kind: "doc", path: at[0], at: at[1] || 0, live: { ref: `P${x.work}00000`, work: x.work } }, how);
    }
    const had = !ref && this.opts.live.books[x.work];
    return this.go({ kind: "live", ref: had?.ref || `P${x.work}00000`, work: x.work, first: !had?.ref, ...(ref ? { find: { book: ref.book, chapter: ref.chapter, from: ref.from || 0, to: ref.to || 0 }, vols: x.vols, author: x.author } : null) }, how);
  },
  bookRow(x, ref) { return this.goRow("book", x.title, [x.author, ref ? "" : x.year].filter(Boolean).join(" · "), (mod) => { this.remember(); return this.openBook(x, ref, { newTab: mod }); }, { stack: true, beside: ref ? "follow" : "book" }); },
  // The library's commentaries on a passage, without those that stand in the vault already.
  shelfOn(ref) { return this.plugin.catalog.on(ref.book, ref.chapter).filter((x) => !this.lib.ownCopies(x).some((m) => m.named)); },
});

Object.assign(Reader.prototype, {
  // ------------------------------------------------------------ the Library page: the reader's own books and the open library's, on one set of shelves
  async showLibrary(p) {
    const { lib, view } = this, { plugin } = view, { catalog } = plugin, find = h("input.lib-ref-box", { type: "text", spellcheck: "false", autocomplete: "off", "aria-label": _t("Find by title, writer or passage"), placeholder: _t("Title, writer or passage") });
    const away = await plugin.owned.load().catch(() => []), list = h("div.lib-shelf");
    let at = p.src || "", cap = 150; const { live: keep } = this.opts;
    find.value = p.q || "";
    const row = (title, note, onclick) => h("button.lib-shelf-row", { type: "button", onclick }, h("b", { text: title }), " ", h("span", { text: note }));
    const opened = (e) => ({ newTab: Keymap.isModEvent(e) }), key = (w) => w.title.replace(/^(the|an?) /i, "").toLowerCase();
    const bookRow = (x, ref) => row(x.title, [x.author, x.year].filter(Boolean).join(", "), (e) => view.openBook(x, ref, opened(e)));
    const ownRow = (w) => row(w.title, [w.author, w.parts.length > 1 ? _t("{0} parts", w.parts.length) : ""].filter(Boolean).join(", "), (e) => view.openWork(w, Keymap.isModEvent(e)));
    const awayRow = (x, ref) => { const go = appOf(x.app)?.go, b = [...x.books][0], to = go && b != null && (ref || { book: b, chapter: 1, from: 0, to: 0 }), note = [x.author, x.app].filter(Boolean).join(", "); return to ? row(x.title, note, () => openBrowser(go({ from: 0, ...to }))) : h("div.lib-shelf-row", null, h("b", { text: x.title }), " ", h("span", { text: note })); };
    const goTo = (src) => { at = src; cap = 150; this.place = { ...this.place, src: at }; draw(); this.pageEl.scrollTop = 0; };
    // The reader's own shelves: [name, title, its books]
    const own = () => {
      const works = [...lib.allWorks().values()], files = lib.unsearched(), by = (test) => works.filter(test).sort((a, b) => key(a).localeCompare(key(b), "en", { numeric: true }));
      return [...SOURCES.map((s) => [`mine|${s.id}`, s.label, by((w) => !w.outside && w.src === s.id).map((w) => ({ w, words: w.words, el: () => ownRow(w) }))]),
        ...lib.shelves().map((s) => [`far|${s.path}`, s.name, by((w) => w.outside && lib.shelfOf(w.parts[0].path) === s).map((w) => ({ w, words: w.words, el: () => ownRow(w) }))]),
        ["files", _t("Other files"), files.slice().sort((a, b) => a.basename.localeCompare(b.basename, "en", { numeric: true })).map((f) => ({ words: plain(f.path.replace(READABLE, "")).split(" "), el: () => row(f.basename, f.path.split("/").slice(0, -1).join("/"), (e) => view.go({ kind: "doc", path: f.path, at: 0 }, opened(e))) }))],
        ...[...new Set(away.map((x) => x.app))].map((app) => [`away|${app}`, app, away.filter((x) => x.app === app).map((x) => ({ x, words: plain(`${x.title} ${x.author}`).split(" "), el: () => awayRow(x) }))])].filter(([, , l]) => l.length);
    };
    const theirs = () => { const f = this.liveFilters(), t = f.tradition, n = t ? catalog.data?.traditions.map((x, i) => (x.startsWith(t) || (t === "Presbyterian" && x === "Puritan") ? i : -1)).filter((i) => i >= 0) : null; return (w) => (!n || n.includes(w[4])) && (!f.year_from || ((y) => y >= f.year_from && y <= f.year_to)(catalog.data.who[w[0]]?.[2] || w[2])); };
    const some = (rows, n) => [...rows.slice(0, n).map((f) => f()), rows.length > n ? h("button.lib-more", { type: "button", text: _t("Show {0} more", nf.format(Math.min(300, rows.length - n))), onclick: () => { cap = n + 300; draw(); } }) : ""];
    const draw = () => {
      const q = find.value.trim(), asked = q ? parseQuery(q).ref : null, ref = asked && !asked.bare ? asked : null, want = plain(q).split(" ").filter(Boolean), mine = own(), test = theirs(), shelf = SHELVES.indexOf(at), rows = [];
      const part = (name, beside, inside, wide) => { const el = section(name, beside, inside).parentElement; if (wide) el.classList.add("lib-sect-wide"); rows.push(el); }; // wide: a list too long to stand beside its name
      const said = (x) => want.every((a) => x.words.some((y) => y.startsWith(a)));
      if (at && shelf < 0 && !mine.some(([k]) => k === at)) at = "";
      pickShelf.replaceChildren(h("option", { value: "", text: _t("All shelves") }), ...(mine.length ? [h("optgroup", { label: _t("Mine") }, mine.map(([k, t]) => h("option", { value: k, text: t })))] : []), ...(catalog.size ? [h("optgroup", { label: "Christian Open Library" }, SHELVES.map((s) => h("option", { value: s, text: _t(`kind|${s}`) })))] : []));
      pickShelf.value = at; pickShelf.classList.toggle("lib-picked", !!at);
      narrow.hidden = !(q || shelf >= 0) || !!ref || !catalog.size;
      const inMine = mine.filter(([k]) => !at || k === at);
      if (ref) { // a passage: what stands on it, each book opened there
        const on = shelf < 0 ? lib.worksOn(ref, () => true).filter((x) => inMine.some(([, , l]) => l.some((y) => y.w === x.w))) : [], books = !at || shelf >= 0 ? view.shelfOn(ref).filter((x) => shelf < 0 || x.shelf === at) : [], far = shelf < 0 ? away.filter((x) => x.books.has(ref.book) && (!at || at === `away|${x.app}`)) : [];
        if (books.length) part(_t("Commentary on {0} {1}", bookName(ref.book), ref.chapter), "", books.map((x) => bookRow(x, ref)), true);
        const cite = on.map((x) => () => row(x.w.title, x.w.author, async (e) => { const how = opened(e), hit = await lib.placeIn({ ...x.w, parts: x.w.parts.filter((y) => y.path === x.path) }, ref); view.go({ kind: "doc", path: x.path, at: hit?.at || 0, ref }, how); }));
        if (cite.length) part(_t("Mine, the fullest first"), "", some(cite, cap === 150 ? 20 : cap), true);
        if (far.length) part(_t("Mine, somewhere else"), "", far.map((x) => awayRow(x, ref)), true);
        if (!rows.length) rows.push(h("p.lib-empty", { text: _t("Nothing here is on {0}.", refText(ref)) }));
      } else if (q) {
        const l = inMine.flatMap(([, , x]) => x.filter(said)), n = !at || shelf >= 0 ? catalog.find(q, 0, (w) => (shelf < 0 || w[3] === shelf) && test(w)).filter((x, i) => i > 400 || !lib.ownCopies(x).some((m) => m.named)) : []; // a book that stands in the vault is listed once
        if (l.length) part(_t("Mine"), "", some(l.map((x) => x.el), at || !n.length ? cap : cap === 150 ? 8 : cap), true);
        if (n.length) part(`Christian Open Library, ${plural(n.length, _t("plural|book"))}`, "", some(n.map((x) => () => bookRow(x)), cap), true);
        if (!rows.length) rows.push(h("p.lib-empty", { text: _t("Nothing by that name here.") }));
      } else if (shelf >= 0 && !catalog.size) rows.push(h("p.lib-empty", { text: catalog.loading ? COMING : MISSING }));
      else if (shelf >= 0) {
        const n = []; catalog.data.works.forEach((w, i) => { if (w[3] === shelf && test(w)) n.push(i); });
        const first = keep.tradition || keep.period ? [] : (PICKED[at] || []).map((id) => catalog.byId(id)).filter(Boolean);
        rows.push(h("p.lib-count", { text: plural(n.length, _t("plural|book")) }), ...(first.length ? [section(_t("Well known"), "", first.map((x) => bookRow(x))).parentElement] : []));
        // Then every book, a writer's together under one name.
        let who = null, his = null; const all = section(_t("By writer"), "", []);
        for (const i of n.slice(0, cap)) { const x = catalog.book(i); if (!his || x.author !== who) { who = x.author; his = h("div.lib-sect-rows"); all.append(h("section.lib-one", null, h("h4.lib-one-n", { text: who || _t("No name given") }), his)); } his.append(row(x.title, x.year, (e) => view.openBook(x, null, opened(e)))); }
        all.parentElement.classList.add("lib-sect-wide"); if (n.length > cap) all.append(h("button.lib-more", { type: "button", text: _t("Show {0} more", nf.format(Math.min(300, n.length - cap))), onclick: () => { cap += 300; draw(); } })); rows.push(all.parentElement);
      } else if (at) {
        const [, , l] = inMine[0]; rows.push(h("p.lib-count", { text: plural(l.length, _t("plural|title")) }), ...some(l.map((x) => x.el), cap));
      } else {
        const lately = Object.keys(keep.books).sort((a, b) => (keep.books[b].at || 0) - (keep.books[a].at || 0)).slice(0, 5).map((k) => ({ work: +k, ...keep.books[k] })).filter((x) => x.title), whole = (t, n, src) => { const r = row(t, nf.format(n), () => goTo(src)); r.classList.add("lib-whole"); return r; };
        if (lately.length) part(_t("Opened lately"), "", lately.map((x) => bookRow(x)));
        if (mine.length) part(_t("Mine"), "", mine.map(([k, t, l]) => whole(t, l.length, k)));
        const count = SHELVES.map(() => 0); for (const w of catalog.data?.works || []) count[w[3]]++;
        SHELVES.forEach((s, i) => {
          if (!count[i]) return;
          const first = (PICKED[s] || []).map((id) => catalog.byId(id)).filter(Boolean).slice(0, 5);
          if (first.length < 3) return;
          part(_t(`kind|${s}`), h("button.lib-more", { type: "button", text: _t("All {0}", nf.format(count[i])), onclick: () => goTo(s) }), first.map((x) => bookRow(x)));
        });
        const more = SHELVES.map((s, i) => [s, count[i]]).filter(([s, n]) => n && (PICKED[s] || []).filter((id) => catalog.byId(id)).length < 3);
        if (more.length) part(_t("More shelves"), "", more.map(([s, n]) => whole(_t(`kind|${s}`), n, s)));
        if (!catalog.size) rows.push(h("p.lib-empty", { text: catalog.loading ? COMING : MISSING }));
      }
      list.replaceChildren(...rows);
    };
    const pickShelf = h("select.lib-pick", { "aria-label": _t("Shelf") }); pickShelf.addEventListener("change", () => goTo(pickShelf.value));
    const narrow = h(onPhone() ? "div.lib-narrow" : "div.lib-bar2", { hidden: true }, this.filterTools(p));
    find.addEventListener("input", () => { cap = 150; this.place = { ...this.place, q: find.value }; draw(); });
    find.addEventListener("keydown", (e) => { if (e.key === "Enter") list.querySelector("button.lib-shelf-row")?.click(); });
    this.barEl.replaceChildren(h("div.lib-bar1", null, this.nav(), find, onPhone() ? "" : pickShelf, this.moreTool([[_t("Add books and files"), "plus", () => new OwnedModal(plugin, () => this.go({ ...this.place }, { keep: true })).open()], [_t("My books and where they are"), "book-copy", () => view.go({ kind: "mine" })],
      ...(ELSEWHERE() ? [[_t("Add a folder"), "folder-plus", () => pick(plugin, true).then((ok) => ok && draw())], [_t("Open a file"), "file", () => pick(plugin, false)]] : [])])), onPhone() ? h("div.lib-bar2", null, pickShelf, narrow) : narrow);
    this.tuckRow();
    this.pageEl.replaceChildren(list);
    this.pageEl.scrollTop = 0;
    if (!catalog.size && !catalog.loading) catalog.load().then(() => { if (list.isConnected) draw(); });
    draw();
    if (!onTouch() && document.activeElement !== view.input && view.active === this.pane) find.focus({ preventScroll: true });
  },
});

function setUpCatalog(plugin) {
  plugin.catalog = new Catalog(plugin);
  plugin.app.workspace.onLayoutReady(() => { plugin.catalog.load(); });
}
Object.assign(module.exports.test, { slimList, chaptersIn, opensChapter, isList, textIs, setName, Catalog });
