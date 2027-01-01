// ---------------------------------------------------------------- the open library: the Christian Open Library's books, read through its connector
//
// Nothing here keeps a book. Passages come a few at a time as they are read, stay in memory until Obsidian closes, and
// are never written to disk. What does stay: the sign-in (in Obsidian's own secret store), the names of the books opened
// lately and the place in each, which passage a commentary has on a verse once it was found, and any quote the reader saves.

const LIVE_HOST = "https://mcp.christianopenlibrary.org", MCP = "2026-07-28", KEYCHAIN = EDITION.keychain, METER = "library-live-meter";
const INVITE = "library/invitation", INVITED = "org.christianopenlibrary/invitation", TESTERS = "https://christianopenlibrary.org/testers.html";
const LIVE_LINK = "christian-library"; // obsidian://christian-library?ref=P…
// Where the plugin stops by itself. Following the Bible stops sooner than reading does.
const FOUND = "library-found", FOUND_MOST = 1500, FOUND_DAYS = 60; // places found in commentaries: how many are kept, and how long
const LIVE_MAX = { minute: 24, calls: 380, read: 1400, auto: 400, words: 500 };
const TRADITIONS = ["Anglican", "Baptist", "Catholic", "Congregational", "Lutheran", "Methodist", "Orthodox", "Presbyterian", "Reformed", "Quaker", "Moravian", "Anabaptist"];
const PERIODS = [["early", _t("Early church, to 600"), 1, 600], ["middle", _t("Middle Ages, 600 to 1500"), 600, 1500], ["1500s", "1500s", 1500, 1599], ["1600s", "1600s", 1600, 1699], ["1700s", "1700s", 1700, 1799], ["1800s", _t("1800s and later"), 1800, 1935]];

const keptHere = {}; // when the computer keeps nothing
const kept = (k) => { try { return JSON.parse(window.localStorage.getItem(k)) ?? null; } catch { return keptHere[k] ?? null; } }, keepIt = (k, v) => { keptHere[k] = v; try { window.localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or shut: it counts until Obsidian closes */ } };
const noNet = () => navigator.onLine === false, NO_NET = _t("This needs the internet, and there is no connection now.");
class LiveError extends Error { constructor(kind, message) { super(message); this.kind = kind; } }
const today = () => Math.floor(Date.now() / 864e5); // the server counts days in UTC
const resetsAt = () => new Date((today() + 1) * 864e5).toLocaleTimeString(LANG === "es" ? "es" : [], { hour: "numeric", minute: "2-digit" });
const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
// How many seconds a sign-in is good for, by its own dates. The two are taken from each other, so a wrong clock here does no harm.
const lasts = (t) => { try { const x = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))), n = x.exp - x.iat; return n > 0 && n < 864e2 ? n : 0; } catch { return 0; } };
const OWN_SIGN_IN = "https://api.workos.com/user_management";
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));

// A reference as the library reads it. In a book of one chapter "Jude 1" is its first verse, so the chapter is asked for as "Jude".
const askRef = (r) => (oneChapter(r.book) && !r.from ? enName(r.book) : refText(r, enName).replace("–", "-"));
// The beginning of a passage in a few letters, to know it again.
const printOf = (text) => { let n = 5381; for (const c of plain(text).slice(0, 120)) n = ((n * 33) ^ c.charCodeAt(0)) >>> 0; return n.toString(36); };

class Live {
  constructor(plugin) {
    this.plugin = plugin;
    this.app = plugin.app;
    const at = plugin.data.liveHost; // a copy of the server on this same computer, for tests; nothing else is accepted
    this.host = /^http:\/\/127\.0\.0\.1:\d+$/.test(at || "") ? at : LIVE_HOST;
    this.kept = new Map();
    this.places = new Places();
    this.closed = new Set(); // works that aren't shown for reading here
    this.listeners = new Set();
    try { this.key = JSON.parse(this.app.secretStorage?.getSecret(KEYCHAIN) || "null"); } catch { this.key = null; }
    if (this.key?.host !== this.host) this.key = null;
  }
  get on() { return !!this.key?.refresh || !!this.key?.access; }
  hold(key) {
    this.key = key; this.shut = null; if (!key) this.uninvited = null;
    try { this.app.secretStorage.setSecret(KEYCHAIN, key ? JSON.stringify(key) : ""); } catch (e) { console.error("Library: the sign-in couldn't be kept; it lasts until Obsidian closes", e); }
  }
  tell() { for (const f of this.listeners) f(); }

  async http(url, o = {}) {
    let r;
    if (noNet()) throw new LiveError("offline", NO_NET); // said at once, not after a long wait
    try { r = await Promise.race([requestUrl({ url, throw: false, ...o }), new Promise((_, no) => setTimeout(() => no(new Error(_t("no answer"))), 45000))]); }
    catch { throw new LiveError("offline", noNet() ? NO_NET : _t("The Christian Open Library can't be reached. Check your internet connection.")); }
    let json = null;
    try { json = JSON.parse(r.text); } catch { /* not JSON */ }
    return { status: r.status, json };
  }

  // ------------------------------------------------------------ signing in: the browser opens, and comes back to this computer

  // opened: told the page's address once the browser has been asked to open it. bySelf: the other way, for a computer where
  // links don't open Obsidian: the browser comes back to a page of this plugin's own.
  async signIn(opened, bySelf = false) {
    this.cancel?.(); this.finishing = null; if (byLink()) this.underWay(null); // one that Obsidian was closed on gives way too, and its link no longer counts
    let done, fail, stopped = false; const code = new Promise((ok, no) => { done = ok; fail = no; }), stop = (this.cancel = () => { stopped = true; fail(new LiveError("cancel", _t("Signing in was stopped."))); });
    code.catch(() => {});
    const go = async (p) => { const x = await p; if (stopped) await code; return x; }; // after each step: has it been stopped meanwhile?
    const other = bySelf || onTouch() ? null : () => fail(new LiveError("other", _t("Signing in the other way."))); this.otherWay = null;
    try { return await this.signInWith(go, code, done, fail, opened, bySelf, other); }
    catch (e) { if (e.kind !== "other" || stopped) throw e; } finally { if (this.cancel === stop) this.cancel = null; }
    return this.signIn(opened, true);
  }
  good(u) { return typeof u === "string" && (u.startsWith("https://") || (this.host !== LIVE_HOST && u.startsWith("http://127.0.0.1:"))); }
  // The plugin's own number at the library's sign-in (EDITION.app) is used while the library says that it takes it. Its
  // sign-in is asked straight at WorkOS, and people see no warning. Otherwise each sign-in is given a number of its own,
  // tied to the one address it may come back to, and the page calls the plugin unverified.
  isOwn(about) { // about: what the library says of itself at its own address
    return !!EDITION.app && this.host === LIVE_HOST && Array.isArray(about?.own_apps) && about.own_apps.includes(EDITION.app);
  }
  async newApp(at, back) {
    if (at.own) return { client_id: EDITION.app };
    const app = (await this.http(at.registration_endpoint, { method: "POST", contentType: "application/json", body: JSON.stringify({ client_name: "Christian Open Library for Obsidian", client_uri: "https://christianopenlibrary.org", redirect_uris: [back], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }) })).json;
    if (!app?.client_id) throw new LiveError("signin", _t("The library's sign-in didn't accept this app. Try again in a few minutes."));
    return app;
  }
  signInPage(at, app, back, hash, state, about) {
    const go = new URL(at.authorization_endpoint);
    for (const [k, v] of Object.entries({ response_type: "code", client_id: app.client_id, redirect_uri: back, code_challenge: hash, code_challenge_method: "S256", state, ...(at.own ? { provider: "authkit" } : { scope: "openid offline_access", resource: about.resource }) })) go.searchParams.set(k, v);
    return go.href;
  }
  signedIn(key) { this.uninvited = null; this.hold(key); noteSignedIn(this.plugin, true); this.tell(); }
  async signInWith(step, code, done, fail, opened, bySelf, other) {
    const http = node("http"), good = (u) => this.good(u);
    if (!http && (bySelf || !byLink())) throw new LiveError("signin", _t("Signing in works in Obsidian on a computer."));
    const about = (await step(this.http(`${this.host}/.well-known/oauth-protected-resource`))).json, issuer = about?.authorization_servers?.[0];
    const own = !bySelf && this.isOwn(about), at = own ? { own, issuer, authorization_endpoint: `${OWN_SIGN_IN}/authorize`, token_endpoint: `${OWN_SIGN_IN}/authenticate`, registration_endpoint: `${OWN_SIGN_IN}/none` } : good(issuer) ? (await step(this.http(`${issuer.replace(/\/$/, "")}/.well-known/oauth-authorization-server`))).json : null;
    if (!at || ![at.authorization_endpoint, at.token_endpoint, at.registration_endpoint].every(good)) throw new LiveError("offline", _t("The library's sign-in isn't answering. Try again in a few minutes."));
    const state = random(), proof = random(), hash = b64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(proof))));
    if (own) this.otherWay = other;
    if (own || onTouch()) return this.signInByLink({ step, code, done, fail, about, at, state, proof, hash, opened });
    const server = http.createServer((q, r) => {
      let u; try { u = new URL(q.url, "http://127.0.0.1"); } catch { r.writeHead(400); return void r.end(); }
      const p = u.searchParams;
      if (u.pathname !== "/signed-in" || p.get("state") !== state) { r.writeHead(404); return void r.end(); }
      const ok = p.get("code") && (!p.get("iss") || p.get("iss") === at.issuer);
      r.writeHead(200, { "content-type": "text/html; charset=utf-8", connection: "close" });
      r.end(`<!doctype html><meta charset="utf-8"><title>Christian Open Library</title><body style="font:18px/1.5 Georgia,serif;max-width:30em;margin:18vh auto;padding:0 1em;color:#222"><p>${ok ? _t("You're signed in. You can close this page and go back to Obsidian.") : _t("You weren't signed in. Go back to Obsidian and try again.")}</p></body>`);
      ok ? done(p.get("code")) : fail(new LiveError("signin", _t("You weren't signed in.")));
    });
    const listen = (port) => new Promise((ok, no) => { server.once("error", no); server.listen(port, "127.0.0.1", () => { server.removeListener("error", no); ok(server.address().port); }); });
    const late = setTimeout(() => fail(new LiveError("signin", _t("Signing in took too long. Try again."))), 6e5);
    try {
      const port = await listen(0), back = `http://127.0.0.1:${port}/signed-in`;
      const app = await step(this.newApp(at, back));
      const page = this.signInPage(at, app, back, hash, state, about);
      openBrowser(page); if (bySelf || byLink()) (opened || ((x) => new Notice(signInTip(x, this, bySelf), 20000)))(page, bySelf);
      const got = await step(this.token(at.token_endpoint, { grant_type: "authorization_code", code: await code, redirect_uri: back, client_id: app.client_id, code_verifier: proof, resource: about.resource }));
      this.signedIn({ host: this.host, client: app.client_id, token: at.token_endpoint, resource: about.resource, ...got });
      window.focus();
    } finally { clearTimeout(late); server.close(); }
  }
  async token(url, form) {
    const own = url === `${OWN_SIGN_IN}/authenticate`; // WorkOS itself, for the plugin's own number: it reads JSON, and names no time. It also tells who signed in, which isn't kept.
    const r = await this.http(url, own ? { method: "POST", contentType: "application/json", body: JSON.stringify({ ...form, resource: undefined }) } : { method: "POST", contentType: "application/x-www-form-urlencoded", body: new URLSearchParams(form).toString() });
    // Only the library itself can say that a sign-in is over. Any other answer (a busy server, a network that wants a login) passes.
    if (r.status !== 200 && !/^(?:invalid_grant|invalid_client|unauthorized_client)$/.test(r.json?.error || "")) throw new LiveError("offline", _t("The library's sign-in isn't answering. Try again in a few minutes."));
    if (r.status !== 200 || !r.json?.access_token) throw new LiveError("signin", _t("Your sign-in has run out. Sign in again."));
    return { access: r.json.access_token, refresh: r.json.refresh_token || form.refresh_token || "", until: Date.now() + (r.json.expires_in || (own && lasts(r.json.access_token)) || 300) * 1000 };
  }
  // A sign-in is renewed by itself. Two pages asking at once share one renewal, because each renewal ends the one before.
  renew() {
    return (this.renewing ??= (async () => {
      const k = this.key;
      try {
        if (!k?.refresh) throw new LiveError("signin", _t("Your sign-in has run out. Sign in again."));
        const got = await this.token(k.token, { grant_type: "refresh_token", refresh_token: k.refresh, client_id: k.client, resource: k.resource });
        if (this.key === k) this.hold({ ...k, ...got }); else if (!this.key) throw new LiveError("signin", _t("Sign in to read the library.")); // signed out while it was asking
      } catch (e) { if (e.kind === "signin" && this.key === k) { this.hold(null); this.tell(); } throw e; }
    })().finally(() => { this.renewing = null; }));
  }
  signOut() { this.cancel?.(); this.finishing = null; if (byLink()) this.underWay(null); noteSignedIn(this.plugin, false); this.hold(null); this.kept.clear(); this.tocs = null; keepIt(FOUND, null); this.tell(); }

  // ------------------------------------------------------------ asking

  // One count for every vault on this computer, because the library counts by the person.
  meter() { const m = kept(METER); return m?.day === today() ? m : { day: today(), calls: 0, read: 0 }; }
  add(calls, read) { const m = this.meter(); keepIt(METER, { day: m.day, calls: m.calls + calls, read: m.read + read }); }
  // Waits its turn when much is asked at once.
  async pace() {
    for (;;) {
      const now = Date.now(), times = (kept(`${METER}-minute`) || []).filter((t) => t <= now && now - t < 60000);
      if (times.length < LIVE_MAX.minute) return void keepIt(`${METER}-minute`, [...times, now]);
      const wait = 60050 - (now - times[0]); this.heldUntil = now + wait; // a page that waits on this says so (liveWait)
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  // by itself: true for a lookup nobody asked for, made because the Bible moved.
  ask(name, args, { itself } = {}) {
    const id = `${name} ${JSON.stringify(args)}`, had = this.kept.get(id);
    if (had) { this.kept.delete(id); this.kept.set(id, had); return had; }
    const got = this.fetch(name, args, itself);
    this.kept.set(id, got);
    got.catch(() => { if (this.kept.get(id) === got) this.kept.delete(id); });
    if (this.kept.size > 150) this.kept.delete(this.kept.keys().next().value);
    return got;
  }
  // One request, with the sign-in renewed when it has run out.
  async post(method, params, name) {
    const over = () => new LiveError("signin", _t("Sign in to read the library.")), rest = (e) => { this.quiet = Date.now() + 12e4; return e; }; // what the library can't answer now isn't asked again by itself for two minutes
    if (this.key && this.key.until - Date.now() < 45000) await this.renew();
    if (!this.key) throw over();
    const send = () => { if (name) this.add(1, 0); return this.http(`${this.host}/mcp`, { method: "POST", contentType: "application/json",
      headers: { Accept: "application/json, text/event-stream", Authorization: `Bearer ${this.key.access}`, "MCP-Protocol-Version": MCP, "Mcp-Method": method, ...(name ? { "Mcp-Name": name } : null) },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: { ...params, _meta: { "io.modelcontextprotocol/protocolVersion": MCP, "io.modelcontextprotocol/clientInfo": { name: "christian-open-library-obsidian", version: this.plugin.manifest?.version || "0" }, "io.modelcontextprotocol/clientCapabilities": { extensions: { "io.modelcontextprotocol/ui": {} } } } } }) }).catch((e) => { throw rest(e); }); };
    let r = await send();
    if (r.status === 401) { await this.renew(); if (name) await this.pace(); if (!this.key) throw over(); r = await send(); }
    if (r.status === 401) { this.hold(null); this.tell(); throw new LiveError("signin", _t("Your sign-in has run out. Sign in again.")); }
    if (r.status === 403) { const why = String(r.json?.error?.message || _t("This account can't use the library.")).slice(0, 300); this.shut = { until: Date.now() + 6e5, why }; throw new LiveError("stopped", why); } // a paused account isn't asked for again and again
    if (!r.json?.result && !(r.json?.error?.code === -32601)) throw rest(new LiveError("offline", _t("The library didn't answer. Try again in a moment.")));
    return r.json.result || null;
  }
  // While the plugin is being tested the library opens by invitation. Each person gives the code from their email once.
  // True when this person is in, or when no invitation is needed; otherwise what the library says about it. The code isn't kept.
  async invitation(code) {
    const had = this.uninvited, res = await this.post(INVITE, code ? { code } : {});
    if (!res || res.invited !== false) { this.uninvited = null; if (had || code) this.tell(); return true; }
    const said = { why: String(res.why || "needed"), message: fromLibrary(String(res.message || _t("You need an invitation to open the library here.")).slice(0, 300)), at: Date.now() };
    if (said.why !== "later") this.uninvited = said;
    return said;
  }
  async fetch(name, args, itself) {
    if (!this.on) throw new LiveError("signin", _t("Sign in to read the library."));
    const m = this.meter();
    if (this.shut?.until > Date.now()) throw new LiveError("no", this.shut.why); // switched off by the library: asked again in half an hour
    if (itself && (m.read >= LIVE_MAX.auto || this.quiet > Date.now())) throw new LiveError("rest", "");
    if (m.read >= LIVE_MAX.read || m.calls >= LIVE_MAX.calls) throw new LiveError("limit", _t("You've reached today's reading limit. It starts again at {0}.", resetsAt()));
    if (itself && Date.now() - this.uninvited?.at < 6e4) throw new LiveError("code", this.uninvited.message); // nor is somebody without an invitation asked about at every verse
    await this.pace();
    const res = await this.post("tools/call", { name, arguments: args }, name), text = res?.content?.[0]?.text || "", first = text.split("\n")[0].slice(0, 300);
    if (!res) throw new LiveError("offline", _t("The library didn't answer. Try again in a moment."));
    if (res.isError && res._meta?.[INVITED]) {
      if (res._meta[INVITED] === "later") throw new LiveError("offline", fromLibrary(first));
      this.uninvited = { why: "needed", message: fromLibrary(first), at: Date.now() }; throw new LiveError("code", this.uninvited.message);
    }
    this.uninvited = null;
    if (res.isError) {
      const over = /limit\b[^.:]{0,60}\breached/i.test(text);
      if (over && /daily|today|per day/i.test(text) && !/inside one book|a minute|per minute|people using this app/i.test(text)) { const n = this.meter(); this.add(Math.max(0, LIVE_MAX.calls - n.calls), 0); } // no more asking until tomorrow
      if (over) throw new LiveError("limit", /per minute|a minute/i.test(text) ? _t("The library is busy. Try again in a minute.") : /inside one book/i.test(text) && !/for the whole library/i.test(text) ? _t("You've searched inside books as much as one day allows. It starts again at {0}.", resetsAt()) : /whole library|together/i.test(text) ? _t("So many people are reading that the library has reached its limit for today. It starts again at {0}.", resetsAt()) : _t("You've reached today's reading limit. It starts again at {0}.", resetsAt()));
      if (/switched off/i.test(text)) this.shut = { until: Date.now() + 18e5, why: first };
      if (/^There is no passage P\d/.test(text)) throw new LiveError("no", _t("That passage isn't in the library. The link may have a wrong number in it.")); // an AI can miswrite one
      throw new LiveError("no", first);
    }
    this.add(0, name === "find_works" ? 0 : res.structuredContent?.view === "typed" ? 6 : name === "search_library" && args.mode !== "exact" ? 0 : (text.match(/^(?:\[\d+\] )?P\d{6,12}(?= · |$)/gm) || []).length);
    return { text, data: res.structuredContent || null };
  }

  async writers(ref, filters, offset, { limit = 8, ...how } = {}) { return readHits((await this.ask("find_scripture_citations", { reference: askRef(ref), limit, ...(offset ? { offset } : null), ...filters }, how)).text); }
  async search(q, filters, exact, offset, { limit = exact ? 20 : 12, ...how } = {}) { return readHits((await this.ask("search_library", { query: q.slice(0, 480), limit, ...(exact ? { mode: "exact", ...(offset ? { offset } : null) } : null), ...filters }, how)).text); }
  // Present-day church documents aren't shown for reading here. The churches have the official copies.
  async read(at, before, after, how) { const got = readPassages((await this.ask("read_passage", { ...at, before, after }, how)).text); if (got.book.permitted) { this.closed.add(got.book.work); throw this.closedWork(); } return got; }
  // Where a commentary speaks of a verse is looked for once. After that it is known on this computer and opens at once. So is
  // that it says nothing there.
  foundKey({ work, find: r }) { return `${work} ${r.book}.${r.chapter}.${r.from || 0}${r.to > r.from ? `-${r.to}` : ""}`; }
  founds() { const all = kept(FOUND), v = this.plugin.manifest?.version || ""; return all?.at ? { v, at: all.v === v ? all.at : Object.fromEntries(Object.entries(all.at).filter(([, x]) => !x[1])) } : { v, at: {} }; } // what was only near is looked for again by a newer version
  found(p) {
    const x = this.founds().at[this.foundKey(p)]; if (!x || today() - x[3] > FOUND_DAYS) return null;
    const [ref, how, , , a, z] = x, hit = { ref, work: Math.floor(+ref.slice(1) / 1e5), known: true };
    return how === "near" ? { ...hit, instead: { ...p.find, from: a, to: z } } : how ? { ...hit, [how]: true } : hit; // "none" has no passage
  }
  keepFound(p, x) {
    const all = this.founds(), k = this.foundKey(p), how = !x ? "none" : x.instead ? "near" : x.mention ? "mention" : x.part ? "part" : ""; delete all.at[k];
    all.at[k] = [x?.ref || "", how, "", today(), ...(x?.instead ? [x.instead.from, x.instead.to] : [])];
    const keys = Object.keys(all.at); for (const old of keys.slice(0, Math.max(0, keys.length - FOUND_MOST))) delete all.at[old];
    keepIt(FOUND, all);
  }
  // The passage as it was read: false when it isn't the one that was found, because the book was set anew. Its places are forgotten then.
  sameFound(ref, text) {
    if (!this.places.same(ref, text)) { this.forgetFound(ref); return false; }
    const all = this.founds(), its = Object.entries(all.at).filter(([, x]) => x[0] === ref); if (!its.length) return true;
    const now = printOf(text); if (its.some(([, x]) => x[2] && x[2] !== now)) { this.forgetFound(ref); return false; }
    if (its.some(([, x]) => !x[2])) { for (const [, x] of its) x[2] = now; keepIt(FOUND, all); }
    return true;
  }
  forgetFound(ref) { const all = this.founds(), work = ref.slice(0, -5); for (const [k, x] of Object.entries(all.at)) if (x[0].slice(0, -5) === work || k.startsWith(`${work.slice(1)} `)) delete all.at[k]; keepIt(FOUND, all); }
  closedWork() { return new LiveError("closed", _t("This church document isn't open for reading here. The church that wrote it has the official copy.")); }
  // Which picture of a scan has these words, by the search the Internet Archive's own book reader uses.
  async leafBySearch({ id, q }) {
    const m = (await this.http(`https://archive.org/metadata/${id}`)).json, dir = `/items/${id}`;
    if (!/^[\w-]+(?:\.[\w-]+)*\.archive\.org$/.test(m?.server || "") || !/^\/\d+\/items\/[\w.-]+$/.test(m.dir || "") || !m.dir.endsWith(dir)) return null;
    const find = async (q) => [...new Set(((await this.http(`https://${m.server}/fulltext/inside.php?${new URLSearchParams({ item_id: id, doc: id, path: m.dir, q })}`)).json?.matches || []).map((x) => x?.par?.[0]?.page).filter((n) => Number.isInteger(n) && n >= 0 && n < 1e5))];
    const all = await find(q); if (all.length) return { id, leaf: all[0] };
    // Old print is often misread by a letter or two, and a line can run over the page's end. A few of the words are tried
    // then, and count only when they stand on one page of the whole book.
    const w = q.replace(/"/g, "").split(/\s+/).filter(Boolean);
    const n = w.length > 6 ? 4 : 3; if (w.length > 4) for (const few of [w.slice(0, n), w.slice(-n)]) { const at = await find(`"${few.join(" ")}"`); if (at.length === 1) return { id, leaf: at[0] }; }
    return null;
  }
  async contents(ref, how) {
    const work = Math.floor(+ref.slice(1) / 1e5), had = (this.tocs ??= new Map()).get(work); if (had) return had;
    const got = (await this.ask("show_page", { ref: `T${ref.slice(1)}` }, how)).data?.contents, list = Array.isArray(got) ? got.filter((x) => Array.isArray(x) && typeof x[0] === "string" && /^P\d{6,12}$/.test(x[2])) : [];
    this.tocs.set(work, list); if (this.tocs.size > 60) this.tocs.delete(this.tocs.keys().next().value);
    return list;
  }
}
function openBrowser(url) { const shell = node("electron")?.shell; if (shell?.openExternal) shell.openExternal(url); else window.open(url); }

// ---------------------------------------------------------------- the connector's answers, taken apart

const FOOT = /\n\n(?:Search notes: |In your answer, quote |Some passages were shortened |If a public-domain work |Earlier text: ref |This is the beginning of the work\.)[\s\S]*$/;
const NEAR = /^[A-Z][^:\n]{0,70} \(P\d{6,12}[^)\n]*\): /, OVER = /^(?:Author|Note|Church record): |^Used by permission/, UNDER = /^(?:Notes|Quoting|Text|Also in|Official copy|Scan page|Find on scan|Next scan page|Scan of the book)\b[^:]*: |^Copied from/;
const urlIn = (l) => /https:\/\/\S+$/.exec(l)?.[0] || "";
const scanIn = (l) => { const u = urlIn(l); return /^https:\/\/(?:archive\.org|babel\.hathitrust\.org|books\.google\.com|www\.google\.com\/books|(?:[a-z-]+\.)?wikisource\.org)\//.test(u) ? u : ""; }; // where the library's scans are; a line of a book that only looks like a label goes nowhere else
const unmark = (s) => s.replace(/\\([\\`*_{}[\]()#+.!<>:\d-])/g, "$1");
// "John Owen, *Of the Mortification of Sin* (1668) · pp. 1–2 · CHAP. I."
function readLabel(line) {
  const m = /^(?:(.*?), )?\*(.+?)\*(?: \((\d{1,4})\))?(?: · (.*))?$/.exec(line);
  return m ? { author: unmark(m[1] || ""), title: unmark(m[2]), year: m[3] || "", rest: m[4] || "" } : { author: "", title: "", year: "", rest: line };
}
// "First Peter › F I R S T P E T E R." says the same thing twice: the second, set in spaced letters in the book, is left out of the heading.
function onceHeads(s) { const t = (x) => x.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase(); return s.split(" › ").filter((x, i, all) => !(i && /^(?:\p{L}\.? ){3,}\p{L}\W*$/u.test(x) && t(x) === t(all[i - 1]))).join(" › "); }
// The verses in "(cites Rom 8:38-39)" or "(comments on Gen 1:1, found by verse number)". One that names a whole chapter gives none,
// and a long row of them is a table of contents or an index.
function placesIn(bit) {
  const at = [...bit.matchAll(/(\d+):(\d+)(?:-(?:(\d+):)?(\d+))?/g)].map((m) => ({ chapter: +m[1], from: +m[2], to: m[3] && m[3] !== m[1] ? 999 : +(m[4] || m[2]) }));
  const short = !at.length && /(?:cites|comments on) (?:Obad\w*|Phi?le?m\w*|[23] John|Jude) (\d[\d, –-]*)/.exec(bit); // "Jude 5-6": books of one chapter are cited without it
  if (short) for (const m of short[1].matchAll(/(\d+)(?:[-–](\d+))?/g)) at.push({ chapter: 1, from: +m[1], to: +(m[2] || m[1]) });
  return Object.assign(at, { many: /…/.test(bit) || at.length > 4 });
}
function readBlock(block) {
  const lines = block.split("\n"), m = /^(?:\[\d+\] )?P(\d{6,12})(?: · (.*))?$/.exec(lines.shift()), x = { ref: `P${m[1]}`, work: Math.floor(+m[1] / 1e5), pages: "", section: "", match: "", note: "", who: "", ocr: false, source: "", from: "", scan: "", turns: [] };
  let rest = m[2] || "";
  if (/(?:^|, )\*/.test(rest.split(" · ")[0])) { const l = readLabel(rest); Object.assign(x, { author: l.author, title: l.title, year: l.year }); rest = l.rest; }
  const parts = [];
  for (const bit of rest.split(" · ")) {
    if (/^pp?\. \S/.test(bit) && !x.pages) x.pages = bit;
    else if (/^Match: /.test(bit)) x.match = bit.slice(7);
    else if (/^\((?:cites|comments on) /.test(bit)) { x.on = /^\(comments/.test(bit); x.at = placesIn(bit); }
    else if (bit && bit !== "(requested passage)") parts.push(unmark(bit));
  }
  x.section = onceHeads(parts.join(" · "));
  while (lines.length && (OVER.test(lines[0]) || NEAR.test(lines[0]))) {
    const l = lines.shift();
    if (l.startsWith("Author: ")) x.who = /\((.*)\)$/.exec(l)?.[1] || "";
    else if (l.startsWith("Note: ")) x.note = _t(l.slice(6));
    else if (/Used by permission/.test(l)) x.permitted = true;
  }
  const took = new Set();
  while (lines.length > 1 && (UNDER.test(lines[lines.length - 1]) || NEAR.test(lines[lines.length - 1]))) {
    const label = /^(?:Scan page|Find on scan|Scan of the book)/.test(lines[lines.length - 1]) ? "scan" : /^(Text|Copied from|Official copy|Quoting|Also in)\b/.exec(lines[lines.length - 1])?.[1];
    if (label && took.has(label)) break; // the library says each of these once, so this one is the book's
    if (label) took.add(label);
    const l = lines.pop();
    if (/^Text: uncorrected OCR/.test(l)) x.ocr = true;
    else if (/^(?:Copied from|Official copy)/.test(l)) { x.source = urlIn(l); x.from = /^Copied from (.*?): https/.exec(l)?.[1] || ""; }
    else if (/^(?:Scan page|Find on scan|Scan of the book)/.test(l)) x.scan = scanIn(l);
    else if (/^Next scan page/.test(l)) x.turns.unshift(scanIn(l));
  }
  x.text = lines.join("\n").trim();
  return x;
}
const blocksOf = (text) => text.replace(FOOT, "").split(/\n\n(?=(?:\[\d+\] )?P\d{6,12}(?: · |\n))/);
function readHits(text) {
  const [top, ...blocks] = blocksOf(text), hits = /^(?:\[1\] )?P\d{6,12}/.test(top) ? [top, ...blocks] : blocks, n = (re) => +(re.exec(top)?.[1] || "0").replace(/,/g, "");
  const cited = n(/Cited in ([\d,]+) passage/), all = n(/\(([\d,]+) passages? across/) || cited || n(/ of (?:more than )?([\d,]+) for the exact phrase/);
  return { hits: hits.map(readBlock), cited, all, onText: n(/first the ([\d,]+) passages? in commentaries/), more: /repeat (?:the search )?with offset \d/.test(text), none: /^(?:NOT FOUND|No passage)/.test(text), far: /\nNOT FOUND: /.test(top), near: /\nNO CLOSE MATCH: /.test(top) };
}
function readWorks(text) {
  const [top, ...blocks] = text.replace(FOOT, "").split(/\n\n(?=\[\d+\] work_id )/);
  return { total: +(/Works 1-\d+ of ([\d,]+)/.exec(top)?.[1] || "0").replace(/,/g, ""), loose: !/^Works 1/.test(top), works: blocks.map((b) => {
    const m = /^\[\d+\] work_id (\d+) · (.*)/.exec(b), { author, title, year } = readLabel(m[2]);
    return { work: +m[1], author, title, year, who: /^Author: .*?\((.*)\)$/m.exec(b)?.[1] || "", note: _t(/^Note: (.*)$/m.exec(b)?.[1] || ""), permitted: /Used by permission|^Official copy/m.test(b), passages: +(/([\d,]+) passages?/.exec(b)?.[1] || "0").replace(/,/g, "") };
  }) };
}
function readPassages(text) {
  const [top, ...blocks] = blocksOf(text), lines = top.split("\n"), l = readLabel(lines[0]), ocr = /^Text: uncorrected OCR/m.test(top);
  const book = { work: +(/ · work_id (\d+)/.exec(lines[0])?.[1] || 0), author: l.author, title: l.title, year: l.year, who: /^Author: .*?\((.*)\)$/m.exec(top)?.[1] || "", note: _t(/^Note: (.*)$/m.exec(top)?.[1] || ""), ocr, source: /^(?:Copied from[^:]*|Official copy): (https:\/\/\S+)/m.exec(top)?.[1] || "", from: /^Copied from (.*?): https/m.exec(top)?.[1] || "", permitted: /Used by permission/.test(top) };
  // The refs of what stands before and after come last, and lead out of what is here. A line like them inside a book doesn't.
  const list = blocks.map(readBlock).map((x) => ({ ...x, ocr })), num = (r) => +r.slice(1), lead = (what) => [...text.matchAll(new RegExp(`${what} text: ref (P\\d+)`, "g"))].pop()?.[1] || null, before = lead("Earlier"), after = lead("Later"), first = list[0]?.ref, last = list[list.length - 1]?.ref;
  return { book, list, before: before && first && num(before) < num(first) ? before : null, after: after && last && num(after) > num(last) ? after : null };
}

// ---------------------------------------------------------------- a passage on the page
// Built by hand and never given to Obsidian's own Markdown reader, which would run code or pull in notes if a text asked it to.

function inlineText(text) {
  const out = [], re = /\\([\\`*_{}[\]()#+.!<>:\d-])|\*\*(\S(?:[\s\S]*?\S)?)\*\*|\*(\S(?:[^*]*?\S)?)\*|\s?\[p\. ([^\]\n]{1,14})\]/g;
  let at = 0, plainBit = "";
  const flush = () => { if (plainBit) out.push(plainBit); plainBit = ""; };
  for (const m of text.matchAll(re)) {
    plainBit += text.slice(at, m.index);
    at = m.index + m[0].length;
    if (m[1]) { plainBit += m[1]; continue; }
    if (m[4] && /^\s/.test(m[0])) plainBit += " ";
    flush();
    out.push(m[2] ? h("strong", null, inlineText(m[2])) : m[3] ? h("em", null, inlineText(m[3])) : h("span.lib-pn", { "data-p": m[4], title: _t("Page {0} begins here", m[4]), text: m[4] }));
  }
  plainBit += text.slice(at);
  flush();
  return out;
}
// A typed book whose lines were cut at one width (each next word wouldn't have fit): prose, so it runs on. Verse isn't like that.
function cutLines(lines) {
  const most = Math.max(...lines.map((l) => l.length)), all = lines.slice(0, -1);
  return all.length > 0 && most > 55 && most < 84 && lines.slice(1).some((l) => /^\p{Ll}/u.test(l)) && all.filter((l, i) => l.length + 1 + lines[i + 1].split(" ")[0].length > most - 3).length >= all.length * 0.9;
}
// Where in a passage the comment on a verse begins, when it isn't at the top: "28. And we know", "Ver. 28.", "Verse 105.—".
function verseSpot(el, verse) {
  if (!verse) return null;
  const is = new RegExp(`^\\W*(?:(?:verse|ver|v)s?\\b\\.? *)?${verse}(?![\\d:]| *[-–] *\\d)`, "i"), text = (x) => [...x.childNodes].filter((n) => !n.classList?.contains("lib-pn")).map((n) => n.textContent).join("");
  const all = [...el.querySelectorAll("p, blockquote, h4")].filter((x) => !x.parentElement.closest("blockquote")), at = all.findIndex((x) => is.test(text(x)));
  return at > 0 ? all[at] : null;
}
function passageBody(text, ocr) {
  return text.replace(/^[ \t]*_{6,}[ \t]*$/gm, "").split(/\n{2,}/).map((x) => x.trim()).filter(Boolean).map((para) => {
    const head = /^#{1,6} +(.*)$/s.exec(para);
    if (head) return h("h4", null, inlineText(head[1]));
    if (/^>/.test(para)) return h("blockquote", null, h("p", null, inlineText(para.replace(/^> ?/gm, "").replace(/\n/g, " "))));
    const lines = para.split("\n");
    // In a book read by computer a line ends where the printed line did; in a typed one it is a line of verse.
    return h("p", null, ocr || lines.length < 2 || cutLines(lines) ? inlineText(lines.join(" ")) : lines.flatMap((l, i) => [i ? h("br") : null, ...inlineText(l)]));
  });
}
const flat = (text) => unmark(text.replace(/\s?\[p\. [^\]\n]{1,14}\]/g, "").replace(/\\\*|\*+/g, (x) => (x[0] === "*" ? "" : x)).replace(/^(?:#{1,6} +|> ?)/gm, "")).replace(/\s+/g, " ").trim();
// A few lines of a result, from where it names the verse when that comes late in it.
function tasteAt(text, x, ref) {
  let at = 0;
  if (ref && !x.on) walk(text, null, (r) => { if (!at && r.book === ref.book && r.c === ref.chapter && (!ref.from || !r.v || (r.v <= ref.to && (r.to || r.v) >= ref.from))) at = r.at; });
  if (at < 260) return 0;
  const cut = text.lastIndexOf(". ", at - 60);
  return cut > at - 320 ? cut + 2 : text.indexOf(" ", at - 180) + 1;
}
const taste = (x, ref, at) => { const text = flat(x.text), from = at ?? tasteAt(text, x, ref); return `${from ? "… " : ""}${text.slice(from, from + 700)}`; };
// A scan at the Internet Archive with words to look for in it: { id, q }.
function inArchive(url) { try { const u = new URL(url), id = /^\/details\/([\w.-]+)(?:\/|$)/.exec(u.pathname)?.[1], q = u.searchParams.get("q"); return u.origin === "https://archive.org" && id && q ? { id, q } : null; } catch { return null; } }
const leafOf = (url) => { const m = /^https:\/\/archive\.org\/details\/([\w.-]+)\/page\/leaf(\d+)/.exec(url || ""); return m ? { id: m[1], leaf: +m[2] } : null; };
const liveLink = (ref) => `obsidian://${LIVE_LINK}?ref=${ref}`;
// When a writer lived, from the line about them. A name can bring brackets of its own: "ed. Philip Schaff) (1802–1884, German theologian".
const YEARS = /^(?:(?:c|ca|b|d|fl|r|est)\. |(?:founded|renewed|early|mid|late|traditionally|after|AD)[ -])*-?\d/;
const yearsOf = (who) => who.split("(").map((x) => x.split(/, |\)/)[0].trim()).find((x) => YEARS.test(x)) || "";
const quotesFolder = (vault) => ["Quotes", "Citas", ...bothWays("Library quotes")].find((f) => vault.getAbstractFileByPath(f)) || _t("Library quotes");
const workLine = (x) => [x.title, x.year].filter(Boolean).join(", ");

// ---------------------------------------------------------------- the code from an invitation

const SAME_ADDRESS = _t("Sign in with any email address. If you use more than one device, use the same address on each one.");
const CODE_ASK = _t("Paste your code"), CODE_ABOUT = _t("It's in your invitation email. You only do this once."), CODE_IN = _t("You're in. On your other devices, sign in with the same email address.");
// The box itself. done: once the library has let this person in.
function codeBox(live, done) {
  const box = h("input.lib-ref-box", { type: "text", spellcheck: "false", autocomplete: "off", autocapitalize: "characters", "aria-label": _t("Your code"), placeholder: "ABCD-1234-EFGH" }), said = h("p.lib-own-said", { role: "status" }), link = (text, onclick) => h("button.lib-more", { type: "button", text, onclick }), out = () => live.signOut();
  const go = h("button.lib-btn.lib-main", { type: "button", text: _t("Open the library"), onclick: async () => {
    const typed = box.value.trim(), code = /[0-9a-z]{4}-[0-9a-z]{4}-[0-9a-z]{4}(?![0-9a-z])/i.exec(typed)?.[0] || typed.slice(0, 100); // copied with the words around it, the code alone is sent
    if (!code) return void box.focus();
    go.disabled = true; said.textContent = _t("One moment…"); let got;
    try { got = await live.invitation(code); } catch (e) { got = { message: e instanceof LiveError ? e.message : _t("That didn't work. Try again.") }; if (!(e instanceof LiveError)) console.error("Library: code", e); }
    go.disabled = false;
    if (got === true) { box.value = ""; said.textContent = ""; return done?.(); }
    said.textContent = got.message; again.hidden = got.why !== "used"; had.hidden = !again.hidden; box.focus();
  } }), again = h("button.lib-btn", { type: "button", hidden: true, text: _t("Sign out"), onclick: out }), had = h("p", null, _t("Used your code already? "), link(_t("code|Sign out"), out), _t(" and sign in with the same email address you used then."));
  box.addEventListener("keydown", (e) => { if (e.key === "Enter" && !go.disabled) { e.preventDefault(); go.click(); } });
  return h("div.lib-code", null, box, said, h("p.lib-live-acts", null, go, again), had, h("p", null, _t("No code? "), link(_t("Sign up to test"), () => openBrowser(TESTERS))));
}
class CodeModal extends (Modal || class {}) {
  constructor(plugin, done) { super(plugin.app); this.plugin = plugin; this.done = done; }
  onOpen() {
    const { contentEl, plugin: { live } } = this, over = () => { if (!live.on || !live.uninvited) this.close(); };
    contentEl.classList.add("lib-root", "lib-copy", "lib-own");
    contentEl.append(h("h2", { text: CODE_ASK }), h("p.lib-own-p", { text: CODE_ABOUT }), codeBox(live, () => new Notice(CODE_IN, 9000)));
    live.listeners.add(over); this.off = () => live.listeners.delete(over);
  }
  onClose() { this.off?.(); this.contentEl.replaceChildren(); this.done?.(); }
}
// Signed in from the menu or the settings: it says so, or asks for the code if no open page does.
async function nowSignedIn(plugin, done) {
  const got = await plugin.live.invitation().catch(() => true);
  if (got === true) { new Notice(_t("You're signed in.")); return done?.(); }
  if ([...document.querySelectorAll(".lib-code")].some((x) => x.offsetParent)) return done?.();
  if (plugin.live.uninvited) new CodeModal(plugin, done).open(); else { new Notice(got.message, 9000); done?.(); }
}

// ---------------------------------------------------------------- its pages: writers on a verse, searching, a book, its contents, its printed page

Object.assign(Reader.prototype, {

  // What to show instead of a page: signing in, or what went wrong, in words.
  liveTrouble(e, again) {
    if (e.kind === "code" && this.live.on) return h("div.lib-live-note.lib-own", null, h("h2", { text: CODE_ASK }), h("p", { text: CODE_ABOUT }), codeBox(this.live, () => new Notice(CODE_IN, 9000)));
    const { live } = this, button = (text, onclick) => h("button.lib-btn.lib-main", { type: "button", text, onclick });
    if (e.kind === "signin" || !live.on) {
      const say = h("p.lib-live-say", { "aria-live": "polite" }), b = button(_t("Sign in"), async () => {
        b.disabled = true; stop.hidden = false;
        const opened = whileSigningIn(say, live);
        try { await live.signIn(opened); } catch (err) { if (err.kind !== "cancel") console.error("Library: sign-in", err); say.textContent = err.kind === "cancel" ? "" : err instanceof LiveError ? err.message : _t("Signing in didn't work. Try again."); b.disabled = false; stop.hidden = true; }
      }), stop = h("button.lib-more", { type: "button", hidden: true, text: _t("Cancel"), onclick: () => live.cancel?.() });
      if (signedBefore(this.live.plugin)) return h("div.lib-live-note", null, h("h2", { text: _t("Sign in again") }), h("p", { text: _t("Your sign-in has run out. Once you're back in, this page picks up where you were.") }), h("p.lib-live-acts", null, b, stop), say);
      return h("div.lib-live-note", null, h("h2", { text: _t("The Christian Open Library") }), h("p", { text: _t("Read the Church Fathers, the Reformers, the Puritans and thousands of other old Christian writers beside your Bible. Open any verse to see who wrote about it.") }),
        h("p", { text: _t("It's free. You sign in once, in your browser. Books open here a few passages at a time as you read, and only the quotes you save are kept on this {0}.", device()) }), h("p", { text: SAME_ADDRESS }), h("p.lib-live-acts", null, b, stop), say);
    }
    if (!(e instanceof LiveError)) console.error("Library: open library", e);
    const el = h("div.lib-live-note", null, h("p", { text: e instanceof LiveError ? e.message : _t("That couldn't be shown.") }), e.kind === "offline" || !(e instanceof LiveError) ? h("p", null, button(_t("Try again"), again)) : "");
    if (e.kind === "offline" && again) { el.classList.add("lib-off"); el.again = again; if (noNet()) el.firstChild.after(h("p", { text: _t("It opens by itself once you're back online. Your Bibles, the Greek and Hebrew, and your notes work without it.") })); } // tried again by itself when the internet is back
    return el;
  },
  liveWait(text) {
    const el = h("p.lib-empty.lib-busy", { text });
    this.pageEl.replaceChildren(h("div.lib-live-list", null, el)); this.pageEl.scrollTop = 0;
    const from = Date.now(), tick = setInterval(() => {
      if (!el.isConnected) return clearInterval(tick);
      const left = Math.ceil(((this.live.heldUntil || 0) - Date.now()) / 1000), slow = Date.now() - from > 7000;
      const now = left > 1 ? _t("Many books were opened in the last minute, so this one waits a little: {0} seconds.", left) : slow ? _t("{0}. This is taking longer than usual…", text.replace(/…$/, "")) : text;
      if (el.textContent !== now) el.textContent = now;
    }, 500);
    return el;
  },
  remembered(x) { return this.opts.live.books[x] || null; },
  rememberWork(b, ref) {
    const all = this.opts.live.books, was = all[b.work];
    delete all[b.work];
    all[b.work] = { author: b.author || was?.author || "", title: b.title || was?.title || "", year: b.year || was?.year || "", ref: ref || was?.ref || "" };
    all[b.work].at = Date.now();
    const keys = Object.keys(all).sort((a, z) => (all[a].at || 0) - (all[z].at || 0));
    while (keys.length > 60) delete all[keys.shift()];
    this.view.plugin.keep();
  },
  choices(label, all, value, set) {
    const s = h("select.lib-pick", { "aria-label": label }, h("option", { value: "", text: label }), all.map(([v, t]) => h("option", { value: v, text: t })));
    s.value = value || "";
    s.classList.toggle("lib-picked", !!s.value);
    s.addEventListener("change", () => set(s.value));
    return s;
  },
  filterTools(p) {
    const set = (k) => (v) => { this.opts.live[k] = v; this.view.plugin.keep(); this.go({ ...this.place }, { keep: true }); };
    return [this.choices(_t("All traditions"), TRADITIONS.map((t) => [t, _t(`tradition|${t}`)]), this.opts.live.tradition, set("tradition")), this.choices(_t("All years"), PERIODS.map(([k, t]) => [k, t]), this.opts.live.period, set("period"))];
  },
  liveFilters() {
    const { tradition, period } = this.opts.live, p = PERIODS.find((x) => x[0] === period);
    return { ...(tradition ? { tradition } : null), ...(p ? { year_from: p[2], year_to: p[3] } : null) };
  },
  // `at` is where its words begin; `bare` leaves out what the passage says; `more` is a word on which passage this is, when the book was listed above.
  hitRow(x, ref, { bare, more, at } = {}) {
    if (x.permitted) return "";
    const open = (e) => this.view.openFirst(x, { kind: "live", ref: x.ref, work: x.work, ...(ref?.from ? { verse: ref.from } : null) }, { newTab: Keymap.isModEvent(e) });
    this.lastSeen(x);
    return h("button.lib-hit", { type: "button", "data-ref": x.ref, onclick: open }, h("span.lib-hit-t", null, h("b", { text: x.author || x.title }), h("i", { text: yearsOf(x.who) })),
      h("span.lib-hit-m", { text: [x.author ? workLine(x) : x.year, x.pages || more].filter(Boolean).join(", ") }), bare ? "" : h("span.lib-hit-p", { text: taste(x, ref, at) }), this.view.isMine(x) ? h("span.lib-hit-n", { text: _t("Opens your own copy") }) : "", x.note ? h("span.lib-hit-n", { text: x.note }) : "");
  },
  lastSeen(x) { (this.lib.liveNames ??= new Map()).set(x.work, { author: x.author, title: x.title, year: x.year }); },
  liveName(p) { return this.lib.liveNames?.get(p.work) || this.remembered(p.work) || { author: "", title: "", year: "" }; },

  // ------------------------------------------------------------ who wrote about the verse

  async showWriters(p, live) {
    await this.fillWriters(p, live);
    if (!live()) return;
    const own = await this.ownedOn({ book: p.book, chapter: p.chapter, from: p.from || 0, to: p.to || 0 });
    if (own && live()) this.pageEl.prepend(own);
  },
  async fillWriters(p, live) {
    const ref = { book: p.book, chapter: p.chapter, from: p.from || 0, to: p.to || 0 }, name = refText(ref);
    this.boxEl = this.refBox(name, _t("Passage"), _t("Passage"), (q) => this.go({ kind: "writers", book: q.ref.book, chapter: q.ref.chapter, from: q.ref.from, to: q.ref.to }));
    this.barEl.replaceChildren(h("div.lib-bar1", null, this.nav(), h("div.lib-doc-title.lib-fit", null, h("b", { text: _t("Old writers") })), this.boxEl, this.linkTool()), h("div.lib-bar2", null, this.filterTools(p)));
    this.tuckRow();
    const again = (how) => async () => { if (live() || how) this.go({ ...this.place, asked: true }, { keep: true }); };
    if (!this.live.on) return void this.pageEl.replaceChildren(this.liveTrouble({ kind: "signin" }));
    this.liveWait(_t("Finding who wrote about {0}…", name));
    const list = h("div.lib-live-list.lib-by-name"), filters = this.liveFilters();
    let got;
    try { got = await this.live.writers(ref, filters, 0, { itself: p.itself && !p.asked }); } catch (e) {
      if (!live()) return;
      if (e.kind === "rest") return void this.pageEl.replaceChildren(h("div.lib-live-note", null, h("p", { text: _t("You've read a lot today, so this page has stopped following your Bible by itself, to leave room for the books you open.") }), h("p", null, h("button.lib-btn.lib-main", { type: "button", text: _t("Show writers on {0}", name), onclick: again(true) }))));
      return void this.pageEl.replaceChildren(this.liveTrouble(e, again(true)));
    }
    if (!live()) return;
    const filtered = Object.keys(filters).length > 0;
    if (!got.hits.length) return void this.pageEl.replaceChildren(h("div.lib-live-list", null, h("p.lib-empty", { text: _t("Nothing in the library cites {0}{1}.", name, filtered ? _t(" in that tradition and time") : "") }), filtered ? h("button.lib-more", { type: "button", text: _t("Look in every tradition and time"), onclick: () => { this.opts.live.tradition = this.opts.live.period = ""; this.go({ ...this.place }, { keep: true }); } }) : ""));
    let n = 0, part = "", rows = null;
    const listed = new Set();
    const more = h("button.lib-more", { type: "button", text: _t("Show more") }), put = (g) => {
      for (const x of g.hits) {
        const now = n++ < got.onText ? _t("Commentaries and sermons on it") : _t("Others who cite it");
        if (now !== part) { part = now; const all = n <= got.onText ? got.onText : 0; rows = section(now); if (all) rows.previousElementSibling.firstElementChild.append(" ", h("span.lib-sect-n", { text: nf.format(all) })); rows.parentElement.classList.add("lib-sect-wide"); more.before(rows.parentElement); }
        rows.append(this.hitRow(x, ref, { bare: true, more: listed.has(x.work) ? _t("another passage") : "" }));
        listed.add(x.work);
      }
      more.hidden = !g.more;
      more.disabled = false;
    };
    more.addEventListener("click", async () => { more.disabled = true; try { const g = await this.live.writers(ref, filters, n); if (live()) put(g); } catch (e) { if (live()) more.replaceWith(this.liveTrouble(e, () => this.go({ ...this.place }, { keep: true }))); } });
    list.append(h("p.lib-count", { text: _t("{0} in the Christian Open Library {1} {2}", plural(got.cited || got.all, _t("plural|passage")), (got.cited || got.all) === 1 ? _t("live|cites") : _t("live|cite"), got.cited || ref.from === 0 ? name : `${bookName(ref.book)} ${ref.chapter}`) }), more);
    put(got);
    this.pageEl.replaceChildren(list);
    this.pageEl.scrollTop = 0;
  },

  // ------------------------------------------------------------ a book

  liveBar(p) {
    this.view.plugin.catalog.askSends(p.work);
    const b = this.liveName(p), box = h("input.lib-ref-box", { type: "text", spellcheck: "false", autocomplete: "off", "aria-label": _t("Find words or a page in this book"), placeholder: _t("Words, or p. 23") });
    box.value = p.kind === "livefind" ? p.q : "";
    box.addEventListener("focus", () => box.select());
    box.addEventListener("keydown", (e) => {
      const q = box.value.trim(), page = /^(?:p\.? ?|page )?(\d{1,4}|[ivxlc]+)$/i.exec(q);
      if (e.key === "Escape") { box.value = ""; this.pageEl.focus(); e.stopPropagation(); }
      if (e.key !== "Enter" || !q) return;
      this.go(page ? { kind: "live", work: p.work, page: page[1], ref: p.ref } : { kind: "livefind", work: p.work, ref: p.ref, q });
    });
    const by = [b.author, b.year].filter(Boolean).join(", "), about = () => (this.book?.work === p.work ? this.book : null);
    this.sayEl = h("span.lib-say", { "aria-live": "polite" });
    this.crumbEl = p.kind === "live" ? h("button.lib-crumb", { type: "button", title: _t("Contents"), onclick: () => this.go({ kind: "livetoc", work: p.work, ref: this.place.ref }) }) : null;
    this.frame({
      lead: [cover(this), box], trail: this.bookTrail(b.title, by),
      parts: {
        Read: [this.tool("table-of-contents", _t("Contents"), () => this.go({ kind: "livetoc", work: p.work, ref: this.place.ref }), { "aria-pressed": String(p.kind === "livetoc") }), this.historyTool(), h("i.lib-sep"),
          this.tool("scan-text", _t("Printed page"), () => (p.kind === "scan" ? this.go({ kind: "live", work: p.work, ref: p.ref }) : this.openScan()), { "aria-pressed": String(p.kind === "scan") }), h("i.lib-sep"), this.linkTool(),
          this.infoTool(() => { const k = about(), b = this.liveName(p), by = [b.author, b.year].filter(Boolean).join(", "); return [h("b", { text: b.title }), h("p", { text: by }), k?.note && h("p", { text: k.note }), k?.ocr && h("p", { text: _t("The words were read from the scan by computer, so some are misread. Check a quote against the printed page.") }), h("p", { text: _t("From the Christian Open Library") }), k?.source && h("a", { href: k.source, text: k.from ? _t("Copied from {0}", k.from) : _t("Where this copy came from") })]; })],
        Search: this.searchTools(_t("Words in this book"), _t("Words in this book"), (q) => this.go({ kind: "livefind", work: p.work, ref: p.ref, q })),
        Display: this.displayTools(),
      },
      where: () => this.go({ kind: "livetoc", work: p.work, ref: this.place.ref }), extra: iconButton("scan-text", p.kind === "scan" ? _t("Back to the words") : _t("Printed page"), () => (p.kind === "scan" ? this.go({ kind: "live", work: p.work, ref: p.ref }) : this.openScan()), p.kind === "scan" ? ".lib-on-now" : ""),
      more: () => { const send = this.view.plugin.catalog.sendPage(this.place.work); return [[_t("Copy a link to this place"), "link", async () => { await navigator.clipboard.writeText(`[${escMd([b.author, b.title].filter(Boolean).join(", "))}](${liveLink(this.place.ref)})`); new Notice(_t("Copied a link to this place. Paste it in any note.")); }], send && [_t("Send to my e-reader"), "tablet", () => openBrowser(send)]].filter(Boolean); },
    });
  },

  async showLive(p, live) {
    this.liveBar(p);
    if (!this.live.on) return void this.pageEl.replaceChildren(this.liveTrouble({ kind: "signin" }));
    this.liveWait(_t("Opening the book…"));
    let got, note = "", known = false; const asked = p;
    if (p.find) { // opened at a passage: found first, then read there
      const named = refText(p.find);
      try { const x = await this.placeInLive({ ...p, still: live }); if (!live()) return; known = x?.known; if (x?.ref) { note = placeNote(x, p.find); p = { kind: "live", work: x.work, ref: x.ref, verse: x.mention || x.part ? 0 : (x.instead || p.find).from }; } else { p = { kind: "live", work: p.work, ref: p.ref, first: true }; note = _t("{0} couldn't be found in this book, so it opens at the beginning.", named); } } catch (e) { return void (live() && this.pageEl.replaceChildren(this.liveTrouble(e, () => this.go({ ...this.place }, { keep: true })))); }
    }
    const first = p.first ? `P${p.work}00001` : p.ref;
    try { got = p.page ? await this.live.read({ work_id: p.work, page: p.page }, 0, 5) : await this.live.read({ ref: first }, p.first ? 0 : 1, p.first ? 5 : 4); } catch (e) {
      if (!live()) return;
      if (e.kind === "no" && known) { this.live.places.same(first, ""); this.live.forgetFound(first); return this.showLive(asked, live); } // the book has no such passage any more
      if (e.kind === "no" && p.page && !(this.live.shut?.until > Date.now())) { new Notice(_t("This book has no page {0}.", p.page)); return this.go({ kind: "live", work: p.work, ref: p.ref }, { keep: true }); }
      return void this.pageEl.replaceChildren(this.liveTrouble(e, () => this.go({ ...this.place }, { keep: true })));
    }
    if (!live()) return;
    if (!p.first && !p.page && !this.live.sameFound(first, got.list.find((x) => x.ref === first)?.text || "") && known) return this.showLive(asked, live);
    const { book } = got, page = h("article.lib-doc.lib-live"), seen = new Map(), start = p.page || p.first ? got.list[0]?.ref : p.ref;
    this.lastSeen(book);
    this.view.plugin.catalog.askSends(book.work); // of several volumes, the one that opened
    this.book = book;
    this.passages = seen;
    this.titleEl.replaceChildren(h("b", { text: book.title }), h("span", { text: [book.author, book.year].filter(Boolean).join(", ") }));
    this.place = { kind: "live", work: book.work, ref: start };
    this.rememberWork(book, start);
    this.pane.drawStrip();
    this.view.saveLayout();
    let earlier = got.before, later = got.after, busy = false;
    const piece = (x, above) => {
      seen.set(x.ref, x);
      const n = /^pp?\. ([^–\s]+)/.exec(x.pages)?.[1], heads = (x.section || "").split(" › ").filter(Boolean), was = above ? above.split(" › ") : [], fresh = heads.filter((t, i) => t !== was[i]);
      const el = h("section.lib-psg", { "data-ref": x.ref, "data-page": n || null }, fresh.length ? h("h3.lib-psg-h", { text: fresh.join(" › ") }) : "", passageBody(x.text, book.ocr));
      const prev = seen.get(`P${+x.ref.slice(1) - 1}`), on = prev && /([^–\s]+)$/.exec(prev.pages || "")?.[1]; // the page is marked once, where it begins
      if (n && n !== on) el.querySelector("p, h4, blockquote")?.prepend(h("span.lib-pn", { "data-p": n, title: _t("Page {0}", n), text: n }));
      linkRefs(el);
      return el;
    };
    const top = h("p.lib-live-edge"), end = h("p.lib-live-edge"), trouble = (e, el) => el.replaceChildren(this.liveTrouble(e, () => { el.replaceChildren(); if (el === top) up(); else this.pageEl.onscroll?.(); }));
    const intro = h("p.lib-live-src", null, book.note ? `${book.note} ` : "", book.ocr ? _t("The words were read from the scan by computer, so some are misread. Check a quote against the printed page. ") : "", book.source ? h("a", { href: book.source, text: book.from ? _t("Copied from {0}", book.from) : _t("Where this copy came from") }) : "");
    const add = (list, before) => {
      const els = [];
      let above = before ? (earlier ? null : "") : [...seen.values()].pop()?.section;
      for (const x of list) if (!seen.has(x.ref)) { els.push(piece(x, above)); above = x.section; }
      return els;
    };
    const atTop = () => top.replaceChildren(earlier ? h("button.lib-more", { type: "button", text: _t("Show earlier pages"), onclick: () => up() }) : intro);
    // A long sitting doesn't pile the book up on the page: what is far above goes, and comes back if asked for.
    const trim = () => {
      const all = [...page.querySelectorAll(".lib-psg")];
      if (all.length <= 60) return;
      const was = this.pageEl.scrollHeight, y = this.pageEl.scrollTop;
      for (const el of all.slice(0, all.length - 45)) { seen.delete(el.dataset.ref); el.remove(); }
      earlier = `P${+all[all.length - 45].dataset.ref.slice(1) - 1}`;
      atTop();
      this.pageEl.scrollTop = y - (was - this.pageEl.scrollHeight);
    };
    const down = async () => {
      if (busy || !later || !live()) return;
      busy = true;
      end.textContent = _t("Loading more…");
      try {
        const g = await this.live.read({ ref: later }, 0, 5);
        if (!live()) return;
        const fresh = add(g.list);
        end.before(...fresh);
        this.view.paint();
        later = fresh.length ? g.after : null;
        end.textContent = later ? "" : _t("End of the book");
        trim();
      } catch (e) { if (live()) trouble(e, end); return; } finally { busy = false; }
      if (near()) down();
    };
    const up = async () => {
      if (busy || !earlier || !live()) return;
      busy = true;
      try {
        const g = await this.live.read({ ref: earlier }, 5, 0);
        if (!live()) return;
        earlier = g.before;
        const was = this.pageEl.scrollHeight, y = this.pageEl.scrollTop, next = page.querySelector(".lib-psg");
        top.after(...add(g.list, true));
        this.view.paint();
        const last = g.list[g.list.length - 1]?.section; // the heading above the words already here may now stand further up
        if (last && next?.querySelector(".lib-psg-h") && last === seen.get(next.dataset.ref)?.section) next.querySelector(".lib-psg-h").remove();
        atTop();
        this.pageEl.scrollTop = y + this.pageEl.scrollHeight - was;
      } catch (e) { if (live()) trouble(e, top); } finally { busy = false; }
    };
    const near = () => this.pageEl.isConnected && this.pageEl.clientHeight > 0 && this.pageEl.scrollHeight - this.pageEl.scrollTop - this.pageEl.clientHeight < 900; // a page that isn't on the screen has no height, and asks for nothing
    const trail = () => { if (this.crumbEl) { const t = seen.get(this.place.ref)?.section || ""; this.crumbEl.textContent = t; this.crumbEl.hidden = !t; } };
    let ticking = false;
    this.pageEl.onscroll = () => {
      if (!live() || this.place.kind !== "live" || ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        if (!live() || this.place.kind !== "live") return;
        const edge = this.pageEl.getBoundingClientRect().top + 60, here = [...page.querySelectorAll(".lib-psg")].findLast((x) => x.getBoundingClientRect().top <= edge) || page.querySelector(".lib-psg");
        if (here && here.dataset.ref !== this.place.ref) { this.place.ref = here.dataset.ref; this.rememberWork(book, this.place.ref); trail(); }
        if (near() && !end.querySelector(".lib-live-note")) down();
      });
    };
    page.append(top, ...add(got.list, true), end);
    atTop();
    if (!later) end.textContent = _t("End of the book");
    this.pageEl.replaceChildren(page);
    this.pageEl.scrollTop = 0;
    const spot = page.querySelector(`[data-ref="${start}"]`);
    if (spot && spot !== page.querySelector(".lib-psg")) spot.classList.add("lib-here-psg");
    const to = spot && (verseSpot(spot, p.verse) || (spot !== page.querySelector(".lib-psg") && spot));
    if (to) this.pageEl.scrollTop += to.getBoundingClientRect().top - this.pageEl.getBoundingClientRect().top - (onTablet() ? 14 : 40);
    trail();
    if (note) new Notice(note, 7000); // with the page there to read it by
    if (near()) down();
  },

  async showLiveToc(p, live) {
    this.liveBar(p);
    this.liveWait(_t("Getting the contents…"));
    let all;
    try { if (this.live.closed.has(p.work)) throw this.live.closedWork(); all = await this.live.contents(p.ref); } catch (e) { if (live()) this.pageEl.replaceChildren(this.liveTrouble(e, () => this.go({ ...this.place }, { keep: true }))); return; }
    if (!live()) return;
    const at = +p.ref.slice(1), now = all.findLastIndex((x) => +x[2].slice(1) <= at);
    this.pageEl.replaceChildren(h("div.lib-toc", null, all.length ? all.map(([text, level, ref, page], i) => h("button", { type: "button", style: `--in:${level}`, "aria-current": i === now ? "true" : null, onclick: () => this.go({ kind: "live", work: p.work, ref }) }, h("span", { text: unmark(text) }), page ? h("i", { text: page }) : "")) : h("p.lib-empty", { text: _t("This book has no list of contents. Type a page number or some words in the box above.") })));
    this.pageEl.scrollTop = 0;
    this.pageEl.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "center" });
  },

  async showLiveFind(p, live) {
    this.liveBar(p);
    this.liveWait(_t("Searching this book…"));
    const exact = /^["“].+["”]$/.test(p.q), words = p.q.replace(/^["“]|["”]$/g, "");
    let got;
    try { if (this.live.closed.has(p.work)) throw this.live.closedWork(); got = await this.live.search(words, { work_id: p.work }, exact); if (got.hits.some((x) => x.permitted)) { this.live.closed.add(p.work); throw this.live.closedWork(); } } catch (e) { if (live()) this.pageEl.replaceChildren(this.liveTrouble(e, () => this.go({ ...this.place }, { keep: true }))); return; }
    if (!live()) return;
    const hits = got.hits.filter((x) => x.match !== "loose");
    this.pageEl.replaceChildren(h("div.lib-live-list", null, h("h3.lib-h", { text: hits.length ? _t("“{0}” in this book", words) : _t("Nothing in this book is close to “{0}”.", words) }), hits.map((x) => h("button.lib-hit", { type: "button", onclick: () => this.go({ kind: "live", work: p.work, ref: x.ref }) }, h("span.lib-hit-m", { text: [x.pages, x.section].filter(Boolean).join(", ") }), h("span.lib-hit-p", { text: taste(x) })))));
    this.pageEl.scrollTop = 0;
  },

  // ------------------------------------------------------------ the printed page

  // The page shows here. Where the library knows the scan but not the page, the Internet Archive's own search inside the
  // book finds it by a few of the book's words. Only when that fails, or the scan is elsewhere, does the browser open.
  async openScan(ref = this.place.ref) {
    const x = this.passages?.get(ref) || [...(this.passages?.values() || [])][0], from = this.place, url = x?.scan || this.book?.source;
    if (!url) return void new Notice(_t("There is no scan of this page."));
    let at = leafOf(x?.scan);
    if (!at && inArchive(x?.scan)) {
      const say = new Notice(_t("Finding the printed page…"), 0);
      at = await this.live.leafBySearch(inArchive(x.scan)).catch((e) => { console.error("Library: printed page", e); return null; });
      say.hide?.(); if (this.place !== from) return;
    }
    if (noNet()) return void new Notice(_t("The printed page needs the internet, and there is no connection now."));
    if (at) return this.go({ kind: "scan", work: from.work, ref, ...at });
    new Notice(x?.scan ? _t("The exact page isn't known, so the scan opens in your browser.") : _t("There is no scan of this page. Where the text came from opens in your browser."), 6000);
    openBrowser(url);
  },
  async showScan(p, live) {
    const start = this.closeUp; this.closeUp = 1;
    const step = (d) => { this.closeUp = look.z; return this.go({ ...this.place, leaf: Math.max(0, this.place.leaf + d) }, { keep: true }); }; // the next page is looked at as closely as this one
    this.liveBar(p);
    const url = `https://archive.org/details/${p.id}/page/leaf${p.leaf}/mode/1up`, img = h("img.lib-scan", { src: `https://iiif.archive.org/iiif/${encodeURIComponent(p.id)}$${p.leaf}/full/1200,/0/default.jpg`, alt: _t("The printed page"), decoding: "async", draggable: "false" });
    const say = h("p.lib-empty", { text: _t("Getting the printed page from the Internet Archive…") });
    img.addEventListener("load", () => say.remove());
    img.addEventListener("error", () => { if (!img.isConnected) return; if (!img.dataset.tried) { img.dataset.tried = "1"; img.src = img.src.replace("/full/1200,/", "/full/max/"); return; } img.remove(); if (noNet()) say.replaceWith(this.liveTrouble(new LiveError("offline", NO_NET), () => this.go({ ...this.place }, { keep: true }))); else say.textContent = _t("The Internet Archive didn't send this page."); });
    const zoom = [iconButton("zoom-out", _t("Zoom out")), iconButton("zoom-in", _t("Zoom in"))], sheet = h("div.lib-scan-sheet", { "data-ignore-swipe": "true" }, img); // a finger on it moves the page, never Obsidian's side panels
    const page = h("div.lib-scan-page", null, h("div.lib-scan-acts", null, h("button.lib-btn", { type: "button", text: _t("Previous page"), onclick: () => step(-1) }), h("button.lib-btn", { type: "button", text: _t("Next page"), onclick: () => step(1) }), onTouch() ? "" : h("span.lib-scan-zoom", null, zoom), h("a", { href: url }, h("span", { text: _t("Open on ") }), "archive.org")), say, sheet);
    this.pageEl.replaceChildren(page);
    this.pageEl.scrollTop = 0;
    const look = fitScan(this.pageEl, page, sheet, img, zoom, start);
  },

  // ------------------------------------------------------------ quoting

  // The passage and page the chosen words begin in.
  quoteFrom() {
    const s = winNow().getSelection(), r = s?.rangeCount ? s.getRangeAt(0) : null, el = r && (r.startContainer.nodeType === 1 ? r.startContainer.childNodes[r.startOffset] || r.startContainer : r.startContainer), at = (el?.nodeType === 1 ? el : el?.parentElement)?.closest(".lib-psg") || this.pageEl.querySelector(`[data-ref="${this.place.ref}"]`);
    if (!at) return null;
    const x = this.passages.get(at.dataset.ref), before = [...at.querySelectorAll(".lib-pn")].filter((n) => r && r.comparePoint(n, 0) <= 0 && (n.compareDocumentPosition(r.startContainer) & 4 || n.contains(r.startContainer)));
    const page = before.pop()?.dataset.p || at.dataset.page || "";
    return { ...this.book, ref: at.dataset.ref, page, scan: x?.scan || "" };
  },
  async saveQuote() {
    const q = this.copying.chosenQuote(true), b = this.quoteFrom();
    if (!q?.text || !b) return void new Notice(_t("Select the words you want first."));
    if (q.text.split(/\s+/).length > LIVE_MAX.words) return void new Notice(_t("That's longer than a quote. Choose up to {0} words.", LIVE_MAX.words));
    const { vault } = this.app, folder = (this.opts.live.folder || quotesFolder(vault)).replace(/^\/+|\/+$/g, "");
    if (isPrivate(`${folder}/x.md`)) return void new Notice(_t("That folder is private. Choose another one for quotes in the Library's settings."));
    const clean = (s) => s.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim(), name = clean([b.author, b.title].filter(Boolean).join(" - ")).slice(0, 110).trim(), path = `${folder}/${name}.md`, y = yamlText;
    const note = `${this.quoteNote(q.text, b)}\n`;
    let dir = "";
    for (const bit of folder.split("/")) { dir = dir ? `${dir}/${bit}` : bit; if (!vault.getAbstractFileByPath(dir)) await vault.createFolder(dir).catch(() => {}); }
    const file = vault.getAbstractFileByPath(path);
    if (file) await vault.append(file, `\n${note}`);
    else await vault.create(path, `---\nauthor: ${y(authorLink(b.author))}\ntitle: ${y(b.title)}\n${b.year ? `year: ${b.year}\n` : ""}source: ${y(b.source)}\n---\n\n${note}`);
    new Notice(_t("Saved to {0}", path.replace(/\.md$/, "")));
    return path;
  },
  quoteBy(b) { return [b.author, b.title].filter(Boolean).join(", ") + (b.year ? ` (${b.year})` : "") + (b.page ? `, p. ${b.page}` : ""); },
  quoteNote(text, b) {
    const by = `${b.author ? `${escMd(b.author)}, ` : ""}*${escMd(b.title)}*${b.year ? ` (${b.year})` : ""}${b.page ? `, ${/\d[-–]\d/.test(b.page) ? "pp" : "p"}. ${escMd(b.page)}` : ""}`, scan = safeUrl(b.scan);
    return _t("{0}\n>\n> — {1}. [Open in Library]({2}){3}", asQuote(escMd(text)), by, liveLink(b.ref), scan ? _t(", [printed page]({0})", scan) : "");
  },
});

Object.defineProperty(Reader.prototype, "live", { get() { return this.view.plugin.live; } });

// ---------------------------------------------------------------- putting it in the plugin

function liveBasics(plugin) { plugin.data.live = { books: {}, tradition: "", period: "", folder: "", ...plugin.data.live }; }
function setUpLive(plugin) {
  liveBasics(plugin);
  plugin.live = new Live(plugin);
  const redraw = () => { for (const { view } of plugin.app.workspace.getLeavesOfType(VIEW)) { if (!view?.readers) continue; for (const r of view.readers()) if (["writers", "live", "guide"].includes(r.group) && r.place && !r.el.hidden) r.go({ ...r.place }, { keep: true }); view.refreshStart(); } };
  plugin.live.listeners.add(redraw);
  // Back on the internet: pages that waited for it go on, and what couldn't be downloaded is fetched.
  let soon; plugin.registerDomEvent?.(window, "online", () => { clearTimeout(soon); soon = setTimeout(() => {
    plugin.live.quiet = 0; plugin.missed?.(); if (plugin.catalog && !plugin.catalog.size) plugin.catalog.load().then(redrawShelves, () => {});
    for (const { view } of plugin.app.workspace.getLeavesOfType(VIEW)) for (const r of view?.readers?.() || []) if (!r.el.hidden) r.pageEl.querySelector(".lib-off")?.again?.();
  }, 1500); });
  const redrawShelves = () => { for (const { view } of plugin.app.workspace.getLeavesOfType(VIEW)) for (const r of view?.readers?.() || []) if (r.place?.kind === "library" && !r.el.hidden) r.go({ ...r.place }, { keep: true }); };
  plugin.register(() => plugin.live.cancel?.());
  if (byLink()) {
    plugin.registerObsidianProtocolHandler?.(BACK, (q) => plugin.live.cameBack(q));
    const old = plugin.live.underWay(); if (old && !(old.until > Date.now())) plugin.live.underWay(null); // never finished: nothing of it is kept
  }
  const here = (view) => { const lead = view.reader?.place?.kind === "bible" ? view.reader : view.leader(); return spotOf(lead?.place || plugin.data.last || HERE); };
  plugin.addCommand({ id: "old-writers", name: _t("Old writers on this verse"), callback: async () => { const view = await plugin.show(); return view.writers(here(view)); } });
  plugin.addCommand({ id: "look-up", name: _t("Look up a word or a name"), callback: async () => (await plugin.show()).askWord(plugin.catalog.byId(669)) });
  plugin.addCommand({ id: "open-library", name: _t("Open the shelves"), callback: async () => (await plugin.show()).go({ kind: "library" }) });
}
Object.assign(LibraryView.prototype, {
  // Who wrote about a passage, beside the Bible and following it.
  async writers(ref, mod) {
    const had = this.readers().find((r) => r.group === "writers");
    await this.go({ kind: "writers", book: ref.book, chapter: ref.chapter, from: ref.from || 0, to: ref.to || 0 }, { newTab: mod });
    if (!had && this.reader.group === "writers") { this.reader.link = true; this.drawLinks(); this.saveLayout(); }
  },
});
function liveSettings(el, tab) {
  const { plugin } = tab, { live } = plugin, m = live.meter(), again = () => tab.display();
  const row = new Setting(el).setName("Christian Open Library").setDesc(live.on && live.uninvited ? _t("Signed in. To open the library, paste your code. {0}", CODE_ABOUT) : live.on ? _t("Signed in. Read today: {0} of about {1} passages.", nf.format(m.read), nf.format(LIVE_MAX.read)) : _t("Sign in to read old Christian writers beside your Bible. It's free."));
  if (live.on && live.uninvited) row.addButton((b) => b.setButtonText(CODE_ASK).onClick(() => new CodeModal(plugin, again).open()));
  row.addButton((b) => b.setButtonText(live.on ? _t("Sign out") : _t("Sign in")).onClick(async () => {
      if (live.on) { live.signOut(); return again(); }
      if (!byLink()) new Notice(_t("Finish signing in in your browser.")); // there, the sign-in says what to do itself
      try { await live.signIn(); return void await nowSignedIn(plugin, again); } catch (e) { if (e.kind !== "cancel") new Notice(e instanceof LiveError ? e.message : _t("Signing in didn't work. Try again.")); }
      again();
    }));
  new Setting(el).setName(_t("Folder for saved quotes")).setDesc(_t("Quotes you save from the open library go here, one note for each book.")).addText((t) => t.setPlaceholder(quotesFolder(plugin.app.vault)).setValue(plugin.data.live.folder).onChange((v) => { plugin.data.live.folder = v.trim(); plugin.keep(); }));
}

Object.assign(module.exports.test, { Live, LiveError, CodeModal, readHits, readWorks, readPassages, inlineText, passageBody, flat, taste, verseSpot });
