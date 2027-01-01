// ---------------------------------------------------------------- a closer look at a printed page
// Two fingers, a double tap or double click, a trackpad, the wheel with Ctrl or Cmd held, and on a computer two buttons.
// The page only gets wider inside what already scrolls, so moving around it is the system's own scrolling, in every
// direction. What was under the fingers stays under them.

const ZOOM_MOST = 6, ZOOM_TAP = 2.5;

// `page` holds everything, `sheet` the picture. `start` is how close the page before this one was looked at.
// `again`: a sheet of pages with words on them, drawn anew by this when their size has changed. There a mouse chooses words.
function fitScan(box, page, sheet, img, [out, into], start = 1, again = null) {
  let z = 1, run = 0, late = 0, sharp = false, mid = null, wide = 0;
  // A place on the sheet, as shares of its width and height, and that place brought back to x, y on the screen.
  const at = (x, y) => { const r = sheet.getBoundingClientRect(); return [(x - r.left) / r.width, (y - r.top) / (r.height || 1)]; };
  const put = ([a, b], x, y) => { const r = sheet.getBoundingClientRect(); box.scrollLeft += r.left + a * r.width - x; box.scrollTop += r.top + b * r.height - y; };
  const set = (to, x, y, spot = at(x, y)) => {
    z = Math.min(ZOOM_MOST, Math.max(1, to)); if (z < 1.02) z = 1;
    page.style.setProperty("--z", z); page.classList.toggle("lib-zoomed", z > 1);
    out.disabled = z === 1; into.disabled = z === ZOOM_MOST;
    put(spot, x, y); clearTimeout(late); late = setTimeout(sharpen, 250);
  };
  const stop = () => cancelAnimationFrame(run);
  const glide = (to, x, y) => {
    stop();
    const win = box.ownerDocument.defaultView, from = z, spot = at(x, y), t0 = performance.now();
    if (win.matchMedia("(prefers-reduced-motion: reduce)").matches) return set(to, x, y, spot);
    const step = () => { const t = Math.min(1, (performance.now() - t0) / 140); set(from + (to - from) * (1 - (1 - t) ** 3), x, y, spot); if (t < 1) run = requestAnimationFrame(step); };
    step();
  };
  const turn = (x, y) => glide(z > 1 ? 1 : ZOOM_TAP, x, y);
  // The whole picture is asked for once, and only when someone looks closer than the first one is sharp.
  const sharpen = async () => {
    if (again) return again();
    if (sharp || z === 1 || !img.isConnected || !img.naturalWidth || sheet.clientWidth * box.ownerDocument.defaultView.devicePixelRatio < img.naturalWidth * 1.15) return;
    sharp = true;
    const full = new Image(); full.src = img.src.replace("/full/1200,/", "/full/max/");
    if (full.src === img.src) return;
    try { await full.decode(); if (img.isConnected) img.src = full.src; } catch { /* the first picture stays */ }
  };

  const by = (k) => () => { const b = box.getBoundingClientRect(), s = sheet.getBoundingClientRect(); glide(z * k, b.left + b.width / 2, Math.max(b.top, s.top)); };
  into.addEventListener("click", by(1.5)); out.addEventListener("click", by(1 / 1.5));

  // Fingers. One finger is left to the system, which scrolls.
  const two = (e) => { const [a, b] = e.touches; return [Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2]; };
  let pin = null, tap = null, last = null, fingers = 0;
  page.addEventListener("touchstart", (e) => {
    fingers = e.touches.length; stop();
    if (fingers === 2) { const [d, x, y] = two(e); pin = { d, z, spot: at(x, y) }; tap = last = null; e.preventDefault(); } else { const t = e.touches[0]; pin = null; tap = fingers === 1 && sheet.contains(e.target) ? { x: t.clientX, y: t.clientY, t: e.timeStamp } : null; }
  }, { passive: false });
  page.addEventListener("touchmove", (e) => {
    if (pin && e.touches.length === 2) { if (e.cancelable) e.preventDefault(); const [d, x, y] = two(e); set((pin.z * d) / pin.d, x, y, pin.spot); } else if (tap && Math.hypot(e.touches[0].clientX - tap.x, e.touches[0].clientY - tap.y) > 10) tap = last = null;
  }, { passive: false });
  page.addEventListener("touchend", (e) => {
    fingers = e.touches.length; if (fingers < 2) pin = null;
    if (fingers || !tap || e.timeStamp - tap.t > 300) { tap = last = null; return; }
    if (last && tap.t - last.t < 350 && Math.hypot(tap.x - last.x, tap.y - last.y) < 30) { e.preventDefault(); turn(tap.x, tap.y); last = null; } else last = { ...tap, t: e.timeStamp };
    tap = null;
  }, { passive: false });
  page.addEventListener("touchcancel", () => { pin = tap = last = null; fingers = 0; });

  // A trackpad: Chrome's engine tells of two fingers as a wheel with Ctrl held, Safari's in words of its own (an iPad with a keyboard).
  // One movement keeps to the spot it began at. A notch of a real wheel counts for less than its size.
  let turned = null;
  page.addEventListener("wheel", (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault(); e.stopPropagation(); stop();
    const { clientX: x, clientY: y } = e, d = e.deltaY * (e.deltaMode ? 16 : 1), on = turned && e.timeStamp - turned.t < 250 && Math.hypot(x - turned.x, y - turned.y) < 4;
    turned = { x, y, t: e.timeStamp, spot: on ? turned.spot : at(x, y) }; set(z * Math.exp(-0.45 * Math.tanh(d / 45)), x, y, turned.spot);
  }, { passive: false });
  let pad = null;
  page.addEventListener("gesturestart", (e) => { e.preventDefault(); if (!fingers) { stop(); pad = { z, spot: at(e.clientX, e.clientY), x: e.clientX, y: e.clientY }; } });
  page.addEventListener("gesturechange", (e) => { e.preventDefault(); if (pad && !fingers) set(pad.z * e.scale, pad.x, pad.y, pad.spot); });
  page.addEventListener("gestureend", () => { pad = null; });

  // A mouse: a double click, and the page is taken hold of and moved.
  if (!again) sheet.addEventListener("dblclick", (e) => { e.preventDefault(); turn(e.clientX, e.clientY); });
  let held = null;
  sheet.addEventListener("pointerdown", (e) => { if (again || e.pointerType !== "mouse" || e.button || z === 1) return; stop(); held = { x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop }; sheet.setPointerCapture(e.pointerId); page.classList.add("lib-held"); });
  sheet.addEventListener("pointermove", (e) => { if (held) { box.scrollLeft = held.l + held.x - e.clientX; box.scrollTop = held.t + held.y - e.clientY; } });
  const drop = () => { held = null; page.classList.remove("lib-held"); };
  sheet.addEventListener("pointerup", drop); sheet.addEventListener("pointercancel", drop);

  // How wide a page can be here, without the scroll bar and the margins.
  const measure = () => { const c = box.ownerDocument.defaultView.getComputedStyle(box), w = box.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); if (w > 0) page.style.setProperty("--room", `${w}px`); };
  // Turned on its side, or a pane made wider: the same part of the page stays in the middle.
  const middle = () => { const b = box.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
  const note = () => { if (!page.isConnected) return box.removeEventListener("scroll", note); if (box.clientWidth === wide) mid = z > 1 || again ? at(...middle()) : null; };
  box.addEventListener("scroll", note, { passive: true });
  const room = new ResizeObserver(() => { if (!page.isConnected) return room.disconnect(); const w = box.clientWidth; measure(); if (w && wide && w !== wide && mid) put(mid, ...middle()); if (w) wide = w; });
  room.observe(box);

  measure(); const b = box.getBoundingClientRect(); set(start, b.left + b.width / 2, b.top);
  return { get z() { return z; } };
}
