// ---------------------------------------------------------------- the page of someone's own Bible
// Its paragraphs, lines of poetry, headings, footnotes and cross-references. While a Bible is read (mybibles.js) each of
// them stands in the words as a small hidden mark, so that it keeps its place when words are joined, cut or tidied.
// At the end the marks come out again, and what they said is kept beside the text, as for the Bibles that come with it.
//   P paragraph, S paragraph going on, L I J D lines of poetry, E empty line, C c words of Christ, A a words added by the
//   translators, h heading, u small line over a psalm, w who speaks, l letter of a psalm, n footnote, x cross-references

const HIDDEN_MARK = /\u0001([A-Za-z])([A-Za-z0-9%]*)\u0002/g;
const hide = (k, t = "") => `\u0001${k}${encodeURIComponent(t.replace(/\p{Cs}/gu, "").replace(/\s+/g, " ").trim().slice(0, 3000)).replace(/[^A-Za-z0-9%]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}\u0002`;
const shown = (t) => { try { return decodeURIComponent(t || ""); } catch { return ""; } }; // a file could have such a sign of its own
const unhide = (t) => t.replace(HIDDEN_MARK, "");

// What the marks of USFM mean. USFX and USX use the same names. "-" is left out with all that is in it.
const PAGE_MARKS = [
  [/^(?:p|pmo?|pmc|pmr|po|pr|cls|pi\d?|pc|ph\d?|lh|lf|tr)$/, "P"], [/^(?:m|mi|nb)$/, "S"], [/^(?:q|q1|qc|qm1?|lim?1?)$/, "L"], [/^(?:qm?|lim?)2$/, "I"], [/^(?:qm?|lim?)[3-5]$/, "J"], [/^qr$/, "D"], [/^b$/, "E"],
  [/^m?s\d?$/, "h"], [/^(?:d|qd)$/, "u"], [/^sp$/, "w"], [/^qa$/, "l"], [/^(?:f|fe|ef)$/, "n"], [/^(?:x|ex)$/, "x"], [/^wj$/, "C"], [/^add$/, "A"],
  [/^(?:id|ide|h\d?|toc\w*|mte?\d?|mr|sr|r|rq|i(?:mte?\d?|mi|mq|m|s\d?|pi|pq|pr|p|q\d?|b|li\d?|ot|or|o\d?|ex|e)|rem|cl|cp|cd|ca|va|vp|sts|usfm|restore|fig|pro|cat|periph|languageCode)$/, "-"],
];
const SAID_MARK = new Map(), pageMark = (m) => { if (!SAID_MARK.has(m)) { if (SAID_MARK.size > 500) SAID_MARK.clear(); SAID_MARK.set(m, PAGE_MARKS.find(([re]) => re.test(m))?.[1] || ""); } return SAID_MARK.get(m); };
const ITALIC_NOTE = /^(?:fqa?|fk|k|it|em|tl|bdit)$/, NOT_IN_NOTE = /^(?:fr|xo|xop|fm|fig|va|vp|label)$/;
// "ROM 5:8", "Rom.5.8-Rom.5.9" and "45;5;8" as "Romans 5:8–9".
const saidRef = (s) => { const m = /^\W*(\w+)[\s.;:]+(\d+)(?:[\s.;:]+(\d+)(?:\s*[-–]\s*(?:\w+[ .]\d+[:.])?(\d+))?)?/.exec(s || ""), b = m ? anyBook(m[1]) : -1; return b < 0 ? "" : `${bookName(b)} ${m[2]}${m[3] ? `:${m[3]}${+m[4] > +m[3] ? `-${m[4]}` : ""}` : ""}`; };

// ------------------------------------------------------------ out of USFM

const usfmWords = (t) => unhide(t).replace(/\|[^\\]{0,400}(?=\\\+?\w+\*)/g, "").replace(/\\\+?[a-z]+\d*(?:\*|\s?)/g, "");
function usfmNote(t) {
  let out = "";
  for (const [, m, shut, words] of ` \\ft ${t.replace(/^\s*(?:[+\-*†‡]|\w)\s+(?=\\)/, "")}`.matchAll(/\\\+?([a-z]+)\d*(?:(\*)|\s?)([^\\]*)/g)) { const w = words.replace(/\|.*$/, "").replace(/\*/g, ""); if (shut) out += w; else if (NOT_IN_NOTE.test(m) || m === "fv") out += m === "fv" ? w : ""; else out += ITALIC_NOTE.test(m) && w.trim() ? `${/^\s*/.exec(w)[0]}*${w.trim()}*${/\s*$/.exec(w)[0]}` : w; }
  return out.replace(/\s+/g, " ").trim();
}
// USFM with its marks hidden: only \c and \v are left in it.
const usfmPage = (t) => t.replace(/\\(f|fe|ef|x|ex)\b\s([\s\S]*?)\\\1\*/g, (_, m, x) => hide(pageMark(m), usfmNote(x)))
  .replace(/\\(fig|va|vp|ca|rq|pro)\b\s[\s\S]*?\\\1\*/g, "")
  .replace(/^[ \t]*\\([a-z]+\d?)\b(?!\*)[ \t]*(.*)$/gm, (l, m, x) => { const k = pageMark(m); return k === "-" ? "" : k && "huwl".includes(k) ? hide(k, usfmWords(x)) : l; })
  .replace(/\|[^\\]{0,400}(?=\\\+?w\*)/g, "")
  .replace(/\\\+?(?!c\b|v\b)([a-z]+\d*)(?:(\*)|\s?)/g, (_, m, shut) => { const k = pageMark(m); return k === "C" || k === "A" ? hide(shut ? k.toLowerCase() : k) : k && !shut && "PSLIJDE".includes(k) ? ` ${hide(k)}` : ""; });

// ------------------------------------------------------------ out of XML: USX, USFX, OSIS and Zefania

// The name an element would have in USFM.
function usfmName(x, kind) {
  const k = x.localName, is = (n) => x.getAttribute(n) || "";
  if (kind === "html") return [...x.classList].find((y) => pageMark(y)) || ({ I: "it", EM: "it" }[x.tagName] ?? "");
  if (kind === "usx") return k === "para" || k === "char" || k === "note" ? is("style") : k === "row" ? "tr" : k === "book" || k === "figure" ? "id" : k;
  if (kind === "usfx") return k === "p" ? is("sfm") || is("style") || "p" : /^(?:q|s|ms|toc|mt)$/.test(k) ? `${k}${is("level")}` : k;
  if (kind === "zefania") return { NOTE: "f", XREF: "x", CAPTION: "s", BR: is("art") === "x-p" ? "p" : "", REMARK: "rem", PROLOG: "rem" }[k] ?? "";
  const t = is("type");
  switch (k) {
    case "title": return /^(?:main|chapter|x-chapter|runningHead)$/.test(t) ? "mt" : t === "psalm" || (is("canonical") === "true" && t !== "sub") ? "d" : t === "acrostic" ? "qa" : /^(?:parallel|scope)$/.test(t) ? "r" : "s";
    case "p": return "p"; case "l": return `q${Math.min(+is("level") || 1, 3)}`; case "lg": return "b"; case "note": return /cross|xref/i.test(t) ? "x" : "f";
    case "q": return /^jesus$/i.test(is("who")) ? "wj" : ""; case "transChange": return t === "added" ? "add" : ""; case "speaker": return "sp";
    case "milestone": case "lb": case "div": return /(?:^|-)(?:extra-)?p(?:aragraph)?$/.test(t) ? "p" : ""; case "header": case "rdg": case "figure": case "titlePage": return "rem"; default: return "";
  }
}
const noteName = (x, kind) => (kind === "html" ? [...x.classList].find((y) => NOT_IN_NOTE.test(y) || ITALIC_NOTE.test(y)) || usfmName(x, kind) : kind === "osis" ? (/^(?:catchWord|foreign)$/.test(x.localName) || x.getAttribute("type") === "italic" ? "it" : x.localName === "reference" && /annotateRef|source/.test(x.getAttribute("type") || "") ? "xo" : "") : usfmName(x, kind));
function xmlNote(x, kind) {
  let out = ""; const go = (n) => { for (const y of n.childNodes) if (y.nodeType === 3) out += y.data.replace(/\*/g, ""); else if (y.nodeType === 1) { const m = noteName(y, kind), w = y.textContent; if (NOT_IN_NOTE.test(m)) continue; if (ITALIC_NOTE.test(m) && w.trim()) out += `${/^\s*/.exec(w)[0]}*${w.trim().replace(/\*/g, "")}*${/\s*$/.exec(w)[0]}`; else go(y); } }; go(x);
  return out.replace(/\s+/g, " ").trim();
}
const xmlRefs = (x, kind) => { const l = [x, ...x.getElementsByTagName("*")].map((y) => saidRef(y.getAttribute("osisRef") || y.getAttribute("tgt") || y.getAttribute("loc") || y.getAttribute("mscope"))).filter(Boolean); return l.length ? [...new Set(l)].join("; ") : xmlNote(x, kind); };
// Walks through a Bible once and hands each verse on, with its marks in it.
function xmlPage(doc, kind, put) {
  let b = -1, c = 0, v = 0, said = "", before = ""; const open = new Map();
  const end = () => { if (v && said) put(b, c, v, said); said = ""; v = 0; }, begin = (n) => { end(); v = n; said = before; before = ""; }, mark = (t) => { if (v) said += t; else before += t; }, space = () => { if (v) said += " "; };
  const at = (id) => { const m = /^(\w+)\.(\d+)(?:\.(\d+))?/.exec(id || ""); return m && [anyBook(m[1]), +m[2], +m[3] || 0]; };
  const go = (n) => {
    for (const x of n.childNodes) {
      if (x.nodeType === 3) { if (v) said += x.data; continue; }
      if (x.nodeType !== 1) continue;
      const k = x.localName, is = (a) => x.getAttribute(a) || "";
      if (k === "book" || k === "BIBLEBOOK") { end(); before = ""; b = kind === "usx" ? anyBook(is("code")) : kind === "usfx" ? USFM[is("id").toUpperCase()] ?? -1 : anyBook(+is("bnumber") || is("bname")); c = 0; if (kind !== "usx") { go(x); end(); } continue; }
      if (k === "c" || k === "chapter" || k === "CHAPTER") { if (is("eid") || is("eID")) { end(); continue; } end(); if (kind === "osis") { const p = at(is("osisID") || is("sID")); if (p) [b, c] = p; } else c = parseInt(is("id") || is("number") || is("cnumber")) || c; go(x); if (x.childNodes.length) end(); continue; }
      if (k === "v" || k === "verse" || k === "VERS") {
        if (is("eid") || is("eID")) { end(); continue; }
        const p = kind === "osis" ? at(is("osisID") || is("sID")) : [b, c, parseInt(is("id") || is("number") || is("vnumber")) || 0]; if (!p) { go(x); continue; }
        end(); [b, c] = p; begin(p[2]); if (x.childNodes.length) { go(x); end(); } continue;
      }
      if (k === "ve") { end(); continue; }
      if (is("eID")) { const shut = open.get(is("eID")); if (shut) mark(shut); open.delete(is("eID")); continue; }
      const m = usfmName(x, kind), mean = pageMark(m);
      if (mean === "-") continue;
      if (mean === "n") { const t = xmlNote(x, kind); if (t && !/^KJV:/.test(t)) mark(hide("n", t)); } else if (mean === "x") { const t = xmlRefs(x, kind); if (t) mark(hide("x", t)); }
      else if (mean && "huwl".includes(mean)) { if (x.textContent.trim()) mark(hide(mean, x.textContent)); }
      else if (mean === "C" || mean === "A") { mark(hide(mean)); if (is("sID")) open.set(is("sID"), hide(mean.toLowerCase())); else { go(x); mark(hide(mean.toLowerCase())); } }
      else if (mean) { mark(` ${hide(mean)}`); go(x); space(); }
      else { if (/^(?:cell|table|tc|milestone|lb|BR)$/.test(k)) space(); go(x); }
    }
  };
  go(doc); end();
}

// ------------------------------------------------------------ out of theWord's lines

const theWordPage = (l) => l.replace(/<TS\d?>(.*?)<Ts>/g, (_, t) => hide("h", t.replace(/<[^>]+>/g, ""))).replace(/<RF[^>]*>(.*?)<Rf>/g, (_, t) => hide("n", t.replace(/<[^>]+>/g, ""))).replace(/<RX ([^>]+)>/g, (_, t) => { const r = saidRef(t); return r ? hide("x", r) : ""; }).replace(/<W[GHT][^>]*>/g, "").replace(/<CM>/g, hide("P")).replace(/<PI?1?>|<CI>/g, hide("L")).replace(/<PI?2>/g, hide("I")).replace(/<F([RI])>/g, (_, x) => hide(x === "R" ? "C" : "A")).replace(/<F([ri])>/g, (_, x) => hide(x === "r" ? "c" : "a"));

// ------------------------------------------------------------ out of notes

const NOTE_LINK = /<sup[^>]*>\s*(!?\[\[[^\]]+\]\]|\[[^\]]*\]\(#?[^)\s]*\))\s*<\/sup>|\[\[([^\]|#]*)#([^\]|]+)(?:\|([^\]]*))?\]\]|\[([^\]]{1,4})\]\(#([^)\s]+)\)/g;
const isNoteLink = (name, spot) => /^\^?(?:f|fn|fnt?|foot(?:note)?s?|notes?|n)[\s._-]*[\da-z]{1,3}(?:[-.]\d+)?$/i.test(spot) || (/\b(?:foot)?notes?\b/i.test(name) && /\d|^\^?[a-z*†‡]$/i.test(spot));
// The parts of a note by their heading, or by the ^name at their end.
function noteSpots(text) {
  const out = new Map(); let key = "", l = []; const end = () => { if (key && !out.has(key)) out.set(key, l.join("\n").replace(/\n—\s*Verse[\s\S]*$/i, "").trim()); l = []; };
  for (const x of text.split(/\r?\n/)) { const m = /^#{1,6}\s+(.*\S)\s*$/.exec(x), at = /^(.*\S)\s+\^([\w-]+)\s*$/.exec(x); if (m) { end(); key = m[1].toLowerCase(); } else { l.push(x); if (at && !out.has(`^${at[2].toLowerCase()}`)) out.set(`^${at[2].toLowerCase()}`, at[1].replace(/^\W*\w{1,3}[.):]\s+/, "")); } }
  end(); return out;
}
const noteWords = (t) => t.replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/<[^>]+>/g, "").replace(/\*\*|__/g, "").replace(/(^|\s)_([^_\n]+)_(?=\W|$)/g, "$1*$2*").replace(/↩︎?|&nbsp;/g, " ").trim();
// Footnotes stand in Obsidian as [^1], or as a link to where the note is written, in the same note or in one of its own.
async function notesPage(text, open) {
  text = evenLinks(text.replace(/\r/g, "")); const said = new Map();
  text = text.replace(/^\[\^([^\]]+)\]:[ \t]*(.*(?:\n(?: {2,}|\t).*)*)\n?/gm, (_, id, t) => { said.set(id, noteWords(t)); return ""; });
  if (said.size) text = text.replace(/(?:<sup[^>]*>\s*)?\[\^([^\]]+)\](?:\s*<\/sup>)?/g, (all, id) => (said.get(id) ? hide("n", said.get(id)) : ""));
  const found = [];
  for (const m of text.matchAll(NOTE_LINK)) {
    const [, name = "", spot, word, word2, spot2] = m[1] ? /\[\[([^\]|#]*)#([^\]|]+)(?:\|([^\]]*))?\]\]|\[([^\]]*)\]\(#([^)\s]+)\)/.exec(m[1]) || [] : m.slice(1), s = (spot || spot2 || "").trim();
    if (s && isNoteLink(name, s)) found.push({ at: m.index, end: m.index + m[0].length, name: name.trim(), spot: s.toLowerCase(), word: (word || word2 || "").trim() });
  }
  if (!found.length) return text;
  let out = "", at = 0, here = null;
  for (const x of found) {
    const spots = x.name ? await open(x.name) : (here ??= noteSpots(text)), t = spots?.get(x.spot) || spots?.get(x.spot.replace(/^\^/, ""));
    out += text.slice(at, x.at) + (/^\W*(?:\p{L}|\d{1,3})?\W*$/u.test(x.word) ? "" : x.word) + (t ? hide("n", noteWords(t)) : ""); at = x.end; // the link can stand on a word of the verse
  }
  return out + text.slice(at);
}
const END_OF_VERSES = /^#{1,6}[ \t]+(?:(?:foot|end|my |study )?notes?|(?:cross.?)?references?|commentary|comments?|related|links?|see also|tags|questions?|reflections?)(?:[ \t]+(?:for|on|to|from)\b.*)?[ \t]*:?[ \t]*$[\s\S]*/im;
// Where a link in a list of cross-references leads: ![[Romans 5#8]], [[Rom-05#v8|Rom 5:8]].
function linkedRef(link) { const [to, word = ""] = link.split("|"), [path, spot = ""] = to.split("#"), x = chapterName(`${path}.md`), v = /^\^?v?(\d{1,3})(?:\s*[-–]\s*v?(\d{1,3}))?$/i.exec(spot.trim()); return x?.chapter ? `${bookName(x.book)} ${x.chapter}${v ? `:${v[1]}${v[2] ? `-${v[2]}` : ""}` : ""}` : parseRef(word.trim()) ? word.trim() : ""; }
// The words of one verse as they stand in a note, with what is over, under and in them as marks.
function versePage(t, first = false) {
  t = t.replace(END_OF_VERSES, "");
  // A quote with nothing but links to passages belongs to the verse as its cross-references: "> 2 **4**", then "> ![[Romans 5#8]]".
  const refs = new Map(); let mark = "", lines = t.split("\n");
  if (/^\s*>.*\[\[/m.test(t)) lines = lines.filter((l) => {
    const q = /^\s*>\s?(.*)$/.exec(l); if (!q) { mark = ""; return true; }
    const lab = /^(\S{1,3})\s+\*\*\d{1,3}\*\*\s*$/.exec(q[1].trim()); if (lab) { mark = lab[1]; return false; }
    const links = [...q[1].matchAll(/!?\[\[([^\]]+)\]\]/g)].map((m) => linkedRef(m[1])).filter(Boolean); if (!links.length || /\p{L}{2}/u.test(q[1].replace(/!?\[\[[^\]]+\]\]/g, "").replace(/\bsee\b|\bcf\b/gi, ""))) return true;
    if (!refs.has(mark)) refs.set(mark, []); refs.get(mark).push(...links); return false;
  });
  t = lines.join("\n");
  for (const [m, l] of refs) { const x = hide("x", l.join("; ")), at = m && t.indexOf(`<sup>${m}</sup>`); if (m && at >= 0) t = `${t.slice(0, at)}${x}${t.slice(at + m.length + 11)}`; else t = first ? t : `${t.trimEnd()}${x}`; }
  t = t.replace(/^[ \t]*<i(?: class="[\w-]*")?>([^<\n]+)<\/i>[ \t]*$/gm, (_, x) => hide("u", x)).replace(/<i class="speaker">(.*?)<\/i>/g, (_, x) => hide("u", x))
    .replace(/^(#{1,6})[ \t]+(.*\S)[ \t]*$/gm, (_, n, x) => { const w = justWords(unhide(x)); return (first && n === "#") || !/\p{L}/u.test(w) || /\[\[|\]\(/.test(x) || w.length > 160 || chapterName(`${w}.md`) || /^(?:chapter|psalm|kapitel|cap[ií]tulo)?\W*\d*$/i.test(w) || (first && bookIn(w) >= 0) ? "" : hide("h", w); })
    .replace(/\n[ \t]*\n(?:[ \t]*\n)*/g, `\n${hide("P")}\n`);
  return justWords(t);
}

// ------------------------------------------------------------ the marks come out again

// Takes the marks out of the words. Gives what they said for each chapter, in the form of layout/kjv.json, with the
// footnotes and the cross-references beside it: { "43.3": [marks, headings, notes, references] }.
function takeMarks(books) {
  const page = { paras: false }; let paras = 0, verses = 0;
  books.forEach((B, b) => {
    let carry = [];
    B?.forEach((C, c) => {
      const marks = [], heads = {}, notes = {}, refs = {}; let red = false;
      for (let v = 0; v < (C?.length || 0); v++) {
        const t = C[v]; if (!t) continue; verses++;
        if (!carry.length && !t.includes("\u0001")) continue;
        let out = "", n = 0, at = 0, evs = carry; carry = [];
        const say = (s) => { for (const ch of s) if (/\s/.test(ch)) { if (out && !out.endsWith(" ")) out += " "; } else { out += ch; n++; } };
        for (const m of t.matchAll(HIDDEN_MARK)) { say(t.slice(at, m.index)); evs.push({ n, k: m[1], t: shown(m[2]) }); at = m.index + m[0].length; }
        say(t.slice(at)); out = out.trimEnd();
        // What opens at the end of a verse belongs to the next one.
        if (!n) { carry = evs.filter((e) => "PSLIJDEhuwlC".includes(e.k)); C[v] = ""; verses--; continue; }
        while (evs.length && evs[evs.length - 1].n === n && "PSLIJDEhuwlCA".includes(evs[evs.length - 1].k)) carry.unshift({ ...evs.pop(), n: 0 });
        C[v] = out; let new_ = false;
        for (const e of evs) {
          if ("huwl".includes(e.k)) (heads[v + 1] ??= []).push([e.n, { h: "head", w: "who", l: e.n ? "sub" : "letter" }[e.k] || "sub", e.t]);
          else if (e.k === "n") (notes[v + 1] ??= []).push([e.n, e.t]);
          else if (e.k === "x") (refs[v + 1] ??= []).push([e.n, e.t]);
          else { marks.push(`${v + 1}:${e.n}${e.k}`); if (e.k === "C" || e.k === "c") red = e.k === "C"; if ((e.k === "P" || e.k === "S") && v) new_ = true; }
        }
        if (new_) paras++;
      }
      if (red) carry.push({ n: 0, k: "C", t: "" }); // his words run on into the next chapter
      const all = [marks.join(" "), heads, notes, refs]; while (all.length > 1 && !Object.keys(all[all.length - 1]).length) all.pop();
      if (all.length > 1 || all[0]) page[`${b + 1}.${c + 1}`] = all;
    });
  });
  // A new paragraph at nearly every verse, or at none, only says how the file was written.
  page.paras = paras > verses * 0.02 && paras < verses * 0.7;
  if (!page.paras) for (const [k, x] of Object.entries(page)) if (k !== "paras") { x[0] = x[0].replace(/\d+:\d+[PSE] ?/g, "").trim(); if (!x[0] && x.length === 1) delete page[k]; }
  return page;
}

// ------------------------------------------------------------ onto the page

// The passages a line names, "Rom 5:8, 10; 8:32; 1 John 4:9–10".
function refsIn(text) {
  const out = [], add = (book, c, v, to) => { if (c >= 1 && c <= BOOKS[book][2] && out.length < 60) for (let i = v || 1; i <= Math.min(Math.max(to || 0, v || 1), (v || 1) + 30); i++) out.push({ book, chapter: c, verse: i }); }, at = [];
  walk(text, null, (r) => at.push(r));
  at.forEach((r, i) => {
    add(r.book, r.c, r.v, r.to); let c = r.c; const next = at[i + 1], between = text.slice(r.end, next?.at ?? text.length).replace(next && /^[1-3]/.test(bookName(next.book)) ? /[1-3]\s*$/ : /$/, "");
    for (const m of between.matchAll(/[;,]\s*(?:(\d{1,3})\s?[:.]\s?)?(\d{1,3})(?:\s?[-–]\s?(\d{1,3}))?(?![\d:.]*\d)/g)) if (m[2]) { if (m[1]) c = +m[1]; r.v ? add(r.book, c, +m[2], +m[3]) : add(r.book, +m[2]); }
  });
  return out;
}
// The words of a chapter with what stands beside them, as the page is set from it.
function setPage(text, marks, heads = {}, feet = {}, refs = {}) {
  const events = new Map(), notes = new Map(), put = (v, e) => { if (!events.has(v)) events.set(v, []); events.get(v).push(e); };
  for (const [v, l] of Object.entries(heads)) for (const [n, kind, t] of l) if (n) put(+v, { n, k: kind, val: t });
  for (const m of marks.matchAll(/(\d+):(\d+)(\w)/g)) put(+m[1], { n: +m[2], k: m[3] });
  const verses = text.flatMap((t, i) => {
    if (!t) return []; const v = i + 1, x = { v, text: t, marks: [], xrefs: [], heads: (heads[v] || []).filter((y) => !y[0]).map(([, kind, w]) => ({ kind, text: w })) }, foot = (n, w) => { const val = `${v}.${x.marks.length}`; notes.set(val, w); x.marks.push({ n, kind: "n", val }); };
    for (const [n, w] of feet[v] || []) foot(n, w);
    for (const [n, w] of refs[v] || []) { const l = refsIn(w); if (!l.length) { foot(n, w); continue; } const val = `x${v}.${x.marks.length}`; x.marks.push({ n, kind: "x", val }); x.xrefs.push(...l.map((r) => ({ mark: val, ...r }))); }
    return [x];
  });
  return { verses, events, notes };
}
Object.assign(Library.prototype, {
  ownBible(id) { return (this.plugin.data.myBibles || []).find((x) => x.id === id); },
  keepsPage(id) {
    return !!this.ownBible(id);
  },
  pageFor(id, b, c) {
    return this.setting(id, b, c);
  },
  // Beside the text: where things are on the page of this Bible.
  pageOf(id) { const m = (this._set ??= new Map()); if (!m.has(id)) m.set(id, this.app.vault.adapter.read(this.asset(`layout/${id}.json`)).then(JSON.parse).catch(() => ({}))); return m.get(id); },
  async keepPage(id, page) {
    const { adapter } = this.app.vault, file = this.asset(`layout/${id}.json`); this._set?.delete(id);
    if (page && Object.keys(page).length > 1) { if (!(await adapter.exists(this.asset("layout")))) await adapter.mkdir(this.asset("layout")); await adapter.write(file, JSON.stringify(page)); } else if (await adapter.exists(file)) await adapter.remove(file);
  },
  // Where a Bible says nothing about its paragraphs, a new one begins at the verses where it does in one that comes with them.
  async lentParas(b, c) {
    for (const id of ["bsb", "kjv", "asv"]) if (HOME.file === id || BIBLE.has(id)) { const x = (await this.pageOf(id))[`${b + 1}.${c}`]; if (x) return [...x[0].matchAll(/(\d+):0[PG]/g)].map((m) => `${m[1]}:0P`).join(" "); }
    return "";
  },
  async setting(id, b, c) {
    const file = id === "prime" ? HOME.file : id, own = this.ownBible(id);
    if (!SET.has(file) && (!own || ["el", "he", "ar"].includes(own.lang))) return null; // a Greek or Hebrew one stands verse by verse, with its words to click
    const [all, books] = await Promise.all([this.pageOf(file), this.bible(id)]), text = books[b]?.[c - 1] || [], had = all[`${b + 1}.${c}`];
    if (own ? !text.some(Boolean) : !had) return null;
    const [said, heads = {}, feet = {}, refs = {}] = had || [""], marks = own && !all.paras ? `${await this.lentParas(b, c)} ${said}` : said;
    const page = setPage(text, marks, heads, feet, refs); if (text.joined) for (const x of page.verses) x.to = together(text, x.v)[1];
    return page;
  },
});
const chapterPage = (text) => { const books = [[chapterVerses(text)]], page = takeMarks(books); return { text: books[0][0], page: page["1.1"], paras: page.paras }; };
Object.assign(module.exports.test, { takeMarks, refsIn, notesPage, chapterPage });
