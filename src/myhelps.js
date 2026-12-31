// ------------------------------------------------ Greek, Hebrew and dictionaries someone already has
// A word study also opens what the owner has on that word: a note about it, or its entry in a lexicon or dictionary kept
// in the vault. They are looked for each time by their names, so a new one is used as soon as it is there.

const HELP_NAME = /lexicon|strong'?s?\b|concordance|dictionar|glossar|\bvocab|word[ -]?stud|\bgreek\b|\bhebrew\b|\baramaic\b|\bbdag\b|\bbdb\b|thayer|gesenius|\bhalot\b|\btdnt\b|\btwot\b|\bvine'?s?\b|louw|encyclop|easton|hastings|\bisbe\b|webster'?s?[ _-]*(?:18(?!33)|19)\d\d|webster'?s?[ _-]+(?:american|unabridged)|\bnoah[ _-]webster|\bdict\b/i;
const HELP_FILE = /\.(?:md|markdown|txt|json|csv|tsv|xml)$/i;
const bareGreek = (s) => String(s).normalize("NFD").replace(/[^\u0370-\u03ff\u05d0-\u05ea]/g, "").toLowerCase().replace(/ς/g, "σ");
const inScript = (s) => String(s).match(/[\u0370-\u03ff\u1f00-\u1fff][\u0300-\u036f\u0370-\u03ff\u1f00-\u1fff]*|[\u05d0-\u05ea][\u0591-\u05ea]*/g) || [];
const strongIn = (s, lang = "") => { const m = /(?:^|[^A-Za-z0-9])([GH])[ -]?0*(\d{1,4})(?![\dA-Za-z]*\d)/i.exec(s); if (m) return m[1].toUpperCase() + +m[2]; const n = lang && /^\W*0*(\d{1,4})(?!\d)/.exec(s); return n && +n[1] ? lang + +n[1] : ""; };
const langOf = (path) => (/greek|\bgk\b|thayer|bdag|\bnt\b|new testament/i.test(path) ? "G" : /hebrew|\bbdb\b|halot|gesenius|\bot\b|old testament/i.test(path) ? "H" : "");
const textOf = (s) => String(s ?? "").replace(/<br\s*\/?>|<\/p>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/[ \t]+/g, " ").trim();

// The entries of a lexicon or dictionary in one file: { keys, head, text, at }.
function helpEntries(path, raw) {
  const out = [], lang = langOf(path), add = (keys, head, text, at) => { text = String(text).trim(); if (text.length > 1 && keys.length) out.push({ keys: [...new Set(keys)], head: head.trim(), text, at }); };
  const keysOf = (head, bare = lang) => { const n = strongIn(head, bare), w = inScript(head).map(bareGreek).filter((x) => x.length > 1), e = plain(textOf(head).replace(/[*_#[\]]/g, "").replace(/\([^)]*\)|[GH]\d+/g, " ")); return [...(n ? [n] : []), ...w, ...(e && e.length < 40 ? [`=${e}`] : [])]; };
  const row = (id, was) => {
    const o = Object.fromEntries(Object.entries(was).map(([k, v]) => [k, Array.isArray(v) && v.length && v.every((y) => typeof y === "string") ? v.join("\n") : v])); // meanings in a list
    const has = (re) => Object.keys(o).find((k) => re.test(k) && o[k] !== null && typeof o[k] !== "object" && String(o[k]).trim());
    const num = has(/^(?:strong'?s?(?:[_ -]?(?:number|num|no|id|code)\.?)?|number|num|no|id|code)$/i), word = has(/^(?:lemma|word|term|headword|title|name|greek|hebrew|unicode|lexeme|entry)/i), said = has(/^(?:trans?lit|xlit|pron)/i), body = Object.keys(o).filter((k) => k !== num && k !== word && typeof o[k] !== "object" && String(o[k] ?? "").trim() && (/def|mean|gloss|desc|entr|text|usage|deriv|kjv|content|note|kind|sense|short|long/i.test(k) || !/^(?:id|pos|morph|freq|count|sort)$/i.test(k)));
    const own = [num && o[num], id].filter(Boolean).map((x) => strongIn(String(x), langOf(`${path} ${o.language || o.lang || ""}`) || (/[\u0590-\u05ff]/.test(o[word] || "") ? "H" : /[\u0370-\u03ff]/.test(o[word] || "") ? "G" : ""))).find(Boolean);
    const defs = body.filter((k) => /def|mean|gloss|desc|entry|text|content|sense/i.test(k)), use = defs.length ? [...defs, ...body.filter((k) => !defs.includes(k) && k !== said)] : body;
    add([...(own ? [own] : []), ...keysOf(String(o[word] ?? (own ? "" : id ?? "")), "")], [o[word], said && o[said]].filter(Boolean).map(textOf).join(" "), use.sort((a, b) => /kjv|usage/i.test(a) - /kjv|usage/i.test(b)).map((k) => `${/^kjv/i.test(k) ? _t("In the King James: ") : ""}${textOf(o[k])}`).join("\n"));
  };
  if (/\.json$/i.test(path)) {
    let j; try { j = JSON.parse(raw.replace(/^\uFEFF/, "").replace(/^[^[{]*?(?:var|const|let)\s+\w+\s*=\s*/, "").replace(/;?\s*(?:module\.exports.*)?$/s, "")); } catch { return out; }
    const go = (x, deep) => { if (!x || typeof x !== "object" || deep > 3) return; if (Array.isArray(x)) { for (const y of x) if (y && typeof y === "object") row("", y); return; } const all = Object.entries(x); if (all.length > 20) { for (const [k, v] of all) if (typeof v === "string") add(keysOf(k), k, textOf(v)); else if (v && typeof v === "object" && !Array.isArray(v)) row(k, v); } else for (const [, v] of all) go(v, deep + 1); };
    go(j, 0); return out;
  }
  if (/\.(?:csv|tsv)$/i.test(path) || (/\.txt$/i.test(path) && (raw.slice(0, 4000).match(/^[^\t\n]+\t[^\t\n]+\t/gm) || []).length > 3)) {
    const rows = readCsv(raw); let head = rows[0] || [];
    if (!head.some((x) => /def|mean|gloss|lemma|word|strong|entry/i.test(x)) || head.some((x) => x.length > 40 || strongIn(x))) head = null; // many have no names over their columns
    for (const r of head ? rows.slice(1) : rows) { if (head) row("", Object.fromEntries(head.map((k, i) => [k || `c${i}`, r[i] ?? ""]))); else { const i = r.findIndex((x) => x.length < 20 && strongIn(x)), w = r.find((x) => x.length < 60 && inScript(x).length), long = r.filter((x, k) => k !== i && x !== w); add([...(i >= 0 ? [strongIn(r[i])] : keysOf(r[0])), ...(w ? keysOf(w, "") : [])], w || r[0], long.map(textOf).join("\n")); } }
    return out;
  }
  if (/\.xml$/i.test(path)) {
    const doc = new DOMParser().parseFromString(raw, "text/xml");
    for (const e of doc.querySelectorAll("entry, entryFree, item, div[type='entry']")) { const id = ["strongs", "n", "id", "key", "xml:id"].map((k) => e.getAttribute(k)).filter(Boolean), w = e.querySelector("greek[unicode], w[lemma], w, orth, title, hi"), word = w?.getAttribute("unicode") || w?.getAttribute("lemma") || w?.textContent || "", text = textOf([...e.childNodes].map((y, i, all) => (i && y.nodeType === 1 && all[i - 1].nodeType === 1 ? "\n" : "") + y.textContent).join("")); add([...id.flatMap((x) => keysOf(x)), ...keysOf(word, "")], word, text); }
    return out;
  }
  // A note: each heading, or each line that begins with a number, a Greek or Hebrew word, or a word in bold, starts an entry.
  const from = bodyStart(raw), marks = [];
  for (const re of [/^#{1,6}[ \t]+(.+)$/gm, /^[ \t]*(?:[-*][ \t]+)?((?:\*\*|\[)?[GH][ -]?\d{1,5}\b.*|[\u0370-\u03ff\u1f00-\u1fff\u05d0-\u05ea].*)$/gm, /^[ \t]*(?:[-*][ \t]+)?(\*\*[^*\n]{2,60}\*\*.*)$/gm]) {
    const got = [...raw.matchAll(re)].filter((m) => m.index >= from).map((m) => { const line = m[1], bold = /^\*\*([^*]+)\*\*/.exec(line), head = re.source[1] === "#" ? line : bold ? `${bold[1]} ${inScript(bold[1]).length ? "" : inScript(line.slice(0, 80))[0] || ""}` : line.split(/\s*(?:[:;,=–—]|\s-\s)\s*/)[0].slice(0, 80); return { at: m.index, head, keys: keysOf(head, re.source[1] === "#" ? lang : "") }; }).filter((x) => x.keys.length);
    if (got.length > marks.length * 1.5) marks.splice(0, marks.length, ...got);
  }
  marks.forEach((x, i) => add(x.keys, x.head.replace(/[*#[\]]/g, ""), raw.slice(x.at, marks[i + 1]?.at ?? raw.length), x.at));
  return out;
}

class Helps {
  constructor(plugin) { this.plugin = plugin; this.kept = new Map(); }
  // What may be read: the same folders as the search, and never a Bible.
  files() { const all = this.plugin.app.vault.getFiles?.() || this.plugin.app.vault.getMarkdownFiles(); return all.filter((f) => HELP_FILE.test(f.path) && f.path !== this.plugin.owned?.path && sourceOf(f.path.replace(/\.\w+$/, ".md"))); }
  async entries(f) {
    const had = this.kept.get(f.path); if (had?.m === f.stat.mtime) return had.map;
    const map = new Map();
    for (const e of helpEntries(f.path, await this.plugin.app.vault.cachedRead(f))) for (const k of e.keys) { const l = map.get(k); if (l) l.push(e); else map.set(k, [e]); }
    this.kept.set(f.path, { m: f.stat.mtime, map }); return map;
  }
  // Everything of the owner's on one word of the lexicon.
  async on(id, x) {
    const num = id[0] + parseInt(id.slice(1), 10), words = new Set(inScript(x[0]).map(bareGreek).filter((w) => w.length > 1)), said = spoken(x[1], id[0] === "H"), name = x[3] === "name" ? plain(x[2]) : "", out = [], { app } = this.plugin;
    for (const f of this.files()) {
      const base = f.path.split("/").pop().replace(/\.\w+$/, ""), hint = HELP_NAME.test(f.path), fm = (/\.md$/i.test(f.path) && app.metadataCache.getFileCache(f)?.frontmatter) || {};
      const label = [base, ...[fm.aliases, fm.alias, fm.lemma, fm.word, fm.greek, fm.hebrew, fm.lexeme].flat().filter((v) => typeof v === "string")], tag = [fm.strongs, fm.strong, fm["strong's"], fm.strongs_number, fm["strongs-number"], fm.strongsNumber].flat().find((v) => v !== undefined && v !== null && v !== "");
      const byNumber = tag !== undefined ? strongIn(String(tag), langOf(f.path) || id[0]) === num : (hint || inScript(base).length || /^[GH]\d{1,4}$/i.test(base)) && strongIn(base, /strong|lexicon/i.test(f.path) ? langOf(f.path) : "") === num;
      const byWord = label.some((l) => inScript(l).some((w) => words.has(bareGreek(w))) && inScript(l).length <= 2), bySound = hint && !/\.(?:json|csv|tsv|xml)$/i.test(f.path) && langOf(f.path.slice(0, -base.length)) === id[0] && plain(base).split(" ").length < 4 && plain(base.replace(/\([^)]*\)/g, "")) && spoken(plain(base.replace(/\([^)]*\)/g, "")), id[0] === "H") === said;
      if (byNumber || byWord || bySound || (name && hint && plain(base) === name)) { const raw = await this.plugin.lib.read(f.path).catch(() => ""), from = bodyStart(raw); if (raw.slice(from).trim()) out.push({ path: f.path, title: base, text: raw.slice(from).trim(), at: from }); continue; }
      if (!hint || !(HELP_NAME.test(base) || /\.(?:json|csv|tsv|xml)$/i.test(f.path)) || f.stat.size > 6e7) continue;
      const map = await this.entries(f).catch((e) => { console.error("Library: dictionary not read", f.path, e); return new Map(); });
      const other = (e) => !e.keys.some((k) => /^[GH]\d+$/.test(k)), alike = [...words].flatMap((w) => map.get(w) || []).filter(other), hit = map.get(num) || (alike.length ? alike : null) || (name && map.get(`=${name}`)) || null;
      if (hit) for (const e of hit.slice(0, 3)) out.push({ path: f.path, title: base, head: e.head, text: e.text, at: e.at });
    }
    return out;
  }
}

// An English word or a name in the owner's own dictionaries: by the heading of an entry, or by the name of a note in a folder of them.
Helps.prototype.named = async function (term) {
  const w = plain(term), out = [], { app } = this.plugin; if (!w || w.length > 60) return out;
  const forms = [...new Set([w, w.replace(/ies$/, "y"), w.replace(/(ss|sh|ch|x)es$/, "$1"), w.replace(/([^s])s$/, "$1")])].filter((x) => x.length > 1 || x === w);
  for (const f of this.files()) {
    if (!HELP_NAME.test(f.path)) continue;
    const base = f.path.split("/").pop().replace(/\.\w+$/, ""), also = [(/\.md$/i.test(f.path) && app.metadataCache.getFileCache(f)?.frontmatter?.aliases) || []].flat().filter((v) => typeof v === "string");
    if ([base, ...also].some((x) => forms.includes(plain(x)))) { const raw = await this.plugin.lib.read(f.path).catch(() => ""), at = bodyStart(raw); if (raw.slice(at).trim()) out.push({ path: f.path, title: base, text: raw.slice(at).trim(), at }); continue; }
    if (!(HELP_NAME.test(base) || /\.(?:json|csv|tsv|xml)$/i.test(f.path)) || f.stat.size > 6e7) continue;
    const map = await this.entries(f).catch((e) => { console.error("Library: dictionary not read", f.path, e); return new Map(); }), hit = forms.map((x) => map.get(`=${x}`)).find(Boolean);
    for (const e of (hit || []).slice(0, 3)) out.push({ path: f.path, title: base, head: e.head, text: e.text, at: e.at });
  }
  return out;
};

// An entry's words without the marks of a note.
const entryText = (e) => (/\.(?:md|markdown)$/i.test(e.path) ? e.text.replace(/^#{1,6}[ \t]+/gm, "").replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/(^|\W)[*_]([^*_\n]+)[*_](?=\W|$)/g, "$1$2") : e.text);
const noHead = (lines, e) => (lines.length > 1 && plain(lines[0].replace(/<[^>]+>/g, "")) === plain(e.head || e.title) ? lines.slice(1) : lines); // its name stands over it already
// The beginning of the owner's own entries on a word, for the panel under the Bible.
async function ownShort(plugin, id, x, open) {
  return (await plugin.helps.on(id, x)).slice(0, 2).map((e) => {
    const lines = entryText(e).replace(/<\/?b>/g, "").split(/\n+/).map((l) => l.trim()).filter(Boolean);
    return h("button.lib-card-o", { type: "button", title: _t("Open {0}", e.title), onclick: () => open(e.path, e.at) }, h("b", { text: e.title }), h("span", { dir: "auto", text: noHead(lines, e).join(" ").slice(0, 400) }));
  });
}
// The part of a page that shows them.
function helpBox(list, open) {
  const box = h("section.lib-helps", null, h("h3.lib-h", { text: _t("In your own books") }));
  for (const e of list.slice(0, 12)) {
    const body = h("div.lib-def"), text = entryText(e);
    const lines = noHead(text.split(/\n+/).map((l) => l.trim()).filter(Boolean), e), short = lines.length > 6 || text.length > 900;
    const fill = (all) => { let n = 0; body.replaceChildren(...(all ? lines : lines.filter((l, i) => i < 6 && (n += l.length) < 1200 || i === 0)).map((l) => { const p = h("p", { dir: "auto" }, rich(!all && l.length > 1200 ? `${l.slice(0, 1200)}…` : l)); linkRefs(p, true); return p; }), short && !all ? h("button.lib-more", { type: "button", text: _t("Show the whole entry"), onclick: () => fill(true) }) : ""); };
    fill(false);
    box.append(h("div.lib-help", null, h(e.at !== undefined ? "button.lib-help-t" : "div.lib-help-t", e.at !== undefined ? { type: "button", title: _t("Open {0}", e.title), onclick: () => open(e.path, e.at) } : null, h("b", { text: e.title }), e.head && plain(e.head) !== plain(e.title) ? h("span", { text: e.head }) : ""), body));
  }
  return box;
}
async function ownHelps(plugin, id, x, open) {
  const list = await plugin.helps.on(id, x), lang = id[0], shelf = (await plugin.owned.load().catch(() => [])).filter((b) => /lexicon|\bbdag\b|\bbdb\b|\bhalot\b|\btdnt\b|\btwot\b|\bnidntte?\b|\bnidotte\b|thayer|gesenius|louw|word stud|expository dictionary/i.test(b.title) && ![/hebrew|\bbdb\b|halot|twot|nidotte|gesenius|old testament/i, /greek|bdag|tdnt|nidntt|thayer|louw|new testament/i][lang === "G" ? 0 : 1].test(b.title.replace(/old and new|old & new/i, "")));
  if (!list.length && !shelf.length) return null;
  const box = helpBox(list, open);
  if (shelf.length) box.append(h("p.lib-help-s", { text: _t("You {0}own {1}.", list.length ? _t("myhelps|also ") : "", andJoin(shelf.slice(0, 5).map((b) => `${b.title} (${b.app})`))) }));
  return box;
}
Object.assign(module.exports.test, { helpEntries, Helps });
