// ---------------------------------------------------------------- Bibles read over the internet, with a key of the reader's own
// The ESV can be read here by someone who has asked Crossway for a key (free, api.esv.org). Their conditions, read on
// 2026-12-30, decide how this works:
//   - no more than 500 verses, or half of a book, are asked for at once, shown on a page or held. So one chapter is open
//     at a time, and a chapter that is more than half its book comes in parts. What is held is held in memory only.
//   - "The ESV text may not be used, accessed, or processed by any artificial intelligence (AI) system." So Explain and Ask
//     aren't offered on it, and a highlight's line in "My highlights" takes its words from the Bible that is on this device.
//   - every page names it and links to www.esv.org, and the words are never changed.
//   - the key is the reader's own. It stays in Obsidian's secret storage on this device and is sent to that service alone.
// The Bibles a reader connects from other services (services.js) work the same way, by those services' own rules.

const ONLINE = [{
  id: "net-esv", tag: "ESV", name: "English Standard Version", by: "Crossway", secret: "christian-open-library-bible-esv",
  host: "https://api.esv.org", keys: "https://api.esv.org/account/create-application/", site: "https://www.esv.org", most: 500, half: true, lang: "en",
  credit: "English Standard Version (ESV), © 2001 by Crossway",
  notice: "Scripture quotations marked “ESV” are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved.",
  counts: { "63.1": 15 }, // its Third John ends a verse later
  address: (b, c, a, z) => { const q = `${enName(b)} ${a ? `${c}:${a}-${z}` : c}`; return `/v3/passage/html/?q=${encodeURIComponent(q)}&include-passage-references=false&include-short-copyright=false&include-audio-link=false&include-book-titles=false&include-crossrefs=false`; },
  headers: (key) => ({ Authorization: `Token ${key}` }),
  read: (text, b, c) => chapterFromHtml((JSON.parse(text)?.passages || []).join("\n"), b, c),
}];

class OnlineError extends Error { constructor(kind, message) { super(message); this.kind = kind; } }

// ---- how long the books are

const LENGTHS = []; { let at = 0; for (const [, , n] of BOOKS) LENGTHS.push(Array.from({ length: n }, () => KJV_COUNTS.charCodeAt(at++) - 256)); }
const halfBook = (b, most) => Math.min(most, Math.floor(LENGTHS[b].reduce((x, y) => x + y, 0) / 2));

// ---- a chapter out of the web page a service sends

// The verses with their paragraphs, lines of poetry, headings and footnotes, in the form Library.setting() gives. A place
// inside a verse is counted in letters, without the spaces. Every word on the page ends up in a verse or in a note.
function chapterFromHtml(html, b, c) {
  const doc = new DOMParser().parseFromString(html, "text/html"), notes = new Map(), verses = [], events = new Map(), here = (b + 1) * 1000 + c;
  for (const box of doc.querySelectorAll(".footnotes")) {
    let id = "";
    const go = (n) => { for (const x of n.childNodes) {
      if (x.nodeType === 3) { if (id) notes.set(id, notes.get(id) + x.data); continue; }
      if (x.nodeType !== 1 || /^h\d$/i.test(x.localName) || x.matches(".footnote-ref")) continue;
      const a = x.matches("a[id]") ? x : x.matches(".footnote") ? x.querySelector("a[id]") : null;
      if (a) { id = a.id; notes.set(id, ""); } else if (/^(?:i|em)$/.test(x.localName)) { if (id) notes.set(id, `${notes.get(id)}*`); go(x); if (id) notes.set(id, `${notes.get(id)}*`); } else go(x);
    } };
    go(box); box.remove();
  }
  for (const [k, t] of notes) notes.set(k, t.replace(/\s+/g, " ").replace(/\*\*/g, "").trim());
  let V = null, n = 0, red = false, wide = false, wrong = false; const wait = [], heads = [];
  const put = (e) => { if (!events.has(V.v)) events.set(V.v, []); events.get(V.v).push({ n, ...e }); };
  const start = (v) => { V = { v, text: "", marks: [], xrefs: [], heads: heads.splice(0) }; n = 0; verses.push(V); if (red) put({ k: "C" }); };
  const say = (t) => {
    t = t.replace(/[\s\u00a0]+/g, " ");
    if (!t.trim()) { if (V && t) wide = true; return; }
    if (!V) return void (wrong = true);
    for (const x of heads.splice(0)) put({ k: x.kind, val: x.text });
    if ((wait.length || wide) && V.text && !V.text.endsWith(" ")) V.text += " ";
    for (const k of wait.splice(0)) put({ k });
    wide = false; if (!V.text || V.text.endsWith(" ")) t = t.replace(/^ /, "");
    V.text += t; n += t.replace(/\s/g, "").length;
  };
  const go = (node, verse) => { for (const x of node.childNodes) {
    if (x.nodeType === 3) { say(x.data); continue; }
    if (x.nodeType !== 1 || x.matches("script, style, audio, small.audio, .extra_text, .copyright")) continue;
    const at = /^v(\d{2})(\d{3})(\d{3})/.exec(x.id || "");
    if (at && x.matches("b, .verse-num, .chapter-num")) { if (+at[1] * 1000 + +at[2] !== here) wrong = true; else if (V?.v !== +at[3]) start(+at[3]); continue; }
    if (x.matches(".verse-num, .chapter-num")) continue;
    if (/^h[1-6]$/.test(x.localName)) { const text = x.textContent.replace(/[\s\u00a0]+/g, " ").trim(); if (text) heads.push({ kind: x.matches("h4, .psalm-title") ? "sub" : "head", text }); continue; }
    if (x.matches("sup.footnote, a.fn")) { const a = x.matches("a") ? x : x.querySelector("a"), to = (a?.getAttribute("href") || "").replace(/^#/, ""); if (V && notes.has(to)) V.marks.push({ n, kind: "n", val: to }); continue; }
    if (x.localName === "br") { wide = true; continue; }
    if (x.localName === "p") {
      const lines = !!x.querySelector(".line"); if (!lines && x.querySelector(":scope > a.copyright")) continue; // the line that names the version
      wait.length = 0; wait.push(lines ? "G" : "P"); go(x, lines); wide = true; continue;
    }
    if (x.matches(".line")) { const deep = `${x.className}`; wait.push(/declares/.test(deep) ? "D" : /indent-(?:2|3)|double/.test(deep) ? "J" : /indent/.test(deep) ? "I" : "L"); go(x, verse); wide = true; continue; }
    if (x.matches(".woc") && !red) { red = true; if (V) { for (const k of wait.splice(0)) { if (V.text && !V.text.endsWith(" ")) V.text += " "; put({ k }); } put({ k: "C" }); } go(x, verse); red = false; if (V) put({ k: "c" }); continue; }
    if (x.matches(".divine-name")) { say(x.textContent.toUpperCase()); continue; } // the service's own plain text has LORD here
    go(x, verse);
  } };
  go(doc.body, false);
  for (const v of verses) v.text = v.text.trim();
  return wrong || !verses.some((v) => v.text) ? null : { verses, events, notes };
}

// ---- one such Bible

class OnlineBible {
  constructor(lib, about) {
    this.lib = lib; this.app = lib.app; this.about = about; this.id = about.id;
    this.host = about.host;
    this.books = []; this.held = new Map(); this.coming = new Map(); this.pins = new Map(); this.asked = [];
  }
  get key() { try { return this.app.secretStorage?.getSecret(this.about.secret) || ""; } catch { return ""; } }
  set key(k) { this.app.secretStorage.setSecret(this.about.secret, k); }
  get ready() { return !!this.key; }
  // How many verses of a book may be asked for, shown or held at once.
  room(b) { return this.about.half ? halfBook(b, this.about.most) : this.about.most; }
  forget() { try { this.key = ""; this.app.secretStorage.deleteSecret?.(this.about.secret); } catch (e) { console.error("Library: key not removed", e); } this.books = []; this.held.clear(); this.coming.clear(); }

  versesIn(b, c) { return this.about.counts?.[`${b}.${c}`] || LENGTHS[b][c - 1] || 0; }
  // The parts a chapter comes in: [first, last] of each. Nearly always one.
  parts(b, c) {
    const n = this.versesIn(b, c), most = this.room(b), out = [];
    for (let v = 1; v <= n; v += most) out.push([v, Math.min(n, v + most - 1)]);
    return out;
  }
  partAt(b, c, v) { const l = this.parts(b, c); return l.find(([a, z]) => v >= a && v <= z) || l[v > 1 ? l.length - 1 : 0]; }

  async ask([b, c, a, z], key = this.key) {
    const { about } = this, now = Date.now();
    if (!key && !about.free) throw new OnlineError("key", _t("The {0} needs your key on this {1}. Add it in the plugin's settings.", about.tag, device()));
    if (noNet()) throw new OnlineError("offline", _t("The {0} is read over the internet, and there is no connection now.", about.tag));
    this.asked = this.asked.filter((t) => now - t < 6e4);
    if (this.asked.length >= 50) throw new OnlineError("rest", _t("That's a lot of chapters in one minute. Wait a moment, then try again."));
    this.asked.push(now);
    let r; try { r = await Promise.race([requestUrl({ url: this.host + about.address(b, c, a, z, key), headers: about.headers(key), throw: false }), new Promise((_, no) => setTimeout(() => no(new Error(_t("no answer"))), 25000))]); } catch { throw new OnlineError("offline", _t("The {0} couldn't be reached. Check your internet connection.", about.tag)); }
    if (r.status === 401 || r.status === 403) throw new OnlineError("key", _t("{0} didn't accept your key. Check it in the plugin's settings.", about.by));
    if (r.status === 429) throw new OnlineError("rest", _t("Your key has reached {0}'s limit for now. Try again later.", about.by));
    if (r.status === 404) throw new OnlineError("none", _t("The {0} doesn't have {1} {2}.", about.tag, bookName(b), c));
    if (r.status !== 200) throw new OnlineError("down", _t("The {0} couldn't be opened just now. Try again later.", about.tag));
    let got = null; try { if (r.text.length < 3e6) got = await about.read(r.text, b, c, this.lib); } catch (e) { console.error("Library: online Bible not read", e); }
    if (!got) throw new OnlineError("down", _t("The {0} sent something that couldn't be read.", about.tag));
    return got;
  }
  // Gets the part of a chapter with this verse in it, unless it is held.
  async need(b, c, v = 1) {
    const [a, z] = this.partAt(b, c, v), k = `${b}.${c}.${a}`, had = this.held.get(k);
    if (had) { this.held.delete(k); this.held.set(k, had); return had; }
    if (!this.coming.has(k)) this.coming.set(k, (async () => {
      return this.hold(k, b, c, await this.ask(this.parts(b, c).length === 1 && !oneChapter(b) ? [b, c] : [b, c, a, z]));
    })().finally(() => this.coming.delete(k)));
    return this.coming.get(k);
  }
  hold(k, b, c, got) {
    const x = { b, c, ...got, size: got.verses.length };
    this.held.set(k, x); this.lay(b, c);
    // The oldest go until no more is held than may be. A page being set up keeps its own until it stands.
    const sum = (f) => [...this.held.values()].reduce((s, y) => s + (f(y) ? y.size : 0), 0), over = () => sum(() => true) > this.about.most ? () => true : sum((y) => y.b === b) > this.room(b) ? (y) => y.b === b : null;
    for (let f; (f = over()); ) { const old = [...this.held].find(([j, y]) => j !== k && f(y)); if (!old) break; this.held.delete(old[0]); this.lay(old[1].b, old[1].c); }
    return x;
  }
  // The verses as every other Bible has them: books, chapters, verses.
  lay(b, c) {
    const out = []; for (const y of this.held.values()) if (y.b === b && y.c === c) for (const v of y.verses) out[v.v - 1] = v.text;
    if (out.length) (this.books[b] ??= [])[c - 1] = Array.from(out, (t) => t || ""); else if (this.books[b]) delete this.books[b][c - 1];
  }
  // The words of a passage that is copied: only its own verses, a part at a time. null when it is more than may be taken.
  async passage({ lo, hi }) {
    const A = uncode(lo), Z = uncode(hi), b = A.book, out = []; let n = 0; out[b] = [];
    for (let c = A.chapter; c <= Z.chapter; c++) n += Math.min(c === Z.chapter ? Z.v : 999, this.versesIn(b, c)) - (c === A.chapter ? A.v : 1) + 1;
    if (n > this.room(b)) { new Notice(this.about.half ? _t("{0} allows up to half of a book of the {1} at once. Choose a shorter passage.", this.about.by, this.about.tag) : _t("Up to {0} verses of the {1} can be copied at once. Choose a shorter passage.", this.about.most, this.about.tag), 8000); return []; }
    for (let c = A.chapter; c <= Z.chapter; c++) for (const [a, z] of this.parts(b, c)) {
      const from = c === A.chapter ? A.v : 1, to = c === Z.chapter ? Z.v : 999; if (z < from || a > to) continue;
      const list = (out[b][c - 1] ??= []); for (const v of (await this.need(b, c, a)).verses) if (v.v >= from && v.v <= to) list[v.v - 1] = v.text;
    }
    return out;
  }
  // Which Greek or Hebrew word stands behind each English one, worked out for the open chapter alone and never kept.
  async linksAt(b, c, v) {
    if (this.about.lang !== "en") return []; // a chapter is too little to go by in another language
    const x = [...this.held.values()].find((y) => y.b === b && y.c === c && y.verses.some((w) => w.v === v)); if (!x) return [];
    x.links ??= Promise.resolve(matchChapter(this.lib, b, c, x.verses)).catch((e) => { console.error("Library: words not matched", e); return []; });
    return (await x.links)?.[v - 1] || [];
  }
}

// ---- into the Library: such a Bible answers where the others do

function setUpOnline(plugin) { plugin.lib.online = new Map(ONLINE.map((x) => [x.id, new OnlineBible(plugin.lib, x)])); for (const x of plugin.data.services || []) try { putService(plugin, x); } catch (e) { console.error("Library: Bible service left out", e); } }
// The ones this device has a key for. Someone who has the same version of their own keeps to that.
const onlineBibles = (plugin, mine) => [...plugin.lib.online.values()].filter((o) => o.ready && !mine.some((y) => y.tag === o.about.tag) && !BIBLES.some((y) => y.tag === o.about.tag && !y.net)).map(({ about: { id, name, tag, lang } }) => ({ id, name, tag, own: true, net: true, lang: lang === "en" ? "" : lang }));
// And the ones that could be added with a key.
const onlineToAdd = (plugin) => ONLINE.filter((x) => !plugin.lib.online.get(x.id).ready && !BIBLES.some((y) => y.tag === x.tag) && !(plugin.data.myBibles || []).some((y) => y.tag === x.tag));
const isNet = (id) => !!BIBLE.get(id)?.net;
{
  const { bible, setting, linksAt } = Library.prototype;
  Object.assign(Library.prototype, {
    async bible(id) { return isNet(id) ? this.online.get(id).books : bible.call(this, id); },
    async setting(id, b, c) {
      if (!isNet(id)) return setting.call(this, id, b, c);
      const l = [...this.online.get(id).held.values()].filter((x) => x.b === b && x.c === c); return l.length ? l[l.length - 1] : null;
    },
    async linksAt(id, b, c, v) { return isNet(id) ? this.online.get(id).linksAt(b, c, v) : linksAt.call(this, id, b, c, v); },
  });
  const { section, grow } = Reader.prototype;
  Object.assign(Reader.prototype, {
    // No running on into the next chapter: a page may not hold more than it was given.
    async grow(d) { return this.bibles.some(isNet) ? undefined : grow.call(this, d); },
    async section(b, c) {
      const nets = this.bibles.filter(isNet); if (!nets.length) return section.call(this, b, c);
      const p = this.place, v = (p?.book === b && p.chapter === c && (p.from || p.at)) || 1, wrong = new Map(), all = nets.map((id) => this.lib.online.get(id));
      const get = () => Promise.all(all.map((o) => o.need(b, c, v).catch((e) => { if (!(e instanceof OnlineError)) console.error("Library: online Bible", e); wrong.set(o.id, e instanceof OnlineError ? e : new OnlineError("down", _t("The {0} couldn't be opened just now.", o.about.tag))); })));
      await get();
      const sec = await section.call(this, b, c);
      if (isNet(this.bibles[0]) && this.bibles.length === 1) {
        const e = wrong.get(this.bibles[0]); if (e) sec.el.replaceChildren(this.netTrouble(e));
      } else for (const [id, e] of wrong) { const cell = sec.el.querySelector(`.lib-row[data-v="1"] > p[data-tag="${BIBLE.get(id).tag}"]`); if (cell) cell.textContent = e.message; }
      if (nets.length === 1 && this.bibles.length === 1 && all[0].about.rtl) sec.el.dir = "rtl";
      sec.el.append(this.netFoot(b, c, v, all, wrong));
      return sec;
    },
    netTrouble(e) {
      const other = BIBLES.find((x) => !x.orig && !x.net), again = () => this.go({ ...this.place }, { keep: true });
      return h("div.lib-net-no", null, h("p.lib-own-p", { text: e.message }), h("p.lib-live-acts", null,
        e.kind === "key" ? h("button.lib-btn.lib-main", { type: "button", text: _t("Your key"), onclick: () => keyModal(this.view.plugin, this.lib.online.get(this.bibles[0]), again).open() }) : h("button.lib-btn.lib-main", { type: "button", text: _t("Try again"), onclick: again }),
        other ? h("button.lib-btn", { type: "button", text: _t("Read it in the {0}", other.name), onclick: () => this.go({ ...this.place, bibles: [other.id] }, { keep: true }) }) : ""));
    },
    // Where to read on, and whose words these are.
    netFoot(b, c, v, all, wrong) {
      const o = all.find((x) => !wrong.has(x.id) && x.parts(b, c).length > 1), to = (place, name) => h("button.lib-btn", { type: "button", text: name, onclick: () => this.go({ kind: "bible", from: 0, to: 0, ...place }, { keep: true }) }), rows = [];
      if (o) for (const [a, z] of o.parts(b, c)) if (!(v >= a && v <= z)) rows.push(to({ book: b, chapter: c, at: a }, a === z ? _t("Verse {0}", a) : _t("Verses {0} to {1}", a, z)));
      const name = (x) => refText({ book: x.book, chapter: x.chapter, from: 0, to: 0 }), was = nextChapter(b, c, -1), next = nextChapter(b, c, 1);
      if (was) rows.push(to(was, name(was))); if (next) rows.push(to(next, name(next)));
      return h("footer.lib-net-foot", null, h("div.lib-net-on", null, rows), all.map(({ about, said }) => h("p", { title: about.notice }, `${(said || about.credit).replace(/[\s.]+$/, "")}. `, about.site ? h("a", { href: about.site, text: about.site.replace("https://", "") }) : "")));
    },
  });
}

// ---- the key

class OnlineModal extends (Modal || class {}) {
  constructor(plugin, bible, done) { super(plugin.app); this.plugin = plugin; this.bible = bible; this.done = done; }
  onOpen() {
    const { bible, plugin, contentEl } = this, { about } = bible, said = h("p.lib-own-said", { role: "status" }), box = h("input.lib-ref-box", { type: "password", "aria-label": _t("Your {0} key", about.tag), placeholder: _t("Paste your key here"), autocomplete: "off", spellcheck: "false" }), go = h("button.lib-btn.lib-main", { type: "button", text: _t("Add the {0}", about.tag) });
    go.disabled = true; box.addEventListener("input", () => { go.disabled = !box.value.trim(); }); box.addEventListener("keydown", (e) => { if (e.key === "Enter" && !go.disabled) go.click(); });
    go.addEventListener("click", async () => {
      const key = box.value.trim().replace(/^Token\s+/i, ""); go.disabled = true; said.textContent = _t("Checking your key…");
      try {
        await bible.ask([42, 1, 1, 5], key);
        bible.key = key; if (bible.key !== key) throw new OnlineError("keep", _t("Your key couldn't be kept on this {0}. Update Obsidian, then try again.", device()));
        await plugin.findBibles(); this.close(); new Notice(_t("The {0} is ready.", about.tag)); this.done?.(bible.id);
      } catch (e) { if (!(e instanceof OnlineError)) console.error("Library: key", e); said.textContent = e.kind === "key" ? _t("{0} didn't accept that key. Copy it again and make sure all of it is there.", about.by) : e instanceof OnlineError ? e.message : _t("That didn't work. Try again."); go.disabled = false; }
    });
    contentEl.classList.add("lib-root", "lib-copy", "lib-own");
    contentEl.append(h("h2", { text: _t("Read the {0} here", about.tag) }),
      h("p.lib-own-p", { text: _t("{0} gives free keys for the {1} to people who read it for themselves. You need one of your own.", about.by, about.tag) }),
      h("ol.lib-net-steps", null, h("li", null, _t("Open "), h("a", { href: about.keys, text: _t("{0}'s page for keys", about.by) }), _t(". Make an account there if you have none.")), h("li", { text: _t("Fill in the form. Say it's for your own Bible reading in Obsidian.") }), h("li", { text: _t("Copy the key they give you and paste it here.") })),
      box, said, h("div.lib-copy-acts", null, go),
      h("p.lib-own-p", { text: _t("Your key stays on this {0}. The {1} comes a chapter at a time over the internet and isn't saved, so it needs a connection.", device(), about.tag) }));
  }
  onClose() { this.contentEl.replaceChildren(); }
}
function onlineSettings(el, tab) {
  const { plugin } = tab;
  for (const x of plugin.lib.online.values()) if (!x.about.service) {
    const { about } = x, on = !!x.key, row = new Setting(el).setName(_t("{0}, read online", about.name));
    row.setDesc(on ? about.notice : _t("With a free key of your own from {0}. It comes a chapter at a time and isn't saved on this {1}.", about.by, device()));
    if (on) row.addButton((b) => b.setButtonText(_t("Remove")).onClick(async () => { x.forget(); await plugin.findBibles(); tab.display(); }));
    row.addButton((b) => b.setButtonText(on ? _t("Change the key") : _t("Add")).onClick(() => new OnlineModal(plugin, x, () => tab.display()).open()));
  }
  serviceSettings(el, tab);
}
Object.assign(module.exports.test, { chapterFromHtml, OnlineBible, OnlineError, OnlineModal, ONLINE, halfBook });
