# v2.23.0 (SA-10): independent recalculation of the RC column checks written by scripts/sa-col-check.ts to /tmp/sa-col.json.
# Run: npx tsx scripts/sa-col-check.ts && python3 scripts/sa-col-check.py   (must print ALL PASS)
# A fibre model, not the closed form of lib/sa/rccol.ts: the concrete block is cut into thin strips, each bar is a point,
# and the P-M ratio is found by its own search on the φ diagram. NSCP 2015 Vol. 1: εcu 0.003, Whitney block, β1,
# φ 0.65 to 0.90 by εt, φPn,max = 0.65 × 0.80 Po, δns with (EI)eff = 0.4 Ec Ig/(1 + βdns) (406.6.4.4.4a) and M2,min = Pu(15 + 0.03h).
import json, math, sys

FY, ES, COVER, STRIPS = 415.0, 200000.0, 40.0, 20000


def b1(fc):
    return 0.85 if fc <= 28 else max(0.65, 0.85 - 0.05 * (fc - 28) / 7)


def phi_of(et):
    ey = FY / ES
    return 0.9 if et >= 0.005 else 0.65 if et <= ey else 0.65 + 0.25 * (et - ey) / (0.005 - ey)


def bars_of(sec, x):
    h, ab = sec["h"], math.pi * x["db"] ** 2 / 4
    dp = COVER + x["ds"] + x["db"] / 2
    out = [(dp, x["nf"] * ab), (h - dp, x["nf"] * ab)]
    for i in range(1, x["ns"] + 1):
        out.append((dp + i * (h - 2 * dp) / (x["ns"] + 1), 2 * ab))
    return out


def point(sec, x, c):
    b, h, fc = sec["b"], sec["h"], sec["fc"]
    a = min(b1(fc) * c, h)
    P = M = 0.0
    dy = h / STRIPS
    for i in range(STRIPS):  # concrete strips, each clipped to the depth a of the block
        y0, y1 = i * dy, min((i + 1) * dy, a)
        if y1 <= y0:
            break
        w = y1 - y0
        P += 0.85 * fc * b * w
        M += 0.85 * fc * b * w * (h / 2 - (y0 + y1) / 2)
    bars = bars_of(sec, x)
    for y, A in bars:
        eps = 0.003 * (c - y) / c
        f = max(-FY, min(FY, ES * eps)) - (0.85 * fc if y < a else 0.0)
        P += A * f
        M += A * f * (h / 2 - y)
    dt = max(y for y, _ in bars)
    ph = phi_of(0.003 * (dt - c) / c)
    return P, M, ph


def ratio(sec, x, Mu, Pu):
    Ast = sum(A for _, A in bars_of(sec, x))
    Po = 0.85 * sec["fc"] * (sec["b"] * sec["h"] - Ast) + FY * Ast
    pmax = 0.65 * 0.8 * Po
    if Mu <= 0 and Pu == 0:
        return 0.0
    th = math.atan2(Mu, Pu)
    lo, hi = 1e-9 * sec["h"], 1e3 * sec["h"]
    for _ in range(80):
        m = math.sqrt(lo * hi)
        P, M, _ = point(sec, x, m)
        if math.atan2(M, P) > th:
            lo = m
        else:
            hi = m
    P, M, ph = point(sec, x, math.sqrt(lo * hi))
    r = math.hypot(ph * M, ph * P)
    if Pu > 0:
        r = min(r, pmax * math.hypot(Mu, Pu) / Pu)
    return math.hypot(Mu, Pu) / r


def magnified(sec, d, kLu):
    Ec = 4700 * math.sqrt(sec["fc"])
    bd = min(1.0, max(0.0, d.get("bdns", 0.6)))
    Pc = math.pi ** 2 * 0.4 / (1 + bd) * Ec * sec["b"] * sec["h"] ** 3 / 12 / kLu ** 2
    M2, M1 = max(abs(d["Ma"]), abs(d["Mb"])), min(abs(d["Ma"]), abs(d["Mb"]))
    single = d["Ma"] * d["Mb"] >= 0
    r = (-1 if single else 1) * M1 / M2 if M2 > 0 else -1
    Cm = 1.0 if d["transverse"] else 0.6 - 0.4 * r
    den = 1 - d["Pu"] / (0.75 * Pc)
    dns = math.inf if den <= 0 else max(1.0, Cm / den)
    return max(dns * max(M2, d["Pu"] * (15 + 0.03 * sec["h"])), d["Mmax"]), dns


data = json.load(open("/tmp/sa-col.json"))
fails, worst_pt, worst_r = 0, 0.0, 0.0
for p in data["points"]:
    P, M, ph = point(p["sec"], p["bars"], p["c"])
    e = max(abs(P - p["Pn"]) / max(abs(p["Pn"]), 1e3), abs(M - p["Mn"]) / max(abs(p["Mn"]), 1e6), abs(ph - p["phi"]))
    worst_pt = max(worst_pt, e)
    if e > 1e-4:
        fails += 1
        print(f"FAIL point {p['sec']['key']} c = {p['c']}: Pn {P} vs {p['Pn']}, Mn {M} vs {p['Mn']}")
for r in data["checks"]:
    d = r["dem"]
    Mc, dns = magnified(r["sec"], d, r["kLu"])
    if not (math.isinf(dns) and r["dns"] is None) and abs(Mc - r["Mc"]) > 1e-9 * max(Mc, 1):
        fails += 1
        print(f"FAIL {r['model']} {r['member']} {d['combo']}: Mc {Mc} vs {r['Mc']}")
    P = d["Pu"] if d["Pu"] > 0 else -d["Pt"]
    got = next(p["ratio"] for p in r["parts"] if p["key"] == "pm")
    if got is None:  # JSON null = infinite: Pu above 0.75 Pc, the column buckles
        if not math.isinf(dns):
            fails += 1
            print(f"FAIL {r['model']} {r['member']} {d['combo']}: infinite ratio but δns = {dns}")
        continue
    want = ratio(r["sec"], r["bars"], Mc, P)
    e = abs(got - want) / max(want, 1e-9)
    worst_r = max(worst_r, e)
    if e > 5e-4:
        fails += 1
        print(f"FAIL {r['model']} {r['member']} {d['combo']}: P-M ratio {got} vs {want}")
print(f"{len(data['points'])} curve points by fibres, worst difference {worst_pt:.1e}; {len(data['checks'])} column checks, worst P-M ratio difference {worst_r:.1e}")
print("ALL PASS" if not fails else f"{fails} FAILED")
sys.exit(1 if fails else 0)
