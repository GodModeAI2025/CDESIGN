"""Refresh offline export fonts after a Fontsource update. Requires fonttools[woff]."""
import gzip, json, base64, io
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

faces = {}
for package in sorted(json.loads(Path('package.json').read_text())['dependencies']):
    if not package.startswith('@fontsource'):
        continue
    root = Path('node_modules') / package
    meta = json.loads((root / 'metadata.json').read_text())
    for file in sorted((root / 'files').glob(meta['id']+'-latin-*.woff2')):
        weight, style = file.stem.split('-')[-2:]
        if weight not in ['400', '700', 'wght']:
            continue
        for w in ([400,700] if weight == 'wght' else [int(weight)]):
            f = TTFont(file, recalcTimestamp=False)
            if 'fvar' in f:
                axis = {a.axisTag:a.defaultValue for a in f['fvar'].axes}
                axis['wght'] = min(max(meta['weights'][0], w), meta['weights'][-1])
                instantiateVariableFont(f, axis, inplace=True, updateFontNames=True)
            f.flavor = None
            buf = io.BytesIO()
            f.save(buf)
            key = meta['family']+'|'+('b' if w == 700 else '')+('i' if style=='italic' else '')
            faces[key] = base64.b64encode(gzip.compress(buf.getvalue(), mtime=0)).decode()
Path('src/print-fonts.json').write_text(json.dumps(faces, sort_keys=True, indent=1)+'\n')
print(len(faces), 'offline faces')
