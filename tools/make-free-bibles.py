# Bibles anyone may share, made ready for the plugin.   python3 -I tools/make-free-bibles.py <folder of the files> <folder to write in>
# The files are formats/json/*.json of github.com/scrollmapper/bible_databases, which are CrossWire's texts. Every one here is
# in the public domain (the Berean Standard Bible by its makers' own dedication of April 30, 2023).
# Out: <id>.json : 66 books > chapters > verses, numbered as in the King James; null where a Bible has no such verse.
import json, os, re, sys
from multiprocessing import Pool
IN, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True)
FROM = {'bsb': 'BSB', 'kjv': 'KJV', 'asv': 'ASV', 'ylt': 'YLT', 'geneva': 'Geneva1599', 'darby': 'Darby', 'webster': 'Webster', 'douay': 'DRC', 'vulgate': 'VulgClementine'}
CATHOLIC = {'douay', 'vulgate'}
def clean(t, k):
    t = re.sub(r'<[^>]*>', '', t).replace('¶', '')
    if k == 'darby': t = re.sub(r'(?<=[A-Za-z,;:.\)])(God|Lord|Jehovah)\b', r' \1', t); t = re.sub(r'\bGod(?=[a-z])', 'God ', t); t = t.replace('*', '')
    return re.sub(r'\s+', ' ', t).strip() or None
def load(k):
    d = json.load(open(f'{IN}/{FROM[k]}.json')); names = [b['name'] for b in json.load(open(f'{IN}/KJV.json'))['books']][:66]; by = {b['name']: b for b in d['books']}; out = []
    for n in names:
        B = []
        for c in by[n]['chapters']:
            while len(B) < c['chapter']: B.append([])
            for v in c['verses']:
                L = B[c['chapter'] - 1]
                while len(L) < v['verse']: L.append(None)
                L[v['verse'] - 1] = clean(v['text'], k)
        for L in B:
            while L and L[-1] is None: L.pop()
        while B and not B[-1]: B.pop()
        out.append(B)
    return out

# The Douay-Rheims and the Vulgate number the Psalms and some chapters in their own way, and the Geneva does here and there.
# Each verse is set at the King James number that has the same words, so that Bibles side by side stay level and a
# reference opens the right place. The words and their order aren't touched.
norm = lambda t: ' ' + re.sub(r'[^a-z]+', ' ', (t or '').lower().replace('v', 'u').replace('j', 'i')) + ' '
def grams(t):
    t = norm(t); return {t[i:i + 3] for i in range(len(t) - 2)}
def align(book, kjv):
    D = [(c, v) for c, C in enumerate(book) for v, t in enumerate(C) if t]; K = [(c, v) for c, C in enumerate(kjv) for v, t in enumerate(C) if t]
    g = [grams(book[c][v]) for c, v in D]; k = [grams(kjv[c][v]) for c, v in K]; n, m = len(K), len(D); BAND = 130
    def sim(i, j, r):
        a = set().union(*g[j:j + r]); return 2 * len(a & k[i]) / (len(a) + len(k[i]) or 1)
    INF = -1e9; best = {0: 0.0}; back = []
    for i in range(n):
        nxt = {}; bk = {}
        # verses this Bible has and the King James hasn't stay with the verse before them
        for j in sorted(best):
            s0 = best[j]
            if j + 1 <= m and s0 - .02 > best.get(j + 1, INF) and i: best[j + 1] = s0 - .02; back[-1][j + 1] = (j, 'x')
        for j in sorted(best):
            if abs(j - i) > BAND: continue
            for r in range(0, 5):
                if j + r > m: break
                v = best[j] + (sim(i, j, r) if r else -.05)
                if v > nxt.get(j + r, INF): nxt[j + r] = v; bk[j + r] = (j, r)
        top = max(nxt.values()); best = {j: x for j, x in nxt.items() if x > top - 4}; back.append(bk)  # hopeless paths are dropped
    j = max(best, key=lambda x: best[x] - .02 * (m - x)); own = [[] for _ in K]; rest = D[j:]
    for i in range(n - 1, -1, -1):
        extra = []
        while back[i][j][1] == 'x': extra.insert(0, D[j - 1]); j -= 1
        p, r = back[i][j]; own[i] = D[p:p + r] + extra; j = p
    return {K[i]: x for i, x in enumerate(own)}, rest
def lay(book, kjv, plan):
    return [[(' '.join(filter(None, (book[a][b] if a < len(book) and b < len(book[a]) else None for a, b in plan.get((c, v), [])))) or None) for v in range(len(C))] for c, C in enumerate(kjv)]
if __name__ == '__main__':
    A = {k: load(k) for k in FROM}; kjv = A['kjv']; plans = {}; left = {}
    odd = [(k, b) for k, T in A.items() for b in range(66) if k != 'vulgate' and [len(x) for x in T[b]] != [len(x) for x in kjv[b]]]
    with Pool() as pool: made = dict(zip(odd, pool.starmap(align, [(A[k][b], kjv[b]) for k, b in odd], chunksize=1)))
    for k, T in A.items():
        moved = 0
        for b in range(66):
            if [len(x) for x in T[b]] == [len(x) for x in kjv[b]]: continue
            if k == 'vulgate' and ('douay', b) in plans: plan = plans['douay', b]
            else: plan, rest = made[k, b] if (k, b) in made else align(T[b], kjv[b]); plans[k, b] = plan; left[k, b] = rest
            T[b] = lay(T[b], kjv[b], plan); moved += 1
        for b in range(66): assert [len(x) for x in T[b]] == [len(x) for x in kjv[b]], (k, b)
        json.dump(T, open(f'{OUT}/{k}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
        print(k, 'books laid out again', moved, 'verses', sum(1 for B in T for C in B for v in C if v), 'empty', sum(1 for B in T for C in B for v in C if not v))
    print('left out at the end of a book', {k: (len(x), x[:2]) for k, x in left.items() if x})
    for k, b, c, v in [('douay', 18, 22, 0), ('douay', 18, 50, 0), ('vulgate', 18, 50, 0), ('douay', 18, 9, 0), ('douay', 18, 115, 0), ('douay', 18, 146, 12), ('douay', 31, 1, 0), ('douay', 26, 2, 23), ('geneva', 41, 14, 31), ('douay', 42, 5, 51), ('vulgate', 42, 5, 51), ('douay', 44, 7, 27), ('geneva', 62, 0, 12)]:
        print(k, b, c + 1, v + 1, '|', (A[k][b][c][v] or '-')[:110], '|', kjv[b][c][v][:60])
