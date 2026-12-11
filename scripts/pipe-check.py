"""Independent check of the Pipe Puzzle engine (lib/pipe). Reads scripts/pipe-dump.ts output on stdin.
Re-implements the sizing rules from the code tables (not from the TS), then
 1. re-evaluates 3,000 random designs per level and compares pass/fail, failing checks and cost;
 2. finds the cheapest passing design by exhaustive branch-and-bound search and compares it with optimum().
Run: npx tsx scripts/pipe-dump.ts | python3 scripts/pipe-check.py"""
import json, sys, itertools, math

SIZES = [32, 40, 50, 75, 100, 150]
FIX = {"wc": (3, 75), "lav": (1, 32), "shower": (2, 50), "tub": (2, 40), "sink": (2, 40), "washer": (3, 50), "fd": (2, 50), "ltub": (2, 40)}
HCAP = {32: 1, 40: 1, 50: 8, 75: 35, 100: 216, 150: 720}           # UPC Table 703.2 horizontal, 1/4"/ft
VCAP = {32: 1, 40: 2, 50: 16, 75: 48, 100: 256, 150: 1380}         # UPC Table 703.2 vertical
ARM = {32: 30, 40: 42, 50: 60, 75: 72, 100: 120, 150: 120}         # UPC Table 1002.2, inches
PIPE = {32: 40, 40: 50, 50: 70, 75: 140, 100: 560 / 3, 150: 400}   # PHP per m
TEE = {32: 20, 40: 25, 50: 36, 75: 70, 100: 138, 150: 592}
WYE = {32: 30, 40: 40, 50: 55, 75: 81, 100: 165, 150: 637}
IN = 0.0254

def model(lv):
    els = {}
    for f in lv["fixtures"]: els[f["id"]] = dict(kind=f["kind"], dir="h", len=f["arm"], into=f["into"])
    for s in lv["segs"]: els[s["id"]] = dict(kind=None, dir=s["dir"], len=s["len"], into=s.get("into"))
    feed = {k: [i for i, e in els.items() if e["into"] == k] for k in els}
    def ld(k):
        e = els[k]
        if e["kind"]: return (FIX[e["kind"]][0], 1 if e["kind"] == "wc" else 0)
        a = [ld(i) for i in feed[k]]; return (sum(x[0] for x in a), sum(x[1] for x in a))
    loads = {k: ld(k) for k in els}
    def join(k):
        e = els[k]
        if not e["into"]: return None
        d = els[e["into"]]["dir"]
        if e["dir"] == "h": return "hh" if d == "h" else "hv"
        return "vh" if d == "h" else None
    return els, feed, loads, {k: join(k) for k in els}

def el_fails(lv, M, k, size, slope):
    """Failing rule keys that depend only on element k (and its feeders' sizes)."""
    els, feed, loads, joins = M; e = els[k]; s = size[k]; out = []
    if e["kind"]:
        if s < FIX[e["kind"]][1]: out.append(f"{k}-trap")
        lim = 72 * IN if e["kind"] == "wc" else ARM[s] * IN
        if e["len"] > round(lim, 2) + 1e-9: out.append(f"{k}-arm")
        return out
    dfu, wc = loads[k]; sl = slope.get(k, 2) if e["dir"] == "h" else 0
    cap = VCAP[s] if e["dir"] == "v" else (math.floor(HCAP[s] * 0.8) if sl == 1 else HCAP[s])
    if dfu > cap: out.append(f"{k}-dfu")
    if wc:
        mx = 0 if s <= 50 else (4 if e["dir"] == "v" else 3) if s == 75 else 10**9
        if wc > mx: out.append(f"{k}-wc")
    if e["dir"] == "h" and sl == 1 and s < 100: out.append(f"{k}-slope")
    if any(size[i] > s for i in feed[k]): out.append(f"{k}-dir")
    return out

def evaluate(lv, M, x):
    els, feed, loads, joins = M; size, slope, fit = x["size"], x["slope"], x["fit"]
    fails = []
    for k in els: fails += el_fails(lv, M, k, size, slope)
    for k, j in joins.items():
        if j and not (fit[k] == "wye" or j == "hv"): fails.append(f"{k}-fit")
    if lv.get("fall"):
        drop = sum(els[i]["len"] * slope[i] / 100 for i in lv["fall"]["segs"])
        if drop > lv["fall"]["max"] + 1e-9: fails.append("fall")
    cost = sum(e["len"] * PIPE[size[k]] for k, e in els.items())
    cost += sum((TEE if fit[k] == "tee" else WYE)[size[els[k]["into"]]] for k, j in joins.items() if j)
    return sorted(fails), round(cost, 2)

def best(lv, M):
    els, feed, loads, joins = M
    order, seen = [], set()
    def visit(k):
        if k in seen: return
        seen.add(k); [visit(i) for i in feed[k]]; order.append(k)
    [visit(k) for k, e in els.items() if not e["into"]]  # from the outlet: each drain right after its feeders
    fall = lv.get("fall"); fsegs = fall["segs"] if fall else []
    top = [math.inf, None]
    for combo in itertools.product([2, 1], repeat=len(fsegs)):
        slope = {k: 2 for k, e in els.items() if e["dir"] == "h" and not e["kind"]}
        slope.update(dict(zip(fsegs, combo)))
        if fall and sum(els[i]["len"] * slope[i] / 100 for i in fsegs) > fall["max"] + 1e-9: continue
        size = {}
        rest = [0.0] * (len(order) + 1)  # lower bound on the pipe cost still to come
        for i in range(len(order) - 1, -1, -1):
            k = order[i]  # smallest size passing k's own rules with every feeder at 32 mm (a valid lower bound)
            lo = next(s for s in SIZES if not [f for f in el_fails(lv, M, k, {**{j: 32 for j in feed[k]}, k: s}, slope) if not f.endswith("-slope")])
            rest[i] = rest[i + 1] + els[k]["len"] * PIPE[lo]
        def fitcost(k):  # cheapest legal junction fitting for everything feeding k, sized on k
            return sum((TEE if joins[i] == "hv" else WYE)[size[k]] for i in feed[k] if joins[i])
        def dfs(i, acc):
            if acc + rest[i] >= top[0] - 1e-9: return
            if i == len(order):
                top[0], top[1] = acc, (dict(size), dict(slope)); return
            k = order[i]
            for s in SIZES:  # exhaustive over every size, pruned only by cost and by rules already decided
                size[k] = s
                if el_fails(lv, M, k, size, slope): continue
                dfs(i + 1, acc + els[k]["len"] * PIPE[s] + fitcost(k))
            del size[k]
        dfs(0, 0.0)
    return round(top[0], 2), top[1]

data = json.load(sys.stdin); bad = 0
for d in data:
    lv = d["lv"]; M = model(lv); mism = 0
    for smp in d["samples"]:
        f, c = evaluate(lv, M, smp["x"])
        if f != smp["fails"] or abs(c - smp["cost"]) > 0.01 or (not f) != smp["pass"]: mism += 1
    cost, (size, slope) = best(lv, M)
    ok = abs(cost - d["opt"]["cost"]) < 0.01 and size == d["opt"]["design"]["size"]
    npass = sum(1 for s in d["samples"] if s["pass"])
    print(f"L{lv['id']} {lv['name']}: {len(d['samples'])} random designs ({npass} pass), mismatches {mism}; "
          f"brute-force optimum PHP {cost:,.2f} vs engine PHP {d['opt']['cost']:,.2f} -> {'OK' if ok else 'DIFF'}")
    bad += mism + (0 if ok else 1)
sys.exit(1 if bad else 0)
