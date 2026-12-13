#!/usr/bin/env python3
"""Independent check of the SA frame engine (lib/sa).

Reads the JSON from scripts/sa-dump.ts and solves every case again with its own numpy code, built differently
from the engine on purpose:
  - each member is split into NSUB sub-elements, so moments and deflections along members come from extra nodes,
    not from the engine's closed-form station formulas or its ∫∫M/EI deflection;
  - member loads are turned into nodal loads by numpy's own Gauss integration on each sub-element;
  - a released (pinned) member end gets its own rotation DOF instead of static condensation.
Per case it checks:
  1. numpy agrees with the engine: node displacements, reactions and member end forces to 1e-6 relative,
     moments along members to 1e-6 and deflections along members to 1e-4 (the engine integrates numerically);
  2. the engine matches each closed-form expectation within 0.1% (or the given absolute tolerance);
  3. global equilibrium holds (residual tiny compared with the loads).
Unstable cases must be reported as a mechanism (and be singular for numpy); bad input must be refused.
Run: npx tsx scripts/sa-dump.ts | python3 scripts/sa-check.py
"""
import json, sys
import numpy as np

NSUB = 12
GX, GW = np.polynomial.legendre.leggauss(6)
cases = json.load(sys.stdin)
fails = 0

def frame_k(E, A, I, L):
    a, b, c, d, e = E*A/L, 12*E*I/L**3, 6*E*I/L**2, 4*E*I/L, 2*E*I/L
    return np.array([[a,0,0,-a,0,0],[0,b,c,0,-b,c],[0,c,d,0,-c,e],
                     [-a,0,0,a,0,0],[0,-b,-c,0,b,-c],[0,c,e,0,-c,d]], float)

def rot(c, s):
    T = np.zeros((6,6))
    for o in (0, 3): T[o:o+3, o:o+3] = [[c, s, 0], [-s, c, 0], [0, 0, 1]]
    return T

def hermite(t, l):  # shape functions on a sub-element of length l at local coordinate t in [0, l]
    s = t/l
    return np.array([1-s, 1-3*s*s+2*s**3, l*(s-2*s*s+s**3), s, 3*s*s-2*s**3, l*(s**3-s*s)])

def local_loads(m, ml, L, c, s):
    """Member loads as functions qx(x), qy(x) in local axes, plus point loads [(x, Px, Py)]."""
    dist, pts = [], []
    for ld in ml:
        if ld["member"] != m["id"]: continue
        glob = ld.get("axes") == "global"
        tr = (lambda gx, gy: (c*gx + s*gy, -s*gx + c*gy)) if glob else (lambda gx, gy: (gx, gy))
        if ld["kind"] == "point":
            pts.append((ld["at"],) + tr(ld.get("Px", 0), ld.get("Py", 0)))
        else:
            a, b = ld.get("from", 0), ld.get("to", L)
            w1 = tr(ld.get("wx1", 0), ld.get("wy1", 0))
            w2 = tr(ld.get("wx2", ld.get("wx1", 0)), ld.get("wy2", ld.get("wy1", 0)))
            dist.append((a, b, w1, w2))
    return dist, pts

def solve(model):
    ids = [n["id"] for n in model["nodes"]]; ix = {k: i for i, k in enumerate(ids)}
    xy = {n["id"]: np.array([n["x"], n["y"]], float) for n in model["nodes"]}
    ndof = 3*len(ids)
    elems, stations = [], {}
    loads_ml = model.get("memberLoads", [])
    def new(): 
        nonlocal ndof; ndof += 1; return ndof-1
    for m in model["members"]:
        A, B = xy[m["a"]], xy[m["b"]]; d = B-A; L = float(np.hypot(*d)); c, s = d/L
        dist, pts = local_loads(m, loads_ml, L, c, s)
        ia, ib = ix[m["a"]], ix[m["b"]]
        # sub-node dof triples along the member; released ends get their own rotation dof
        trip = [[3*ia, 3*ia+1, new() if m.get("releaseA") else 3*ia+2]]
        for j in range(1, NSUB): trip.append([new(), new(), new()])
        trip.append([3*ib, 3*ib+1, new() if m.get("releaseB") else 3*ib+2])
        l = L/NSUB
        for j in range(NSUB):
            x0 = j*l; p = np.zeros(6)
            for (a, b, w1, w2) in dist:
                lo, hi = max(a, x0), min(b, x0+l)
                if hi <= lo: continue
                for g, w in zip(GX, GW):
                    x = (lo+hi)/2 + (hi-lo)/2*g; t = (x-a)/(b-a)
                    qx = w1[0] + (w2[0]-w1[0])*t; qy = w1[1] + (w2[1]-w1[1])*t
                    N = hermite(x-x0, l); wt = w*(hi-lo)/2
                    p += wt*N*np.array([qx, qy, qy, qx, qy, qy])
            for (xp, px, py) in pts:
                if x0 <= xp <= x0+l and (xp < x0+l or j == NSUB-1):
                    p += hermite(xp-x0, l)*np.array([px, py, py, px, py, py])
            elems.append(dict(mid=m["id"], j=j, k=frame_k(m["E"], m["A"], m["I"], l), T=rot(c, s), dofs=trip[j]+trip[j+1], p=p))
        stations[m["id"]] = dict(L=L, c=c, s=s, trip=trip)
    K = np.zeros((ndof, ndof)); F = np.zeros(ndof)
    for e in elems:
        kg = e["T"].T @ e["k"] @ e["T"]; K[np.ix_(e["dofs"], e["dofs"])] += kg; F[e["dofs"]] += e["T"].T @ e["p"]
    fixed, spr = set(), {}
    for sp in model["supports"]:
        for j, key in enumerate(("ux", "uy", "rz")):
            v = sp.get(key); dd = 3*ix[sp["node"]]+j
            if v is True: fixed.add(dd)
            elif isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0: spr[dd] = spr.get(dd, 0) + v
    for l_ in model["loads"]:
        b = 3*ix[l_["node"]]; F[b] += l_.get("Fx", 0); F[b+1] += l_.get("Fy", 0); F[b+2] += l_.get("Mz", 0)
    # node rotations that no element touches (every member pinned there): restrain, they carry nothing
    auto = {3*i+2 for i in range(len(ids)) if np.allclose(K[3*i+2], 0) and 3*i+2 not in fixed and 3*i+2 not in spr}
    Ks = K.copy()
    for dd, k in spr.items(): Ks[dd, dd] += k
    free = [dd for dd in range(ndof) if dd not in fixed and dd not in auto]
    Kff = Ks[np.ix_(free, free)]
    ev = np.linalg.eigvalsh(Kff)
    if ev.min() <= 1e-14*ev.max(): return None
    u = np.zeros(ndof); u[free] = np.linalg.solve(Kff, F[free])
    R = {}
    for dd in sorted(fixed): R[dd] = K[dd] @ u - F[dd]
    for dd, k in spr.items(): R[dd] = R.get(dd, 0) - k*u[dd]
    disp = {i: {"ux": u[3*n], "uy": u[3*n+1], "rz": u[3*n+2]} for n, i in enumerate(ids)}
    reac = {}
    for dd, v in R.items():
        r = reac.setdefault(ids[dd//3], {"Rx": 0.0, "Ry": 0.0, "Mz": 0.0}); r[("Rx", "Ry", "Mz")[dd % 3]] += v
    ef = {e["mid"]: {} for e in elems}
    for e in elems: ef[e["mid"]][e["j"]] = e["k"] @ (e["T"] @ u[e["dofs"]]) - e["p"]
    ends, along = {}, {}
    for mid, sub in ef.items():
        st = stations[mid]; first, last = sub[0], sub[NSUB-1]
        ends[mid] = [*first[:3], *last[3:]]
        M = [-sub[j][2] for j in range(NSUB)] + [last[5]]
        v = [-st["s"]*u[t[0]] + st["c"]*u[t[1]] for t in st["trip"]]
        along[mid] = dict(x=[st["L"]*j/NSUB for j in range(NSUB+1)], M=M, v=v)
    return disp, reac, ends, along

def close(a, b, rel, floor):
    return abs(a-b) <= rel*max(abs(a), abs(b)) + floor

def at_x(diag, key, x):
    for i, xi in enumerate(diag["x"]):
        if abs(xi-x) < 1e-6: return diag[key][i]
    return float("nan")

for c in cases:
    r, name = c["result"], c["id"]
    if c.get("inputError"):
        ok = (not r["ok"]) and r["code"] == "input"
        print(f"{'PASS' if ok else 'FAIL'}  {name}: refused -> {r.get('reason', r)}"); fails += not ok; continue
    ref = solve(c["model"])
    if c.get("mechanism"):
        ok = (not r["ok"]) and r["code"] == "mechanism" and ref is None
        print(f"{'PASS' if ok else 'FAIL'}  {name}: reported unstable -> {r.get('reason', r)}"); fails += not ok; continue
    if not r["ok"] or ref is None:
        print(f"FAIL  {name}: engine={r.get('reason')} numpy={'singular' if ref is None else 'ok'}"); fails += 1; continue
    disp, reac, ends, along = ref
    loads = [abs(l.get(k, 0)) for l in c["model"]["loads"] for k in ("Fx", "Fy")]
    for ml in c["model"].get("memberLoads", []):
        if ml["kind"] == "point": loads.append(abs(ml.get("Px", 0)) + abs(ml.get("Py", 0)))
        else: loads.append(6000*max(abs(ml.get(k, 0)) for k in ("wx1", "wy1", "wx2", "wy2")))
    fscale = max(loads + [1.0]); mscale = fscale*1e4
    uscale = max([abs(v) for d in disp.values() for v in list(d.values())[:2]] + [abs(v) for a in along.values() for v in a["v"]] + [1e-9])
    bad, n = [], 0
    for nid, d in disp.items():
        for k, v in d.items():
            n += 1
            fl = 1e-9*uscale if k != "rz" else 1e-9*uscale/1000
            if not close(r["disp"][nid][k], v, 1e-6, fl): bad.append(f"disp.{nid}.{k} engine={r['disp'][nid][k]:.6g} numpy={v:.6g}")
    for nid, d in reac.items():
        for k, v in d.items():
            n += 1
            if not close(r["reactions"][nid][k], v, 1e-6, 1e-9*(mscale if k == "Mz" else fscale)): bad.append(f"reactions.{nid}.{k} engine={r['reactions'][nid][k]:.6g} numpy={v:.6g}")
    for mid, e in ends.items():
        for j, v in enumerate(e):
            n += 1
            if not close(r["members"][mid]["end"][j], v, 1e-6, 1e-9*(mscale if j in (2, 5) else fscale)): bad.append(f"members.{mid}.end.{j} engine={r['members'][mid]['end'][j]:.6g} numpy={v:.6g}")
    for mid, a in along.items():
        dg = r["members"][mid]["diagram"]
        vmax = max(abs(x) for x in a["v"]) or 1
        for x, M, v in zip(a["x"], a["M"], a["v"]):
            n += 2
            Me, ve = at_x(dg, "M", x), at_x(dg, "v", x)
            if not close(Me, M, 1e-6, 1e-9*mscale): bad.append(f"{mid} M({x:.0f}) engine={Me:.6g} numpy={M:.6g}")
            if not close(ve, v, 1e-4, 1e-6*vmax): bad.append(f"{mid} v({x:.0f}) engine={ve:.6g} numpy={v:.6g}")
    print(f"{'PASS' if not bad else 'FAIL'}  {name}: engine vs numpy ({n} values)")
    for b in bad[:12]: print("        " + b)
    fails += bool(bad)
    for ex in c["expect"]:
        cur = r
        for k in ex["at"].split("."): cur = cur[int(k)] if isinstance(cur, list) else cur[k]
        want = ex["value"]
        ok = abs(cur-want) <= ex["abs"] if "abs" in ex else abs(cur-want) <= 1e-3*abs(want)
        print(f"{'PASS' if ok else 'FAIL'}    {ex['at']:<28} {cur:>14.6g}  expected {want:>12.6g}  ({ex['label']})")
        fails += not ok
    res = r["residual"]; ok = abs(res[0]) < 1e-6*fscale and abs(res[1]) < 1e-6*fscale and abs(res[2]) < 1e-6*mscale
    print(f"{'PASS' if ok else 'FAIL'}    equilibrium residual  [{res[0]:.2e}, {res[1]:.2e}, {res[2]:.2e}]")
    fails += not ok

print(f"\n{'ALL PASS' if not fails else f'{fails} FAILED'} ({len(cases)} cases)")
sys.exit(1 if fails else 0)
