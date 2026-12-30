# Which Greek or Hebrew word stands behind each word of the BSB and of Young's, from Clear Bible's alignments made by hand
# (github.com/Clear-Bible/Alignments, CC BY 4.0). Read against this plugin's own Greek and Hebrew (words/) and Bibles.
#   python3 -I tools/make-links.py <that project's data folder> <plugin folder with words/ and bibles/> <folder to write links/ in>
import csv, json, os, re, sys, unicodedata, collections
from difflib import SequenceMatcher
SRC, HERE, OUT = sys.argv[1:4]
norm = lambda s: re.sub(r'[^\u05d0-\u05ea\u03b1-\u03c9a-z0-9]', '', ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if not unicodedata.combining(c)).replace('ς', 'σ'))
WORD = re.compile(r'[A-Za-z]+') # the plugin counts words this way (letterWords in view.js); figures are left out
def pairs(a, b): # where two lists of words agree, by place
    out = {}
    for i, j, n in SequenceMatcher(None, a, b, False).get_matching_blocks():
        for k in range(n): out[i + k] = j + k
    prev = (-1, -1)
    for x in sorted(out.items()) + [(len(a), len(b))]: # a gap of the same length on both sides is the same words spelled differently
        if x[0] - prev[0] == x[1] - prev[1]:
            for k in range(1, x[0] - prev[0]): out[prev[0] + k] = prev[1] + k
        prev = x
    return out
for name, nt, ot in (('bsb', 'SBLGNT-BSB', 'WLCM-BSB'), ('ylt', 'SBLGNT-YLT', 'WLC-YLT')):
    B = name.upper(); bible = json.load(open(f'{HERE}/bibles/{name}.json')); tally = collections.Counter(); done = []; os.makedirs(OUT, exist_ok=True)
    for part, file, src, books in (('ot', ot, ot.split('-')[0], range(39)), ('nt', nt, 'SBLGNT', range(39, 66))):
        orig = {}; at = {}; num = {}
        for r in csv.DictReader(open(f'{SRC}/sources/{src}.tsv'), delimiter='\t', quoting=csv.QUOTE_NONE):
            i = r['id']; k = i[:12] if i[0] in 'on' else i[:11]; orig[k] = orig.get(k, '') + r['text']; num.setdefault(k, set()).add((re.findall(r'\d+', r['strongs']) or ['0'])[0].zfill(4)) # the pieces of one Hebrew word together
        eng = collections.defaultdict(list)
        for r in csv.DictReader(open(f'{SRC}/eng/targets/{B}/{part}_{B}.tsv'), delimiter='\t', quoting=csv.QUOTE_NONE):
            for m in WORD.finditer(r['text']): at.setdefault(r['id'], []).append(len(eng[r['id'][:8]])); eng[r['id'][:8]].append(m.group().lower())
        links = collections.defaultdict(list)
        for x in json.load(open(f'{SRC}/eng/alignments/{B}/{file}-manual.json'))['records']:
            ks = list(dict.fromkeys(i[:12] if i[0] in 'on' else i[:11] for i in x['source']))
            for t in x['target']:
                links[t[:8]] += [(w, k) for w in at.get(t, []) for k in ks if k in orig]
        for b in books:
            W = json.load(open(f'{HERE}/words/{b + 1:02d}.json')); out = []
            for c, vs in enumerate(bible[b]):
                out.append([])
                for v, text in enumerate(vs):
                    key = f'{b + 1:02d}{c + 1:03d}{v + 1:03d}'; flat = []; L = links.get(key)
                    if L and c < len(W['c']) and v < len(W['c'][c]):
                        mine = [norm(W['f'][x][0]) for x in W['c'][c][v][0][::2]]; ks = sorted({k for _, k in L}); byword = pairs([norm(orig[k]) for k in ks], mine); place = {k: byword[i] for i, k in enumerate(ks) if i in byword}
                        words = [m.lower() for m in WORD.findall(text)]; e = pairs(eng[key], words)
                        for w, k in L:
                            tally['all'] += 1
                            if w in e and k in place: tally['kept'] += 1; tally['same number'] += W['f'][W['c'][c][v][0][2 * place[k]]][2][1:5] in num[k]; flat += [e[w], place[k]]
                    out[-1].append(flat)
            done.append(out)
    json.dump(done, open(f'{OUT}/{name}.json', 'w'), separators=(',', ':'))
    print(name, tally, round(100 * tally['kept'] / tally['all'], 2))
