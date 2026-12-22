// v3.27.0: more to learn: seven lessons, ten worked problems on three pages, five flashcard decks. Splice Zone game and new darkwizscroll cards ship with it.
// Hand-worked numbers are recomputed by scripts/learn-check.py.
import type { Batch, BatchEntry, Section } from "../types";
import { calcProblem, deck, handProblem } from "../problem";

const L = (e: Omit<BatchEntry, "module">): BatchEntry => ({ module: "education", ...e });
const NA = "n/a (not code based)";
const text = (heading: string, t: string): Section => ({ kind: "text", heading, text: t });
const list = (heading: string, items: string[]): Section => ({ kind: "list", heading, items });
const good = (heading: string, items: string[]): Section => ({ kind: "safe", heading, items });
const bad = (heading: string, items: string[]): Section => ({ kind: "avoid", heading, items });
const table = (heading: string, columns: string[], rows: string[][], verified?: boolean): Section => ({ kind: "table", heading, columns, rows, ...(verified === false ? { verified } : {}) });

const batch: Batch = {
  version: "v3.27.0",
  batch_name: "More to learn, and the Splice Zone game",
  notes: [
    "New game Splice Zone: slide each lap to where the code allows it, in beams, columns and slabs. Six levels",
    "Seven lessons that start from the site: load takedown, shear and moment diagrams, lap splices, mix water, earthquake forces, crashing a schedule, drawing to price",
    "Worked problems on structural analysis, surveying and roads, and materials and engineering economy",
    "Five new flashcard decks: structural analysis, surveying and transportation, construction materials, plumbing, engineering economy",
    "42 new darkwizscroll cards: numbers worth knowing, myths, site scenarios, quizzes, and stories from Manila to Temburong",
  ],
  clauses: [],
  entries: [
    /* ---------- lessons ---------- */
    L({ slug: "lesson-load-takedown", specialization: "concrete", category: "concrete-design", tags: ["slab", "beam", "column", "footing"], refs: [],
      title: "Load takedown: from the slab to the soil", summary: "How to add up what one column carries, floor by floor, and end with a first footing size.",
      sections: [
        text("The idea", "Every column carries the floor area nearest to it. Draw lines halfway to the neighboring columns on each side: the rectangle you get is the tributary area. Multiply it by the load per square meter, add the beams and the column itself, and repeat for every floor."),
        table("Typical starting loads", ["Load", "Value", "Where it comes from"], [
          ["Reinforced concrete", "24 kN/m³", "Slab of 125 mm = 3.0 kPa"], ["Finishes and ceiling", "1.0 to 1.5 kPa", "Topping, tiles, ceiling, utilities"],
          ["Light partitions", "1.0 kPa", "Spread over the floor"], ["Live load, house", "1.9 kPa", "NSCP Chapter 2"], ["Live load, office", "2.4 kPa", "NSCP Chapter 2"] ]),
        handProblem("Interior column of a two-storey house", {
          statement: "Columns stand on a 5 m by 4 m grid. Both elevated levels have a 125 mm slab, 1.1 kPa of finishes, 1.0 kPa of partitions and 1.9 kPa live load. Beams are 250 × 400 mm deep overall, columns 300 × 300 mm and 3 m high.",
          given: ["Tributary area = 5 × 4 = 20 m²", "Concrete = 24 kN/m³", "Allowable soil pressure = 150 kPa", "Allow 10% for the weight of the footing"],
          find: "Factored load on the ground-floor column and a first footing size",
          steps: ["Slab dead load = 24 × 0.125 + 1.1 + 1.0 = 5.1 kPa, times 20 m² = 102.0 kN", "Beam below the slab = 0.25 × (0.40 − 0.125) × 24 = 1.65 kN/m, times (5 + 4) m = 14.85 kN",
            "Column = 0.30 × 0.30 × 3 × 24 = 6.48 kN", "D per floor = 102.0 + 14.85 + 6.48 = 123.33 kN; L per floor = 1.9 × 20 = 38 kN",
            "Pu for two floors = 2 × (1.2 × 123.33 + 1.6 × 38) = 2 × 208.80 = 417.6 kN", "Service load = 2 × (123.33 + 38) = 322.7 kN", "Footing area = 322.7 × 1.10 / 150 = 2.37 m², so the side is √2.37 = 1.54 m"],
          answer: ["Pu ≈ 418 kN", "First footing size: 1.55 × 1.55 m"] }),
        bad("Easy to get wrong", ["Sizing the footing area with factored loads. Allowable soil pressure goes with service loads; factored loads are for the concrete and bars.", "Counting the slab twice inside the beam depth.", "Forgetting the roof deck, water tank or a wall that sits on one beam only."]),
        good("A quick sense check", ["House floors usually land near 7 to 9 kPa in total service load.", "An interior column carries about twice an edge column and four times a corner column."]),
      ] }),
    L({ slug: "lesson-shear-moment-diagrams", code_edition: NA, specialization: "cele", category: "concrete-design", tags: ["beam"], refs: [],
      title: "Shear and moment diagrams without tears", summary: "Four rules, two fully worked beams, and what the diagrams tell the rebar crew.",
      sections: [
        list("Four rules that draw any diagram", ["Find the reactions first and check that they add up to the load.", "A point load makes a jump in shear. A uniform load makes shear slope down by w for every meter.", "The change in moment between two points equals the area under the shear diagram.", "Moment peaks where shear crosses zero."]),
        handProblem("1. Uniform load plus a point load", {
          statement: "A 6 m simple beam carries 20 kN/m over its full length and a 30 kN load 2 m from the left support A.",
          given: ["L = 6 m", "w = 20 kN/m", "P = 30 kN at 2 m from A"], find: "Reactions, the zero-shear point and the maximum moment",
          steps: ["RA = 20 × 6 / 2 + 30 × 4 / 6 = 60 + 20 = 80 kN", "RB = 60 + 30 × 2 / 6 = 70 kN; check: 80 + 70 = 150 = 20 × 6 + 30", "Shear just left of P = 80 − 20 × 2 = 40 kN; just right = 40 − 30 = 10 kN",
            "Shear reaches zero 10 / 20 = 0.5 m past the load, at x = 2.5 m", "Mmax = 80 × 2.5 − 20 × 2.5² / 2 − 30 × 0.5 = 200 − 62.5 − 15 = 122.5 kN·m"],
          answer: ["RA = 80 kN, RB = 70 kN", "Mmax = 122.5 kN·m at 2.5 m from A"] }),
        handProblem("2. Beam with an overhang", {
          statement: "A beam rests on A and B, 6 m apart, and extends 2 m past B. It carries 15 kN/m over the whole 8 m.",
          given: ["Span AB = 6 m", "Overhang = 2 m", "w = 15 kN/m"], find: "Largest sagging and hogging moments and the point where the moment changes sign",
          steps: ["Moments about A: RB = 15 × 8 × 4 / 6 = 80 kN", "RA = 15 × 8 − 80 = 40 kN", "Zero shear at x = 40 / 15 = 2.67 m from A", "Sagging M = 40 × 2.667 − 15 × 2.667² / 2 = 53.3 kN·m",
            "Hogging M at B = 15 × 2² / 2 = 30 kN·m", "M = 0 where 40x = 7.5x², so x = 5.33 m from A"],
          answer: ["+53.3 kN·m at 2.67 m from A", "−30 kN·m at B", "Sign changes at 5.33 m from A"] }),
        text("What the rebar crew reads in it", "Sagging needs bottom bars and hogging needs top bars. In the second beam the top bars over B must run past the point 0.67 m inside the span where the moment changes sign, plus an extension. That one point explains most bar cut-offs you see on a plan."),
      ] }),
    L({ slug: "lesson-lap-splices", specialization: "concrete", category: "concrete-rebar", tags: ["rebar", "beam", "column", "slab"],
      refs: [{ section: "425.5.2", note: "Tension lap classes" }, { section: "418.6.3", note: "Laps in special moment frame beams" }, { section: "418.7.4", note: "Laps in special moment frame columns" }],
      title: "Lap splices: where, how long and why", summary: "The three questions to ask before any lap, with a worked lap length. Practice them in the Splice Zone game.",
      sections: [
        text("Why the location matters", "A lap hands the force of one bar to the next through the concrete between them. It works best where the bars are pulled least and the concrete is not about to crack. So the good location moves with the member: top bars near midspan, bottom bars toward the supports, column bars at mid-height."),
        table("Where laps go", ["Bars", "Good place", "Keep out"], [
          ["Beam, top", "Near midspan", "Over the column and near it"], ["Beam, bottom", "Toward the supports", "Middle of the span"],
          ["Beam in a special moment frame", "As above", "The joint, and 2h from the column face"], ["Column in a special moment frame", "Center half of the clear height", "The top and bottom quarters"] ]),
        calcProblem("Lap length of 20 mm bottom bars", "The bottom bars of a beam are 20 mm, Grade 415, in 21 MPa concrete. Cover to the center of the bar is 60 mm.",
          "dev-length-tension", { db: 20, fy: 415, fc: 21, cb: 60 }, "tool-development-length-and-lap-splice", "Development length and the Class B lap"),
        list("Three questions before the crew ties a lap", ["Is this bar in tension here, and how hard is it working?", "Is the lap long enough for this bar size, position and concrete?", "Are too many bars lapping at the same place?"]),
        bad("Common mistakes", ["Using 40 bar diameters for everything. Top bars and weak concrete need more.", "Lapping all column bars just above the slab in a seismic frame.", "Leaving out the closer hoops along a lap in a seismic frame.", "Measuring the lap after the bars were cut short."]),
      ] }),
    L({ slug: "lesson-mix-water", code_edition: NA, specialization: "concrete", category: "concrete-materials", tags: ["concreting"], refs: [],
      title: "Mix water: the number that decides everything", summary: "Water–cement ratio, wet sand and the correction every site mix needs, with a worked batch.",
      sections: [
        text("One ratio rules", "For the same materials, strength follows the ratio of water to cement by weight. Lower ratio, stronger and tighter concrete. What makes it hard on site is that sand and gravel bring water of their own, or steal some."),
        table("How strength grows with age", ["Age", "Share of the 28-day strength"], [["3 days", "about 46%"], ["7 days", "about 70%"], ["14 days", "about 88%"], ["28 days", "100%"]]),
        text("Where the table comes from", "It uses the common curve t / (4 + 0.85t) for normal cement with moist curing. Fast cement, cold weather, fly ash or poor curing change it, so stripping still depends on tests or the specification."),
        handProblem("Correct a batch for wet sand", {
          statement: "A mix needs 360 kg of cement, 180 kg of water, 750 kg of sand and 1,050 kg of gravel per m³, both saturated and surface-dry. Today the sand carries 4% surface water and the gravel is dry enough to absorb 0.5%.",
          given: ["Design water–cement ratio = 180 / 360 = 0.50", "Sand: +4% free water", "Gravel: absorbs 0.5%"], find: "What to weigh today, and the real ratio if nobody corrects it",
          steps: ["Water in the sand = 0.04 × 750 = 30 kg, so weigh 750 + 30 = 780 kg of wet sand", "Water taken by the gravel = 0.005 × 1,050 = 5.25 kg, so weigh 1,050 − 5.25 = 1,044.75 kg", "Water to add = 180 − 30 + 5.25 = 155.25 kg",
            "Without the correction the mix holds 180 + 30 − 5.25 = 204.75 kg of free water", "Real ratio = 204.75 / 360 = 0.57"],
          answer: ["Add 155 kg of water, 780 kg of sand and 1,045 kg of gravel", "Uncorrected, the ratio is 0.57 instead of 0.50"] }),
        good("On site", ["Cover the sand pile and check it again after rain.", "Keep the slump in range with admixture, not with the hose.", "Write the added water in the pour log."]),
      ] }),
    L({ slug: "lesson-earthquake-force", specialization: "concrete", category: "concrete-design", tags: ["beam", "column"], refs: [],
      title: "How big is the earthquake force?", summary: "The static method of NSCP 208 explained in plain words and worked for a four-storey frame.",
      sections: [
        text("The idea", "The static method replaces the shaking with one sideways force at the base, the base shear V. It is a share of the building's weight. The share gets smaller when the building is flexible (long period T) and when the frame can yield without breaking (high R)."),
        table("What each letter means", ["Letter", "Meaning", "In the example"], [["W", "Seismic weight", "4,800 kN"], ["Ca, Cv", "How hard the ground shakes at this zone and soil", "0.44 and 0.64 (Zone 4, soil SD, no fault nearby)"],
          ["I", "Importance", "1.0"], ["R", "Ductility of the system", "8.5, special concrete moment frame"], ["T", "Period", "0.0731 × h^0.75"]]),
        handProblem("Four-storey moment frame", {
          statement: "A four-storey special concrete moment frame has floors of 1,200 kN each, spaced at 3.2 m. Find the base shear and share it to the floors.",
          given: ["W = 4 × 1,200 = 4,800 kN", "Height = 12.8 m", "Ca = 0.44, Cv = 0.64, I = 1.0, R = 8.5, Z = 0.4, Nv = 1.0"], find: "V and the force at each level",
          steps: ["T = 0.0731 × 12.8^0.75 = 0.495 s", "V = Cv I W / (R T) = 0.64 × 4,800 / (8.5 × 0.495) = 730.6 kN", "Upper limit = 2.5 Ca I W / R = 2.5 × 0.44 × 4,800 / 8.5 = 621.2 kN: this governs",
            "Lower limits: 0.11 Ca I W = 232.3 kN, and in Zone 4, 0.8 Z Nv I W / R = 180.7 kN", "T is below 0.7 s, so no extra force goes to the roof",
            "Floors weigh the same, so the shares follow height: 1 : 2 : 3 : 4 out of 10"],
          answer: ["V = 621 kN (about 13% of the weight)", "From the roof down: 248.5, 186.4, 124.2 and 62.1 kN"] }),
        list("What to take to site", ["Lighter upper floors mean smaller forces. A thick topping or a new roof tank is an earthquake load too.", "R = 8.5 is only earned by the detailing: hoops, hooks and laps in the right places.", "Swapping the bars or hoops on site changes the R the design relied on."]),
        bad("Limits of this lesson", ["One regular building, one direction, no redundancy factor, no torsion.", "Near a known fault, Ca and Cv go up.", "Use the Structural Analysis tool and the code for a real design."]),
      ] }),
    L({ slug: "lesson-crashing-a-schedule", code_edition: NA, specialization: "pert-cpm", category: "estimating-scheduling", tags: ["scheduling"], refs: [],
      title: "Crashing a schedule: when faster is cheaper", summary: "How to buy days on the critical path one at a time, and when to stop.",
      sections: [
        text("The idea", "Every day on site costs money: rent, supervision, equipment on hire. Shortening the job saves that. Shortening an activity costs overtime or a second crew. Keep buying the cheapest day on the critical path as long as it costs less than the day it saves."),
        handProblem("Four activities, one deadline", {
          statement: "A starts the job. B and C both follow A. D follows both B and C. Site overhead is ₱5,000 per day.",
          given: ["A: 4 days, can go to 3 at ₱4,000 per day", "B: 6 days, can go to 4 at ₱3,000 per day", "C: 8 days, can go to 6 at ₱2,500 per day", "D: 5 days, can go to 3 at ₱6,000 per day"],
          find: "The cheapest duration and the money saved",
          steps: ["Paths: A-B-D = 15 days, A-C-D = 17 days. The job takes 17 days and A-C-D is critical", "Cheapest critical day is C at ₱2,500. Buy 2 days: 17 → 15 days, cost ₱5,000. Both paths are now critical and C is at its limit",
            "Next cheapest is A at ₱4,000, which shortens both paths. Buy 1 day: 15 → 14 days", "The next option is D at ₱6,000 per day, more than the ₱5,000 it saves. Stop",
            "Saved overhead = 3 × 5,000 = ₱15,000; crash cost = 5,000 + 4,000 = ₱9,000"],
          answer: ["Best duration = 14 days", "Net saving = ₱6,000"] }),
        bad("Easy to get wrong", ["Crashing an activity that is not critical. It costs money and saves nothing.", "Missing the moment a second path becomes critical.", "Forgetting that liquidated damages or a bonus change the value of a day."]),
        good("Try it", ["The crash levels of Critical Path Rush in Games are this same exercise, with the best answer to compare with."]),
      ] }),
    L({ slug: "lesson-drawing-to-price", code_edition: NA, specialization: "cost-estimation", category: "estimating-cost", tags: ["estimating", "takeoff", "wall"], refs: [],
      title: "From drawing to price: one wall, start to finish", summary: "A 40 m² CHB wall taken from quantity to a price with VAT, with every step shown.",
      sections: [
        list("The order never changes", ["Quantity from the drawing", "Waste and cutting", "Material cost", "Labour from crew output", "Overhead and profit", "VAT"]),
        handProblem("40 m² of 100 mm CHB wall", {
          statement: "Price 40 m² of CHB wall. The prices are examples only: use your own.",
          given: ["12.5 blocks per m², 5% waste, ₱18 per block", "Cement, sand and bars for the wall = ₱4,350", "Crew: one mason at ₱900 and one helper at ₱650 per day, 10 m² per day", "Overhead 10%, profit 8%, VAT 12%"],
          find: "Labour per m², direct cost and the price with VAT",
          steps: ["Blocks = 40 × 12.5 × 1.05 = 525 pcs, times ₱18 = ₱9,450", "Labour = (900 + 650) / 10 = ₱155 per m², times 40 = ₱6,200", "Direct cost = 9,450 + 4,350 + 6,200 = ₱20,000",
            "Overhead and profit = 18% × 20,000 = ₱3,600, so the price before VAT is ₱23,600", "VAT = 12% × 23,600 = ₱2,832"],
          answer: ["Labour = ₱155 per m²", "Price with VAT = ₱26,432, or about ₱661 per m²"] }),
        bad("Where estimates go wrong", ["Taking off openings but forgetting the lintels and stiffener columns.", "Using the best day's output instead of the average one.", "Adding the waste twice, once in the quantity and again in the price."]),
        good("In CEMP", ["The CHB calculator gives the blocks, mortar and bars.", "My rates keeps your crew costs, and the project page builds the quotation."]),
      ] }),

    /* ---------- worked problems ---------- */
    L({ slug: "problems-structural-analysis", code_edition: NA, specialization: "cele", category: "learn-cele", tags: ["beam", "truss"], refs: [],
      title: "Worked problems: structural analysis", summary: "Truss by sections, beam deflection and a propped cantilever, each solved step by step.",
      sections: [
        handProblem("1. Truss by the method of sections", {
          statement: "A Pratt truss has four 3 m panels and is 3 m deep. Each of the three interior bottom joints carries 40 kN. Find the forces in the second panel.",
          given: ["Span = 12 m", "Reactions = 3 × 40 / 2 = 60 kN each", "The diagonal of panel 2 runs from the top at 3 m to the bottom at 6 m"], find: "Bottom chord, top chord and diagonal of the second panel",
          steps: ["Cut through panel 2 and keep the left part: 60 kN up at 0 m, 40 kN down at 3 m", "Moments about the top joint at 3 m: bottom chord × 3 = 60 × 3, so 60 kN tension", "Moments about the bottom joint at 6 m: top chord × 3 = 60 × 6 − 40 × 3 = 240, so 80 kN compression",
            "Vertical forces: diagonal × sin 45° = 60 − 40 = 20, so 28.3 kN tension"],
          answer: ["Bottom chord = 60 kN (tension)", "Top chord = 80 kN (compression)", "Diagonal = 28.3 kN (tension)"] }),
        handProblem("2. Deflection of a steel beam", {
          statement: "A 6 m simple steel beam carries a uniform live load of 12 kN/m. Its moment of inertia is 80 × 10⁶ mm⁴.",
          given: ["E = 200,000 MPa", "Limit L/360"], find: "Live-load deflection and whether it passes",
          steps: ["δ = 5wL⁴ / (384EI)", "δ = 5 × 12 × 6,000⁴ / (384 × 200,000 × 80 × 10⁶) = 12.7 mm", "Limit = 6,000 / 360 = 16.7 mm"], answer: ["δ = 12.7 mm, under 16.7 mm: passes"] }),
        handProblem("3. Propped cantilever", {
          statement: "A beam is fixed at A and simply supported at B, 8 m away. It carries 10 kN/m over its full length.",
          given: ["L = 8 m", "w = 10 kN/m"], find: "Reaction at B, the fixed-end moment and the largest sagging moment",
          steps: ["Take away B: the tip drops wL⁴/8EI. The reaction pushes it back RB L³/3EI. Set them equal: RB = 3wL/8 = 30 kN", "RA = 80 − 30 = 50 kN", "MA = 10 × 8² / 2 − 30 × 8 = 80 kN·m, which is wL²/8, hogging",
            "Zero shear 30 / 10 = 3 m from B; M = 30 × 3 − 10 × 3² / 2 = 45 kN·m sagging"],
          answer: ["RB = 30 kN, RA = 50 kN", "MA = 80 kN·m hogging", "Mmax sagging = 45 kN·m, 3 m from B"] }),
      ] }),
    L({ slug: "problems-surveying-roads", code_edition: NA, specialization: "cele", category: "learn-cele", tags: ["pre-construction"], refs: [],
      title: "Worked problems: surveying and roads", summary: "Differential leveling, a lot area by coordinates, a simple curve and stopping sight distance.",
      sections: [
        handProblem("1. Differential leveling", {
          statement: "Carry the elevation of BM A (100.000 m) to point B through one turning point.",
          given: ["On A: backsight 1.525", "On TP1: foresight 2.310, then backsight 1.180", "On B: foresight 0.865"], find: "Elevation of B, with the arithmetic check",
          steps: ["Height of instrument 1 = 100.000 + 1.525 = 101.525", "TP1 = 101.525 − 2.310 = 99.215", "Height of instrument 2 = 99.215 + 1.180 = 100.395", "B = 100.395 − 0.865 = 99.530", "Check: ΣBS − ΣFS = 2.705 − 3.175 = −0.470 = 99.530 − 100.000"], answer: ["B = 99.530 m"] }),
        handProblem("2. Lot area by coordinates", {
          statement: "The corners of a lot, in order, are (0, 0), (40, 10), (55, 45) and (15, 50), in meters.", given: ["Four corners in order around the lot"], find: "Area of the lot",
          steps: ["Multiply each x by the next y and subtract the next x times this y", "0×10 − 40×0 = 0", "40×45 − 55×10 = 1,250", "55×50 − 15×45 = 2,075", "15×0 − 0×50 = 0", "Area = 3,325 / 2"], answer: ["Area = 1,662.5 m²"] }),
        handProblem("3. Simple curve", {
          statement: "Two road tangents meet at sta 10+240 with a deflection angle of 36°. The curve radius is 250 m.", given: ["I = 36°", "R = 250 m", "PI = 10+240"], find: "Tangent, length, external distance and the stations of PC and PT",
          steps: ["T = R tan(I/2) = 250 × tan 18° = 81.23 m", "L = πRI/180 = 157.08 m", "E = R (1/cos 18° − 1) = 12.87 m", "PC = 10+240 − 81.23 = 10+158.77", "PT = PC + L = 10+315.85. Not PI + T: the curve is shorter than the two tangents"], answer: ["T = 81.23 m, L = 157.08 m, E = 12.87 m", "PC = 10+158.77, PT = 10+315.85"] }),
        handProblem("4. Stopping sight distance", {
          statement: "Find the stopping sight distance on a level road at 80 kph.", given: ["Reaction time = 2.5 s", "Deceleration = 3.4 m/s²"], find: "Reaction distance, braking distance and the total",
          steps: ["Reaction = 0.278 × 80 × 2.5 = 55.6 m", "Braking = 0.039 × 80² / 3.4 = 73.4 m", "Total = 55.6 + 73.4"], answer: ["Stopping sight distance = 129 m"] }),
      ] }),
    L({ slug: "problems-economy-equipment", code_edition: NA, specialization: "cele", category: "learn-cele", tags: ["estimating"], refs: [],
      title: "Worked problems: engineering economy on site", summary: "A monthly loan payment, the hourly cost of a machine, and when to stop renting and buy.",
      sections: [
        handProblem("1. Monthly payment of a loan", { statement: "A contractor borrows ₱2,000,000 for a backhoe at 12% a year, compounded monthly, and pays it over 5 years.", given: ["i = 1% per month", "n = 60 months"], find: "Monthly payment and total interest",
          steps: ["A = P i / (1 − (1 + i)⁻ⁿ)", "A = 2,000,000 × 0.01 / (1 − 1.01⁻⁶⁰) = 44,488.90", "Total paid = 60 × 44,488.90 = 2,669,334"], answer: ["About ₱44,489 per month", "Interest over 5 years = about ₱669,300"] }),
        handProblem("2. What a machine costs per hour", { statement: "A concrete mixer costs ₱180,000, lasts 8 years, sells for ₱20,000 at the end and works 1,200 hours a year.", given: ["Straight-line depreciation"], find: "Depreciation per year and per hour",
          steps: ["Per year = (180,000 − 20,000) / 8 = ₱20,000", "Per hour = 20,000 / 1,200 = ₱16.67"], answer: ["₱20,000 per year", "₱16.67 per hour, before fuel, repairs and the operator"] }),
        handProblem("3. Rent or buy?", { statement: "The same mixer rents for ₱1,500 a day. If you own it, you pay ₱20,000 depreciation and ₱10,000 upkeep a year, plus ₱200 a day to run.", given: ["Rental includes running costs"], find: "Days of use per year where owning becomes cheaper",
          steps: ["Own: 30,000 + 200d. Rent: 1,500d", "Equal when 1,300d = 30,000, so d = 23.1 days"], answer: ["Buy if you use it 24 days a year or more"] }),
      ] }),

    /* ---------- flashcards ---------- */
    L({ slug: "flashcards-structural-analysis", code_edition: NA, specialization: "cele", category: "learn-cele", tags: ["beam", "truss"], refs: [],
      title: "Flashcards: structural analysis", summary: "16 cards on moments, deflections, trusses and indeterminate beams.",
      sections: [deck("Structural analysis", [
        ["Maximum moment, simple beam, uniform load?", "wL²/8 at midspan"], ["Maximum moment, simple beam, point load at midspan?", "PL/4"], ["Point load at distance a from one end, b from the other?", "Pab/L under the load"],
        ["Cantilever, uniform load: moment at the support?", "wL²/2"], ["Fixed-fixed beam, uniform load: end and midspan moments?", "wL²/12 at the ends, wL²/24 at midspan"], ["Fixed-fixed beam, point load at midspan?", "PL/8 at the ends and at midspan"],
        ["Midspan deflection, simple beam, uniform load?", "5wL⁴/384EI"], ["Midspan deflection, simple beam, point load at midspan?", "PL³/48EI"], ["Tip deflection of a cantilever: uniform load and tip load?", "wL⁴/8EI and PL³/3EI"],
        ["How does shear relate to moment?", "Shear is the slope of the moment diagram: V = dM/dx"], ["When is a plane truss statically determinate?", "m + r = 2j (members + reactions = 2 × joints), if it is also stable"],
        ["How do you spot a zero-force member?", "Two members meet at an unloaded joint and are not in line: both are zero. Three meet and two are in line: the third is zero."],
        ["Degree of indeterminacy of a propped cantilever?", "1"], ["Euler buckling load?", "Pcr = π²EI/(KL)²"], ["K for pinned-pinned, fixed-free, fixed-fixed, fixed-pinned (theory)?", "1.0, 2.0, 0.5, 0.7"],
        ["What does an influence line show?", "How one effect at one point changes as a unit load moves along the structure"],
      ])] }),
    L({ slug: "flashcards-surveying-transport", code_edition: NA, specialization: "cele", category: "learn-cele", tags: ["pre-construction"], refs: [],
      title: "Flashcards: surveying and transportation", summary: "15 cards on leveling, curves, sight distance and traffic.",
      sections: [deck("Surveying and transportation", [
        ["Height of instrument?", "Known elevation + backsight"], ["Elevation of the next point?", "Height of instrument − foresight"], ["Arithmetic check in leveling?", "ΣBS − ΣFS = last elevation − first elevation"],
        ["Latitude and departure of a line?", "Latitude = L cos(bearing), departure = L sin(bearing)"], ["Relative precision of a traverse?", "Error of closure ÷ perimeter, written as 1 : n"], ["Tangent of a simple curve?", "T = R tan(I/2)"],
        ["Length of a simple curve?", "L = πRI/180"], ["External distance?", "E = R (sec(I/2) − 1)"], ["Middle ordinate?", "M = R (1 − cos(I/2))"], ["Degree of curve, metric, 20 m arc?", "D = 1145.916 / R"],
        ["Volume by average end area?", "V = L (A1 + A2)/2"], ["Prismoidal formula?", "V = L (A1 + 4Am + A2)/6"], ["Stopping sight distance on level road?", "0.278Vt + 0.039V²/a, with V in kph, t in s, a in m/s²"],
        ["Flow, speed and density?", "q = u × k"], ["Superelevation and side friction?", "e + f = V²/127R, with V in kph and R in m"],
      ])] }),
    L({ slug: "flashcards-materials-testing", code_edition: NA, specialization: "cele", category: "concrete-curing-testing", tags: ["concreting", "inspection"], refs: [],
      title: "Flashcards: construction materials and testing", summary: "15 cards on cement, aggregates, concrete, steel and soil tests.",
      sections: [deck("Materials and testing", [
        ["What does the slump test measure?", "Consistency (workability), not strength"], ["Slump cone: layers and rods per layer?", "3 layers of equal volume, 25 strokes each"], ["Standard cylinder sizes?", "150 × 300 mm and 100 × 200 mm"],
        ["Fineness modulus of sand?", "Sum of the cumulative percent retained on the standard sieves ÷ 100. Usual range 2.3 to 3.1"], ["What does the Los Angeles test measure?", "Resistance of coarse aggregate to abrasion and impact"],
        ["Saturated surface-dry?", "Pores full of water, surface dry. The aggregate neither gives nor takes mix water."], ["Four main compounds of Portland cement?", "C3S (early strength), C2S (later strength), C3A (fast set, heat), C4AF"],
        ["Why is gypsum added to cement?", "To slow the flash set of C3A"], ["Type II and Type V cement?", "Moderate and high sulfate resistance"], ["Water–cement ratio and strength?", "Lower ratio, higher strength, as long as the concrete can be compacted"],
        ["Core test acceptance (ACI/NSCP)?", "Average of 3 cores ≥ 0.85 f'c and none below 0.75 f'c"], ["Split tensile strength of a cylinder?", "2P/πLD"], ["Rebar Grade 60 yield strength?", "About 415 to 420 MPa"],
        ["Proctor test gives you?", "Maximum dry density and optimum moisture content"], ["Plasticity index?", "PI = liquid limit − plastic limit"],
      ])] }),
    L({ slug: "flashcards-plumbing", code_edition: "UPC basis (verify)", specialization: "cele", category: "water-plumbing", tags: ["inspection"], refs: [],
      title: "Flashcards: plumbing for the site engineer", summary: "15 cards on traps, vents, slopes, fixture units and testing. UPC-based values to confirm in the local code.",
      sections: [deck("Plumbing (UPC basis)", [
        ["What does a trap do?", "Holds a plug of water that stops sewer gas"], ["Trap seal depth?", "50 to 100 mm"], ["Why vent a trap?", "So flowing water cannot suck the seal out"], ["Minimum slope of horizontal drains?", "2% (¼ in per foot). 1% may be allowed for 100 mm and larger"],
        ["Smallest trap for a water closet, a shower, a lavatory?", "75 mm, 50 mm, 32 mm"], ["Drainage fixture units: WC, shower, lavatory, kitchen sink?", "3, 2, 1, 2 (private use, 6 L flush WC)"],
        ["May a drain get smaller in the direction of flow?", "No"], ["Fitting from a horizontal branch into a stack?", "Sanitary tee or wye"], ["Fitting from horizontal into horizontal?", "Wye with a ⅛ bend, never a sanitary tee"],
        ["Water test of drainage piping?", "3 m head for 15 minutes, no leaks"], ["Air gap at a faucet?", "At least twice the opening, so dirty water cannot flow back"], ["What causes water hammer?", "A fast-closing valve stopping moving water. An air chamber or arrester absorbs it"],
        ["Fall of a 12 m drain at 2%?", "0.24 m"], ["Static pressure per meter of water?", "9.81 kPa, so a tank 10 m up gives about 98 kPa"], ["Cleanout?", "An opening to rod the line. Place one at the upper end of each horizontal drain and at big changes of direction"],
      ], false)] }),
    L({ slug: "flashcards-engineering-economy", code_edition: NA, specialization: "cele", category: "learn-cele", tags: ["estimating"], refs: [],
      title: "Flashcards: engineering economy", summary: "12 cards on interest, annuities, depreciation and choosing between options.",
      sections: [deck("Engineering economy", [
        ["Simple interest?", "I = Prt"], ["Compound amount?", "F = P(1 + i)ⁿ"], ["Effective annual rate?", "(1 + r/m)^m − 1"], ["12% compounded monthly is what effective rate?", "12.68%"],
        ["Present worth of an annuity?", "P = A (1 − (1 + i)⁻ⁿ)/i"], ["Future worth of an annuity?", "F = A ((1 + i)ⁿ − 1)/i"], ["Present worth of a perpetuity?", "P = A/i"], ["Straight-line depreciation?", "(First cost − salvage)/life"],
        ["Book value after m years, straight line?", "First cost − m × yearly depreciation"], ["Break-even point?", "Fixed cost ÷ (price − variable cost per unit)"], ["Benefit–cost ratio that justifies a project?", "1.0 or more"], ["Rate of return?", "The interest rate that makes the net present worth zero"],
      ])] }),
  ],
};
export default batch;
