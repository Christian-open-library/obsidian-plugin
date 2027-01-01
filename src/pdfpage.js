// ---------------------------------------------------------------- the pages of a PDF, as they are printed
// "PDF page" shows them here, in the tab the book is open in, and goes back to its words at the same page. They run on
// under each other. Only the ones near the screen are drawn, and the words on them can be chosen and copied.
// Obsidian's own reader of PDFs does the drawing. A PDF is only looked at, never changed.

const PAGE_PIXELS = 16e6, PAGE_FAR = 2; // the most one page is drawn with, and how many screens away one is let go again
// The words lie over the print line by line, with nothing between the lines. There a choice would jump to the end of the page,
// so while one is made a blank sheet stands right behind its last word, as in Obsidian's own reader of PDFs.
function steadyChoice(sheet) {
  const doc = sheet.ownerDocument; let was = null;
  const rest = () => { was = null; for (const l of sheet.querySelectorAll(".textLayer.selecting")) { l.classList.remove("selecting"); const x = l.querySelector(".endOfContent"); if (x) { x.removeAttribute("style"); l.append(x); } } };
  const down = (e) => { const l = e.button ? null : e.target.closest?.(".textLayer"); if (l) l.classList.add("selecting"); };
  const moved = () => {
    const s = doc.getSelection(); if (!s.rangeCount || !sheet.querySelector(".textLayer.selecting")) return;
    const r = s.getRangeAt(0), back = !!was && (r.compareBoundaryPoints(Range.END_TO_END, was) === 0 || r.compareBoundaryPoints(Range.START_TO_END, was) === 0);
    let at = back ? r.startContainer : r.endContainer; if (at.nodeType === 3) at = at.parentNode;
    if (!back && r.endOffset === 0 && sheet.contains(at)) do { while (!at.previousSibling) { at = at.parentNode; if (!at || at === sheet) return; } at = at.previousSibling; } while (!at.childNodes.length);
    const l = at.parentElement?.closest(".textLayer"), x = l && sheet.contains(l) && l.querySelector(".endOfContent");
    if (x && at !== x) { l.classList.add("selecting"); x.style.userSelect = "text"; at.parentElement.insertBefore(x, back ? at : at.nextSibling); }
    was = r.cloneRange();
  };
  sheet.addEventListener("mousedown", down); doc.addEventListener("selectionchange", moved); doc.addEventListener("pointerup", rest);
  return () => { doc.removeEventListener("selectionchange", moved); doc.removeEventListener("pointerup", rest); };
}
const pageSpot = (text, n) => Math.max(0, text.search(new RegExp(`^###### Page ${n}$`, "m")));
Object.assign(Reader.prototype, {
  // Whether this PDF was last looked at as pages: then it opens that way.
  asPages(path, on) {
    const list = (this.opts.pages ??= []), i = list.indexOf(path);
    if (on === undefined) return i >= 0 && !onTouch();
    if (i >= 0) list.splice(i, 1);
    if (on) { list.push(path); if (list.length > 300) list.shift(); }
    this.view.plugin.keep();
  },
  // From the words to the page and back. It is the same place, so "Back" doesn't stop at it. With Ctrl or Cmd held: in a new tab.
  async turnPdf(newTab = false) {
    const p = this.place, go = (to) => (newTab ? this.view.go(to, { newTab: true }) : this.go(to, { keep: true }));
    if (p.kind === "pdf") { if (!newTab) this.asPages(p.path, false); return go({ kind: "doc", path: p.path, at: p.from || 0, asText: true }); }
    const from = this.topAt(), page = Pdfs.page(await this.lib.read(p.path), from);
    if (this.place !== p) return;
    if (!newTab) this.asPages(p.path, true);
    return go({ kind: "pdf", path: p.path, page, from });
  },
  async showPdf(p, live) {
    this.docBar(p);
    const say = h("p.lib-empty", { role: "status", text: _t("Opening the PDF…") }); this.pageEl.replaceChildren(say); this.pageEl.scrollTop = 0;
    const file = this.app.vault.getAbstractFileByPath(p.path); let pdf = null, seen = null, room = null, over = false, loose = null;
    this.owner = { unload() { over = true; seen?.disconnect(); room?.disconnect(); loose?.(); pdf?.destroy?.(); } };
    const inObsidian = () => this.view.openNote(`${p.path}#page=${this.place.page || p.page || 1}`), away = (t) => { if (live()) this.pageEl.replaceChildren(h("div.lib-live-note", null, h("p", { text: t }), h("p", null, h("button.lib-btn.lib-main", { type: "button", text: _t("Open it in Obsidian"), onclick: inObsidian })))); };
    let words = "", L, first;
    try {
      if (!file) throw new Error(_t("{0} is no longer in the vault", p.path));
      const own = (x) => new URL(`/lib/pdfjs/${x}/`, document.baseURI).href;
      [L, words] = await Promise.all([loadPdfJs(), this.lib.read(p.path).catch(() => "")]);
      const data = new Uint8Array(await this.app.vault.readBinary(file)); if (over) return;
      pdf = await L.getDocument({ data, isEvalSupported: false, cMapUrl: own("cmaps"), cMapPacked: true, standardFontDataUrl: own("standard_fonts"), wasmUrl: own("wasm"), iccUrl: own("iccs") }).promise;
      if (over) return void pdf.destroy?.();
      first = await pdf.getPage(1);
    } catch (e) {
      if (over) return;
      console.error("Library: PDF not opened", p.path, e);
      this.asPages(p.path, false); // the words next time
      return away(e?.name === "PasswordException" ? _t("This PDF has a password. Obsidian can ask you for it.") : _t("This PDF couldn't be opened here."));
    }
    const shape = (pg) => { const { width, height } = pg.getViewport({ scale: 1 }); return [width, height]; }, usual = shape(first); if (over) return;
    const box = this.pageEl, n = pdf.numPages, leaves = Array.from({ length: n }, (_, i) => h("div.lib-pdf-p", { "data-page": i + 1, style: `aspect-ratio:${usual[0]}/${usual[1]}` }));
    const zoom = [iconButton("zoom-out", _t("Zoom out")), iconButton("zoom-in", _t("Zoom in"))], sheet = h("div.lib-scan-sheet.lib-pdf-sheet", null, leaves), at = h("input.lib-pdf-at", { type: "text", inputmode: "numeric", autocomplete: "off", "aria-label": _t("Page") });
    const back = iconButton("arrow-up", _t("Previous page"), () => step(-1)), on = iconButton("arrow-down", _t("Next page"), () => step(1));
    const page = h("div.lib-scan-page.lib-pdf-page", null, h("div.lib-scan-acts.lib-pdf-acts", null, back, on, h("label.lib-pdf-n", null, at, h("span", { text: _t("of {0}", nf.format(n)) })), h("span.lib-scan-zoom", null, zoom), h("button.lib-more.lib-pdf-out", { type: "button", text: _t("Open in Obsidian"), title: _t("Open this page in Obsidian's own PDF reader"), onclick: inObsidian })), sheet);
    box.replaceChildren(page);
    const acts = page.firstChild, top = () => box.getBoundingClientRect().top + acts.offsetHeight;

    // One page is drawn as sharp as it is wide on the screen, and anew when that changes.
    const drawn = new Map(), scaleOf = (el, w) => el.clientWidth / w;
    const draw = async (el) => {
      const i = +el.dataset.page; let d = drawn.get(el); if (over || !el.clientWidth) return;
      if (!d) drawn.set(el, (d = {}));
      const wide = el.clientWidth * (el.ownerDocument.defaultView.devicePixelRatio || 1); if (d.wide && Math.abs(d.wide - wide) < 2) return;
      d.wide = wide; d.job?.cancel();
      try {
        const pg = i === 1 ? first : await pdf.getPage(i); if (over || drawn.get(el) !== d || d.wide !== wide) return;
        const [w, high] = shape(pg), was = el.offsetHeight;
        if (!d.shaped) { d.shaped = true; el.style.aspectRatio = `${w}/${high}`; if (el.getBoundingClientRect().bottom < top()) box.scrollTop += el.offsetHeight - was; } // one of another size, above: what is read stays where it is
        const view = pg.getViewport({ scale: Math.min(wide / w, Math.sqrt(PAGE_PIXELS / (w * high))) }), canvas = h("canvas", { "aria-hidden": "true" }); canvas.width = Math.floor(view.width); canvas.height = Math.floor(view.height);
        d.job = pg.render({ canvasContext: canvas.getContext("2d"), canvas, viewport: view }); await d.job.promise; if (over || drawn.get(el) !== d || d.wide !== wide) return;
        d.canvas?.remove(); el.prepend((d.canvas = canvas)); el.style.setProperty("--total-scale-factor", scaleOf(el, w)); d.w = w;
        if (!d.text && L.TextLayer) { d.text = h("div.textLayer"); el.append(d.text); await new L.TextLayer({ textContentSource: await pg.getTextContent(), container: d.text, viewport: pg.getViewport({ scale: 1 }) }).render(); d.text.append(h("div.endOfContent")); }
      } catch (e) { if (e?.name !== "RenderingCancelledException" && !over) { console.error("Library: page of a PDF not drawn", i, e); d.wide = 0; } }
    };
    const let_go = (el) => { const d = drawn.get(el); if (!d) return; drawn.delete(el); d.job?.cancel(); el.replaceChildren(); };
    const near = new Set(); let soon = 0;
    const redraw = () => { clearTimeout(soon); soon = setTimeout(() => { for (const el of near) { const d = drawn.get(el); if (d?.w) el.style.setProperty("--total-scale-factor", scaleOf(el, d.w)); draw(el); } }, 120); };
    // Chosen words are kept, also when the page they are on is scrolled away.
    const chosen = (el) => { const s = winNow().getSelection(); return s && !s.isCollapsed && s.containsNode(el, true); };

    const look = fitScan(box, page, sheet, null, zoom, 1, redraw);
    const here = () => { const y = top() + (box.clientHeight - acts.offsetHeight) * 0.35; let a = 0, b = n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (leaves[m].getBoundingClientRect().top <= y) a = m; else b = m - 1; } return a + 1; };
    const show = (i) => { i = Math.min(n, Math.max(1, i)); box.scrollTop += leaves[i - 1].getBoundingClientRect().top - top() - 8; mark(i); };
    const step = (d) => show(this.place.page + d);
    let saving = 0;
    const mark = (i) => {
      if (document.activeElement !== at) at.value = i;
      back.disabled = i === 1; on.disabled = i === n;
      if (this.place.page === i && saving) return;
      this.place.page = i; this.place.from = pageSpot(words, i); clearTimeout(saving);
      saving = setTimeout(() => { if (!live()) return; const key = this.lib.describe(p.path).work, kept = this.opts.left; delete kept[key]; kept[key] = [p.path, this.place.from]; this.view.plugin.keep(); this.view.saveLayout(); }, 400);
    };
    this.turnTo = (i) => show(i); this.stepPage = step;
    at.addEventListener("focus", () => at.select());
    at.addEventListener("blur", () => { at.value = this.place.page; });
    at.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") box.focus(); if (e.key === "Enter") { const i = parseInt(at.value); box.focus(); if (i) show(i); } });
    let wait = 0; const moved = () => { if (wait) return; wait = requestAnimationFrame(() => { wait = 0; if (live() && box.clientHeight) mark(here()); }); };
    show(p.page || 1); await null;
    box.onscroll = moved; loose = steadyChoice(sheet);
    seen = new IntersectionObserver((es) => { for (const { target: el, isIntersecting: yes } of es) if (yes) { near.add(el); draw(el); } else if (!chosen(el) && box.clientHeight) { near.delete(el); let_go(el); } }, { root: box, rootMargin: `${PAGE_FAR * 50}% 0px` });
    for (const el of leaves) seen.observe(el);
    let w = box.clientWidth; room = new ResizeObserver(() => { if (box.clientWidth && box.clientWidth !== w) { w = box.clientWidth; redraw(); } }); room.observe(box);
    return look;
  },
});
