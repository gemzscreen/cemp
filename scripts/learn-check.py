"""Recomputes the hand-worked numbers in content/batches/v3_27_0.ts from first principles. Must print ALL PASS."""
import math as m, re, itertools, sys
src = open("content/batches/v3_27_0.ts", encoding="utf-8").read()
n = bad = 0
def ck(name, val, shown, tol):
    global n, bad
    n += 1
    in_text = shown in src
    num = float(re.sub(r"[^0-9.\-]", "", shown.split("|")[0]) or "nan") if True else 0
    ok = in_text and abs(val - num) <= tol
    if not ok: bad += 1; print("FAIL", name, val, shown, "in text" if in_text else "NOT IN TEXT")
# load takedown
D = (24*.125+1.1+1.0)*20 + .25*(.4-.125)*24*9 + .3*.3*3*24
ck("D floor", D, "123.33", .005); ck("U floor", 1.2*D+1.6*38, "208.80", .005); ck("Pu", 2*(1.2*D+1.6*38), "417.6", .05)
S = 2*(D+38); ck("service", S, "322.7", .05); ck("area", S*1.1/150, "2.37", .005); ck("side", m.sqrt(S*1.1/150), "1.54", .005)
assert 1.55**2*150 >= S*1.1
# beams by numeric integration of the load
def beam(L, xb, w, pts, dx=1e-4):
    W = w*L + sum(p for p, _ in pts); RB = (w*L*L/2 + sum(p*x for p, x in pts))/xb; RA = W-RB
    M = lambda x: RA*x - w*x*x/2 - sum(p*max(0, x-a) for p, a in pts) + RB*max(0, x-xb)
    xs = [i*L/8000 for i in range(8001)]; ms = [M(x) for x in xs]
    i = max(range(len(xs)), key=lambda k: ms[k]); return RA, RB, ms[i], xs[i], min(ms), M
RA, RB, mx, x, _, _ = beam(6, 6, 20, [(30, 2)])
ck("RA", RA, "80", 1e-9); ck("RB", RB, "70", 1e-9); ck("Mmax", mx, "122.5", .01); ck("x", x, "2.5", .002)
RA, RB, mx, x, mn, M = beam(8, 6, 15, [])
ck("RB2", RB, "80", 1e-9); ck("M+", mx, "53.3", .05); ck("x2", x, "2.67", .005); ck("M-", -mn, "30", .01); ck("inflection", 2*RA/15, "5.33", .005); assert abs(M(2*RA/15)) < 1e-9
# concrete
for t, s in ((3, "46"), (7, "70"), (14, "88")): ck(f"age {t}", 100*t/(4+.85*t), s, .6)
ck("water", 180-.04*750+.005*1050, "155.25", 1e-9); ck("gravel", 1050*.995, "1,044.75", 1e-6); ck("w/c", (180+30-5.25)/360, "0.57", .005)
# seismic (NSCP 208.5.2)
W, R = 4800, 8.5; T = .0731*12.8**.75
ck("T", T, "0.495", .0005); ck("V", .64*W/(R*T), "730.6", .6); vmax = 2.5*.44*W/R; ck("Vmax", vmax, "621.2", .05); ck("Vmin", .11*.44*W, "232.3", .05); ck("Vmin z4", .8*.4*W/R, "180.7", .05)
assert vmax < .64*W/(R*T) and vmax > .11*.44*W and T < .7
for k, s in ((4, "248.5"), (3, "186.4"), (2, "124.2"), (1, "62.1")): ck(f"F{k}", vmax*k/10, s, .06)
# crashing: brute force
best = min((4000*a+3000*b+2500*c+6000*d + 5000*((4-a)+max(6-b, 8-c)+(5-d)), (4-a)+max(6-b, 8-c)+(5-d)) for a, b, c, d in itertools.product(range(2), range(3), range(3), range(3)))
ck("best days", best[1], "14", 0); ck("saving", 17*5000-best[0], "6,000", 0)
# wall price
d = 40*12.5*1.05*18 + 4350 + 1550/10*40; ck("direct", d, "20,000", 1e-6); ck("price", d*1.18*1.12, "26,432", 1e-6); ck("per m2", d*1.18*1.12/40, "661", .5)
# truss by joint equilibrium (independent of the section cut): panel 3 m, depth 3 m
s = m.sqrt(.5); end = 60/s; L01 = end*s; L12 = L01; V1 = 40; U1L2 = (end*s - V1)/s; U12 = end*s + U1L2*s
ck("bottom", L12, "60", 1e-9); ck("top", U12, "80", 1e-9); ck("diag", U1L2, "28.3", .05)
ck("defl", 5*12*6000**4/(384*2e5*80e6), "12.7", .05)
# propped cantilever: numeric double integration for the B deflection = 0 condition
def tip(Rb, N=4000):
    h = 8/N; th = y = 0
    for i in range(N):
        x = (i+.5)*h; a = Rb*(8-x) - 10*(8-x)**2/2; y += th*h + a*h*h/2; th += a*h
    return y
Rb = -tip(0)/(tip(1)-tip(0)); ck("RB prop", Rb, "30", .01); ck("MA", 10*32-Rb*8, "80", .05); ck("M+", Rb**2/20, "45", .05)
# surveying
ck("elev", 100+1.525-2.310+1.180-.865, "99.530", 1e-9)
P = [(0, 0), (40, 10), (55, 45), (15, 50)]; ck("area", sum(P[i][0]*P[(i+1) % 4][1]-P[(i+1) % 4][0]*P[i][1] for i in range(4))/2, "1,662.5", 1e-9)
a = m.radians(18); t, l = 250*m.tan(a), 250*2*a
ck("T", t, "81.23", .005); ck("Lc", l, "157.08", .005); ck("E", 250*(1/m.cos(a)-1), "12.87", .01); ck("PC", 240-t, "158.77", .005); ck("PT", 240-t+l, "315.85", .006)
ck("SSD", .278*80*2.5+.039*6400/3.4, "129", .1)
# economy: month-by-month balance
bal = 2e6
for _ in range(60): bal = bal*1.01 - 44488.90
ck("loan", 44488.90, "44,488.90", 0); assert abs(bal) < 5, bal
ck("total", 60*44488.90, "2,669,334", .5); ck("hour", 160000/8/1200, "16.67", .005); ck("rent", 30000/1300, "23.1", .05); ck("eff", (1.01**12-1)*100, "12.68", .005); ck("D", 20*180/m.pi, "1145.916", .001)
print(f"{n} numbers checked,", "ALL PASS" if not bad else f"{bad} FAIL"); sys.exit(bool(bad))
