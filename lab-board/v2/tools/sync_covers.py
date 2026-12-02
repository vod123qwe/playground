"""covers/covers.json -> the COVERS line inlined in ../index.html (only what the page reads)."""
import io, json, re, os
HERE = os.path.dirname(os.path.abspath(__file__)); P = os.path.join(HERE, '..')
m = json.load(open(os.path.join(P, 'covers', 'covers.json')))
cov = {k: {kk: v for kk, v in mm.items() if kk in ('w', 'h', 'fill', 'weight', 'render', 'accent', 'frames', 'live', 'inline', 'v')} for k, mm in m.items()}
p = os.path.join(P, 'index.html'); s = io.open(p, encoding='utf-8').read()
s, n = re.subn(r"const COVERS = \{.*?\};\n", lambda _: "const COVERS = " + json.dumps(cov, separators=(',', ':')) + ";\n", s, count=1, flags=re.S); assert n == 1
io.open(p, 'w', encoding='utf-8').write(s); print('COVERS synced', len(cov))
