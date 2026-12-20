# CEMP Web App: working notes for Claude

CEMP = **Construction Estimating and Management Platform** (name decided 2026-11-24; never expand it as "Civil Engineering Master Plumber"). Logo: truss over a dimension line, navy on gold, `public/icons/logo.svg` (also `app/icon.svg`).

Owner: Gemz (licensed CE, Master Plumber). Live: https://cemp.darkwizlab.com
Stack: Next.js 15 App Router + Supabase (project `CEMP`, ref `qzbcgwjnzwockhvimupr`, ap-southeast-1). Hosted on Vercel from `gemzscreen/cemp` (main auto-deploys).

## Release process (every batch), token-lean
1. **Content** (cards, tools, clauses) → new file `content/batches/vX_Y_Z.ts` (typed by `content/types.ts`), registered in `content/index.ts`. Do NOT paste content SQL through MCP. Gemz clicks **Admin → Sync content**; the server action upserts clauses, entries (status `review`), revisions, refs, tags, tool hand-checks (computed from `lib/calc`) and the `releases` row.
2. **Schema changes only** → `supabase/migrations/YYYYMMDDHHMMSS_vX_Y_Z_<name>.sql`, applied with `apply_migration` (keep DDL small).
3. Calculators → `lib/calc/<area>.ts`, registered in `lib/calc/index.ts`. Verify defaults against an independent hand/Python calc before pushing.
4. Diagrams → spec types in `lib/diagram.ts`, renderer in `components/Diagram.tsx`. Render-check with tsx + rsvg-convert before pushing.
5. Run `npm run check-content`, `npm run audit` (writes docs/AUDIT.md; must show 0 errors) and `npm run build`. Don't Read back generated files; check counts with grep/wc instead.
6. Bump `APP_VERSION` in `lib/modules.ts` and `version` in package.json; update CHANGELOG.md and the README roadmap.
7. Push to main (Vercel auto-deploys). Run Supabase security advisors after DDL.
8. Handover: update the Project doc `claude/cemp-progress.md` (status, review queue, next step).

## Content rules (non-negotiable)
- Codes module is an **index**: section no., title, formulas, limits + summary in Gemz's own words. Never paste code/book text verbatim.
- English only.
- Every Practice/Code entry needs ≥1 clause ref; every Tool needs a recorded hand-check. The DB `publish_gate` trigger enforces this. Only admin publishes.
- Unverified reference data must carry `data.verified = false` (shows a "verify" badge). Don't present guesses as facts.
- Practice diagrams = JSON diagram spec rendered to SVG in-app (engine arrives v0.2.0). No uploaded infographics from other engineers.
- Calculation/conversion math lives in shared `lib/*.ts` so the v0.8.0 integration API reuses it (darkwizscroll, DARKWIZ CT read from CEMP).

## In-app edits (v0.9.0)
- Editors/admins can edit entries in the app (`/entry/<slug>/edit`). Each save is a new revision with `source = 'app'`.
- **Sync never overwrites an in-app edit**: it skips entries whose current revision has `source = 'app'` and lists them in the sync log. Before changing such an entry in a batch file, copy the in-app version into the batch (use History → diff), then re-sync.
- DB guards: a published entry can only point to a reviewed revision; only the admin can stamp `reviewed_by/reviewed_at`.

## Release gate (v1.0.0)
- `/admin/audit` checks the live DB: every batch synced, every entry published (or deprecated), refs and hand-checks present, **no hand-check drift** (stored examples recomputed with today's `lib/calc`), problem links to published tools. Tag a stable version only when it shows 0 blockers.
- If you change a calculator's results, re-sync its batch so the stored hand-check is re-recorded (v0.3.0 SQL-seeded tools: re-record via a batch entry with the same slug).
- Regulations change: DOLE DO 252 s.2025 superseded DO 198-18 (construction = Sec. 22); DPWH DO 32 s.2025 revised Item 405. Search before writing regulatory content.

## Organize & Estimate (v1.1.0)
- **Topic tree** in `lib/taxonomy.ts` (10 numbered groups → leaves). `entries.category` stores a leaf slug; null = inferred by `categoryOf` (explicit slug map → specialization → tags). New batch entries should set `category`. Codes use `clauseCategory(doc, section)`; reference tables use `TABLE_CATEGORY`.
- **Estimating calculators** in `lib/calc/estimate.ts` (keys `est-*`, registered in CALCS so the API/CSV reuse them). Each returns `materials[]` for the project BOM. Factors default to common PH estimating practice (editable presets via `Calc.presets`). Do not name individual authors (Gemz's rule). Verify defaults vs an independent Python calc; render-check `components/Sketch.tsx` with rsvg-convert/Chrome.
- **Projects**: `estimate_projects` (RLS: owner only). `addToProject` recomputes quantities server-side from calc key + inputs.
- **Archive/delete**: archive = status `deprecated` (hidden everywhere, restorable). Delete = row removed + `entry_tombstones` row; sync skips tombstoned and archived slugs.
- Brunei reference for the standards release: BS 8110 / BS 5950 + SMM2 (Gemz's choice).

## Roles
first account = admin (Gemz). Others viewer by default; editor promoted via SQL. Sign-ups disabled; users added by invite.

## Profile & layout (v1.1.1)
- `profiles.avatar` (data URL, ≤200 kB, resized client-side to 192 px) and `profiles.job_title`; users edit their own row on `/account`; role and e-mail stay admin-only (trigger).
- Header = QS CRM style "Welcome, <first name>" + avatar + role chip; footer = live clock (`components/Clock.tsx`) + version. Names via `displayName()` in `lib/auth.ts`.
- Mobile breakpoint 860 px: `HeaderNav` hamburger, `TopicNav` collapsible sidebar. Never put `overflow` on `.nav` (it clips the dropdowns).

## Standards side by side (v1.2.0)
- Batch field `standards: [{ slug, ph?, bn?, intl? }]` → table `entry_standards` (entry_id + std). Not part of the revision body, so in-app edits don't touch it; sync upserts it every time.
- `profiles.home_standard` (ph|bn|intl) orders the panels (`components/StandardsCompare.tsx`). Codes page filters by `code_documents.jurisdiction` (PH / BN / other = International).
- Brunei panels must stay `verified: false` until Gemz checks them against his BS copies (check-content enforces this).
- Names: `firstName()` in `lib/names.ts` skips a leading title (Engr., Arch., Dr. …).

## Games (v2.0.0)
- Engine `lib/truss/` (pure TS, reusable by the API): `sections.ts` (properties from plate geometry, fillets ignored), `solver.ts` (2D stiffness, N/mm), `index.ts` (`evaluate`, `checkMember` AISC 360-10 D/E, `template`), `levels.ts` (budgets ≈ 1.1 × cheapest auto-sized template; re-calibrate if loads, prices or JOINT_COST change). Verify engine changes against an independent numpy solve.
- UI `components/TrussBuilder.tsx` on `/games/truss?l=N`. Touch rules (v2.0.1): act on pointerup only if moved < 10 px; modes joint/member/select; hit radius in screen px via `ppm` (CTM scale); svg `touch-action: pan-x pan-y pinch-zoom`. (one page for all levels; level kept in client state so switching works offline). Hub `/games` reads `game_bests`.
- Storage `lib/truss/store.ts`: drafts + local bests in localStorage; runs queued and upserted to `game_runs` (owner-only RLS, unique user_id+client_id).
- Cost (v2.1.1): `costOf()` is the single formula (meter + `evaluate`): steel Σ kg/m × L × ₱/kg × 2 + every joint on the canvas × 2 × JOINT_COST. Meter = `.tb-meter` at the top of `.tb-canvas` (zoom lives inside it).
- v2.3.0: `Settings = { deck, code }` (`DECKS`, `CODES`, `dlOf`, `budgetFor` in levels.ts). Live load is a crowd on any run of panels from either end; `analyse()` solves dead + one solve per panel and superposes (verify engine changes against a brute-force numpy solve of every pattern). BS 5950 check `checkBS5950` (game assumptions in its doc comment, UI shows "verify"). Budgets come from `npm run truss-calibrate` (≈8 min): re-run and paste `BUDGETS` whenever loads, prices, sections, JOINT_COST or checks change. Touch drag uses the HTML `.tb-grab` handle (never rely on touch-action inside SVG). `game_runs.std` = default deck + AISC; only std runs set best cost.
- Live load 4.3 kPa and L/360 are pedestrian-bridge practice (AASHTO guide used for DPWH footbridges), flagged "verify" in the UI. Connections are not designed (rupture uses Ae = 0.85 Ag).

## Printing
- Print CSS hides `form` by default; wrap printable content in `<form className="print-keep">` if it must live in a form. Panels may break across pages in print; keep rows whole (`tr { break-inside: avoid }`).

## Layout & text (v2.0.2)
- Grid/flex children holding tables need `min-width: 0` (`.lib` uses `minmax(0,1fr)`); wrap tables in `.tbl-wrap`.
- User text with TeX: render through `MathText` (server component, KaTeX). Long text: `ReadMore` (accepts children).

## Dashboard, Projects, Scroll (v2.1.0)
- Dashboard grid = MODULES tiles + `.tile.dark` cards (Games, Projects) + `.tile.scroll` (darkwizscroll theme). Library menu lists the same three. Header icons: `components/NavIcon.tsx` (no unicode glyphs in the nav).
- Games: registry `lib/games.ts` (add a row + route per new game); hub `/games` shows dark `.game-card`s then the Truss level list.
- Projects: items are revised via `/estimate/<calc>?p=<project>&i=<item>` → `updateItem` (server recompute, same id/position). BOM is grouped by item (`groupByItem` + `components/BomTable.tsx`); prices stay one per material key (`price:<key>`), shared by every item.
- darkwizscroll: source `content/scroll/darkwizscroll.html` (edit this, never `lib/scroll/html.ts`, which `npm run build-scroll`/prebuild generates). Served at `/scroll` behind login. Its `window.claude.use` shim talks to `/api/scroll` → table `scroll_docs` (collection cards|votes|ideas, one doc per user) + `scroll_names()`. The old claude.ai artifact (slug 72825dbc-…) is now legacy.
- MathText: scanner, not regex (see the header comment). Keep the test cases in mind: `$a$$b$`, `$5 and $10`, `\$`, `$$…$$` on its own line.

## Costing & quotations (v2.2.0)
- `lib/costing.ts` is the only cost formula (panel, quotation page, .xlsx). Lump sum per item = direct × (1 + OCM% + profit%), rounded; VAT on the sum of rounded lump sums. Change it there and re-verify against Python + a LibreOffice recalculation of the workbook.
- Stored in `estimate_projects.costing` (`normalizeCosting` on read and on save; per-item config keyed by item id). Issuer in `profiles.issuer` (`normalizeIssuer`).
- Quotation = `components/QuoteDoc.tsx` (pure markup) on `/estimate/projects/[id]/quote`; workbook = `lib/quote-xlsx.ts` (exceljs, formulas + cached results, fullCalcOnLoad).
- The client sees item lump sums only; BOM and build-up stay internal (Gemz's choice).

## Critical Path Rush (v2.4.0)
- Engine `lib/cpm/` (pure TS): `cpm()` passes, `planCost()`, `optimum()` (exhaustive, offline only), `passSteps()`. Levels in `lib/cpm/levels.ts`; crash levels carry `best` from `npm run cpm-optimum`: re-run after editing a crash level and verify with an independent Python brute force.
- UI `components/CpmRush.tsx` on `/games/cpm?l=N`. Runs go through `recordRun(run, "cpm")` (shared queue in `lib/truss/store.ts`, bests per game); `game_runs.cost` = seconds (find) or total ₱ (crash).
- LDs in the game are a fixed ₱/day (verify note `LD_NOTE`); RA 12009 (NGPA, effective 13 Aug 2024; IRR Feb 2025) governs PH procurement now.

## Costing extras (v2.5.0)
- `user_rates` (one row per user): `labour` (trade → ₱/day incl. benefits, defaults in `lib/rates.ts` TRADES, wage basis in WAGE_NOTE: re-check the Region X wage order each year) and `materials` price list. Actions in `app/(app)/estimate/rates/actions.ts`.
- Trade-crew labour presets in `lib/labour.ts` (one per estimator; outputs are "verify" defaults). `computeCost` takes labour rates; pass `normalizeRates(...).labour` everywhere it is called (project page, quote, xlsx, issue).
- Quotations: always build through `buildQuote` (`lib/quote.ts`). Issued revisions are frozen snapshots in `quote_revisions` (no update policy); never re-compute an issued revision.

## darkwizscroll × CEMP (v2.6.0)
- Practice entries reach darkwizscroll only through `/api/scroll/cemp` → `toCard()` (`lib/scroll/cemp.ts`). Never copy Practice content into the scroll HTML: CEMP is the single source of truth.
- In the scroll HTML, everything lives inside one block scope: new functions that touch its `let` state (e.g. `cempCards`, `S`) must be defined inside that block, before its closing `}`.

## Beam Optimizer (v2.7.0)
- Engine `lib/beam/` (pure TS): `evaluate` (prop h ≤ 3b, headroom, bar fit, bending, shear, deflection), `costOf`, `optimum` (exhaustive), `starsOf`/`budgetOf`. Assumptions in the header comment and `ASSUME_NOTE`; prices `PRICES` + `PRICE_NOTE` (verify).
- Levels `lib/beam/levels.ts`; `BEST` comes from `npm run beam-optimum`: re-run and paste whenever loads, options, prices or checks change, and verify with an independent Python brute force.
- UI `components/BeamOptimizer.tsx` on `/games/beam?l=N`; runs via `recordRun(run, "beam")` with `std: true`.

## Theme, badges, rate sets (v2.8.0)
- Night mode: `html[data-theme]` set before paint (script in `app/layout.tsx`), switch `components/ThemeSwitch.tsx`. Use `var(--card)` for white surfaces, `var(--bar)` for dark bars/buttons, `var(--on-gold)` for text on gold (never `var(--navy)`: it turns light in Night mode), `var(--edge)` for outlines and offset shadows; never hard-code `#fff` backgrounds. Drawings stay light via the paper-island rule (`.bo-elev, .tb-canvas, .cpm-canvas, .diagram, .sketch, .quote-doc …`): add new drawing containers there.
- Dashboard badges are computed in `app/(app)/page.tsx` (review queue, games < 3★, projects without an issued quote, new scroll cards, unsynced batches).
- Labour rate sets: `normalizeRates().sets` (`RateSet`: id, name, currency PHP|BND, vat, labour). Projects store `costing.rateSet`; always resolve with `rateSetOf()` and apply `withRateSet()` before `computeCost` (no-VAT sets zero the VAT). Money via `money(x, cur)` / `amountWords(x, cur)`; quote snapshots carry `cur`.

## Releases (v2.9+)
- Every version needs `content/batches/vX_Y_Z.ts` with `notes` (entries/clauses may be empty), registered in `content/index.ts`. The dashboard "What's new" card and /releases only show synced batches; code-only releases are otherwise invisible.

## Guess the Quantity (v2.11.0)
- Engine `lib/qty` (pure): `QTY_LEVELS` (calc key, input overrides, `show` facts, `hint` field keys, `tip`, `target` material key), `levelData()` runs the estimator, `score()`. Never hard-code answers: they come from `lib/calc`. When an estimator's factors change, answers change with it; re-check tips still hold.
- New level = add a row; check with tsx that every field key exists and the target material is returned, and verify the answer with an independent hand/Python calc.
- UI `components/QtyGuess.tsx` on `/games/qty?l=N`; runs via `recordRun(run, "qty")`: cost = % error, `std` = no hint (only std runs set best error).

## Spot the Hazard (v2.12.0)
- Data `lib/hazard` (`SCENES`: items with `kind`, `box` [x,y,w,h] on an 800 × 460 canvas, `hazard {name, why, fix, ref}` or `safe` text, `bg` for non-tappable). Drawing per kind in `components/HazardHunt.tsx` (each kind draws inside its box). New scene = data + any new kind's drawer; screenshot-check every scene (Playwright) before pushing.
- Hazard text in Gemz's own words; refs are OSHA 29 CFR 1926 clauses, checked by search before use; PH limits carry the `VERIFY_NOTE` (RA 11058, DO 252 s.2025). Search before adding regulatory claims.
- Runs via `recordRun(run, "hazard")`: cost = seconds, std = all hazards found (only std runs set best time).

## Phone layout (v2.12.1)
- `html, body { overflow-x: clip }` stops sideways page scroll (don't switch to `overflow: hidden`, it breaks the sticky header). Mobile `.nav` is fixed at `top: 58px` (header height). Grids holding form controls use `minmax(0, …)`; wide tables go in `.tbl-wrap`. iOS Safari sizes selects wider than Chromium, so test at 360–390 px.

## Pipe Puzzle (v2.13.0)
- Engine `lib/pipe` (pure): rule tables (FIXTURES, HCAP, VCAP, ARM_MAX), `evaluate` (checks keyed `<element>-trap|arm|dfu|wc|slope|dir|fit` + `fall`), `costOf`, `optimum()` (smallest passing size in flow order; exact because every rule is a lower bound that rises with upstream sizes), `starsOf`/`budgetOf`. Prices `PIPE_PM`/`FIT_PRICE` + `PRICE_NOTE`; rules carry `RULE_NOTE` (UPC numbering, verify against RNPCP).
- Levels `lib/pipe/levels.ts` (`RAW_LEVELS`; `PIPE_LEVELS` in index adds `best`). Schematic coordinates are hand-placed on an 800-wide canvas; `at` anchors drain labels. New level or rule change: run `npx tsx scripts/pipe-dump.ts | python3 scripts/pipe-check.py` (must show 0 mismatches and OK on every level) and screenshot every level (desktop + 390 px).
- UI `components/PipePuzzle.tsx` on `/games/pipe?l=N`; runs via `recordRun(run, "pipe")`. The migration must be applied before deploy: one rejected run blocks the whole shared game queue.

## Structural Analysis (v2.14.0+)
- Engine `lib/sa` (pure TS): `analyse(model, opts)` in `frame.ts`, types in `types.ts`, Cholesky in `linalg.ts`, validation cases in `cases.ts`. Units N, mm, N·mm, MPa; X right, Y up, CCW positive. Member end forces are local `[Na, Va, Ma, Nb, Vb, Mb]` acting on the member (stiffness convention: sagging = +Mb at the b end, −Ma at the a end); `N` is tension-positive.
- Own code only: Stabileo (AGPL) is a reference for features and UX, never a source to copy. Decide on its engine before SA-11.
- Member loads and releases (v2.15.0): `lib/sa/member.ts` (`toLocal`, `equivalentLoads`, `condense`, `releasedRotations`, `stationAt`, `diagram`). Internal-force convention for diagrams: N tension +, M sagging + (tension on the member's local −y face; for a member drawn left→right that is the bottom), V = dM/dx. Diagram stations include both sides of point loads; draw jumps from there.
- Page (v2.16.0): `/analysis` → `components/FrameAnalyzer.tsx`, editor model and unit conversion in `lib/sa/ui.ts` (kN, m; engine stays N, mm). Keep `.sa-canvas` in the dark-mode paper-island rule in globals.css. `FrameAnalyzer` takes `start` (example id) and `startView` props for previews.
- Saving and working (v2.17.0): `lib/sa/store.ts` (account table `sa_models`, device localStorage `cemp.sa.models` and draft `cemp.sa.draft`, `.json` files `cemp-sa/1`, `parseModel` validates everything loaded). `components/SaSteps.tsx` renders the stiffness-method working from `analyse(model, { steps: true })` with KaTeX imported on demand. Migration `20261213120000_v2_17_0_sa_models.sql` must be applied with the v2.17.0 deploy.
- Library (v2.18.0): `lib/sa/library.ts` (sections, materials, `memberProps`, `selfWeight`). Members carry `g` (γ kN/m³) and `sec` (library key, cleared when E/A/I are edited). Any library change: `npx tsx scripts/sa-lib-check.ts` must print ALL PASS.
- Load combinations (v2.19.0): `lib/sa/combos.ts` (`nscpTable`, `combosFor`, `solveCombos`, `envelope`). Loads carry `lc` (missing = D); `toEngine(model, factors)` builds a factored model. Any change to the factors or the envelope: `npx tsx scripts/sa-combo-check.ts` must print ALL PASS.
- Export and print (v2.20.0): `lib/sa/xlsx.ts` (`buildSaWorkbook`), `components/SaCalcSheet.tsx`, drawing in `components/SaFrameSvg.tsx`. Any change: `npx tsx scripts/sa-xlsx-check.ts` (needs LibreOffice) and `npx tsx --tsconfig scripts/tsconfig.sa-render.json scripts/sa-print-html.ts /tmp/sa-print && python3 scripts/sa-print-check.py /tmp/sa-print` (needs WeasyPrint) must print ALL PASS.
- Steel checks (v2.21.0): `lib/sa/steel.ts`, `lib/sa/design.ts`, `components/SaSteelChecks.tsx`. Any change: `npx tsx scripts/sa-steel-check.ts && python3 scripts/sa-steel-check.py` must print ALL PASS (the Python reads /tmp/sa-steel.json written by the TS script).
- RC beam design (v2.22.0): `lib/sa/rc.ts`, `rcChecks` in `lib/sa/design.ts`, `components/SaRcChecks.tsx`; constants and formulas shared with `lib/beam`. Any change (or a change to `lib/beam` or the STRUCTEST beam cards): `npx tsx scripts/sa-rc-check.ts && python3 scripts/sa-rc-check.py` must print ALL PASS.
- RC column design (v2.23.0): `lib/sa/rccol.ts`, `colChecks` and `rcRole` in `lib/sa/design.ts`, `components/SaRcColumns.tsx`. Any change (or a change to `lib/beam` or the STRUCTEST column cards): `npx tsx scripts/sa-col-check.ts && python3 scripts/sa-col-check.py` must print ALL PASS.
- Second-order (v2.24.0): `lib/sa/second.ts`, `lib/sa/eigen.ts`, `geoK` and the `axial` option in `lib/sa/frame.ts`, `components/SaSecondOrder.tsx`. Any change (or any engine change): `npx tsx scripts/sa-second-check.ts && python3 scripts/sa-second-check.py` must print ALL PASS (the Python reads /tmp/sa-second.json).
- Modal (v2.25.0): `lib/sa/modal.ts` (`modal`, `massOf`, `modalOf`), `components/SaModal.tsx`. Any change (or any engine or eigen change): `npx tsx scripts/sa-modal-check.ts && python3 scripts/sa-modal-check.py` must print ALL PASS (the Python reads /tmp/sa-modal.json).
- Seismic (v2.26.0): `lib/sa/seismic.ts` (tables, `seismic`, `withSeismic`), `components/SaSeismic.tsx`. Any change (or a modal change): `npx tsx scripts/sa-seismic-check.ts && python3 scripts/sa-seismic-check.py` must print ALL PASS (the Python reads /tmp/sa-seismic.json). The Python tables are typed separately on purpose: change both when a table changes.
- Influence lines (v2.27.0): `lib/sa/influence.ts` (`influence`, `deckOf`), `components/SaInfluence.tsx`. Any change (or an engine change): `npx tsx scripts/sa-influence-check.ts` must print ALL PASS.
- 3D engine (v3.0.0): `lib/sa/frame3d.ts` (`analyse3`, `memberAxes`, `localK3`), banded solver and `rcm` in `lib/sa/linalg.ts`, `lib/sa/examples3d.ts`, `components/Sa3dPreview.tsx`; viewer (v3.1.0) in `components/Sa3dViewer.tsx` and `lib/sa/view3d.ts` (plain SVG: no Three.js unless Gemz approves the package). Any change (or a change to `linalg.ts` or the 2D engine): `npx tsx scripts/sa-3d-check.ts && python3 scripts/sa-3d-check.py` must print ALL PASS (the Python reads /tmp/sa-3d.json). Local y is up in the vertical plane through the member (vertical members: local z = global Z); keep this convention, saved 3D models will depend on it.
- 3D load cases, combinations and steel checks (v3.2.0): `lib/sa/design3d.ts` (`combos3`, `envelope3`, `checkSteel3`, `steelChecks3`, `from2d`); combinations come from `combosForCases` in `lib/sa/combos.ts`, shared with 2D. Any change to it, `combos.ts`, `steel.ts` or `frame3d.ts`: `npx tsx scripts/sa-3d-design-check.ts` must print ALL PASS (2D and 3D must keep giving the same answers). The 3D Vy is the force on the cut face along +y, the opposite sign of the 2D V (dM/dx); compare magnitudes.
- Audit fixes (v3.3.0): every NSCP 2015 value is cited with its section, table and printed page in a comment next to it (read from the PDF, not from memory). `combos.ts` adds Ev on D and ρ on E (`DesignOpts.ev`, `rho`, `alt`, `crackedE`; defaults Ev 0.22, ρ 1.5 until the seismic panel sets them); `lib/sa/cracked.ts` gives the cracked RC model used for E combinations, Method B periods and drift; `seismic.ts` has `rhoFor`, `rho20820`, `driftOf` and the zone 4 NP block; `design3d.ts` has `accTorsion3`; `design.ts` has `minDepth` (Table 409.3.1.1). The seismic tables in `scripts/sa-seismic-check.py` are typed separately: change both.
- Steel audit fixes (v3.4.0): NSCP 2015 Chapter 5 follows AISC 360-05, so steel clauses are cited by NSCP number (504 tension, 505 compression, 506 flexure, 507 shear, 508 combined, 503 stability, Appendix A-7 Direct Analysis Method). `lib/sa/stability.ts` gives the 2D steel forces by the Direct Analysis Method (`damRuns`, `steelChecksDam`): notional loads 0.002Yi (both ways in gravity-only combinations, and in a lateral combination when its drift ratio is over 1.5), steel E × 0.8 and I × τb (A kept so self-weight is unchanged), RC cracked, P-Δ; `checkSteel(p, len, d, dam)` then takes K = 1 and Pe1 from 0.8τbEI. `steelProps` gives tubes and pipes the design wall 0.93t (`HSS_TDES` in `library.ts`, `tnom` keeps the nominal); the analysis model and the Truss Builder catalogue keep the nominal wall. `shsSeff` (506.7-3/-4) and `CB_MAX` (506.1-1) in `steel.ts`. The 3D checks stay first order.
- RC column audit fixes (v3.4.1): `magnify` in `lib/sa/rccol.ts` uses (EI)eff = 0.4EcIg/(1 + βdns) (406.6.4.4.4a, p. 4-40); `colChecks` sets `bdns` on each demand from a dead-only first-order solve of that combination (D factor alone). A demand without `bdns` falls back to 0.6 (= old 0.25EcIg). `tieMin` (425.7.2.2, p. 4-170) is in the detailing ratio as pass or fail.
- Any engine change: run `npx tsx scripts/sa-dump.ts | python3 scripts/sa-check.py` (independent numpy solver + closed form within 0.1%, must print ALL PASS). Add a closed-form case to `SA_CASES` for every new feature.
- Editor shell (v3.6.0, SA-18): `components/SaRibbon.tsx` (toolbar groups and own line icons, `SaIcon`), `lib/sa/inventory.ts` (`materialsUsed`, `sectionsUsed` for the Materials and Sections tabs; checked in `scripts/sa-lib-check.ts`). FrameAnalyzer lays out ribbon → model name/open list → `.sa-work` grid (Model data panel `.sa-data` beside `.sa-stage`: Results for, canvas, `.sa-status`). `.wrap:has(.sa-ribbon)` widens the page to 1,560 px. Roadmap after SA-17: SA-19 draw on canvas, SA-20 supports and loads on canvas, SA-21 3D editing and saving, SA-22 3D results, SA-23 Google sign-in (invite-only kept).
- Canvas drawing (v3.7.0, SA-19): pure edits in `lib/sa/edit.ts` (`snap`, `addNodeAt`, `addMemberBetween` copies the last member's section, `removeSel`, `moveNode`, `fitCam`/`zoomAt`, undo `Hist`); UI `components/SaEditCanvas.tsx`, shown in `.sa-stage` instead of the results drawing while a draw tool (move/node/member) is on. All edits go through `upd` (table typing grouped within 0.7 s) or `edit` (one undo step each); whole-model loads call `pushHist(true)`. Tap = pointer moved < 10 px. `touch-action: none` sits on the HTML box `.sa-ed-box`, not the SVG; `.sa-ed-box` is in the dark-mode paper-island rule. Any change: `npx tsx scripts/sa-edit-check.ts` must print ALL PASS.
- Supports and loads on the canvas (v3.8.0, SA-20): `setSupport`, `addNodeLoad`, `addMemberLoad` (point at the tapped distance via `along`, distributed whole or partial, clipped to the member, zero loads refused), `LoadSpec`/`DEFAULT_LOAD` in `lib/sa/edit.ts`; tools `support` and `load` in `SaEditCanvas` with an options bar (`.sa-ed-opts`). Checked in `scripts/sa-edit-check.ts` (the portal-combos loads rebuilt with the tool give the same reactions in every combination).
- 3D editing and saving (v3.9.0, SA-21): `components/SaWorkspace.tsx` is the 2D / 3D switch on /analysis (mode in localStorage `cemp.sa.mode`; FrameAnalyzer stays mounted, hidden, in 3D mode). `components/Sa3dEditor.tsx` edits an Sa3Model in engine units (N, mm, MPa) shown as m, kN, kN·m, kN/m, ×10⁶ mm⁴; built-in 3D models, "New 3D model" (`EMPTY3`) and "Copy my 2D model" (2D draft via `from2d`) under Start from. Edits in `lib/sa/edit3d.ts` (`sec3Props` steel or RC b×h, add/remove/rename, support presets and DOF ticks, `problems3`); saving in `lib/sa/store3d.ts` (format `cemp-sa3/1` in the same `sa_models` table, no schema change; `cemp.sa.models3` / `cemp.sa.draft3` on the device; .json with `model3`). The results panel is `Sa3dResults` in `components/Sa3dPreview.tsx` (the old preview panel is gone). Member loads with no `axes` are local, as in the engine. Checked in `scripts/sa-3d-edit-check.ts` (50 checks). Not yet: 3D drawing on a canvas, 3D undo, point and partial member loads in 3D, member end hinges in 3D.
- 3D results (v3.10.0, SA-22): `lib/sa/diagram3d.ts` (`diagram3` points of one member's diagram, `stations3` 21 points plus zero-shear peaks, `scale3`, `tiny3` round-off floor so truss models draw no noise). Mz and Vy drawn along local y, My and Vz along local z, N and T along y; moments on the tension side (−y for Mz > 0, +z for My > 0). `Sa3dViewer` takes `diagram`; `Sa3dPicture` is the still drawing for print (fills as SVG attributes so WeasyPrint draws them). `components/Sa3dCalcSheet.tsx` prints through a portal box `.sa3-print` straight under `<body>`; `lib/sa/xlsx3d.ts` builds the workbook (L and combination reactions as formulas). Print and Excel buttons show only when `Sa3dResults` gets `name` (the editor passes it). Checked in `scripts/sa-3d-results-check.ts` (19 checks, LibreOffice recalculates the workbook) and the 3D sheets in `scripts/sa-print-html.ts`.
- Google sign-in (v3.11.0, SA-23): `app/login/page.tsx` "Continue with Google" (`signInWithOAuth`, PKCE, returns to `/auth/callback?provider=google&next=…`, `prompt: select_account`), shown only when `NEXT_PUBLIC_GOOGLE_SIGNIN=on`. `lib/auth-messages.ts`: `safeNext`, `callbackError` (Supabase/Google query errors → `not-invited`, `google-cancelled`, `google`, `link`), `loginMessage`; checked in `scripts/auth-check.ts`. Invite-only is enforced by Supabase ("Allow new users to sign up" off): a Google account with no invited user is refused; an invited user with the same verified email is linked to the existing account. Setup (Gemz, not code): Google Cloud OAuth client (Web; origin https://cemp.darkwizlab.com; redirect https://qzbcgwjnzwockhvimupr.supabase.co/auth/v1/callback) → Supabase Authentication → Sign In / Providers → Google (client ID and secret), keep sign-ups off, Redirect URLs include https://cemp.darkwizlab.com/auth/callback → Vercel env NEXT_PUBLIC_GOOGLE_SIGNIN=on (Production) → redeploy.
- 3D loads, pins, self-weight (v3.12.0, SA-24): `Sa3MemberLoad` adds `kind: "point"` (`at`, `Px/Py/Pz`, N, mm) and partial or trapezoidal distributed loads (`from`, `to`, `wx2/wy2/wz2`). Each load becomes a local `Seg3`; fixed-end forces by `equivalentSegs3` (point formulas, 3-point Gauss over loaded lengths, exact for linear loads); `stationOf` integrates the loads up to x (`side` −1/+1 for the two faces of a point load); `peakStations3` adds both faces of point loads, load ends and zero-shear points (sampling + bisection). `Sa3MemberForces.segs` holds the loads; `w` is now total ÷ L (only a "carries load" flag for design). Pins `ra`/`rb` release θy and θz at that end by `condense3` (static condensation; torsion kept). `selfWeight` on the model and `g` (kN/m³, default 77) on members: `withSelfWeight3` writes it out as D (truss bars half at each end) in `analyse3` and `factor3`. `from2d` now carries pins, every load and self-weight (`unsupported` is empty). Editor: member load Type (Uniform, Partial or varying, Point) with one direction for partial and point; Pinned at a/b; self-weight tick; γ in the member card. Checked in `scripts/sa-3d-loads-check.ts` (28 checks) and `scripts/sa-3d-design-check.ts` (all 10 2D examples and 17 validation cases now match 2D).
- Draw on the 3D view (v3.13.0, SA-25): `lib/sa/draw3d.ts` (`Plane3` floor/wallZ/wallX at a coordinate; `pickOnPlane` intersects the orthographic view ray with the plane and refuses an edge-on plane (|depth·normal| < 0.09); `snapOnPlane`; `nodeAtScreen`/`memberAtScreen` pick in drawing units; `nodeAt3` reuses a node within 1 mm; `moveNode3`; `copyFloorUp` copies a level's nodes, in-floor members and their loads up, with unpinned columns using an existing vertical member's section; `levels3`). `components/Sa3dDrawCanvas.tsx` (tools Turn, Node, Member, Move, Delete; drag on the background turns the view; tap < 8 units; Esc ends a member chain; grid drawn on the plane). In the editor as "Draw on the 3D view" with Copy floor up. No undo yet (SA-26). Checked in `scripts/sa-3d-draw-check.ts` (30 checks).
- Undo and quick setup in 3D (v3.14.0, SA-26): `Sa3dEditor` keeps a `Hist<Sa3Model>` (generic `remember`/`undo`/`redo` in `lib/sa/edit.ts`): `upd` groups table edits < 0.7 s apart, `edit` is always a step, `live` is no step (rest of a Move drag). `Sa3dDrawCanvas` takes `edit` and `live`, and has Support and Load tools (`tapLoad3` in `lib/sa/draw3d.ts`: node force in kN or member uniform global load in kN/m). `lib/sa/grid3d.ts`: `parseSpans`, `gridProblems`, `gridFrame` (ids like the built-in models: A1-0, CA1-1, BXB1-1, BZA2-1), `gridSummary`; the editor's "Make a grid frame" panel. Checked in `scripts/sa-3d-undo-check.ts` (40 checks).
- Pinch and saved panels (v3.15.0, SA-27): `lib/sa/panels.ts` (`SecondUi`, `ModalUi`, `SeisUi`, defaults, `parsePanels` clamps everything, `panelsToSave` keeps only non-defaults). `UModel.panels` exists only in saved copies: `FrameAnalyzer` strips it with `takePanels` on draft restore, Open and Upload, and adds it with `withPanels` on Save, device save, Download and the draft. `parseModel` keeps it checked. Pinch: `pinchCam` in `lib/sa/edit.ts`, used by `SaEditCanvas` (pointer map, pinch cancels the drag); `Sa3dDrawCanvas` pinches `zoom`. Checked in `scripts/sa-panels-check.ts` (17 checks).
- Plan and version map: SA-01..SA-17 (v2.14.0 → v3.2.0) in the "CEMP Structural Analysis module: build plan" doc; step codes stay fixed, version numbers shift if other releases come between.


## Government costing (v3.5.0)
- `Costing.kind` (`private` | `govt`, default private) and `Costing.tools` (minor tools % of labour, added to equipment). Govt: VAT inside each item (`ItemCost.vatAmt`, `lump` = base + VAT, total = Σ lump); private: VAT once on the subtotal. `ItemCost.base` is the before-VAT lump sum.
- DUPA view `components/DupaTable.tsx`; Excel DUPA sheet in `lib/quote-xlsx.ts` (Cost build-up columns J equip, K tools, L direct, M before VAT, N VAT, O amount).
- Ceilings `MARKUP_CEILINGS` / `ceilingCheck` in `lib/costing.ts` are indicative (DPWH DO 29 s.2011): warn only, keep the verify note. Search for the current DPWH order before changing them.
- Any change to `lib/costing.ts` or the workbook: `npx tsx scripts/costing-check.ts && python3 scripts/costing-check.py` must print ALL PASS.
