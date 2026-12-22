# v3.31.0: independent check of the plumbing estimators (lib/calc/plumbing.ts). Reads scripts/plumbing-dump.ts on stdin.
# Re-types UPC Table 702.1 (DFU, trap sizes), Table 703.2 (horizontal / vertical DFU, WC limits), Table 1002.2 (trap arms),
# Table 610.3 (WSFU) and Table 610.4 (3/4 in. meter, 30-45 and 46-60 psi, feet) in inches, psi and feet, then works every
# size, check, pipe count and fitting count again. The tables are typed separately on purpose: change both.
import json, math, sys

DFU = {"wc": (3, 3), "lav": (1, 1.25), "shower": (2, 2), "tub": (2, 1.5), "sink": (2, 1.5), "washer": (3, 2), "fd": (2, 2), "ltub": (2, 1.5)}
MM = {1.25: 32, 1.5: 40, 2: 50, 3: 75, 4: 100, 6: 150}
H = {1.25: 1, 1.5: 1, 2: 8, 3: 35, 4: 216, 6: 720}   # horizontal, 1/4 in per ft
V = {1.25: 1, 1.5: 2, 2: 16, 3: 48, 4: 256, 6: 1380}
ARM_FT = {1.25: 2.5, 1.5: 3.5, 2: 5, 3: 6, 4: 10, 6: 10}
SIZES = sorted(H)

def h_size(dfu, wc, slope, mn):
    for s in SIZES:
        cap = math.floor(H[s] * 0.8) if slope == 1 else H[s]
        if s >= mn and dfu <= cap and (wc == 0 or (s > 2 and (s >= 4 or wc <= 3))) and (slope == 2 or s >= 4):
            return s
def v_size(dfu, wc, mn):
    for s in SIZES:
        if s >= mn and dfu <= V[s] and (wc == 0 or (s > 2 and (s >= 4 or wc <= 4))):
            return s

fails = 0
def bad(msg):
    global fails; fails += 1
    if fails <= 25: print("FAIL", msg)
def mat(out, key): return next((m["qty"] for m in out["materials"] if m["key"] == key), 0)
def res(out, label): return next((r["value"] for r in out["results"] if r["label"] == label), None)
def ins(s): return f"{MM[s]} mm"

d = json.load(sys.stdin)
n_ok = n_err = 0
for o in d["san"]:
    v = o["v"]; up = v["nUp"] > 0
    fl = {}
    for p in "gu":
        c = {k: int(v[f"{p}_{k}"]) for k in DFU}
        fl[p] = dict(c=c, dfu=sum(c[k] * DFU[k][0] for k in c), wc=c["wc"], n=sum(c.values()), trap=max([DFU[k][1] for k in c if c[k]] or [1.25]))
    G, U = fl["g"], fl["u"]; up = up and U["n"] > 0
    if G["n"] + (U["n"] if up else 0) == 0:
        if "problem" not in o: bad(f"no fixtures but no error {v}")
        n_err += 1; continue
    bg = h_size(G["dfu"], G["wc"], 2, G["trap"]) if G["n"] else None
    bu = h_size(U["dfu"], U["wc"], 2, U["trap"]) if up else None
    st = v_size(U["dfu"], U["wc"], bu or 1.25) if up and bu else None
    tot, twc = G["dfu"] + (U["dfu"] if up else 0), G["wc"] + (U["wc"] if up else 0)
    slope = int(v["slope"])
    dr = h_size(tot, twc, slope, max(bg or 1.25, st or 1.25))
    if not dr or (G["n"] and not bg) or (up and (not bu or not st)):
        if "problem" not in o: bad(f"beyond table but TS sized it {v}")
        n_err += 1; continue
    if "problem" in o: bad(f"TS refused {o['problem']} {v}"); continue
    n_ok += 1
    if res(o, "Fixture units") != tot: bad(f"DFU {res(o,'Fixture units')} vs {tot}")
    if res(o, "Building drain") is None or not str(res(o, "Building drain")).startswith(ins(dr)): bad(f"drain {res(o,'Building drain')} vs {ins(dr)} {v}")
    if (st and not str(res(o, "Soil stack")).startswith(ins(st))) or (not st and res(o, "Soil stack") is not None): bad(f"stack {res(o,'Soil stack')} vs {st}")
    if bg and not str(res(o, "Ground floor branch")).startswith(ins(bg)): bad("ground branch")
    if bu and not str(res(o, "Upper floor branch")).startswith(ins(bu)): bad("upper branch")
    if abs(res(o, "Fall of the building drain") - round(v["drain"] * slope / 100 + 1e-9, 2)) > 1e-9: bad("fall")
    # trap arms (Table 1002.2 in feet; the water closet 6 ft)
    arm_ft = v["arm"] / 0.3048
    used = [k for k in DFU if G["c"][k] + (U["c"][k] if up else 0)]
    arm_ok = all(arm_ft <= (6 if k == "wc" else ARM_FT[DFU[k][1]]) + 0.01 for k in used)
    if dict(o["checks"])["Trap arm length"] != arm_ok: bad(f"arm check {v['arm']} {used}")
    # pipe pieces by size
    L = {}
    def add(s, x): L[s] = L.get(s, 0) + x
    for k in used: add(DFU[k][1], (G["c"][k] + (U["c"][k] if up else 0)) * v["arm"])
    if bg: add(bg, v["brG"])
    if bu: add(bu, v["brU"])
    if st: add(st, v["nUp"] * v["storeyH"] + 1)
    add(dr, v["drain"])
    for s, x in L.items():
        want = math.ceil(x * (1 + v["waste"] / 100) / v["stock"] - 1e-9) if x > 0 else 0
        if mat(o, f"pvc-s1000-{MM[s]}-{v['stock']}m") != want: bad(f"pipe {MM[s]} {mat(o, f'pvc-s1000-{MM[s]}-{v['stock']}m')} vs {want}")
    # fittings
    wye = {}
    if G["n"]: wye[bg] = wye.get(bg, 0) + G["n"]
    if up: wye[bu] = wye.get(bu, 0) + U["n"]
    wye[dr] = wye.get(dr, 0) + (1 if G["n"] else 0) + (1 if up else 0)
    for s, q in wye.items():
        if mat(o, f"pvc-wye-{MM[s]}") != q: bad(f"wye {MM[s]} {mat(o, f'pvc-wye-{MM[s]}')} vs {q}")
    traps = {}
    for k in used:
        if k in ("wc", "fd"): continue
        traps[DFU[k][1]] = traps.get(DFU[k][1], 0) + G["c"][k] + (U["c"][k] if up else 0)
    for s, q in traps.items():
        if mat(o, f"ptrap-{MM[s]}") != q: bad("p-trap")
    if mat(o, f"cleanout-{MM[dr]}") != 1 + (1 if up else 0) + math.floor(v["drain"] / 15): bad("cleanouts")

WSFU = {"wc": 2.5, "lav": 1.0, "shower": 2.0, "tub": 4.0, "sink": 1.5, "washer": 4.0, "lsink": 1.5}
COLS_FT = [40, 60, 80, 100, 150, 200]
T = {"46-60": {0.5: [7, 7, 6, 5, 4, 3], 0.75: [20, 20, 19, 17, 14, 11], 1.0: [39, 39, 36, 33, 28, 23], 1.25: [39] * 6},
     "30-45": {0.5: [6, 5, 4, 3, 2, 1], 0.75: [16, 16, 14, 12, 9, 6], 1.0: [29, 25, 23, 21, 17, 15], 1.25: [36, 33, 31, 28, 24, 23]}}
WIN = {0.5: "½″", 0.75: "¾″", 1.0: "1″", 1.25: "1¼″", 1.5: "1½″"}
OD = {0.5: 20, 0.75: 25, 1.0: 32, 1.25: 40, 1.5: 50}
w_ok = w_err = 0
for o in d["ws"]:
    v = o["v"]; c = {k: int(v[k]) for k in list(WSFU) + ["hb"]}
    if sum(c.values()) == 0:
        if "problem" not in o: bad("ws: no fixtures"); 
        w_err += 1; continue
    run_ft = v["run"] / 0.3048
    col = next((i for i, f in enumerate(COLS_FT) if f >= run_ft - 0.01), None)
    if col is None:
        if "problem" not in o: bad(f"ws: run {v['run']} beyond 200 ft but sized")
        w_err += 1; continue
    if "problem" in o: bad(f"ws refused {o['problem']}"); continue
    w_ok += 1
    w = sum(c[k] * WSFU[k] for k in WSFU) + (2.5 + c["hb"] - 1 if c["hb"] else 0); w = round(w, 1)
    psi = (v["kPa"] - 9.81 * v["rise"]) / 6.894757
    rng = "46-60" if psi >= 46 - 0.03 else "30-45" if psi >= 30 - 0.03 else None   # 317 / 207 kPa
    use = rng or "30-45"
    def size(load, mn=0.5):
        return next((s for s in [0.5, 0.75, 1.0, 1.25, 1.5] if s >= mn and load <= T[use][min(s, 1.25)][col] + 1e-9), None)
    sup, mn = size(w, 0.75), size(w)
    if res(o, "Fixture units") != w: bad(f"WSFU {res(o,'Fixture units')} vs {w}")
    if res(o, "Building supply") != WIN[sup or 1.25]: bad(f"supply {res(o,'Building supply')} vs {sup} {v}")
    if res(o, "Distribution main") != WIN[mn or 1.25]: bad(f"main {res(o,'Distribution main')} vs {mn}")
    ch = dict(o["checks"])
    p_kpa = v["kPa"] - 9.81 * v["rise"]
    if ch["Pressure in the table"] != (rng is not None and p_kpa <= 552): bad(f"pressure check {p_kpa}")
    if ch["¾″ meter"] != (w <= T[use][1.25][col]): bad("meter check")
    L = {}
    def add(s, x): L[s] = L.get(s, 0) + x
    add(sup or 1.25, v["bsup"]); add(mn or 1.25, v["main"])
    for k in WSFU:
        if c[k]: add(size(WSFU[k]) or 0.75, c[k] * v["branch"])
    if c["hb"]: add(size(2.5) or 0.75, c["hb"] * v["branch"])
    for s, x in L.items():
        want = math.ceil(x * (1 + v["waste"] / 100) / v["stock"] - 1e-9) if x > 0 else 0
        if mat(o, f"ppr-pn20-{OD[s]}-{v['stock']}m") != want: bad(f"PPR {OD[s]} {mat(o, f'ppr-pn20-{OD[s]}-{v['stock']}m')} vs {want} {v}")

print(f"sanitary: {n_ok} sized, {n_err} refused; water: {w_ok} sized, {w_err} refused; {fails} mismatches")
print("ALL PASS" if fails == 0 and n_ok > 1000 and w_ok > 1000 else "FAILED")
