// ---------------------------------------------------------------- where a book of the library speaks of a passage
// First the library's own mark: its comment on the verse. Without one, the book's own contents lead to the chapter and the verse
// numbers in the text to the place, as a reader would leaf to it. Then the verse's words, then the nearest comment the library
// has marked. What is only a mention, or only the chapter, is told as that, and nothing is opened without a word.

// Names as old printers set them: IOB, RVTH, Psalmes, Esay.
const OLD_SPELLING = { psalms: "psalm", psalme: "psalm", psalmes: "psalm", psalter: "psalm", psal: "psalm", psa: "psalm", ps: "psalm", marke: "mark", ester: "esther", hester: "esther", esay: "isaiah", esaiah: "isaiah", esaias: "isaiah", jeremie: "jeremiah", jeremy: "jeremiah", ezechiel: "ezekiel", osee: "hosea", hoseah: "hosea", jonas: "jonah", micheas: "micah", michah: "micah", habakkuck: "habakkuk", habakuk: "habakkuk", habacuc: "habakkuk", zephanie: "zephaniah", haggay: "haggai", haggeus: "haggai", zachariah: "zechariah", zacharie: "zechariah", zachary: "zechariah", malachie: "malachi", malachy: "malachi", mathew: "matthew", timothie: "timothy", hebrewes: "hebrews", romanes: "romans", actes: "acts", kinges: "kings", galathians: "galatians", josua: "joshua", joshuah: "joshua", revelations: "revelation", apocalypse: "revelation", canticles: "song", canticle: "song", proverbes: "proverbs", nehemias: "nehemiah", levit: "leviticus" };
const BY_NAME = new Map(), NTHS = { first: 1, second: 2, third: 3, i: 1, ii: 2, iii: 3, 1: 1, 2: 2, 3: 3, "1st": 1, "2nd": 2, "2d": 2, "3rd": 3, "3d": 3 };
BOOKS.forEach(([name, short], i) => {
  const m = /^([1-3]) (.+)$/.exec(name), put = (w, n) => { const e = BY_NAME.get(w) || {}; e[n] ??= i; BY_NAME.set(w, e); };
  for (const a of [m ? m[2].toLowerCase() : name === "Song of Solomon" ? "song" : name.toLowerCase(), ...short.split(" ")]) { const k = /^([1-3])([a-z]+)$/.exec(a); if (k) { put(k[2], +k[1]); put(a, 0); } else put(a, m ? +m[1] : 0); }
});
const nameOf = (w) => { const j = w.replace(/vv/g, "w").replace(/^i(?=[aeouv])/, "j"); for (const x of [w, j, j.replace(/v/g, "u")]) { const y = OLD_SPELLING[x] || x; if (BY_NAME.has(y)) return y; } return ""; };
const LONG_NAMES = new Set(BOOKS.map(([n]) => (n === "Song of Solomon" ? "song" : n.replace(/^\d /, "").toLowerCase())));
const NUM = "(\\d{1,3}|[ivxlc]{1,9})(?![a-z])", TAIL = `(?:\\s*[:.,]\\s*(?:vers?\\w*\\.? *)?(\\d{1,3})(?!\\d)(?:\\s*[-–—]\\s*(\\d{1,3})(?![\\d:]))?)?`;
const CHAPTER_AT = new RegExp(`^[\\s.,:]*(?:chap(?:ter|t)?s?\\b\\.? *)?${NUM}${TAIL}`, "i"), CHAPTER_ON = new RegExp(`\\bchap(?:ter|t)?s?\\b\\.? *${NUM}${TAIL}`, "i"), IN_BRACKETS = new RegExp(`\\((?:chap\\.? *)?([ivxlc]{1,9})\\b\\.?(?: *(\\d{1,3})(?:\\s*[-–—]\\s*(\\d{1,3})(?![\\d:]))?)?`, "i"), VERSES_ON = /(?:^|\()\W*(?:verses?|vers?|vv?)\b\W{0,3}(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?/i;
const count = (s) => (/^\d/.test(s) ? +s : numeral(s));
// What a heading says of its place in the Bible, read after the ones above and before it: { book, ch, v, to, last }. Null when nothing.
function headingAt(said, was) {
  const h = unmark(said).normalize("NFD").replace(/\p{M}/gu, "").replace(/ſ/g, "s").replace(/[❧¶*]/g, " ").replace(/\bS(?:t|aint)\b\.?/gi, " ").slice(0, 300), words = [...h.toLowerCase().matchAll(/[a-z0-9]+/g)].map((m) => ({ w: m[0], at: m.index, end: m.index + m[0].length }));
  const place = (book, m, rest) => { // m: chapter, verse, last verse
    const ch = count(m[1]), more = /^[\s.,]*(?:[-–—,]|and|to)\s*(?:chap\.? *)?([ivxlc]{1,9}|\d{1,3}(?=\W*$))\b/i.exec(rest), list = [...rest.matchAll(/^[\s.,]*[ivxlc]{1,9}\b|,\s*([ivxlc]{1,9})\b/gi)].pop(), last = more ? count(more[1]) : 0, end = Math.max(last, list?.[1] ? count(list[1]) : 0);
    if (oneChapter(book) && ch > 1 && !m[2]) return { book, ch: 1, v: ch, to: ch, last: 1 };
    return ch >= 1 && ch <= BOOKS[book][2] ? { book, ch, v: +(m[2] || 0), to: +(m[3] || m[2] || 0), last: end > ch && end <= BOOKS[book][2] ? end : ch } : null;
  };
  for (const [i, x] of words.entries()) {
    const name = nameOf(x.w); if (!name) continue;
    const by = BY_NAME.get(name), nth = words.slice(0, i).map((y) => NTHS[y.w]).filter(Boolean).pop(), letter = /epistle/i.test(h), book = name === "john" && (letter || NTHS[words[i - 1]?.w]) ? by[nth] : by[0] ?? by[nth]; if (book === undefined) continue;
    const m = CHAPTER_AT.exec(h.slice(x.end)), got = m && !(m[1] === "i" && /^ [A-Za-z]/.test(h.slice(x.end + m[0].length))) && place(book, m, h.slice(x.end + m[0].length)); if (got) return got;
    if (!LONG_NAMES.has(name)) continue;
    const alone = !words.some((y, k) => k !== i && !NTHS[y.w] && !/^(?:the|of|to|and|book|booke|psalms|solomon|songs|acts|apostles|general|generall|epistle|gospel|according|divine)$/.test(y.w));
    if (h.length < 130 && (alone || /\b(?:booke?|gospell?|epistle|prophe\w+|prophesies?)\b/i.test(h))) { const c = CHAPTER_ON.exec(h); return (c && place(book, c, h.slice(c.index + c[0].length))) || { book, ch: 0, v: 0, to: 0, last: 0 }; }
  }
  if (!was || was.book < 0) return null;
  let m = CHAPTER_ON.exec(h); if (m) return place(was.book, m, h.slice(m.index + m[0].length));
  if (was.ch && (m = VERSES_ON.exec(h)) && !/^\W*v\W/i.test(m[0])) return { ...was, v: +m[1], to: +(m[2] || m[1]), last: was.ch };
  if (was.ch && (m = IN_BRACKETS.exec(h))) return place(was.book, m, h.slice(m.index + m[0].length).replace(/^\s*\)[\s\S]*/, ""));
  if (was.ch && (m = /\((\d{1,3})(?:\s*[-–—,]\s*(\d{1,3}))?\)/.exec(h))) return { ...was, v: +m[1], to: +(m[2] || m[1]), last: was.ch };
  return null;
}
// The lines of a passage that hold a place and nothing else, "Luke viii. 1-18.", "1 John 5:13": what follows is on that.
const ONLY_PLACE = /^\W*(?:(?:[1-3]|i{1,3})\b\.? ?)?\p{L}[\p{L}.]*(?: of \p{L}+)?,? *(?:chap(?:ter|\.)? *)?(?:\d{1,3}|[ivxlc]{1,9})\b(?:[.:,]? *\d{1,3}(?:\s*[-–—]\s*(?:(?:\d{1,3}|[ivxlc]{1,9})[.:] *)?\d{1,3})?)?\W*$/iu;
const placeLines = (text) => text.split("\n").map((l) => l.replace(/[*_>#\\]/g, "").trim()).filter((l) => l.length < 48 && ONLY_PLACE.test(l)).map((l) => headingAt(l, null)).filter((x) => x?.ch);
// Whether a letter of one chapter begins here: its name alone on a line, "3 JOHN".
const nameLine = (text, book) => text.split("\n").map((l) => l.replace(/[*_>#\\]/g, "").trim()).some((l) => l.length < 30 && !/[a-z]{3,}.*[,;:]/.test(l) && ((x) => x?.book === book && !x.ch)(headingAt(l, null)));
// The books of the Bible whose chapters aren't what a book's own chapters count: "CHAPTER XXVI." in a book on Luke.
function ownNumbers(contents, about) {
  const past = new Set(); let book = about, was = 0;
  for (const [h] of contents) { const x = headingAt(h, null), m = !x && CHAPTER_ON.exec(unmark(h)); if (x) { if (x.book !== book) was = 0; book = x.book; } else if (m && book >= 0) { const n = count(m[1]); if (n > BOOKS[book][2] && n === was + 1) past.add(book); was = n; } } // one after the other: a misprint isn't one
  return past;
}
// A passage cut at the lines that open a chapter, "CHAP. II.": [chapter or 0, text]. What stands before the first belongs to the chapter before it.
const OPENS = /^\W*(?:chap(?:ter|t)?|psalm)\b\.? *(\d{1,3}|[ivxlc]{1,9})\b\W*(?=$|vers?\b|\d)/i;
function byChapter(text) {
  const out = [[0, []]];
  for (const l of text.split("\n")) { const t = l.replace(/[*_>#\\]/g, "").trim(), m = OPENS.exec(t); if (m) out.push([count(m[1]), [t.slice(m[0].length)]]); else out.at(-1)[1].push(l); }
  if (out.length > 1) out[0][0] = out[1][0] - 1 || -1;
  return out.map(([c, l]) => [c, l.join("\n")]);
}
const LITTLE = /^(?:that|with|this|from|have|were|shall|unto|which|they|them|said|then|there|when|will|into|upon|also|hath|thou|thee|their|your|what|first|verse|verses|chapter|psalm)$/;
// The verses a passage has at the head of its paragraphs: "V. 12.", "Verse 105.—", "28. And we know". A bare number can count
// something else, so it needs a word of its verse after it.
function versesIn(text, verseWords) {
  const out = [];
  for (const para of text.replace(/\s?\[p\. [^\]\n]{1,14}\]/g, "").split(/\n{2,}/)) {
    const t = para.replace(/[*_>#\\]/g, "").trim(), put = (n, to, marked, rest) => {
      const v = +n, m = +(to || n); if (!v || m < v || m > 176) return;
      if (!marked) { const own = verseWords(v); if (!own || !plain(rest).split(" ").slice(0, 16).some((w) => w.length > 3 && !LITTLE.test(w) && own.has(w))) return; }
      out.push({ v, m, own: !marked });
    };
    const span = /^\((\d{1,3})\s*[-–—]\s*(\d{1,3})\)/.exec(t); if (span) { put(span[1], span[2], true, ""); continue; } // "(6-8) These directions"
    const h = /^[^\p{L}\p{N}]{0,4}(?:(verses?|vers?|vv?)\b\W{0,3})?(\d{1,3})(?![\d\]])(?:\s*(?:[-–—,&]|and|to)\s*(\d{1,3})(?![\d:]))?(?!\s*[:.]\s?\d)/iu.exec(t);
    if (h) put(h[2], h[3], !!h[1], t.slice(h[0].length, h[0].length + 200));
    for (const x of t.slice(h ? h[0].length : 0).matchAll(/[.;:!?\])"”]\s+(?:V|v|Ver|ver|VER|Verse|VERSE)s?\.? ?(\d{1,3})(?:[-–—](\d{1,3}))?[.\])—]/g)) if (!/(?:\d|\b[ivxlc]+)\W*$/i.test(t.slice(0, x.index + (h ? h[0].length : 0)))) put(x[1], x[2], true, ""); // not "Luke Chapter 16. ver. 9."
  }
  return out;
}
// A few words in a row for the exact search, with as few of the commonest as can be: rare words are found sooner. Nothing when a
// verse has none.
const EVERYWHERE = new Set("the and of to in that a is it for his he with as not be by which this but they are i all or their was from at have him my on you we who no if so an our them thou thy thee ye me your shall will had were when there then her she hath one what these into up do unto may been also any more than out now upon such us how its did can said".split(" ")), OFTEN = new Set("lord god man men day days things thing people king house land come came went great good make made know see give given take son sons father children israel hand saith saying before after let every own word words name heart earth heaven christ jesus life am art because against over down away therefore let neither nor even like through forth called behold".split(" "));
function phraseOf(verse) {
  const w = plain(verse).split(" ").filter(Boolean); let best = null;
  for (let i = 0; i < w.length; i++) for (let n = 3; n <= 6 && i + n <= w.length; n++) {
    const few = w.slice(i, i + n), rare = few.filter((x) => x.length > 3 && !EVERYWHERE.has(x) && !OFTEN.has(x)).length, cost = few.filter((x) => EVERYWHERE.has(x)).length * 25 + few.filter((x) => OFTEN.has(x)).length * 6;
    if (rare < 2 || few.join("").length < 10) continue;
    const s = cost - n * 6 - rare; if (!best || s < best.s) best = { s, say: few.join(" "), cost };
  }
  return best && best.cost < 90 ? best.say : "";
}

// Whether a passage that names a verse is the comment on it: the verse's number stands at the head of a paragraph, or its place
// alone on a line, and nothing says that it is another chapter's.
// one: the book is on that book of the Bible alone. In a book on many, a number and a margin note aren't enough: Leviticus cites Hebrews too.
function standsIn(x, ref, words, one) {
  // "Psalm 103:6-14 Truly God is good": a paragraph that begins with its own place, and a sentence after it. Inside a passage only with a range: a proof text stands there too.
  const own = new RegExp(`(^|\\n\\s*\\n)([\\W\\d]{0,12}?)${TITLES[ref.book].source.replace("(?! [A-Z][a-z])", "")}[.,]? *(\\d+|[ivxlc]+)[:.,] *(\\d{1,3})(?: ?[-–—] ?(\\d{1,3}))?[.,]?\\s+(?=["“'‘]?[A-Z])`, "g");
  for (const m of x.text.matchAll(own)) if ((!m[1] || m[5]) && !/[1-3] *$/.test(m[2]) && count(m[3]) === ref.chapter && +m[4] <= ref.from && +(m[5] || m[4]) >= ref.from) return true; // "1 John" isn't John
  const lines = placeLines(x.text).filter((l) => l.book === ref.book), here = lines.filter((l) => l.ch <= ref.chapter && l.last >= ref.chapter); if (here.some((l) => l.ch === ref.chapter && l.v && l.v <= ref.from && (l.last > l.ch || l.to >= ref.from))) return true;
  let st = { book: ref.book, ch: 0, v: 0 }, by = one; for (const h of (x.section || "").split(" › ")) { const y = headingAt(h, null); if (y) by = true; st = y || headingAt(h, st) || st; }
  if (st.book !== ref.book || (st.ch && !(st.ch <= ref.chapter && st.last >= ref.chapter)) || (lines.length && !here.length)) return false;
  const parts = byChapter(x.text), known = !x.at || here.length || (by && st.ch), twice = !known && x.at.filter((r) => r.chapter === ref.chapter && r.from <= ref.from && r.to >= ref.from).length > 1;
  return parts.some(([c, text]) => (!c || c === ref.chapter) && versesIn(text, words).some((y) => y.v <= ref.from && y.m >= ref.from && (known || (by && c) || (one ? twice || y.own : twice && y.own))));
}

// What the reader is told when a book doesn't open at the verse itself.
function placeNote(x, ref) {
  const named = refText(ref), chapter = refText({ ...ref, from: 0, to: 0 });
  return x.instead ? _t("Nothing on {0} is marked in this book. This is the nearest, {1}.", named, refText(x.instead)) : x.mention ? _t("No comment on {0} is marked in this book. This page mentions it.", named) : x.part && ref.from ? _t("The place for {0} isn't marked in this book, so it opens at {1}.", named, chapter) : "";
}

Object.assign(Reader.prototype, {
  // p: { find, work, vols, author, itself, still }. itself: the book follows the Bible, and nobody asked. still: false once the reader went on.
  async placeInLive(p) {
    const told = await this.live.places.on(p); if (told !== undefined) return told;
    const had = this.live.found(p); if (had) return had.ref ? had : null;
    const x = await this.seekInLive(p), sure = x?.ref && !x.instead && !x.mention && !x.part;
    if ((sure || (!p.itself && !x?.unsure)) && (p.still || (() => true))()) this.live.keepFound(p, x); // following the Bible it doesn't look everywhere
    return x;
  },
  async seekInLive(p) {
    const { find: ref } = p, { catalog } = this.view.plugin, vols = p.vols?.length > 1 ? p.vols : null, how = { itself: p.itself }, still = p.still || (() => true), all = [];
    const none = (e) => { if (e.kind !== "no" || this.live.shut?.until > Date.now()) throw e; return { hits: [] }; }; // a verse the library's own Bibles don't have
    const ask = async (r, limit) => { const { hits } = await this.live.writers(r, vols ? { author: p.author } : { work_id: p.work }, 0, { limit: vols ? 8 : limit, ...how }).catch(none), mine = hits.filter((x) => (vols || [p.work]).includes(x.work)); all.push(...mine); return mine.filter((x) => !isList(x)); };
    const one = (w) => { const b = titleBooks(catalog.byId(w)?.title || all.find((x) => x.work === w)?.title || ""); return b.size === 1 && b.has(ref.book) && !ownNumbers(this.live.tocs?.get(w) || [], ref.book).has(ref.book); };
    const wordsOf = await this.verseWords(ref.book), named = await ask(ref, 3), names = (x) => !ref.from || (x.at || []).some((r) => r.chapter === ref.chapter && r.from <= ref.from && r.to >= ref.from), // and not only its chapter
      on = named.find((x) => x.on) || (ref.from && named.find((x) => standsIn(x, ref, wordsOf(ref.chapter), one(x.work)) || (names(x) && textIs(x, ref))));
    if (on || !still()) return on || null;
    const works = vols ? [...new Set([...all.map((x) => x.work), [...vols].sort((a, b) => a - b)[Math.floor(((ref.chapter - 1) / BOOKS[ref.book][2]) * vols.length)], ...vols])] : [p.work], soft = (e) => { if (["rest", "limit", "stopped", "code", "signin", "offline"].includes(e.kind)) throw e; return null; };
    let part = null;
    for (const work of works.filter((w) => !catalog.byId(w)?.scan).slice(0, 2)) { part = await this.leafTo(work, ref, how).catch(soft); if (part || !still()) break; }
    if (!still()) return null;
    if (part?.sure || (part && !ref.from)) return part.x;
    const within = (x) => !part || (x.work === part.work && +x.ref.slice(1) >= part.from && +x.ref.slice(1) < part.to), said = await this.verseInBook(ref, part ? [part.work] : works, how, within, one).catch(soft);
    if (said && !said.mention) return said;
    if (part) return part.x.instead ? part.x : named.find((x) => within(x) && names(x)) || part.x;
    if (!still()) return null;
    // The library's marks near the verse: all of a short way into the chapter, or a few verses before and after.
    const last = (await this.lib.prime())[ref.book]?.[ref.chapter - 1]?.length || 999, opens = (x) => opensChapter(x, ref, one(x.work)), lineOn = (x) => placeLines(x.text).some((l) => l.book === ref.book && l.ch <= ref.chapter && l.last >= ref.chapter) || (oneChapter(ref.book) && nameLine(x.text, ref.book));
    const near = !ref.from ? named : await ask(ref.from > 10 && !oneChapter(ref.book) ? { ...ref, from: ref.from - 10, to: Math.max(ref.from, Math.min(last, ref.from + 3)) } : { ...ref, from: 0, to: 0 }, 12), marks = (x) => (x.at || []).some((r) => r.chapter === ref.chapter && r.to < 200 && standsIn(x, { ...ref, from: r.from, to: r.to }, wordsOf(ref.chapter), one(x.work))), proved = near.filter((x) => x.on || textIs(x, ref) || lineOn(x) || marks(x)), theirs = proved.length ? proved : near.filter(opens); // under the chapter's heading a passage can quote any of its verses
    if (theirs.length) {
      const here = (x) => (x.at || []).filter((r) => r.chapter === ref.chapter), far = (x) => Math.min(...here(x).map((r) => (r.from > ref.from ? r.from - ref.from + 0.5 : Math.max(0, ref.from - r.to))), 900), x = ref.from ? theirs.reduce((a, b) => (far(b) < far(a) ? b : a)) : theirs[0], at = here(x).sort((a, b) => Math.abs(a.from - ref.from) - Math.abs(b.from - ref.from))[0];
      if (!ref.from || (at && at.from <= ref.from && at.to >= ref.from)) return x;
      if (at && proved.length && !p.itself && still()) { const y = await this.verseAround(x, theirs.filter((y) => y.work === x.work && y !== x && here(y).some((r) => (r.from > ref.from) !== (at.from > ref.from))), at.from > ref.from, ref, wordsOf(ref.chapter), how).catch(soft); if (y && (!y.instead || y.instead.from > at.from || at.from > ref.from)) return y; }
      return at && proved.length ? { ...x, instead: { ...ref, from: at.from, to: at.to > 200 ? at.from : at.to } } : { ...x, part: true };
    }
    const by = named.find(names), mention = said || (by && { ...by, mention: true });
    if (p.itself) return all.length || said ? { unsure: true } : null;
    // The chapter is searched for last. "CHAPTER 9" alone could be any book's: its verse numbers must stand before words of these verses.
    const sets = Array.from({ length: Math.min(last, 176) }, (_, i) => wordsOf(ref.chapter)(i + 1)), often = new Set([].concat(...sets.map((s) => [...(s || [])])).filter((w, i, l) => OFTEN.has(w) || l.indexOf(w) !== i)); // names and words of more than one verse tell nothing
    const words = (v) => (sets[v - 1] ? new Set([...sets[v - 1]].filter((w) => !often.has(w))) : null), numbered = (x) => (opensChapter(x, ref, true) ? versesIn(x.text, words).filter((y) => y.own) : []);
    for (const work of works.slice(0, 2)) {
      if (!still()) return null;
      const { hits } = await this.live.search(`${enName(ref.book)} chapter ${ref.chapter}`, { work_id: work }).catch((e) => soft(e) || { hits: [] }), fit = hits.filter((y) => y.match !== "loose" && !isList(y));
      const at = ref.from && fit.find((y) => numbered(y).some((n) => n.v <= ref.from && n.m >= ref.from)), x = at || fit.find((y) => opens(y) || numbered(y).length > 1);
      if (x) return ref.from && !at ? { ...x, part: true } : x;
    }
    return mention || null;
  },
  // The words of each verse, by the Bible at hand and the King James: what a bare number in an old book is checked against.
  async verseWords(book) {
    const bible = await this.lib.prime(), kjv = await this.lib.bible("kjv").catch(() => null);
    return (c) => (v) => { const t = [bible[book]?.[c - 1]?.[v - 1], kjv?.[book]?.[c - 1]?.[v - 1]].filter(Boolean).join(" "); return t ? new Set(plain(t.replace(/<[^>]*>/g, "")).split(" ")) : null; };
  },
  // Between two comments the library has marked, or a little way on from one: whether the verse stands there by its number.
  async verseAround(x, others, later, ref, words, how) {
    const num = (y) => +y.ref.slice(1), n = num(x), other = others.map(num).filter((k) => (later ? k < n : k > n)).sort((a, b) => Math.abs(a - n) - Math.abs(b - n))[0], few = Math.min(8, other === undefined ? 5 : Math.abs(other - n));
    const { list } = await this.live.read({ ref: x.ref }, later ? few : 0, later ? 0 : few, how), at = list.find((y) => y.ref === x.ref), head = at?.section;
    if (later) list.reverse();
    let low = null; // the nearest one before the verse, met on the way
    const met = () => low && { ...low.y, at: null, instead: { ...ref, from: low.v, to: low.m } };
    for (const y of list) { // no further than where the chapter begins or ends
      if (!isList(y) && standsIn({ ...y, at: null, section: y.section === head ? "" : y.section }, ref, words)) return y;
      const cut = byChapter(y.text).slice(1).map(([c]) => c); if (y !== at ? cut.length : later ? cut.includes(ref.chapter) : cut.some((c) => c > ref.chapter)) return met();
      if (y === at || cut.length || isList(y)) continue;
      const on = versesIn(y.text, words).filter((z) => z.v <= ref.from).sort((a, b) => b.v - a.v)[0]; if (on && (!low || on.v > low.v)) low = { y, ...on };
    }
    return met();
  },
  // To a verse by the book's own contents. Where they give only the book of the Bible, the headings and verse numbers met on the
  // way show how far to go on. Gives { x, sure, work, from, to }, or null when the contents don't lead there.
  async leafTo(work, ref, how) {
    const title = this.view.plugin.catalog.byId(work)?.title || "", books = titleBooks(title), about = books.size === 1 ? [...books][0] : -1, contents = await this.live.contents(`P${work}00001`, how), own = ownNumbers(contents, about); if (!contents.length) return null;
    const heading = (h, was) => headingAt(h, own.has(was?.book) ? null : was);
    const bible = await this.lib.prime(), long = (c) => bible[ref.book]?.[c - 1]?.length || 25, key = (c, v) => { let n = v || 1; for (let i = 1; i < c; i++) n += long(i); return n; }, want = key(ref.chapter, ref.from), done = key(BOOKS[ref.book][2] + 1, 1), num = (r) => +r.slice(1);
    const heads = []; let was = { book: about, ch: 0, v: 0 };
    for (const [h, , r] of contents) { const x = heading(h, was); if (x) { was = x; heads.push({ ...x, n: num(r), named: !!headingAt(h, null)?.ch }); } }
    const its = heads.map((x, i) => ({ ...x, i })).filter((x) => x.book === ref.book && key(x.ch || 1, x.v) <= want); if (!its.length) return null;
    const next = (x) => heads.slice(x.i + 1).find((y) => y.n > x.n && (y.book !== ref.book || key(y.ch || 1, y.v) > want)), holds = (x) => x.ch === ref.chapter || (x.ch < ref.chapter && x.last >= ref.chapter), room = (x) => (next(x)?.n ?? x.n + 400) - x.n;
    const lo = its.reduce((a, x) => { const d = key(x.ch || 1, x.v) - key(a.ch || 1, a.v); return d > 0 || (!d && room(x) > room(a)) ? x : a; }), hi = next(lo), known = holds(lo) || oneChapter(ref.book), sure = lo.ch === ref.chapter && lo.v && lo.v <= ref.from && lo.to >= ref.from;
    if (lo.ch && !known && (about < 0 ? !its.some((x) => !x.ch) : ref.chapter - lo.ch > 3)) return null; // sermons here and there
    const per = heads.length > 1 && lo.i ? (lo.n - heads[0].n) / Math.max(1, contents.length) : 30, end = hi?.n ?? Math.round(lo.n + Math.max(12, Math.min(600, per * 1.5)));
    const first = { ref: `P${lo.n}`, work, part: true }, out = (x, sure) => ({ x, sure, work, from: lo.n, to: end });
    // Chapters without the name of the Bible's book can be the writer's own: the line under the heading tells.
    const theirs = async () => { if (lo.named || about < 0) return true; const { list: [x] } = await this.live.read({ ref: first.ref }, 0, 0, how), l = x && placeLines(x.text).find((y) => y.book === ref.book); return !l || (l.ch <= ref.chapter && l.last >= ref.chapter); };
    if (!ref.from) { if (known) return (await theirs()) ? out(first) : null; } else if (sure && end - lo.n < 2) return out({ ref: first.ref, work }, true);
    const wordsOf = await this.verseWords(ref.book);
    let a = { n: lo.n, key: key(lo.ch || 1, lo.v) }, z = { n: end, key: hi && hi.book === ref.book ? key(hi.ch || 1, hi.v) : known ? key(lo.last + 1, 1) : done }, chapter = known ? first : null, low = null;
    for (let turn = 0; turn < (how.itself ? 2 : 3) && z.n > a.n; turn++) {
      const wide = z.n - a.n, all = wide <= 10, at = all ? a.n : Math.min(z.n - 1, Math.max(a.n, Math.round(a.n + ((want - a.key) / Math.max(1, z.key - a.key)) * wide)));
      const list = (await this.live.read({ ref: `P${at}` }, all ? 0 : 3, all ? Math.max(0, wide - 1) : 5, how).catch((e) => { if (e.kind === "no") return { list: [] }; throw e; })).list.filter((x) => num(x.ref) >= a.n && num(x.ref) < z.n && !isList(x));
      if (!list.length) { if (hi) break; z.n = Math.max(a.n + 1, a.n + (wide >> 2)); continue; } // past the end of the book
      const marks = [];
      for (const x of list) {
        let st = { book: ref.book, ch: known ? lo.ch || 1 : 0, v: 0 }, told = false;
        for (const h of x.section.split(" › ")) { const y = heading(h, st); if (y && y.book !== ref.book) { st = null; break; } if (y?.ch) { st = y; told = true; } }
        if (!st) continue;
        const line = placeLines(x.text).find((y) => y.book === ref.book);
        if (line && told && line.ch !== st.ch && about >= 0) return null; // the writer's own chapters
        if (line && !told) { st = line; told = true; }
        const c = st.ch; if (!c) continue;
        if (c === ref.chapter && told && (!chapter || chapter === first && !known || num(x.ref) < num(chapter.ref))) chapter = { ...x, part: true };
        const seen = versesIn(x.text, wordsOf(c)).filter((y) => y.v <= long(c));
        if (told && st.v) seen.push({ v: st.v, m: st.to || st.v });
        if (seen.length) for (const y of seen) marks.push({ x, c, ...y, k: key(c, y.v) }); else if (told) marks.push({ x, c, v: 0, m: 0, k: key(c, 1) });
      }
      const right = marks.filter((y) => y.c === ref.chapter && y.v && y.v <= (ref.from || 1) && y.m >= (ref.from || 1)).sort((s, t) => s.m - s.v - (t.m - t.v))[0];
      if (right) return out(right.x, true);
      const under = marks.filter((y) => y.k <= want).reduce((s, y) => (!s || y.k >= s.k ? y : s), null), over = marks.filter((y) => y.k > want && (!under || num(y.x.ref) >= num(under.x.ref))).reduce((s, y) => (!s || y.k < s.k ? y : s), null);
      if (under?.v && under.c === ref.chapter && (!low || under.k > low.k)) low = under;
      if (all || !marks.length || (under && over)) break;
      if (under) a = { n: Math.max(a.n, num(list.at(-1).ref)), key: Math.max(a.key, Math.min(want, under.k)) }; else if (over) z = { n: Math.min(z.n, num(list[0].ref)), key: Math.min(z.key, over.k) };
    }
    if (low) return out({ ...low.x, instead: { ...ref, from: low.v, to: low.m } });
    return chapter && (chapter !== first || (await theirs())) ? out(chapter) : null;
  },
  // The verse's own words in a book, in the King James wording most of these books print.
  async verseInBook(ref, works, how, within, one) {
    if (works.length > 4) return null;
    const wordsOf = (await this.verseWords(ref.book))(ref.chapter), six = (x, w) => { const t = ` ${plain(x.text)} `; return w.some((_, i) => i + 6 <= w.length && t.includes(` ${w.slice(i, i + 6).join(" ")} `)); };
    // Where a book prints the Bible's own words the first verse often has no number, but the second one under it does.
    const begins = (x) => six(x, plain(words).split(" ")) && versesIn(x.text, wordsOf).some((y) => y.v === 2 && y.own);
    const v = ref.from || 1, words = await this.oldWords(ref.book, ref.chapter, v, how), say = phraseOf(words); if (!say) return null;
    for (const work of works) {
      const hits = (await this.live.search(say, { work_id: work }, true, 0, { limit: 4, ...how })).hits.filter((x) => !isList(x) && within(x)); if (!hits.length) continue;
      const w = plain(words).split(" "), number = new RegExp(`(?:^|\\s)\\W*(?:(verse|ver|v)s?\\b\\.? *)?${v}\\b\\W{0,12}(?:\\w+\\W+){0,2}(?:${w.slice(0, 3).filter(Boolean).join("|")})\\b`, "gi");
      // Its number before its words opens a comment. After a chapter's number, "Comp. Eccles. vii. 19", it only names the verse.
      const starts = (t) => t.replace(/\s?\[p\. [^\]\n]{1,14}\]/g, "").split(/\n+/).some((l) => [...l.matchAll(number)].some((m) => m[1] || !/(?:\d|\b[ivxlc]+)\W*$/i.test(l.slice(0, m.index)) || ONLY_PLACE.test(l.slice(0, m.index))));
      const sure = hits.find((x) => starts(x.text)) || hits.find((x) => opensChapter(x, ref, one(work))) || (v === 1 && hits.find(begins));
      if (sure) return sure;
      if (hits.length === 1 && say.split(" ").length > 3 && titleBooks(this.view.plugin.catalog.byId(work)?.title || hits[0].title).size === 1) return hits[0];
      const long = hits.find((x) => six(x, w)); // three words in a row can be anybody's
      if (long) return { ...long, mention: true };
    }
    return null;
  },
  async oldWords(book, chapter, verse, how) {
    const own = await this.lib.bible("kjv").catch(() => null), had = own?.[book]?.[chapter - 1]?.[verse - 1];
    if (had) return had.replace(/<[^>]*>/g, "");
    const { text } = await this.live.ask("read_scripture", { reference: askRef({ book, chapter, from: 0 }), translation: "kjv" }, how);
    return new RegExp(`^${verse} (.*)$`, "m").exec(text)?.[1] || "";
  },
});

Object.assign(module.exports.test, { headingAt, versesIn, phraseOf, placeLines, ownNumbers, standsIn, byChapter, placeNote, printOf });
