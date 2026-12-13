"""v3.0.0 (SA-15): independent numpy recalculation of the 3D models that scripts/sa-3d-check.ts wrote to
/tmp/sa-3d.json. Run the .ts first; this must print ALL PASS.
Written separately from lib/sa/frame3d.ts: the 12×12 stiffness comes from numerical integration of the cubic
shape functions, the roll is applied by Rodrigues' formula, the system is the full dense matrix with restrained
DOFs removed (nothing renumbered, no band) and solved by numpy's LAPACK solver."""
import json, math, sys
import numpy as np

def axes(pa, pb, roll):
    x = (pb - pa) / np.linalg.norm(pb - pa)
    Y = np.array([0., 1., 0.])
    if abs(x[1]) < 1 - 1e-9:
        y = Y - x[1] * x; y /= np.linalg.norm(y)
    else:
        y = np.cross([0., 0., 1.], x); y /= np.linalg.norm(y)
    b = math.radians(roll)  # Rodrigues: turn y about x by b
    y = y * math.cos(b) + np.cross(x, y) * math.sin(b) + x * np.dot(x, y) * (1 - math.cos(b))
    return np.array([x, y, np.cross(x, y)])

def klocal(m, L):
    k = np.zeros((12, 12))
    ea = m['E'] * m['A'] / L
    k[np.ix_([0, 6], [0, 6])] += ea * np.array([[1, -1], [-1, 1]])
    if m.get('truss'):
        return k
    gj = m['G'] * m['J'] / L
    k[np.ix_([3, 9], [3, 9])] += gj * np.array([[1, -1], [-1, 1]])
    xs, ws = np.polynomial.legendre.leggauss(4)
    for v, t, I, sg in ((1, 5, m['Iz'], 1.0), (2, 4, m['Iy'], -1.0)):
        idx = [v, t, v + 6, t + 6]
        for s, wt in zip(xs, ws):
            u = (s + 1) / 2  # Hermite second derivatives in x (d²/dx²)
            d2 = np.array([(-6 + 12 * u) / L**2, (-4 + 6 * u) / L, (6 - 12 * u) / L**2, (-2 + 6 * u) / L])
            d2[[1, 3]] *= sg  # θy = −w'
            k[np.ix_(idx, idx)] += m['E'] * I * np.outer(d2, d2) * wt * L / 2
    return k

def feq(w, L):
    # consistent nodal loads: ∫ N w dx with Hermite N, by integration
    p = np.zeros(12); xs, ws = np.polynomial.legendre.leggauss(4)
    for s, wt in zip(xs, ws):
        u = (s + 1) / 2; dx = wt * L / 2
        p[0] += w[0] * (1 - u) * dx; p[6] += w[0] * u * dx
        H = [1 - 3*u*u + 2*u**3, L*(u - 2*u*u + u**3), 3*u*u - 2*u**3, L*(-u*u + u**3)]
        for v, t, wv, sg in ((1, 5, w[1], 1.0), (2, 4, w[2], -1.0)):
            p[v] += wv * H[0] * dx; p[t] += sg * wv * H[1] * dx; p[v + 6] += wv * H[2] * dx; p[t + 6] += sg * wv * H[3] * dx
    return p

DOF = ['ux', 'uy', 'uz', 'rx', 'ry', 'rz']; FRC = ['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz']

def solve(model):
    ids = {n['id']: i for i, n in enumerate(model['nodes'])}
    X = {n['id']: np.array([n['x'], n['y'], n['z']], float) for n in model['nodes']}
    nd = 6 * len(ids); K = np.zeros((nd, nd)); F = np.zeros(nd); Feq = np.zeros(nd)
    for l in model['loads']:
        for j, c in enumerate(FRC): F[6 * ids[l['node']] + j] += l.get(c) or 0
    for m in model['members']:
        pa, pb = X[m['a']], X[m['b']]; L = np.linalg.norm(pb - pa); R = axes(pa, pb, m.get('roll', 0))
        T = np.kron(np.eye(4), R); kg = T.T @ klocal(m, L) @ T
        d = [6 * ids[m['a']] + j for j in range(6)] + [6 * ids[m['b']] + j for j in range(6)]
        K[np.ix_(d, d)] += kg
        w = np.zeros(3)
        for ml in model.get('memberLoads') or []:
            if ml['member'] != m['id']: continue
            v = np.array([ml.get('wx') or 0, ml.get('wy') or 0, ml.get('wz') or 0], float)
            w += R @ v if ml.get('axes') == 'global' else v
        Feq[d] += T.T @ feq(w, L)
    Ks = K.copy(); fixed = np.zeros(nd, bool)
    for s in model['supports']:
        for j, c in enumerate(DOF):
            f = s.get(c)
            if f is True: fixed[6 * ids[s['node']] + j] = True
            elif isinstance(f, (int, float)) and not isinstance(f, bool) and f > 0: Ks[6 * ids[s['node']] + j, 6 * ids[s['node']] + j] += f
    for g in range(nd):  # rotations nothing resists (truss joints)
        if g % 6 >= 3 and not fixed[g] and Ks[g, g] == 0: fixed[g] = True
    fr = ~fixed; D = np.zeros(nd)
    D[fr] = np.linalg.solve(Ks[np.ix_(fr, fr)], (F + Feq)[fr])
    Rct = K @ D - Feq - F
    for s in model['supports']:  # springs: reaction = −k u
        for j, c in enumerate(DOF):
            f = s.get(c); g = 6 * ids[s['node']] + j
            if isinstance(f, (int, float)) and not isinstance(f, bool) and f > 0: Rct[g] = -f * D[g]
    return ids, D, Rct

fails = n = 0
for case in json.load(open('/tmp/sa-3d.json')):
    ids, D, Rct = solve(case['model'])
    scale = max(1e-9, np.abs(D).max()); worst = 0.0
    for nid, v in case['disp'].items():
        worst = max(worst, np.abs(np.array(v) - D[6 * ids[nid]: 6 * ids[nid] + 6]).max() / scale)
    rs = max(1e-9, max((np.abs(np.array(v)).max() for v in case['reactions'].values()), default=1)); rw = 0.0
    for nid, v in case['reactions'].items():
        rw = max(rw, np.abs(np.array(v) - Rct[6 * ids[nid]: 6 * ids[nid] + 6]).max() / rs)
    good = worst < 1e-8 and rw < 1e-8; n += 1; fails += 0 if good else 1
    print(f"{'ok  ' if good else 'FAIL'} {case['name']}: displacements {worst:.1e}, reactions {rw:.1e} (relative to the largest)")
print(f"{fails} of {n} FAILED" if fails else f"ALL PASS ({n} models)")
sys.exit(1 if fails else 0)
