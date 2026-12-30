# What reads a photo of a shelf. The programs go into src/photo-code.js, so they come with the plugin (Obsidian doesn't let
# a plugin download programs). The two models go into a folder for tools/make-packs.py, which makes the download of them.
#   python3 -I tools/make-photo.py cut <det.onnx> <rec.onnx> <folder>        the two models with only the letters we use, and chars.txt
#   sh tools/make-ort.sh <folder> <work folder>                              the models as .ort files, and an ONNX Runtime with only what they need
#   python3 -I tools/make-photo.py code <ONNX Runtime's build folder> <onnxruntime-web dist folder> <libheif-wasm folder> <photo-code.js to write>
# The two models are PaddleOCR's PP-OCRv6 small (Apache 2.0), as packed in the rapidocr wheel on PyPI. The second knows
# 18,708 letters, most of them Chinese. Only the ones Western titles use are kept, which makes it much smaller and quicker.
import base64, gzip, json, os, re, shutil, sys
if sys.argv[1] == 'code':
    BUILT, ORT, HEIF, JS = sys.argv[2:6]
    text = {k: re.sub(r'\n?//# sourceMappingURL=\S+\s*$', '', open(p, encoding='utf-8').read()) for k, p in (('ort', f'{ORT}/ort.wasm.min.js'), ('glue', f'{BUILT}/ort-wasm-simd-threaded.mjs'), ('heif', f'{HEIF}/libheif.js'))}
    pack = lambda p: base64.b64encode(gzip.compress(open(p, 'rb').read(), 9, mtime=0)).decode()
    text |= {'ortWasm': pack(f'{BUILT}/ort-wasm-simd-threaded.wasm'), 'heifWasm': pack(f'{HEIF}/libheif.wasm')}
    open(JS, 'w', encoding='utf-8').write('// Made by tools/make-photo.py. ONNX Runtime Web (MIT, Microsoft), built from its source with only what our two models need, and\n// libheif (LGPL 3, struktur AG), unchanged. Kept as text until a photo is read.\nconst PHOTO_CODE = ' + json.dumps(text, ensure_ascii=False).replace('\u2028', '\\u2028').replace('\u2029', '\\u2029') + ';\n')
    print('code', os.path.getsize(JS)); sys.exit()
import numpy as np, onnx
from onnx import numpy_helper as nh
DET, REC, OUT = sys.argv[2:5]; os.makedirs(OUT, exist_ok=True)
m = onnx.load(REC); g = m.graph
chars = next(p.value for p in m.metadata_props if p.key == 'character').split('\n')
while chars and chars[-1] == '': chars.pop()
classes = [''] + chars + [' ']
want = re.compile('^[\x20-\x7e\u00a1-\u024f\u0370-\u03ff\u2013-\u201d\u2022]$')
n = next(i.dims[-1] for i in g.initializer if i.dims and 18000 < i.dims[-1] < 19000)
assert n == len(classes), (n, len(classes))
keep = [0] + [i for i, c in enumerate(classes) if i and want.match(c)]
cut = 0
for t in list(g.initializer):
    if t.dims and t.dims[-1] == n:
        a = nh.to_array(t)[..., keep]; t.CopyFrom(nh.from_array(np.ascontiguousarray(a), t.name)); cut += 1
assert cut in (1, 2), cut
for v in list(g.output) + list(g.value_info):
    for d in v.type.tensor_type.shape.dim:
        if d.dim_value == n: d.dim_value = len(keep)
del m.metadata_props[:]
onnx.save(m, f'{OUT}/rec.onnx'); shutil.copy(DET, f'{OUT}/det.onnx')
open(f'{OUT}/chars.txt', 'w', encoding='utf-8').write('\n'.join(classes[i] for i in keep[1:]))
print(len(keep), 'letters kept')
