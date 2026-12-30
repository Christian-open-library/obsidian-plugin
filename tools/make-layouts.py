# The BSB, KJV and ASV as eBible.org prints them: the text, and where its paragraphs, lines of poetry and headings fall.
# Reads the public domain texts that github.com/michaelshimeles/bible keeps in data/translations (its own .bbl files, MIT).
#   python3 -I tools/make-layouts.py <data/translations of that project> <folder of Bibles to write in> <folder of layouts to write in>
import json, os, re, struct, subprocess, sys, collections
SRC, OUT, LAY = sys.argv[1:4]; os.makedirs(LAY, exist_ok=True)
UNZ = "const z=require('zlib'),a=[];process.stdin.on('data',x=>a.push(x)).on('end',()=>process.stdout.write(z.zstdDecompressSync(Buffer.concat(a))))"
def read(path): # chapters of verses: number, last number, text in bytes, marks (at, kind, level, words), spans (from, to, style)
    d = open(path, 'rb').read(); assert d[:4] == b'BIBL'; n = struct.unpack_from('<I', d, 6)[0]
    b = subprocess.run(['node', '-e', UNZ], input=d[14 + n:], capture_output=True, check=True).stdout; q = 0
    def arr(f, n):
        nonlocal q; v = struct.unpack_from('<%d%s' % (n, f), b, q); q += n * struct.calcsize(f); return v
    def blob():
        nonlocal q; n = arr('I', 1)[0]; v = b[q:q + n]; q += n; return v
    text, extra, ch = blob(), blob(), arr('H', 1189); n = arr('I', 1)[0]
    num, end, tl, ml, sl = arr('B', n), arr('B', n), arr('H', n), arr('H', n), arr('H', n); m = arr('I', 1)[0]
    mk = list(zip(arr('H', m), arr('B', m), arr('B', m), arr('I', m), arr('I', m))); k = arr('I', 1)[0]; sp = list(zip(arr('H', k), arr('H', k), arr('B', k)))
    i = t = mi = si = 0; out = []
    for c in ch:
        V = []
        for _ in range(c):
            V.append((num[i], end[i], text[t:t + tl[i]], [(o, kd, lv, extra[a:a + l].decode()) for o, kd, lv, a, l in mk[mi:mi + ml[i]]], sp[si:si + sl[i]])); t += tl[i]; mi += ml[i]; si += sl[i]; i += 1
        out.append(V)
    return out
PARA, FLUSH, POEM, RIGHT, MID, LIST, BLANK, HEAD, TITLE, WHO = range(10)
ink = lambda s: len(re.sub(r'\s', '', s))
for name in ('bsb', 'kjv', 'asv'):
    C = iter(read(f'{SRC}/{name}.bbl')); old = json.load(open(f'{OUT}/{name}.json')); books = []; L = {}; seen = collections.Counter()
    for b, bk in enumerate(old):
        books.append([])
        for c in range(len(bk)):
            vs = []; ev = []; heads = {}
            for num, end, raw, marks, spans in next(C):
                assert num == end; cuts = sorted({m[0] for m in marks if m[0]}); parts = [raw[a:z].decode() for a, z in zip([0, *cuts], [*cuts, len(raw)])]; text = parts[0]
                for p in parts[1:]: text += ('' if not p or text[-1:].isspace() or p[0].isspace() or text.endswith('—') else ' ') + p
                text = re.sub(r'(\S) ([)—])', r'\1\2', re.sub(r'\s+', ' ', text).strip()) if name == 'bsb' else re.sub(r'\s+', ' ', text).strip()
                was = bk[c][num - 1] or '' if num <= len(bk[c]) else ''
                if name == 'kjv' and ink(was) == ink(text) and re.sub(r'\s', '', was).lower() == re.sub(r'\s', '', text).lower(): # eBible splits a few words ("what soever")
                    it = iter(re.sub(r'\s', '', text)); text = ''.join(x if x.isspace() else next(it) for x in was)
                while len(vs) < num - 1: vs.append('')
                vs.append(text); blank = False; at = lambda o: ink(raw[:o].decode())
                for o, k, lv, words in marks:
                    n = at(o); seen[k] += 1
                    if k == BLANK: blank = True; continue
                    if k in (HEAD, TITLE, WHO): heads.setdefault(str(num), []).append([n, {HEAD: 'head', TITLE: 'sub', WHO: 'who'}[k], words]); blank = True; continue
                    if k in (PARA, FLUSH): ev.append(f'{num}:{n}{"P" if k == PARA or blank else "S"}')
                    else:
                        if blank: ev.append(f'{num}:{n}G')
                        ev.append(f'{num}:{n}{"D" if k == RIGHT else "LLIJJ"[lv] if k in (POEM, LIST) else "L"}')
                    blank = False
                if blank: ev.append(f'{num}:{at(marks[-1][0])}E') # a break here, whatever comes next
                for s, e, st in spans:
                    if st == 1: ev += [f'{num}:{at(s)}A', f'{num}:{at(e)}a'] # words the translators supplied
                    seen['style', st] += 1
            books[b].append(vs); L[f'{b + 1}.{c + 1}'] = [' '.join(ev), heads] if heads else [' '.join(ev)]
    assert next(C, None) is None
    json.dump(books, open(f'{OUT}/{name}.json', 'w'), ensure_ascii=False, separators=(',', ':')); json.dump(L, open(f'{LAY}/{name}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(name, 'verses', sum(len(c) for k in books for c in k), 'empty', sum(not v for k in books for c in k for v in c), dict(seen), os.path.getsize(f'{LAY}/{name}.json'))
