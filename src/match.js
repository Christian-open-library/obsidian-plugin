// ---------------------------------------------------------------- the Greek and Hebrew behind any Bible

// Which Greek or Hebrew word stands behind each word of a Bible that comes without such links, worked out from its text alone, on
// the device. Words that keep each other's company through the whole Bible belong together ("grace" is there when χάρις is), and
// neighbours in one language are mostly neighbours in the other. It is counted both ways, from their words to ours and back, and
// where the two don't agree nothing is said. Bibles whose links are known, such as the Berean, give it a start.
// The method is the usual one for this (IBM model 1 and a hidden Markov model, trained in both directions to agree).
// It runs by itself in a worker (see matchBible), so nothing outside this function can be used in it.
function wordMatcher() {
  const JUMP = 200, WIDE = 160;
  // verses: [{ src: [original words, by number], words: [...], helps: [[words, links], …] }]; meanings: for each original word its short meanings
  // Gives for each verse [our word, the place of the original word, …], as the links that come with the Berean are kept.
  return function match(verses, meanings, { english, tell, ...more }) {
    const o = { helps: verses.some((x) => x.helps?.length), near: 8, meaning: 3, none: 0.1, rough: 3, fine: 3, keep: 0.3, rare: 4, ...more };
    const V = [], ids = new Map(), stem = english ? (w) => w.replace(/(?:eth|est|ing|ed|es|s|e|d)$/, "") : (w) => w;
    let nT = 0, cells = 0, ns = 0, nS = 0;
    for (const x of verses) { const n = x.words.length, m = x.src.length; if (!n || !m || n >= WIDE || m >= WIDE) { V.push(null); continue; } V.push({ x, n, m, t: nT, s: nS, at: cells }); nT += n; nS += m; cells += n * m; }
    const T = new Int32Array(nT), S = new Int32Array(nS), names = [];
    for (const v of V) if (v) { v.x.words.forEach((w, i) => { let k = ids.get(w); if (k === undefined) { ids.set(w, (k = names.length)); names.push(w); } T[v.t + i] = k; }); v.x.src.forEach((s, j) => { S[v.s + j] = s; if (s >= ns) ns = s + 1; }); }
    const nw = names.length, stems = names.map(stem);
    // Every pair of a word and an original word that ever meet in a verse gets a number.
    let size = 1 << 20; while (size < cells * 0.6) size *= 2;
    const keys = new Float64Array(size).fill(-1), nums = new Int32Array(size), P = new Int32Array(cells); let np = 0, PW = new Int32Array(1 << 20), PS = new Int32Array(1 << 20);
    const pair = (w, s, make) => {
      const k = w * ns + s; let h = Math.imul(w, 0x9e3779b1) ^ Math.imul(s, 0x85ebca6b); h = (h ^ (h >>> 15)) & (size - 1);
      while (keys[h] !== -1 && keys[h] !== k) h = (h + 1) & (size - 1);
      if (keys[h] === k) return nums[h]; if (!make) return -1;
      if (np === PW.length) { const a = new Int32Array(np * 2), b = new Int32Array(np * 2); a.set(PW); b.set(PS); PW = a; PS = b; }
      keys[h] = k; PW[np] = w; PS[np] = s; return (nums[h] = np++);
    };
    for (const v of V) if (v) for (let i = 0, a = v.at; i < v.n; i++) for (let j = 0; j < v.m; j++, a++) P[a] = pair(T[v.t + i], S[v.s + j], true);
    // The start: what stands for what in the Bibles with links, there as a whole and in this very verse, and the lexicon's short meanings.
    const seed = new Float32Array(np), near = o.helps ? new Uint8Array(cells) : null, alike = (a, b) => a === b || (a.length > 3 && b.length > 3 && stem(a) === stem(b));
    if (o.helps) for (const v of V) if (v) for (const [theirs, links] of v.x.helps || []) {
      const A = v.x.words, { n, m, at } = v, w = theirs.length, by = new Map(); if (!w || !links.length) continue;
      for (let q = 0; q < links.length; q += 2) {
        if (links[q + 1] >= m || links[q] >= w) continue; if (!by.has(links[q])) by.set(links[q], []); by.get(links[q]).push(links[q + 1]);
        { const k = ids.get(theirs[links[q]]), p = k === undefined ? -1 : pair(k, S[v.s + links[q + 1]], false); if (p >= 0) seed[p]++; }
      }
      const L = Array.from({ length: n + 1 }, () => new Uint8Array(w + 1));
      for (let i = n; i--; ) for (let j = w; j--; ) L[i][j] = alike(A[i], theirs[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
      for (let i = 0, j = 0; i < n && j < w; ) if (alike(A[i], theirs[j])) { const l = by.get(j); if (l) for (const k of l) near[at + i * m + k] += 60 / l.length; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
    }
    if (meanings) { const M = meanings.map((l) => new Set((l || []).map(stem))); for (let p = 0; p < np; p++) if (M[PS[p]]?.has(stems[PW[p]])) seed[p] += o.meaning; }
    const f = new Float32Array(np), g = new Float32Array(np), cf = new Float32Array(np), cg = new Float32Array(np), ts = new Float64Array(ns), tw = new Float64Array(nw), Q = new Float32Array(cells), R = new Float32Array(cells);
    const lone = { w: new Float32Array(nw).fill(1 / nw), s: new Float32Array(ns).fill(1 / ns), cw: new Float64Array(nw), cs: new Float64Array(ns) }, none = o.none;
    const settle = (first) => {
      ts.fill(0); tw.fill(0); const keep = first ? 20 : o.keep, base = first ? 1 : 0;
      for (let p = 0; p < np; p++) { cf[p] += seed[p] * keep + base; cg[p] += seed[p] * keep + base; ts[PS[p]] += cf[p]; tw[PW[p]] += cg[p]; }
      for (let p = 0; p < np; p++) { f[p] = (cf[p] + 1e-6) / (ts[PS[p]] + (first ? 0 : o.rare)); g[p] = (cg[p] + 1e-6) / (tw[PW[p]] + (first ? 0 : o.rare)); }
      cf.fill(0); cg.fill(0); if (first) return;
      let a = 0, b = 0; for (const x of lone.cw) a += x; for (const x of lone.cs) b += x;
      for (let k = 0; k < nw; k++) lone.w[k] = (lone.cw[k] + 0.01) / (a + 0.01 * nw); for (let k = 0; k < ns; k++) lone.s[k] = (lone.cs[k] + 0.01) / (b + 0.01 * ns); lone.cw.fill(0); lone.cs.fill(0);
    };
    // For a text that nothing may be learned from, what stands for what is only looked up in a table made from the free Bibles.
    if (o.table) for (let p = 0; p < np; p++) { const [n, w, s] = o.table(names[PW[p]], PS[p]), x = n + 0.2 * seed[p]; f[p] = x / (s + 3); g[p] = x / (w + 3); } else settle(true);
    // First each word by itself, with only a rough idea of its place.
    const row = new Float64Array(WIDE), far = Array.from({ length: 1001 }, (_, d) => Math.exp(-0.006 * d)), hint = (a) => (near ? 1 + o.near * near[a] / 60 : 1);
    for (let it = 0; it < o.rough; it++) {
      for (const v of V) if (v) {
        const { n, m, at } = v;
        for (let i = 0; i < n; i++) { let z = 0, e = 0; for (let j = 0; j < m; j++) { const d = far[(1000 * Math.abs((i + 0.5) / n - (j + 0.5) / m)) | 0], a = at + i * m + j; e += d; row[j] = f[P[a]] * d * hint(a); } for (let j = 0; j < m; j++) z += row[j] *= (1 - none) / e; const l = none * lone.w[T[v.t + i]]; z += l; for (let j = 0; j < m; j++) cf[P[at + i * m + j]] += row[j] / z; lone.cw[T[v.t + i]] += l / z; }
        for (let j = 0; j < m; j++) { let z = 0, e = 0; for (let i = 0; i < n; i++) { const d = far[(1000 * Math.abs((i + 0.5) / n - (j + 0.5) / m)) | 0], a = at + i * m + j; e += d; row[i] = g[P[a]] * d * hint(a); } for (let i = 0; i < n; i++) z += row[i] *= (1 - none) / e; const l = none * lone.s[S[v.s + j]]; z += l; for (let i = 0; i < n; i++) cg[P[at + i * m + j]] += row[i] / z; lone.cs[S[v.s + j]] += l / z; }
      }
      settle(); tell?.(0.1 * (it + 1) / o.rough);
    }
    // Then with the order of the words: where the word before it stands says much about this one.
    let jf = new Float64Array(2 * JUMP + 1), jg = new Float64Array(2 * JUMP + 1); for (let d = -JUMP; d <= JUMP; d++) { jf[d + JUMP] = Math.exp(-Math.abs(d - 0.5) / 3) + 1e-3; jg[d + JUMP] = Math.exp(-Math.abs(d - 1.5) / 4) + 1e-3; }
    const A = new Float64Array(WIDE * WIDE), N = new Float64Array(WIDE * WIDE), B = new Float64Array(WIDE * WIDE), C = new Float64Array(WIDE * WIDE), E = new Float64Array(WIDE * WIDE), scale = new Float64Array(WIDE), nul = new Float64Array(WIDE);
    let steps = null; // how likely it is to go from one place to another, for each length of verse
    const stepsFor = (m, jump) => (steps[m] ??= (() => { const X = new Float64Array(m * m); for (let q = 0; q < m; q++) { let z = 0; for (let j = 0; j < m; j++) z += jump[j - q + JUMP]; for (let j = 0; j < m; j++) X[q * m + j] = (1 - none) * (0.9 * jump[j - q + JUMP] / z + 0.1 / m); } return X; })());
    // n places to explain by m others; E and nul are filled in before. The answer is left in A (and N for "by none").
    const pass = (n, m, jump, count) => {
      const X = stepsFor(m, jump); let z = 0;
      for (let j = 0; j < m; j++) z += (A[j] = (1 - none) / m * E[j]) + (N[j] = none / m * nul[0]); for (let j = 0; j < m; j++) { A[j] /= z; N[j] /= z; }
      for (let i = 1; i < n; i++) {
        const c = i * m, u = c - m; z = 0; for (let j = 0; j < m; j++) A[c + j] = 0;
        for (let q = 0; q < m; q++) { const a = A[u + q] + N[u + q]; if (a > 1e-5) for (let j = 0, k = q * m; j < m; j++) A[c + j] += a * X[k + j]; z += N[c + q] = a * none * nul[i]; }
        for (let j = 0; j < m; j++) z += A[c + j] *= E[c + j]; for (let j = 0; j < m; j++) { A[c + j] /= z; N[c + j] /= z; } scale[i] = z;
      }
      const e = (n - 1) * m; for (let j = 0; j < m; j++) B[e + j] = 1;
      for (let i = n - 1; i--; ) {
        const c = i * m, d = c + m, zz = scale[i + 1]; for (let q = 0; q < m; q++) B[c + q] = none * nul[i + 1] * B[d + q]; let top = 0; for (let j = 0; j < m; j++) { row[j] = E[d + j] * B[d + j]; if (row[j] > top) top = row[j]; }
        for (let j = 0; j < m; j++) if (row[j] > top * 1e-6) for (let q = 0, r = row[j]; q < m; q++) B[c + q] += X[q * m + j] * r;
        for (let q = 0; q < m; q++) B[c + q] /= zz;
        if (count) for (let q = 0; q < m; q++) { const a = (A[c + q] + N[c + q]) / zz; if (a > 1e-3) for (let j = 0; j < m; j++) if (row[j] > top * 1e-4) count[j - q + JUMP] += a * X[q * m + j] * row[j]; }
      }
      for (let i = 0; i < n; i++) { const c = i * m; let y = 0; for (let j = 0; j < m; j++) y += (A[c + j] *= B[c + j]) + (N[c + j] *= B[c + j]); let l = 0; for (let j = 0; j < m; j++) { A[c + j] /= y; l += N[c + j] / y; } C[i] = l; }
    };
    for (let it = 0; it <= o.fine; it++) {
      const last = it === o.fine;
      for (const way of [0, 1]) { // both ways in turn, as the steps are kept for one of them
        steps = []; const jump = way ? jg : jf, count = last ? null : new Float64Array(2 * JUMP + 1).fill(0.1);
        for (const v of V) if (v) {
          const { n, m, at } = v;
          if (!way) { for (let i = 0; i < n; i++) { nul[i] = lone.w[T[v.t + i]]; for (let j = 0; j < m; j++) { const a = at + i * m + j; E[i * m + j] = f[P[a]] * hint(a) + 1e-9; } } pass(n, m, jump, count); for (let i = 0; i < n; i++) { for (let j = 0; j < m; j++) Q[at + i * m + j] = A[i * m + j]; if (!last) lone.cw[T[v.t + i]] += C[i]; } }
          else { for (let j = 0; j < m; j++) { nul[j] = lone.s[S[v.s + j]]; for (let i = 0; i < n; i++) { const a = at + i * m + j; E[j * n + i] = g[P[a]] * hint(a) + 1e-9; } } pass(m, n, jump, count); for (let j = 0; j < m; j++) { for (let i = 0; i < n; i++) R[at + i * m + j] = A[j * n + i]; if (!last) lone.cs[S[v.s + j]] += C[j]; } }
        }
        if (!last) { if (way) jg = count; else jf = count; }
      }
      if (!last) { for (let a = 0; a < cells; a++) { const x = Q[a] * R[a]; cf[P[a]] += x; cg[P[a]] += x; } settle(); }
      tell?.(0.1 + 0.9 * (it + 1) / (o.fine + 1));
    }
    // Only what is sure enough is told. Small words such as "of" and "the" are everywhere, so they have to be surer.
    const often = new Uint32Array(nw); for (let i = 0; i < nT; i++) often[T[i]]++;
    const least = (w) => (o.all ? 0 : (o.common ? o.common(names[w]) : often[w] > nT * 0.004) ? 0.92 : o.sure || (english ? 0.6 : 0.7));
    return V.map((v) => { const out = []; if (v) for (let i = 0; i < v.n; i++) { let best = -1, sure = 0; for (let j = 0; j < v.m; j++) { const a = v.at + i * v.m + j, x = (Math.sqrt(Q[a] * R[a]) + Q[a]) / 2; if (x > sure) { sure = x; best = j; } } if (best >= 0 && sure >= least(T[v.t + i])) out.push(i, best, ...(o.all ? [Math.round(sure * 100)] : [])); } return out; });
  };
}
// The worker around it. It gets the texts as they are kept in files, one testament at a time, and gives the links of those books.
function linkWorker(wordsIn, matcher) {
  let mine, helps, short, base, english, table;
  const words = (t) => wordsIn(t || "").filter((w) => w.k >= 0).map((w) => w.w.toLowerCase()), SMALL = /^(?:the|and|for|from|with|into|out)$/;
  onmessage = ({ data }) => {
    try {
      if (data.text) {
        mine = JSON.parse(data.text); helps = data.helps.map(([t, l]) => [JSON.parse(t), JSON.parse(l)]); short = {}; base = {};
        for (const [id, x] of Object.entries(JSON.parse(data.lexicon))) { base[id] = x[5]; short[x[5]] = (short[x[5]] || []).concat((x[2] || "").toLowerCase().match(/[a-z]+/g)?.filter((w) => w.length > 2 && !SMALL.test(w)) || []); }
        const some = mine.flatMap((B) => (B?.[0] || []).slice(0, 20)).flatMap(words), n = some.filter((w) => w === "the" || w === "and" || w === "of").length; english = n > some.length * 0.08;
        return void postMessage({ ok: english });
      }
      // The table of the free Bibles: for each original word, what it is in English there and how often.
      if (data.table) {
        const T = {}, total = {}, stem = (w) => w.replace(/(?:eth|est|ing|ed|es|s|e|d)$/, ""); let all = 0;
        helps = data.helps.map(([t, l]) => [JSON.parse(t), JSON.parse(l)]); base = {}; for (const [id, x] of Object.entries(JSON.parse(data.lexicon))) base[id] = x[5];
        return void (table = { T, total, book(b, W) { for (const [h, l] of helps) W.c.forEach((vs, c) => vs.forEach((x, v) => { const L = l[b]?.[c]?.[v]; if (!L?.length || !x?.[0]?.length) return; const ws = words(h[b]?.[c]?.[v]); for (let q = 0; q < L.length; q += 2) { const f = W.f[x[0][2 * L[q + 1]]]?.[2], w = ws[L[q]]; if (!f || !w) continue; const k = base[f] || f, y = stem(w); (T[k] ??= {})[y] = (T[k][y] || 0) + 1; total[y] = (total[y] || 0) + 1; all++; } })); }, end: () => ({ T, total, all }) }, postMessage({ ok: true }));
      }
      if (table) { data.words?.forEach((t, i) => table.book(data.from + i, JSON.parse(t))); return void postMessage({ ok: true, table: data.end ? JSON.stringify(table.end()) : null }); }
      const nums = new Map(), meanings = [], verses = [], where = [], out = data.words.map(() => []);
      data.words.forEach((t, i) => {
        const b = data.from + i, W = JSON.parse(t), ids = W.f.map((f) => { const k = base[f[2]] || f[2]; let n = nums.get(k); if (n === undefined) { nums.set(k, (n = nums.size)); meanings[n] = short[k]; } return n; });
        W.c.forEach((vs, c) => { out[i][c] = vs.map(() => []); vs.forEach((x, v) => { const text = mine[b]?.[c]?.[v]; if (!text || !x?.[0]?.length) return; verses.push({ src: x[0].filter((_, j) => j % 2 === 0).map((f) => ids[f]), words: words(text), helps: helps.map(([h, l]) => [words(h[b]?.[c]?.[v]), l[b]?.[c]?.[v] || []]) }); where.push([i, c, v]); }); });
      });
      matcher()(verses, english ? meanings : null, { english, tell: (part) => postMessage({ step: part }), ...data.how }).forEach((l, i) => { const [b, c, v] = where[i]; out[b][c][v] = l; });
      postMessage({ ok: true, links: out });
    } catch (e) { postMessage({ error: e.message || String(e) }); }
  };
}

const MATCHED = 1; // goes up when the matching gets better, so that links made before are made again
// One chapter of a text that may not be kept or learned from, such as one read over the internet: its words are looked up in the
// table of the free Bibles, and the same word at the same place in one of those says the most.
const englishStem = (w) => w.replace(/(?:eth|est|ing|ed|es|s|e|d)$/, "");
function chapterLinks({ T, total, all }, lex, W, c, verses, helps, how = {}) {
  const words = (t) => letterWords(t || "").filter((w) => w.k >= 0).map((w) => w.w.toLowerCase()), nums = new Map(), keys = [], meanings = [], sums = [], list = [], where = [], out = [];
  const num = (f) => { const k = lex[f]?.[5] || f; let n = nums.get(k); if (n === undefined) { nums.set(k, (n = keys.length)); keys.push(T[k] || {}); meanings.push(((lex[f]?.[2] || "").toLowerCase().match(/[a-z]+/g) || []).filter((w) => w.length > 2)); sums.push(Object.values(T[k] || {}).reduce((x, y) => x + y, 0)); } return n; };
  for (const { v, text } of verses) { const toks = W.c[c]?.[v - 1]?.[0]; out[v - 1] = []; if (!toks?.length || !text) continue; list.push({ src: toks.filter((_, j) => j % 2 === 0).map((f) => num(W.f[f][2])), words: words(text), helps: helps.map(([t, l]) => [words(t?.[v - 1]), l?.[v - 1] || []]) }); where.push(v - 1); }
  if (!list.length) return out;
  wordMatcher()(list, meanings, { english: true, rough: 0, fine: 0, none: 0.03, near: 20, table: (w, s) => { const k = englishStem(w); return [keys[s][k] || 0, total[k] || 0, sums[s]]; }, common: (w) => (total[englishStem(w)] || 0) > all * 0.004, ...how }).forEach((l, i) => { out[where[i]] = l; });
  return out;
}
// verses: [{ v, text }] of one chapter. Nothing of them is kept. For each verse [our word, the place of the original word, …].
async function matchChapter(lib, b, c, verses) {
  if (!lib.has("study")) return []; const table = await lib.wordTable(); if (!table) return [];
  const all = verses.map((x) => x.text).join(" ").toLowerCase().match(/[a-z]+/g) || []; if (all.filter((w) => w === "the" || w === "and" || w === "of").length < all.length * 0.08) return []; // the table is in English
  const [W, lex, ...helps] = await Promise.all([lib.words(b), lib.lexicon(), ...lib.linkedHere().map(async (id) => { const at = HOME.file === id ? "prime" : id, [t, l] = await Promise.all([lib.bible(at), lib.links(id)]); return [t[b]?.[c - 1], l?.[b]?.[c - 1]]; })]);
  return chapterLinks(table, lex, W, c - 1, verses, helps);
}
Object.assign(Library.prototype, {
  linkedHere() { return [...LINKED].filter((id) => HOME.file === id || BIBLE.has(id)); },
  // What the Greek and Hebrew words are in the free Bibles that are here. Made once, in a moment, and kept.
  wordTable() {
    const from = `${MATCHED} ${this.linkedHere().join()}`; if (this._table?.from === from) return this._table.is;
    const { adapter } = this.app.vault, file = this.asset("links/table.json"), read = (p) => adapter.read(this.asset(p));
    const is = (async () => {
      const had = await adapter.read(file).then(JSON.parse).catch(() => null); if (had?.from === from) return had;
      const helps = []; for (const id of this.linkedHere()) helps.push(await Promise.all([read(`bibles/${id}.json`), read(`links/${id}.json`)])); if (!helps.length) return null;
      const w = this.linkWorker(); let got;
      try { await w.ask({ table: true, helps, lexicon: await read("words/lexicon.json") }); for (let b = 0; b < 66; b++) got = await w.ask({ words: [await read(`words/${String(b + 1).padStart(2, "0")}.json`)], from: b, end: b === 65 }); } finally { w.close(); }
      const table = { from, ...JSON.parse(got.table) }; if (!(await adapter.exists(this.asset("links")))) await adapter.mkdir(this.asset("links")); await adapter.write(file, JSON.stringify(table)); return table;
    })().catch((e) => { console.error("Library: word table", e); if (this._table?.is === is) this._table = null; return null; });
    this._table = { from, is }; return is;
  },
  linkWorker() {
    const url = URL.createObjectURL(new Blob([`(${linkWorker})(${letterWords}, ${wordMatcher})`], { type: "text/javascript" })), worker = new Worker(url);
    return { worker, close() { worker.terminate(); URL.revokeObjectURL(url); }, ask: (m, step) => new Promise((ok, no) => { worker.onerror = (e) => no(new Error(e.message || _t("the worker stopped"))); worker.onmessage = ({ data }) => { if (data.step !== undefined) step?.(data.step); else if (data.error) no(new Error(data.error)); else ok(data); }; worker.postMessage(m); }) };
  },
  // A Bible whose words have no links to the Greek and Hebrew yet, but can get them here: a free one without them, or one's own.
  // Not one that sets verses together: it says the sense in its own words, and few of them stand for one word of the original.
  linkable(id) { const x = BIBLE.get(id); return !!x && !x.orig && !x.net && !x.joined && id !== "prime" && !LINKED.has(id) && !["el", "he"].includes(x.lang); },
  async sizeOf(id) { const { adapter } = this.app.vault, p = this.asset(`bibles/${id}.json`); return (await adapter.stat?.(p).catch(() => null))?.size || 0; },
  async madeLinks(id) {
    const kept = await this.app.vault.adapter.read(this.asset(`links/${id}.json`)).then(JSON.parse).catch(() => null);
    return kept?.made === MATCHED && kept.size === (await this.sizeOf(id)) ? kept.links : null;
  },
  async dropLinks(id) { const p = this.asset(`links/${id}.json`), { adapter } = this.app.vault; this._links?.delete(id); this.cantLink?.delete(id); if (await adapter.exists(p)) await adapter.remove(p); },
  // One at a time, a little after the page is there. It takes about half a minute for each Bible, once.
  linkSoon(ids) { clearTimeout(this.linkTimer); this.linkTimer = setTimeout(() => { for (const id of ids) this.linkBible(id); }, onTouch() ? 8000 : 2500); },
  linkBible(id) {
    if (!this.linkable(id) || !this.has("study") || this.cantLink?.has(id) || typeof Worker === "undefined") return null;
    const jobs = (this.linkJobs ??= new Map()); if (jobs.has(id)) return jobs.get(id);
    const job = (this.lastLink || Promise.resolve()).then(async () => { if (!this.plugin.gone && !(await this.links(id))) await this.makeLinks(id); }).catch((e) => { (this.cantLink ??= new Set()).add(id); console.error("Library: word links", id, e); }).finally(() => { jobs.delete(id); this.sayLinking(""); });
    jobs.set(id, job); return (this.lastLink = job);
  },
  // Why there is nothing behind a word yet, and when there will be.
  async wordsComing(id) {
    const x = BIBLE.get(id); if (!x || x.orig) return null;
    if (!this.has("study")) return this.plugin.getting ? { text: _t("The Greek and Hebrew are still on their way."), then: this.plugin.studyHere } : null;
    if (x.net || (await this.links(id))) return null;
    const job = this.linkBible(id); return job && { text: _t("The words of the {0} are still being linked to the Greek and Hebrew. This happens once.", x.tag), then: job };
  },
  sayLinking(text) { this.plugin.linking = text; for (const { view } of this.app.workspace.getLeavesOfType(VIEW)) view?.showStatus?.(); },
  async makeLinks(id) {
    const { adapter } = this.app.vault, tag = BIBLE.get(id).tag, say = (part) => this.sayLinking(_t("Linking the {0} to the Greek and Hebrew, {1}%", tag, Math.round(part * 100))), size = await this.sizeOf(id); say(0);
    const links = await this.linksFor(await adapter.read(this.asset(`bibles/${id}.json`)), say);
    if (!BIBLE.has(id) || size !== (await this.sizeOf(id))) return; // taken away or changed meanwhile
    if (!(await adapter.exists(this.asset("links")))) await adapter.mkdir(this.asset("links"));
    await adapter.write(this.asset(`links/${id}.json`), JSON.stringify({ made: MATCHED, size, links }));
    (this._links ??= new Map()).set(id, Promise.resolve(links));
  },
  // The links for a whole Bible, given as it is kept in a file: books of chapters of verses.
  async linksFor(text, say = () => {}) {
    const read = (p) => this.app.vault.adapter.read(this.asset(p)), helps = [], by = [];
    for (const x of this.linkedHere()) try { helps.push(await Promise.all([read(`bibles/${x}.json`), read(`links/${x}.json`)])); by.push(x); } catch {} // without them it works too, a little less well
    const w = this.linkWorker(); this.linker = w.worker;
    try {
      await w.ask({ text, helps, lexicon: await read("words/lexicon.json") });
      const cuts = onTouch() ? [0, 17, 39, 66] : [0, 39, 66], links = []; // a phone has less room, so it takes smaller pieces
      for (let i = 0; i + 1 < cuts.length; i++) {
        const [a, z] = [cuts[i], cuts[i + 1]], words = []; for (let b = a; b < z; b++) words.push(await read(`words/${String(b + 1).padStart(2, "0")}.json`));
        links.push(...(await w.ask({ words, from: a }, (s) => say((a + (z - a) * s) / 66))).links);
      }
      return Object.assign(links, { by });
    } finally { w.close(); this.linker = null; }
  },
});
