# v2.22.0 (SA-09): independent recalculation of the RC beam checks written by scripts/sa-rc-check.ts to /tmp/sa-rc.json.
# Run: npx tsx scripts/sa-rc-check.ts && python3 scripts/sa-rc-check.py   (must print ALL PASS)
# Written from NSCP 2015 Vol. 1 directly, not from lib/sa/rc.ts: fy 415, fyt 275 MPa, 40 mm cover to stirrups,
# 20 mm aggregate, 2-leg stirrups, singly reinforced faces.
import json, math, sys

FY, FYT, ES, COVER, DAGG = 415.0, 275.0, 200000.0, 40.0, 20.0


def b1(fc):
    return 0.85 if fc <= 28 else max(0.65, 0.85 - 0.05 * (fc - 28) / 7)


def phi_of(et):
    ey = FY / ES
    if et >= 0.005:
        return 0.9
    if et <= ey:
        return 0.65
    return 0.65 + 0.25 * (et - ey) / (0.005 - ey)


def area(d):
    return math.pi * d * d / 4


def face(sec, n, db, ds, Mu):
    b, h, fc = sec["b"], sec["h"], sec["fc"]
    d = h - COVER - ds - db / 2
    As = n * area(db)
    # Neutral axis by bisection on force balance; the steel stress is min(Es·εt, fy), so sections whose steel doesn't yield are right too
    lo, hi = 1e-6, d
    for _ in range(100):
        c = (lo + hi) / 2
        fs = min(FY, ES * 0.003 * (d - c) / c)
        if 0.85 * fc * b * b1(fc) * c < As * fs: lo = c
        else: hi = c
    a = b1(fc) * c
    et = 0.003 * (d - c) / c
    pMn = phi_of(et) * As * fs * (d - a / 2)
    ratio = Mu / pMn
    if Mu > 0:
        asmin = max(0.25 * math.sqrt(fc) / FY, 1.4 / FY) * b * d
        ratio = max(ratio, asmin / As, 0.004 / max(et, 1e-6))
    return pMn / 1e6, ratio


def shear(sec, bars, dem):
    b, h, fc = sec["b"], sec["h"], sec["fc"]
    ds, s = bars["ds"], bars["s"]
    d = min(h - COVER - ds - bars["db"] / 2, h - COVER - ds - bars["dt"] / 2)
    Nu = dem["Nmax"]  # tension positive
    base = 0.17 * math.sqrt(fc) * b * d
    Ag = b * h
    if Nu < 0:
        Vc = base * (1 + (-Nu) / (14 * Ag))
    elif Nu > 0:
        Vc = max(0.0, base * (1 - 0.29 * Nu / Ag))
    else:
        Vc = base
    Av = 2 * area(ds)
    Vs = Av * FYT * d / s
    pVn = 0.75 * (Vc + Vs)
    Vu = dem["V"]
    req = max(0.0, Vu / 0.75 - Vc)
    vmax = 0.66 * math.sqrt(fc) * b * d
    smax = min(d / 4, 300) if req > 0.33 * math.sqrt(fc) * b * d else min(d / 2, 600)
    avmin = max(0.062 * math.sqrt(fc), 0.35) * b * s / FYT
    return pVn / 1e3, max(Vu / pVn, req / vmax, s / smax, avmin / Av)


def fit(sec, n, db, ds):
    b = sec["b"]
    clear = (b - 2 * COVER - 2 * ds - n * db) / (n - 1) if n > 1 else float("inf")
    cmin = max(25, db, 4 / 3 * DAGG)
    fs = 2 / 3 * FY
    scrack = min(380 * 280 / fs - 2.5 * (COVER + ds), 300 * 280 / fs)
    sb = (b - 2 * COVER - 2 * ds - db) / (n - 1) if n > 1 else 0
    return max(cmin / max(clear, 0.01), sb / scrack)


rows = json.load(open("/tmp/sa-rc.json"))
worst, fails = 0.0, 0
for r in rows:
    sec, bars, dem = r["sec"], r["bars"], r["dem"]
    want = {}
    want["bottom"] = face(sec, bars["nb"], bars["db"], bars["ds"], dem["Mpos"])
    want["top"] = face(sec, bars["nt"], bars["dt"], bars["ds"], dem["Mneg"])
    want["shear"] = shear(sec, bars, dem)
    want["fit"] = (0.0, max(fit(sec, bars["nb"], bars["db"], bars["ds"]), fit(sec, bars["nt"], bars["dt"], bars["ds"])))
    for p in r["parts"]:
        cap, ratio = want[p["key"]]
        for got, w in ((p["cap"], cap), (p["ratio"], ratio)):
            e = abs(got - w) / max(abs(w), 1e-9)
            worst = max(worst, e)
            if e > 1e-9:
                fails += 1
                print(f"FAIL {r['model']} {r['member']} {r['dem']['combo']} {p['key']}: {got} vs {w}")
    top = max(v[1] for v in want.values())
    if abs(top - r["ratio"]) > 1e-9 * max(1, top):
        fails += 1
        print(f"FAIL {r['model']} {r['member']} governing ratio {r['ratio']} vs {top}")

print(f"{len(rows)} member-combination checks recalculated, worst relative difference {worst:.2e}")
print("ALL PASS" if not fails else f"{fails} FAILED")
sys.exit(1 if fails else 0)
