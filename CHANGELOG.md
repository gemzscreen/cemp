# Changelog

All notable changes to CEMP Web App. Versions follow SemVer: each content batch bumps the minor version (v0.x.0), fixes bump the patch.

## v3.32.0: learning dashboard (2026-12-22)

- **Dashboard** rebuilt around learning: large tiles for Lessons (counts, and the lesson opened last) and darkwizscroll (streak, learned today), a question of the day from the flashcard decks, nine subjects, all seven games with stars, newest lessons and look-up links.
- **Subject pages** (`/subjects/<slug>`): civil engineering, construction, quantity surveying, structural engineering, project management, arithmetic and calculations, plumbing, soil works, water works and hydraulics. Each lists its lessons, worked problems, flashcards, site practice, calculators and games. Defined in `lib/subjects.ts`.
- Opened lessons are remembered on the device (localStorage `cemp.learn`), not on the account.
- darkwizscroll opens on one topic with `/scroll?topic=<id>`; the subject pages use it.
- Menu order: Learn, Reference, Estimating. Phone tabs: Home, Lessons, Games, Library, More. Structural Analysis and Estimate are tiles in the Library.
- The project figures, cost build-up and statuses from the v3.29.0 dashboard moved to the Projects page. No feature or saved project was removed.
- No migration.

## v3.31.0: plumbing sizing estimators (2026-12-22)

- **Sanitary drainage sizing** (`/estimate/est-sanitary`): fixture counts for the ground floor and the upper floors (one stack), floors, storey height, trap arm, branch and building drain lengths, slope. Gives the drainage fixture units (UPC Table 702.1, private), the smallest ground and upper branch (Table 703.2 horizontal, never smaller than the largest trap; no WC on 50 mm, at most 3 on 75 mm), the soil stack (vertical column, at most 4 WC on 75 mm, never smaller than its branch), the building drain (2 %, or 1 % at 0.8 of the capacity for 100 mm and up; never smaller than anything above it) and its fall. Trap arm length checked against Table 1002.2 (water closet 1.83 m). Vents are not sized and the tool says so.
- Bill of materials: uPVC S-1000 pipe by size in stock lengths with a cutting allowance, a wye per fixture on its branch, wyes into the building drain, a sanitary tee per upper floor and a long-sweep bend at the stack base, P-trap and elbow per fixture (not water closets or floor drains), closet bends, floor drain bodies, cleanouts (stack base, drain head, every 15 m) and solvent cement (one can per 30 joints).
- **Cold-water supply sizing** (`/estimate/est-water-line`): fixture counts, pressure at the meter, rise to the highest fixture, longest run, building supply, main and branch lengths. Gives the WSFU (Table 610.3; hose bibbs 2.5 then 1.0), the pressure left, the Table 610.4 column (¾″ meter), the building supply (¾″ minimum), the main and each fixture's branch. Checks: pressure inside the table (below 207 kPa the 30–45 psi row is used and the check fails; over 552 kPa a pressure-reducing valve), the ¾″ meter's capacity. Bill: PPR PN20 pipe by size, tees, elbows, female adaptors, main ball valve and union.
- Both are in `lib/calc/plumbing.ts` and read the Pipe Puzzle tables (`lib/pipe`, `lib/pipe/supply`), registered in CALCS, with sketches, icons and plumber + helper labour presets (3 fixture drains or 4 water outlets a day: verify).
- Checked by `npx tsx scripts/plumbing-dump.ts | python3 scripts/plumbing-check.py` (tables typed again in inches, psi and feet; 8,000 random houses, every size, check, pipe count and main fittings; 0 mismatches).
- Prices are not built in: price the material keys in My rates or on the project. Check them against a current canvass.

## v3.30.0: soils, water, steel and site money (2026-12-22)

- **Learn** (content batch, status review): eight lessons (isolated footing, retaining wall, column buckling, water pressure, cutting bars, formwork pressure, progress billing, earthwork volumes), three pages with eleven worked problems (hydraulics, soil mechanics, steel), four flashcard decks (63 cards: Building Code and accessibility, contracts and billing, math and mechanics, roads and pavements).
- **darkwizscroll**: 67 new cards and five new topics (Soils & Earthworks, Water & Drainage, Roads, Running the Site, Building Code), three deep dives (reading a soil report, getting paid, the rainy season) and three drawings (wall pressure, tank head, pavement layers). Roadmap notes updated; procurement now points to RA 12009.
- **darkwizscroll on phones**: a card taller than the screen lost its title and could not be scrolled back up to it. It now starts at the top (about 100 cards on a 375 × 667 screen).
- Hand-worked numbers are recomputed by `scripts/learn-check-3-30.py`. Contract terms, Building Code, accessibility and road values carry a "verify" badge or edition note.
- No migration.

## v3.29.0: new dashboard and sidebar (2026-12-22)

- **Dashboard** (`app/(app)/page.tsx`): key figures (estimated value, quoted value, materials priced, structural models), the latest project with its total, cost build-up bar, items and next step, a project register with statuses, Needs attention, saved structural models and Learn. New accounts see three set-up steps.
- **Figures** come from `lib/dashboard.ts`, which calls `buildQuote`, so they match the project page and the quotation. Pesos and Brunei dollars are never added together. "Changed since quote" compares today's total with the last issued revision.
- **Sidebar** (`components/SideNav.tsx`) from 861 px: Work, Reference, Learn, Review and More, with labels from 1,200 px and icons only below that, on Structural Analysis, or when folded (kept on the device). Phones keep the five tabs.
- **Search**: `/` puts the cursor in the top-bar search (`components/SearchBox.tsx`).
- **Typeface**: IBM Plex Sans through `next/font` (served from CEMP, works offline, carries ₱). Quotations and printed calculation sheets keep their old typeface so their page breaks don't move.
- No migration.

## v3.28.0: Pipe Puzzle water supply (2026-12-22)

- **Pipe Puzzle, levels 6 to 9: cold-water supply** (`/games/pipe?l=6`). Size every pipe from the meter to the fixtures: building supply, mains, branches and fixture branches, ½″ to 1½″ PPR. Each pipe carries the water supply fixture units (WSFU, UPC Table 610.3, private use; hose bibbs 2.5 for the first and 1.0 for each one after) of everything beyond it. The allowed WSFU comes from UPC Table 610.4 for a ¾″ meter: the pressure range is the pressure at the meter less 9.81 kPa per metre up to the highest fixture, and the length column is the first one not shorter than the longest run from the meter. Building supply ¾″ minimum. Levels: bungalow (the ¾″ rule bites before the load does), two baths on a 29 m run (100 ft column), an upstairs bath at 300 kPa (drops to the 30–45 psi range), a duplex on one meter 30 m away (1¼″ main). The sizing table is in the game with the level's range and column picked out.
- Engine `lib/pipe/supply.ts` and levels `lib/pipe/supply-levels.ts` (pure TS). `components/PipeGame.tsx` picks the drainage or the supply game by level; both list every level. Scores use the existing `pipe` game key, so no migration.
- Checked by `npx tsx scripts/pipe-supply-dump.ts | python3 scripts/pipe-supply-check.py` (tables typed again in psi and feet; 12,000 random layouts, 0 mismatches; brute-force cheapest layout on every level). Drainage check unchanged and still passing.
- Prices: PPR PN20 ½″, ¾″ and 1¼″ from the Pakyawan Guide price list (₱179, ₱268 and ₱660 per 3 m); 1″ and 1½″ are indicative. Fittings are not counted. Check against a current canvass. Many PH water districts fit ½″ meters and give less than 207 kPa; the rules note says so.

## v3.27.0: Splice Zone, more to learn, more to scroll (2026-12-22)

- **Splice Zone** (`/games/splice`, six levels): add laps so every piece fits the stock bar, then slide them to where the code and the moment diagram allow. Class B lap from the shared calculator, hinge zones and center half from NSCP 418.6.3 and 418.7.4, hoops along the lap, staggered groups. Engine `lib/splice`; checked by `scripts/splice-check.py` (2,432 checks: 400 random layouts per level against a separate Python version, and an exhaustive search for the cheapest layout).
- **Learn** (content batch, status review): seven lessons (load takedown, shear and moment, lap splices, mix water, earthquake force, crashing a schedule, drawing to price), three pages with ten worked problems, five flashcard decks (73 cards). Hand-worked numbers recomputed by `scripts/learn-check.py`.
- **darkwizscroll**: 42 new cards (numbers, myths, site scenarios, step cards, quizzes, history).
- **Game scores**: if the database refuses one game's scores, the scores of the other games are still sent.
- Migration `20261222120000_v3_27_0_game_splice.sql` lets the database accept Splice Zone scores. Until it is applied, those scores wait on the device.

## v3.26.0: new look and guided review (2026-12-22)

- **Navigation**: `components/SideNav.tsx`, five places (Home, Estimate, Analyse, Library, More): a tab bar along the bottom on phones, a 92 px rail on the left from 861 px. It replaces the top menu bar and hamburger (`HeaderNav` removed). `/library` holds the modules, darkwizscroll, Games and the topic tree; `/more` holds settings, records, admin and the display switch.
- **Home** opens with the last project (materials priced so far), a To do list (reviews, releases to sync, projects without a quotation, Brunei panels) and ways to start. The release note is one line that can be closed.
- **Guided review** `/admin/review/guided`: one waiting entry at a time with the clause summaries beside it. Approve and next, Edit, Back to draft, Previous, Skip, and Undo after an approval. Approvals go through the same database publish gate as before.
- **Projects on phones**: the bill of materials is one row per material; the total and the next step stay above the tabs ("Save prices" while there are unsaved prices, otherwise "Quotation").
- **Structural Analysis on phones**: example, drawing and result buttons first, then the toolbar, the model name and the model data.
- **Faster after a button press**: a page could wait up to 15 seconds before it showed the result of an approval (React had the new page ready but did not draw it). `components/FormNudge.tsx` in the app layout makes it draw at once, for every form.
- Offset shadows and the grid background are gone; the page ground is a cool light grey.

## v3.25.0: audit fixes: Night mode, calculators, dates (2026-12-22)

From an audit that opened every page in a real browser (computer and 375 px phone, light and Night) on a local copy of the database.

- **Night mode**: many surfaces kept a light background under light text. Fixed for main buttons (now gold), table headings and highlighted rows, bills of materials, the costing and quotation tables, practice cards (do / avoid), code labels, warnings, the admin bar, the release gate, loading bars and empty boxes, and formulas (KaTeX printed dark on dark). Tints are now `var(--tint…, <light value>)` and text colours `var(--t-…, <light value>)`: the variables exist only in Night mode, so the light theme is unchanged apart from the points below.
- **Beam capacity tool** (`beam-flexure-analysis`): when the steel doesn't reach fy (over-reinforced section), Mn now uses fs = Es·εt from strain compatibility (NSCP 422.2) and says so. Before, it used fy and gave too much: b = 300 mm, d = 450 mm, 8-25 mm, f'c 21, fy 415 showed φMn = 315.5 kN·m and is 279.7. Sections whose steel yields give the same answers as before. RC beam design in Structural Analysis (`lib/sa/rc.ts`) and the Beam Optimizer game (`lib/beam`) had the same formula and now use the same `flexure`; those sections already failed there on εt < 0.004, so no pass or fail changes, only the capacity and ratio shown. Best answers of the game are unchanged.
- **Beam design tool**: "Bars fit in width" was always ticked. It's now a check of one layer (40 mm cover, 10 mm stirrups, clear gap the larger of 25 mm and db).
- **Blank and negative inputs**: `runCalc` (`lib/calc/core.ts`) is the one way the tool pages, estimators, project saves and the API run a calculator. A blank box used to count as 0 and show "Infinity mm"; negatives gave negative quantities that could be saved to a project. Each now gets a message naming the box. The API answers 422 with that message.
- **Projects**: removing an item no longer risks wiping the item list when the read before it fails. Failed removals and deletions show the error. Negative unit prices are ignored.
- **Dates and times** on server pages were in UTC, 8 hours behind Brunei and the Philippines, in US order. `lib/when.ts` prints them in UTC+8 (22 Dec 2026, 15:43).
- **Admin**: "Record all N releases without content" records the waiting app-only versions in one step, so What's new and Releases catch up. Batches with content still sync one by one.
- **Smaller**: review badges no longer cover card titles, Library and Admin menus stay on one line, the lumber estimator fits a phone, a wrong address keeps the header and menu, and sign-in returns to the full address (with ?l=3 and the like).
- Checks: new `scripts/calc-guard-check.ts`. `scripts/sa-rc-check.py` now finds the neutral axis by bisection, independent of the app's formula. The frame solver is unchanged.

## v3.24.0: Structural Analysis, wind loads in 3D (NSCP 207), SA-35 (2026-12-20)

- **Wind forces panel** in the 3D editor (`lib/sa/wind3d.ts`, `components/Sa3dWind.tsx`): the main wind-force resisting system of an enclosed rigid building by the directional procedure of NSCP 2015 Section 207B (ASCE 7-10 Chapter 27, Part 1), walls only:
  - V, the basic wind speed, typed in (km/h) from Figure 207A.5-1 for the site and risk category; Kd = 0.85 (Table 207A.6-1); Kzt typed in, 1.0 for flat sites (207A.8); G = 0.85 for a rigid building (207A.9.1).
  - Kz = 2.01 (z/zg)^(2/α), taken at 4.6 m below that height, with α and zg for exposure B (7.0, 365.76 m), C (9.5, 274.32 m) or D (11.5, 213.36 m) (Tables 207A.9-1 and 207B.3-1).
  - qz = 0.613 Kz Kzt Kd V² (N/m², V in m/s; eq. 207B.3-1).
  - Wall pressure coefficients (Figure 207B.4-1): windward 0.8 with qz; leeward −0.5 for L/B up to 1, −0.3 at 2, −0.2 at 4 and more (straight lines between), with qh. Internal pressure acts on both walls and cancels in the net force.
  - Each level carries the walls from halfway down to halfway up, B ∫ (0.8 G qz + G|Cp| qh) dz by Simpson's rule. The strip below the first level goes straight into the supports. The minimum is 0.77 kPa times B × h (207B.4.7), and the forces are raised when below it. B and L come from the frame's plan size.
  - Shown line by line with the clause, table and equation numbers, and a table per level (strip, Kz, qz, windward pressure, force).
- **Put these in as load case W**: one force per node at each level, shared equally, marked as the panel's, so putting them in again replaces them and "Take the wind forces out" removes only them. Other W loads in the model stay. The combinations already take W both ways. Work out the other direction separately.
- The panel's settings are saved with the 3D model. The calc sheet prints a wind section, and the Excel file gets a "Wind" sheet whose qz are live formulas of V, Kz, Kzt and Kd (yellow input cells).
- Not in this version: roof pressures (uplift), the eccentric wind load cases of Figure 207B.4-8, components and cladding, flexible buildings (a note shows when h is over 18 m), and wind on the 2D page. Gemz to check V for the site, the exposure, and every table and equation number against his code copy.
- Checks: new `scripts/sa-3d-wind-check.ts` (25 checks). It covers Kz against the published table for exposures B, C and D; qz by hand (2.318 kPa at 10 m, 240 km/h, C); leeward Cp; a two-storey frame whose level forces match an independent integration and whose base reactions take them; the strips; the minimum; wind along Z; replacing; saving; bad settings; and the Wind sheet's qz recalculated in LibreOffice. The print check's RC building now prints a wind section. All SA checks, print check, check-content, audit and build pass. Not tried in a real browser here.

## v3.23.0: Structural Analysis, torsional amplification and orthogonal effects in 3D, SA-34 (2026-12-20)

- **Torsional amplification Ax** (NSCP 2015 Sec. 208.5.1.4, eq. 208-7; UBC 97 eq. 30-16). When you pick the ±5 % accidental torsion on the 3D results, CEMP solves load case E with it and finds, at each level and for each force direction, the storey drift at the two ends of the level across the force. Storey drift is the movement less the movement of the level below, signed along the force. Where the larger end drift is more than 1.2 times the average of the two ends (torsional irregularity, Table 208-10 type 1), that level's torque is multiplied by Ax = (δmax / 1.2δavg)², from 1 up to 3.0. Ends moving opposite ways give a small average and so a large Ax. A table under the torsion option shows each level's end drifts, δmax/δavg and Ax, and the label of the loads shown adds "× Ax" when any level is amplified. Gemz to check the equation number and Table 208-10 against his code copy.
- **Orthogonal effects** (208.7.1; UBC 97 1633.1): a new choice in the 3D seismic panel, "Orthogonal effects": none, + 30 % along the other direction, or − 30 %. With it, the forces put in as load case E are 100 % of the forces along the chosen direction plus 30 % of those along the other, worked out with the same procedure and settings, and ρ is the larger of the two directions'. The earthquake combinations already reverse E as a whole, so run it from X and from Z with both signs to cover the four cases. The choice is saved with the model, and the calc sheet says when it's in use. Drift is still from the main direction's forces alone.
- Checks: new `scripts/sa-3d-ax-check.ts` (16 checks). A symmetric frame is regular (Ax = 1, unchanged model). A frame stiff on one side and flexible on the other gets Ax = (δmax/1.2δavg)², and the torque added is exactly Ax × 5 % × B × F. Ax is capped at 3.0, with regular and irregular cases checked by hand. The 100/30 loads sum to V along the direction and ±0.3 V(other) across it, ρ is the larger, and the setting is saved. All SA checks, print check, check-content, audit and build pass. Not tried in a real browser here.

## v3.22.0: Structural Analysis, Direct Analysis Method in 3D, SA-33 (2026-12-20)

- **Steel checks by the Direct Analysis Method in 3D** (`lib/sa/dam3d.ts`), NSCP 2015 Appendix A-7 (p. 5-156), as the 2D page does. The forces come from a second-order (P-Δ) analysis about both axes. Notional loads Ni = 0.002Yi go at every node not held vertically, where Yi is the factored gravity load there, shared from the members as on a simple span (A-7.3 item 2). Steel members take 0.8EA and 0.8τbEI about both axes, with τb = 1 for Pr/Py ≤ 0.5 and 4(Pr/Py)(1 − Pr/Py) above, repeated until τb settles (A-7.3 items 3 and 4). RC members are cracked. K = 1, and B1 for each member's own bulge uses Pe1 from the reduced stiffness about each axis (A-7.1).
- **Notional load directions**: in 3D the frame can sway along X or Z, so each gravity-only combination runs four times, with the notional loads along +X, −X, +Z and −Z (A-7.2: the direction that adds most to the destabilising effect). A combination with wind or earthquake takes them along its lateral load when its second- to first-order drift ratio is over 1.5 (503.2.2). Otherwise it takes none, as on the 2D page.
- **On the page**: a tick, "Steel checks by the Direct Analysis Method", above the steel checks. It's on by default for models up to 120 members and off above that, because each combination is solved several times over. A line gives the number of runs, the largest drift ratio and the least τb. When a run doesn't solve (past buckling with the reduced stiffness), the page says which one and why. The calc sheet and the Excel file use the same choice.
- **Fix**: the 3D steel interaction (508.1) showed an empty ratio when the axial force was above the weak-axis Euler load Pe1y and the member had no weak-axis moment, so B1y was infinite. With no My the weak-axis term is now zero. This could happen with the reduced stiffness of the Direct Analysis Method, and with first-order forces on very slender members.
- Checks: new `scripts/sa-3d-dam-check.ts` (15 checks). The 2D portal and a portal with 12 times the loads (τb below 1), brought into 3D, give the 2D page's DAM steel ratios member by member, and the same drift ratio and τb. It also covers the four notional-load runs of each gravity-only combination, the notional load being 0.002 × the gravity above the supports and the base reactions taking it, notional loads in lateral combinations only above a 1.5 drift ratio, and the steel building (every run solves, τb in (0, 1], K = 1 in every check). The print check's 3D steel sheet now prints the DAM checks. All SA checks, print check, check-content, audit and build pass. Not tried in a real browser here.

## v3.21.0: Structural Analysis, 3D design and seismic on the calc sheet and in Excel, SA-32 (2026-12-20)

- **3D calc sheet**: a new section with the RC beam and column design (bars, ratio, what governs with its clause, and the combination for each member, then any warnings), after the steel checks. When the seismic panel's forces are switched on, another section prints the seismic forces along the chosen direction: the working line by line for the static procedure (208.5.2), or the spectrum, modes and scaling for the response spectrum (208.5.3), then the storey forces and shears and the storey drift table (208.6.4, 208.6.5).
- **3D Excel workbook**: a "Design" sheet, with one row per steel and RC member: kind, section, bars, ratio (red when over 1), what governs, clause and combination. Also a "Seismic" sheet with the levels, weights and forces, the storey shears as live running sums, and the drift table.
- The design on the sheet and in the workbook uses first-order forces, as the page does unless you tick Use the second-order forces. The seismic section and sheet follow the panel's saved settings, so they match what the panel shows.
- Checks: new `scripts/sa-3d-sheet-check.ts` (14 checks). It covers the RC building's Design rows matching the page (kind, ratio, combination, bars); the Seismic sheet's base shear recalculated in LibreOffice to the panel's V; the steel building's Design rows; no Design or Seismic sheet when there's nothing to show; and `seis3Of` matching the panel for static and response spectrum. The print check has a new job, the RC building with the seismic forces along Z. All SA checks, print check, check-content, audit and build pass. Not tried in a real browser here.

## v3.20.0: Structural Analysis, RC design in 3D, SA-31 (2026-12-20)

- **RC beams in 3D** (`lib/sa/rc3d.ts`, under the steel checks on the 3D page): members closer to horizontal with an RC rectangle are designed for Mz and Vy with the 2D beam design (422.2, 409.6, 422.5, 425.2.1). The section's h is along the member's local y, so a 2D frame brought into 3D gets exactly the 2D bars and ratios. New: the torsion threshold, Tth = 0.083λ√f'c (Acp²/pcp) √(1 + Nu/(0.33Ag√f'c)) and φ = 0.75 (422.7.1, Table 422.7.4.1a). Below it torsion may be neglected; above it the ratio goes over 1 and a warning says torsion bars are needed (422.7.6), which aren't designed here. A warning also shows when weak-axis bending |My| is more than 10 % of φMn, since beams are designed for Mz only.
- **RC columns in 3D, both axes**: members closer to vertical are checked with the 2D column design about each axis. The section is turned a quarter turn for the y axis, with the side-face bars becoming the faces. Each axis has its own non-sway magnifier with k ℓu (kx·L about z, the out-of-plane length about y) and βdns from the dead load (406.6.4). Biaxial bending:
  - one moment zero: the uniaxial P-M check, the same as the 2D page;
  - Pu ≥ 0.1 f'c Ag: the reciprocal load method (Bresler), 1/φPni = 1/φPnx + 1/φPny − 1/φPo with φPo = 0.65 Po, and Pu ≤ φPn,max;
  - below that, or in tension: the straight line Mcx/φMnx + Mcy/φMny ≤ 1, with the demand scaled to the surface as the uniaxial check does, so it meets the uniaxial ratio as My goes to zero.
  NSCP 2015 has no clause of its own for biaxial bending of columns. These are the usual methods (ACI 318-14 commentary R22.4, PCA Notes). Gemz to confirm they're what he wants used. Shear Vy and Vz are each checked on their own, plus the torsion threshold and the 2D detailing limits.
- **Bars**: designed as on the 2D page (the least steel that passes, ties at the widest 25 mm step that passes shear both ways). Bars set on a 3D member (`rc`, `col`) are kept and saved with the model, and a 2D model brought into 3D keeps its bars. There's no editor field for them in 3D yet.
- **Second order**: with Use the second-order forces ticked, the RC design uses the P-Δ forces and leaves out the sway warning, as on the 2D page.
- **New 3D example**: "RC building, 2 × 1 bays, 2 storeys (RC design)": 400 × 400 columns, 300 × 600 beams, f'c 28, floors and roof loaded as the grid-frame maker does, wind in X, earthquake in Z.
- Checks: new `scripts/sa-3d-rc-check.ts` (27 checks). They cover the 2D RC frame in 3D (every beam and column gets the 2D bars, ratio and governing combination); the torsion threshold by hand (6.176 kN·m for 300 × 500, f'c 28); the turned section; Bresler exactly and its limit as My → 0; the straight line and its limit as My → 0; tension; the RC building (every member passes, columns bending both ways, ρg ≥ 1 %); bars set on members kept and saved; and a column given the beam role. All SA checks, print check, check-content, audit and build pass. Not tried in a real browser here.
- Not in this version: the RC design isn't on the 3D calc sheet or in the 3D Excel file yet (SA-32), there's no 3D editor field for bars or for the beam/column role, and RC beam deflection and minimum depth aren't checked in 3D.

## v3.19.0: Structural Analysis, influence lines tidy-up, SA-36 (2026-12-20)

- **Influence line settings saved** with the model: open or shut, response, component, node or member, the section's share of the length, the load path, and P and w. They're kept in your account, on this device, in the .json file and in the draft, and read back in range. A node or member that no longer exists falls back to the first support, node or member, and deleted members drop off the load path. Models saved before this version open with the defaults.
- **Your own live load**: type a moving point load P (kN) and a uniform load w (kN/m) in the panel to get the largest and smallest effect. Largest = P × max(largest ordinate, 0) + w × positive area; smallest = P × min(smallest ordinate, 0) + w × negative area. So w is put only where the line has the sign wanted, which is how you find the pattern live load on a continuous beam. P and w are used as typed, downward. Factor them yourself.
- **On the calc sheet and in Excel**: when the panel is open, the printed calc sheet gets a section with the drawing, the ordinates and areas, and the P and w working. The Excel file gets an "Influence line" sheet with the ordinates and areas as values, P and w as input cells, and the largest and smallest effects as live formulas, so a different load can be tried in Excel.
- Checks: new `scripts/sa-il-use-check.ts` (24 checks). They cover a simply supported beam (RA = P + wL/2, mid-span M = PL/4 + wL²/8, and the same from a direct analysis); a two-span beam (w on the positive part of the mid-span M line equals w on span 1 only, and the support M from w on the negative part is −wL²/8); falling back when ids are gone; reading saved settings in range; and the Excel sheet recalculated in LibreOffice to the page's values. The print check now prints the influence line on the beam and frame sheets. All SA checks, print check, check-content, audit and build pass. Not tried in a real browser here.
- Version numbers: this is SA-36 on the list but takes v3.19.0, the next number after SA-30. SA-31 to SA-35, if built, take the numbers after it.

## v3.18.0: Structural Analysis, response spectrum in 3D, SA-30 (2026-12-20)

- **Response spectrum analysis** in the 3D seismic panel (Procedure: Response spectrum, NSCP 2015 Sec. 208.5.3; `rsa3` in `lib/sa/seismic3d.ts`). The design spectrum is Figure 208-3: Ca at T = 0, rising to 2.5 Ca at T0 = 0.2 Ts, flat to Ts = Cv / (2.5 Ca), then Cv / T, times I / R. The modes are those of the cracked structure (0.70 Ig RC columns, 0.35 Ig beams, 208.6.2), up to 30, with a note when they carry less than 90 % of the mass along the direction (208.5.3). Each mode's nodal forces are m·φ·Γ·Sa·g, and the storey shears are combined by CQC with 5 % damping.
- **Scaling** (208.5.3.5): the dynamic base shear is raised, when it's lower, to 90 % of the static base shear (Regular) or 100 % (Irregular), using the static settings above it. It is never lowered. Gemz to check the rule and what counts as regular (208.4.4) against his code copy.
- **Storey forces from the dynamic analysis**: the differences between the combined storey shears, scaled and shared by the nodes' weights. They go in as load case E with the same button as the static forces, with Ev and ρ, and the storey drift is worked out from them.
- **3D seismic panel settings saved** with the 3D model: modal on or off, seismic on or off, procedure, direction, regular or irregular, and every seismic input. They're kept in your account, on this device, in the .json file and in the draft, and read back in range. Models saved before this version open with the defaults.
- **Fix**: the 3D modal analysis now returns only as many modes as there are free movements with mass. Before this it could list extra round-off modes with T ≈ 0 on small models.
- Checks: new `scripts/sa-3d-rsa-check.ts` (26 checks). They cover the spectrum's branches; CQC (full correlation at equal frequencies, close to SRSS far apart); a single weight on a cantilever (V = W·Sa(T)·I/R exactly, all the mass in one mode); the steel building both ways (mass share, storey forces adding up to V, base reactions, drift, 90 % and 100 % scaling, never lowered); and saving the settings. All SA checks, print check, check-content, audit and build pass. Not tried in a real browser here.

## v3.17.0: Structural Analysis, modal and seismic in 3D, SA-29 (2026-12-20)

- **Modal analysis in the 3D editor** (new panel "Modal analysis and seismic forces", `lib/sa/modal3d.ts`): periods, frequencies, the main direction and the effective mass in X, Z and Y for up to 12 modes, with running totals (90 % shown in green). Mass comes from the dead loads, a share of the live load and, if ticked, self-weight. It is lumped at the nodes as the downward reactions the loads would make with every node held (so a uniform load gives wL/2 to each end), and acts along X, Y and Z. Rotations carry no mass. Members aren't split: with the mass at the nodes, each member's stiffness is exact.
- **NSCP 2015 Section 208 static lateral forces in 3D**, along X or along Z (`lib/sa/seismic3d.ts`), with the same inputs, coefficients and limits as the 2D panel: zone, soil, near-source type and distance (Tables 208-4 to 208-8), occupancy (I), system (R and Ct, Tables 208-11A and B, refused when not permitted in zone 4), ρ (eq. 208-20). V by 208-8 between 208-9 and 208-10, and 208-11 in zone 4; Ft when T > 0.7 s; storey forces by 208-15, shared by the nodes' weights. The working is shown line by line with the clause numbers.
- **Method B period** from the 3D modal analysis: the mode with the most effective mass in that direction, with RC members cracked (0.70 Ig columns, 0.35 Ig beams, 208.6.2), capped at 1.3 TA in zone 4 or 1.4 TA in zone 2 (208.5.2.2).
- **Storey drift** along the force (208.6.4, 208.6.5): Δs from the design forces alone with ρ = 1 and cracked RC, ΔM = 0.7RΔs (208-21), against 0.025 hs (T < 0.7 s) or 0.020 hs.
- **Put these in as load case E**: one force per node, marked as the panel's, so putting them in again replaces them and "Take the seismic forces out" removes only them. Ev = 0.5 Ca I and ρ go into the earthquake combinations (208.6.1), and they're saved with the model. Accidental torsion stays the ±5 % option above the results (208.5.1.3). Forces act one way; the combinations add the reverse. Check the other direction separately.
- The panel's settings aren't saved with the 3D model yet.
- Checks: new `scripts/sa-3d-seismic-check.ts` (25 checks). They cover a cantilever with a weight on top (both sway periods against 2π√(mL³/3EI), 100 % mass in one mode, the vertical mode against 2π√(mL/EA)); the weight against the dead load, and self-weight and live share; upward loads carrying no mass; two 2D models brought into 3D giving the 2D panel's W, TA, V, governing equation and every storey force; the steel building along X and Z (V all along the right axis, base reactions carrying it, accidental torsion summing to zero, drift by 208-21, Method B capped); replacing the forces; LRFD 5 becoming (1.2 + Ev)D + ρE; saving; cracked RC; and refusals. All SA checks, print check, check-content, audit and build pass. Not tried in a real browser here.
- Response spectrum analysis (208.5.3) is not in this version.

## v3.16.0: Structural Analysis, P-Δ and buckling in 3D, SA-28 (2026-12-20)

- **Second-order (P-Δ) analysis in 3D** (new section under Combinations, envelope and steel checks, `lib/sa/second3.ts`): every LRFD combination is solved again with each member's geometric stiffness for its axial force from the solve before, until the axial forces settle, so the sway in X and Z picks up the P-Δ effect. The table gives the sway amplification at the node that moves most sideways, the number of solves, and whether it settled. Past the buckling load it says the solve has no stable answer.
- **Buckling load factor λ in 3D** for every LRFD combination, from K φ = λ(−KG) φ with KG from the first-order axial forces, beside the 1/(1 − 1/λ) estimate of the amplification. Each frame member is split into 2 elements, so a member buckling between its ends is found within about 1 % (0.75 % for a pinned column); truss bars stay one element. Pinned member ends are kept. Up to 1,500 unknowns; above that the P-Δ results still show.
- **Geometric stiffness** (`geoK3` in `lib/sa/frame3d.ts`): the 2D one in each bending plane (McGuire, Gallagher and Ziemian, eq. 9.18, flexural terms), and N/L across for truss bars. The torsion term is left out on purpose: without warping stiffness it would show W shapes twisting at loads far below their real torsional buckling load. Torsional and lateral-torsional buckling stay with the member checks (NSCP 505.4 and 506.2).
- **Reduced stiffness** tick (on by default): steel 0.8 E, so 0.8 EA and 0.8 EI (NSCP Appendix A-7.3, AISC 360 C2.3, τb = 1); RC columns (vertical members) 0.70 Ig and RC beams 0.35 Ig about both axes (NSCP 406.6.3.1.1). Custom values are left as entered.
- **Use the second-order forces** tick: the LRFD runs in the envelope and the steel checks then carry the P-Δ forces. B1 still covers each member's own bulge (P-δ). Notional loads and out-of-plumb aren't added. The calc sheet, print and Excel still show first-order results.
- Checks: new `scripts/sa-3d-second-check.ts` (24 checks). They cover Euler loads for pinned, fixed-free and pinned-end columns (weak and strong axis); 2D models brought into 3D giving the 2D P-Δ moments and sway (to 1e-11) and the same λ; the cantilever amplification against 1/(1 − P/Pcr) (1.246 against 1.250, 1.979 against 2.000); tension stiffening; a square tube swaying the same along X and Z; reactions still adding up to the loads after P-Δ; all 13 steel building LRFD combinations (lowest λ 4.87); and the reduced stiffness. All SA checks, print check, check-content, audit and build pass. Not tried in a real browser here.

## v3.15.0: Structural Analysis, pinch-zoom and saved panel settings, SA-27 (2026-12-20)

- **Pinch to zoom** with two fingers on the 2D drawing canvas: it zooms about the point between your fingers and moves the view with them, so that point stays under your fingers (`pinchCam` in `lib/sa/edit.ts`). Pinch also works on the Draw on the 3D view canvas (about the middle of the view). A pinch never counts as a tap, so it doesn't add a node or a member. The wheel and the + and − buttons still work, and the 3D results view already had pinch.
- **Panel settings saved with the 2D model**: the second-order panel (on, reduced stiffness, use the P-Δ results), the modal panel (on, self-weight, live share, number of modes) and the seismic panel (on, zone, soil, near-source type and distance, importance, system with R and Ct for Other, Method A or B, mass, ρ). They're kept in your account, on this device, in the .json file and in the draft on this device, so a reload no longer resets them. Opening a model brings back its settings. Changing a setting isn't an undo step, as before.
- Settings are read back in range: unknown choices fall back to the defaults, the live share stays between 0 and 1, modes between 1 and 20, and ρ between 1.0 and 1.5 (eq. 208-20). R and Ct are kept only for an Other system, since a listed system takes them from Tables 208-11A and 208-11B. Models saved before this version open as before, with the default settings. No database change: settings go in the model's saved JSON.
- Checks: new `scripts/sa-panels-check.ts` (17 checks). It covers the defaults, a save and reopen of every setting, an Other system's R and Ct, bad and out-of-range values, an unreadable settings block, and the pinch keeping the point under the fingers, also past the zoom limit. All SA checks, print check, check-content, audit and build pass. Pinch not tried on a real phone here.

## v3.14.0: Structural Analysis, undo and quick setup in 3D, SA-26 (2026-12-20)

- **Undo and Redo in the 3D editor**: buttons beside Save, and Ctrl+Z (Cmd+Z), Ctrl+Y or Ctrl+Shift+Z when you're not typing in a box. Up to 100 steps. Every tap on the 3D view is one step, and a drag with Move is one step however far it goes. Copy floor up, Make the frame, Start from and opening a model are each one step, so Undo brings the old model back. Typing in a table is grouped: edits less than 0.7 s apart are one step, as in the 2D editor. The 2D editor's history code (`lib/sa/edit.ts`) is now shared by both.
- **Support tool** on the 3D view: pick Fixed, Pinned, Roller (holds Y) or None, then tap a node.
- **Load tool** on the 3D view: pick a global direction (X, Y up, or Z), a value and a load case, then tap a node for a force in kN, or a member for a uniform load in kN/m over its whole length. Node loads are drawn as arrows, or a ring when the force points along your line of sight, and loaded members as dashed lines. Partial, varying and point member loads are still set in the Member loads table.
- **Make a grid frame** (new panel in the 3D editor, `lib/sa/grid3d.ts`): bays along X and Z and storey heights in m, typed as "6, 6, 4.5" or "3 x 6"; column and beam sections from the library; fixed or pinned bases; beam line loads for floors (D, L) and the roof (D, Lr) in kN/m; wind along X per floor in kN, shared equally by that floor's nodes; and self-weight. Grid lines are lettered along X and numbered along Z, with the level after the dash (A1-0 is a base), as in the built-in models. Up to 12 bays each way, 20 storeys and 2,000 nodes. The beam loads are the line loads you work out from your floor loads and tributary widths; the maker doesn't spread area loads.
- No engine change. Checks: new `scripts/sa-3d-undo-check.ts` (40 checks). They cover undo and redo on 3D models, back to the exact starting model; the 100-step limit; tapped node and member loads, including a 4 kN/m load on a 3.5 m cantilever column (base shear wL = 14 kN, base moment wL²/2 = 24.5 kN·m); the Support tool; reading typed spans; the grid frame's counts, names, sections and loads; Σ vertical reactions equal to the total D, L and Lr loads, self-weight included; wind; symmetry; pinned bases; refusals; and the grid frame giving exactly the built-in steel building's reactions under the same dead load. All SA checks, print check, check-content, audit and build pass. Not tried in a real browser here.
- This finishes the 3D phase (SA-24 to SA-26). Not in it: P-Δ, modal and seismic in 3D.

## v3.13.0: Structural Analysis, draw on the 3D view, SA-25 (2026-12-20)

- **Draw on the 3D view** (new panel in the 3D editor, `components/Sa3dDrawCanvas.tsx`): pick a working plane (Floor at level Y, Wall at Z, the X-Y plane, or Wall at X, the Z-Y plane), its coordinate (or a level from the model), and a snap grid of 0.25 to 3 m. The grid is drawn on the plane, and nodes and members on the plane are drawn darker.
- **Tools**: Node (tap the plane to place a node), Member (tap a node or a grid point for the start, then the end; a grid point with no node gets one; it keeps drawing from the last end, and Esc stops), Move (drag a node along the plane; refused onto another node, or for a node that isn't on the plane) and Delete (tap a node, which also removes its members, support and loads, or tap a member). Turn: dragging the background turns the view with any tool. 3D, Front, Plan and Side views, zoom with the wheel, + and −, and Fit.
- A tap is put on the plane by intersecting the view's line of sight with it, so it works in any turned view. When the plane is seen edge-on (for example a floor in the Front view), the tap is refused with a note to turn the view.
- **Copy floor up**: pick a level and a storey height. The level's nodes, the members lying in it with their member loads, and (ticked by default) a column from each new node down to the one below are copied. Columns take the section of an existing vertical member and aren't pinned; copied beams keep their pins. Supports and node loads aren't copied, and nodes already at the new level are reused.
- The tables still list everything for typing exact values. Undo comes with SA-26.
- No engine change. Checks: new `scripts/sa-3d-draw-check.ts` (30 checks). They cover a tapped point coming back as itself for every view and plane, and edge-on planes refused; snapping on floors and walls; a portal drawn by slightly-off taps snapping to the exact corners and solving; node reuse; member and node picking; moves; and Copy floor up (4 nodes, 4 beams, 4 columns, loads copied, no duplicates the second time, a two-storey frame carrying 440 kN). All SA checks, print check, check-content, audit and build pass. Rendered with WeasyPrint; tapping and turning not tried in a real browser here.

## v3.12.0: Structural Analysis, loads, pins and self-weight in 3D, SA-24 (2026-12-20)

- **Point loads on 3D members** anywhere along the member (`at`, from end a), in member or global axes. Fixed-end forces: axial P·b/L and P·a/L; across, P·b²(3a + b)/L³ and P·a²(a + 3b)/L³, end moments P·a·b²/L² and P·a²·b/L².
- **Partial and varying (trapezoidal) distributed loads**: from, to, and a value at each end. Fixed-end forces by 3-point Gauss over the loaded length, exact for a linear load on the cubic beam shape functions. Forces along the member are found by integrating the loads up to each point, with both faces of a point load (the shear jump) and the zero-shear points between loads, so peaks are exact, not just at stations.
- **Pinned ends**: Pinned at a / Pinned at b on a member release both bending moments there (static condensation of the member; torsion and axial force still pass), like a simple beam-to-column connection. A node where only pinned members or truss bars meet has its rotation held automatically, and a moment put on such a node is refused in plain words.
- **Self-weight in 3D** as dead load D: γ·A per metre down along Y, γ from each member's section (steel 77, concrete 23.6 kN/m³, NSCP 2015 Table 204-1) or typed in the member card. Truss bars take it half at each end node. It's factored with D in every combination.
- **Copy my 2D model** now carries hinges, point loads, partial and varying loads and self-weight, so the 3D answers match 2D. All 10 built-in 2D models and all 17 2D validation cases now match 2D.
- **3D editor**: member loads have a Type (Uniform, whole member; Partial or varying; Point) with one direction, a start and end value or P, and where it acts in m from end a. Members have Pinned at a and Pinned at b ticks, a self-weight tick, and γ in the member card. Saving, the calc sheet and Excel carry all of this.
- **New built-in 3D model**: one bay with beams pinned at both ends, self-weight, a 40 kN point load, a partial load and a triangular load.
- Checks: new `scripts/sa-3d-loads-check.ts` (28 checks). It covers point load reactions, Pab/L, the deflection Pa²b²/(3EIL), the shear jump and fixed-end moments; the partial load peak at zero shear; the triangular load (wL/6, wL/3, wL²/(9√3), fixed ends wL²/30 and wL²/20); pins (simple beam, propped cantilever 3wL/8, 3EI/L); self-weight on a beam and a truss; factoring by case; saving; and editor helpers. `scripts/sa-3d-design-check.ts` now requires every 2D example and validation case to match 2D. A 3D sheet for the new model was added to the print check. All SA checks, check-content, audit and build pass. Not tried in a real browser here.
- Still open (next phase): drawing on the 3D view (SA-25), undo and quick setup in 3D (SA-26).

## v3.11.0: Sign in with Google, SA-23 (2026-12-20)

- **Continue with Google** on the sign-in page, above email and password, with an "or with your email" divider. It asks Google to show the account picker, so someone with several Google accounts can pick the invited one. After Google it returns through `/auth/callback` and on to the page the person was going to.
- **Invite-only stays.** No code creates users: Supabase refuses a Google account whose email has no invited CEMP user while "Allow new users to sign up" is off, and the sign-in page says "That Google account isn't invited to CEMP…". An invited user who signs in with Google using the invited email is linked to their existing account, with the same role.
- **Plain messages** for a cancelled Google sign-in, a failed one, and an expired email link (older `?error=1` links still read as expired). Raw error text from Supabase or Google is never shown.
- **Hidden until set up**: the button shows only when the Vercel variable `NEXT_PUBLIC_GOOGLE_SIGNIN` is `on`, so merging this changes nothing on the live sign-in page until Google is set up in Supabase. `.env.example` lists the variable.
- `next` after sign-in now goes through one `safeNext` (same-site paths only) on the sign-in page too, not only in the callback.
- Help → For the admin mentions Google sign-in for invited users.
- No database or Supabase setting changed by this PR. Setup steps are in the PR and in CLAUDE.md. Checks: new `scripts/auth-check.ts` (22 checks). check-content, audit and build pass; no Structural Analysis code changed. Not tried against Google here, since the provider isn't set up yet.

## v3.10.0: Structural Analysis, 3D results: diagrams, calc sheet and Excel, SA-22 (2026-12-20)

- **Force diagrams on the 3D members** (Diagram picker beside Colour): main bending Mz, sideways bending My, shears Vy and Vz, axial force N and torsion T. Each is drawn in the member's own plane for that force (Mz and Vy along local y, My and Vz along local z); bending is drawn on the tension side (−y for a sagging Mz, +z for a positive My). Blue positive, red negative; the largest diagram stands out 15 % of the model's size. Labels writes each member's largest value; picking a member highlights its diagram and value. 21 points per member plus the point of zero shear where a moment peaks (`lib/sa/diagram3d.ts`). A force that is only round-off (under 0.5 N or 0.5 N·m) isn't drawn, so a truss model shows no bending noise.
- **Print calc sheet** for 3D (`components/Sa3dCalcSheet.tsx`, A4 portrait, same style as 2D): method, units, axes and signs; model drawing and tables (nodes and supports, members with L, E, G, A, Iz, Iy, J, roll, loads by case); NSCP 2015 combinations (Sec. 203.3.1 LRFD, 203.4.1 ASD); results for the loads picked on the page with drawings of the deflected shape and the Mz, My, Vy and N diagrams, reactions, equilibrium check, node movements and member forces; steel checks (NSCP 2015 Chapter 5, LRFD) when members have steel library sections.
- **Excel** for 3D (`lib/sa/xlsx3d.ts`): Summary, Nodes, Members (L as a formula from the coordinates), Loads, Case reactions, Combinations (factors in blue; every combination's reactions as SUMPRODUCT formulas, so a changed factor recalculates), Results and Diagrams (forces at every point along every member).
- The Print calc sheet and Excel buttons appear in the 3D editor's results.
- No engine change. Checks: new `scripts/sa-3d-results-check.ts` (19 checks: simply supported beam Mz = wL²/8 drawn below, sideways load My = wL²/8 drawn on +Z, cantilever column base moment PL on the tension face, shear wL/2, diagram peaks equal the member maxima for every built-in model, scaling; the workbook recalculated in LibreOffice gives every member length and all 1,044 combination reactions of the steel building equal to the combinations solved directly). Three 3D sheets added to the print check (A4, nothing past the margin, no drawing split). All SA checks, check-content, audit and build pass. Not tried in a real browser here.
- Still open: 3D drawing on a canvas, undo in 3D, point and partial member loads and end hinges in 3D.

## v3.9.0: Structural Analysis, edit and save 3D models, SA-21 (2026-12-19)

- **2D frame / 3D frame switch** at the top of /analysis (`components/SaWorkspace.tsx`). The choice is remembered on this device. The 2D editor stays loaded while 3D is shown, so its undo history survives a switch.
- **3D editor** (`components/Sa3dEditor.tsx`) with tabs: Nodes (X, Y up, Z in m; rename, add, remove), Members (end nodes, section from the library, truss bar; pick a member to see or type E, G, A, Iz, Iy, J and roll), Supports (None, Fixed, Pinned, Roller holding Y, or tick any of ux, uy, uz, rx, ry, rz), Node loads (Fx, Fy, Fz in kN, Mx, My, Mz in kN·m, load case) and Member loads (uniform over the member, global or member axes, wx, wy, wz in kN/m, load case).
- **Start from**: any built-in 3D model, "New 3D model" (a 3.5 m W10×33 column with 10 kN wind at the top) or "Copy my 2D model" (the 2D model in the plane Z = 0 with out-of-plane movement held; anything the 3D engine can't carry yet, such as a single end hinge or point loads on members, is named).
- **Saving**: Save (account first, this device if the account can't be reached), Open saved, Download .json and Upload .json, same as 2D. 3D models use the existing `sa_models` table with their own format mark, so no database change; the 2D and 3D lists don't mix. A draft is kept on the device so a reload doesn't lose the model.
- **Results** under the tables: the same results panel as the built-in models had (load case or NSCP combination, accidental torsion, rotating view, member forces, reactions, design and steel checks). Problems that stop a solve (no supports, zero-length member, a member to a missing node, repeated names) are listed instead.
- **RC sections in 3D**: gross b×h, A = bh, Iz = bh³/12, Iy = hb³/12, J = βhb³ with β = 1/3 − 0.21(b/h)(1 − (b/h)⁴/12), E = 4,700√f′c (NSCP 2015 Sec. 419.2.2.1), G = E/2.4 (ν = 0.2). Uncracked; the steel checks skip RC members. Check the torsion constant against your own reference if torsion governs.
- **Fix**: a saved 3D member load with no axes now reads back as member axes, which is what the engine uses (it would have read as global).
- The separate "3D frames (preview)" panel is gone; its models are under Start from.
- Checks: new `scripts/sa-3d-edit-check.ts` (50 checks: every built-in model gives the same movements and reactions after saving and after a .json round trip, bad files refused, 2D lists skip 3D rows, the new-model column matches PL³/(3EIz), RC section values, and every edit). All SA checks, print check, check-content, audit and build pass. Not tried in a real browser here.
- Still open: drawing 3D on a canvas, undo in 3D, point and partial member loads and end hinges in 3D, 3D diagrams on members (SA-22).

## v3.8.0: Structural Analysis, supports and loads on the canvas, SA-20 (2026-12-19)

- **Support tool** (Conditions group): an options bar under the canvas toolbar with Fixed, Pinned, Roller (holds Y), Roller (holds X) and Take off. Tap a node to put that support on it; a node that already has a support gets the new one in its place.
- **Load tool** (Conditions group): options for the kind (At a node, Point on a member, Distributed), the load case (D, L, Lr, W, E) and the values. At a node: Fx, Fy, Mz. Point on a member: direction (global Y, global X, perpendicular, along the member) and P; it goes where you tap, snapped to the grid along the member. Distributed: direction, w at start and end (trapezoidal when they differ), over the whole member or "Part of the member" from and to (m from the start node; clipped to the member).
- Signs follow the axes as in the tables (down and left negative). Zero loads, and partial loads that end before they start, are refused with a message. Every placement is one undo step.
- The canvas draws supports (roller lines included) and loads as arrows with their size and case; several loads on one member or node stack their labels.
- The Supports and Loads tabs still list everything for typing exact values; the old Supports and Loads toolbar buttons that only opened those tabs are now the two tools.
- No engine, design or calculation change. Checks: `scripts/sa-edit-check.ts` now 31 checks; the portal-combos example's loads rebuilt with the Load tool give the same reactions in all 20 combinations, and the partial UDL example rebuilt with the tool gives the same reactions. All SA checks, print check, check-content, audit and build pass. Render-checked with WeasyPrint; tapping not tried in a real browser here.

## v3.7.0: Structural Analysis, draw on the canvas, SA-19 (2026-12-19)

- **Draw tools** in a new Draw group: Select (results drawing, tap to select, as before), Move, Node and Member. While Move, Node or Member is on, the drawing becomes an editing canvas with a grid (`components/SaEditCanvas.tsx`); Select or any Results button goes back to the results drawing.
- **Node**: tap to place a node. **Member**: tap a node or a grid point for the start, then the end; a grid point with no node gets one. It keeps drawing from the last end, so a frame can be drawn as one chain; Esc stops. A pair that is already joined is refused with a message. New members copy the section of the last member in the model (the default section in an empty model).
- **Move**: drag a node to move it (snapped; it can't land on another node), drag the background to pan, tap to select a node or member.
- **Grid and zoom**: grid 0.1, 0.25, 0.5, 1, 2 or 5 m, snap on by default; points also snap to a node within 14 drawing units. Mouse wheel zooms about the cursor; − and + buttons and Fit. Status bar shows the snapped cursor position in m.
- **Edit group**: Undo, Redo, Delete. Ctrl+Z, Ctrl+Y (or Ctrl+Shift+Z) and the Delete key work when the cursor isn't in a text box. Every model change is undoable: canvas edits, table edits (typing in one cell is grouped when the keystrokes are under 0.7 s apart), examples, Open, Upload and New model. History keeps 100 steps on the page (not saved).
- A tap is a pointer that moved less than 10 px, so a small drag doesn't place a node. The canvas box takes the touch (`touch-action: none` on the HTML box, not the SVG) and stays on paper in Night mode.
- No engine, design or calculation change. Checks: new `scripts/sa-edit-check.ts` (20 checks: snapping, node reuse, refused members, section copy, delete and move rules, fit and zoom, undo/redo, and a portal drawn with the tools solves to the same reactions as the example). All SA checks, print check, check-content, audit and build pass. Render-checked with WeasyPrint; pointer and keyboard behaviour not tried in a real browser here.

## v3.6.0: Structural Analysis editor shell, SA-18 (2026-12-19)

First step of the Stabileo-style editor (Stabileo used as a guide for layout only; no code taken from it).

- **Toolbar** (`components/SaRibbon.tsx`) across the top of /analysis, in groups like a desktop analysis program: View (Model data panel, New model), Draw (Node, Member), Properties (Materials, Sections), Conditions (Supports, Loads, Self-weight), Analyze (Working), Results (None, Deformed, N, V, M) and File (Save, Open, .json, Upload, Excel, Print). Own line icons; every button has a text label and a tooltip, and the toolbar scrolls sideways on a phone. It replaces the old view chips and the button row under the model name.
- **Model data panel** beside the drawing, with Nodes, Members, Materials, Sections, Supports and Loads tabs (the same tables as before, moved). Close it with × for a full-width drawing; the Model data button brings it back. Below 1,100 px wide the drawing comes first and the panel follows.
- **Materials tab** (new): each material in use with E, γ and its members. **Sections tab** (new): each section in use with A, I and its members, and "Change all to", which puts a library section on every member that has that section.
- **Status bar** under the drawing: model size, current selection, units and whether the model solved.
- The analysis page uses a wider column (up to 1,560 px); the rest of the app is unchanged.
- No engine, design or calculation change. Checks: `scripts/sa-lib-check.ts` adds the Materials and Sections grouping (every member listed once in every example, RC example names, an edited member becomes custom). All SA checks, print check, check-content, audit and build pass. Render-checked by server rendering the page through WeasyPrint at 1,600 px; not yet clicked through in a real browser.

## v3.5.1: Structural Analysis page fixes (2026-12-19)

From Gemz's review of the live page (screenshots of the modal panel and the save bar), and a check of the other settings.

- **Tick boxes beside their labels.** The global `input { width: 100% }` stretched every checkbox across its row, so the box sat in the middle and the label dropped below it. Checkboxes and radio buttons now keep their own size app-wide (modal, second-order, seismic, influence, alternate ASD, 3D viewer, show passwords, rate sets, API keys, review).
- **Blank button before Open was Save.** `.tb-btns .chip` (white background) came after `.chip.on` in the CSS and won, so a selected chip in a toolbar was white text on white. Selected chips in toolbars are dark again, and in Night mode too (the Night `.chip` rule had the same effect everywhere).
- **Open saved… and Upload .json** replace Open… and Open a file: the first lists models saved on this device or in your account, the second reads a downloaded .json. The upload label also loses the form-label margin that pushed it below the row.
- **E combinations shown with cracked RC.** Since v3.3.0 the envelope, design checks and second-order runs solve combinations with E using cracked RC members (NSCP 208.6.2), but picking one combination (or load case E) in "Results for" and the Excel export still used gross sections. In the two-storey RC example with E added, LRFD 5 (−E) gave a base moment of 89.8 kN·m on screen against 98.3 kN·m used in design. The view, the calc sheet and Excel now use the cracked model; the caption says so, and the workbook has a second block of case reactions (cracked) that the E combinations sum.
- **Design settings kept on save.** `parseModel` kept only f1, reverse and steel grade, so Ev, ρ (set by "Put the seismic forces in"), the alternate ASD combinations and the cracked-RC switch reset to the defaults (Ev 0.22, ρ 1.5) after a save, a reload or a .json round trip. They are kept now, within their ranges (Ev 0 to 1, ρ 1 to 1.5). Ev typed on the page is also capped at 1.
- Modal panel: the disabled "Dead loads (D)" box is now "Dead load (D) factor", and models with RC members get a note that the modal panel uses gross I while the seismic Method B period uses cracked RC.
- Checks: `scripts/sa-xlsx-check.ts` adds an RC frame with E: 174 combination reactions recalculated by LibreOffice match the cracked solves, and the check confirms cracked and gross results differ (8.9 kN·m). `scripts/sa-combo-check.ts` adds a save round trip for the design settings. All SA checks, check-content, audit and build pass.

## v3.5.0: Government costing mode (2026-12-18)

- **Private / Government switch** on the project costing panel (`costing.kind`). Switching sets VAT to the usual rate: 12% private, 5% government infrastructure (DPWH DO 197 s.2016 ABC format: VAT 5% of direct cost + mark-ups). Older projects open as Private with the same figures as before.
- **VAT inside each item in government mode**, as in a DUPA: V_i = round2(Q_i × 5%), item amount = Q_i + V_i, total = Σ item amounts. The quotation shows VAT-inclusive item amounts, "TOTAL CONTRACT PRICE (VAT inclusive)" and "of which VAT 5%". Private mode keeps VAT once on the subtotal. Issued revisions are unchanged (older snapshots have no kind and print as before).
- **DUPA per item** (`components/DupaTable.tsx`): A labour, B equipment (incl. minor tools), C = A + B, D materials, E direct cost, F OCM % of E, G profit % of E, H VAT % of (E + F + G), I total, J unit cost = I ÷ the item's work quantity (from its trade-crew preset; 1 lot otherwise). Lettering follows the DUPA workbooks without the hourly output rows.
- **Minor tools** (`costing.tools`, % of labour, added to equipment; 0% by default). DPWH DUPAs use 5 to 10%.
- **OCM / profit ceiling check** in government mode (`ceilingCheck`, `MARKUP_CEILINGS`): EDC up to ₱5M 12% / 12%, over ₱5M to ₱50M 9% / 8%, over ₱50M to ₱150M 7% / 8%, over ₱150M 6% / 8% (DPWH DO 29 s.2011; DO 197 s.2016 later revised the ABC guidelines). Warning only, flagged to verify against the current DPWH department order and RA 12009 IRR.
- **Excel**: Cost build-up gains Minor tools %, Minor tools, Before VAT, VAT in item and Amount columns; government projects get a DUPA sheet linked to Cost build-up.
- Checks: `npx tsx scripts/costing-check.ts` (engine rules, ceiling brackets, workbook recalculated by LibreOffice with cached results stripped: item amounts, VAT, totals, DUPA I and J lines) and `python3 scripts/costing-check.py` (independent re-implementation, both modes). Both ALL PASS. Hand check, item 1 of the sample: E = 8,359.52 + 5,175.00 + 517.50 = 14,052.02; × 1.17 = 16,440.86; VAT 5% = 822.04; amount 17,262.90.

## v3.4.1: Structural Analysis audit fixes - RC columns: (EI)eff from βdns, tie size (2026-12-13)

From the check of the unverified items in the SE audit of v3.2.0. Every value was read from the NSCP 2015 PDF; the printed page is given.

- Moment magnifier (item 54): (EI)eff = 0.4EcIg/(1 + βdns), eq. 406.6.4.4.4a (p. 4-40). βdns is the factored dead-load axial force of the combination (its D factor alone, first order) over Pu; dead load is taken as the only sustained load. The fixed 0.25EcIg used before equals βdns = 0.6 and was too stiff where dead load is over 60% of Pu: 1.4D gives βdns = 1 and 0.2EcIg, and 1.2D + 1.6L gave 0.63 in the two-storey example.
- Tie size (item 58): 425.7.2.2 (p. 4-170) needs 10 mm ties around bars up to 32 mm and 12 mm around 36 mm or larger. The app offers bars up to 32 mm and ties of 10 or 12 mm, so it always passed; the detailing check now tests it and the working cites it.
- Checked and unchanged: column shear spacing d/2 ≤ 600 or d/4 ≤ 300 (item 56, Table 410.7.6.5.2, p. 4-73); Vu at the member end (item 45, 409.4.3.2, p. 4-63, conservative); Av,min always (item 46, 409.6.3.1 and Table 409.6.3.3, p. 4-64, conservative); shear with axial tension (item 47, 422.5.7.1, p. 4-145); φ with εty = fy/Es (item 59, 421.2.2.1, p. 4-140); 40 mm cover to ties (item 43, Table 420.6.1.3.1, p. 4-136, for members not exposed to weather or ground).
- Checks: `scripts/sa-col-check.ts` ((EI)eff for βdns 0, 0.6 and 1 by hand, βdns = 1 for 1.4D, βdns by a separate 1.2D solve, tie sizes) and `scripts/sa-col-check.py` (δns recalculated with βdns).

## v3.4.0: Structural Analysis audit fixes - steel: Direct Analysis Method, design wall thickness, slender tube flange, Cb limit, NSCP clause numbers (2026-12-13)

Steel fixes from the SE audit of v3.2.0. NSCP 2015 Chapter 5 follows AISC 360-05 (not 360-10), so every steel clause is now cited by its NSCP number. Every value below was read from the NSCP 2015 PDF; the printed page is given.

- Direct Analysis Method for the 2D steel checks (audit items 35, 65, 66, 67, 106). 503.2.2 (p. 5-49) requires it when the second- to first-order drift ratio is over 1.5 and permits it otherwise, so it is used for every frame. Appendix A-7 (p. 5-156 to 5-157): second-order (P-Δ) analysis; notional load Ni = 0.002Yi at every node carrying gravity load (A-7.3 item 2), applied both ways in the gravity-only combinations (runs named "+N" and "−N") and in a combination with lateral load in the direction of that load when its drift ratio is over 1.5; steel stiffness EA* = 0.8EA and EI* = 0.8τbEI (A-7-2, A-7-3), with τb = 1 for αPr/Py ≤ 0.5 and 4(αPr/Py)(1 − αPr/Py) above, iterated to the member axial forces; RC members cracked (0.70Ig columns, 0.35Ig beams). The member checks then take K = 1 in the plane of the frame (A-7.1) and B1 (503.2.1.2, eq. 503.2-2) with Pe1 from 0.8τbEI. A K typed on a member is ignored with a note. The run table (drift ratio, ΣNi, least τb) is on the page and in the calculation sheet. New `lib/sa/stability.ts`; the second-order panel no longer changes the steel forces (it still feeds RC).
- HSS design wall thickness (item 32): 503.1 (p. 5-43): ERW tubes and pipes are designed with 0.93 × the nominal wall, shown in the working. The analysis model (stiffness and self-weight) and the Truss Builder catalogue keep the nominal wall. Fy 315 and 290 MPa for A500 Gr B tubes and pipes are unchanged; check them against the mill certificates.
- Slender square-tube flange in bending (item 40): Mn = FySeff (506.7-3, p. 5-69) with be = 1.92t√(E/Fy)[1 − 0.38/(b/t)√(E/Fy)] ≤ b (506.7-4) and b = B − 3t; the neutral axis moves toward the tension flange. Replaces the 0.8FyS stand-in. `shsSeff` in `lib/sa/steel.ts`.
- Cb ≤ 3.0 (item 37): eq. 506.1-1 (p. 5-62).
- Clause numbers (items 103, 104): tension 504.2, compression 505.3 and 505.7 (Q factors, 505.7-18 and 505.7-19), flexure 506.2/506.3 (W), 506.7 (square HSS), 506.8 (round HSS), 506.6 (weak axis), shear 507.2/507.5/507.6, weak-axis shear 507.7 (kv = 1.2), combined 508.1.1 and 508.1.2 (eq. 508.1-1a/b, p. 5-76 to 5-77), B1 503.2.1.2. Same in the 3D checks, which stay first order and now say so.
- Checks: `scripts/sa-steel-check.ts` (Truss Builder strengths with the design wall, Cb cap, Seff by summing plates, τb, ΣNi = 0.002ΣYi and Σ gravity = Σ reactions, run names and counts, notional loads only over 1.5 in lateral combinations, reduced stiffness, a flagpole base moment against H·L/(1 − P/Pe)); `scripts/sa-steel-check.py` redoes every member and combination with K = 1, Pe1 from 0.8τbEI, the Cb cap and Seff (123 checks).

## v3.3.0: Structural Analysis audit fixes - seismic combinations, NSCP code tables, cracked RC, drift, minimum beam depth (2026-12-13)

Fixes from the SE audit of v3.2.0. Every code value below was read from the NSCP 2015 PDF; the printed page is given.

- Combinations with earthquake use E = ρEh + Ev (208.6.1, eq. 208-18, p. 2-219). Ev = 0.5CaID is added to D in LRFD 203-5 (1.2 + Ev) and taken off in 203-7 (0.9 − Ev); ASD keeps D and uses ρE/1.4. ρ from eq. 208-20, 1.0 to 1.5, at most 1.25 for special moment frames, 1.0 in zone 2. Defaults Ev = 0.22 (Ca 0.44, I 1.0) and ρ = 1.5 until the seismic panel sets them; both can be typed in. Ev is left out when the model has no E load.
- ASD 203-13 now reads D + 0.75[L + Lr + (0.6W or E/1.4)] (p. 2-10). Optional alternate ASD combinations 203-16 to 203-18 (p. 2-11).
- R values from Table 208-11A (p. 2-223) and 208-11B (p. 2-224): RC SMRF 8.5, IMRF 5.5, OMRF 3.5; steel SMF 8.0 (was 8.5), new IMF 4.5, OMF 3.5. IMRF, OMRF, IMF and OMF are not permitted in zone 4 and the seismic panel refuses them there.
- Ca for soil SE in zone 4 is 0.44Na (Table 208-7, p. 2-207; was 0.36). Table numbers for Na and Nv corrected to 208-5 and 208-6 (p. 2-206).
- RC stiffness for earthquake: E combinations, second-order E combinations, Method B periods and drift use cracked sections, 0.70Ig for columns and 0.35Ig for beams (208.6.2, p. 2-220; 406.6.3.1.1). Gravity combinations keep gross sections. `lib/sa/cracked.ts`.
- New storey drift check: ΔM = 0.7RΔs (eq. 208-21) against 0.025h when T < 0.7 s, otherwise 0.020h (208.6.4 and 208.6.5, p. 2-220). Shown on the page and in the calculation sheet.
- Static procedure limits (208.4.8.2, p. 2-210): a note when the structure is 75 m or more, and when it is over 5 storeys or 20 m (static only if regular).
- Accidental torsion in 3D: E forces at each level get a torsion of ±5% of the building width (208.5.1.3 and 208.5.1.4, p. 2-212 to 2-213). `accTorsion3` in `lib/sa/design3d.ts`; picker in the 3D preview.
- RC beams: minimum depth from Table 409.3.1.1 (p. 4-62): L/16 simply supported, L/18.5 one end continuous, L/21 both ends continuous, L/8 cantilever, × (0.4 + fy/700) for fy ≠ 420 MPa. An end is continuous only where another beam carries on past it. A shallower beam is flagged, since deflections are not calculated (409.3.2).
- Checks: `sa-combo-check.ts`, `sa-seismic-check.ts` (102 checks), `sa-seismic-check.py`, `sa-3d-design-check.ts` and `sa-rc-check.ts` cover each fix.

## v3.2.0: Structural Analysis SA-17 - 3D load cases, combinations and steel checks (2026-12-13)

- 3D joint and member loads take a load case (`lc`: D, L, Lr, W, E; default D), as in 2D. New `lib/sa/design3d.ts`: `cases3`, `combos3` (the same NSCP 2015 203.3.1 LRFD and 203.4.1 ASD table, duplicates dropped and W and E reversed, now shared through `combosForCases` in `lib/sa/combos.ts`), `factor3`, `solveCombos3` and `envelope3` (smallest and largest N, Vy, Vz, T, My, Mz, reactions and movements with the combination that gives each).
- Steel checks in 3D (`checkSteel3`, `steelChecks3`): the 2D checks about the strong axis (Mz, Vy) from `lib/sa/steel.ts`, plus weak-axis bending (AISC 360-16 F6 for W shapes: Mp = min(FyZy, 1.6FySy), flange local buckling), weak-axis shear (G6), B1 about each axis and the biaxial H1-1 interaction. Square and round tubes use the same capacity about both axes. Torsion is reported, not checked. With no weak-axis moment the ratio equals the 2D one.
- `frame3d.ts`: member results carry their uniform load (`w`) and `stationAt3` gives the forces anywhere along a member; the largest moments now include the point of zero shear between stations (exact peaks). A model with every movement held (a fixed-fixed beam) now solves instead of being refused. Members take an optional library section and design lengths (`sec`, `kx`, `ly`, `lb`).
- `from2d()` builds a 2D editor model in the plane Z = 0 (out-of-plane movements held; members drawn leftwards rolled 180° so local y and the sagging sign match 2D; a member hinged at both ends with no load along it becomes a truss bar). Single end hinges and point or partial member loads are listed as not carried yet.
- 3D preview: a Loads picker (all loads, one case, or a combination) drives the viewer and tables; a new "Combinations, envelope and steel checks" part shows the envelope and the steel ratios with the working for a picked member. New built-in steel building (2 × 1 bays, 2 storeys, W10x33 and W12x35, D, L, Lr, W in X, E in Z).
- Checks: `scripts/sa-3d-design-check.ts` (the 2D built-in models and validation cases the 3D engine can carry give the same answers in 3D; the dead, live and wind portal gives the same 20 combinations, answers, envelope and steel ratios; superposition of all 29 combinations of the steel building; the propped cantilever peak 9wL²/128 between stations; W12x35 Zy and Iy against the AISC Manual and the biaxial interaction by hand). `scripts/sa-3d-check.ts` now also solves the fourth built-in model (81 checks).

## v3.1.0: Structural Analysis SA-16 - rotating 3D viewer (2026-12-13)

- `components/Sa3dViewer.tsx` replaces the fixed isometric drawing in the 3D preview. Plain SVG, no WebGL and no new package (Three.js was not approved).
- Turn by dragging (mouse, one finger or pen, via pointer events), zoom by pinch, wheel or the +/− buttons, arrow keys and +/− when the drawing has focus, Escape to clear the pick. Quick views: 3D (isometric), Front (X-Y), Plan (X-Z), Side (Z-Y), and Reset.
- Members are drawn back to front; truss bars dashed; supports as gold squares; an axis triad in the corner; optional labels. The deflected shape is drawn over the original (dashed), with its scale shown.
- Colour members by Mz, My, torsion, axial force or the larger node movement, with a key.
- Pick a member in the drawing (a wide invisible hit line makes taps easy) or in the members table: a card shows its length, local axes, and N, Vy, Vz, T, My, Mz at both ends with the smallest and largest along it.
- `lib/sa/view3d.ts`: view matrix from yaw and pitch, projection, preset views, colour scale. `scripts/sa-3d-check.ts` adds 14 checks (rotations orthonormal and right-handed, the preset views, equal axis lengths in the isometric view, pitch limits, built-in models solve): 80 in all.

## v3.0.0: Structural Analysis SA-15 - 3D frame engine (2026-12-13)

- New `lib/sa/frame3d.ts` (`analyse3`): 3D direct stiffness method, 6 DOF per node (ux, uy, uz, rx, ry, rz). Members are Euler-Bernoulli beams with St Venant torsion (E, G, A, Iy, Iz, J) or axial-only truss bars. Global axes as in 2D (X right, Y up, Z towards the viewer), so a 2D model is the plane Z = 0.
- Member local axes: x from a to b; local y in the vertical plane through the member pointing up (vertical members: z = global Z); optional roll angle. Iz is for vertical bending of a horizontal beam, Iy for sideways bending.
- Loads: joint forces and moments; uniform member loads in local or global axes (consistent nodal loads). Supports: fixed or spring on each of the 6 DOF. Rotations at truss-only joints are held automatically; a moment there, or any free movement, is reported as a mechanism.
- Solver: nodes renumbered by reverse Cuthill-McKee (kept only when it narrows the band), banded Cholesky in `lib/sa/linalg.ts`. A 6 × 6 bay, 5-storey frame (1,470 unknowns) solves in about 0.1 s.
- Results: displacements, reactions, member end forces, and N, Vy, Vz, T, My, Mz at 11 stations with their extremes; the equilibrium residual about the origin.
- 3D preview on `/analysis` (collapsed by default) with three built-in models, an isometric drawing with the deflected shape, and result tables. No 3D editor, viewer rotation, saving, combinations or design checks yet; member end releases (other than truss bars) and partial or point member loads are not in 3D yet.
- Checks: `scripts/sa-3d-check.ts` (66 checks: closed forms for a cantilever in biaxial bending and torsion, the same cantilever skewed and rolled, uniform loads, a spring, an L grillage, a tripod by statics and virtual work, two 2D models matching `lib/sa/frame.ts`, a space frame's band and timing, mechanisms) and `scripts/sa-3d-check.py` (independent dense numpy solve of all 11 models).

## v2.27.1: Dashboard - Conversions under Tools, Structural Analysis highlighted (2026-12-13)

- Conversions is now part of Tools: it no longer has its own dashboard tile or Library menu row, so the dashboard has 8 tiles. The Tools page opens with a Conversions card and a sidebar link, the Library menu lists Conversions indented under Tools, and the Conversions page shows a Tools › Conversions trail. `/conversions` keeps its address.
- The Tools tile counts entries, units and reference tables together.
- The Structural Analysis tile uses the darkwizscroll highlight (navy grid, gold edge, condensed name: structural**analysis**).

## v2.27.0: Structural Analysis SA-14 - influence lines (2026-12-13)

- Influence lines panel on `/analysis` (off until switched on): a 1 kN global downward load moves along the load path (the members closer to horizontal by default; any members can be picked) and the frame is solved for each position.
- Responses: a support reaction (Rx, Ry, Mz), a member's N, V or M at a section (share of its length), or a node's ux or uy. A load exactly at the section counts as just left of it, and the line shows both values there.
- Each path member is sampled at the ends and midpoints of 12 intervals (plus the section), with areas by Simpson's rule split into positive and negative parts. The panel gives the largest and smallest ordinates with their positions and the areas, for a moving point load and a patterned uniform load.
- Not in the calculation sheet or the print yet; settings are not saved.
- Checks: `scripts/sa-influence-check.ts` (simple, two-span and cantilever closed forms, Maxwell–Betti, the V jump, areas against direct full-UDL analyses on beams and a portal, refusals).

## v2.26.0: Structural Analysis SA-13 - NSCP 208 seismic forces (2026-12-13)

- Seismic panel on `/analysis` (off until switched on): NSCP 2015 Section 208 static force procedure. Zone 2 or 4, soil SA to SE, source type and distance (Na, Nv interpolated), occupancy (I), and RC or steel moment frame (R, Ct) or a custom R and Ct.
- Period by Method A, or Method B from the modal analysis (the mode with the most X mass) capped at 1.3 TA (zone 4) or 1.4 TA (zone 2).
- Base shear with 208-8 to 208-11 and which one governs; Ft = 0.07 T V (at most 0.25 V) when T > 0.7 s; Fx by weight × height, shared among each level's nodes by weight. Weight comes from the modal mass source and leaves out what sits at the base.
- A button puts the forces in as load case E joint loads (keys `eq-…`, replaced on the next press), so the E combinations use them both ways.
- The printed calculation sheet adds a seismic section with the working and the storey forces.
- Checks: `scripts/sa-seismic-check.ts` (the tables, a three-storey frame by hand, Ft and its cap, Method B, base shear reaction, combinations) and `scripts/sa-seismic-check.py` (an independent recalculation with the tables typed in again).

## v2.25.0: Structural Analysis SA-12 - modal analysis (2026-12-13)

- Modal panel on `/analysis` (off until switched on): natural periods, frequencies and mode shapes from K φ = ω² M φ, with each member split into 4 elements, solved with the eigen solver from v2.24.0 (no new package).
- Effective modal mass in X and Y for each mode, with running totals (marked when they reach 90 %), participation factors, total mass and weight.
- Mass source: member self-weight as a consistent mass (on when the model includes self-weight; can be switched), the downward part of all D loads, and a chosen share of L. Other loads are lumped by statics to the ends of the element they sit on.
- The printed calculation sheet adds a modal analysis section with the table and the first mode shape.
- Checks: `scripts/sa-modal-check.ts` (cantilever bending and axial modes, simply supported beam, mid-span mass, 2, 3 and 5 storey shear buildings with their effective masses, mass bookkeeping) and `scripts/sa-modal-check.py` (an independent numpy recalculation).

## v2.24.0: Structural Analysis SA-11 - P-Δ analysis and buckling (2026-12-13)

- Second-order panel on `/analysis` (off until switched on): P-Δ analysis of every LRFD combination with the consistent geometric stiffness, iterated until the axial forces settle (tolerance 1e-7, at most 50 solves), and the elastic buckling load factor λ with 4 elements per member and the first buckled shape.
- Sway amplification at the node with the largest first-order sway, shown beside 1/(1 − 1/λ). Optional stiffness reduction (on by default): steel 0.8E, RC columns 0.7Ig, RC beams 0.35Ig.
- A box sends the second-order forces to the steel and RC column design; B2 and δs are then not applied, and B1 and δns stay. With first-order forces the notes say so.
- A fast eigen solver of our own (`lib/sa/eigen.ts`: Householder, Sturm bisection, inverse iteration), no new package.
- The printed calculation sheet adds a second-order section with the λ table and the buckled shape.
- Checks: `scripts/sa-second-check.ts` (Euler loads for four end conditions, cantilever P-Δ against the exact formula, portal against B2 and 1/(1 − 1/λ), buckling cut-off) and `scripts/sa-second-check.py` (an independent numpy recalculation of λ and the P-Δ displacements).

## v2.23.0: Structural Analysis SA-10 - RC column design (2026-12-13)

- RC column design on `/analysis`: tied rectangular columns with bars on each face and side, designed (or checked when given) for every LRFD combination: P-M interaction by strain compatibility with φPn,max = 0.65 × 0.80 Po, the non-sway moment magnifier δns with M2,min, shear with axial force, and bar ratio, bar spacing and tie spacing (NSCP 2015 Vol. 1).
- P-M interaction diagram for each column with every combination's (Mc, Pu) point.
- Each RC member has a beam or column role; the default is column when the member is closer to vertical than horizontal, so the RC beam panel now lists beams only. k for columns reuses the member's K value.
- The printed calculation sheet adds an RC column design section with the P-M diagram and the working.
- Checks: `scripts/sa-col-check.ts` (Po and φPn,max against the STRUCTEST column card for 528 sections, hand points, magnifier, design) and `scripts/sa-col-check.py` (an independent fibre-model recalculation).

## v2.22.0: Structural Analysis SA-09 - RC beam design (2026-12-13)

- New `lib/sa/rc.ts`: bending per face (422.2, 409.3.3, 409.6.1, singly reinforced, as the Beam Optimizer and STRUCTEST), shear with axial force (422.5.5.1, 422.5.6.1, 422.5.7.1, 409.6.3, 409.7.6.2.2), bar fit (425.2.1, 424.3.2), and bar design for what the user leaves blank. `rcChecks` in `lib/sa/design.ts` runs every RC member over the LRFD combinations.
- New "RC beam design" panel (`components/SaRcChecks.tsx`); bars saved per member as `rc` in the model JSON (no schema change). Calculation sheet section for RC members. New example "Two-storey RC frame".
- Validation: `scripts/sa-rc-check.ts` (768 sections × bars against STRUCTEST's two beam cards, all six Beam Optimizer levels with their opening and best designs, designed bars are the fewest that pass, two frames) and `scripts/sa-rc-check.py` (independent Python recalculation of 81 member-combination checks).
- Not included: deflection (the frame analysis gives it with the gross section), compression bars, two layers, torsion, columns (SA-10).

## v2.21.0: Structural Analysis SA-08 - steel member checks (2026-12-13)

- New `lib/sa/steel.ts` (section properties, tension D2, compression E3/E7 with slender elements, flexure F2/F3/F7/F8, shear G2/G5/G6, combined H1.1 with B1) and `lib/sa/design.ts` (checks every member over the LRFD combinations).
- New "Steel design checks" panel (`components/SaSteelChecks.tsx`) with per-member K, brace spacing and Lb, a W grade pick (A36 or A572 Gr 50), and the working for each check. Section 5 of the printed calculation sheet lists the same.
- Validation: `scripts/sa-steel-check.ts` (AISC design examples E.1A, F.1-1A, F.1-2B, G.1A; Truss Builder equivalence for 30 tube and pipe cases; two frames covering every branch) and `scripts/sa-steel-check.py` (independent Python recalculation of 96 member-combination checks).
- Not included yet: second-order sway (B2) and the steel checks sheet in the Excel export.

## v2.20.0: Structural Analysis SA-07 - Excel export and calculation sheet (2026-12-13)
- **Download Excel** (`lib/sa/xlsx.ts`, exceljs loaded on demand): sheets Summary, Nodes, Members, Supports, Loads, Case reactions, Combinations, Results and Diagrams (or Envelope stations). Member length, self-weight per metre and weight, load resultants and every combination reaction are live formulas; combination factors are blue input cells, so changing one updates its reactions. Case reactions, results and diagram stations are solver values. A4 page setup and a footer on every sheet.
- **Print calculation sheet** (`components/SaCalcSheet.tsx`): A4 portrait, title block (name, date, blank Prepared by and Checked by, CEMP version), 1 Method and units, 2 Model (drawing, nodes and supports, members, loads, cases), 3 Load combinations, 4 Results for the view picked on the page (M, V, N figures, deflection for a single result, reactions, movements, member forces or envelope tables with the governing combination).
- The frame drawing moved to `components/SaFrameSvg.tsx` so the page and the sheet draw the same picture.
- Verified: `npx tsx scripts/sa-xlsx-check.ts` ALL PASS: LibreOffice recalculates the workbook and every formula matches the app (lengths, weights, resultants, 120 combination reactions, worst 7.8e-14). `scripts/sa-print-check.py` ALL PASS: four sheets (beam, portal LRFD 2, portal envelope, 4-bay 2-storey frame) render on A4 with nothing past the margins and no figure split across pages.

## v2.19.0: Structural Analysis SA-06 - load cases, combinations, envelopes (2026-12-13)
- **Load cases**: node and member loads carry `lc` (D, L, Lr, W, E; missing = D); self-weight is D. A Case column in both load tables; the Model view labels each load with its case and, when one case is shown, draws only that case.
- **Combinations** (`lib/sa/combos.ts`): NSCP 2015 Sec. 203.3.1 LRFD 1 to 7 and Sec. 203.4.1 ASD 1 to 8 with F, H, T, R = 0; f₁ = 0.5 or 1.0; W and E also reversed (option, on by default); combinations identical for the cases present are dropped. Model setting `design: { f1, reverse }`, kept in saves and files.
- **Results for**: all loads together (unfactored, as before), one load case, one combination (full results and working), or the LRFD/ASD envelope. Each combination is solved as its own factored model (`toEngine(model, factors)`), so diagrams stay exact.
- **Envelope**: max and min N, V, M at common stations along each member (grid, load points, each combination's moment peaks) drawn as two curves; tables of min/max reactions, largest node movements and member design values, each with the governing combination.
- New example "Portal frame, dead, live and wind (load combinations)": W10×33 columns, W12×35 beam, self-weight.
- Fix: renaming or removing a node no longer drops the self-weight switch.
- Verified: `npx tsx scripts/sa-combo-check.ts` ALL PASS: the 18 combinations match the NSCP table written out by hand; on the portal every one of the 20 combinations equals the factored sum of the separate case solves (worst 1.2e-13); LRFD 2 midspan moment by hand; the envelope holds every combination at every station. `sa-check` 20/20 and `sa-lib-check` still pass.

## v2.18.0: Structural Analysis SA-05 - sections, materials, self-weight (2026-12-13)
- **Library** `lib/sa/library.ts`: W6×9 to W16×31 (11 AISC shapes, A and Ix from nominal d, bf, tw, tf with fillets ignored), SHS and CHS from the Truss Builder catalogue (I = A·r²), RC rectangles 200×300 to 400×400 for f′c 21 and 28 MPa (gross section). Materials: steel E 200,000 MPa, γ 77.0 kN/m³; concrete E = 4,700√f′c, γ 23.6 kN/m³ (NSCP Table 204-1).
- Members table: Section picker fills E, A, I and γ; editing E, A or I by hand switches the member to Custom. New γ column.
- **Self-weight** (`model.selfWeight`): `toEngine` adds γ·A as a global downward distributed load on every member; the total is shown in the Loads tab.
- Verified: `npx tsx scripts/sa-lib-check.ts` ALL PASS: every W shape is within 0.4% to 3.3% below the AISC tabulated A and Ix (fillets), concrete E and RC properties, and self-weight reactions equal Σγ·A·L on all 8 examples. `sa-check` still 20/20.

## v2.17.0: Structural Analysis SA-04 - working, saving, offline (2026-12-13)
- **Step-by-step working** (`components/SaSteps.tsx`, behind "Show the working"): DOF table, symbolic k′ and T, each member's k′ and k = Tᵀk′T in kN/m, kN, kN·m units (pinned ends condensed), fixed-end forces, K_ff·d_f = F_f (printed when ≤ 12 free DOFs), d_f, reactions R_s = K_sf·d_f − F_s, member end forces q = k′d′ + q_F, equilibrium check. KaTeX is imported only when the panel opens.
- Engine: `analyse(model, { steps: true })` also returns `system` (assembled K with springs, F, auto-restrained DOFs). Results unchanged.
- **Saving** (`lib/sa/store.ts`): model name; Save goes to the account (`sa_models`) and falls back to this device (localStorage) when offline or before the migration is applied; Open lists both; delete with confirmation. The model in progress is kept as a draft on the device and restored on reload. Download/open `.json` (format `cemp-sa/1`), validated on load.
- **Migration (not applied)**: `supabase/migrations/20261213120000_v2_17_0_sa_models.sql` creates `sa_models` (own rows only, RLS). Apply it with `apply_migration` when deploying; until then saves stay on the device and the page says so.
- **Offline**: "Save this page for offline use" precaches `/analysis`; the analysis needs no server.

## v2.16.0: Structural Analysis SA-03 - the /analysis page (2026-12-13)
- **Page** `app/(app)/analysis` with `components/FrameAnalyzer.tsx` (client). Dashboard tile "Structural Analysis" and a Library menu entry.
- **Editor model** `lib/sa/ui.ts`: nodes (m), members (E MPa, A mm², I ×10⁶ mm⁴, pin at start/end), supports (fixed, pinned, roller holding Y, roller holding X), node loads (kN, kN·m) and member loads (distributed kN/m, linear w1→w2 over a range, or point kN; global X/Y or member axes). `toEngine` converts to N/mm; `fromEngine` and `EXAMPLES` load 8 of the validation cases as starting models. Renaming or deleting a node carries through members, supports and loads.
- **Drawing**: members, nodes, support symbols, end hinges, node and member load arrows; views Model, Deflection (magnified, magnification shown), Axial N, Shear V, Moment M (on the tension side), with peak values labelled. Diagrams that are round-off everywhere (a truss bar's moment) are not drawn.
- **Results**: reactions, node movements (rotation shown as "hinge" at an all-pinned node), and per member N, |V|max, M+ and M− with position, and the largest deflection. Clicking a row or a node/member highlights it.
- Analysis runs in the browser on every edit; input errors and mechanisms show under the drawing. Dark mode keeps the drawing on light paper.
- No API, migration or offline caching in this release (SA-04).

## v2.15.0: Structural Analysis SA-02 - member loads, releases, internal forces (2026-12-13)
- **Member loads** (`model.memberLoads`, `lib/sa/member.ts`): `dist` (linear from `w?1` at `from` to `w?2` at `to`, per mm of member length; default whole member, uniform) and `point` (`at` mm from end a), in `local` or `global` axes. Converted to equivalent nodal loads by 5-point Gauss on the Hermite shape functions (exact for linear loads); member end forces = k·d − p.
- **Releases** (`releaseA`, `releaseB`): moment hinges by static condensation of k and p; the member's own end rotation is recovered in `dl`. A node where every member is pinned gets its rotation restrained automatically (listed in `result.hinged`); a moment applied there is refused as input.
- **Along members** (`members[id].diagram`): N (tension +), V (= dM/dx), M (sagging +) at 97 stations plus both sides of point loads and the ends of distributed loads, exact from statics (`stationAt`); deflection v from end translations and ∫∫M/EI (trapezoid on 960 steps); min/max and where (moment peaks refined where V changes sign).
- Equilibrium residual now includes member-load resultants.
- Verified: `npx tsx scripts/sa-dump.ts | python3 scripts/sa-check.py`: 20 cases ALL PASS. New: fixed-fixed and propped cantilever UDL (wL²/12, 3wL/8, 9wL²/128 at 5L/8), two-span UDL (10wL/8, −wL²/8), two-bar truss from pin-ended members, pin-ended member on fixed supports (5wL⁴/384EI, wL³/24EI), point member load (Pab/L, max deflection), triangular load (wL²/9√3 at L/√3), sloping member under vertical load, partial UDL, three-pinned portal (thrust wL²/8h), moment at an all-pinned node refused. The numpy check is now built differently on purpose: 12 sub-elements per member, its own Gauss loads, and released ends as extra rotation DOFs.
- No UI, route or migration in this release.

## v2.14.0: Structural Analysis SA-01 - 2D frame engine (2026-12-13)
- **Engine** `lib/sa` (pure TS, no dependencies): `analyse(model, { steps })` for plane frames by the direct stiffness method, 3 DOF per node (ux, uy, rz), Euler-Bernoulli members (E, A, I). Units N, mm, N·mm, MPa; X right, Y up, counterclockwise positive.
- Supports per DOF: `true` = fixed, a number = spring (N/mm or N·mm/rad). Loads: joint Fx, Fy, Mz. Solve by Cholesky (`lib/sa/linalg.ts`); a non-positive pivot is reported as a mechanism naming the node and direction.
- Results: displacements, reactions (rigid: K·u − F; springs: −k·u), member end forces in local axes `[Na, Va, Ma, Nb, Vb, Mb]` with N tension-positive, a global equilibrium residual, and optional per-member k, T, kg and DOF numbers for the step-by-step view (SA-04).
- Input checks: duplicate or unknown ids, zero-length members, non-positive E/A/I.
- Verified: `npx tsx scripts/sa-dump.ts | python3 scripts/sa-check.py` runs 9 cases (`lib/sa/cases.ts`): cantilever (point, axial, moment), simply supported and fixed-fixed beams, two-span beam (5P/16, 22P/16, 3PL/16), sway portal, rotational-spring base, inclined cantilever, and a mechanism. All closed-form values within 0.1%, an independent numpy solve agrees to 1e-6, equilibrium residuals ≈ 0.
- No UI, route or migration in this release.

## v2.13.0: Games - Pipe Puzzle (2026-12-11)
- **Pipe Puzzle** (`/games/pipe?l=N`, `components/PipePuzzle.tsx`, engine `lib/pipe`, levels `lib/pipe/levels.ts`): size each trap arm and drain (32–150 mm), slope (2% / 1%) and junction fitting (sanitary tee / wye + ⅛ bend) on a schematic; live ₱ meter; "Check against the code" lists failed rules with the clause.
- Rules (UPC numbering, RNPCP is UPC-based, "verify" in the UI): trap minimums and private DFU (Table 702.1), Table 703.2 horizontal/vertical DFU (1% = 0.8 × horizontal), no WC on ≤ 50 mm, 75 mm ≤ 3 WC horizontal / 4 vertical, no reduction downstream (703), 1% only ≥ 100 mm (708.1), trap arm lengths (Table 1002.2, WC 1.83 m), H→V tee or wye, H→H and V→H wye only (706.2–706.4), level fall limit.
- Prices: uPVC S-1000 50–150 mm pipe and fittings from the Pakyawan Guide material price list; 32/40 mm and the 50 mm wye indicative.
- Five levels: T&B, kitchen + laundry (9 DFU > 8 on 50 mm), two-storey with stack, duplex with 0.30 m fall over 24 m (forces 100 mm at 1%), walk-up stack (4 WCs: 75 mm stack OK, 75 mm drain not). Optimum = smallest passing size in flow order (`optimum()`).
- Verified: `npx tsx scripts/pipe-dump.ts | python3 scripts/pipe-check.py`: independent Python rules agree on 15,000 random and near-optimum designs (checks and cost), and an exhaustive branch-and-bound search finds the same optimum on all five levels (₱1,927 · ₱1,790 · ₱3,224 · ₱6,590 · ₱5,613.33). L1 and L4 hand-checked.
- Runs: game `pipe`, cost = ₱, weight = m of pipe, max_ratio = failed checks, std = true. Migration `v2_13_0_game_pipe` (check constraint allows `pipe`). Hub section, dashboard star total, `.pp-*` styles, `.pp-draw` in the Night-mode paper-island rule.

## v2.12.1: Phone menu and Night mode fixes (2026-12-03)
- iPhone: pages scrolled sideways (Safari sizes the converter's selects/grid wider than Chromium), dragging the open menu off-screen. Now `html, body { overflow-x: clip }` (keeps the sticky header), mobile `.nav` is `position: fixed` under the 58 px header, converter grid uses `minmax(0, …)`, result wraps, table in `.tbl-wrap`.
- Night mode: `--navy` flips to a light colour, so everything using it on gold or as a background broke. New `--on-gold: #1c2533` for text on gold (10 rules); `.est-hero` uses fixed navy; hamburger bars `#fff`; `.conv-result`, `.msg.ok/.err` use `--safe`/`--avoid` in dark.
- Checked at 390 px in both themes, including a forced 600 px element (page stays 390 wide, menu spans 0–390 under the header).

## v2.12.0: Games - Spot the Hazard (2026-12-03)
- **Spot the Hazard** (`/games/hazard?l=N`, `components/HazardHunt.tsx`, data `lib/hazard`): five SVG site scenes built from item kinds (worker, ladder, scaffold parts, trench, spoil, pipes, bucket, hole/cover, stack, cord …), each item in a box on an 800 × 460 canvas (`top` crops empty sky). 20 hazards + 14 safe decoys.
- Hazard text in own words with OSHA 29 CFR 1926 clauses (checked Dec 2026: 1926.451(c)(2)(ii), 1926.651(e), 1926.651(j)(2), 1926.502(i), 1926.1053(b)(13), 1926.250(b)(1) …) and a verify note for PH limits (RA 11058, DO 252 s.2025).
- Scoring `stars()`: 3★ all + ≤ 1 miss, 2★ ≥ all−1 + ≤ 3 misses, 1★ ≥ half. Runs: game `hazard`, cost = seconds, weight = found, max_ratio = misses, std = all found.
- Migration `v2_12_0_game_hazard`. Hub section, dashboard star total, `.hz-*` styles, `.hz-scene` in the Night-mode paper-island rule; scenes scroll sideways below 700 px.

## v2.11.0: Games - Guess the Quantity (2026-12-03)
- **Guess the Quantity** (`/games/qty?l=N`, `components/QtyGuess.tsx`, engine `lib/qty`): ten jobs, each a real estimator run (`est-*` calc + inputs, presets applied as in the estimator). The player guesses one BOM material; the answer, working and BOM come from `lib/calc`, so the game cannot drift from Estimate.
- Scoring `score()`: 3★ ≤ 5%, 2★ ≤ 15%, 1★ ≤ 30% (or 1/2/3 whole units for counts); hint caps at 2★. Runs: game `qty`, cost = % error, std = no hint.
- All ten answers checked against independent Python hand calcs.
- Migration `v2_11_0_game_qty` (game check constraint allows `qty`). Hub section, dashboard star total, styles `.qg-*`.

## v2.10.0: Material price list per rate set (2026-11-27)
- **Each rate set owns its material price list** (`RateSet.materials`, stored inside `user_rates.sets`, no migration): PH Region X, PH Region IX and Brunei can each carry their own unit prices in their own currency.
- **Projects** use the price list of the rate set they pick in Costing: "⇣ Fill blanks" reads from it and "⇡ Save prices" writes to it; the messages and the link name the set.
- **My rates**: the price list section shows the selected set (tabs show a price count); "Add a rate set" can copy prices when the currency is the same. Prices are never converted between currencies.
- Older rows: the v2.5/v2.8 price list becomes the first set's list, other sets start empty (tested). The top-level `materials` column mirrors the first set for older code.

## v2.9.0: Security hardening (2026-11-27)
- **Security headers** on every response: Content-Security-Policy, HSTS (2 years, preload), X-Content-Type-Options, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, COOP; `sw.js` never cached.
- **Rate limiting** for the integration API: 120 requests/min/IP, and 429 after 10 failed key checks/min/IP (`lib/ratelimit.ts`).
- **Dependencies**: 5 audit findings cleared (uuid, postcss via overrides; katex 0.19.1). `npm audit --omit=dev` = 0.
- `docs/SECURITY.md`: what is protected, dashboard settings to switch on, accepted risks.

## v2.8.0: Night mode, dashboard badges, labour rate sets, game fixes (2026-11-27)
- **Night / Light / Auto** (`components/ThemeSwitch.tsx`, header): same three choices as darkwizscroll, stored per device (`cemp-theme`), applied before paint by a script in `app/layout.tsx`; Auto follows the device. CSS: `--bar` (dark bars), `--edge` (outlines, offset shadows), `--soft`; drawings, sketches, diagrams and the quotation stay on paper in Night mode; print is always light.
- **Dashboard badges**: red counts on the cards. Tools / Practices / Learn: entries waiting for review (editors, admin). Games: levels played but not yet 3★. Projects: projects without an issued quotation. darkwizscroll: members who posted cards this week. A "Needs attention" strip for unsynced batches and the review queue.
- **Labour rate sets** (`user_rates.sets`, migration `v2_8_0_rate_sets`): several named sets (e.g. PH Region X, PH Region IX, Brunei), each with currency (₱ or B$), VAT on/off and the 10 trade rates. My rates: tabs, add (copy from a set), save, delete. Costing: the project picks a set; its rates drive trade-crew labour, its currency labels the BOM, Costing, quotation and workbook, and a no-VAT set (Brunei) removes VAT from the totals, quotation and .xlsx. Issued revisions store their currency. Older rows become one "PH Region X" set.
- **Beam Optimizer**: parameter boxes aligned (label on top, equal-height cards, 6 / 3 / 2 columns).
- **Critical Path Rush**: links are orthogonal with rounded corners, spread ports, separate lanes, and links that skip columns run in the corridors between rows, so no arrow passes behind a box; arrowheads at a fixed size. Fixed an id clash when an activity is called "S" or "F".
- **darkwizscroll**: large "Back to CEMP" button (and on phones); accuracy review of all built-in cards, packs and deep dives: water-supply test corrected to the Revised National Plumbing Code (working pressure + 50%, or 50 psi air), top-bar cutoff rule clarified, author names removed from estimating refs.

## v2.7.0: Beam Optimizer (2026-11-26)
- **Engine** `lib/beam/`: singly reinforced rectangular RC beam to NSCP 2015 (ACI 318-14): self-weight 24 kN/m³, 1.4D and 1.2D + 1.6L; bending (φMn with φ from εt, εt ≥ 0.004, As,min), shear at d (Vc = 0.17√f'c bd, 2-leg stirrups, Vs ≤ 0.66√f'c bd, s,max d/2 or d/4, Av,min), bar fit in one layer + crack-control spacing, deflection by the 409.3.1.1 minimum depth or computed (Branson Ie, ξ = 2.0, ΔL ≤ ℓ/360, long-term ≤ ℓ/240). Game rule h ≤ 3b; level headroom limit `hMax`. Cost = concrete + formwork (soffit + sides) + rebar kg (main bars with hooks or back-span anchorage, hangers, stirrups) at indicative installed rates (verify).
- **Levels** `lib/beam/levels.ts`: carport lintel, bedroom floor beam, garage girder (midspan post), balcony cantilever (tip parapet), living-room 7 m span under a 400 mm headroom (deflection governs), elevated tank beam (1.4D governs). `BEST` from `npm run beam-optimum` (68,600 designs per level); budget = 1.1 × optimum (2★), 3★ within 2%.
- Verified against an independent Python implementation: 18,000 random designs agree on every check, Mu, Vu and cost; the brute-force optima match all six levels.
- **UI** `components/BeamOptimizer.tsx` on `/games/beam?l=N`: live cost meter, elevation (loads, stirrups at the chosen spacing, bars on the tension face) and a fixed-scale cross-section, steppers and chips, Load test with demand/capacity bars and worked steps per check, quantities, "show / load the cheapest passing beam". Draft per level on the device.
- **Scores**: migration `v2_7_0_game_beam` allows `game = 'beam'` (cost = ₱, weight = kg steel). Hub panel + dashboard star count include the new game.

## v2.6.0: darkwizscroll × CEMP Practice cards (2026-11-26)
- **API** `/api/scroll/cemp` (session auth): Practice entries → cards via `toCard` (`lib/scroll/cemp.ts`): summary, Do (safe sections, ≤5), Avoid (≤4), first explanatory note, clause refs (≤4), diagram rendered to SVG on the server (`components/Diagram`). Published only by default; `?review=1` adds entries in review, honoured only for editors/admin (RLS `entries_read` enforces it anyway).
- **darkwizscroll** (`content/scroll/darkwizscroll.html`): new card type `practice` (badge Verified in CEMP / In review, diagram, Do/Avoid, refs, Open in CEMP), category **CEMP Practices** (CP), counted for dwell sparks, saved-board summary, library search over summary/avoid/refs. Cards cached in localStorage `darkwizscroll.cemp` (offline). More → **CEMP cards**: Verified only / Include in review (editors), stored as `S.cempReview`. Practice cards top-align and scroll inside the card when taller than the screen (auto margins instead of flex centring); on phones the diagram caps at 24vh and lists at 3 items.
- Tested with real Practice entries rendered through the same `toCard` + diagram path, served to the real page (desktop + 390 px).

## v2.5.0: Costing extras (2026-11-26)
- **My rates** `/estimate/rates` (`lib/rates.ts`, table `user_rates`: one row per user, RLS owner): labour rates for 10 trades (defaults: helper ₱600/day = Region X minimum ₱500 Category I from 1 May 2026 + ~20% benefits; skilled ₱700–950, verify) and a material price list `{ key: { name, unit, price, note, at } }`. Project BOM buttons: **Fill blanks from my price list** (never overwrites) and **Save prices to my list** (uses the prices as typed and saves them to the project too).
- **Trade-crew labour** (`lib/labour.ts`): preset per estimator (work quantity from the calculator result or inputs, crew, output per crew-day, basis). Labour = ceil-to-½-day(qty ÷ output) × Σ(workers × rate). New costing mode `trade` with an output override (`ItemCosting.out`); `computeCost(..., labourRates)`; xlsx writes method `trade` with crew day cost × crew-days so the formula stays live. Verified against Python and a LibreOffice recalculation (₱39,249.00).
- **Quotation revisions** (`lib/quote.ts`, table `quote_revisions`: insert/select/delete, owner of the project only): `buildQuote` (shared by the page and `issueQuote`), **Issue as Rev 0 / R1 …** stores a frozen snapshot of exactly what `QuoteDoc` prints; number suffix `-R1`, `-R2`; Revision row on the document; Revisions table with totals, deltas and changes (`diffSnaps`: added/removed items, changed lump sums, terms edited); `?rev=N` re-renders an issued revision. Issue is disabled when nothing changed since the last revision.
- `SubmitButton` takes `disabled`. Migration `v2_5_0_rates_revisions`.

## v2.4.0: Critical Path Rush (2026-11-26)
- **Engine** `lib/cpm/`: AON CPM with FS links (`topo`, `cpm`: ES/EF/LS/LF, total and free float), `planCost` (crash ₱/day + overhead/day + LDs/day late, or a hard deadline), exhaustive `optimum`, `passSteps` (worked forward/backward pass). Verified against an independent Python implementation (relaxation passes + itertools brute force): every date and float, and all three crash optima, agree.
- **Levels** `lib/cpm/levels.ts`: 1 ground water tank, 2 septic tank (tie: two critical branches), 3 bungalow structure (find the path, 3★ in 60/90/150 s, 2★ in double); 4 steel footbridge (hard deadline day 21), 5 two-storey house finishing (deadline 25, overhead ₱3,000, LDs ₱6,000), 6 barangay road (deadline 34, overhead ₱8,000, LDs ₱15,000). `best` from `npm run cpm-optimum` (L6: 110,592 combinations).
- **UI** `components/CpmRush.tsx` on `/games/cpm?l=N`: network diagram (columns by longest predecessor chain, barycentre ordering), Start overlay and clock, tap-to-mark, duration input, reveal with critical path in red, AON boxes (ES | id · d | EF / LS | TF | LF), Gantt with float tails, worked passes; crash mode with −/+ per activity, live CPM, cost meter (crash, overhead, LDs vs normal plan), optimum reveal. Stars: find = exact set + duration, by time; crash = optimum (3★), within 10% (2★), on time or soft-late (1★), hard deadline missed (0).
- **Scores**: shared queue in `lib/truss/store.ts` now takes a game key (`recordRun(run, "cpm")`, bests per game). Migration `v2_4_0_game_cpm` allows `game = 'cpm'`; cost = seconds (find) or total ₱ (crash). Hub shows a Critical Path Rush level list; dashboard and hub count stars across both games.
- LDs: fixed ₱/day in the game; note cites RA 9184 IRR Sec. 68 (at least 0.1% of the unperformed portion per day) and that RA 12009 now governs (verify).

## v2.3.0: Truss Builder patches (2026-11-26)
- **Drag joints** (`components/TrussBuilder.tsx`): mouse drags any free joint in Select/Joints mode; touch drags the selected joint through an HTML grab handle (`.tb-grab`, touch-action none: Chrome ignores touch-action on SVG shapes). Snaps to the grid, live cost follows, one undo step per move. Selection and the cost flash wait for the drop so nothing shifts the canvas mid-drag.
- **Deck types** (`DECKS` in `lib/truss/levels.ts`): timber 1.0, grating 0.5, precast planks 1.8, RC slab 100 mm 2.6 kPa (typical, verify) + per-level `extra` dead load (railings 0.2 kPa on L3, water mains 3.0 kPa on L4). Defaults reproduce every level's previous dead load.
- **BS 5950-1:2000 option** (`checkBS5950`, `pcBS`): 1.4D + 1.6L and 1.0D + 1.6L; py = Fy; LE = 1.0 L; strut curve c (Annex C, a = 5.5, E = 205 kN/mm²); tension Ae = Ke·an ≤ Ag with an = 0.85 Ag, angles via 4.6.3 (single 0.5 a2, back-to-back 0.25 a2). λ ≤ 180 kept as a game rule (the 2000 edition removed fixed limits, SCI AD 270). pc verified against an independent Python implementation.
- **Crowd patch loading**: live load on every run of panels from either end (2n − 1 positions + none), computed by superposing one solve per panel (`analyse`); verified against a brute-force numpy solve of every case (max difference 1e-11 kN). Partial crowds raise some diagonal forces 1.5–2.8× above the full-span case.
- **Crowd crossing animation** (`crossing()` frames): walkers on/off, interpolated deflected shape (exaggerated), members coloured by utilisation per crowd position, worst-so-far ratio.
- **Budgets** re-calibrated per level × deck × code by `scripts/truss-calibrate.ts` (`npm run truss-calibrate`): cheapest auto-sized Warren/Pratt/Howe over all grid depths, scaled from the v2.0.0 base budgets. Table `BUDGETS` + `budgetFor()`. Standard-setting budgets: L5 ₱101k → ₱102k, L6 ₱187k → ₱191k, others unchanged.
- **Scores**: migration `v2_3_0_game_run_settings` adds `game_runs.deck/code/std`; `game_bests.best_cost` uses standard-setting runs only; stars count in any setting. Settings remembered per level on the device.

## v2.2.0: Costing and quotations (2026-11-26)
- **Costing engine** `lib/costing.ts` (one formula for panel, quotation and workbook): per item materials (saved unit prices × BOM quantities), labour (% of materials or crew × rate × days), equipment → direct cost; OCM and profit on direct cost; item lump sum = direct × (1 + OCM% + profit%) rounded to centavos; VAT on the sum of the rounded lump sums. Verified against an independent Python calc (₱30,468.75 + VAT ₱3,656.25 = ₱34,125.00) and after LibreOffice recalculation of the workbook.
- **Costing panel** (`components/CostingPanel.tsx`) on the project page: live totals, cost shares, unpriced-line warning, Save → `saveCosting` (normalized server-side, removed items dropped). Stacks into cards on phones.
- **Quotation** `/estimate/projects/[id]/quote` (`components/QuoteDoc.tsx` + `QuoteEditor.tsx`): issuer header and logo, To/Project/Location, item lump sums (1 lot each), VAT, total, amount in words (`pesoWords`), payment terms, T&C, validity date, Prepared by / Conforme. Default number `Q-YYMMDD-XXXX`, date in Asia/Manila. Prints alone on A4.
- **Workbook** `/estimate/projects/[id]/xlsx` (`lib/quote-xlsx.ts`, exceljs): Quotation → Cost build-up → BOM with live formulas (SUMIF from BOM, IF for labour method, ROUND for lump sums) plus cached results; blue input cells; unpriced cells yellow.
- **Issuer details** on /account (`components/IssuerForm.tsx`, `lib/issuer.ts`): company, signatory, title, PRC nos., address, phone, e-mail, TIN, logo (resized on device).
- DB: migration `v2_2_0_costing_quotation` adds `estimate_projects.costing` and `profiles.issuer` (jsonb, size-checked; existing RLS covers both).

## v2.1.1: Truss Builder live cost meter (2026-11-25)
- **Live cost:** `costOf(design)` in `lib/truss/index.ts` is the one cost formula, used by the meter and by `evaluate`, so the live figure always equals the load-test cost. The meter at the top of the canvas updates on every joint, member, section change, delete, undo and template, and flashes the change (+₱ / −₱).
- **Budget bar** with 3★ (≤ 90%) and 2★ (budget) marks; green → amber → red; ₱ left / ₱ over; breakdown of steel (kg, ₱) and joints (count × ₱1,200 for both trusses).
- **Rule change:** every joint on the canvas now costs money as soon as it is placed (before, loose joints were free). Loose joints are flagged in the meter and in the results. The 18 calibration templates give the same cost as before, so level budgets are unchanged.
- Members mode with a mouse: hovering the next joint previews "next member +₱". A selected member shows id, section, length, kg and ₱. The section list shows ₱/m; the results table has a cost column. Zoom controls moved into the meter bar.

## v2.1.0: Projects, Games and darkwizscroll on the dashboard (2026-11-25)
- **Dashboard cards:** the Games hero is gone; **Games** and **Projects** are dark navy cards in the card grid, and **darkwizscroll** has its own blueprint card (navy grid, hi-vis yellow). Library menu lists Projects, Games and darkwizscroll under the modules. Account menu: "My estimates" → "My projects".
- **Games hub** (`/games`): one dark card per game from `lib/games.ts` (Truss Builder live with ★ total; Splice Zone, Pipe Puzzle, Guess the Quantity, Critical Path Rush, Spot the Hazard, Beam Optimizer marked Coming soon), then the Truss Builder level list. Icons in `components/GameIcon.tsx`.
- **darkwizscroll merged:** the single-file app now lives in `content/scroll/darkwizscroll.html` and is served behind the CEMP login at `/scroll` (`app/scroll/route.ts`; `scripts/build-scroll.ts` bakes it into `lib/scroll/html.ts` on prebuild). A small shim replaces the artifact's `window.claude.use("db"/"user")` with `/api/scroll` (session auth) and the new `scroll_docs` table (migration `v2_1_0_scroll_docs`: cards and votes readable by every signed-in user, ideas by the writer and editors; each user writes only their own document, the admin may rewrite any cards document to remove a card). Author names come from `scroll_names()`. Snapshots poll every 30 s. "← CEMP" link in the sidebar and top bar. Progress (sparks, streak, saves) stays in the browser as before.
- **Revise a saved estimate:** on a project, click an item (or "revise") → the calculator opens with the saved inputs and label (`/estimate/<calc>?p=<project>&i=<item>`). **Update item** recomputes on the server and replaces the item in place (`updateItem`; same id and position, `updatedAt` stamped); **Save as new item** keeps the original.
- **BOM grouped by item** (`components/BomTable.tsx`, `groupByItem` in `lib/bom.ts`): each item heads its own block with its materials, a subtotal and a revise link; one unit price per material fills every block (live amounts). A collapsible **Combined by material** purchase list follows. CSV export uses the same layout.
- **Header:** brand shows only "CEMP" (full name kept in the tooltip and footer); ⌂ / ✎ / ▲ glyphs replaced by line icons (`components/NavIcon.tsx`).
- **Notes formulas fix:** `MathText` now uses a scanner instead of a regex. Two formulas written back to back (`…$$\text{…}$`) were read as a display formula and swallowed the following sentences; a closing `$` followed by a letter was also refused. Rules now: inline `$…$` stays on one line, closes on a non-space and not before a digit; `$$…$$` only at a line/word start; `\$` is a literal dollar.

## v2.0.2: Formulas in notes, Conversions on phones (2026-11-24)
- **Math in notes:** `components/MathText.tsx` typesets `$…$`, `$$…$$`, `\(…\)` and `\[…\]` with KaTeX on the server (no KaTeX JavaScript sent to the browser; CSS only). Bad TeX shows in red instead of breaking the page. Money amounts like "$5 and $10" are left as text. Used on the Saved page (inside Read more) and on entry notes.
- **Phone layout:** library grids (`.lib`) use `minmax(0, 1fr)` so a wide table can't stretch the page (the Conversions page was twice the screen width, shrinking the header). Tables scroll inside their card with edge shadows; slightly tighter table padding on phones.

## v2.0.1: Play-test fixes (2026-11-24)
- **Truss Builder on phones:** tool modes (✚ Joints / ⟋ Members / ☝ Select) so a tap only does one thing; taps act on release and are ignored if the finger moved more than 10 px (scrolling and swiping no longer add joints); hit areas sized in screen pixels (about a fingertip); arrow buttons move a selected joint one grid step; Done ends a member chain; starting zoom 150–200% on phones for spans of 9 m and up; dashed preview of the joint under the mouse on desktop. Templates switch to Select mode.
- **Read more:** dashboard What's new (3 lines) and saved Notes (2 lines) are clamped with Read more / Show less; What's new stacks on phones instead of a narrow column.
- **Printing an estimate:** the bill of materials was inside a form, and print mode hid every form, so the BOM didn't print and the Items list was pushed to page 2. The BOM form now prints, panels may break across pages (rows stay whole), table headers repeat, and page margins are tighter. A small "CEMP · printed <date>" line heads the printout.

## v2.0.0: Games · Truss Builder (2026-11-24)
- **Games** section (header ▲ Games, dashboard card) with **Truss Builder**: tap grid points to place joints, tap two joints to connect, pick a section per member (single/double angles, square tubes, round pipes), or start from a Pratt, Howe or Warren template.
- **Real checks** run in the browser: 2D direct-stiffness analysis (`lib/truss/solver.ts`), loads from deck dead load, pedestrian live load and self-weight, combos 1.4D and 1.2D + 1.6L, members checked to AISC 360-10 / NSCP 2015 (tension yielding and rupture, compression buckling with Fcr, KL/r ≤ 200, L/r ≤ 300), live-load deflection ≤ L/360. Tap any member row for the step-by-step check. Results verified against an independent numpy solve and a method-of-sections hand check.
- **6 levels** (6, 9, 12, 15, 18, 24 m), ₱ cost from steel weight and joint count, stars: 1 = pass, 2 = within budget, 3 = ≤ 90% of budget.
- **Offline**: one page plays every level; drafts are kept on the device; runs queue locally and sync to the new `game_runs` table (owner-only RLS, de-duplicated by client id) when online. Personal bests via the `game_bests` view. "Save Truss Builder for offline" button on the Games page.
- Zoom (100–400%) with horizontal scroll for phones.

## v1.3.0: Depth (2026-11-24)
- **New name and logo.** CEMP now stands for **Construction Estimating and Management Platform**. New logo (truss over a dimension line, navy on gold) used in the header, login page, favicon and app icons. Header shows the full name on wide screens.
- **5 new estimators** (Estimate → add to project BOM): floor & wall tiles (pieces, boxes, adhesive or mortar bed, grout), painting (primer/finish gallons, optional skim coat), gypsum ceiling on metal furring (boards, furring, carrying channels, wall angle, hangers, screws, tape, compound), waterproofing with wall upturns (kg, kits, corner tape), roof gutter & downspout (pieces, brackets, end caps, outlets, pipes, elbows, sealant). 18 estimators in total. Defaults checked against an independent Python calculation.
- **Standards side by side on 6 more entries:** development length & lap splice, slab lap zones, one-way slab thickness & shrinkage steel, steel plate in tension, steel W-column compression, quantity takeoff measurement (DPWH pay items vs SMM2 vs NRM2/CESMM4). 14 entries now have panels.
- 5 more BS clauses in the index (BS 8110 3.12.8, 3.4.6, 3.12.5; BS 5950 4.6, 4.7), all marked to verify.

## v1.2.0: Standards side by side (2026-11-24)
- Entries can show **PH · Brunei · International** panels next to each other (stacked on phones). Your **home standard** (Profile) is shown first and outlined.
- Panels on 8 entries: concrete cover, bar spacing, hooks and bends, curing, strength sampling and acceptance, column confinement zone (ℓo), bolt holes and edge distance, fillet weld sizes. Every Brunei panel carries a "verify" badge until checked against the BS copies.
- Codes: filter by standard (All / Philippines / Brunei / International). BS 8110-1:1997, BS 5950-1:2000 and SMM2 added as Brunei reference documents with a 6-clause index.
- Merged duplicate: the concrete testing plan card no longer repeats the sampling frequency rules; they live in "Concrete strength sampling and acceptance".
- DB: `entry_standards` (RLS: read follows the entry, write editor/admin) and `profiles.home_standard` (migration v1_2_0_standards).

### Fixes from v1.1.1 feedback
- Dashboard greeting and header name skip a leading title: "Good morning, Engr. Gemz" and "Welcome, Gemz" (was "Engr.").
- Library/Admin menu: the highlighted item stays readable (navy text; the header's white hover colour leaked into the dropdown).
- Login page: one-line description of the app and a "Powered by Darkwiz Lab" footer.
- Estimating factor labels no longer name an individual author ("PH practice" presets; values unchanged).

## v1.1.1: Profile, mobile, fixes (2026-11-22)
- Header: new ⌂ Dashboard link; Library/Admin menus no longer clipped (the nav had overflow-x:auto) and use larger, wrapping text.
- "Welcome, <name>" chip with avatar and role badge (QS CRM style). Names fall back to a readable form of the e-mail ("gem.tubalado" → "Gem Tubalado").
- Profile page (/account): edit display name, title/position and photo (resized to 192 px on the device), plus the password form.
- Footer with live date and time, Darkwiz Lab credit and version. Dashboard greets by time of day with today's date.
- Dashboard "Estimate a job" card: removed the white underline on hover.
- Mobile: ☰ menu with search inside, topic sidebar collapses to "Browse topics", single-column grids, 16 px inputs (no iOS zoom), stacked footer.
- DB: profiles.avatar (data URL ≤ 200 kB) and job_title; e-mail changes are admin-only (migration v1_1_1_profile).
- Content batch v1.1.1: column confinement card rewritten (what ℓo is, end vs middle zone, worked example).
- Accuracy fix (batch v0.4.0): standard bolt hole for M24 is d + 3 = 27 mm (was listed under d + 2).

## v1.1.0: Organize + Estimate (2026-11-22)
- **One numbered topic tree** (`lib/taxonomy.ts`): 1 Concrete · 2 Masonry & finishes · 3 Steel · 4 Lumber · 5 Earthworks & foundations · 6 Water & sanitary · 7 Safety · 8 Quality · 9 Estimating & scheduling · 10 Review & reference, each with sub-topics. Tools, Practices, Learn, Codes (clauses placed by document/section) and Conversions (reference tables) now have a sidebar tree with counts, grouped card sections and a filter box. Every existing entry is placed explicitly; new ones by category or inference. Editor and New entry have a category picker; batches may set `category`.
- **Navigation**: Library ▾ (Tools, Practices, Codes, Conversions) · Estimate · Learn · search · account menu (Saved, My estimates, Change password, Help, Sign out) · Admin menu (Review, Audit, Sync & API keys, New entry, Releases, API docs).
- **Change password** page (`/account`).
- **Archive / delete entries** (admin): archive hides an entry everywhere and is restorable; delete (type DELETE) removes it with its revisions and leaves a tombstone so content sync never recreates it. Sync also skips archived entries. CELE exam overview removed from the v0.7.0 batch.
- **Estimate workspace** (`/estimate`): 13 quantity calculators: isolated footing, wall footing, beam (tie beam/girder/lintel), column, slab, concrete wall, stairs, CHB wall (blocks, mortar, bars), cement plaster, concrete ground water tank, septic tank (CHB walls, baffles, slabs, plaster), steel stand for an overhead tank, lumber board feet. Each has a dimensioned parametric sketch, PH practice presets (editable, highlighted), per-unit material snapshot, key results, BOM, cutting list, step-by-step working, CSV and print. Rebar counted bar by bar from spacing and cover, cut from 6–12 m stock with 40db laps beyond stock length; tie wire No. 16 per intersection; formwork contact area and plywood sheets. All 13 defaults matched an independent Python implementation.
- **Projects / BOM** (`/estimate/projects`): add calculator results to a project (quantities recomputed on the server), aggregated bill of materials with unit prices and totals, item list, CSV export and print. Private per user (RLS).
- Migration `v1_1_0_organize_estimate`: `entries.category`, `entry_tombstones`, `estimate_projects`.
- Dashboard: Estimate entry point and a "Browse by topic" grid replace the specialization chips.

## v1.0.0-rc.2: Speed and progress feedback (2026-11-22)
- **Functions now run in Singapore** (`vercel.json` → `sin1`), next to the Supabase database (ap-southeast-1). Before, every query crossed from the US default region (~200 ms each).
- **One auth check per request**: `lib/auth.ts` (`getMe`, `getDb`) caches the session and role for the layout and page together; `getClaims()` replaces `getUser()` in pages and middleware (local JWT verification with asymmetric keys; forged cookies still rejected).
- **Entry page**: entry, tool, bookmark and notes load in one parallel round instead of ~8 sequential queries.
- **Sync**: one upsert for all clauses, one query for all existing entries, 6 entries processed at a time with parallel writes per entry; all failures reported together (release recorded only if none). `maxDuration = 60`.
- **Feedback**: buttons show a spinner and “Syncing v0.x…”/“Publishing…” while working and block double clicks (`components/SubmitButton.tsx`); every page shows an instant loading skeleton on navigation (`app/(app)/loading.tsx`).

## v1.0.0-rc.1: Content audit, release gate, fix pass, guides (2026-11-22)
Release candidate. v1.0.0 is tagged when `/admin/audit` shows 0 blockers (all batches synced, all entries reviewed and published).
- **Audit**: `lib/audit.ts` (verify flags, hand-check drift, repo checks); `npm run audit` → `docs/AUDIT.md` (0 errors, 3 verify warnings at release); `/admin/audit` live release gate with blockers (unsynced batches, unpublished entries, missing refs/hand-checks, hand-check drift, problems linking to unpublished tools) and warnings (verify flags, in-app edits not yet in the repo, missing edition stamps, flagged reference tables). Drift check run against all 15 stored hand-checks: 0 drifting; tampered value detected.
- **Fix pass (regulations changed in 2025)**:
  - OSH: DOLE **DO 252 s.2025** (Revised IRR of RA 11058, 29 Apr 2025) supersedes DO 198-18. Construction rules are in **Sec. 22**. The OSH personnel tool now uses the Sec. 22 table (safety officers, first-aiders, nurses, physicians, dentist); v0.6.0 cards, clauses, CSHP outline (approval route, new components) and flashcards updated. Batches can now declare code documents: v0.6.0 adds DO 252 (current) and marks DO 198 superseded on sync.
  - DPWH **Item 405 revised by DO 32 s.2025**: pay items split by specified strength; payment = final quantity placed and accepted (m³). v0.5.0 clause summary, concrete-classes card, takeoff card and flashcard corrected.
  - One-way slab tool: Grade 415 note on the 420 MPa temperature-steel boundary (shows the ρ = 0.0020 alternative); results unchanged.
  - NSCP Ch. 5 numbering: 504.2 and 510.3 confirmed against AISC D/J mapping.
- **Guides**: in-app Help (`/help`: trust and limits, using CEMP, editors, admin). Help link in the nav.

## v0.9.0: Editor, review queue, revision diffs, offline/PWA (2026-11-22)
- **In-app editor** (`/entry/<slug>/edit`, editors + admin): title, summary, code-edition stamp, clause refs (`DOC | section | note`), tags, and every section kind (text, list, safe, avoid, table, flashcards, problem JSON, diagram JSON) with add/move/remove, "verify" flag and live preview. Each save = new revision (`source = 'app'`) with a required change note; published entries go back to review. Shared validation in `lib/sections.ts` (also used by `check-content`).
- **New entry** (`/entry/new`): practice, code or education drafts.
- **History & diff** (`/entry/<slug>/history`): all revisions with source, author, change note, reviewer; line diff between any two (LCS); restore an old revision as a new one.
- **Review queue** (`/admin/review`): filter by module, status, source, title; gate status per entry (missing clause ref / hand-check); bulk "mark reviewed & publish", "send drafts to review", "back to draft"; failures reported per entry.
- **Sync** keeps in-app edits (skips entries whose current revision is `source = 'app'`, lists them in the log).
- Migration `v0_9_0_editor_guards`: `entry_revisions.source`; trigger stopping a published entry from pointing to an unreviewed revision (tested); trigger allowing only the admin to stamp reviews (on insert and update).
- **PWA / offline**: web manifest + icons, service worker (`public/sw.js`): cache-first static assets, network-first pages with offline fallback, no caching of API/admin/auth/edit pages, caches wiped on sign-out. Saved page: "Make available offline" stores bookmarked entries, module lists and their scripts, so calculators run without signal.

## v0.8.0: Integration API, search, bookmarks, export (2026-11-22)
- **Integration API** `/api/v1` (route handlers, `lib/api.ts`): entries (filter by module, `updated_since`, paging), single entry, clause index, calc catalog, calc detail with worked example, `POST` compute with input validation, `?format=csv`. Bearer/`x-api-key` auth; optional CORS allow-list. In-app docs at `/api-docs`.
- Migration `v0_8_0_integration_api`: `api_clients` (admin-only RLS; SHA-256 key hashes, scopes `content`/`calc`, active flag, last-used stamp), key-gated security-definer functions `api_check`, `api_entries`, `api_clauses` (published content only), internal `api_client_ok` (not executable by clients), and `search_entries` (security invoker, so RLS applies).
- Admin: create API keys (shown once), revoke / re-activate, last-used time.
- **Search** page + header search box: entry titles, summaries and card bodies; code clauses; calculator titles.
- **Bookmarks & private notes** on every entry; new **Saved** page.
- **Export**: "Download CSV (Excel)" on every tool and checklist (inputs, results, checks, table, steps; UTF-8 BOM for Excel). Shared `lib/export.ts` also powers the API CSV output.
- Tested: DB functions with a temporary key (scope enforcement, published-only, clause index; key deleted after), route handlers for 401/403/400/404/200/CSV.

## v0.7.0: Education, CELE + PH ↔ Global (2026-11-22)
- New section kinds (`content/types.ts`, `components/Sections.tsx`): comparison **tables**, **flashcard** decks (tap to reveal, no client JS) and **worked problems** (given/find, hidden solution, answer, link to the calculator). Any section can carry `verified: false` → "verify" badge. Entry page now renders sections through the shared component.
- Worked problems are generated from `lib/calc` inside the batch (`problem()` helper), so answers always equal the tool output. All 10 matched an independent Python check.
- HGE calculators (`lib/calc/hge.ts`): hydrostatic force on a rectangular gate (vertical/inclined, center of pressure), primary consolidation settlement (NC, OC below/above σ'c).
- Content batch v0.7.0 (17 entries): CELE overview (2026 format: PSAD Day 1; AMSTHC + HGE Day 2) and 3 subject outlines; 4 flashcard decks (68 cards); 3 worked-problem sets (10 problems); 2 HGE tools; PH ↔ Global: NSCP vs US source codes, PH vs Brunei/Singapore/Malaysia (flagged verify), cylinder vs cube strength (flagged verify), site terminology.
- `check-content` validates table widths, empty decks, problem answers and problem → tool links.

## v0.6.0: Construction Management II, QA/QC & Safety (2026-11-22)
- Checklist engine (`lib/calc/checklist.ts`): pass/fail/N.A. inspection forms run in the ToolRunner with grouped headings, verdict (accepted only when nothing fails or is left unchecked), failed-item table and a **Print / save as PDF** button with print styles. Items default to "Not checked" so forms can't be pre-filled.
- 7 checklists: pre-pour, rebar placement, formwork & shoring, steel bolting & visual weld (AISC 360 N5), scaffold, excavation, daily site safety walk.
- QA/QC calcs (`lib/calc/qaqc.ts`): concrete sampling frequency (NSCP 426.12.2 vs DPWH 1 set/75 m³) and strength acceptance (running average of 3, f'c − 3.5 / 0.9f'c single-test limit).
- Safety calcs (`lib/calc/safety.ts`): OSH personnel by workforce (DO 198-18 high-risk table; brackets above 50 flagged to verify), FR/SR/TRIR, JHA with 5 × 5 risk matrix. All defaults matched an independent Python check.
- Content batch v0.6.0: 12 tools, 6 practice cards, 2 explainers; 16 clauses indexed (NSCP 426.6/426.11/426.13, AISC 360 N5, RA 11058 Secs. 5–16, DO 198-18 Secs. 14–15). `DOCS` gains RA 11058 and DOLE DO 198.
- `check-content` now validates refs to every document (not only NSCP) against clauses from the same or earlier batches.

## v0.5.0: Construction Management I (2026-11-22)
- `lib/calc/cm.ts`: PERT/CPM scheduler (text activity list, forward/backward pass, float, critical path, σ, probability via normal CDF), cost build-up (DC/OCM/profit/VAT/unit cost), concrete materials takeoff by class, rebar weight + commercial-length takeoff. All defaults matched an independent Python check.
- Calc core: `text` input fields and `table` outputs; ToolRunner renders textarea and result tables (critical path highlighted).
- Content batch v0.5.0: 4 tools, 3 QS practice cards, 2 education explainers, DPWH Blue Book Items 404/405 indexed.

## v0.4.0: Steel, Welding & Bolting (2026-11-22)
- Steel calculators (`lib/calc/steel.ts`): plate tension (yield/rupture), W-shape compression (E3), W-shape flexure with LTB (F2) + shear (G2), bolt group shear/bearing with eccentric elastic method, fillet weld strength + size limits. I-shape properties computed from plate dims. All defaults matched an independent Python check.
- 5 steel practice cards and 8 NSCP 2015 Ch. 5 clauses (AISC 360 equivalents), flagged to verify section numbering.
- Bolt-pattern diagram renderer.
- **Content-as-code**: `content/batches/*.ts` + `/admin` page with Sync button and review queue; `scripts/check-content.ts` validator. Replaces large SQL seed migrations (saves tokens and time per release).
- Calc library split into `core.ts`, `index.ts` (concrete), `steel.ts`.

## v0.3.0: Concrete Tools + Codes index (2026-11-22)
- Shared calc library `lib/calc` (pure TS, SI units, step-by-step output): development length & Class A/B laps, hooked-bar ldh, beam φMn (analysis), beam required As (design), one-way slab hmin + temperature bars, column φPn,max.
- Tool runner UI: live form, results, pass/fail checks, step-by-step substitutions, recorded hand-check panel.
- 6 tool entries seeded as **review** drafts; each has a hand-check example matched against an independent hand calculation.
- Codes page (`/codes`): NSCP 2015 clause index (20 clauses) with own-words summaries, ACI 318-14 equivalents, and links to citing cards/tools; other indexed documents listed with status.
- Dashboard Codes tile shows clauses indexed. Seed generated by `scripts/gen_v030.ts` from the calc library.

## v0.2.0: Diagram engine + Concrete Practices I (2026-11-22)
- SVG diagram engine (`components/Diagram.tsx`, spec types in `lib/diagram.ts`): span (slab/beam elevations with safe/avoid/confine zones, laps, joints, moment/shear diagrams), column (zones, hoops, laps) and section (cover/spacing callouts).
- 12 Concrete Practice cards seeded as **review** drafts: splice zones (slabs, SMF beams, SMF columns), column lo zone, SMF beam hoop zone, construction joints (beams, slabs), cover, clear spacing, hooks & bends, curing, strength sampling & acceptance.
- NSCP 2015 clause index: 11 clauses (own-words summaries + ACI 318-14 equivalents), linked to cards.
- Admin "Mark reviewed & publish" / "Unpublish" actions on entry pages (DB publish gate still enforces the rules).
- Removed GitHub Pages `CNAME` file (site is served by Vercel).

## v0.1.0: Conversions (2026-11-21)
- Unit converter: 12 categories (length, area, volume, mass, force, stress/pressure, moment, line load, unit weight, density, flow, temperature), 81 units incl. kgf/tf and board foot. Exact definition-based factors; all-units comparison table.
- Reference tables: PH rebar sizes (area, perimeter, kg/m, kg per 6/7.5/9/12 m bar), PNS 49 grades (flagged *verify* for 2020 edition), typical material unit weights (flagged *verify*), sheet steel gauge, steel pipe NPS/DN Sch 40.
- Dashboard "What's new" banner; Conversions tile shows unit/table counts.
- Shared `lib/convert.ts` (reused by the v0.8.0 API). Added CLAUDE.md release/content rules.

## v0.0.0 — Foundation (2026-11-18)
- Supabase project `CEMP` (ap-southeast-1) with full content schema: entries + revisions, code index, tools, units, reference tables, bookmarks, notes, releases.
- Row-level security: viewers read published content only; editors write drafts; only the admin publishes.
- Publish gate (DB trigger): requires a reviewed current revision, at least one code clause for Codes/Practices, and a hand-check for Tools.
- Invite-only login (password + magic link), first account becomes admin.
- Dashboard with 5 modules (Codes, Tools, Conversions, Practices, Education), specialization filters, entry viewer, releases page.
- Seed: 15 specializations, 23 tags, 20 code documents (PH + US references).
