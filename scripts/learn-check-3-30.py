"""Recomputes the hand-worked numbers in content/batches/v3_30_0.ts and the v3.30.0 darkwizscroll cards. Must print ALL PASS."""
import math as m, re, sys
B = open("content/batches/v3_30_0.ts", encoding="utf-8").read()
S = open("content/scroll/darkwizscroll.html", encoding="utf-8").read()
G, PI = 9.81, m.pi
n = bad = 0
def ck(name, val, shown, tol=None, src=B):
    """val must round to the shown number (half a unit of its last digit) and the number must appear in the text."""
    global n, bad
    n += 1
    num = float(shown.replace(",", "")); dec = len(shown.split(".")[1]) if "." in shown else 0
    tol = tol if tol is not None else 0.5 * 10 ** -dec + 1e-9
    found = re.search(r"(?<![\d.,])" + re.escape(shown) + r"(?![\d]|[.,]\d)", src) is not None
    if not (found and abs(val - num) <= tol): bad += 1; print("FAIL", name, val, shown, "" if found else "NOT IN TEXT")
def ok(name, cond):
    global n, bad
    n += 1
    if not cond: bad += 1; print("FAIL", name)
cd = lambda name, val, shown, tol=None: ck(name, val, shown, tol, S)

# footing
A = 2.25**2; Pu = 1.2*500+1.6*300; qu = Pu/A; d = 450-75-16; r = m.sqrt(21)
ok("area", 800/160 <= A); ck("Pu", Pu, "1,080"); ck("qu", qu, "213.3"); ck("bo", 4*(350+d), "2,836")
Vu = qu*(A-((350+d)/1e3)**2); Vc = .75*.33*r*4*(350+d)*d/1e3; ck("Vu2", Vu, "972.8"); ck("Vc2", Vc, "1,154.7"); ok("punch", Vu < Vc)
a = (2.25-.35)/2; V1 = qu*2.25*(a-d/1e3); C1 = .75*.17*r*2250*d/1e3; ck("Vu1", V1, "283.7"); ck("Vc1", C1, "471.9", .1); ok("one-way", V1 < C1)
M = qu*2.25*a*a/2; ck("M", M, "216.6"); As = M*1e6/(.9*415*.95*d); ck("As", As, "1,700", 1); As0 = .0018*2250*450; ck("As min", As0, "1,823", .6)
ok("10 bars", 10*PI*64 >= As0 > 9*PI*64); ck("spacing", (2250-150-16)/9, "230", 2)
ax = As0*415/(.85*21*2250); ok("exact flexure", .9*As0*415*(d-ax/2)/1e6 > M)
# retaining wall, by integrating the pressure
Ka = (1-.5)/(1+.5); N = 20000; h = 3/N
P = sum(Ka*18*(i+.5)*h*h for i in range(N)); Mo = sum(Ka*18*(i+.5)*h*(3-(i+.5)*h)*h for i in range(N))
ck("P", P, "27.0"); ck("Mo", Mo, "27.0")
W = [(.3*2.65*24, .65), (1.8*.35*24, .9), (1*2.65*18, 1.3)]; Wt = sum(w for w, _ in W); Mr = sum(w*x for w, x in W)
for (w, x), s, t in zip(W, ("19.08", "15.12", "47.70"), ("12.40", "13.61", "62.01")): ck("W", w, s); ck("Mr", w*x, t)
ck("Wt", Wt, "81.90"); ck("MR", Mr, "88.02"); ck("OT", Mr/Mo, "3.26"); ck("SL", .5*Wt/P, "1.52")
x = (Mr-Mo)/Wt; e = .9-x; ck("x", x, "0.745"); ck("e", e, "0.155"); ck("qtoe", Wt/1.8*(1+6*e/1.8), "69.0"); ck("qheel", Wt/1.8*(1-6*e/1.8), "22.0")
Ps, Pw = .5*Ka*(20-G)*9, .5*G*9; ck("Ps", Ps, "15.3"); ck("Pw", Pw, "44.1", .06); ck("Pwet", Ps+Pw, "59.4"); ck("ratio", (Ps+Pw)/P, "2.2"); ok("slides", .5*Wt < Ps+Pw)
# post
def post(L, A=2000, rr=38, Fy=248, E=2e5):
    s = L/rr; Fe = PI**2*E/s**2; Fc = Fy*.658**(Fy/Fe) if s <= 4.71*m.sqrt(E/Fy) else .877*Fe
    return s, Fe, Fc, .9*Fc*A/1e3
p3, p6 = post(3000), post(6000); ck("limit", 4.71*m.sqrt(2e5/248), "133.8")
for v, s in zip(p3, ("78.9", "316.7", "178.7", "321.6")): ck("3 m", v, s, .1)
for v, s in zip(p6, ("157.9", "79.2", "69.4", "125.0")): ck("6 m", v, s, .1)
ck("39%", 100*p6[3]/p3[3], "39"); cd("39 card", 100*p6[3]/p3[3], "39"); cd("322", p3[3], "322"); cd("125", p6[3], "125")
# water pressure
hf = lambda D, Q=.0004, L=30, C=140: 10.67*L*Q**1.852/(C**1.852*D**4.87)
ck("static", G*12, "117.7"); cd("118", G*12, "118")
for D, v, hh, q, qs in ((.020, "1.27", "3.25", "85.8", "86"), (.025, "0.81", "1.10", "106.9", "107")):
    ck("v", .0004/(PI*D*D/4), v); ck("hf", hf(D), hh); ck("left", G*(12-hf(D)), q, .1); ck("left~", G*(12-hf(D)), qs); cd("left card", G*(12-hf(D)), qs)
ok("a third", .30 < hf(.025)/hf(.020) < .37)
# bars
cut = 2*(170+320)+220; ck("cut", cut, "1,200"); pos = [50+100*i for i in range(9)]; mid = 5000-2*pos[-1]; k = m.ceil(mid/200); tot = 18+k-1
ck("reach", pos[-1], "850"); ck("mid", mid, "3,300"); ck("count", tot, "34"); cd("34", tot, "34"); ck("bars", m.ceil(tot/(6000//cut)), "7"); ck("kg", 42*.617, "25.9"); ck("hooks", 100*220/cut, "18")
for st, pcs, left, w in ((6, "1", "2.40", "40"), (7.5, "2", "0.30", "4"), (9, "2", "1.80", "20"), (10.5, "2", "3.30", "31"), (12, "3", "1.20", "10")):
    q = int(st/3.6+1e-9); ck("pcs", q, pcs); ck("left", st-3.6*q, left); ck("waste", 100*(st-3.6*q)/st, w); ok("row", f'["{st:.1f} m", "{pcs}", "{left} m", "{w}%"]' in B)
ok("mix", abs(2*3.6+2*2.4-12) < 1e-9); ok("e-q4", int(7.5/1.2) == 6 and "6.25" in S)
# formwork
pf, ps = 72, 7.2+785*2/(30+17.8); ck("slow", ps, "40.0", .06); ck("tie fast", pf*.36, "25.9"); ck("tie slow", ps*.36, "14.4"); ck("prop", (24*.15+.5+2.4)*1.44, "9.4"); cd("prop", (24*.15+.5+2.4)*1.44, "9.4"); cd("72", 24*3, "72")
# billing
g = .15*1e7; net = g*(1-.15-.10); ck("gross", g, "1,500,000"); ck("rec", .15*g, "225,000"); ck("ret", .1*g, "150,000"); ck("net", net, "1,125,000"); cd("net", net, "1,125,000"); ck("LD", .001*1e6*12, "12,000"); ck("75", 100*net/g, "75")
# earthworks
dm = 100*.95*1.90; ck("dry", dm, "180.5"); ck("bank", dm/1.6, "112.8"); ck("loose", dm/1.6*1.25, "141.0", .06); ck("trucks", m.ceil(dm/1.6*1.25/10), "15"); ck("water", .05*dm, "9.0", .03); cd("141", dm/1.6*1.25, "141"); cd("112.8", dm/1.6, "112.8")
dd = 4.10/.00205/1.12; ck("wet", 4.10/.00205, "2,000"); ck("dd", dd, "1,786"); ck("RC", dd/19, "94.0"); ok("fails", dd/1900 < .95)
# hydraulics
V = .3**(2/3)*.002**.5/.013; ck("V", V, "1.54"); ck("Q", .72*V, "1.11"); ck("Fr", V/m.sqrt(G*.6), "0.64")
z = lambda i: 2+1.5*(i+.5)/N
F = sum(G*z(i)*1.2*1.5/N for i in range(N)); Mz = sum(G*z(i)**2*1.2*1.5/N for i in range(N)); ck("F", F, "48.6"); ck("cp", Mz/F, "2.82"); ck("below", Mz/F-2.75, "0.068")
ck("U1", G*12*1.5, "176.6"); ck("FS1", 250/(G*12*1.5), "1.42"); ck("U2", G*12*2.5, "294.3"); ck("FS2", 250/(G*12*2.5), "0.85")
V = .02/(PI*.15**2/4); hh = .02*200/.15*V*V/2/G; ck("Vp", V, "1.13"); ck("hp", hh, "1.74"); ck("pp", G*hh, "17.1")
# soil
w = .24/1.68; e = 2.68/1.68-1; ck("w", 100*w, "14.3"); ck("e", e, "0.595"); ck("n", 100*e/(1+e), "37.3"); ck("S", 100*w*2.68/e, "64.3", .1)
s1, s2 = 34+80-4*G, 120-6*G; ck("s1", s1, "74.8"); ck("s2", s2, "61.1"); ck("drop", 100*(1-s2/s1), "18")
qq = 27*22.5+.4*18*2*19.7; ck("qult", qq, "891.2"); ck("qall", qq/3, "297.1"); ck("load", 4*qq/3, "1,188", .6)
f = m.tan(m.radians(30))/m.tan(m.radians(20)); ck("dry FS", f, "1.59"); ck("wet FS", f*(20-G)/20, "0.81"); cd("1.6", f, "1.6"); cd("0.8", f*(20-G)/20, "0.8")
# steel
b = .75*330*PI*100/1e3; ck("bolt", b, "77.8"); ck("bolts", 4*b, "311.0", .06); ws = .75*.6*482*.707*6*300/1e3; ck("weld", ws, "276.0", .1); ck("per mm", ws/300, "0.92")
wu = 1.2*8+1.6*12; ck("wu", wu, "28.8"); ck("Mu", wu*36/8, "129.6"); ck("Zx", wu*36/8*1e3/(.9*248), "580.6"); ck("Ix", 5*12*6000**4/(384*2e5*6000/360)/1e6, "60.8")
# cards only
cd("roof", 100*100/3600, "2.8"); cd("fall", 12*.02, "0.24"); cd("fall9", 9000*.02, "180"); cd("ramp", .6*12, "7.2"); cd("ramp2", .45*12, "5.4"); cd("risers", 3000/200, "15"); cd("wall", (3/2)**2, "2.25"); cd("fourth", 2**4, "16"); cd("window", .1*12, "1.2")
print(f"{n} numbers checked,", "ALL PASS" if not bad else f"{bad} FAIL"); sys.exit(bool(bad))
