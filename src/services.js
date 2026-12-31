// ---------------------------------------------------------------- a Bible service of the reader's own choosing

// Someone with a key for a Bible service connects it here: API.Bible, which has many versions, or any other service that gives
// a chapter at an address. No Bible and no such address comes with the plugin. Which Bibles a key opens, and what may be done
// with them, is between its owner and the service. What the plugin does is the same for all of them:
//   - a chapter at a time, held in memory only and never more than 500 verses, nothing written to disk or to a note
//   - no Explain or Ask, because most publishers don't allow AI on their text
//   - the words as they came, with the service's own line about whose they are
//   - the key stays in Obsidian's secret storage on this device, kept with the address it is for, and goes nowhere else

const API_BIBLE = "https://rest.api.bible", HELD = 500;
const CODES = Object.entries(USFM).reduce((l, [k, b]) => { l[b] = k; return l; }, []);
// Only a safe connection, or a program on this same device.
const safeHost = (address) => { try { const u = new URL(String(address).replace(/\{\w+\}/g, "1")); return (u.protocol === "https:" || (u.protocol === "http:" && /^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname))) && !u.username && /^[^/?#]*:\/\/[^/?#{}]+(?:[/?#]|$)/.test(address) ? u.origin : ""; } catch { return ""; } };
const fillIn = (t, b, c, key) => t.replace(/\{(\w+)\}/g, (all, k) => ({ book: encodeURIComponent(enName(b)), code: CODES[b], number: b + 1, chapter: c, key: encodeURIComponent(key) })[k] ?? all);
const headerOf = (line, key) => { const m = /^\s*([\w-]+)\s*:\s*(\S[^\r\n]*?)\s*$/.exec(line || ""); return m ? { [m[1]]: m[2].replace("{key}", key) } : {}; };

// What the plugin keeps about one: { id, kind: "apibible" or "own", name, tag, lang, rtl, bible, address, header, credit }
function serviceAbout(x) {
  const api = x.kind === "apibible", at = api ? API_BIBLE : safeHost(x.address); if (!at) throw new Error(_t("not a safe address"));
  return {
    id: x.id, tag: x.tag, name: x.name, by: api ? "API.Bible" : new URL(at).hostname, service: true, lang: x.lang || "en", rtl: !!x.rtl, most: HELD, host: api ? at : "", origin: at,
    secret: `christian-open-library-bible-${api ? "api-bible" : x.id}`, free: !api && !x.key, site: api ? "https://api.bible" : "", credit: x.credit || x.name, notice: x.credit || x.name,
    address: (b, c, a, z, key) => (api ? `/v1/bibles/${encodeURIComponent(x.bible)}/chapters/${CODES[b]}.${c}?content-type=html&include-notes=true&include-titles=true&include-chapter-numbers=false&include-verse-numbers=true&include-verse-spans=false` : fillIn(x.address, b, c, key)),
    headers: (key) => (api ? { "api-key": key } : key && !x.address.includes("{key}") ? headerOf(x.header || "Authorization: Bearer {key}", key) : {}),
    read: (text, b, c, lib) => chapterFromAnswer(text, b, c, lib),
  };
}
class ServiceBible extends OnlineBible {
  // A key is kept with the address it was given for, so that a changed settings file can't send it to another.
  get key() { try { const x = JSON.parse(super.key || "null"); return x?.at === this.about.origin ? x.key : ""; } catch { return ""; } }
  set key(k) { super.key = k ? JSON.stringify({ at: this.about.origin, key: k }) : ""; }
  get ready() { return this.about.free || !!this.key; }
  forget() { const shared = [...this.lib.online.values()].some((o) => o !== this && o.about.secret === this.about.secret); if (shared) { this.books = []; this.held.clear(); this.coming.clear(); } else super.forget(); }
  async ask(at, key) {
    const got = await super.ask(at, key); if (got.credit) this.said = got.credit;
    if (got.token) this.tell(got.token);
    return got;
  }
  // API.Bible asks every app to report back which chapters were opened, by the mark that came with each. No name goes along.
  tell(token) {
    const KEY = "christian-open-library-bible-device", id = () => crypto.randomUUID(); let device = this.app.loadLocalStorage?.(KEY); if (!device) this.app.saveLocalStorage?.(KEY, (device = id()));
    this.lib.online.visit ??= id(); requestUrl({ url: `https://fums.api.bible/f3?t=${encodeURIComponent(token)}&dId=${device}&sId=${this.lib.online.visit}`, throw: false }).catch(() => {});
  }
}
const putService = (plugin, x) => { const o = new ServiceBible(plugin.lib, serviceAbout(x)); plugin.lib.online.set(x.id, o); return o; };

// ---- a chapter out of whatever a service sends

const VERSE_CLASS = /^(?:v|vn|verse|verse-?num(?:ber)?|versenum|v-num|yv-v|yv-vlbl)$/i, digits = (t) => /^[\s\u00a0[(]*(\d{1,3})(?:\s*[-–]\s*\d{1,3})?[\s\u00a0\]).:]*$/.exec(t || "")?.[1];
// Words of each verse out of a web page, with its paragraphs, lines, headings and notes as hidden marks (pages.js).
function versesFromPage(html, b, c, put) {
  const doc = new DOMParser().parseFromString(html, "text/html"); let v = 0, said = "", before = "", wrong = false;
  const end = () => { if (v && said) put(v, said); said = ""; }, begin = (n) => { end(); v = n; said = before; before = ""; }, mark = (t) => { if (v) said += t; else before += t; };
  const go = (n) => { for (const x of n.childNodes) {
    if (x.nodeType === 3) { if (v) said += x.data; continue; }
    if (x.nodeType !== 1 || /^(?:script|style|audio|button|nav|footer|template)$/.test(x.localName)) continue;
    const where = /^(\w+)[ .](\d+)[:.]/.exec(x.dataset.sid || ""), num = +(x.dataset.number || x.dataset.verse || (x.matches(".yv-v") && x.getAttribute("v")) || digits(x.textContent) || 0), named = [...x.classList].some((y) => VERSE_CLASS.test(y));
    if (num && num < 180 && (named || (x.matches("sup, b") && digits(x.textContent) && !x.querySelector("a[href]"))) && (digits(x.textContent) || !x.textContent.trim())) {
      if (where && (anyBook(where[1]) !== b || +where[2] !== c)) wrong = true;
      if (named ? num !== v : num > v && num <= v + 4) begin(num); continue;
    }
    if (named && (x.dataset.number || x.dataset.verse) && num < 180) { if (num !== v) begin(num); go(x); if (v) said += " "; continue; } // the whole verse in one piece
    if (x.matches(".c, .chapter-num, .chapternum") && digits(x.textContent)) continue;
    const name = usfmName(x, "html"), mean = pageMark(name) || (/^h[1-6]$/.test(x.localName) ? "h" : x.localName === "p" ? "P" : "");
    if (mean === "-") continue;
    if (mean === "n") { const t = xmlNote(x, "html"); if (t) mark(hide("n", t)); }
    else if (mean === "x") { const t = xmlNote(x, "html"); if (t) mark(hide("x", t)); }
    else if ("huwl".includes(mean) && mean) { if (x.textContent.trim()) mark(hide(mean, x.textContent)); }
    else if (mean === "C" || mean === "A") { mark(hide(mean)); go(x); mark(hide(mean.toLowerCase())); }
    else if (mean) { mark(` ${hide(mean)}`); go(x); mark(" "); }
    else if (x.matches(".nd, .divine-name")) { if (v) said += x.textContent.toUpperCase(); }
    else { const gap = /^(?:br|div|li|tr|td|section)$/.test(x.localName); if (gap && v) said += " "; go(x); if (gap && v) said += " "; }
  } };
  go(doc.body); end(); return !wrong;
}
const plainWords = (t) => { t = String(t); if (!/[<&]/.test(t)) return t; const d = new DOMParser().parseFromString(t.replace(/<S>\d+<\/S>/g, ""), "text/html"); for (const x of d.querySelectorAll("sup, script, style")) x.remove(); return d.body.textContent; };
const one = (x, ...names) => { for (const k of names) if (x?.[k] !== undefined && x[k] !== null) return x[k]; };
function versesFromText(t, b, c, put) {
  if (/<(?:p|div|span|sup|h\d|b)\b/i.test(t)) return versesFromPage(t, b, c, put);
  let was = 0; for (const [, n, words] of t.matchAll(/\[(\d{1,3})\]([^[]*(?:\[(?!\d{1,3}\])[^[]*)*)/g)) if (+n > was) { was = +n; const l = words.split(/\n[ \t\u00a0]*\n/); put(was, l.map((x, i) => (i && x.trim() ? ` ${hide("P")}${x}` : x)).join("")); }
  return true;
}
// Verses in a list: { verse, text }, or the chapter of the Free Use Bible API, with headings and footnotes between them.
function versesFromList(l, b, c, put, notes) {
  let before = "", hit = false;
  const words = (x) => (typeof x === "string" ? plainWords(x) : Array.isArray(x) ? x.map(words).join(" ") : !x || typeof x !== "object" ? "" : x.noteId !== undefined ? (notes.has(x.noteId) ? hide("n", notes.get(x.noteId)) : "") : x.heading ? hide("h", String(x.heading)) : x.lineBreak ? " " : typeof x.text === "string" ? `${x.poem ? ` ${hide("LIJ"[Math.min(+x.poem || 1, 3) - 1])}` : ""}${x.wordsOfJesus ? hide("C") : ""}${plainWords(x.text)}${x.wordsOfJesus ? hide("c") : ""}` : "");
  for (const x of l) {
    if (!x || typeof x !== "object") continue;
    if (/heading|subtitle/.test(x.type)) { before += hide(x.type === "heading" ? "h" : "u", plainWords([one(x, "content", "text")].flat().map((y) => (typeof y === "string" ? y : y?.text || "")).join(" "))); continue; }
    if (/break|paragraph/.test(x.type)) { before += hide("P"); continue; }
    const n = parseInt(one(x, "verse", "verse_number", "verseNumber", "verse_nr", "number", "num", "v", "nr")), t = one(x, "text", "content", "verse_text", "t", "words"), its = one(x, "chapter", "chapter_number", "c"), book = one(x, "book_id", "book_name", "book");
    if (!(n > 0 && n < 180) || t === undefined || (/^\d+$/.test(its) && +its !== c)) continue;
    if (typeof book === "string" && anyBook(book) >= 0 && anyBook(book) !== b) continue;
    const w = words(t); if (w.trim()) { put(n, before + w); before = ""; hit = true; }
  }
  return hit;
}
// null when no verse of that chapter can be found in it.
async function chapterFromAnswer(text, b, c, lib) {
  let j, said = [], credit = "", token = ""; const put = (v, t) => { said[v - 1] = said[v - 1] ? `${said[v - 1]} ${t}` : t; }, some = () => said.some((t) => t && unhide(t).trim());
  try { j = JSON.parse(text); } catch { j = text; }
  const from = (x, deep = 0) => {
    if (deep > 6 || x === null || x === undefined) return false;
    if (typeof x === "string") { if (x.length < 8) return false; const right = versesFromText(x, b, c, put); if (!right) said = []; return some(); }
    if (typeof x !== "object") return false;
    if (Array.isArray(x)) return versesFromList(x, b, c, put, notes) || x.some((y) => from(y, deep + 1));
    const k = Object.keys(x); if (k.length && k.every((y) => /^\d{1,3}$/.test(y)) && k.some((y) => typeof x[y] === "string")) { for (const y of k) if (typeof x[y] === "string") put(+y, plainWords(x[y])); return some(); }
    const first = ["data", "chapter", "content", "verses", "passages", "passage", "html", "text", "body", "results"].filter((y) => y in x); return [...first, ...k.filter((y) => !first.includes(y) && typeof x[y] === "object")].some((y) => from(x[y], deep + 1));
  }, notes = new Map((j?.chapter?.footnotes || []).map((x) => [x.noteId, plainWords(x.text || "")]));
  if (!from(j)) return null;
  for (const x of [j?.data?.copyright, j?.copyright, j?.data?.attribution]) if (typeof x === "string" && !credit) credit = plainWords(x).replace(/\s+/g, " ").trim().slice(0, 600);
  if (typeof j?.meta?.fumsToken === "string") token = j.meta.fumsToken;
  const books = []; books[b] = []; books[b][c - 1] = Array.from(said, (t) => (t || "").replace(/\s+([,.;:!?])/g, "$1"));
  const all = takeMarks(books), [marks, heads, feet, refs] = all[`${b + 1}.${c}`] || [""], got = setPage(books[b][c - 1], all.paras || /\d[LIJ]/.test(marks) ? marks : `${await lib.lentParas(b, c)} ${marks}`, heads, feet, refs);
  return got.verses.length ? { ...got, credit, token } : null;
}

// ---- connecting one

const LANGS = { eng: "en", spa: "es", fra: "fr", fre: "fr", deu: "de", ger: "de", por: "pt", ita: "it", nld: "nl", grc: "el", ell: "el", hbo: "he", heb: "he", arb: "ar", ara: "ar", lat: "la" };
class ServiceModal extends (Modal || class {}) {
  constructor(plugin, done, old = null) { super(plugin.app); this.plugin = plugin; this.done = done; this.old = old; }
  onOpen() { this.contentEl.classList.add("lib-root", "lib-copy", "lib-own"); if (this.old) return this.again(); this.draw("apibible"); }
  onClose() { this.contentEl.replaceChildren(); }
  box(label, value = "", more = {}) { const i = h("input.lib-ref-box", { type: "text", "aria-label": label, placeholder: label, autocomplete: "off", spellcheck: "false", ...more }); i.value = value; return i; }
  // A button that works on something and says so. What goes wrong is said in its place.
  act(text, said, work) { const go = h("button.lib-btn.lib-main", { type: "button", text }); go.addEventListener("click", async () => { go.disabled = true; said.textContent = _t("One moment…"); try { await work(); if (said.isConnected && said.textContent === _t("One moment…")) said.textContent = ""; } catch (e) { if (!(e instanceof OnlineError)) console.error("Library: Bible service", e); said.textContent = e instanceof OnlineError ? e.message : _t("That didn't work. Try again."); } go.disabled = false; }); return go; }
  draw(kind) {
    const pick = h("select.lib-net-pick", { "aria-label": _t("Which service") }, h("option", { value: "apibible", text: "API.Bible" }), h("option", { value: "own", text: _t("Another service") })); pick.value = kind; pick.addEventListener("change", () => this.draw(pick.value));
    this.contentEl.replaceChildren(h("h2", { text: _t("Connect a Bible service") }), h("p.lib-own-p", { text: _t("Read a Bible here with a key of your own. Use one you have permission to read.") }), pick, ...(kind === "own" ? this.other() : this.apiBible()),
      h("p.lib-own-p", { text: _t("Your key stays on this {0}. Chapters come one at a time over the internet and aren't saved.", device()) }));
  }
  apiBible() {
    const said = h("p.lib-own-said", { role: "status" }), had = [...this.plugin.lib.online.values()].find((o) => o.about.secret.endsWith("-api-bible") && o.key)?.key || "", key = this.box(_t("Paste your key here"), had, { type: "password" }), list = h("select.lib-net-pick", { "aria-label": _t("Your Bibles"), hidden: true }), acts = h("div.lib-copy-acts");
    let found = []; const find = this.act(_t("Show my Bibles"), said, async () => {
      const k = key.value.trim(); if (!k) throw new OnlineError("key", _t("Paste your key first.")); if (noNet()) throw new OnlineError("offline", _t("There is no internet connection now."));
      let r; try { r = await requestUrl({ url: `${API_BIBLE}/v1/bibles?include-full-details=true`, headers: { "api-key": k }, throw: false }); } catch { throw new OnlineError("offline", _t("API.Bible couldn't be reached. Check your internet connection.")); }
      if (r.status === 401 || r.status === 403) throw new OnlineError("key", _t("API.Bible didn't accept that key. Copy it again and make sure all of it is there.")); if (r.status !== 200) throw new OnlineError("down", _t("API.Bible couldn't be opened just now. Try again later."));
      found = (JSON.parse(r.text)?.data || []).filter((x) => typeof x?.id === "string"); if (!found.length) throw new OnlineError("none", _t("There are no Bibles on that key yet. Choose some on API.Bible's website first."));
      const name = (x) => String(x.nameLocal || x.name || x.id), en = (x) => x.language?.id === "eng"; found.sort((x, y) => en(y) - en(x) || name(x).localeCompare(name(y)));
      list.replaceChildren(...found.map((x, i) => h("option", { value: String(i), text: `${name(x)}${en(x) ? "" : ` (${x.language?.name || _t("another language")})`}` }))); list.hidden = false; acts.replaceChildren(add);
    }), add = this.act(_t("Add this Bible"), said, async () => {
      const x = found[+list.value], name = String(x.nameLocal || x.name).trim().slice(0, 80), lang = LANGS[x.language?.id] || x.language?.id || "en";
      await this.keep({ kind: "apibible", bible: x.id, name, tag: String(x.abbreviationLocal || x.abbreviation || name).trim().slice(0, 12), lang, rtl: x.language?.scriptDirection === "RTL", credit: plainWords(x.copyright || "").replace(/\s+/g, " ").trim().slice(0, 600) }, key.value.trim());
    });
    key.addEventListener("input", () => { list.hidden = true; acts.replaceChildren(find); }); acts.append(find);
    return [h("ol.lib-net-steps", null, h("li", null, _t("Open "), h("a", { href: "https://api.bible", text: "API.Bible" }), _t(" and make an account.")), h("li", { text: _t("Choose the Bibles you want there.") }), h("li", { text: _t("Copy the key they give you and paste it here.") })), key, list, said, acts, h("p.lib-own-p", { text: _t("API.Bible is told which chapters are opened, without your name. Its rules ask for that.") })];
  }
  other() {
    const said = h("p.lib-own-said", { role: "status" }), address = this.box("https://…/{code}/{chapter}"), key = this.box(_t("Your key, if it needs one"), "", { type: "password" }), header = this.box("Authorization: Bearer {key}"), name = this.box(_t("Name of the Bible")), tag = this.box(_t("Short name, such as NLT"), "", { maxlength: "12" });
    const field = (t, i, more) => h("label.lib-net-f", null, h("span", { text: t }), i, more ? h("small", { text: more }) : "");
    const go = this.act(_t("Try it and add it"), said, async () => {
      const a = address.value.trim(), k = key.value.trim(), n = name.value.trim(); if (!safeHost(a)) throw new OnlineError("address", _t("The address has to begin with https://.")); if (!a.includes("{chapter}") || !/\{(?:book|code|number)\}/.test(a)) throw new OnlineError("address", _t("The address needs {chapter} in it, and {book}, {code} or {number} for the book."));
      if (!n && !tag.value.trim()) throw new OnlineError("name", _t("Give the Bible a name.")); if (header.value.trim() && !header.value.includes("{key}")) throw new OnlineError("header", _t("The line for the key needs {key} in it."));
      const t = (tag.value.trim() || n).slice(0, 12); await this.keep({ kind: "own", address: a, name: n || t, tag: t, key: !!k, header: header.value.trim(), lang: "" }, k);
    });
    return [field(_t("Address of a chapter"), address, _t("Write {code} where the book goes as JHN, {book} for John or {number} for 43, and {chapter} for the chapter.")), field(_t("Key"), key), field(_t("How the key is sent"), header, _t("Leave this empty unless the service asks for something else. You can also put {key} in the address.")), field(_t("services|Name"), name), field(_t("Short name"), tag), said, h("div.lib-copy-acts", null, go)];
  }
  // Tries John 3, or Genesis 1 where there is no New Testament, and keeps the Bible when a chapter can be read.
  async keep(x, key) {
    const { plugin } = this, { lib, data } = plugin, tags = [...BIBLES, ...[...lib.online.values()].map((o) => o.about)].map((y) => squash(y.tag));
    if (x.kind === "apibible" && (data.services || []).some((y) => y.bible === x.bible)) { const old = (data.services || []).find((y) => y.bible === x.bible); lib.online.get(old.id).key = key; return this.ready(old); }
    if (tags.includes(squash(x.tag))) { if (x.kind === "own") throw new OnlineError("name", _t("There is already a Bible called {0} here. Choose another short name.", x.tag)); for (let i = 2; tags.includes(squash(x.tag)); i++) x.tag = `${x.tag.replace(/ \d$/, "").slice(0, 10)} ${i}`; }
    x.id = `net-${(x.tag.toLowerCase().replace(/[^a-z0-9]+/g, "") || "bible").slice(0, 12)}-${Date.now().toString(36)}`;
    const o = new ServiceBible(lib, serviceAbout(x)); let got; try { got = await o.ask([42, 3], key); } catch (e) { if (e.kind !== "none") throw e.kind === "key" ? new OnlineError("key", _t("{0} didn't accept that key for this Bible.", o.about.by)) : e; got = await o.ask([0, 1], key); }
    if (!x.lang) { const t = got.verses.map((v) => v.text).join(" "); x.lang = /[\u0590-\u05ff]/.test(t) ? "he" : /[\u0600-\u06ff]/.test(t) ? "ar" : /[\u0370-\u03ff]/.test(t) ? "el" : /\b(?:the|and|that)\b/i.test(t) ? "en" : "und"; x.rtl = /^(?:he|ar)$/.test(x.lang); }
    const mine = putService(plugin, x); if (key) { mine.key = key; if (mine.key !== key) { lib.online.delete(x.id); throw new OnlineError("keep", _t("Your key couldn't be kept on this {0}. Update Obsidian, then try again.", device())); } }
    (data.services ??= []).push(x); await this.ready(x);
  }
  async ready(x) { this.plugin.keep(); await this.plugin.findBibles(); this.close(); new Notice(_t("The {0} is ready.", x.name)); this.done?.(x.id); }
  // The key again, on another device or after it was changed.
  again() {
    const o = this.old, said = h("p.lib-own-said", { role: "status" }), key = this.box(_t("Paste your key here"), "", { type: "password" });
    this.contentEl.append(h("h2", { text: _t("Your key for the {0}", o.about.tag) }), h("p.lib-own-p", { text: _t("Paste the key you have from {0}. It stays on this {1}.", o.about.by, device()) }), key, said, h("div.lib-copy-acts", null, this.act(_t("Save"), said, async () => {
      const k = key.value.trim(); if (!k) throw new OnlineError("key", _t("Paste your key first.")); try { await o.ask([42, 3], k); } catch (e) { if (e.kind !== "none") throw e; } o.key = k; if (o.key !== k) throw new OnlineError("keep", _t("Your key couldn't be kept on this {0}. Update Obsidian, then try again.", device())); await this.ready({ id: o.id, name: o.about.name });
    })));
  }
}
const keyModal = (plugin, o, done) => (o.about.service ? new ServiceModal(plugin, done, o) : new OnlineModal(plugin, o, done));
function serviceSettings(el, tab) {
  const { plugin } = tab;
  for (const x of plugin.data.services || []) {
    const o = plugin.lib.online.get(x.id); if (!o) continue;
    const row = new Setting(el).setName(x.name).setDesc(o.ready ? _t("{0}, from {1}. A chapter at a time over the internet.", x.tag, o.about.by) : _t("Needs your key from {0} on this {1}.", o.about.by, device()));
    row.addButton((b) => b.setButtonText(_t("Remove")).onClick(async () => { o.forget(); plugin.lib.online.delete(x.id); plugin.data.services = plugin.data.services.filter((y) => y.id !== x.id); plugin.keep(); await plugin.findBibles(); tab.display(); }));
    if (!o.about.free) row.addButton((b) => b.setButtonText(o.key ? _t("Change the key") : _t("Add the key")).onClick(() => new ServiceModal(plugin, () => tab.display(), o).open()));
  }
  new Setting(el).setName(_t("A Bible service of your own")).setDesc(_t("With a key from API.Bible or another service, you can read its Bibles here.")).addButton((b) => b.setButtonText(_t("Connect")).onClick(() => new ServiceModal(plugin, () => tab.display()).open()));
}
Object.assign(module.exports.test, { chapterFromAnswer, ServiceBible, ServiceModal, serviceAbout, safeHost });
