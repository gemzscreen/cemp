"""v2.25.0 (SA-12): independent numpy recalculation of the periods and effective modal masses that
scripts/sa-modal-check.ts wrote to /tmp/sa-modal.json. Run the .ts first; this must print ALL PASS.
Written separately from lib/sa: the consistent mass comes from Gauss integration of the shape functions (not the
textbook matrix), hinged member ends get their own rotation, and the eigenproblem is solved by numpy's LAPACK
eigh on L⁻¹ M L⁻ᵀ. Masses that do not cover a whole element uniformly are lumped by statics to its two ends, as
lib/sa/modal.ts documents."""
import json, math, sys
import numpy as np

def kE(E, A, I, L):
    a, b, c, d, e = E*A/L, 12*E*I/L**3, 6*E*I/L**2, 4*E*I/L, 2*E*I/L
    return np.array([[a,0,0,-a,0,0],[0,b,c,0,-b,c],[0,c,d,0,-c,e],[-a,0,0,a,0,0],[0,-b,-c,0,b,-c],[0,c,e,0,-c,d]], float)

def mE(mbar, L):
    m = np.zeros((6, 6)); xs, ws = np.polynomial.legendre.leggauss(8)
    for x, w in zip(xs, ws):
        s = (x + 1) / 2
        Nu = np.array([1 - s, 0, 0, s, 0, 0])
        Nv = np.array([0, 1 - 3*s*s + 2*s**3, L*(s - 2*s*s + s**3), 0, 3*s*s - 2*s**3, L*(-s*s + s**3)])
        m += mbar * (np.outer(Nu, Nu) + np.outer(Nv, Nv)) * w * L / 2
    return m

def T(c, s):
    t = np.zeros((6, 6))
    for o in (0, 3):
        t[o, o], t[o, o+1], t[o+1, o], t[o+1, o+1], t[o+2, o+2] = c, s, -s, c, 1
    return t

def solve(case):
    model, mass, seg = case['model'], case['mass'], case['seg']
    nodes = {n['id']: i for i, n in enumerate(model['nodes'])}
    P = {n['id']: (n['x'], n['y']) for n in model['nodes']}
    nd0 = 3 * len(nodes); ndof = nd0; parts = []; lump = []; trans = set()
    for m in model['members']:
        (xa, ya), (xb, yb) = P[m['a']], P[m['b']]
        L = math.hypot(xb - xa, yb - ya); c, s = (xb - xa)/L, (yb - ya)/L; Ls = L/seg
        ia, ib = 3*nodes[m['a']], 3*nodes[m['b']]
        nd = [[ia, ia+1, ia+2]]
        for j in range(1, seg):
            nd.append([ndof, ndof+1, ndof+2]); ndof += 3
        nd.append([ib, ib+1, ib+2])
        for d in nd: trans.add(d[0])
        lines = [l for l in mass['line'] if l['member'] == m['id']]
        for j in range(seg):
            p, r = list(nd[j]), list(nd[j+1])
            if j == 0 and m.get('releaseA'): p[2] = ndof; ndof += 1
            if j == seg-1 and m.get('releaseB'): r[2] = ndof; ndof += 1
            x0, x1 = j*Ls, (j+1)*Ls; uni = 0.0
            for l in lines:
                if l.get('point'):
                    at = min(max(l['s'], 0), L); k = min(int(at // Ls), seg - 1)
                    if k != j: continue
                    q = (at - x0)/Ls; lump += [(nd[j][0], l['m1']*(1-q)), (nd[j+1][0], l['m1']*q)]; continue
                lo, hi = max(l['s'], x0), min(l['e'], x1)
                if hi - lo <= 1e-9*L: continue
                w = lambda x: l['m1'] + (l['m2'] - l['m1'])*(x - l['s'])/(l['e'] - l['s']) if l['e'] > l['s'] else l['m1']
                wa, wb = w(lo), w(hi)
                if lo <= x0 + 1e-9*L and hi >= x1 - 1e-9*L and abs(wa - wb) <= 1e-12*max(abs(wa), 1e-300): uni += wa; continue
                # lump by statics: resultant and moment about x0 by Gauss integration
                xs, ws = np.polynomial.legendre.leggauss(4)
                xx = lo + (xs + 1)/2*(hi - lo); ww = ws*(hi - lo)/2
                tot = sum(w(x)*wt for x, wt in zip(xx, ww)); mom = sum(w(x)*(x - x0)*wt for x, wt in zip(xx, ww))
                q = mom/tot/Ls if tot else 0; lump += [(nd[j][0], tot*(1-q)), (nd[j+1][0], tot*q)]
            parts.append((p + r, T(c, s), kE(m['E'], m['A'], m['I'], Ls), mE(uni, Ls) if uni else None))
    K = np.zeros((ndof, ndof)); M = np.zeros((ndof, ndof))
    for dofs, t, k, mm in parts:
        K[np.ix_(dofs, dofs)] += t.T @ k @ t
        if mm is not None: M[np.ix_(dofs, dofs)] += t.T @ mm @ t
    for nid, v in mass['node'].items():
        b = 3*nodes[nid]; lump += [(b, v)]
    for d, v in lump: M[d, d] += v; M[d+1, d+1] += v
    fixed = set()
    for sp in model['supports']:
        b = 3*nodes[sp['node']]
        for j, kk in enumerate(('ux', 'uy', 'rz')):
            v = sp.get(kk)
            if v is True: fixed.add(b + j)
            elif isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0: K[b+j, b+j] += v
    mx = np.abs(np.diag(K)).max()
    for d in range(ndof):
        if abs(K[d, d]) <= 1e-12*mx: fixed.add(d)
    free = [d for d in range(ndof) if d not in fixed]
    Kf, Mf = K[np.ix_(free, free)], M[np.ix_(free, free)]
    Lc = np.linalg.cholesky(Kf); Li = np.linalg.inv(Lc)
    mu, Y = np.linalg.eigh(Li @ Mf @ Li.T); order = np.argsort(mu)[::-1]; mu, Y = mu[order], Y[:, order]
    Phi = Li.T @ Y
    rx = np.array([1.0 if d in trans else 0.0 for d in free]); ry = np.array([1.0 if d - 1 in trans else 0.0 for d in free])
    tx, ty = rx @ Mf @ rx, ry @ Mf @ ry
    out = []
    for i in range(len(case['T'])):
        ph, m_ = Phi[:, i], mu[i]
        out.append((2*math.pi*math.sqrt(m_), (ph @ Mf @ rx)**2/m_/tx if tx else 0, (ph @ Mf @ ry)**2/m_/ty if ty else 0))
    return out

fails = n = 0
def check(name, good):
    global fails, n
    n += 1
    if not good: fails += 1
    print(('ok   ' if good else 'FAIL ') + name)

for case in json.load(open('/tmp/sa-modal.json')):
    res = solve(case)
    eT = max(abs(a[0] - b)/b for a, b in zip(res, case['T']))
    eM = max(max(abs(a[1] - b), abs(a[2] - c)) for a, b, c in zip(res, case['mx'], case['my']))
    check(f"{case['name']}: {len(res)} periods, T1 = {res[0][0]:.6g} s (worst difference {eT:.1e}); effective masses within {eM:.1e}", eT < 1e-7 and eM < 1e-7)

print(f"{fails} FAILED of {n}" if fails else f"ALL PASS ({n} checks)")
sys.exit(1 if fails else 0)
