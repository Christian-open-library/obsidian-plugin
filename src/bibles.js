// ---------------------------------------------------------------- Bibles and study data that are added when wanted
// Each comes once, as one file, from the plugin's own page on GitHub, and stays in the plugin's folder. After that it
// works without the internet. A file whose fingerprint isn't the one in packs.js is not used.

const FREE = [
  ["bsb", "Berean Standard Bible", "Modern English, 2023"], ["kjv", "King James Version", "1769"],
  ["asv", "American Standard Version", "1901"], ["ylt", "Young's Literal Translation", "1898, word for word"], ["geneva", "Geneva Bible", "1599, in its old spelling"],
  ["darby", "Darby Bible", "1889"], ["webster", "Webster Bible", "1833"], ["douay", "Douay-Rheims Bible", "Catholic, Challoner's revision. The 66 books"],
  ["valera", "Reina-Valera", "1909, in Spanish"], ["vulgate", "Latin Vulgate", "Clementine edition. The 66 books"],
];
const PACK_FILE = /^(?:(?:bibles|layout|links)\/[a-z]+\.json|words\/(?:\d\d|lexicon)\.json|xrefs\.json|photo\/(?:det\.ort|rec\.ort|chars\.txt))$/;
const megabytes = (ids) => `${(ids.reduce((n, id) => n + (PACKS[id]?.size || 0), 0) / 1e6).toFixed(1)} MB`;

Object.assign(Library.prototype, {
  packAt(id) { return { url: `${EDITION.packs}/${id}.zip`, throw: false }; },
  async addPack(id) {
    const want = PACKS[id], { adapter } = this.app.vault, dir = this.plugin.manifest.dir;
    if (!want) throw new Error(`nothing is called ${id}`);
    if (typeof DecompressionStream === "undefined") throw Object.assign(new Error("this system can't unpack a download"), { why: "old" });
    const { status, arrayBuffer } = await requestUrl(this.packAt(id));
    if (status !== 200) throw new Error(`the download answered ${status}`);
    const wrong = (why, m) => Object.assign(new Error(m), { why });
    const sum = [...new Uint8Array(await crypto.subtle.digest("SHA-256", arrayBuffer))].map((x) => x.toString(16).padStart(2, "0")).join("");
    if (sum !== want.sha) throw wrong("file", "the download isn't the file it should be");
    // The file that says a pack is here is written last, so one that was cut off is fetched again.
    const last = (f) => /^(?:bibles\/|photo\/chars|words\/lexicon)/.test(f.name), files = await openZip(new Uint8Array(arrayBuffer), PACK_FILE);
    // Earlier versions kept the photo reader's programs here. They come with the plugin now.
    if (id === "photo") for (const f of ["ort.wasm", "heif.wasm", "det.onnx", "rec.onnx"]) if (await adapter.exists(`${dir}/photo/${f}`)) await adapter.remove(`${dir}/photo/${f}`).catch(() => {});
    try { for (const f of files.sort((a, b) => last(a) - last(b))) {
      const folder = f.name.includes("/") && `${dir}/${f.name.split("/")[0]}`;
      if (folder && !(await adapter.exists(folder))) await adapter.mkdir(folder);
      if (f.name.startsWith("photo/")) await adapter.writeBinary(`${dir}/${f.name}`, f.data.slice().buffer);
      else await adapter.write(`${dir}/${f.name}`, new TextDecoder().decode(f.data));
    } } catch (e) { console.error("Library: pack not written", id, e); throw wrong("disk", "the download couldn't be kept"); }
    (this.plugin.data.packs ??= {})[id] = want.sha.slice(0, 12); this.plugin.keep?.(); // which edition of it is here
    this.bibles.delete(id); this._set?.delete(id); this._links?.delete(id); this._prime = null; this._xrefs = null; this._lex = null; this._words = null;
    await this.plugin.findBibles();
  },
  async dropPack(id) { const { adapter } = this.app.vault; await adapter.remove(this.asset(`bibles/${id}.json`)); for (const d of ["layout", "links"]) if (await adapter.exists(this.asset(`${d}/${id}.json`))) await adapter.remove(this.asset(`${d}/${id}.json`)); this.bibles.delete(id); this._set?.delete(id); this._links?.delete(id); await this.plugin.findBibles(); },
  has(id) { return id === "study" ? BIBLE.has("orig") : BIBLE.has(id) || (HOME.file === id && !this.plugin.bare); },
  toAdd() { return FREE.filter(([id]) => PACKS[id] && !this.has(id)); },
  // Passages that go with a verse, the best first, voted on by readers of openbible.info.
  async crossRefs(b, c, v) {
    this._xrefs ??= this.app.vault.adapter.read(this.asset("xrefs.json")).then(JSON.parse).catch(() => []);
    const out = [], l = (await this._xrefs)[b]?.[c - 1]?.[v - 1] || [];
    for (let i = 0; i < l.length; i += 2) { const at = uncode(l[i]); out.push({ book: at.book, chapter: at.chapter, from: at.v, to: l[i + 1] }); }
    return out;
  },
});

const whyNot = (e) => ({ file: "The file on the internet isn't the one this version needs. Update the plugin", disk: `It couldn't be written. Check that there is room on this ${device()}`, old: Platform.isAndroidApp ? `This ${device()} needs a newer Android System WebView for that. Update it in the Play Store` : `This ${device()} needs a newer system for that: iOS 16.4 or later. Update it in its Settings` })[e?.why] || "Check your internet connection"; // continues: ", then try again."
// Gets what was asked for, and says so. True when it is here.
async function getPacks(plugin, ids, say = (t) => new Notice(t)) {
  for (const id of ids) {
    const name = FREE.find((x) => x[0] === id)?.[1] || "the Greek and Hebrew";
    say(`Getting ${name}…`);
    try { await plugin.lib.addPack(id); } catch (e) { console.error("Library: download", id, e); say(`${name[0].toUpperCase()}${name.slice(1)} couldn't be added. ${whyNot(e)}, then try again.`); return false; }
  }
  return true;
}

// The Greek and Hebrew come after the Bible, while it is already being read. The foot of the sidebar says so.
async function getStudy(plugin) {
  if (plugin.lib.has("study") || plugin.getting) return;
  const views = () => { for (const { view } of plugin.app.workspace.getLeavesOfType(VIEW)) view?.showStatus?.(); };
  plugin.getting = "Adding the Greek and Hebrew"; plugin.missed = null; views();
  let here; plugin.studyHere = new Promise((r) => { here = r; });
  try { await plugin.lib.addPack("study"); } catch (e) { console.error("Library: download", e); plugin.missed = () => getStudy(plugin); }
  plugin.getting = ""; views(); here();
}

function bibleSettings(el, tab) {
  const { plugin } = tab, { lib } = plugin;
  new Setting(el).setName("Bibles").setHeading();
  for (const [id, name, about] of FREE.filter((x) => PACKS[x[0]])) {
    const row = new Setting(el).setName(name).setDesc(about), here = lib.has(id);
    if (here && (HOME.file === id || id === "bsb")) continue;
    row.addButton((b) => b.setButtonText(here ? "Remove" : `Add (${megabytes([id])})`).onClick(async () => { b.setDisabled(true); if (here) await lib.dropPack(id); else if (await getPacks(plugin, [id])) new Notice(`${name} is ready.`); tab.display(); }));
  }
  if (!lib.has("study")) new Setting(el).setName("Greek and Hebrew").setDesc("The original text word by word, with meanings and cross-references.").addButton((b) => b.setButtonText(`Add (${megabytes(["study"])})`).onClick(async () => { b.setDisabled(true); await getPacks(plugin, ["study"]); tab.display(); }));
}
