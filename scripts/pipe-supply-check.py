# v3.28.0: independent check of the Pipe Puzzle water-supply engine (lib/pipe/supply.ts).
# Reads the dump from scripts/pipe-supply-dump.ts on stdin. Re-types UPC Tables 610.3 and 610.4 (3/4 in. meter,
# 46-60 and 30-45 psi) in psi and feet, works the pressure, length column, WSFU per pipe (hose bibbs 2.5 then 1.0
# each), every verdict and cost, and finds the cheapest design by brute force over the sizes of each pipe.
import itertools, json, sys

WSFU = {"wc": 2.5, "lav": 1.0, "shower": 2.0, "tub": 4.0, "sink": 1.5, "washer": 4.0, "lsink": 1.5}
COLS_FT = [40, 60, 80, 100, 150, 200]
TABLE = {  # psi range -> nominal inch -> max WSFU per column (3/4 in. meter)
    "46-60": {0.5: [7, 7, 6, 5, 4, 3], 0.75: [20, 20, 19, 17, 14, 11], 1.0: [39, 39, 36, 33, 28, 23], 1.25: [39] * 6},
    "30-45": {0.5: [6, 5, 4, 3, 2, 1], 0.75: [16, 16, 14, 12, 9, 6], 1.0: [29, 25, 23, 21, 17, 15], 1.25: [36, 33, 31, 28, 24, 23]},
}
INCH = {15: 0.5, 20: 0.75, 25: 1.0, 32: 1.25, 40: 1.5}
PRICE = {15: 179 / 3, 20: 268 / 3, 25: 140.0, 32: 660 / 3, 40: 340.0}

fails = 0
def bad(msg):
    global fails; fails += 1; print("FAIL", msg)

for d in json.load(sys.stdin):
    lv = d["lv"]
    els = {p["id"]: dict(p, out=False) for p in lv["pipes"]}
    els.update({o["id"]: dict(o, out=True) for o in lv["outlets"]})
    kids = {k: [e for e in els if els[e].get("from") == k] for k in els}
    def fx(i): return [i] if els[i]["out"] else [f for k in kids[i] for f in fx(k)]
    def w(i):
        f = fx(i); hb = sum(els[x]["kind"] == "hb" for x in f)
        return sum(WSFU[els[x]["kind"]] for x in f if els[x]["kind"] != "hb") + (2.5 + (hb - 1) if hb else 0)
    def reach(i): return els[i]["len"] + (reach(els[i]["from"]) if els[i].get("from") else 0)
    psi = (lv["kPa"] - 9.81 * lv["rise"]) / 6.894757
    rng = "46-60" if 46 <= psi <= 60 else "30-45" if 30 <= psi < 46 else None
    run_ft = max(reach(o["id"]) for o in lv["outlets"]) / 0.3048
    col = next(i for i, f in enumerate(COLS_FT) if f >= run_ft - 1e-6)
    def cap(s): return TABLE[rng][min(INCH[s], 1.25)][col]
    root = next(p["id"] for p in lv["pipes"] if not p.get("from"))
    def verdict(x):
        f = sorted([f"{i}-wsfu" for i in els if w(i) > cap(x[i]) + 1e-9] + [f"{p['id']}-min" for p in lv["pipes"] if p.get("supply") and INCH[x[p["id"]]] < 0.75]
                   + (["meter"] if w(root) > TABLE[rng][1.25][col] else []))
        return f, round(sum(els[i]["len"] * PRICE[x[i]] for i in els), 2)
    mism = 0
    for s in d["samples"]:
        f, c = verdict({k: int(v) for k, v in s["x"]["size"].items()})
        if f != s["fails"] or abs(c - s["cost"]) > 0.011 or (not f) != s["pass"]: mism += 1
    if mism: bad(f"L{lv['id']}: {mism} of {len(d['samples'])} samples differ")
    # brute force: cost is a sum over pipes and each rule involves one pipe, so search each pipe's sizes, then confirm
    # with the full product over the five non-outlet sizes of the first few pipes
    best = {i: min((s for s in INCH if not any(k.startswith(i + "-") for k in verdict({**{j: 40 for j in els}, i: s})[0])), key=lambda s: PRICE[s]) for i in els}
    bc = verdict(best)[1]
    pipes = [p["id"] for p in lv["pipes"]][:5]
    for combo in itertools.product(list(INCH), repeat=len(pipes)):
        x = {**best, **dict(zip(pipes, combo))}
        f, c = verdict(x)
        if not f and c < bc - 0.005: bad(f"L{lv['id']}: cheaper design found {x}")
    if abs(bc - d["opt"]["cost"]) > 0.011: bad(f"L{lv['id']}: optimum {d['opt']['cost']} vs brute force {bc}")
    print(f"L{lv['id']}: {psi:.1f} psi ({rng}), run {run_ft:.1f} ft -> {COLS_FT[col]} ft column, cheapest P{bc:,.2f}, {len(d['samples'])} samples, {mism} mismatches")
print(f"{fails} FAIL" if fails else "ALL PASS")
