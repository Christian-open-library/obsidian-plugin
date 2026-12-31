// ---------------------------------------------------------------- PDFs already in the vault
// The words of each PDF are taken out once, a page at a time in the background, and kept in the plugin's own folder.
// From then on it is searched, cited by verse and opened here like any other book. The PDF itself is never changed.

const PDF = /\.pdf$/i, PDF_MOST = 2e8;
// Page by page to paragraphs, without the running heads and page numbers.
function pdfPages(pages) {
  const bare = (t) => t.replace(/[\divxlc]+\b/gi, "").replace(/\W+/g, "").toLowerCase(), seen = new Map(), edge = (p) => [...p.slice(0, 2), ...p.slice(-2)];
  for (const p of pages) for (const k of new Set(edge(p).map((l) => bare(l.text)))) seen.set(k, (seen.get(k) || 0) + 1);
  const often = Math.max(3, pages.length * 0.12), out = [];
  pages.forEach((p, i) => {
    const ends = new Set(edge(p)), lines = p.filter((l) => !(ends.has(l) && (!bare(l.text) || seen.get(bare(l.text)) >= often)));
    const gaps = lines.slice(1).map((l, k) => Math.abs(lines[k].y - l.y)).filter((g) => g > 1).sort((a, b) => a - b), gap = gaps[gaps.length >> 1] || 12, left = [...lines.map((l) => l.x)].sort((a, b) => a - b)[lines.length >> 2] || 0;
    let text = "";
    lines.forEach((l, k) => {
      const t = l.text.replace(/\s+/g, " ").trim(), was = lines[k - 1]; if (!t) return;
      const fresh = was && (Math.abs(was.y - l.y) > gap * 1.45 || (l.x - left > 7 && l.x - left < 60 && was.x - left < 7) || Math.abs(was.size - l.size) > 1.6);
      if (!text) text = t; else if (fresh) text += `\n\n${t}`; else if (/\p{Ll}[-\u00ad\u2010]$/u.test(text) && /^\p{Ll}/u.test(t)) text = text.slice(0, -1) + t; else text += ` ${t}`;
    });
    if (text) out.push(`###### Page ${i + 1}\n\n${text.replace(/([\\*_`<[\]~])/g, "\\$1").replace(/^([#>|])/gm, "\\$1").replace(/^(\d{1,3})([.)])(?= )/gm, "$1\\$2")}`);
  });
  return out.join("\n\n");
}
async function pdfText(buf, live = () => true) {
  const pdf = await (await loadPdfJs()).getDocument({ data: buf, isEvalSupported: false }).promise, pages = [];
  try {
    let letters = 0;
    for (let n = 1; n <= pdf.numPages && live(); n++) {
      const page = await pdf.getPage(n), lines = []; let now = null;
      for (const x of (await page.getTextContent()).items) {
        const [a, b, , , at, y] = x.transform || []; if (y == null || !x.str?.trim()) continue;
        const size = Math.hypot(a, b);
        if (now && Math.abs(now.y - y) < Math.max(3, size * 0.45) && at > now.end - size * 2) { now.text += (at - now.end > size * 0.12 && !/\s$/.test(now.text) ? " " : "") + x.str; now.end = at + x.width; } else lines.push(now = { y, x: at, size, text: x.str, end: at + x.width });
      }
      letters += lines.reduce((s, l) => s + l.text.length, 0); pages.push(lines); page.cleanup?.();
      if (n === 25 && letters < 400) return ""; // pictures of pages, with no words in them
      if (n % 10 === 0) await pause();
    }
    return letters < Math.min(300, pdf.numPages * 30) ? "" : pdfPages(pages);
  } finally { pdf.destroy?.(); }
}
const PDF_TIME = 3e5;
class Pdfs {
  constructor(plugin) { this.plugin = plugin; this.here = new Map(); this.kept = null; this.later = new Set(); }
  get dir() { return this.plugin.lib.asset("pdf"); }
  nameOf(f) { let a = 0x811c9dc5, b = 7; for (const c of f.path) { a = Math.imul(a ^ c.charCodeAt(0), 0x01000193) >>> 0; b = (Math.imul(b, 31) + c.charCodeAt(0)) >>> 0; } return `${a.toString(36)}${b.toString(36)}-${Math.round(f.stat.mtime).toString(36)}`; }
  all() { return (this.plugin.app.vault.getFiles?.() || []).filter((f) => PDF.test(f.path) && f.stat.size < PDF_MOST && sourceOf(f.path.replace(PDF, ".md"))); }
  // The ones whose words are here.
  files() { return this.kept && !this.plugin.data.noPdfs ? this.all().filter((f) => this.kept.get(this.nameOf(f))) : []; }
  async start() {
    const { adapter } = this.plugin.app.vault; this.kept = new Map();
    if (await adapter.exists(this.dir)) for (const p of (await adapter.list?.(this.dir))?.files || []) { const m = /([^/]+?)(\.none)?\.txt$/.exec(p); if (m) this.kept.set(m[1], !m[2]); }
  }
  async read(path) { const f = this.plugin.app.vault.getAbstractFileByPath(path); if (!f) throw new Error(_t("{0} is no longer in the vault", path)); if (!this.kept) await this.start(); return this.plugin.app.vault.adapter.read(`${this.dir}/${this.nameOf(f)}.txt`); }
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
      const names = new Set(this.all().map((f) => this.nameOf(f)));
      for (const [n, words] of this.kept) if (!names.has(n)) { await adapter.remove(`${this.dir}/${n}${words ? "" : ".none"}.txt`).catch(() => {}); this.kept.delete(n); }
      const todo = this.all().filter((f) => !this.kept.has(this.nameOf(f)) && !this.later.has(this.nameOf(f))).sort((a, b) => a.stat.size - b.stat.size); let fresh = 0;
      if (todo.length && !(await adapter.exists(this.dir))) await adapter.mkdir(this.dir);
      for (const [i, f] of todo.entries()) {
        if (this.stopped || this.plugin.data.noPdfs) break;
        this.progress = todo.length > 2 ? { done: i, of: todo.length } : null; lib.tell();
        // One page may take five minutes and a whole book an hour. One that never finishes, broken or made to be so, is left, and
        // for good after the third time. The time a computer sleeps doesn't count.
        const name = this.nameOf(f), LATE = {}; let spent = 0, all = 0, was = Date.now(), clock;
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
        await adapter.write(`${this.dir}/${name}${text ? "" : ".none"}.txt`, text); this.kept.set(name, !!text);
        if (text && ++fresh % 8 === 0) await lib.refresh();
        await new Promise((r) => setTimeout(r, 150));
      }
      if (fresh || todo.length) await lib.refresh();
    } finally { this.running = false; this.progress = null; lib.tell(); }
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
  plugin.pdfs = new Pdfs(plugin); plugin.register(() => { plugin.pdfs.stopped = true; });
  let soon; const again = (f) => { if (f && PDF.test(f.path)) { clearTimeout(soon); soon = setTimeout(() => plugin.pdfs.run(), 4000); } };
  plugin.app.workspace.onLayoutReady(() => { soon = setTimeout(() => plugin.pdfs.run(), 15000); for (const ev of ["create", "modify", "delete", "rename"]) plugin.registerEvent(plugin.app.vault.on(ev, again)); });
}
Object.assign(module.exports.test, { pdfPages, pdfText });
