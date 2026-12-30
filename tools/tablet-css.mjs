// tools/tablet-css.mjs   writes the last part of styles.css anew. go.sh runs it.
// On a tablet Obsidian sets the room inside every button with a rule (.is-tablet button:not(.clickable-icon)) that is
// stronger than most of ours, so each of our own rules that sets it is repeated there with more weight, in the same order.
import fs from 'fs';
const W = new URL('..', import.meta.url).pathname, FILE = `${W}styles.css`, MARK = '\n/* ---------- made by tools/tablet-css.mjs from the rules above; change nothing here */\n';
const src = fs.readFileSync(FILE, 'utf8'), own = src.split(MARK)[0].replace(/\s+$/, '\n'), css = own.replace(/\/\*[\s\S]*?\*\//g, '');
const kinds = new Set(fs.readdirSync(`${W}src`).filter((f) => f.endsWith('.js') && f !== 'photo-code.js').flatMap((f) => [...fs.readFileSync(`${W}src/${f}`, 'utf8').matchAll(/["`]button((?:\.[\w-]+)+)/g)].flatMap((m) => m[1].slice(1).split('.'))));
const split = (s) => { const out = ['']; let deep = 0; for (const c of s) { if ('(['.includes(c)) deep++; if (')]'.includes(c)) deep--; if (c === ',' && !deep) out.push(''); else out[out.length - 1] += c; } return out.map((x) => x.trim()).filter(Boolean); };
const last = (s) => { let deep = 0, at = 0; for (let i = 0; i < s.length; i++) { if ('(['.includes(s[i])) deep++; else if (')]'.includes(s[i])) deep--; else if (!deep && /[\s>+~]/.test(s[i])) at = i + 1; } return s.slice(at); };
const button = (s) => { const x = last(s).replace(/:not\([^)]*\)/g, ''); return !s.includes('::') && (/(?:^|[(,\s])button\b/.test(x) || [...x.matchAll(/\.([\w-]+)/g)].some((m) => kinds.has(m[1]))); };
const walk = (text) => {
  let out = '';
  for (let i = 0; i < text.length; ) {
    const open = text.indexOf('{', i); if (open < 0) break;
    let deep = 1, end = open + 1; while (deep && end < text.length) { if (text[end] === '{') deep++; else if (text[end] === '}') deep--; end++; }
    const head = text.slice(i, open).split(';').pop().trim(), body = text.slice(open + 1, end - 1); i = end;
    if (/^@(?:media|container|supports)/.test(head)) { const inner = walk(body); if (inner) out += `${head} {\n${inner}}\n`; continue; }
    if (head.startsWith('@')) continue;
    const room = body.split(';').map((x) => x.trim()).filter((x) => /^padding(?:-[a-z-]+)?\s*:/.test(x) && !x.includes('!important')), who = split(head).filter(button);
    if (room.length && who.length) out += `${who.map((s) => `${s}:is(.is-tablet.is-tablet *)`).join(', ')} { ${room.join('; ')}; }\n`;
  }
  return out;
};
const made = own + MARK + walk(css);
if (made !== src) fs.writeFileSync(FILE, made);
