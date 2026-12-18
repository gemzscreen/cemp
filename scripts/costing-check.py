# v3.5.0: independent re-implementation of the CEMP costing formula (private and government / DUPA mode).
# Reads /tmp/costing.json written by scripts/costing-check.ts and compares every figure. Must print ALL PASS.
import json
from decimal import Decimal, ROUND_HALF_UP

d = json.load(open("/tmp/costing.json"))
def r2(x): return float(Decimal(repr(x)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
fails = 0
def ok(c, msg):
    global fails
    print(("ok   " if c else "FAIL ") + msg)
    if not c: fails += 1

c = d["costing"]; m = (c["ocm"] + c["profit"]) / 100
for kind, vat in (("private", 12), ("govt", 5)):
    app = d["app"][kind]
    bases, vats, amts = [], [], []
    for g, a in zip(d["groups"], app["items"]):
        cfg = c["items"].get(g["id"], {})
        mat = sum(d["prices"][l["key"]] * l["show"] for l in g["lines"])
        mode = cfg.get("mode", "pct")
        if mode == "trade":
            t = d["trade"][g["id"]]; lab = t["days"] * t["dayCost"]
        elif mode == "crew":
            lab = cfg["crew"] * cfg["rate"] * cfg["days"]
        else:
            lab = cfg["pct"] / 100 * mat
        tools = c["tools"] / 100 * lab
        eq = cfg.get("equip", 0) + tools
        dc = mat + lab + eq
        base = r2(dc * (1 + m))
        v = r2(base * vat / 100) if kind == "govt" else 0.0
        amt = r2(base + v)
        bases.append(base); vats.append(v); amts.append(amt)
        ok(abs(a["materials"] - mat) < 1e-6 and abs(a["labour"] - lab) < 1e-6 and abs(a["equip"] - eq) < 1e-6, f"{kind} item {a['no']}: M {mat:.2f} L {lab:.2f} E {eq:.2f} (tools {tools:.2f})")
        ok(abs(a["lump"] - amt) < 0.005 and abs(a["vatAmt"] - v) < 0.005, f"{kind} item {a['no']}: amount {amt:.2f}, VAT in item {v:.2f}")
    sub = r2(sum(bases))
    v = r2(sum(vats)) if kind == "govt" else r2(sub * vat / 100)
    tot = r2(sub + v)
    ok(abs(app["subtotal"] - sub) < 0.005 and abs(app["vat"] - v) < 0.005 and abs(app["total"] - tot) < 0.005, f"{kind}: subtotal {sub:,.2f}  VAT {v:,.2f}  total {tot:,.2f}")
    if kind == "govt": ok(abs(sum(amts) - tot) < 0.005, f"govt: item amounts add up to the total ({sum(amts):,.2f})")
print(f"{fails} FAIL" if fails else "ALL PASS")
