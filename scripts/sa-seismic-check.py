"""v2.26.0 (SA-13): independent recalculation of the NSCP 2015 Section 208 static forces that
scripts/sa-seismic-check.ts wrote to /tmp/sa-seismic.json. Run the .ts first; this must print ALL PASS.
The tables are typed in again here from NSCP 2015 Tables 208-5, 208-6, 208-7 and 208-8, and the base shear,
Ft and storey forces are worked from the node weights and heights alone (Method B takes the modal period from
the dump; the modal period itself is checked by sa-modal-check.py)."""
import json, sys

CA = {2: dict(SA=.16, SB=.20, SC=.24, SD=.28, SE=.34), 4: dict(SA=.32, SB=.40, SC=.40, SD=.44, SE=.44)}  # SE zone 4: 0.44Na, NSCP 2015 Table 208-7 p. 2-207
CV = {2: dict(SA=.16, SB=.20, SC=.32, SD=.40, SE=.64), 4: dict(SA=.32, SB=.40, SC=.56, SD=.64, SE=.96)}
NA = dict(A=[(2, 1.5), (5, 1.2), (10, 1.0)], B=[(2, 1.3), (5, 1.0), (10, 1.0)], C=[(2, 1.0), (10, 1.0)])
NV = dict(A=[(2, 2.0), (5, 1.6), (10, 1.2), (15, 1.0)], B=[(2, 1.6), (5, 1.2), (10, 1.0)], C=[(2, 1.0), (15, 1.0)])
SYS = {'rc-smrf': (8.5, .0731), 'rc-imrf': (5.5, .0731), 'rc-omrf': (3.5, .0731), 'st-smrf': (8.0, .0853), 'st-imf': (4.5, .0853), 'st-omrf': (3.5, .0853)}  # Table 208-11B p. 2-224
IMP = dict(essential=1.5, hazardous=1.25, special=1.0, standard=1.0, misc=1.0)

def lin(t, d):
    xs = [p[0] for p in t]
    if d <= xs[0]: return t[0][1]
    if d >= xs[-1]: return t[-1][1]
    for (x0, y0), (x1, y1) in zip(t, t[1:]):
        if x0 <= d <= x1: return y0 + (y1 - y0) * (d - x0) / (x1 - x0)

fails = n = 0
def check(name, good):
    global fails, n
    n += 1
    if not good: fails += 1
    print(('ok   ' if good else 'FAIL ') + name)

for c in json.load(open('/tmp/sa-seismic.json')):
    o = c['o']; z = o['zone']
    Z = .4 if z == 4 else .2
    Na, Nv = (lin(NA[o['source']], o['km']), lin(NV[o['source']], o['km'])) if z == 4 else (1, 1)
    Ca, Cv = CA[z][o['soil']] * (Na if z == 4 else 1), CV[z][o['soil']] * (Nv if z == 4 else 1)
    R, Ct = SYS.get(o['sys'], (o.get('R'), o.get('Ct'))); I = IMP[o['imp']]
    pts = [p for p in c['w'] if p['h'] > 1e-6 and p['w'] > 0]
    W = sum(p['w'] for p in pts); hn = max(p['h'] for p in c['w'])
    TA = Ct * hn ** 0.75
    T = TA if c['TB'] is None else min(c['TB'], (1.3 if z == 4 else 1.4) * TA)
    V = min(Cv * I * W / (R * T), 2.5 * Ca * I * W / R)
    V = max(V, 0.11 * Ca * I * W)
    if z == 4: V = max(V, 0.8 * Z * Nv * I * W / R)
    Ft = 0 if T <= 0.7 else min(0.07 * T * V, 0.25 * V)
    lv = {}
    for p in pts: lv[round(p['h'], 3)] = lv.get(round(p['h'], 3), 0) + p['w']
    hs = sorted(lv, reverse=True); swh = sum(h * lv[h] for h in hs)
    F = [(V - Ft) * lv[h] * h / swh + (Ft if h == hs[0] else 0) for h in hs]
    eF = max(abs(a - b) for a, b in zip(F, c['F'])) / V
    check(f"{c['name']}: T = {T:.4f} s, V = {V:.3f} kN, Ft = {Ft:.3f} kN, {len(F)} storey forces (worst difference {eF:.1e} V)",
          abs(T - c['T']) < 1e-12 and abs(V - c['V']) < 1e-9 * V and abs(Ft - c['Ft']) < 1e-9 * V and len(F) == len(c['F']) and eF < 1e-12)

print(f"{fails} FAILED of {n}" if fails else f"ALL PASS ({n} checks)")
sys.exit(1 if fails else 0)
