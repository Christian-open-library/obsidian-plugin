// ---------------------------------------------------------------- PDFs already in the vault
// The words of each PDF are taken out once, a page at a time in the background, and kept in the plugin's own folder.
// From then on it is searched, cited by verse and opened here like any other book. The PDF itself is never changed.

const PDF = /\.pdf$/i, PDF_MOST = 2e8;
// Page by page to paragraphs, without the running heads and page numbers.
function pdfPages(pages) {
  const bare = (t) => t.replace(/[\divxlc]+\b/gi, "").replace(/\W+/g, "").toLowerCase(), seen = new Map(), edge = (p) => (p.some((l) => l.edge !== undefined) ? p.filter((l) => l.edge) : [...p.slice(0, 2), ...p.slice(-2)]);
  for (const p of pages) for (const k of new Set(edge(p).map((l) => bare(l.text)))) seen.set(k, (seen.get(k) || 0) + 1);
  const often = Math.max(3, pages.length * 0.12), out = [], body = usualSize(pages.flat().map((l) => [l.size, l.text.length]));
  pages.forEach((p, i) => {
    const ends = new Set(edge(p)), lines = p.filter((l) => l.text.trim() && !(ends.has(l) && (!bare(l.text) || seen.get(bare(l.text)) >= often)));
    const gaps = lines.slice(1).map((l, k) => Math.abs(lines[k].y - l.y)).filter((g) => g > 1).sort((a, b) => a - b), gap = gaps[gaps.length >> 1] || 12, side = [...lines.map((l) => l.x)].sort((a, b) => a - b)[lines.length >> 2] || 0;
    const paras = [];
    lines.forEach((l, k) => {
      const t = l.text.replace(/\s+/g, " ").trim(), was = lines[k - 1], now = paras[paras.length - 1], left = l.left ?? side;
      const fresh = was && !l.join && (l.left !== was.left || Math.abs(was.y - l.y) > Math.max(gap * 1.4, l.size * 1.35) || (l.x - left > 7 && l.x - left < 60 && was.x - left < 7) || Math.abs(was.size - l.size) > 1.6);
      if (!now || fresh) paras.push({ text: t, big: l.size > body * 1.18 }); else { now.big &&= l.size > body * 1.18; if (/\p{Ll}[-\u00ad\u2010]$/u.test(now.text) && /^\p{Ll}/u.test(t)) now.text = now.text.slice(0, -1) + t; else now.text += ` ${t}`; }
    });
    const text = paras.map((x) => { const t = x.text.replace(/([\\*_`<[\]~])/g, "\\$1").replace(/^([#>|])/, "\\$1").replace(/^(\d{1,3})([.)])(?= )/, "$1\\$2"); return x.big && x.text.length < 120 && /\p{L}/u.test(t) ? `**${t}**` : t; }).join("\n\n");
    if (text) out.push(`###### Page ${i + 1}\n\n${text}`);
  });
  return out.join("\n\n");
}
// The size of letter that most of the text has. pairs: [size, how many letters].
function usualSize(pairs) { let half = pairs.reduce((s, [, n]) => s + n, 0) / 2; for (const [size, n] of pairs.sort((a, b) => a[0] - b[0])) if ((half -= n) <= 0) return size; return 10; }

// The lines of one page in the order a person reads them. bits: { x, y, end, size, str }, as they stand in the file, which is
// often not that order: with two columns some files give the left and the right line in turn.
const RAISED = Object.fromEntries([..."0123456789abcdefghijklmnoprstuvwxyz"].map((c, i) => [c, [..."⁰¹²³⁴⁵⁶⁷⁸⁹ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ"][i]]));
function pdfLines(bits) {
  bits = bits.filter((x) => Number.isFinite(x.x + x.y + x.end)); for (const x of bits) x.size = Math.min(x.size || 0, 500); // some files have letters of no size at all, or of a mile
  raise(bits);
  const size = usualSize(bits.map((x) => [x.size, x.str.length])), rows = setRows(bits, size), white = whiteOf(rows, size), runs = runsOf(rows, white), split = gutter(runs, size, white), lines = split ? inColumns(runs, split, size, white) : flow(bits);
  if (split) { // what stands highest and lowest may be a running head or a page number
    const ys = []; for (const y of lines.map((l) => l.y).sort((a, b) => b - a)) if (!ys.length || ys[ys.length - 1] - y > size * 0.5) ys.push(y);
    for (const l of lines) l.edge = ys.length > 6 && (l.y > ys[1] - size * 0.4 || l.y < ys[ys.length - 2] + size * 0.4);
  }
  return lines;
}
// The small raised figure of a note belongs to the line it stands over.
function raise(bits) {
  const at = new Map(), key = (y) => Math.floor(y / 6);
  for (const x of bits) { const k = key(x.y); if (!at.has(k)) at.set(k, []); at.get(k).push(x); }
  for (const x of bits) {
    if (x.str.trim().length > 7) continue;
    let host = null;
    for (let k = key(x.y); k >= key(x.y - x.size * 2); k--) for (const o of at.get(k) || []) {
      const up = x.y - o.y; if (o === x || x.size > o.size * 0.85 || up < o.size * 0.12 || up > o.size * 0.75) continue;
      if ((x.x > o.end - o.size * 0.5 && x.x < o.end + o.size * 0.6) || (o.x > x.end - o.size * 0.3 && o.x < x.end + o.size * 0.6)) { if (!host || o.size > host.size) host = o; }
    }
    if (host) x.host = host;
  }
  for (const x of bits) if (x.host) { x.y = x.host.y; x.size = x.host.size; x.raised = true; if (!/^(?:st|nd|rd|th)$/i.test(x.str.trim())) x.str = [...x.str].map((c) => RAISED[c] || c).join(""); delete x.host; }
}
// Bits on one line set together.
function flow(bits) {
  const lines = []; let now = null;
  for (const x of bits) {
    if (now && Math.abs(now.y - x.y) < Math.max(3, x.size * 0.45) && x.x > now.end - x.size * 2) { now.text += (x.x - now.end > x.size * (x.raised ? 0.3 : 0.12) && !/\s$/.test(now.text) ? " " : "") + x.str; now.end = Math.max(now.end, x.end); } else lines.push(now = { y: x.y, x: x.x, size: x.size, text: x.str, end: x.end });
  }
  return lines;
}
// Bits line under line, each line from left to right.
function setRows(bits, size) { const rows = []; for (const x of [...bits].sort((a, b) => b.y - a.y)) { const o = rows[rows.length - 1]; if (o && o.y - x.y < size * 0.4) o.xs.push(x); else rows.push({ y: x.y, xs: [x] }); } for (const r of rows) r.xs.sort((a, b) => a.x - b.x); return rows; }
// How wide the white has to be to part a line: more than there is between its words, where they come one by one.
function whiteOf(rows, size) { const gaps = rows.flatMap(({ xs }) => xs.slice(1).map((x, i) => x.x - xs[i].end)).filter((g) => g > 0.5).sort((a, b) => a - b); return Math.max(size * 0.7, gaps.length > rows.length * 3 ? gaps[gaps.length >> 1] * 1.6 : 0); }
// Pieces of lines with no wide white in them.
function runsOf(rows, white) {
  const out = [];
  for (const { y, xs } of rows) { let now = null; for (const x of xs) if (now && x.x - now.end < Math.max(white, Math.min(x.size, now.xs[now.xs.length - 1].size) * 0.45)) { now.end = Math.max(now.end, x.end); now.n += x.str.length; now.xs.push(x); } else out.push(now = { y, x: x.x, end: x.end, n: x.str.length, xs: [x] }); }
  return out;
}
// Where the white strip between two columns is, or nothing. Few lines cross it, and on both sides the lines are long.
function gutter(runs, size, wide) {
  if (runs.length < 10) return null;
  const L = Math.min(...runs.map((r) => r.x)), R = Math.max(...runs.map((r) => r.end)), W = R - L; if (W < size * 18) return null;
  const rows = (rs) => { const out = []; for (const r of rs) { const o = out[out.length - 1]; if (o && o.y - r.y < size * 0.4) { o.w += r.end - r.x; o.n += r.n; } else out.push({ y: r.y, w: r.end - r.x, n: r.n }); } return out; };
  const middle = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1] || 0;
  // What stands between two heights. Both lists go down the page, so each is walked through once.
  const between = (s) => { let j = 0; return (top, low) => { while (j < s.length && s[j].y >= top) j++; const a = j; while (j < s.length && s[j].y > low) j++; return s.slice(a, j); }; };
  let best = null;
  for (let x = L + W * 0.25, step = Math.max(size / 4, W / 1000); x < L + W * 0.75; x += step) { // never a step of nothing: letters can have no size
    const over = runs.filter((r) => r.x < x + wide && r.end > x).map((r) => r.y), left = rows(runs.filter((r) => r.end <= x)), right = rows(runs.filter((r) => r.x >= x + wide)), on = [[], []];
    if (Math.min(left.length, right.length) < 5) continue;
    let sum = 0; const walks = [left, right].map(between);
    for (let i = 0; i <= over.length; i++) {
      const top = i ? over[i - 1] : Infinity, low = i < over.length ? over[i] : -Infinity, sides = walks.map((f) => f(top, low)), n = Math.min(sides[0].length, sides[1].length);
      if (n >= 3) { sum += n; sides.forEach((s, k) => on[k].push(...s)); }
    }
    if (sum < 5 || [x - L, R - x - wide].some((w, k) => middle(on[k].map((r) => r.w)) < w * 0.5 || middle(on[k].map((r) => r.n)) < 12)) continue;
    if (!best || sum > best.sum) best = { sum, from: x, to: x }; else if (sum === best.sum && x - best.to < size / 3) best.to = x;
  }
  return best && [(best.from + best.to) / 2, (best.from + best.to) / 2 + wide];
}
// Lines that run over both columns part the page; between two of them the left column comes first. Notes at the foot of a column
// come after the text of both.
function inColumns(runs, [x0, x1], size, wide) {
  const full = runs.filter((r) => r.x < x1 && r.end > x0);
  for (const f of full) for (const r of runs) if (r.y === f.y && !full.includes(r) && Math.min(Math.abs(r.x - f.end), Math.abs(f.x - r.end)) < Math.max(wide * 2, f.xs[0].size > size * 1.18 ? f.xs[0].size * 1.5 : 0)) full.push(r); // the rest of such a line, set wide
  const ys = [...new Set(runs.map((r) => r.y))].sort((a, b) => b - a), alone = new Set(full.map((r) => r.y));
  // The head and the foot of the page, parted from the rest by more white than lines are, stand by themselves.
  for (const [a, b] of [[0, 1], [ys.length - 1, ys.length - 2]]) if (ys.length > 4 && Math.abs(ys[a] - ys[b]) > size * 1.8) alone.add(ys[a]);
  const lines = [], notes = [], cuts = [...alone].sort((a, b) => b - a), apart = (r) => alone.has(r.y) && (full.includes(r) || !full.some((f) => f.y === r.y)), rest = runs.filter((r) => !apart(r)), bitsOf = (rs) => rs.flatMap((r) => r.xs);
  const part = (rs, last) => {
    if (!rs.length) return;
    const inner = gutter(rs, size, wide), out = inner ? inColumns(rs, inner, size, wide) : flow(bitsOf(rs)), left = [...out.map((l) => l.x)].sort((a, b) => a - b)[out.length >> 2];
    if (!inner) for (const l of out) l.left = left;
    let k = out.length; if (last) while (k > 0 && out[k - 1].size < size * 0.93) k--;
    if (!k) k = out.length;
    const was = lines[lines.length - 1], first = out[0];
    if (was?.left !== undefined && first.left !== undefined && Math.abs(was.size - first.size) < 1 && first.x - first.left < size * 0.5 && !/[.!?:”"’')\]]\s*[⁰¹²³⁴-⁹]*\s*$/.test(was.text)) first.join = true;
    lines.push(...out.slice(0, k)); notes.push(...out.slice(k));
  };
  for (let i = 0; i <= cuts.length; i++) {
    const top = i ? cuts[i - 1] : Infinity, low = i < cuts.length ? cuts[i] : -Infinity, here = rest.filter((r) => r.y <= top && r.y > low), last = !rest.some((r) => r.y <= low);
    part(here.filter((r) => r.x < x0), last); part(here.filter((r) => r.x >= x0), last);
    if (i < cuts.length) lines.push(...flow(bitsOf(runs.filter((r) => r.y === cuts[i] && apart(r)))));
  }
  return [...lines, ...notes];
}

// Headings are often set in spread-out letters. They come as "T H E W O R D I N", one space after every letter, and where a word
// ends is lost. So the page is asked where each letter stands. Real single letters ("A B C") have a space typed between them.
const SPREAD = (t) => { const l = t.trim().split(/ +/); return l.length > 1 && l.every((x) => x.length < 3) && l.filter((x) => x.length > 1).length <= l.length / 4 && /\p{L}|\d ?[:.]/u.test(t) ? l.length : 0; };
const spreadOut = (bits) => bits.some((x, i) => SPREAD(x.str) > 3 || (i > 2 && [0, 1, 2, 3].every((k) => /^\p{L}$/u.test(bits[i - k].str.trim()) && Math.abs(bits[i - k].y - x.y) < 1)));
function closeUp(bits, letters) {
  // Spread wider still, each letter comes by itself.
  const one = (x) => x.str.trim().length < 3 || SPREAD(x.str), glued = [];
  for (const x of bits) { const o = glued[glued.length - 1]; if (o && one(o) && one(x) && Math.abs(o.y - x.y) < 1 && Math.abs(o.size - x.size) < 1 && x.x - o.end > x.size * 0.1 && x.x - o.end < x.size * 1.3) { o.str = `${o.str.trim()} ${x.str.trim()}`; o.end = x.end; } else glued.push({ ...x }); }
  bits = glued;
  const all = bits.filter((x) => SPREAD(x.str)), near = (a, b) => Math.abs(a.size - b.size) < 1 && Math.abs(a.y - b.y) < a.size * 4, sure = new Set(), done = new Set();
  const read = (x) => {
    const at = letters.filter((l) => Math.abs(l.y - x.y) < x.size * 0.1 && l.x > x.x - x.size * 0.1 && l.x < x.end + 0.1 && l.size > x.size * 0.5).sort((a, b) => a.x - b.x), own = at.filter((l) => !l.space), flat = (t) => t.normalize("NFKC").replace(/\s+/g, "");
    if (own.length < 2 || flat(own.map((l) => l.t).join("")) !== flat(x.str)) return null;
    const gaps = own.slice(1).map((l, i) => ({ w: l.x - own[i].end, typed: at.some((s) => s.space && s.x >= own[i].x && s.x < l.x) })), free = gaps.filter((g) => !g.typed).map((g) => g.w).sort((a, b) => a - b), apart = free[(free.length - 1) >> 1];
    if (free.length < gaps.length / 2 || apart < x.size * 0.05) return null;
    return { apart, str: own.map((l, i) => (i && (gaps[i - 1].typed || gaps[i - 1].w > apart + x.size * 0.12) ? " " : "") + l.t).join("").normalize("NFKC") };
  };
  for (const x of all) { x.way = read(x); if (x.way && SPREAD(x.str) > 3 && (x.str.match(/\p{L}/gu) || []).length > 3) sure.add(x); }
  for (const x of all) if (x.way && (sure.has(x) || [...sure].some((y) => near(x, y)))) done.add(x);
  for (const x of done) { x.str = x.way.str; x.apart = x.way.apart; }
  // The words of one such line are one piece, however wide it is set: no white between them parts a column.
  const out = []; for (const x of bits) delete x.way;
  for (const x of bits) {
    const was = done.has(x) && out.findLast((o) => o.apart && Math.abs(o.y - x.y) < 1 && Math.abs(o.size - x.size) < 1 && x.x >= o.end - 1 && x.x - o.end < o.apart * 2 + x.size * 0.6);
    if (was) { was.str += ` ${x.str}`; was.end = x.end; } else out.push(x);
  }
  return out;
}
// Where each letter of a page stands, by the orders it is drawn with. Only what moves text is followed.
function lettersOn({ fnArray, argsArray }, OPS) {
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]], ONE = [1, 0, 0, 1, 0, 0];
  const out = [], kept = []; let s = { m: ONE, size: 1, c: 0, w: 0, h: 1, lead: 0, rise: 0 }, line = ONE, at = 0;
  const move = (x, y) => { line = mul(line, [1, 0, 0, 1, x, y]); at = 0; };
  fnArray.forEach((fn, i) => {
    const a = argsArray[i] ? [...argsArray[i]] : [], nums = () => (a[0]?.length ? [...a[0]] : a);
    switch (fn) {
      case OPS.save: kept.push({ ...s }); break;
      case OPS.restore: s = kept.pop() || s; break;
      case OPS.transform: s.m = mul(s.m, nums()); break;
      case OPS.paintFormXObjectBegin: kept.push({ ...s }); if (a[0]) s.m = mul(s.m, [...a[0]]); break;
      case OPS.paintFormXObjectEnd: s = kept.pop() || s; break;
      case OPS.beginText: line = ONE; at = 0; break;
      case OPS.setFont: s.size = a[1]; break;
      case OPS.setCharSpacing: s.c = a[0]; break;
      case OPS.setWordSpacing: s.w = a[0]; break;
      case OPS.setHScale: s.h = a[0] / 100; break;
      case OPS.setLeading: s.lead = -a[0]; break;
      case OPS.setTextRise: s.rise = a[0]; break;
      case OPS.setTextMatrix: line = nums(); at = 0; break;
      case OPS.setLeadingMoveText: s.lead = a[1]; move(a[0], a[1]); break;
      case OPS.moveText: move(a[0], a[1]); break;
      case OPS.nextLine: move(0, s.lead); break;
      case OPS.showText: {
        const m = mul(s.m, line), spot = (x) => [m[0] * x + m[2] * s.rise + m[4], m[1] * x + m[3] * s.rise + m[5]];
        for (const g of a[0] || []) {
          if (typeof g === "number") { at -= (g * s.size * s.h) / 1000; continue; }
          if (!g) continue;
          const wide = ((g.width || 0) * s.size * s.h) / 1000, t = g.unicode || "", [x, y] = spot(at), space = g.isSpace || !t.trim();
          out.push({ x, y, end: spot(at + wide)[0], size: Math.hypot(m[0], m[1]) * s.size, t, space }); at += wide + (s.c + (g.isSpace ? s.w : 0)) * s.h;
        }
      }
    }
  });
  return out;
}

async function pdfText(buf, live = () => true) {
  const { getDocument, OPS } = await loadPdfJs(), pdf = await getDocument({ data: buf, isEvalSupported: false }).promise, pages = [];
  try {
    let letters = 0, rested = performance.now();
    for (let n = 1; n <= pdf.numPages && live(); n++) {
      const page = await pdf.getPage(n), bits = [];
      for (const x of (await page.getTextContent()).items) {
        const [a, b, , , at, y] = x.transform || []; if (y == null || !x.str?.trim()) continue;
        bits.push({ x: at, y, end: at + x.width, size: Math.hypot(a, b), str: x.str });
      }
      const close = OPS && spreadOut(bits) ? closeUp(bits, lettersOn(await page.getOperatorList(), OPS)) : bits, lines = pdfLines(close);
      letters += lines.reduce((s, l) => s + l.text.length, 0); pages.push(lines); page.cleanup?.();
      if (n === 25 && letters < 400) return ""; // pictures of pages, with no words in them
      if (performance.now() - rested > 30) { await pause(); rested = performance.now(); }
    }
    return letters < Math.min(300, pdf.numPages * 30) ? "" : pdfPages(pages);
  } finally { pdf.destroy?.(); }
}
// Which PDF is being read stands in a small file, one for each computer, until it is done. If it still does at the next start, Obsidian stopped
// while it was read: that one is left out, so that no PDF can stop Obsidian twice. Turning PDFs off and on in the settings tries them all again.
// A file, because what goes into the local storage may reach the disk a minute later. That holds only which one was broken off in good order.
const PDF_NOW = `${EDITION.id}-pdf-now`;
const PDF_TIME = 3e5, PDF_WAY = 3; // counts up when the words are taken out in a better way: then each PDF is read anew
class Pdfs {
  constructor(plugin) { this.plugin = plugin; this.here = new Map(); this.kept = null; this.later = new Set(); }
  get dir() { return this.plugin.lib.asset("pdf"); }
  get nowFile() { return `${this.dir}/${this.plugin.app.appId || "vault"}.now`; }
  async notNow() { this.now = null; await this.plugin.app.vault.adapter.remove(this.nowFile).catch(() => {}); }
  // Obsidian is closing, or the plugin is turned off: the one being read is not to blame.
  stop() { this.stopped = true; if (!this.now) return; this.plugin.app.saveLocalStorage?.(PDF_NOW, this.now); return this.notNow(); }
  nameOf(f) { let a = 0x811c9dc5, b = 7; for (const c of f.path) { a = Math.imul(a ^ c.charCodeAt(0), 0x01000193) >>> 0; b = (Math.imul(b, 31) + c.charCodeAt(0)) >>> 0; } return `${a.toString(36)}${b.toString(36)}-${Math.round(f.stat.mtime).toString(36)}-${PDF_WAY}`; }
  // The name its words are kept under: until they are read anew, the ones read the older way serve.
  nameHere(f) { const n = this.nameOf(f), old = n.replace(/-\d+$/, ""); return this.kept.has(n) || !this.kept.has(old) ? n : old; }
  when(f) { return PDF.test(f.path) && this.kept?.has(this.nameOf(f)) ? f.stat.mtime + PDF_WAY / 10 : undefined; }
  all() { return (this.plugin.app.vault.getFiles?.() || []).filter((f) => PDF.test(f.path) && f.stat.size < PDF_MOST && sourceOf(f.path.replace(PDF, ".md"))); }
  // The ones whose words are here.
  files() { return this.kept && !this.plugin.data.noPdfs ? this.all().filter((f) => this.kept.get(this.nameHere(f))) : []; }
  async start() {
    const { adapter } = this.plugin.app.vault; this.kept = new Map();
    if (await adapter.exists(this.dir)) for (const p of (await adapter.list?.(this.dir))?.files || []) { const m = /([^/]+?)(\.none)?\.txt$/.exec(p); if (m) this.kept.set(m[1], !m[2]); }
  }
  async read(path) { const f = this.plugin.app.vault.getAbstractFileByPath(path); if (!f) throw new Error(_t("{0} is no longer in the vault", path)); if (!this.kept) await this.start(); return this.plugin.app.vault.adapter.read(`${this.dir}/${this.nameHere(f)}.txt`); }
  // Which page of the PDF a place in its words is on.
  static page(text, at) { let n = 1; for (const m of text.matchAll(/^###### Page (\d+)$/gm)) { if (m.index > at + 5) break; n = +m[1]; } return n; }
  // Works through the new ones, small ones first, resting between them. Safe to stop at any time.
  async run() {
    if (this.running) this.more = true; // one that came while others were being read
    if (this.running || !loadPdfJs || Platform.isMobile) return;
    if (this.plugin.data.noPdfs) return this.clear();
    this.running = true;
    const { app, lib } = this.plugin, { adapter } = app.vault;
    try {
      if (!this.kept) await this.start();
      const names = new Set(this.all().map((f) => this.nameHere(f)));
      const drop = async (n) => { await adapter.remove(`${this.dir}/${n}${this.kept.get(n) ? "" : ".none"}.txt`).catch(() => {}); this.kept.delete(n); };
      for (const n of [...this.kept.keys()]) if (!names.has(n)) await drop(n);
      const fatal = (await adapter.exists(this.nowFile)) ? await adapter.read(this.nowFile).catch(() => "") : "", it = fatal && app.loadLocalStorage?.(PDF_NOW) !== fatal && this.all().find((f) => this.nameOf(f) === fatal);
      if (it && !this.kept.has(fatal)) { await adapter.write(`${this.dir}/${fatal}.none.txt`, ""); this.kept.set(fatal, false); console.error("Library: PDF left out, Obsidian stopped while it was read", it.path); }
      if (fatal) await this.notNow(); app.saveLocalStorage?.(PDF_NOW, null);
      const todo = this.all().filter((f) => !this.kept.has(this.nameOf(f)) && !this.later.has(this.nameOf(f))).sort((a, b) => a.stat.size - b.stat.size); let fresh = 0;
      if (todo.length && !(await adapter.exists(this.dir))) await adapter.mkdir(this.dir);
      for (const [i, f] of todo.entries()) {
        if (this.stopped || this.plugin.data.noPdfs) break;
        this.progress = todo.length > 2 ? { done: i, of: todo.length } : null; lib.tell();
        // One page may take five minutes and a whole book an hour. One that never finishes, broken or made to be so, is left, and
        // for good after the third time. The time a computer sleeps doesn't count.
        const name = this.nameOf(f), old = this.nameHere(f), LATE = {}; let spent = 0, all = 0, was = Date.now(), clock; this.now = name; await adapter.write(this.nowFile, name).catch(() => {}); if (this.stopped) break;
        const words = app.vault.readBinary(f).then((b) => pdfText(new Uint8Array(b), () => { all += spent; spent = 0; return !this.stopped && !this.plugin.data.noPdfs && all < 12 * PDF_TIME; }));
        const text = await Promise.race([words, new Promise((ok) => { clock = window.setInterval(() => { const now = Date.now(); spent += Math.min(now - was, 5000); was = now; if (spent >= PDF_TIME) ok(LATE); }, 1000); })]).catch((e) => { console.error("Library: PDF not read", f.path, e); return ""; });
        window.clearInterval(clock);
        if (this.stopped || this.plugin.data.noPdfs) break;
        if (text === LATE) {
          all = Infinity; // should it go on after all, it stops at the next page
          const late = (this.plugin.data.latePdfs ??= {}); late[name] = (late[name] || 0) + 1; this.plugin.keep(); words.catch(() => {});
          console.error("Library: PDF not read, it took too long", f.path); if (late[name] < 3) { this.later.add(name); continue; } delete late[name];
          await adapter.write(`${this.dir}/${name}.none.txt`, ""); this.kept.set(name, false); continue;
        }
        await adapter.write(`${this.dir}/${name}${text ? "" : ".none"}.txt`, text); this.kept.set(name, !!text); if (old !== name) await drop(old);
        await this.notNow(); if (text && ++fresh % 8 === 0) await lib.refresh();
        await new Promise((r) => setTimeout(r, 150));
      }
      if (fresh || todo.length) await lib.refresh();
    } finally { if (this.now) await this.notNow(); this.running = false; this.progress = null; lib.tell(); }
    if (this.plugin.data.noPdfs && !this.stopped) return this.clear();
    if (this.more && !this.stopped) { this.more = false; return this.run(); }
  }
  // Turned off in the settings: the words that were read go away too.
  async clear() {
    if (this.running) return; // it stops by itself, and comes here then
    this.running = true; const { adapter } = this.plugin.app.vault, had = this.kept?.size;
    try {
      this.kept = new Map(); this.more = false;
      if (await adapter.exists(this.dir)) for (const p of (await adapter.list?.(this.dir))?.files || []) if (/\.txt$/.test(p)) await adapter.remove(p).catch(() => {});
      if (had) await this.plugin.lib.refresh();
    } finally { this.running = false; }
    if (!this.plugin.data.noPdfs) return this.run(); // turned on again meanwhile
  }
}
EDITION.parts.push({
  setUp() {},
  async settings(el, { plugin }) {
    if (!loadPdfJs || onTouch()) return; // too heavy for a phone: what a computer has read can be searched here too
    new Setting(el).setName(_t("Search the words in PDFs")).setDesc(_t("The words of the PDFs in your vault are read on this computer and kept in the plugin's own folder. Turned off, they are taken away again. A picture of a page has no words to read."))
      .addToggle((t) => t.setValue(!plugin.data.noPdfs).onChange((on) => { plugin.data.noPdfs = !on; plugin.keep(); plugin.pdfs.run(); }));
  },
});
function setUpPdfs(plugin) {
  plugin.pdfs = new Pdfs(plugin); plugin.register(() => { plugin.pdfs.stop(); }); plugin.registerEvent(plugin.app.workspace.on("quit", (tasks) => { const gone = plugin.pdfs.stop(); if (gone) tasks.add(() => gone); }));
  let soon; const again = (f) => { if (f && PDF.test(f.path)) { clearTimeout(soon); soon = setTimeout(() => plugin.pdfs.run(), 4000); } };
  plugin.app.workspace.onLayoutReady(() => { soon = setTimeout(() => plugin.pdfs.run(), 15000); for (const ev of ["create", "modify", "delete", "rename"]) plugin.registerEvent(plugin.app.vault.on(ev, again)); });
}
Object.assign(module.exports.test, { pdfPages, pdfLines, pdfText, closeUp });
