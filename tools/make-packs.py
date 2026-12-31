# The downloads the plugin offers, as ZIP files, and src/packs.js, which says how big each is and what its fingerprint must be.
#   python3 -I tools/make-packs.py <folder of Bibles, with layout/ from make-layouts.py and links/ from make-links.py beside it> <folder with out/ from build.py> <xrefs.txt from openbible.info> <folder to write in> <packs.js to write> <HebrewStrong.xml from openscriptures/HebrewLexicon>
import hashlib, json, os, re, sys, zipfile
import xml.etree.ElementTree as ET
def pack(name, files):
    p = f'{OUT}/{name}.zip'
    with zipfile.ZipFile(p, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for n, data in files: i = zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0)); i.compress_type = zipfile.ZIP_DEFLATED; z.writestr(i, data, compresslevel=9)
    b = open(p, 'rb').read(); return {'size': len(b), 'sha': hashlib.sha256(b).hexdigest()}
HEAD = '// Made by tools/make-packs.py: the size and SHA-256 of each file that can be added. A file that differs is not used.\nconst PACKS = '
def keep(P, js): open(js, 'w').write(HEAD + json.dumps(P, indent=2).replace('\n    ', ' ').replace('\n  }', ' }') + ';\n')
#   python3 -I tools/make-packs.py photo <folder from make-photo.py> <folder to write in> <packs.js to add it to>
if sys.argv[1] == 'photo':
    _, _, F, OUT, JS = sys.argv
    P = json.loads(open(JS).read()[len(HEAD):].rstrip().rstrip(';')); P['photo'] = pack('photo', [(f'photo/{f}', open(f'{F}/{f}', 'rb').read()) for f in sorted(os.listdir(F))]); keep(P, JS); print(P['photo']); sys.exit()
BIBLES, WORDS, XREF, OUT, JS, STRONG = sys.argv[1:7]; os.makedirs(OUT, exist_ok=True)
AB = 'Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev'.split()
ix = {a: i for i, a in enumerate(AB)}; kjv = json.load(open(f'{BIBLES}/kjv.json')); D = {}; odd = set()
def at(s):
    b, c, v = s.split('.')
    if b not in ix: odd.add(b); return None
    b, c, v = ix[b], int(c), int(v); return (b, c, v) if c <= len(kjv[b]) and v <= len(kjv[b][c - 1]) else None
for l in open(XREF, encoding='utf-8'):
    p = l.rstrip('\n').split('\t')
    if len(p) < 3 or not re.fullmatch(r'-?\d+', p[2]) or int(p[2]) < 2: continue
    a = at(p[0]); t = p[1].split('-'); x = at(t[0]); z = at(t[1]) if len(t) > 1 else x
    if a and x and z:
        if z[:2] != x[:2]: z = (*x[:2], len(kjv[x[0]][x[1] - 1]))
        D.setdefault(a, []).append((-int(p[2]), x, z))
assert not odd, odd
code = lambda t: (t[0] * 1000 + t[1]) * 1000 + t[2]
X = [[[[y for _, x, z in sorted(D.get((b, c + 1, v + 1), []))[:10] for y in (code(x), z[2])] for v in range(len(C))] for c, C in enumerate(B)] for b, B in enumerate(kjv)]
print('verses with cross-references', sum(1 for B in X for C in B for v in C if v), 'references', sum(len(v) // 2 for B in X for C in B for v in C))
rd = lambda p: open(p, 'rb').read()
P = {f[:-5]: pack(f[:-5], [(f'bibles/{f}', rd(f'{BIBLES}/{f}'))] + [(f'{d}/{f}', rd(f'{BIBLES}/../{d}/{f}')) for d in ('layout', 'links') if os.path.exists(f'{BIBLES}/../{d}/{f}')]) for f in sorted(os.listdir(BIBLES)) if f.endswith('.json')}
# The long Hebrew definitions in STEPBible's file belong to Online Bible, whose leave is needed. Strong's own (1890, public domain) stand in for them.
NS = '{http://openscriptures.github.com/morphhb/namespace}'; S = {}
def said(e):
    t = (e.text or '')
    for k in e: t += (f'<b>{said(k)}</b>' if k.tag == NS + 'def' else said(k)) + (k.tail or '')
    return t
for e in ET.parse(STRONG).getroot().iter(NS + 'entry'):
    m = e.find(NS + 'meaning'); t = re.sub(r'\s+', ' ', said(m)).strip(' ;') if m is not None else ''
    if t: S[int(e.get('id')[1:])] = t
def words(f):
    if f != 'lexicon.json': return rd(f'{WORDS}/out/{f}')
    d = json.loads(rd(f'{WORDS}/out/{f}'))
    for k, x in d.items():
        if k[0] == 'H': t = S.get(int(re.match(r'H(\d+)', k)[1])); x[4] = f'{t} (Strong)' if t else ''
    print('Hebrew words', sum(k[0] == 'H' for k in d), 'with a definition from Strong', sum(k[0] == 'H' and bool(x[4]) for k, x in d.items()))
    return json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode()
P['study'] = pack('study', [(f'words/{f}', words(f)) for f in sorted(os.listdir(WORDS + '/out'))] + [('xrefs.json', json.dumps(X, separators=(',', ':')).encode())])
if 'const PACKS' in open(JS).read(): P.update({k: v for k, v in json.loads(open(JS).read()[len(HEAD):].rstrip().rstrip(';')).items() if k in ('photo', 'spanish')})
keep(P, JS)
print({k: round(v['size'] / 1e6, 2) for k, v in P.items()})
