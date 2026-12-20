# v2.20.0: checks that the Structural Analysis calculation sheet prints on A4 portrait (needs: pip install weasyprint).
# Run after scripts/sa-print-html.ts:  python3 scripts/sa-print-check.py /tmp/sa-print   (must print ALL PASS)
# For each sheet: renders with the print CSS, counts pages, and fails if any box runs past the right margin,
# if a drawing or table is split across pages, or if the page is not A4.
import glob, os, sys
from weasyprint import HTML

out = sys.argv[1] if len(sys.argv) > 1 else "/tmp/sa-print"
fails = 0
def ok(c, m):
    global fails
    print(("ok   " if c else "FAIL ") + m)
    if not c: fails += 1

def walk(box):
    yield box
    for ch in getattr(box, "children", []) or []:
        yield from walk(ch)

for f in sorted(glob.glob(os.path.join(out, "*.html"))):
    doc = HTML(filename=f).render()
    pages = doc.pages
    w, h = pages[0].width, pages[0].height
    a4 = abs(w - 793.7) < 2 and abs(h - 1122.5) < 2   # 210 × 297 mm in CSS px
    over, worst = 0, 0.0
    split = set()
    seen = {}
    for pi, p in enumerate(pages):
        right = p.width - p._page_box.margin_right
        for b in walk(p._page_box):
            if b is p._page_box: continue
            x = getattr(b, "position_x", 0) + (b.margin_width() if hasattr(b, "margin_width") else 0)
            if hasattr(b, "margin_width") and x > right + 1 and getattr(b, "element_tag", "") not in ("html", "body"):
                over += 1; worst = max(worst, x - right)
            tag = getattr(b, "element_tag", "")
            el = getattr(b, "element", None)
            if tag in ("figure", "table") and el is not None:
                k = id(el)
                if k in seen and seen[k] != pi: split.add(tag)
                seen.setdefault(k, pi)
    name = os.path.basename(f)
    doc.write_pdf(f.replace(".html", ".pdf"))
    ok(a4, f"{name}: page size {w:.0f}×{h:.0f} px (A4)")
    ok(over == 0, f"{name}: {len(pages)} pages, nothing past the right margin" + (f" ({over} boxes, worst {worst:.0f} px)" if over else ""))
    # WeasyPrint splits a long input table (loads, members) across pages despite break-inside: avoid; browsers keep it.
    # The larger models (and the larger 3D ones, v3.10.0; the 3D RC building, v3.21.0) are allowed a split table, never a split drawing.
    ok(not split or (name.startswith(("frame-4bay", "rc-two-storey", "3d-frame", "3d-steel", "3d-pinned", "3d-rc")) and split == {"table"}), f"{name}: no drawing or table split across pages" + (f" (split: {', '.join(sorted(split))})" if split else ""))

print(f"{fails} FAILED" if fails else "ALL PASS")
sys.exit(1 if fails else 0)
