"""v2.21.0 (SA-08): independent Python recalculation of the steel checks for the two test frames.
Run after scripts/sa-steel-check.ts (it writes /tmp/sa-steel.json). Rebuilds the section properties from d, bf, tw, tf,
for tubes and pipes from B or D and t, integrates N, V, M along each member (Gauss quadrature) from the end forces and loads, and redoes AISC 360-10 D2, E3/E7, F2/F3/F7/F8, G2/G5/G6 and H1
with B1 for every member and every LRFD combination. Prints ALL PASS when every ratio agrees to 1e-6.
v3.4.0 (SE audit): NSCP 2015 Chapter 5 numbering (504-508, AISC 360-05); tubes and pipes come in with the design wall
0.93 t (checked here against tnom); Cb <= 3.0 (506.1-1); a slender tube flange uses Seff (506.7-3/-4, worked here by
summing plates); forces are from the Direct Analysis Method, so K = 1 in plane and Pe1 = pi^2 (0.8 tau_b E I)/L^2."""
import json, math, sys

E = 200000.0
data = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "/tmp/sa-steel.json"))

def props(d, bf, tw, tf):
    h = d - 2 * tf; A = 2 * bf * tf + h * tw
    Ix = (bf * d**3 - (bf - tw) * h**3) / 12; Iy = (2 * tf * bf**3 + h * tw**3) / 12
    Sx = 2 * Ix / d; Zx = bf * tf * (d - tf) + tw * h * h / 4; ho = d - tf
    J = (2 * bf * tf**3 + ho * tw**3) / 3; Cw = Iy * ho * ho / 4; rts = math.sqrt(math.sqrt(Iy * Cw) / Sx)
    return dict(h=h, A=A, Ix=Ix, Iy=Iy, Sx=Sx, Zx=Zx, ho=ho, J=J, rts=rts, rx=math.sqrt(Ix / A), ry=math.sqrt(Iy / A))

def tube(p):
    assert abs(p["t"] - 0.93 * p["tnom"]) < 1e-12, "design wall must be 0.93 tnom (NSCP 503.1)"
    if p["kind"] == "SHS":
        B, t = p["B"], p["t"]; b = B - 2 * t; A = B * B - b * b; I = (B**4 - b**4) / 12
        return dict(A=A, Ix=I, Iy=I, Sx=I / (B / 2), Zx=(B**3 - b**3) / 4, rx=math.sqrt(I / A), ry=math.sqrt(I / A))
    D, t = p["D"], p["t"]; d = D - 2 * t; A = math.pi / 4 * (D * D - d * d); I = math.pi / 64 * (D**4 - d**4)
    return dict(A=A, Ix=I, Iy=I, Sx=I / (D / 2), Zx=(D**3 - d**3) / 6, rx=math.sqrt(I / A), ry=math.sqrt(I / A))

def forces(dem, x):
    """N (tension +), V, M (sagging +) at x by direct statics from end a."""
    end, loads = dem["end"], dem["loads"]
    Fx, Fy, M = end[0], end[1], -end[2] + end[1] * x
    for l in loads:
        if l["point"]:
            if l["s"] <= x: Fx += l["qx1"]; Fy += l["qy1"]; M += l["qy1"] * (x - l["s"])
            continue
        if x <= l["s"]: continue
        a, b = l["s"], min(x, l["e"])
        for g, w in ((-math.sqrt(0.6), 5 / 9), (0.0, 8 / 9), (math.sqrt(0.6), 5 / 9)):  # 3-point Gauss: exact for these polynomials
            tm = (a + b) / 2 + g * (b - a) / 2; dt = w * (b - a) / 2
            f = (tm - l["s"]) / (l["e"] - l["s"])
            qx = l["qx1"] + (l["qx2"] - l["qx1"]) * f; qy = l["qy1"] + (l["qy2"] - l["qy1"]) * f
            Fx += qx * dt; Fy += qy * dt; M += qy * dt * (x - tm)
    return -Fx, Fy, M

def seff(B, t, Fy):
    """506.7-4 effective width and Seff by summing the four plates of the box (square corners)."""
    rt = math.sqrt(E / Fy); b = B - 3 * t; l = b / t
    be = min(b, 1.92 * t * rt * (1 - 0.38 / l * rt))
    pl = [(B * t, -(B - t) / 2, B * t**3 / 12), (2 * t * (B - 2 * t), 0.0, 2 * t * (B - 2 * t) ** 3 / 12),
          ((B - (b - be)) * t, (B - t) / 2, (B - (b - be)) * t**3 / 12)]
    A = sum(q[0] for q in pl); y = sum(q[0] * q[1] for q in pl) / A
    I = sum(q[2] + q[0] * (q[1] - y) ** 2 for q in pl)
    return I / max(B / 2 - y, B / 2 + y)

def check(p, s, ln, dem, tau):
    Fy, Fu = p["Fy"], p["Fu"]; L = dem["L"]; rt = math.sqrt(E / Fy)
    xs = [L * i / 200 for i in range(201)]
    st = [forces(dem, x) for x in xs]
    Nt = max(0, max(q[0] for q in st)); Nc = max(0, -min(q[0] for q in st))
    Ms = [abs(q[2]) for q in st]
    for i in range(1, len(xs)):  # moment peaks between grid points, where V = dM/dx changes sign
        if st[i - 1][1] * st[i][1] < 0:
            lo, hi = xs[i - 1], xs[i]
            for _ in range(80):
                mid = (lo + hi) / 2
                if forces(dem, mid)[1] * st[i - 1][1] > 0: lo = mid
                else: hi = mid
            Ms.append(abs(forces(dem, (lo + hi) / 2)[2]))
    Mabs = max(Ms); V = max(abs(q[1]) for q in st)
    Ma, Mb = st[0][2], st[-1][2]
    MA, MB, MC = (abs(forces(dem, L * k / 4)[2]) for k in (1, 2, 3))
    A = s["A"]
    phiPt = min(0.9 * Fy * A, 0.75 * Fu * 0.85 * A)
    # compression with Q
    sl = max(1.0 * L / s["rx"], ln["Ly"] / s["ry"]); Fe = math.pi**2 * E / sl**2
    fcr = lambda Q: Q * 0.658 ** (Q * Fy / Fe) * Fy if Q * Fy / Fe <= 2.25 else 0.877 * Fe
    Qs = Qa = 1.0
    if p["kind"] == "W":
        lf = p["bf"] / (2 * p["tf"]); lw = s["h"] / p["tw"]
        if lf > 0.56 * rt: Qs = 1.415 - 0.74 * lf / rt if lf <= 1.03 * rt else 0.69 * E / (Fy * lf * lf)
        if lw > 1.49 * rt:
            c = math.sqrt(E / fcr(1.0)); be = min(s["h"], 1.92 * p["tw"] * c * (1 - 0.34 / lw * c)); Qa = (A - (s["h"] - be) * p["tw"]) / A
    elif p["kind"] == "SHS":
        b = p["B"] - 3 * p["t"]; l = b / p["t"]
        if l > 1.4 * rt:
            c = math.sqrt(E / fcr(1.0)); be = min(b, 1.92 * p["t"] * c * (1 - 0.38 / l * c)); Qa = (A - 4 * (b - be) * p["t"]) / A
    else:
        l = p["D"] / p["t"]
        if l > 0.11 * E / Fy: Qa = 0.038 * E / (Fy * l) + 2 / 3
    phiPc = 0.9 * fcr(Qs * Qa) * A
    # flexure
    Mp = Fy * s["Zx"]
    Lb = ln["Lb"]; whole = Lb >= L - 1e-6
    Cb = min(3.0, 12.5 * Mabs / (2.5 * Mabs + 3 * MA + 4 * MB + 3 * MC)) if whole and not ln.get("cantilever") and Mabs > 1e-9 else 1.0
    if p["kind"] == "W":
        Lp = 1.76 * s["ry"] * rt; jc = s["J"] / (s["Sx"] * s["ho"])
        Lr = 1.95 * s["rts"] * E / (0.7 * Fy) * math.sqrt(jc + math.sqrt(jc * jc + 6.76 * (0.7 * Fy / E) ** 2))
        if Lb <= Lp: Mn = Mp
        elif Lb <= Lr: Mn = min(Mp, Cb * (Mp - (Mp - 0.7 * Fy * s["Sx"]) * (Lb - Lp) / (Lr - Lp)))
        else:
            r = Lb / s["rts"]; Mn = min(Mp, Cb * math.pi**2 * E / r**2 * math.sqrt(1 + 0.078 * jc * r * r) * s["Sx"])
        if lf > 0.38 * rt:
            kc = min(0.76, max(0.35, 4 / math.sqrt(lw)))
            Mn = min(Mn, Mp - (Mp - 0.7 * Fy * s["Sx"]) * (lf - 0.38 * rt) / (rt - 0.38 * rt) if lf <= rt else 0.9 * E * kc * s["Sx"] / lf**2)
    elif p["kind"] == "SHS":
        l = (p["B"] - 3 * p["t"]) / p["t"]
        Mn = Mp if l <= 1.12 * rt else min(Mp, Mp - (Mp - Fy * s["Sx"]) * (3.57 * l / rt - 4.0)) if l <= 1.4 * rt else min(Mp, Fy * seff(p["B"], p["t"], Fy))
    else:
        l = p["D"] / p["t"]
        Mn = Mp if l <= 0.07 * E / Fy else (0.021 * E / l + Fy) * s["Sx"] if l <= 0.31 * E / Fy else 0.33 * E / l * s["Sx"]
    phiMn = 0.9 * Mn
    # shear G2, G5, G6
    def cvf(hr):
        a = math.sqrt(5 * E / Fy)
        return 1 if hr <= 1.1 * a else 1.1 * a / hr if hr <= 1.37 * a else 1.51 * 5 * E / (hr * hr * Fy)
    if p["kind"] == "W":
        lw = s["h"] / p["tw"]; Aw = p["d"] * p["tw"]
        phiVn = 0.6 * Fy * Aw if lw <= 2.24 * rt else 0.9 * 0.6 * Fy * Aw * cvf(lw)
    elif p["kind"] == "SHS":
        h = p["B"] - 3 * p["t"]; phiVn = 0.9 * 0.6 * Fy * 2 * h * p["t"] * cvf(h / p["t"])
    else:
        l = p["D"] / p["t"]; Fc = min(0.6 * Fy, max(1.6 * E / (math.sqrt(L / p["D"]) * l**1.25), 0.78 * E / l**1.5)); phiVn = 0.9 * Fc * A / 2
    # combined
    inter = 0.0
    if Nc > 0:
        Pe1 = math.pi**2 * 0.8 * tau * E * s["Ix"] / L ** 2
        M1, M2 = (Ma, Mb) if abs(Ma) <= abs(Mb) else (Mb, Ma)
        transverse = any(abs(l["qy1"]) > 1e-12 or abs(l["qy2"]) > 1e-12 for l in dem["loads"])
        Cm = 1.0 if transverse or abs(M2) < 1e-9 else 0.6 - 0.4 * (1 if M1 * M2 < 0 else -1) * abs(M1 / M2)
        B1 = math.inf if Nc >= Pe1 else max(1.0, Cm / (1 - Nc / Pe1))
        pr = Nc / phiPc; Mr = B1 * Mabs
        inter = max(inter, pr + 8 / 9 * Mr / phiMn if pr >= 0.2 else pr / 2 + Mr / phiMn)
    if Nt > 0:
        pr = Nt / phiPt
        inter = max(inter, pr + 8 / 9 * Mabs / phiMn if pr >= 0.2 else pr / 2 + Mabs / phiMn)
    return max(Nt / phiPt, Nc / phiPc, Mabs / phiMn, V / phiVn, inter)

worst, n = 0.0, 0
for m in data:
    p = m["p"]; s = props(p["d"], p["bf"], p["tw"], p["tf"]) if p["kind"] == "W" else tube(p)
    for c in m["all"]:
        r = check(p, s, m["len"], c["demand"], c["tau"]); worst = max(worst, abs(r - c["ratio"]) / max(c["ratio"], 1e-9)); n += 1
    best = max(m["all"], key=lambda c: c["ratio"])
    print(f"{m['model']}: {m['id']} {p['name']}: governing {best['combo']} ratio {best['ratio']:.4f}")
print(f"{n} member-combination checks recalculated, worst relative difference {worst:.2e}")
try:
    for u in json.load(open("/tmp/sa-steel-unit.json")):
        want = 0.9 * u["Fy"] * seff(u["B"], u["t"], u["Fy"]); d = abs(u["phiMn"] - want) / want; worst = max(worst, d); n += 1
        print(f"slender tube {u['B']}x{u['t']}: phiMn {u['phiMn']/1e6:.3f} kN.m vs {want/1e6:.3f} by plates ({d:.1e})")
except FileNotFoundError:
    print("FAIL: /tmp/sa-steel-unit.json missing"); worst = 1
print("ALL PASS" if worst < 1e-6 else "FAIL")
sys.exit(0 if worst < 1e-6 else 1)
