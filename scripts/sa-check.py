#!/usr/bin/env python3
"""Independent check of the SA frame engine (lib/sa).

Reads the JSON from scripts/sa-dump.ts, solves every case again with its own numpy direct-stiffness code,
and checks three things per case:
  1. numpy agrees with the engine (displacements, reactions, member end forces) to 1e-6 relative;
  2. the engine matches each closed-form expectation within 0.1%;
  3. global equilibrium holds (residual tiny compared with the loads).
Unstable cases must be reported as a mechanism by the engine and be singular for numpy.
Run: npx tsx scripts/sa-dump.ts | python3 scripts/sa-check.py
"""
import json, sys
import numpy as np

cases = json.load(sys.stdin)
fails = 0

def frame_k(E, A, I, L):
    a, b, c, d, e = E*A/L, 12*E*I/L**3, 6*E*I/L**2, 4*E*I/L, 2*E*I/L
    return np.array([[a,0,0,-a,0,0],[0,b,c,0,-b,c],[0,c,d,0,-c,e],
                     [-a,0,0,a,0,0],[0,-b,-c,0,b,-c],[0,c,e,0,-c,d]], float)

def rot(c, s):
    T = np.zeros((6,6))
    for o in (0, 3):
        T[o:o+3, o:o+3] = [[c, s, 0], [-s, c, 0], [0, 0, 1]]
    return T

def solve(model):
    ids = [n["id"] for n in model["nodes"]]; ix = {k: i for i, k in enumerate(ids)}
    xy = np.array([[n["x"], n["y"]] for n in model["nodes"]], float)
    ndof = 3*len(ids); K = np.zeros((ndof, ndof)); F = np.zeros(ndof)
    mem = {}
    for m in model["members"]:
        ia, ib = ix[m["a"]], ix[m["b"]]; d = xy[ib]-xy[ia]; L = float(np.hypot(*d)); c, s = d/L
        k, T = frame_k(m["E"], m["A"], m["I"], L), rot(c, s)
        dofs = [3*ia, 3*ia+1, 3*ia+2, 3*ib, 3*ib+1, 3*ib+2]
        K[np.ix_(dofs, dofs)] += T.T @ k @ T
        mem[m["id"]] = (k, T, dofs)
    fixed, spr = set(), {}
    for sp in model["supports"]:
        for j, key in enumerate(("ux", "uy", "rz")):
            v = sp.get(key)
            if v is True: fixed.add(3*ix[sp["node"]]+j)
            elif isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0:
                spr[3*ix[sp["node"]]+j] = spr.get(3*ix[sp["node"]]+j, 0) + v
    for l in model["loads"]:
        b = 3*ix[l["node"]]; F[b] += l.get("Fx", 0); F[b+1] += l.get("Fy", 0); F[b+2] += l.get("Mz", 0)
    Ks = K.copy()
    for d, k in spr.items(): Ks[d, d] += k
    free = [d for d in range(ndof) if d not in fixed]
    Kff = Ks[np.ix_(free, free)]
    ev = np.linalg.eigvalsh(Kff)  # a stable frame has a positive-definite free stiffness matrix
    if ev.min() <= 1e-14*ev.max():
        return None
    u = np.zeros(ndof); u[free] = np.linalg.solve(Kff, F[free])
    R = {}
    for d in sorted(fixed): R[d] = R.get(d, 0) + K[d] @ u - F[d]
    for d, k in spr.items(): R[d] = R.get(d, 0) - k*u[d]
    disp = {i: {"ux": u[3*n], "uy": u[3*n+1], "rz": u[3*n+2]} for n, i in enumerate(ids)}
    reac = {}
    for d, v in R.items():
        r = reac.setdefault(ids[d//3], {"Rx": 0.0, "Ry": 0.0, "Mz": 0.0}); r[("Rx", "Ry", "Mz")[d % 3]] += v
    ends = {mid: (k @ (T @ u[dofs])).tolist() for mid, (k, T, dofs) in mem.items()}
    return disp, reac, ends

def close(a, b, rel, scale):
    return abs(a-b) <= rel*max(abs(a), abs(b)) + 1e-9*scale

for c in cases:
    r, name = c["result"], c["id"]
    ref = solve(c["model"])
    if c.get("mechanism"):
        ok = (not r["ok"]) and r["code"] == "mechanism" and ref is None
        print(f"{'PASS' if ok else 'FAIL'}  {name}: reported unstable -> {r.get('reason', r)}")
        fails += not ok; continue
    if not r["ok"] or ref is None:
        print(f"FAIL  {name}: engine={r.get('reason')} numpy={'singular' if ref is None else 'ok'}"); fails += 1; continue
    disp, reac, ends = ref
    fscale = max([abs(l.get(k, 0)) for l in c["model"]["loads"] for k in ("Fx", "Fy")] + [1.0])
    uscale = max(abs(v) for d in disp.values() for v in d.values())
    bad = []
    for nid, d in disp.items():
        for k, v in d.items():
            if not close(r["disp"][nid][k], v, 1e-6, uscale): bad.append(f"disp.{nid}.{k} engine={r['disp'][nid][k]:.6g} numpy={v:.6g}")
    for nid, d in reac.items():
        for k, v in d.items():
            sc = fscale*1e4 if k == "Mz" else fscale
            if not close(r["reactions"][nid][k], v, 1e-6, sc): bad.append(f"reactions.{nid}.{k} engine={r['reactions'][nid][k]:.6g} numpy={v:.6g}")
    for mid, e in ends.items():
        for j, v in enumerate(e):
            sc = fscale*1e4 if j in (2, 5) else fscale
            if not close(r["members"][mid]["end"][j], v, 1e-6, sc): bad.append(f"members.{mid}.end.{j} engine={r['members'][mid]['end'][j]:.6g} numpy={v:.6g}")
    print(f"{'PASS' if not bad else 'FAIL'}  {name}: engine vs numpy ({len(disp)*3 + len(ends)*6} values)")
    for b in bad: print("        " + b)
    fails += bool(bad)
    for ex in c["expect"]:
        cur = r
        for k in ex["at"].split("."): cur = cur[int(k)] if isinstance(cur, list) else cur[k]
        want = ex["value"]
        ok = abs(cur-want) <= 1e-3*abs(want) if want != 0 else abs(cur) <= 1e-6*max(uscale, 1)*(fscale if "N" in ex["at"] else 1)
        print(f"{'PASS' if ok else 'FAIL'}    {ex['at']:<22} {cur:>14.6g}  expected {want:>12.6g}  ({ex['label']})")
        fails += not ok
    res = r["residual"]; ok = abs(res[0]) < 1e-6*fscale and abs(res[1]) < 1e-6*fscale and abs(res[2]) < 1e-6*fscale*1e4
    print(f"{'PASS' if ok else 'FAIL'}    equilibrium residual  [{res[0]:.2e}, {res[1]:.2e}, {res[2]:.2e}]")
    fails += not ok

print(f"\n{'ALL PASS' if not fails else f'{fails} FAILED'} ({len(cases)} cases)")
sys.exit(1 if fails else 0)
