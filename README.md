# CEMP Web App

**Construction Estimating and Management Platform.** Quantity estimates and project BOMs, design checks with step-by-step working, site practice cards, conversions and an engineering reference library.
Next.js 15 (App Router) + Supabase (Auth, Postgres, Storage). Target: `https://cemp.darkwizlab.com`.

CEMP is the **single source of truth** for verified CE content. darkwizscroll (practice cards) and
DARKWIZ CT (calculators) will read from it via the integration API planned for v0.8.0.

## Run locally
```bash
npm install
cp .env.example .env.local   # fill in the publishable key
npm run dev                  # http://localhost:3000
```

## Supabase
- Project: `CEMP` · ref `qzbcgwjnzwockhvimupr` · region ap-southeast-1
- Migrations live in `supabase/migrations/` (already applied).
- **Invite-only:** Dashboard → Authentication → Sign In / Providers → turn **off** "Allow new users to sign up".
  Add people with Authentication → Users → *Invite user*.
- The **first** account created becomes `admin`. Everyone after is `viewer`. Promote an editor:
  ```sql
  update public.profiles set role = 'editor' where email = 'friend@example.com';
  ```
- Auth → URL Configuration: Site URL `https://cemp.darkwizlab.com`, add redirect
  `https://cemp.darkwizlab.com/auth/callback` (and `http://localhost:3000/auth/callback` for dev).

## Deploy (GitHub → Vercel → cemp.darkwizlab.com)
1. Push this folder to a GitHub repo (e.g. `cemp-web-app`).
2. Import the repo in Vercel; set env vars `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`.
3. Vercel → Domains → add `cemp.darkwizlab.com`; at your DNS add `CNAME cemp → cname.vercel-dns.com`.

> GitHub Pages alone can't run the login middleware/server routes, which is why Vercel (free tier) hosts it from the GitHub repo.

## Content rules
- **Codes are an index, not a copy.** Store section numbers, titles, formulas and limits, plus a summary in your own words. Never paste code text verbatim.
- Every entry has revisions (`entry_revisions`) stamped with the code edition and reviewer.
- Practice diagrams are stored as a JSON **diagram spec** and rendered as SVG in-app (renderer ships v0.2.0).

## Content model (body JSON, v0)
```json
{ "sections": [
  { "kind": "safe",  "heading": "Safe to splice", "items": ["Top bars: middle 0.4Ln"] },
  { "kind": "avoid", "heading": "Avoid", "items": ["Top bars near supports"] },
  { "kind": "list",  "heading": "Terms", "items": ["Ln = clear span"] }
]}
```

## Integration API (v0.8.0)
Read-only, key-authenticated API at `/api/v1` for darkwizscroll, DARKWIZ CT and other apps. Published content only.
- Keys: Admin → Integration API keys (shown once; only a SHA-256 hash is stored in `api_clients`). Send `Authorization: Bearer <key>`.
- Endpoints: `GET /api/v1/entries`, `/entries/{slug}`, `/clauses`, `/calcs`, `/calcs/{key}`, `POST /calcs/{key}` (`?format=csv`). Full docs in-app at `/api-docs`.
- DB access goes through `api_entries`, `api_clauses`, `api_check` (security definer, key-gated); no service-role key on Vercel.
- Browser callers need their origin in `CEMP_API_CORS_ORIGINS`.

## Roadmap
| Version | Batch |
|---|---|
| v0.0.0 | Foundation ✅ |
| v0.1.0 | Conversions + PH rebar/material tables ✅ |
| v0.2.0 | Diagram engine + Concrete Practices I ✅ |
| v0.3.0 | Concrete Tools + NSCP 2015 clause index ✅ |
| v0.4.0 | Steel, Welding, Bolting ✅ |
| v0.5.0 | CM I: PERT/CPM, QS, Cost Estimating ✅ |
| v0.6.0 | CM II: QA/QC, Safety ✅ |
| v0.7.0 | Education: CELE + PH ↔ Global ✅ |
| v0.8.0 | Integration API (darkwizscroll, DARKWIZ CT), search, bookmarks, Excel/PDF export ✅ |
| v0.9.0 | Admin editor, review queue, revision diffs, offline/PWA ✅ |
| v1.0.0 | Content audit → stable release (rc.1–rc.2 shipped: audit, release gate, fix pass, guides, speed; content gate still open) |
| v1.1.0 | Organize + Estimate: topic tree, new nav, account/password, archive/delete, 13 estimating calculators with sketches, project BOM ✅ |
| v1.1.1 | Profile (name, title, photo), welcome header + clock footer, Dashboard link, mobile menu, ℓo card rewrite ✅ |
| v1.2.0 | Standards side by side: PH (NSCP/DPWH) · Brunei (BS 8110/5950 + SMM2) · International (ACI/AISC) panels per entry, home standard, codes filter ✅ |
| v1.3.0 | Depth: new name & logo, 5 finishing/roof estimators, standards panels on 14 entries ✅ |
| v2.0.0 | Games: Truss Builder (real NSCP/AISC member checks, ₱ cost, offline) ✅ |
| v2.1.0 | Dashboard cards (Games, Projects, darkwizscroll), Games hub, darkwizscroll merged at /scroll, revise saved items, BOM grouped by item ✅ |
| v2.1.1 | Truss Builder live cost meter ✅ |
| v2.6.0 | darkwizscroll pulls CEMP Practice cards (published; review toggle for editors) ✅ |
| v2.7.0 | Games: Beam Optimizer (NSCP 2015 RC beam, cheapest passing design) ✅ |
| v2.8.0 | Night mode, dashboard badges, labour rate sets (₱/B$, VAT per set), game and darkwizscroll fixes ✅ |
| v2.9.0 | Security headers + CSP, API rate limiting, dependency fixes ✅ |
| v2.10.0 | Material price list per rate set (own prices and currency) ✅ |
| v2.11.0 | Games: Guess the Quantity ✅ |
| v2.12.0 | Games: Spot the Hazard ✅ |
| v2.13.0 | Games: Pipe Puzzle (UPC/RNPCP drainage sizing, ₱ optimum) ✅ |
| v2.14.0 | Structural Analysis SA-01: 2D frame engine (direct stiffness, checked vs closed form + numpy) ✅ |
| v2.15.0 | Structural Analysis SA-02: member loads, moment releases, N/V/M and deflection along members ✅ |
| v2.16.0 | Structural Analysis SA-03: /analysis page, table editor, drawing, N/V/M and deflected shape, reactions ✅ |
| v2.17.0 | Structural Analysis SA-04: step-by-step working (KaTeX), save to account or device, .json files, offline ✅ |
| v2.18.0 | Structural Analysis SA-05: section and material library (W, SHS, CHS, RC), self-weight ✅ |
| v2.19.0 | Structural Analysis SA-06: load cases, NSCP 2015 LRFD/ASD combinations, envelopes ✅ |
| v2.20.0 | Structural Analysis SA-07: Excel export with live formulas, A4 calculation sheet ✅ |
| v2.21.0 | Structural Analysis SA-08: steel member checks (NSCP 2015 Ch. 5 / AISC 360-10, LRFD) ✅ |
| v2.22.0 | Structural Analysis SA-09: RC beam design (NSCP 2015 Vol. 1, LRFD) ✅ |
| v2.23.0 | Structural Analysis SA-10: RC column design, P-M interaction (NSCP 2015 Vol. 1, LRFD) ✅ |
| v2.24.0 | Structural Analysis SA-11: P-Δ analysis and buckling load factor ✅ |
| v2.25.0 | Structural Analysis SA-12: modal analysis, periods and effective modal mass ✅ |
| v2.26.0 | Structural Analysis SA-13: NSCP 2015 Section 208 static seismic forces ✅ |
| v2.27.0 | Structural Analysis SA-14: influence lines ✅ |
| v2.27.1 | Dashboard: Conversions under Tools, Structural Analysis highlighted ✅ |
| v3.0.0 | Structural Analysis SA-15: 3D frame engine (banded solver) and 3D preview ✅ |
| v3.1.0 | Structural Analysis SA-16: rotating 3D viewer in plain SVG ✅ |
| v3.2.0 | Structural Analysis SA-17: 3D load cases, combinations, envelope and steel checks about both axes ✅ |
| v3.3.0 | Structural Analysis audit fixes: seismic combinations (Ev, ρ), NSCP R and Ca tables, cracked RC, drift, accidental torsion, minimum beam depth ✅ |
| v3.4.0 | Structural Analysis steel fixes: Direct Analysis Method, HSS design wall 0.93t, slender tube flange Seff, Cb ≤ 3.0, NSCP clause numbers ✅ |
| v3.4.1 | Structural Analysis RC column fixes: (EI)eff from βdns per combination, tie size check ✅ |
| v3.5.0 | Government costing mode: Private / Government switch, DPWH DUPA per item (screen and Excel), 5% VAT inside items, minor tools, OCM / profit ceiling check ✅ |
| v3.5.1 | Structural Analysis page fixes: tick boxes, Save button, file buttons; E combinations shown with cracked RC; design settings kept on save ✅ |
| v3.6.0 | Structural Analysis editor shell (SA-18): toolbar, Model data panel with Materials and Sections tabs, status bar ✅ |
| v3.7.0 | Structural Analysis: draw on the canvas (SA-19): snap grid, Node, Member and Move tools, zoom and pan, Undo/Redo, Delete ✅ |
| v3.8.0 | Structural Analysis: supports and loads on the canvas (SA-20): Support and Load tools, point, trapezoidal and partial loads by case ✅ |
| v3.9.0 | Structural Analysis: edit and save 3D models (SA-21): 2D / 3D switch, 3D tables for nodes, members, supports and loads, start from a 2D model, save to account, device or .json ✅ |
| v3.10.0 | Structural Analysis: 3D results (SA-22): force diagrams on the members, 3D calc sheet, 3D Excel workbook with combination formulas ✅ |
| v3.11.0 | Sign in with Google (SA-23): Continue with Google for invited users, sign-ups stay invite-only, shown once NEXT_PUBLIC_GOOGLE_SIGNIN is on ✅ |
| v3.12.0 | Structural Analysis: loads, pins and self-weight in 3D (SA-24): point, partial and trapezoidal member loads, end pins, self-weight; 2D models copy into 3D with the same answers ✅ |
| v3.13.0 | Structural Analysis: draw on the 3D view (SA-25): floor and wall working planes with a snap grid, Node, Member, Move and Delete tools, Copy floor up ✅ |
| v3.14.0 | Structural Analysis: undo and quick setup in 3D (SA-26): undo and redo, Support and Load tools on the 3D view, grid-frame maker ✅ |
| v3.15.0 | Structural Analysis: pinch-zoom and saved panel settings (SA-27): two-finger pinch on the 2D and 3D drawing canvases; P-Δ, modal and seismic settings saved with the model ✅ |
| v3.16.0 | Structural Analysis: P-Δ and buckling in 3D (SA-28): second-order analysis and buckling factor λ for every LRFD combination, reduced stiffness, second-order forces in the steel checks 🔄 |
| v3.17.0 | Structural Analysis: modal and seismic in 3D (SA-29): modal analysis, NSCP 208 static forces along X or Z with drift, forces put in as load case E 🔄 |
| v3.18.0 | Structural Analysis: response spectrum in 3D (SA-30): Figure 208-3 spectrum, CQC, scaling to the static base shear, settings saved with the 3D model 🔄 |
| v3.19.0 | Structural Analysis: influence lines tidy-up (SA-36): settings saved with the model, effect of your own P and w, influence line on the calc sheet and in Excel 🔄 |
| v3.20.0 | Structural Analysis: RC design in 3D (SA-31): RC beams with the torsion threshold, RC columns about both axes with biaxial bending, RC building example 🔄 |
| v3.21.0 | Structural Analysis: 3D design and seismic on the calc sheet and in Excel (SA-32): RC design and seismic sections on the 3D calc sheet, Design and Seismic sheets in the 3D workbook 🔄 |
| v3.22.0 | Structural Analysis: Direct Analysis Method in 3D (SA-33): second-order steel checks with notional loads in X and Z, 0.8τbEI, K = 1 🔄 |
| v3.23.0 | Structural Analysis: torsional amplification and orthogonal effects in 3D (SA-34): Ax (eq. 208-7) on the accidental torsion, 100 % + 30 % seismic forces (208.7.1) 🔄 |
| v3.24.0 | Structural Analysis: wind loads in 3D (SA-35): NSCP 207B directional procedure for the walls, forces as load case W, on the calc sheet and in Excel 🔄 |
| v3.25.0 | Audit fixes: Night mode, over-reinforced beam capacity, blank inputs, UTC+8 dates, one-step release sync 🔄 |
| v3.26.0 | New look (work-first home, five-place navigation, phone layouts) and guided review 🔄 |
| v3.27.0 | Splice Zone game, 7 lessons, 10 worked problems, 5 flashcard decks, 42 darkwizscroll cards 🔄 |
| v3.28.0 | Pipe Puzzle water supply: 4 levels sized by fixture units, pressure and longest run 🔄 |
| v3.29.0 | New dashboard (project costing, statuses, key figures) and grouped sidebar 🔄 |
| v3.30.0 | 8 lessons, 11 worked problems, 4 flashcard decks; darkwizscroll: 5 new topics, 67 cards, 3 deep dives 🔄 |
| v3.31.0 | Plumbing sizing estimators: sanitary drainage (DFU) and cold-water supply (WSFU), with a uPVC / PPR bill of materials 🔄 |
| v3.32.0 | Learning dashboard: lessons, darkwizscroll, question of the day, nine subject pages, games; learning-first menu 🔄 |
| v2.5.0 | Costing extras: My rates (labour + price list), trade-crew labour presets, quotation revisions R0/R1/R2 ✅ |
| v2.4.0 | Games: Critical Path Rush (find the critical path; crash to deadline at least cost) ✅ |
| v2.3.0 | Truss Builder: drag joints, deck types, BS 5950 option, crowd patch loading + crossing animation, re-calibrated budgets ✅ |
| v2.2.0 | Project costing (labour, equipment, OCM, profit, VAT), client quotation (print/PDF), .xlsx workbook with formulas ✅ |
