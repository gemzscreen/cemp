"""v2.24.0 (SA-11): independent numpy recalculation of the buckling factors and P-Δ displacements that
scripts/sa-second-check.ts wrote to /tmp/sa-second.json. Run the .ts first; this must print ALL PASS.
Written separately from lib/sa: hinged member ends get their own rotation (no condensation), the eigenvalues
come from numpy's LAPACK eigvalsh, and P-Δ is iterated on the full assembled matrix."""
import json, math, sys
import numpy as np

def kE(E, A, I, L):
    a, b, c, d, e = E*A/L, 12*E*I/L**3, 6*E*I/L**2, 4*E*I/L, 2*E*I/L
    return np.array([[a,0,0,-a,0,0],[0,b,c,0,-b,c],[0,c,d,0,-c,e],[-a,0,0,a,0,0],[0,-b,-c,0,b,-c],[0,c,e,0,-c,d]], float)

def kG(N, L):
    # Consistent geometric stiffness, written from the cubic shape functions: N ∫ N_i' N_j' dx.
    g = np.zeros((6, 6)); idx = [1, 2, 4, 5]
    xs, ws = np.polynomial.legendre.leggauss(6)
    for x, w in zip(xs, ws):
        s = (x + 1) / 2
        dn = np.array([(-6*s + 6*s*s)/L, 1 - 4*s + 3*s*s, (6*s - 6*s*s)/L, -2*s + 3*s*s])
        g[np.ix_(idx, idx)] += N * np.outer(dn, dn) * w * L / 2
    return g

def T(c, s):
    t = np.zeros((6, 6))
    for o in (0, 3):
        t[o, o], t[o, o+1], t[o+1, o], t[o+1, o+1], t[o+2, o+2] = c, s, -s, c, 1
    return t

def build(model, seg, axial=None, with_loads=False):
    nodes = {n['id']: i for i, n in enumerate(model['nodes'])}
    P = {n['id']: (n['x'], n['y']) for n in model['nodes']}
    ndof = 3 * len(nodes); els = []
    for m in model['members']:
        (xa, ya), (xb, yb) = P[m['a']], P[m['b']]
        L = math.hypot(xb - xa, yb - ya); c, s = (xb - xa)/L, (yb - ya)/L; Ls = L/seg
        ia, ib = 3*nodes[m['a']], 3*nodes[m['b']]
        nd = [[ia, ia+1, ia+2]]
        for j in range(1, seg):
            nd.append([ndof, ndof+1, ndof+2]); ndof += 3
        nd.append([ib, ib+1, ib+2])
        q = [0.0, 0.0]
        for ml in model.get('memberLoads', []) or []:
            if ml['member'] != m['id']: continue
            assert ml['kind'] == 'dist' and not ml.get('from') and ml.get('to') is None
            wx, wy = ml.get('wx1', 0) or 0, ml.get('wy1', 0) or 0
            assert (ml.get('wx2', wx) or 0) == wx and (ml.get('wy2', wy) or 0) == wy
            if ml.get('axes') == 'global': q[0] += c*wx + s*wy; q[1] += -s*wx + c*wy
            else: q[0] += wx; q[1] += wy
        for j in range(seg):
            p, r = list(nd[j]), list(nd[j+1])
            if j == 0 and m.get('releaseA'): p[2] = ndof; ndof += 1
            if j == seg-1 and m.get('releaseB'): r[2] = ndof; ndof += 1
            N = 0.0 if axial is None else axial[m['id']]
            pl = np.array([q[0]*Ls/2, q[1]*Ls/2, q[1]*Ls**2/12, q[0]*Ls/2, q[1]*Ls/2, -q[1]*Ls**2/12])
            els.append((m['id'], j, p + r, kE(m['E'], m['A'], m['I'], Ls), kG(N, Ls), T(c, s), pl))
    K = np.zeros((ndof, ndof)); G = np.zeros((ndof, ndof)); F = np.zeros(ndof)
    for (_, _, dofs, ke, kg, t, pl) in els:
        K[np.ix_(dofs, dofs)] += t.T @ ke @ t
        G[np.ix_(dofs, dofs)] += t.T @ kg @ t
        F[dofs] += t.T @ pl
    for l in model['loads']:
        b = 3*nodes[l['node']]; F[b] += l.get('Fx', 0) or 0; F[b+1] += l.get('Fy', 0) or 0; F[b+2] += l.get('Mz', 0) or 0
    fixed = set()
    for sp in model['supports']:
        b = 3*nodes[sp['node']]
        for j, k in enumerate(('ux', 'uy', 'rz')):
            v = sp.get(k)
            if v is True: fixed.add(b + j)
            elif isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0: K[b+j, b+j] += v
    mx = np.abs(np.diag(K)).max()
    for dd in range(ndof):
        if abs(K[dd, dd]) <= 1e-12 * mx: fixed.add(dd)
    free = [dd for dd in range(ndof) if dd not in fixed]
    return K, G, F, free, els, nodes

def member_axial(els, u, seg):
    out = {}
    for (mid, j, dofs, ke, kg, t, pl) in els:
        ul = t @ u[dofs]; end = (ke + kg) @ ul - pl
        out.setdefault(mid, []).append((j, end))
    res = {}
    for mid, lst in out.items():
        lst.sort(key=lambda x: x[0])
        res[mid] = (lst[-1][1][3] - lst[0][1][0]) / 2
    return res

fails = 0; n = 0
def check(name, ok):
    global fails, n
    n += 1
    if not ok: fails += 1
    print(('ok   ' if ok else 'FAIL ') + name)

data = json.load(open('/tmp/sa-second.json'))
for case in data:
    model = case['model']
    # First-order axial forces with one element per member (as the TS buckling input), then buckling with seg elements.
    K, G, F, free, els, nodes = build(model, 1, with_loads=True)
    u = np.zeros(len(F)); u[free] = np.linalg.solve(K[np.ix_(free, free)], F[free])
    N1 = member_axial(els, u, 1)
    if case['lam']:
        K, G, F, free, els, _ = build(model, case['seg'], N1)
        Kf, Gf = K[np.ix_(free, free)], -G[np.ix_(free, free)]
        Lc = np.linalg.cholesky(Kf); Li = np.linalg.inv(Lc)
        mu = np.sort(np.linalg.eigvalsh(Li @ Gf @ Li.T))[::-1]
        lam = [1/x for x in mu[:len(case['lam'])] if x > 0]
        err = max(abs(a - b)/abs(b) for a, b in zip(lam, case['lam']))
        check(f"{case['name']}: λ = {', '.join(f'{x:.6g}' for x in lam)} (worst difference {err:.1e})", len(lam) == len(case['lam']) and err < 1e-7)
    if case.get('pd'):
        N = N1
        for it in range(100):
            K, G, F, free, els, nodes = build(model, 1, N)
            u = np.zeros(len(F)); u[free] = np.linalg.solve((K + G)[np.ix_(free, free)], F[free])
            Nn = member_axial(els, u, 1)
            diff = max(abs(Nn[k] - N[k]) for k in N); N = Nn
            if diff <= 1e-9 * max(1, max(abs(v) for v in N.values())): break
        big = max(max(abs(v['ux']), abs(v['uy'])) for v in case['pd'].values())
        err = max(max(abs(u[3*i] - case['pd'][nid]['ux']), abs(u[3*i+1] - case['pd'][nid]['uy'])) for nid, i in nodes.items()) / big
        check(f"{case['name']}: P-Δ displacements after {it+1} solves (worst difference {err:.1e} of the largest)", err < 1e-6)

print(f"{fails} FAILED of {n}" if fails else f"ALL PASS ({n} checks)")
sys.exit(1 if fails else 0)
