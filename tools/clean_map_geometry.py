import json, glob, os

GCA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
GIX = {c: i for i, c in enumerate(GCA)}

def gint(s, i):
    v = 0; sh = 1
    while True:
        c = GIX[s[i]]; i += 1
        v += (c & 31) * sh
        sh *= 32
        if c < 32:
            return v, i

def gunz(v):
    return -((v + 1) // 2) if (v & 1) else v // 2

def decode(d):
    s = d[1:]; i = 0; out = []; ax = ay = 0; L = len(s)
    while i < L:
        n, i = gint(s, i)
        if n < 2:
            continue
        v, i = gint(s, i); x = ax + gunz(v)
        v, i = gint(s, i); y = ay + gunz(v)
        px, py = x, y
        pts = [(x / 1e6, y / 1e6)]
        for _ in range(1, n):
            v, i = gint(s, i); x = px + gunz(v)
            v, i = gint(s, i); y = py + gunz(v)
            pts.append((x / 1e6, y / 1e6)); px, py = x, y
        out.append(pts); ax, ay = px, py
    return out

def enc_int(v):
    out = []
    while True:
        c = v & 31; v >>= 5
        if v:
            out.append(GCA[c | 32])
        else:
            out.append(GCA[c]); break
    return ''.join(out)

def zz(n):
    return 2 * n if n >= 0 else -2 * n - 1

def encode(rings):
    ax = ay = 0; out = ['~']
    for ring in rings:
        pts = [(round(x * 1e6), round(y * 1e6)) for x, y in ring]
        ded = []
        for p in pts:
            if not ded or p != ded[-1]:
                ded.append(p)
        if len(ded) > 1 and ded[0] == ded[-1]:
            ded.pop()
        if len(ded) < 3:
            continue
        out.append(enc_int(len(ded)))
        x, y = ded[0]
        out.append(enc_int(zz(x - ax))); out.append(enc_int(zz(y - ay)))
        px, py = x, y
        for x, y in ded[1:]:
            out.append(enc_int(zz(x - px))); out.append(enc_int(zz(y - py)))
            px, py = x, y
        ax, ay = px, py
    return ''.join(out)

def polys_of(geom):
    if geom.is_empty:
        return []
    t = geom.geom_type
    if t == 'Polygon':
        return [geom]
    if t in ('MultiPolygon', 'GeometryCollection'):
        out = []
        for g in geom.geoms:
            out.extend(polys_of(g))
        return out
    return []

def clean_d(d):
    from shapely.geometry import Polygon
    from shapely.ops import unary_union
    from shapely.validation import make_valid
    if not d.startswith('~'):
        return d
    parts = []
    for pts in decode(d):
        if len(pts) < 3:
            continue
        ring = pts if pts[0] == pts[-1] else pts + [pts[0]]
        p = Polygon(ring)
        if not p.is_valid:
            try:
                p = make_valid(p)
            except Exception:
                p = p.buffer(0)
        for q in polys_of(p):
            if not q.is_empty and q.area > 0:
                parts.append(q)
    if not parts:
        return d
    u = unary_union(parts)
    rings = []
    for p in polys_of(u):
        if p.is_empty or p.area <= 0:
            continue
        rings.append([(x, y) for x, y in p.exterior.coords])
    if not rings:
        return d
    return encode(rings)

def main():
    files = sorted(glob.glob('*.html'))
    ok = err = cities = 0
    before = after = 0
    for f in files:
        s = open(f, encoding='utf-8').read()
        key = 'const MODES = '
        if key not in s:
            continue
        try:
            i = s.index(key) + len(key)
            j = s.index('\n', i)
            line = s[i:j]
            if not line.endswith(';'):
                raise ValueError('MODES line does not end with ;')
            obj = json.loads(line[:-1])
            for m in obj.values():
                for c in m['cities']:
                    old = c.get('d', '')
                    if old.startswith('~'):
                        c['d'] = clean_d(old)
                        cities += 1
            newline = json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + ';'
            ns = s[:i] + newline + '\n' + s[j + 1:]
            ns = ns.replace("h.setAttribute('fill-rule', 'evenodd');",
                            "h.setAttribute('fill-rule', 'nonzero');")
            open(f, 'w', encoding='utf-8').write(ns)
            before += len(s); after += len(ns); ok += 1
        except Exception as e:
            err += 1
            print('ERROR', f, repr(e))
    print(json.dumps({'files': ok, 'errors': err, 'cities': cities,
                      'mb_before': round(before / 1e6, 1),
                      'mb_after': round(after / 1e6, 1)}, ensure_ascii=False))
    if err:
        raise SystemExit(1)

if __name__ == '__main__':
    main()
