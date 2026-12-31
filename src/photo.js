// ---------------------------------------------------------------- reading a photo of a shelf
// Everything here happens on this computer: the photo is never sent anywhere. The reader (PaddleOCR's models run by
// ONNX Runtime, and libheif for iPhone photos) comes with the plugin; what it has learned, the two models, is a file added
// the first time a photo is chosen. No program is ever downloaded: Obsidian doesn't allow that. It works in a thread
// of its own so Obsidian stays quick while it reads. photoWorker is sent to that thread as text: it can use nothing
// outside itself.

function photoWorker() {
  /* global ort, libheif -- both are loaded inside this thread, below */
  const FULL = 4096;
  let DET = 2240, det, rec, chars, heif;
  const say = (step, n, of) => self.postMessage({ step, n, of });

  async function start({ files, programs, code, small }) {
    if (small) DET = 1472; // a phone ends an app that takes much memory: two thirds of a gigabyte in all, where the larger size takes over one
    try { Object.defineProperty(self, "process", { value: undefined, configurable: true }); } catch { self.process = undefined; } // Obsidian's workers look like Node to the reader, which then asks for files that aren't there
    const url = (t) => URL.createObjectURL(new Blob([t], { type: "text/javascript" }));
    importScripts(url(code.ort));
    ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.logLevel = "error";
    ort.env.wasm.wasmPaths = { mjs: url(code.glue) }; ort.env.wasm.wasmBinary = programs.ort;
    const open = (b) => ort.InferenceSession.create(b, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
    det = await open(files["det.ort"]); rec = await open(files["rec.ort"]);
    chars = ["", ...new TextDecoder().decode(files["chars.txt"]).split("\n")];
    heif = { code: code.heif, wasm: programs.heif };
  }

  async function picture(bytes) {
    const kind = String.fromCharCode(...bytes.subarray(4, 12));
    if (!/^ftyp(?:hei|hev|mif|msf)/.test(kind)) return createImageBitmap(new Blob([bytes]), { imageOrientation: "from-image" });
    if (!heif.lib) {
      importScripts(URL.createObjectURL(new Blob([heif.code], { type: "text/javascript" })));
      heif.lib = await libheif({ wasmBinary: heif.wasm.buffer.slice(heif.wasm.byteOffset, heif.wasm.byteOffset + heif.wasm.byteLength) });
      if (heif.lib.ready) await heif.lib.ready;
    }
    const all = new heif.lib.HeifDecoder().decode(bytes);
    if (!all.length) throw new Error(_t("no picture in it"));
    const im = all.find((x) => x.is_primary?.()) || all[0], w = im.get_width(), h = im.get_height(), to = new ImageData(w, h);
    await new Promise((ok, no) => im.display(to, (r) => (r ? ok() : no(new Error(_t("the photo couldn't be opened"))))));
    for (const x of all) x.free?.();
    return createImageBitmap(to);
  }
  const sheet = (w, h) => { const c = new OffscreenCanvas(w, h), x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; return x; };

  // Where there is text: the model gives a map of it, and each patch on the map becomes the tightest box around it.
  async function findText(px, w, h) {
    const x = new Float32Array(3 * w * h), n = w * h;
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) x[c * n + i] = (px[i * 4 + 2 - c] / 255 - 0.5) / 0.5;
    const out = await det.run({ [det.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, h, w]) }), map = out[det.outputNames[0]].data;
    const seen = new Uint8Array(n), boxes = [], stack = new Int32Array(n);
    for (let s = 0; s < n; s++) {
      if (seen[s] || map[s] <= 0.3) continue;
      let top = 0, sum = 0, count = 0; const edge = [];
      stack[top++] = s; seen[s] = 1;
      while (top) {
        const i = stack[--top], a = i % w, b = (i / w) | 0; let rim = false;
        sum += map[i]; count++;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const p = a + dx, q = b + dy, j = q * w + p;
          if (p < 0 || q < 0 || p >= w || q >= h || map[j] <= 0.3) { rim = true; continue; }
          if (!seen[j]) { seen[j] = 1; stack[top++] = j; }
        }
        if (rim) edge.push([a, b]);
      }
      if (count < 24 || sum / count < 0.5) continue;
      const r = tightest(edge), grow = (r.w * r.h * 1.6) / (2 * (r.w + r.h));
      r.w += 2 * grow; r.h += 2 * grow;
      if (Math.min(r.w, r.h) >= 6) boxes.push(r);
    }
    return boxes;
  }
  function tightest(pts) {
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (list) => { const s = []; for (const p of list) { while (s.length > 1 && turn(s[s.length - 2], s[s.length - 1], p) <= 0) s.pop(); s.push(p); } s.pop(); return s; };
    const hull = [...half(pts), ...half([...pts].reverse())];
    let best = null;
    for (let i = 0; i < hull.length; i++) {
      const p = hull[i], q = hull[(i + 1) % hull.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (!len) continue;
      const ux = (q[0] - p[0]) / len, uy = (q[1] - p[1]) / len; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (const [x, y] of hull) { const a = x * ux + y * uy, b = y * ux - x * uy; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
      const W = a1 - a0 + 1, H = b1 - b0 + 1;
      if (!best || W * H < best.area) best = { area: W * H, x: ((a0 + a1) / 2) * ux - ((b0 + b1) / 2) * uy, y: ((a0 + a1) / 2) * uy + ((b0 + b1) / 2) * ux, w: W, h: H, t: Math.atan2(uy, ux) };
    }
    best ||= { x: pts[0][0], y: pts[0][1], w: 1, h: 1, t: 0 };
    if (best.h > best.w) { [best.w, best.h] = [best.h, best.w]; best.t += Math.PI / 2; }
    // The angle the words run: across the page from left to right, or down it.
    best.t = Math.atan2(Math.sin(best.t), Math.cos(best.t));
    if (best.t > Math.PI * 0.75) best.t -= Math.PI; if (best.t < -Math.PI * 0.25) best.t += Math.PI;
    // A box about as wide as it is high says nothing about the way it runs. Take it as level.
    if (best.w < best.h * 1.35 && best.t > Math.PI / 4) { [best.w, best.h] = [best.h, best.w]; best.t -= Math.PI / 2; }
    best.down = best.t > Math.PI / 4;
    return best;
  }

  async function readLine(big, k, b, flip) {
    const W = Math.max(48, Math.min(2400, Math.ceil(((48 * b.w) / b.h) / 16) * 16)), x = sheet(W, 48), t = b.t + (flip ? Math.PI : 0), s = 48 / (b.h * k);
    x.translate(Math.min(W, b.w * k * s) / 2, 24); x.scale(s, s); x.rotate(-t); x.translate(-b.x * k, -b.y * k);
    x.drawImage(big, 0, 0);
    const px = x.getImageData(0, 0, W, 48).data, n = W * 48, f = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) f[c * n + i] = px[i * 4 + 3] ? (px[i * 4 + 2 - c] / 255 - 0.5) / 0.5 : 0;
    const out = (await rec.run({ [rec.inputNames[0]]: new ort.Tensor("float32", f, [1, 3, 48, W]) }))[rec.outputNames[0]], [, T, C] = out.dims, d = out.data;
    let text = "", last = 0, sum = 0, count = 0;
    for (let i = 0; i < T; i++) {
      let m = 0, v = -1;
      for (let c = 0; c < C; c++) { const y = d[i * C + c]; if (y > v) { v = y; m = c; } }
      if (m && m !== last) { text += chars[m]; sum += v; count++; }
      last = m;
    }
    return { text: text.replace(/\s+/g, " ").trim(), sure: count ? sum / count : 0 };
  }

  // Which lines are on the same spine: they follow one another along it, or stand side by side on it, and the cover
  // between them is the same colour with no edge crossing it.
  function spines(lines, px, w, h) {
    const at = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= w || y >= h) return null; const i = (y * w + x) * 4; return [px[i], px[i + 1], px[i + 2]]; };
    const far = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) : 999), mid = (v) => v.sort((a, b) => a - b)[v.length >> 1];
    for (const l of lines) {
      l.ux = Math.cos(l.t); l.uy = Math.sin(l.t);
      const ring = [];
      for (let i = 0; i <= 20; i++) for (const s of [-1, 1]) { const a = (i / 20 - 0.5) * l.w * 0.96, b = s * l.h * 0.46, c = at(l.x + a * l.ux - b * l.uy, l.y + a * l.uy + b * l.ux); if (c) ring.push(c); }
      l.back = ring.length ? [0, 1, 2].map((c) => mid(ring.map((r) => r[c]))) : [0, 0, 0];
    }
    const boss = lines.map((_, i) => i), root = (i) => (boss[i] === i ? i : (boss[i] = root(boss[i])));
    const plainBetween = (a, x0, y0, x1, y1, room) => { let n = 0, bad = 0; for (let i = 0; i <= 24; i++) { const c = at(x0 + ((x1 - x0) * i) / 24, y0 + ((y1 - y0) * i) / 24); n++; if (far(c, a.back) > room) bad++; } return bad / n; };
    for (let i = 0; i < lines.length; i++) for (let j = 0; j < lines.length; j++) {
      const a = lines[i], b = lines[j];
      if (i === j || root(i) === root(j)) continue;
      const dx = b.x - a.x, dy = b.y - a.y, along = dx * a.ux + dy * a.uy, over = dy * a.ux - dx * a.uy;
      if (a.down === b.down) {
        let turn = Math.abs(a.t - b.t); if (turn > 0.22) continue;
        const gap = Math.abs(along) - (a.w + b.w) / 2, thick = Math.max(a.h, b.h), same = far(a.back, b.back) < 75;
        if (gap > -thick * 0.6 && Math.abs(over) < thick * 0.62) {
          const s = Math.sign(along), x0 = a.x + s * a.ux * a.w * 0.5, y0 = a.y + s * a.uy * a.w * 0.5, x1 = b.x - s * b.ux * b.w * 0.5, y1 = b.y - s * b.uy * b.w * 0.5;
          if (gap < thick * 0.8 || (gap < thick * 9 && same && plainBetween(a, x0, y0, x1, y1, 80) < 0.25)) boss[root(j)] = root(i);
        } else if (gap < 0 && same) {
          const space = Math.abs(over) - (a.h + b.h) / 2, s = Math.sign(over);
          if (space < Math.min(a.h, b.h) * 0.9 && -gap > Math.min(a.w, b.w) * 0.5) {
            // A line drawn along the space between the two: on one cover it stays that cover's colour.
            const lo = Math.max(-a.w / 2, along - b.w / 2), hi = Math.min(a.w / 2, along + b.w / 2), o = s * (a.h / 2 + space / 2), p = (v) => [a.x + v * a.ux - o * a.uy, a.y + v * a.uy + o * a.ux];
            const [x0, y0] = p(lo), [x1, y1] = p(hi);
            if (plainBetween(a, x0, y0, x1, y1, 48) < 0.12) boss[root(j)] = root(i);
          }
        }
      } else if (a.down && Math.abs(over) < a.h * 0.75 && b.w < a.h * 3.2) {
        const gap = Math.abs(along) - a.w / 2 - b.h / 2;
        if (gap < a.h * 2.5 && gap > -b.h && (far(a.back, b.back) < 90 || gap < a.h * 0.5)) boss[root(j)] = root(i);
      }
    }
    const gather = () => { const sets = new Map(); lines.forEach((l, i) => sets.set(root(i), [...(sets.get(root(i)) || []), l])); return sets; };
    // Then the strays. On one shelf two different books don't stand in the same column, so a line that sits within the
    // width of a spine and within the height of the shelf is on that spine, whatever colour its label is.
    const seen = (set, m) => { const o = { a0: 1e9, a1: -1e9, b0: 1e9, b1: -1e9 }; for (const l of set) { const dx = l.x - m.x, dy = l.y - m.y, a = dx * m.ux + dy * m.uy, b = dy * m.ux - dx * m.uy, [la, lb] = l.down === m.down ? [l.w / 2, l.h / 2] : [l.h / 2, l.w / 2]; o.a0 = Math.min(o.a0, a - la); o.a1 = Math.max(o.a1, a + la); o.b0 = Math.min(o.b0, b - lb); o.b1 = Math.max(o.b1, b + lb); } return o; };
    const biggest = (set) => set.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
    let sets = [...gather()].map(([k, set]) => ({ k, set, m: biggest(set) })).filter((g) => g.m.down);
    const highs = sets.map((g) => { const o = seen(g.set, g.m); return o.a1 - o.a0; }).sort((a, b) => a - b), high = (highs[Math.floor(highs.length * 0.9)] || 0) * 1.08;
    for (const g of sets) g.o = seen(g.set, g.m);
    const strays = [...gather()].map(([k, set]) => ({ k, set, m: biggest(set) })).sort((a, b) => a.m.w * a.m.h - b.m.w * b.m.h);
    for (const t of strays) {
      let best = null;
      for (const g of sets) {
        if (root(g.k) === root(t.k) || g.m.w * g.m.h < t.m.w * t.m.h || (t.m.down && Math.abs(t.m.t - g.m.t) > 0.22)) continue;
        const o = seen(t.set, g.m), mid = (o.b0 + o.b1) / 2, wide = g.o.b1 - g.o.b0, off = Math.abs(mid - (g.o.b0 + g.o.b1) / 2) / wide, over = Math.min(o.a1, g.o.a1) - Math.max(o.a0, g.o.a0);
        if (o.b1 - o.b0 > wide * 1.7 || off > 0.42 || over > (o.a1 - o.a0) * 0.3 || Math.max(o.a1, g.o.a1) - Math.min(o.a0, g.o.a0) > high) continue;
        if (!best || off < best.off) best = { g, off };
      }
      if (best) { boss[root(t.k)] = root(best.g.k); best.g.set = [...best.g.set, ...t.set]; best.g.o = seen(best.g.set, best.g.m); }
    }
    return [...gather().values()].map((set) => {
      const main = set.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a)), s = main.flip ? -1 : 1, blocks = [];
      const spot = set.map((l) => ({ l, a: s * ((l.x - main.x) * main.ux + (l.y - main.y) * main.uy), b: s * ((l.y - main.y) * main.ux - (l.x - main.x) * main.uy), len: l.down === main.down ? l.w : l.h })).sort((p, q) => p.a - p.len / 2 - (q.a - q.len / 2));
      for (const p of spot) { const last = blocks[blocks.length - 1]; if (last && p.a - p.len / 2 < last.end - Math.min(p.len, last.end - last.start) * 0.4) { last.items.push(p); last.end = Math.max(last.end, p.a + p.len / 2); } else blocks.push({ items: [p], start: p.a - p.len / 2, end: p.a + p.len / 2 }); }
      const ys = set.map((l) => (l.down ? l.w : l.h) / 2);
      return { parts: blocks.map((b) => b.items.sort((p, q) => p.b - q.b).map((p) => p.l.text).join(" ")), sure: set.reduce((n, l) => n + l.sure * l.text.length, 0) / set.reduce((n, l) => n + l.text.length, 0), x: main.x, y: main.y, top: Math.min(...set.map((l, i) => l.y - ys[i])), bottom: Math.max(...set.map((l, i) => l.y + ys[i])) };
    });
  }
  // Left to right along each shelf, the top shelf first, so the list can be checked against the photo.
  function inOrder(books) {
    const rows = [];
    for (const b of [...books].sort((p, q) => (q.bottom - q.top) - (p.bottom - p.top))) {
      const y = (b.top + b.bottom) / 2, r = rows.find((r) => y > r.top && y < r.bottom);
      if (r) r.books.push(b); else rows.push({ top: b.top, bottom: b.bottom, books: [b] });
    }
    return rows.sort((a, b) => a.top - b.top).flatMap((r) => r.books.sort((a, b) => a.x - b.x));
  }

  async function read(bytes) {
    say("open");
    const im = await picture(bytes), full = Math.min(1, FULL / Math.max(im.width, im.height)), big = sheet(Math.round(im.width * full), Math.round(im.height * full));
    big.drawImage(im, 0, 0, big.canvas.width, big.canvas.height); im.close?.();
    const s = Math.min(1.6, DET / Math.max(big.canvas.width, big.canvas.height)), w = Math.max(32, Math.round((big.canvas.width * s) / 32) * 32), h = Math.max(32, Math.round((big.canvas.height * s) / 32) * 32), small = sheet(w, h);
    small.drawImage(big.canvas, 0, 0, w, h);
    const px = small.getImageData(0, 0, w, h).data, k = big.canvas.width / w;
    say("find");
    const lines = await findText(px, w, h), down = lines.filter((l) => l.down).sort((a, b) => b.w * b.h - a.w * a.h);
    let n = 0, up = 0;
    const both = async (l) => { const a = await readLine(big.canvas, k, l, false), b = await readLine(big.canvas, k, l, true); return b.sure * Math.min(6, b.text.length) > a.sure * Math.min(6, a.text.length) ? Object.assign(l, b, { flip: true }) : Object.assign(l, a, { flip: false }); };
    // Titles run down the spine in English and up it in some other languages. The biggest few show which.
    for (const l of down.slice(0, 7)) { await both(l); up += l.flip ? 1 : -1; say("read", ++n, lines.length); }
    for (const l of lines) {
      if (l.text != null) continue;
      Object.assign(l, await readLine(big.canvas, k, l, l.down && up > 0), { flip: l.down && up > 0 });
      if (l.down && l.sure < 0.8) await both(l);
      if (++n % 5 === 0) say("read", n, lines.length);
    }
    return inOrder(spines(lines.filter((l) => l.sure > 0.62 && /[\p{L}\d]/u.test(l.text)), px, w, h)).map(({ parts, sure }) => ({ parts, sure }));
  }

  self.onmessage = async ({ data }) => {
    try {
      if (data.start) { await start(data.start); self.postMessage({ ready: true }); } else self.postMessage({ books: await read(data.photo) });
    } catch (e) { self.postMessage({ error: String(e?.message || e) }); }
  };
}
