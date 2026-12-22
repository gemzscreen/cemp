"""Splice Zone: independent check of lib/splice. Reads scripts/splice-dump.ts output. Rebuilds every rule from the code text (not from the TS),
compares the verdict and cost of each random layout, and finds the fewest laps by exhaustive search. Must print ALL PASS."""
import json, math, sys
L = json.load(sys.stdin); bad = n = 0
def ck(ok, *msg):
    global bad, n
    n += 1
    if not ok: bad += 1; print("FAIL", *msg)
def lap(lv, r):
    db, fc = r["db"], lv["fc"]
    top = 1.3 if r["face"] == "top" and lv["h"] - r["cb"] > 300 else 1.0
    ld = lv["fy"]*top*(0.8 if db <= 19 else 1.0)/(1.1*min(math.sqrt(fc), 8.3)*min(r["cb"]/db, 2.5))*db
    return 1.3*max(ld, 300)
def use_fn(lv, face):
    if lv["kind"] == "column":
        cl, p = [], 0
        for a, b in lv["joints"]:
            if a > p: cl.append((p, a))
            p = b
        def f(x):
            for a, b in cl:
                if a <= x <= b: return abs(x-(a+b)/2)/((b-a)/2)
            return 1
        return f
    def M(x):  # free moment plus the straight closing line between the end moments, w = 1
        for s in lv["spans"]:
            if s["a"] <= x <= s["b"]:
                l = (s["b"]-s["a"])/1000; y = (x-s["a"])/1000; e0, e1 = s["neg"] if face == "top" else s["pos"]
                v = y*(l-y)/2 - l*l*(e0 + (e1-e0)*y/l); return max(0, -v if face == "top" else v)
        return 0
    pk = max(M(q) for q in range(0, int(lv["length"])+1, 10)); return lambda x: M(x)/pk
def rules(lv):
    J = lv["joints"]; T = lv["length"]; h = lv["h"]
    cl, p = [], 0
    for a, b in J:
        if a > p: cl.append((p, a))
        p = b
    def zone_ok(face, a, b):
        if not lv["seismic"]: return face == "bottom" or all(b <= j0+1e-6 or a >= j1-1e-6 for j0, j1 in J)
        if lv["kind"] == "column": return any(c0+(c1-c0)/4-1e-6 <= a and b <= c1-(c1-c0)/4+1e-6 for c0, c1 in cl)
        return all(b <= max(0, j0-2*h)+1e-6 or a >= min(T, j1+2*h)-1e-6 for j0, j1 in J)
    def hoop(r):
        if not lv["seismic"]: return 1e9
        return min(min(lv["b"], h)/4, 6*r["db"], 100) if lv["kind"] == "column" else min((h-r["cb"])/4, 100)
    return zone_ok, hoop
for lv in L:
    zone_ok, hoop = rules(lv); uf = {r["id"]: use_fn(lv, r["face"]) for r in lv["runs"]}; T, S = lv["length"], lv["stock"]
    umem = {}
    def use(rid, a, b):
        k = (rid, a, b)
        if k not in umem:
            f = uf[rid]; pts = [a, b]+[10*i for i in range(math.ceil(a/10), int(b//10)+1)]; umem[k] = max(f(x) for x in pts)
        return umem[k]
    def verdict(d):
        ok = True; cost = 0
        for r in lv["runs"]:
            laps = sorted(d[r["id"]], key=lambda l: l["at"]); need = lap(lv, r); prev = 0; pend = -1e9
            for l in laps:
                a, b = l["at"]-l["len"]/2, l["at"]+l["len"]/2
                ok &= l["len"] >= round(need)-1e-6 and a >= -1e-6 and b <= T+1e-6 and zone_ok(r["face"], a, b) and l["hoop"] <= hoop(r)+1e-6
                if lv["kind"] != "column": ok &= use(r["id"], a, b) <= .5+1e-6
                ok &= a >= pend-1e-6 and b-prev <= S+1e-6; prev, pend = a, b
                cost += l["len"]/1000*r["db"]**2/162.2*r["count"]*60 + ((math.ceil(l["len"]/l["hoop"])+1)*45 if lv["seismic"] else 0)
            ok &= T-prev <= S+1e-6
        g = [r["id"] for r in lv["runs"] if r.get("group")]
        if len(g) == 2: ok &= not any(abs(x["at"]-y["at"]) < (x["len"]+y["len"])/2-1e-6 for x in d[g[0]] for y in d[g[1]])
        return bool(ok), cost
    npass = 0
    for t in lv["tests"]:
        ok, cost = verdict(t["d"]); npass += ok
        ck(ok == t["pass"] and abs(cost-t["cost"]) < .01, lv["id"], "verdict", ok, t["pass"], cost, t["cost"], t["fail"], t["d"])
    for r in lv["runs"]: ck(abs(round(lap(lv, r))-lv["need"][r["id"]]) < 1e-6, lv["id"], "lap", lap(lv, r), lv["need"])
    ok, cost = verdict(lv["best"]["design"]); ck(ok and abs(cost-lv["best"]["cost"]) < .01 and lv["stars"] == 3, lv["id"], "best passes", ok, cost)
    # fewest laps: breadth-first over every 50 mm position. Shortest passing lap and widest passing hoops are the cheapest per lap.
    tot = 0; unit = {}; spots = {}
    for r in lv["runs"]:
        ln = math.ceil(round(lap(lv, r))/50)*50; hp = max(x for x in (75, 100, 150, 200) if x <= hoop(r)); pos = []
        for at in range(0, int(T)+1, 50):
            a, b = at-ln/2, at+ln/2
            if a >= 0 and b <= T and zone_ok(r["face"], a, b) and (lv["kind"] == "column" or use(r["id"], a, b) <= .5+1e-6): pos.append(at)
        spots[r["id"]] = (ln, pos); unit[r["id"]] = ln/1000*r["db"]**2/162.2*r["count"]*60 + ((math.ceil(ln/hp)+1)*45 if lv["seismic"] else 0)
        if r.get("group"): continue
        k, reach = 0, {0.0}
        while not any(T-x <= S+1e-6 for x in reach):
            reach = {at-ln/2 for at in pos for x in reach if at+ln/2-x <= S+1e-6 and at-ln/2 >= (x+ln if k else 0)-1e-6}; k += 1
            if not reach or k > 6: break
        ck(k == len(lv["best"]["design"][r["id"]]), lv["id"], r["id"], "fewest laps", k)
        tot += k*unit[r["id"]]
    g = [r["id"] for r in lv["runs"] if r.get("group")]
    if g:  # two staggered groups: every pair of layouts with one or two laps each, no shared stretch
        def sets(rid):
            ln, pos = spots[rid]
            for c in [(a,) for a in pos] + [(a, b) for a in pos for b in pos if b-a >= ln]:
                e = [0]+[x-ln/2 for x in c]; f = [x+ln/2 for x in c]+[T]
                if all(f[i]-e[i] <= S+1e-6 for i in range(len(e))): yield c
        A, B, ln = list(sets(g[0])), list(sets(g[1])), spots[g[0]][0]
        tot += min(len(x)*unit[g[0]]+len(y)*unit[g[1]] for x in A for y in B if all(abs(i-j) >= ln for i in x for j in y))
    ck(abs(tot-lv["best"]["cost"]) < .01, lv["id"], "cheapest", tot, lv["best"]["cost"])
    print(f"level {lv['id']}: {npass} of {len(lv['tests'])} random layouts pass, best ₱{tot:,.0f}")
print(n, "checks,", "ALL PASS" if not bad else f"{bad} FAIL"); sys.exit(bool(bad))
