// ---------------------------------------------------------------- Webster's dictionary of 1828
// What English words meant when many of the books here were written. It is a free download that stays in the plugin's
// folder: a file for each letter, read when a word of that letter is looked up, so it needs no internet and no sign-in.

const WEBSTER = _t("Webster's Dictionary, 1828");

// The words an ending may have been put on, the likeliest first: loveth, love; cities, city; ran is not found this way.
function wordForms(term) {
  const w = String(term).toLowerCase().replace(/[’‘]/g, "'").replace(/^[^a-z]+|[^a-z]+$/g, "").replace(/\s+/g, " ").replace(/'s$/, ""), out = [w];
  const add = (x) => { if (x.length > 1 && !out.includes(x)) out.push(x); };
  const cut = (x) => {
    const off = (end, ...on) => { if (x.endsWith(end) && x.length > end.length + 1) { const s = x.slice(0, -end.length); for (const o of on) if (o !== "=") add(s + o); else if (/([b-df-hj-np-tv-z])\1$/.test(s)) add(s.slice(0, -1)); } };
    off("ies", "y", "ie"); off("ied", "y"); off("ieth", "y"); off("iest", "y"); off("ier", "y"); off("ily", "y");
    off("ves", "f", "fe"); if (!/ss$/.test(x)) off("s", ""); off("es", "");
    for (const end of ["ed", "eth", "est", "ing", "er", "en"]) off(end, "=", "e", ""); // hoping, hope before hop: "hopping" has its two letters
    off("edst", "e", ""); off("ly", "", "le"); off("ness", "");
  };
  // As they are spelled now, and in Britain: honour, realise, sepulchre, defence, travelled, music; and horsemen.
  const spell = (x) => { for (const [a, b] of [[/our/, "or"], [/is(e|ed|es|er|ing|ation)$/, "iz$1"], [/yse/, "yze"], [/([bchtv])res?$/, "$1er"], [/men$/, "man"], [/women$/, "woman"], [/ilful$/, "illful"], [/([^l])l$/, "$1ll"], [/llo(u?)/, "lo$1"], [/^in/, "en"], [/^en/, "in"], [/ence$/, "ense"], [/ll(ed|ing|ers?)$/, "l$1"], [/ae|oe/, "e"], [/ck$/, "c"], [/ic$/, "ick"], [/ff$/, "f"], [/or$/, "our"], [/ize/, "ise"], [/^show/, "shew"]]) if (a.test(x)) add(x.replace(a, b)); };
  spell(w); cut(w); for (const x of out.slice(1, 12)) { spell(x); if (x.length > 4) cut(x); }
  return out;
}

class Webster {
  constructor(lib) { this.lib = lib; this.kept = new Map(); }
  file(name) {
    if (!this.kept.has(name)) {
      for (const k of this.kept.keys()) if (k !== "names" && this.kept.size > 3) this.kept.delete(k); // a letter is up to 2 MB
      this.kept.set(name, this.lib.app.vault.adapter.read(this.lib.asset(`dictionary/${name}.json`)).then(JSON.parse).catch((e) => { this.kept.delete(name); throw e; }));
    }
    return this.kept.get(name);
  }
  // [{ head, text }]: the word's own entry, and after "Loved, participle passive" the word it is made from.
  async find(term) {
    const out = []; if (!this.lib.has("dictionary")) return out;
    const names = await this.file("names"), own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
    for (const w of wordForms(term)) {
      if (!/^[a-z]/.test(w)) continue;
      const direct = own(await this.file(w[0]), w), head = direct ? w : own(names, w), text = direct || (head && own(await this.file(head[0]), head));
      if (!text || out.some((x) => x.head === head)) continue;
      out.push({ head, text });
      if (out.length > 1 || !/^<b>[^<]*<\/b>[^<]{0,40}<i>(?:participle|preterit)/.test(text)) break;
    }
    return out;
  }
}

// An entry on the page. "See Cony" leads there.
function websterEntry(e, term, open) {
  const body = h("div.lib-def"), lines = e.text.split("\n"), long = e.text.length > 1100;
  const see = (p) => {
    for (const n of [...p.childNodes]) {
      if (n.nodeType !== 3 || !/\b[Ss]ee [A-Z]/.test(n.data)) continue;
      const out = [];
      for (const bit of n.data.split(/(\b[Ss]ee (?:the )?[A-Z][a-z-]+(?:(?:,? and|,| or) [A-Z][a-z-]+)*)/)) {
        if (/^[Ss]ee (?:the )?[A-Z]/.test(bit)) for (const w of bit.split(/([A-Z][a-z-]+)/)) out.push(/^[A-Z]/.test(w) && !/^See/.test(w) ? h("a.lib-see", { role: "button", tabindex: "0", text: w, onclick: () => open(w), onkeydown: (k) => { if (k.key === "Enter") open(w); } }) : w);
        else out.push(bit);
      }
      n.replaceWith(...out);
    }
    return p;
  };
  const fill = (all) => {
    let n = 0;
    const some = all ? lines : lines.flatMap((l) => { const room = 1000 - n; n += l.length; return room < 150 ? [] : [l.length > room + 100 ? `${l.slice(0, l.lastIndexOf(" ", room))}…` : l]; });
    body.replaceChildren(...some.map((l) => { const p = h("p", { lang: "en" }, rich(l)); see(p); linkRefs(p, true); return p; }), !all && long ? h("button.lib-more", { type: "button", text: _t("Show the whole entry"), onclick: () => fill(true) }) : "");
  };
  fill(false);
  const same = plain(e.head) === plain(term);
  return h("section.lib-webster", null, h("h3.lib-h", { text: same ? WEBSTER : `${e.head[0].toUpperCase()}${e.head.slice(1)} · ${WEBSTER}` }), body);
}

// Under what the other dictionaries say, while it isn't here yet.
function websterOffer(plugin, done) {
  if (!PACKS.dictionary || plugin.lib.has("dictionary")) return "";
  const button = h("button.lib-btn", { type: "button", text: _t("Add it ({0})", megabytes(["dictionary"])), onclick: async () => { button.disabled = true; if (await getPacks(plugin, ["dictionary"])) done(); else button.disabled = false; } });
  return h("section.lib-webster-add", null, h("p", { text: _t("Webster's Dictionary of 1828 has 62,000 more English words, with the meanings they had then. It is free and works without the internet.") }), button);
}

Object.assign(module.exports.test, { wordForms, Webster });
