// ---------------------------------------------------------------- Bibles and study data that are added when wanted
// Each comes once, as one file, from the plugin's own page on GitHub, and stays in the plugin's folder. After that it
// works without the internet. A file whose fingerprint isn't the one in packs.js is not used.

const FREE = [
  ["bsb", "Berean Standard Bible", _t("Modern English, 2023")], ["kjv", "King James Version", "1769"],
  ["asv", "American Standard Version", "1901"], ["ylt", "Young's Literal Translation", _t("1898, word for word")], ["geneva", "Geneva Bible", _t("1599, in its old spelling")],
  ["darby", "Darby Bible", "1889"], ["webster", "Webster Bible", "1833"], ["douay", "Douay-Rheims Bible", _t("Catholic, Challoner's revision. The 66 books")],
  ["valera", "Reina-Valera", _t("1909, in Spanish")], ["nbv", "Nueva Biblia Viva", _t("2008, in Spanish, easy to read")], ["vulgate", _t("Latin Vulgate"), _t("Clementine edition. The 66 books")],
];
// Asked for by its license, CC BY-SA 4.0.
const NBV_CREDIT = _t("Biblica® Open Nueva Biblia Viva™, Copyright © 2006, 2008 by Biblica, Inc., CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0). “Biblica” is a trademark registered in the United States Patent and Trademark Office by Biblica, Inc. Used with permission. The original Work by its copyright holders is available for free at www.biblica.com and open.bible. Put into this plugin's own file format, under the same license, which Biblica has not endorsed: the words are unchanged, the tables in Numbers are set as lines and small capitals as capitals.");
const PACK_FILE = /^(?:(?:bibles|layout|links)\/[a-z]+\.json|(?:words|spanish)\/(?:\d\d|lexicon)\.json|xrefs\.json|dictionary\/(?:[a-z]|names)\.json|photo\/(?:det\.ort|rec\.ort|chars\.txt))$/;
const megabytes = (ids) => `${(ids.reduce((n, id) => n + (PACKS[id]?.size || 0), 0) / 1e6).toFixed(1)} MB`;

Object.assign(Library.prototype, {
  packAt(id) { return { url: `${EDITION.packs}/${id}.zip`, throw: false }; },
  // What is on its way is kept in `coming`, so that nothing starts the plugin again in the middle of it.
  addPack(id) { const p = this.fetchPack(id), all = (this.coming ??= new Set()), off = () => all.delete(p); all.add(p); p.then(off, off); return p; },
  async fetchPack(id) {
    const want = PACKS[id], { adapter } = this.app.vault, dir = this.plugin.manifest.dir;
    if (!want) throw new Error(_t("nothing is called {0}", id));
    if (typeof DecompressionStream === "undefined") throw Object.assign(new Error(_t("this system can't unpack a download")), { why: "old" });
    const { status, arrayBuffer } = await requestUrl(this.packAt(id));
    if (status !== 200) throw new Error(_t("the download answered {0}", status));
    const wrong = (why, m) => Object.assign(new Error(m), { why });
    const sum = [...new Uint8Array(await crypto.subtle.digest("SHA-256", arrayBuffer))].map((x) => x.toString(16).padStart(2, "0")).join("");
    if (sum !== want.sha) throw wrong("file", _t("the download isn't the file it should be"));
    // The file that says a pack is here is written last, so one that was cut off is fetched again.
    const last = (f) => /^(?:bibles\/|photo\/chars|(?:words|spanish)\/lexicon|dictionary\/names)/.test(f.name), files = await openZip(new Uint8Array(arrayBuffer), PACK_FILE);
    // Earlier versions kept the photo reader's programs here. They come with the plugin now.
    if (id === "photo") for (const f of ["ort.wasm", "heif.wasm", "det.onnx", "rec.onnx"]) if (await adapter.exists(`${dir}/photo/${f}`)) await adapter.remove(`${dir}/photo/${f}`).catch(() => {});
    try { for (const f of files.sort((a, b) => last(a) - last(b))) {
      const folder = f.name.includes("/") && `${dir}/${f.name.split("/")[0]}`;
      if (folder && !(await adapter.exists(folder))) await adapter.mkdir(folder);
      if (f.name.startsWith("photo/")) await adapter.writeBinary(`${dir}/${f.name}`, f.data.slice().buffer);
      else await adapter.write(`${dir}/${f.name}`, new TextDecoder().decode(f.data));
    } } catch (e) { console.error("Library: pack not written", id, e); throw wrong("disk", _t("the download couldn't be kept")); }
    (this.plugin.data.packs ??= {})[id] = want.sha.slice(0, 12); this.plugin.keep?.(); // which edition of it is here
    this.bibles.delete(id); this._set?.delete(id); this._links?.delete(id); this._prime = null; this._xrefs = null; this._lex = null; this._words = null; this.lemmas = null; this._webster = null;
    await this.plugin.findBibles();
  },
  async dropPack(id) {
    const { adapter } = this.app.vault;
    if (id === "dictionary") { for (const c of ["names", ..."abcdefghijklmnopqrstuvwxyz"]) if (await adapter.exists(this.asset(`dictionary/${c}.json`))) await adapter.remove(this.asset(`dictionary/${c}.json`)); await adapter.rmdir?.(this.asset("dictionary"), false).catch(() => {}); return this.plugin.findBibles(); }
    await adapter.remove(this.asset(`bibles/${id}.json`)); for (const d of ["layout", "links"]) if (await adapter.exists(this.asset(`${d}/${id}.json`))) await adapter.remove(this.asset(`${d}/${id}.json`)); this.bibles.delete(id); this._set?.delete(id); this._links?.delete(id); await this.plugin.findBibles();
  },
  has(id) { return id === "study" ? BIBLE.has("orig") : id === "spanish" ? !!this.spanishHere : id === "dictionary" ? !!this.websterHere : BIBLE.has(id) || (HOME.file === id && !this.plugin.bare); },
  toAdd() { return FREE.filter(([id]) => PACKS[id] && !this.has(id)); },
  webster1828() { return (this._webster ??= new Webster(this)); },
  // Passages that go with a verse, the best first, voted on by readers of openbible.info.
  async crossRefs(b, c, v) {
    this._xrefs ??= this.app.vault.adapter.read(this.asset("xrefs.json")).then(JSON.parse).catch(() => []);
    const out = [], l = (await this._xrefs)[b]?.[c - 1]?.[v - 1] || [];
    for (let i = 0; i < l.length; i += 2) { const at = uncode(l[i]); out.push({ book: at.book, chapter: at.chapter, from: at.v, to: l[i + 1] }); }
    return out;
  },
});

const whyNot = (e) => ({ file: _t("The file on the internet isn't the one this version needs. Update the plugin"), disk: _t("It couldn't be written. Check that there is room on this {0}", device()), old: Platform.isAndroidApp ? _t("This {0} needs a newer Android System WebView for that. Update it in the Play Store", device()) : _t("This {0} needs a newer system for that: iOS 16.4 or later. Update it in its Settings", device()) })[e?.why] || _t("Check your internet connection"); // continues: ", then try again."
// Gets what was asked for, and says so. True when it is here.
async function getPacks(plugin, ids, say = (t) => new Notice(t)) {
  for (const id of ids) {
    const name = FREE.find((x) => x[0] === id)?.[1] || (id === "dictionary" ? _t("Webster's Dictionary") : _t("the Greek and Hebrew"));
    say(_t("Getting {0}…", name));
    try { await plugin.lib.addPack(id); } catch (e) { console.error("Library: download", id, e); say(_t("{0}{1} couldn't be added. {2}, then try again.", name[0].toUpperCase(), name.slice(1), whyNot(e))); return false; }
  }
  return true;
}

// The Greek and Hebrew come after the Bible, while it is already being read. The foot of the sidebar says so.
const studyPacks = (lib) => ["study", ...(LANG === "es" ? ["spanish"] : [])].filter((id) => !lib.has(id)); // in Spanish, the words' meanings too
async function getStudy(plugin) {
  const want = studyPacks(plugin.lib); if (!want.length || plugin.getting) return;
  const views = () => { for (const { view } of plugin.app.workspace.getLeavesOfType(VIEW)) view?.showStatus?.(); };
  plugin.getting = _t("Adding the Greek and Hebrew"); plugin.missed = null; views();
  let here; plugin.studyHere = new Promise((r) => { here = r; });
  try { for (const id of want) await plugin.lib.addPack(id); } catch (e) { console.error("Library: download", e); plugin.missed = () => getStudy(plugin); }
  plugin.getting = ""; views(); here();
}

function bibleSettings(el, tab) {
  const { plugin } = tab, { lib } = plugin;
  new Setting(el).setName(_t("Bibles")).setHeading();
  for (const [id, name, about] of FREE.filter((x) => PACKS[x[0]])) {
    const row = new Setting(el).setName(name).setDesc(about), here = lib.has(id);
    if (here && (HOME.file === id || id === "bsb")) continue;
    row.addButton((b) => b.setButtonText(here ? _t("Remove") : _t("Add ({0})", megabytes([id]))).onClick(async () => { b.setDisabled(true); if (here) await lib.dropPack(id); else if (await getPacks(plugin, [id])) new Notice(_t("{0} is ready.", name)); tab.display(); }));
  }
  const study = studyPacks(lib);
  if (study.length) new Setting(el).setName(_t("Greek and Hebrew")).setDesc(study[0] === "study" ? _t("The original text word by word, with meanings and cross-references.") : _t("What the words mean, in Spanish.")).addButton((b) => b.setButtonText(_t("Add ({0})", megabytes(study))).onClick(async () => { b.setDisabled(true); await getPacks(plugin, study); tab.display(); }));
  if (!PACKS.dictionary) return;
  const here = lib.has("dictionary");
  new Setting(el).setName(WEBSTER).setDesc(_t("62,000 English words with the meanings they had then. It opens when you look a word up. Typed by Akai Tsurugi, with corrections from the printed book, CC BY-SA 4.0.")).addButton((b) => b.setButtonText(here ? _t("Remove") : _t("Add ({0})", megabytes(["dictionary"]))).onClick(async () => { b.setDisabled(true); if (here) await lib.dropPack("dictionary"); else if (await getPacks(plugin, ["dictionary"])) new Notice(_t("Webster's Dictionary is ready.")); tab.display(); }));
}

Object.assign(module.exports.test, { getStudy });
