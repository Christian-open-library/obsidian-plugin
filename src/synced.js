// ------------------------------------------------------------ one vault on two computers
// Both keep the settings in one file, and a sync tool passes it on late, or twice. So a file from elsewhere never takes
// a highlight away only because it doesn't have it: what each side has is kept, and what was taken away is written down.

const HERE_ONLY = ["layout", "last", "gone", "fresh"]; // the open pages belong to each computer. A phone also keeps the size of its letters and the like: staysHere in touch.js
const inOrder = (x) => (Array.isArray(x) ? x.map(inOrder) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, inOrder(x[k])])) : x);
const asText = (x) => JSON.stringify(inOrder(x)) ?? "";
const ONE_EACH = ["marks", "opened", "left"], LISTS = ["wordMarks", "bookMarks"], HEAPS = ["pins", "leftOut", "folders"], PIECES = [...ONE_EACH, ...LISTS, ...HEAPS];
// Everything that comes and goes by itself, each under a name of its own.
function piecesOf(d) {
  const out = new Map();
  for (const k of ONE_EACH) for (const [x, v] of Object.entries(d[k] || {})) out.set(JSON.stringify([k, x]), v);
  for (const k of LISTS) for (const [x, l] of Object.entries(d[k] || {})) for (const v of Array.isArray(l) ? l : []) out.set(JSON.stringify([k, x, v]), v);
  for (const k of HEAPS) for (const v of Array.isArray(d[k]) ? d[k] : []) out.set(JSON.stringify([k, v]), v);
  return out;
}
// What is news for the other computer. In which order a list stands is none.
const toTell = (d) => asText([Object.fromEntries(Object.entries(d).filter(([k]) => !HERE_ONLY.includes(k) && !staysHere(k) && !PIECES.includes(k))), [...piecesOf(d)].sort((a, b) => (a[0] < b[0] ? -1 : 1))]);
function putPieces(d, pieces) {
  for (const k of ONE_EACH) if (d[k]) d[k] = {};
  for (const k of LISTS) if (d[k]) d[k] = {};
  for (const k of HEAPS) if (Array.isArray(d[k])) d[k] = [];
  for (const [name, v] of pieces) {
    const [k, x] = JSON.parse(name);
    if (ONE_EACH.includes(k)) (d[k] ??= {})[x] = v; else if (LISTS.includes(k)) ((d[k] ??= {})[x] ??= []).push(v); else (Array.isArray(d[k]) ? d[k] : (d[k] = [])).push(v);
  }
}
// What went away since the last save is written down with its time, and also that it came back.
function noteGone(d, saved, now = Date.now()) {
  const was = piecesOf(saved || {}), is = piecesOf(d), gone = { ...d.gone }, later = (k) => Math.max(now, (gone[k]?.[0] || 0) + 1); // after what it answers, also when the other clock is ahead
  for (const k of was.keys()) if (!is.has(k)) gone[k] = [later(k), 0];
  for (const k of is.keys()) if (gone[k] && !gone[k][1]) gone[k] = [later(k), 1];
  const l = Object.entries(gone).filter(([, x]) => Array.isArray(x) && now - x[0] < 180 * 864e5).sort((a, b) => b[1][0] - a[1][0]).slice(0, 4000);
  if (l.length) d.gone = Object.fromEntries(l); else delete d.gone;
}
// d: what is here. saved: what was here at the last save. theirs: the file that came. True if something changed that can be
// seen on the open pages. How often a book was opened and where the reader stopped are taken over without drawing anew.
const toShow = (d) => toTell({ ...d, opened: null, left: null });
// What both changed is joined part by part; where one part is left that both changed, what is here stands.
const isMap = (x) => !!x && typeof x === "object" && !Array.isArray(x), partsByName = (l) => (Array.isArray(l) ? Object.fromEntries(l.map((x) => (typeof x === "string" ? [x, x] : [x?.key || x?.id, x]))) : l);
function threeWay(mine, was, theirs) {
  if (asText(mine) === asText(was) && !(isMap(mine) && isMap(theirs))) return theirs;
  if (!isMap(mine) || !isMap(theirs)) return mine;
  const w = isMap(was) ? was : {}, out = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) { const v = threeWay(mine[k], w[k], theirs[k]); if (v !== undefined) out[k] = v; }
  return out;
}
// data.fresh: a plugin that started without a settings file, in its first session. A phone can open a vault before the
// settings have reached it. What it came up with by itself gives way to what the other had; highlights and the like are joined.
function joinSettings(d, saved, theirs) {
  const before = toShow(d), same = (a, b) => asText(a) === asText(b), mineNew = !!d.fresh && !theirs.fresh, theirsNew = !!theirs.fresh && !d.fresh;
  noteGone(d, saved);
  const a = piecesOf(d), b = piecesOf(saved || {}), t = piecesOf(theirs), gone = { ...d.gone }, all = new Map();
  for (const [k, x] of Object.entries(theirs.gone || {})) if (Array.isArray(x) && !(gone[k]?.[0] >= x[0])) gone[k] = x;
  for (const k of new Set([...a.keys(), ...t.keys()])) if (!gone[k] || gone[k][1]) all.set(k, !t.has(k) ? a.get(k) : !a.has(k) || same(a.get(k), b.get(k)) ? t.get(k) : a.get(k));
  putPieces(d, all);
  if (Object.keys(gone).length) d.gone = gone;
  for (const k of Object.keys(theirs)) {
    if (PIECES.includes(k) || HERE_ONLY.includes(k) || staysHere(k) || theirsNew) continue;
    if (mineNew) d[k] = theirs[k];
    else if (["myBibles", "notBibles"].includes(k) && Array.isArray(d[k]) && Array.isArray(theirs[k])) d[k] = Object.values(threeWay(partsByName(d[k]), partsByName(saved?.[k]), partsByName(theirs[k])));
    else d[k] = threeWay(d[k], saved?.[k], theirs[k]);
  }
  if (mineNew) delete d.fresh;
  return toShow(d) !== before;
}
Object.assign(module.exports.test ??= {}, { joinSettings, noteGone, toTell, threeWay });
