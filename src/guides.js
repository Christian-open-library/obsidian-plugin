// ---------------------------------------------------------------- guides: everything on one passage, on one page
// Right-click a verse for one. The passage guide is what others say on it, the exegesis guide its words, the sermon guide
// what helps to preach it. Each gathers what is already here: the reader's own notes and books, the Greek and Hebrew, and
// one question to the open library. A part with nothing in it isn't shown.

const GUIDES = { passage: [_t("Passage guide"), _t("Passage")], exegesis: [_t("Exegesis guide"), _t("guides|Exegesis")], sermon: [_t("Sermon guide"), _t("guides|Sermon")] };
const runRef = ({ lo, hi }) => { const a = uncode(lo), b = uncode(hi); return { book: a.book, chapter: a.chapter, from: a.v, to: b.chapter === a.chapter ? b.v : 176 }; }; // a guide stays in one chapter
const PLAIN_WORDS = new Set(["G2532", "G1161", "G3588", "H0853", "H9002"]); // and, but, the
const PREACHED = /\b(?:sermons?|discourses?|homil\w+|preach\w*|pulpit)\b/i;

Object.assign(LibraryView.prototype, {
  guide(which, ref, mod) { return this.go({ kind: "guide", which, book: ref.book, chapter: ref.chapter, from: ref.from || 0, to: ref.to || 0 }, { newTab: mod }); },
});

Object.assign(Reader.prototype, {
  // The passage chosen in this Bible, or the verse it is at.
  guideRef() { return this.copying.codes.size ? runRef(this.copying.runs[0]) : spotOf(this.place); },

  async showGuide(p, live) {
    const { lib, view } = this, which = GUIDES[p.which] ? p.which : "passage", all = (await lib.prime())[p.book]?.[p.chapter - 1] || [];
    const ref = { book: p.book, chapter: p.chapter, from: p.from || 0, to: Math.min(p.to || 0, all.length || 176) }, first = ref.from || 1, last = ref.from ? Math.max(first, ref.to) : all.length;
    if (!live()) return;
    const name = refText(ref), read = this.nearby(), go = (more) => this.go({ kind: "guide", which, ...ref, ...more });
    this.boxEl = this.refBox(name, _t("Passage"), _t("Passage"), (q) => go({ book: q.ref.book, chapter: q.ref.chapter, from: q.ref.from, to: q.ref.to }));
    const kinds = h("div.lib-kinds", null, Object.entries(GUIDES).map(([k, [, short]]) => h("button.lib-kind", { type: "button", "aria-pressed": String(k === which), text: short, onclick: () => go({ which: k }) })));
    this.barEl.replaceChildren(...[h("div.lib-bar1", null, this.nav(), this.boxEl, onTouch() ? "" : kinds,
      this.moreTool([[_t("Read it in the Bible"), "book-open", () => view.go({ kind: "bible", ...ref })], [_t("Start a sermon note"), "file-plus-2", () => this.sermonNote(ref, read)]])), onPhone() && h("div.lib-bar2", null, kinds)].filter(Boolean));
    // The sermon guide can save what it shows into the sermon note. The button at the top starts that note, or opens it.
    const start = h("button.lib-btn.lib-main", { type: "button", onclick: () => { const f = SermonNote.find(this.app, ref); return f ? view.openNote(f.path) : this.sermonNote(ref, read); } });
    const named = () => { start.textContent = SermonNote.find(this.app, ref) ? _t("Open your sermon note") : _t("Start a sermon note"); };
    let kept = "";
    if (which === "sermon") { named(); const f = SermonNote.find(this.app, ref); if (f) kept = savedIn(await this.app.vault.read(f).catch(() => "")); if (!live()) return; }
    const keep = (el, key, make) => {
      if (which !== "sermon" || !el) return el;
      const b = h("button.lib-save", { type: "button", onclick: async () => {
        if (b.getAttribute("aria-disabled") === "true") return;
        b.setAttribute("aria-disabled", "true");
        done(await SermonNote.save(this, ref, read, key, make)); named();
      } }), done = (is) => { b.textContent = is ? _t("Saved") : _t("Save"); b.setAttribute("aria-disabled", String(is)); };
      done(holds(kept, key));
      return h("div.lib-keep", null, el, b);
    };
    const keepHit = (x, at) => keep(this.hitRow(x, ref, { at }), liveLink(x.ref), () => { const text = flat(x.text); return this.hitNote(x, text.slice(at ?? tasteAt(text, x, ref))); });
    const keepDoc = (d, el) => { const said = el.querySelector(".lib-hit-p")?.textContent.trim(), link = d.path.startsWith("/") ? escMd(d.title) : `[[${d.path.replace(/\.md$/, "")}|${d.title.replace(/[[\]|]/g, " ").trim()}]]`; return said && d.path !== SermonNote.find(this.app, ref)?.path ? keep(el, link, () => `${asQuote(escMd(said))}\n>\n> — ${link}`) : el; };
    const page = h("article.lib-guide", null, h("header", null, onTablet() ? kinds : h("h2", { text: GUIDES[which][0] }), which === "sermon" ? start : ""));
    const wait = h("p.lib-empty.lib-busy", { text: _t("Gathering…") });
    // Parts are set out in order at once and filled as each is ready.
    const jobs = [], part = (title, job, key) => {
      const el = h("section", { hidden: true, "data-part": key || title });
      page.append(el);
      jobs.push((async () => { const kids = await job(); if (!live() || !kids || !kids.length) return; el.replaceChildren(h("h3.lib-h", { text: title }), ...kids); el.hidden = false; })().catch((e) => console.error(`Library guide, ${title}`, e)));
    };
    const some = (rows, n) => { // the first few, and the rest when asked
      const more = rows.length > n ? h("button.lib-more", { type: "button", text: _t("Show {0} more", rows.length - n), onclick: () => more.replaceWith(...rows.slice(n)) }) : "";
      return [...rows.slice(0, n), more].filter(Boolean);
    };
    const text = async (id) => (id === "prime" ? all : (await lib.bible(id))[ref.book]?.[ref.chapter - 1] || []), nums = Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i);
    const row = (title, side, under, words, open) => h("button.lib-hit", { type: "button", onclick: (e) => open(Keymap.isModEvent(e)) }, h("span.lib-hit-t", null, h("b", { text: title }), h("i", { text: side || "" })), under ? h("span.lib-hit-m", { text: under }) : "", words ? h("span.lib-hit-p", null, words) : "");
    const docRow = (d) => keepDoc(d, row(d.title, dayText(d.date), [d.author, d.part ? _t("Part {0}", d.part) : ""].filter(Boolean).join(" · "), d.snippet ? marked(d.snippet, []) : "", (mod) => view.go({ kind: "doc", path: d.path, at: d.best ? d.best.at : 0, hits: d.hits, terms: [], ref }, { newTab: mod })));
    const found = (src, r = ref) => lib.searchDocs({ terms: [], ref: r }, src, live, () => {}).then((x) => (x || []).filter((d) => d.hits.length || d.score >= 100).sort((a, b) => b.score - a.score || (a.date < b.date ? 1 : -1)));

    const verses = async () => { const t = await text(read); return [h("p.lib-guide-v", { role: "button", title: _t("Read it in the Bible"), onclick: () => view.go({ kind: "bible", ...ref }) }, nums.slice(0, 12).flatMap((v, i) => { const [a, z] = together(t, v); return i && a < v ? [] : [h("sup", { text: verseNumbers(a, z) }), `${t[a - 1] || ""} `]; }), nums.length > 12 ? "…" : "")]; };

    // The commentaries on it, each opened at the passage. The reader's own come first and show how they begin there.
    const commentaries = async () => {
      const near = lib.onChapter(ref.book, ref.chapter), list = [...near.notes, ...near.books], rows = await Promise.all(list.map(async (x, i) => {
        const w = lib.workOf(x.path), hit = i < 4 && w ? await lib.placeIn(w, { ...ref, from: first }) : null, said = hit ? tidy((await lib.read(hit.path)).slice(hit.at, hit.at + 900)).slice(0, 420) : "";
        return keepDoc(x, row(x.title, "", x.author, said, async (mod) => { const at = hit || (w && (await lib.placeIn(w, { ...ref, from: first }))); return view.go({ kind: "doc", path: at?.path || x.path, at: at?.at || 0 }, { newTab: mod }); }));
      }));
      const theirs = view.shelfOn({ ...ref, from: first }).map((x) => row(x.title, "", [x.author, x.who.split(", ")[0]].filter(Boolean).join(", "), "", (mod) => view.openBook(x, { ...ref, from: first, to: last }, { newTab: mod })));
      return [...rows.slice(0, 4), ...some([...rows.slice(4), ...theirs], Math.max(3, 7 - Math.min(4, rows.length)))];
    };
    // One question to the library, the same one "Old writers" asks, so going there next costs nothing.
    const asked = this.live.on && p.which !== "exegesis" ? this.live.writers(ref, {}, 0) : null;
    asked?.catch(() => {});
    const library = async (sermons) => {
      const everyone = (t) => h("button.lib-more", { type: "button", text: t, onclick: () => view.writers(ref) });
      if (!asked) return [everyone(_t("Sign in to see what the old writers said"))];
      let got;
      try { got = await asked; } catch (e) { if (e.kind === "code") return [everyone(_t("Paste your code to see what the old writers said"))]; return [e.kind === "offline" ? this.liveTrouble(e, () => this.go({ ...this.place }, { keep: true })) : h("p.lib-empty", { text: e instanceof LiveError ? e.message : _t("The library didn't answer.") })]; }
      let hits = got.hits.slice(0, sermons ? undefined : 4);
      if (sermons) {
        const preached = (l) => l.filter((x) => PREACHED.test(x.title) || PREACHED.test(x.section || ""));
        hits = preached(got.hits);
        if (hits.length < 3 && got.more && got.onText > got.hits.length) hits = [...hits, ...preached((await this.live.writers(ref, {}, got.hits.length).catch(() => ({ hits: [] }))).hits)];
      }
      if (!hits.length) return sermons || !got.hits.length ? null : [everyone(_t("Old writers on this passage"))];
      return [...hits.map((x) => keepHit(x)).filter(Boolean), everyone(_t("All the old writers on {0}", name))];
    };
    const crossRefs = async () => {
      const each = await Promise.all(nums.slice(0, 20).map((v) => lib.crossRefs(ref.book, ref.chapter, v))), out = [], seen = new Set();
      for (let i = 0; i < 12; i++) for (const l of each) { const x = l[i], k = x && refText(x); if (x && !seen.has(k) && !(x.book === ref.book && x.chapter === ref.chapter)) { seen.add(k); out.push(x); } } // the best of each verse first
      if (!out.length) { const d = await lib.pageFor(read, ref.book, ref.chapter); out.push(...joinRefs((d?.verses || []).filter((v) => v.v >= first && v.v <= last).flatMap((v) => v.xrefs))); }
      return out;
    };
    const refs = crossRefs(), passages = async () => { const [l, near, prime] = await Promise.all([refs, lib.bible(read), lib.prime()]); return some(l.slice(0, 40).map((x) => keep(view.refRow(x, near, prime), refText(x), async () => (await compose(lib, [read], [{ lo: code(x.book, x.chapter, x.from || 1), hi: code(x.book, x.chapter, x.to || x.from || 1) }], { ...copyOpts(view.plugin.data), layout: "run", ref: "after" }))?.note)), 6); };

    // The words of the passage: [verse, form, in English letters, meaning here, parsing, lexicon entry, its number]
    const words = (async () => {
      const [W, lex] = await Promise.all([lib.words(ref.book), lib.lexicon()]);
      return nums.flatMap((v) => { const t = W.c[ref.chapter - 1]?.[v - 1]?.[0] || [], out = []; for (let i = 0; i < t.length; i += 2) { const f = W.f[t[i]]; out.push({ v, form: bare(f[0]), say: f[1], id: f[2], x: lex[f[2]], means: W.g[t[i + 1]], parse: W.p[f[3]] || "" }); } return out; });
    })();
    words.catch(() => {});
    const lang = isNT(ref.book) ? "el" : "he", word = (w, side) => h("button.lib-gw", { type: "button", title: _t("Word study"), onclick: (e) => view.go({ kind: "word", id: w.id }, { newTab: Keymap.isModEvent(e) }) }, h("b", { lang, text: w.form }), h("i", { text: w.say }), h("span", { text: w.means }), h("em", { text: side }));
    const haveWords = BIBLE.has("orig");
    const worth = async () => {
      if (!haveWords) return null;
      const by = new Map();
      for (const w of await words) if (w.x && /^(?:noun|verb|adjective|adverb)$/.test(w.x[3]) && !by.has(w.x[5])) by.set(w.x[5], w);
      return some([...by.values()].sort((a, b) => a.x[6] - b.x[6]).map((w) => word({ ...w, form: w.x[0], say: w.x[1], means: w.x[2] }, `${nums.length > 1 ? `v. ${w.v}, ` : ""}${w.x[6] === 1 ? _t("used only here") : plural(w.x[6], _t("plural|use"))}`)), 6);
    };
    const wordByWord = async () => {
      if (!haveWords) return null;
      const l = await words, rows = nums.map((v) => { const here = l.filter((w) => w.v === v); return here.length ? h("div.lib-gv", null, nums.length > 1 ? h("p.lib-gv-n", { text: _t("Verse {0}", v) }) : "", here.map((w) => word(w, _parse(w.parse)))) : null; }).filter(Boolean);
      return some(rows, 3);
    };
    // How the passage hangs together: what is asserted, what is commanded, what leans on it, and the words that join it.
    const bones = async () => {
      if (!haveWords) return null;
      const l = await words, is = (re, not) => l.filter((w) => /^verb/.test(w.parse) && re.test(w.parse) && !(not && not.test(w.parse)));
      const groups = [[_t("Commands"), is(/imperative|cohortative|jussive/)], [_t("Main verbs"), lang === "el" ? is(/indicative/) : is(/perfect|imperfect/, /participle|infinitive|cohortative|jussive/)], [_t("May, might, so that"), is(/subjunctive|optative/)], [_t("Participles"), is(/participle/)], [_t("Infinitives"), is(/infinitive/)],
        [_t("Joining words"), l.filter((w) => w.x && /^conjunction/.test(w.parse) && !PLAIN_WORDS.has(w.id.slice(0, 5)))]].filter(([, x]) => x.length);
      return groups.map(([t, x]) => h("div.lib-gv", null, h("p.lib-gv-n", { text: t }), some(x.map((w) => word(w, [nums.length > 1 ? `v. ${w.v}` : "", _parse(w.parse.replace(/^(?:verb|conjunction),? ?/, ""))].filter(Boolean).join(", "))), 8)));
    };
    const versions = async () => {
      if (nums.length > 8) return null;
      const ids = BIBLES.filter((b) => !b.orig && !b.lang && b.id !== "vulgate"), rows = (await Promise.all(ids.map(async (b) => { const t = await text(b.id).catch(() => []), said = nums.map((v) => t[v - 1]).filter(Boolean).join(" "); return said ? h("button.lib-x", { type: "button", onclick: (e) => view.go({ kind: "bible", ...ref, bibles: [b.id] }, { newTab: Keymap.isModEvent(e) }) }, h("b", { text: b.tag }), h("span", { text: said })) : null; }))).filter(Boolean);
      return rows.length > 1 ? some(rows, 4) : null;
    };
    const footnotes = async () => { const d = await lib.pageFor(read, ref.book, ref.chapter); return (d?.verses || []).filter((v) => v.v >= first && v.v <= last).flatMap((v) => v.marks.filter((m) => m.kind === "n").map((m) => d.notes.get(m.val)).filter(Boolean).map((n) => h("p.lib-guide-n", null, h("b", { text: `${v.v} ` }), noteText(n)))); };
    const mine = (src, n) => async () => some((await found(src)).slice(0, 40).map(docRow), n);
    const quotes = async () => { // on the passage itself, then on the passages that go with it best
      const own = await found("quotes"), seen = new Set(own.map((d) => d.path)), near = [];
      if (own.length < 6) for (const r of (await refs).slice(0, 6)) for (const d of await found("quotes", r)) if (!seen.has(d.path) && near.length < 12) { seen.add(d.path); near.push({ ...d, on: refText(r) }); }
      return some([...own.map(docRow), ...near.map((d) => { const el = docRow(d); el.querySelector(".lib-hit-t i").textContent = _t("on {0}", d.on); return el; })], 5);
    };

    const S = EDITION.sermons.replace("%", name);
    part("", verses, "text");
    if (which === "passage") {
      part(_t("Commentaries"), commentaries);
      part(_t("Old writers"), () => library(false));
      part(_t("Passages that go with it"), passages);
      part(_t("Words worth a look"), worth);
      part(S, mine("sermons", 3), "sermons");
      part(_t("Quotes and illustrations"), mine("quotes", 3));
    } else if (which === "exegesis") {
      part(_t("Word by word"), wordByWord);
      part(_t("How it hangs together"), bones);
      part(_t("Words worth a look"), worth);
      part(_t("In other versions"), versions);
      part(_t("Footnotes"), footnotes);
      part(_t("Passages that go with it"), passages);
      part(_t("Commentaries"), commentaries);
    } else {
      part(S, mine("sermons", 4), "sermons");
      part(_t("How others preached it"), () => library(true));
      part(_t("Quotes and illustrations"), quotes);
      part(_t("Passages that go with it"), passages);
      part(_t("Words worth a look"), worth);
      part(_t("Commentaries"), commentaries);
    }
    page.append(wait);
    this.pageEl.replaceChildren(page);
    this.pageEl.scrollTop = 0;
    this.guideDone = Promise.all(jobs).then(async () => {
      if (!live()) return;
      wait.remove();
      if (which !== "passage") return;
      const own = await this.ownedOn(ref);
      if (own && live()) page.append(own);
    });
  },

  // A new note for a sermon on the passage, with its text at the top and room to write.
  async sermonNote(ref, id) {
    try { const path = await this.newSermonNote(ref, id); if (path) this.view.openNote(path); } catch (e) { console.error("Library: sermon note", e); new Notice(_t("The note couldn't be made.")); }
  },
  // Its day is the Sunday that is coming, until the reader puts another. "" when they were asked for a folder and turned away.
  async newSermonNote(ref, id) {
    const { vault } = this.app, folder = await SermonNote.where(this.app, ref.book);
    if (!folder) return "";
    const verses = (await this.lib.prime())[ref.book][ref.chapter - 1].length, lo = code(ref.book, ref.chapter, ref.from || 1), hi = code(ref.book, ref.chapter, ref.from ? Math.min(ref.to, verses) : verses);
    let text = ""; // from the Bible that is being read, or from one that has the passage when that one doesn't
    for (const one of new Set([id, "prime", "bsb"])) if ((text = (await compose(this.lib, [one], [{ lo, hi }], { ...copyOpts(this.view.plugin.data), layout: "run", ref: "after" }).catch(() => null))?.note?.trim() || "")) break;
    const base = `${folder}/${refText(ref).replace(/:/g, ".")}`, day = dayOf(nextSunday());
    let path = `${base}.md`;
    for (let i = 2; vault.getAbstractFileByPath(path); i++) path = `${base} (${i}).md`;
    let dir = "";
    for (const bit of folder.split("/")) { dir = dir ? `${dir}/${bit}` : bit; if (!vault.getAbstractFileByPath(dir)) await vault.createFolder(dir); }
    const chapter = chapterLink(this.app, ref.book, ref.chapter) || _t("[[Notes on {0} {1}]]", bookName(ref.book), ref.chapter), { template } = SermonNote.own(), own = template && !isPrivate(template) && vault.getAbstractFileByPath(template);
    if (template && !own) new Notice(_t("Your template for sermon notes isn't there any more. Choose another in the settings."));
    if (own) {
      const { dateFormat: date, timeFormat: time } = this.app.internalPlugins?.getPluginById?.("templates")?.instance?.options || {};
      await vault.create(path, fromTemplate(await vault.read(own), { passage: refText(ref), chapter, day, title: lastName(path).replace(/\.md$/, ""), verses: text, formats: { date, time } }));
    } else {
      const near = (await this.lib.crossRefs(ref.book, ref.chapter, ref.from || 1)).slice(0, 5).map((x) => `- ${refText(x)}`).join("\n");
      await vault.create(path, _t("---\npassage: \"{0}\"\nchapter: {1}\ndate: {2}\n---\n\n{3}\n\n## Main point\n\n\n## Outline\n\n\n## Illustrations\n\n\n## Application\n\n{4}", refText(ref), yamlText(chapter), day, text, near ? _t("\n## Passages that go with it\n\n{0}\n", near) : ""));
    }
    SermonNote.made.set(path, ref);
    return path;
  },
});

function setUpGuides(plugin) {
  SermonNote.plugin = plugin;
  plugin.addCommand({ id: "commentary", name: _t("Open a commentary"), callback: async () => (await plugin.show()).commentary() });
  for (const [which, [name]] of Object.entries(GUIDES)) plugin.addCommand({ id: `guide-${which}`, name, callback: async () => {
    const view = await plugin.show(), lead = view.reader?.place?.kind === "bible" ? view.reader : view.leader();
    return view.guide(which, lead ? lead.guideRef() : spotOf(plugin.data.last || HERE));
  } });
}
Object.assign(module.exports.test, { runRef, GUIDES });
