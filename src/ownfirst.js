// ---------------------------------------------------------------- your own copy first
// When a book of the open library is also in the vault, the vault's copy opens, at the same words. A copy is known by its
// writer or title and then by its words, so a book that only has a like name is never opened by mistake.

const foldWord = (w) => w.replace(/['’]s$/, "").replace(/v/g, "u").replace(/[yj]/g, "i").replace(/(.)\1/g, "$1").replace(/(?:ie|e|s)$/, ""); // sinne, sin; Moses his, Moses
const TITLE_SMALL = new Set("the a an of on in to and by for with from upon or at as volume vol part complete work works book books edition".split(" "));
const titleWords = (t) => plain(t.normalize("NFD").replace(/ſ/g, "s")).split(" ").filter((w) => w && !TITLE_SMALL.has(w) && !/^(?:\d{4}|v?\d{1,2}|[ivxl]+)$/.test(w)).map(foldWord);
const lastNameOf = (by) => (plain((by || "").replace(/\(.*?\)|,.*$/g, "").replace(/\s+(?:of|the)\s+.*$/i, "")).split(" ").pop() || "");
const lettersOf = (t) => t.normalize("NFD").replace(/ſ/g, "s").toLowerCase().replace(/[^a-zα-ωא-ת]/g, "").replace(/v/g, "u").replace(/j/g, "i");
// Where in a text its nth letter stands, counted as lettersOf counts.
function placeOfLetter(text, n) {
  let seen = 0;
  for (let i = 0; i < text.length; i += 2000) { const k = lettersOf(text.slice(i, i + 2000)).length; if (seen + k <= n) { seen += k; continue; } for (let j = i; j < text.length; j++) { seen += lettersOf(text[j]).length; if (seen > n) return j; } }
  return 0;
}

// Ann Roe is not John Roe, but C. H. Spurgeon is Charles Spurgeon.
const firstOf = (by) => { const w = plain((by || "").replace(/\(.*?\)|,.*$/g, "")).split(" ").filter((x) => x && !/^(?:st|saint|dr|rev|the|sir|pope|bishop)$/.test(x)); return w.length > 1 && !/ of | the /.test(` ${plain(by)} `) ? w[0][0] : ""; };
Object.assign(Library.prototype, {
  // The books of the vault that a book of the library may be: by the same writer, or by the same name.
  ownCopies(x) {
    const works = this.allWorks(), kept = this._mine?.works === works ? this._mine : (this._mine = { works, list: [...works.values()].map((w) => ({ w, by: lastNameOf(w.author), first: firstOf(w.author), words: new Set(titleWords(`${w.author} ${w.title}`)), title: titleWords(w.title.replace(/[:;(].*$/, "")) })), by: new Map() });
    const key = `${x.author}|${x.title}`; if (kept.by.has(key)) return kept.by.get(key);
    const by = lastNameOf(x.author), first = firstOf(x.author), full = new Set(titleWords(x.title)), short = titleWords(x.title.replace(/[:;(].*$/, "")), out = [];
    for (const m of kept.list) {
      const author = by.length > 1 && (m.by === by || (!m.by && by.length > 3 && m.words.has(foldWord(by)))); if (m.by && by && !author) continue; if (first && m.first && first !== m.first) continue;
      const mine = m.title.filter((w) => w !== foldWord(by)), few = Math.min(mine.length, short.length), named = few > 0 && (mine.every((w) => full.has(w)) || short.every((w) => m.words.has(w))) && (author ? few >= 2 || mine.length === short.length : few >= 3 && mine.length === short.length);
      if (author || named) out.push({ work: m.w, named });
    }
    out.sort((a, b) => b.named - a.named); kept.by.set(key, out); return out;
  },
  // The files that hold a passage of the library, told by its words in the index. No file is read for this.
  ownParts(x) {
    const words = [...new Set((flat(x.text || "").toLowerCase().match(/[\p{L}'’-]+/gu) || []).filter((w) => /^[a-z]{4,}$/.test(w)))].filter((w) => !STOP.has(w)).slice(0, 40); if (words.length < 8) return [];
    const out = [];
    for (const { work } of this.ownCopies(x)) for (const { path } of work.parts) { const rec = this.recs.get(path); if (!rec || !(work.parts.length > 1 || work.src === "books" || path[0] === "/" || (this.app.vault.getAbstractFileByPath(path)?.stat.size || 0) > 15000)) continue; const n = words.filter((w) => hasWord(rec, hashWord(w))).length; if (n >= words.length * 0.9) out.push({ path, n, work }); }
    return out.sort((a, b) => b.n - a.n);
  },
  // The same words in the owner's copy.
  async ownPlace(x) {
    const want = lettersOf(flat(x.text || "")), LONG = 32; if (want.length < LONG * 2) return null;
    const step = Math.max(LONG, Math.floor(want.length / 14)), tries = []; for (let i = 0; i + LONG <= want.length; i += step) tries.push(i);
    for (const { path } of this.ownParts(x).slice(0, 40)) {
      const text = await this.read(path).catch(() => ""), from = bodyStart(text), all = lettersOf(text.slice(from)), hits = tries.map((i) => [i, all.indexOf(want.slice(i, i + LONG))]).filter(([, k]) => k >= 0);
      if (hits.length < Math.max(2, tries.length * 0.3)) continue; // a book that only quotes a line of it
      const [i, k] = hits[0], at = from + placeOfLetter(text.slice(from), Math.max(0, k - i)), line = text.lastIndexOf("\n", at) + 1;
      return { path, at: at - line < 400 ? line : at };
    }
    return null;
  },
});

Object.assign(LibraryView.prototype, {
  // A passage or a book chosen in a list of the library. The owner's copy opens if there is one, and the library's if not.
  async openFirst(x, place, how) {
    const { lib } = this, live = { ref: place.ref, work: x.work };
    if (x.text) { const hit = await lib.ownPlace(x).catch((e) => { console.error("Library: own copy", e); return null; }); if (hit) return this.go({ kind: "doc", ...hit, live }, how); }
    else { const w = lib.ownCopies(x).find((m) => m.named)?.work; if (w) { const left = this.opts.left[w.key], at = left && w.parts.some((p) => p.path === left[0]) ? left : [w.parts[0].path, 0]; return this.go({ kind: "doc", path: at[0], at: at[1], live }, how); } }
    return this.go(place, how);
  },
  // Whether a row of such a list will open the owner's copy.
  isMine(x) { return x.text ? this.lib.ownParts(x).length > 0 : this.lib.ownCopies(x).some((m) => m.named); },
});
Object.assign(module.exports.test, { titleWords, lastNameOf, lettersOf, placeOfLetter });

// ---------------------------------------------------------------- everything in a folder somebody adds
// Notes and plain text in it are read where they are. What else is in it, e-books, PDFs, Word files and Bibles, is offered in
// the same go, so nobody has to choose the folder a second time under "Add books and files".
const TAKEN = /\.(?:epub|kepub|azw\d?|kfx|mobi|prc|fb2|pdf|docx|odt)$/i, BIBLE_KIND = /\.(?:usfm|sfm|usfx?|usx|osis|dbl|ont|ot|nt)$/i, MAYBE_BIBLE = /\.(?:xml|json|csv|tsv|txt|zip)$/i;
// A smaller file, such as one gospel somebody translated, is looked into when its name says what it is.
const perhapsBible = (f) => BIBLE_KIND.test(f.name) || (MAYBE_BIBLE.test(f.name) && (f.size >= 2e5 || (f.size > 800 && (/bible|testament|scripture|gospel/i.test(f.name) || !!versionIn(f.name.replace(/\.\w+$/, ""))))));
async function alsoIn(folder) {
  const fs = require("fs").promises, root = await fs.realpath(folder), name = lastName(root), books = [], notes = [], bibles = []; let looked = 0;
  if (!(await fs.stat(root)).isDirectory()) return [];
  const walk = async (dir, deep) => {
    for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
      if (/^[.$~]/.test(e.name) || e.name === "node_modules" || ++looked > 60000) continue;
      const p = `${dir}/${e.name}`, near = `${name}/${p.slice(root.length + 1)}`;
      if (e.isDirectory()) { if (deep < 12 && !isPrivate(`${p}/`) && !privateInside(`${near}/`)) await walk(p, deep + 1); continue; }
      const to = TAKEN.test(e.name) ? books : /\.(?:md|markdown)$/i.test(e.name) ? notes : BIBLE_KIND.test(e.name) || MAYBE_BIBLE.test(e.name) ? bibles : null; if (!to) continue;
      const s = await fs.stat(p).catch(() => null); if (!s || s.blocks === 0 || s.size > PDF_MOST || (to === bibles && !perhapsBible({ name: e.name, size: s.size }))) continue; // no blocks: kept only in the cloud
      const bytes = async (a = 0, b = s.size) => { const f = await fs.open(p, "r"); try { const buf = new Uint8Array(Math.min(b, s.size) - a); await f.read(buf, 0, buf.length, a); return buf.buffer; } finally { await f.close(); } };
      to.push({ inPlace: true, name: e.name, size: s.size, webkitRelativePath: near, slice: (a, b) => ({ arrayBuffer: () => bytes(a, b) }), arrayBuffer: () => bytes(), text: async () => decodeText(new Uint8Array(await bytes())) });
    }
  };
  await walk(root, 0);
  const all = [...books, ...bibles, ...(vaultBibles(notes.map((f) => ({ path: f.webkitRelativePath, file: f }))).length ? notes : [])];
  return books.length || (await bibleInFiles(all).catch(() => null)) ? all : [];
}

// ---------------------------------------------------------------- books on this computer, outside the vault
// Looks through the folders where people keep books, only when asked to, for e-books and long PDFs. Nothing is opened but
// those, and nothing is copied until it is chosen.
const BOOK_PLACES = ["Documents", "Downloads", "Desktop", "Books", "Calibre Library", "Calibre", "Library/Mobile Documents/com~apple~CloudDocs", "Dropbox", "OneDrive", "OneDrive/Documents", "Google Drive", "My Drive"];
async function booksHere(plugin, say, live) {
  const fs = require("fs").promises, home = require("os").homedir(), vault = plugin.app.vault.adapter.getBasePath?.() || "", out = [], seen = new Set(), until = Date.now() + 45000; let looked = 0;
  const walk = async (dir, deep) => {
    const real = await fs.realpath(dir).catch(() => ""); if (!real || seen.has(real) || real === vault || deep > 7 || looked > 60000 || Date.now() > until || !live()) return; seen.add(real);
    for (const e of await fs.readdir(real, { withFileTypes: true }).catch(() => [])) {
      if (/^[.$~]/.test(e.name) || !live()) continue; looked++;
      const p = `${real}/${e.name}`;
      if (e.isDirectory()) { if (!/^(?:node_modules|AppData|Applications)$|\.(?:app|photoslibrary|bundle)$/i.test(e.name) && !isPrivate(e.name) && !privateName(`${e.name}/x`)) await walk(p, deep + 1); continue; }
      const ebook = /\.(?:epub|kepub|azw3?|kfx|mobi|fb2)$/i.test(e.name); if (!ebook && !PDF.test(e.name)) continue;
      const s = await fs.stat(p).catch(() => null); if (!s || s.size < (ebook ? 3000 : 150000) || s.size > PDF_MOST || s.blocks === 0) continue; // no blocks: kept only in the cloud, and reading it would fetch it
      const near = p.slice(home.length + 1), bytes = async (a = 0, b = s.size) => { const f = await fs.open(p, "r"); try { const buf = new Uint8Array(Math.min(b, s.size) - a); await f.read(buf, 0, buf.length, a); return buf.buffer; } finally { await f.close(); } };
      out.push({ here: true, name: e.name, size: s.size, webkitRelativePath: near, ebook, booky: ebook || /book|commentar|theolog|sermon|librar|bible|calibre/i.test(near), slice: (a, b) => ({ arrayBuffer: () => bytes(a, b) }), arrayBuffer: () => bytes() });
      if (out.length % 20 === 0) { say(_t("Looking… {0} so far", plural(out.length, _t("plural|file")))); await pause(); }
    }
  };
  for (const d of BOOK_PLACES) await walk(`${home}/${d}`, 0);
  // Only a PDF as long as a book is one.
  const list = []; let i = 0;
  for (const f of out) {
    if (!live()) return [];
    if (f.ebook) { list.push(f); continue; }
    if (++i % 5 === 0) say(_t("Checking PDFs: {0} of {1}", nf.format(i), nf.format(out.filter((x) => !x.ebook).length)));
    if (list.length > 3000 || !loadPdfJs) continue;
    try { const pdf = await (await loadPdfJs()).getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false }).promise, n = pdf.numPages; pdf.destroy?.(); if (n >= 48) list.push(f); } catch { /* locked or broken: not offered */ }
  }
  return list;
}
