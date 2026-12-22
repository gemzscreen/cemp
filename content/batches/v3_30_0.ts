// v3.30.0: eight lessons (soils, water, steel, formwork, bars, billing), eleven worked problems on three pages, four flashcard decks. New darkwizscroll topics ship with it.
// Hand-worked numbers are recomputed by scripts/learn-check-3-30.py.
import type { Batch, BatchEntry, Section } from "../types";
import { deck, handProblem } from "../problem";

const L = (e: Omit<BatchEntry, "module">): BatchEntry => ({ module: "education", ...e });
const NA = "n/a (not code based)";
const text = (heading: string, t: string): Section => ({ kind: "text", heading, text: t });
const list = (heading: string, items: string[]): Section => ({ kind: "list", heading, items });
const good = (heading: string, items: string[]): Section => ({ kind: "safe", heading, items });
const bad = (heading: string, items: string[]): Section => ({ kind: "avoid", heading, items });
const table = (heading: string, columns: string[], rows: string[][], verified?: boolean): Section => ({ kind: "table", heading, columns, rows, ...(verified === false ? { verified } : {}) });

const batch: Batch = {
  version: "v3.30.0",
  batch_name: "Soils, water, steel and site money: more to learn and to scroll",
  notes: [
    "Eight new lessons: isolated footings, retaining walls, column buckling, water pressure, cutting bars, formwork pressure, progress billing, earthwork volumes",
    "Eleven worked problems on hydraulics, soil mechanics and steel",
    "Four new flashcard decks: Building Code and accessibility, contracts and billing, math and mechanics, roads and pavements",
    "darkwizscroll has five new topics: Soils & Earthworks, Water & Drainage, Roads, Running the Site and Building Code, plus three deep dives",
  ],
  clauses: [],
  entries: [
    /* ---------- lessons ---------- */
    L({ slug: "lesson-isolated-footing", specialization: "concrete", category: "earthworks-foundations", tags: ["footing", "column", "rebar"], refs: [],
      title: "Sizing an isolated footing, start to finish", summary: "Area from the soil, thickness from punching, bars from bending. One footing worked all the way.",
      sections: [
        text("Three questions, three load sets", "The soil decides the area, and soil pressure is checked with service loads. Shear decides the thickness and bending decides the bars, and both use factored loads. Mixing the two sets is the most common mistake in footing design."),
        handProblem("Footing under a 350 mm column", {
          statement: "A 350 × 350 mm interior column brings 500 kN dead and 300 kN live load to a square footing. The net allowable soil pressure is 160 kPa. Try a thickness of 450 mm with 16 mm bars and 75 mm cover.",
          given: ["f'c = 21 MPa, fy = 415 MPa", "Average d = 450 − 75 − 16 = 359 mm", "φ = 0.75 for shear, 0.90 for bending"], find: "Footing size, shear checks and bottom bars",
          steps: ["Area = (500 + 300) / 160 = 5.00 m². Use 2.25 × 2.25 m = 5.06 m²", "Pu = 1.2 × 500 + 1.6 × 300 = 1,080 kN, so qu = 1,080 / 5.0625 = 213.3 kPa",
            "Punching: the critical square is 350 + 359 = 709 mm wide, so bo = 2,836 mm", "Vu = 213.3 × (5.0625 − 0.709²) = 972.8 kN; φVc = 0.75 × 0.33 × √21 × 2,836 × 359 = 1,154.7 kN: OK",
            "One-way shear at d from the column face: Vu = 213.3 × 2.25 × (0.95 − 0.359) = 283.7 kN; φVc = 0.75 × 0.17 × √21 × 2,250 × 359 = 471.9 kN: OK",
            "Moment at the column face = 213.3 × 2.25 × 0.95² / 2 = 216.6 kN·m", "As ≈ 216.6 × 10⁶ / (0.90 × 415 × 0.95 × 359) = 1,700 mm²", "Minimum = 0.0018 × 2,250 × 450 = 1,823 mm²: this governs. 1,823 / 201 = 9.1, so use 10 bars"],
          answer: ["2.25 × 2.25 × 0.45 m", "10-16 mm bars each way, at about 230 mm"] }),
        list("What each number means on site", ["Cutting 50 mm off the depth hurts punching twice: d gets smaller and so does the perimeter.", "Bars go both ways, and the upper layer has a smaller d. The calculation used the average.", "The size came from 160 kPa. If the pit bottom is softer than that, the footing is too small, however good the concrete is."]),
        bad("Not covered here", ["Moment from the column, which makes the pressure uneven.", "Development of the bars and the column dowels.", "Settlement, which often governs on clay and loose sand."]),
      ] }),
    L({ slug: "lesson-retaining-wall", code_edition: NA, specialization: "cele", category: "earthworks-soils", tags: ["wall", "footing"], refs: [],
      title: "Why retaining walls fall over", summary: "Overturning, sliding and bearing for a 3 m wall, and what trapped water does to it.",
      sections: [
        text("The idea", "Soil pushes on a wall like a thick liquid. The push grows with depth, so its total grows with the square of the height. The wall resists with its weight and with the soil sitting on its heel."),
        handProblem("A 3 m cantilever wall", {
          statement: "The wall is 3.0 m high from the bottom of its base. The base is 1.8 m wide and 350 mm thick with a 0.5 m toe. The stem is 300 mm thick. Level dry backfill has γ = 18 kN/m³ and φ = 30°. Take 1 m of wall.",
          given: ["Concrete = 24 kN/m³", "Friction under the base = 0.5", "Heel = 1.8 − 0.5 − 0.3 = 1.0 m", "Soil in front of the toe is ignored"], find: "Safety against overturning and sliding, and the pressure under the base",
          steps: ["Ka = (1 − sin 30°) / (1 + sin 30°) = 0.333", "Push = ½ × 0.333 × 18 × 3.0² = 27.0 kN, acting 1.0 m up, so it overturns with 27.0 kN·m",
            "Stem = 0.3 × 2.65 × 24 = 19.08 kN at 0.65 m; base = 15.12 kN at 0.90 m; soil on the heel = 47.70 kN at 1.30 m from the toe", "Total weight = 81.90 kN; resisting moment = 12.40 + 13.61 + 62.01 = 88.02 kN·m",
            "Overturning: 88.02 / 27.0 = 3.26", "Sliding: 0.5 × 81.90 / 27.0 = 1.52", "Resultant at (88.02 − 27.0) / 81.90 = 0.745 m from the toe, so e = 0.155 m, inside B/6 = 0.30 m",
            "Pressure = 81.90 / 1.8 × (1 ± 6 × 0.155 / 1.8) = 69.0 kPa at the toe and 22.0 kPa at the heel"],
          answer: ["Overturning 3.26, sliding 1.52", "69 kPa at the toe, no uplift at the heel"] }),
        handProblem("The same wall with blocked weepholes", {
          statement: "Rain fills the backfill to the top. The saturated unit weight is 20 kN/m³. How much bigger is the push?",
          given: ["Submerged unit weight = 20 − 9.81 = 10.19 kN/m³", "Water = 9.81 kN/m³"], find: "New horizontal push",
          steps: ["Soil part = ½ × 0.333 × 10.19 × 3.0² = 15.3 kN", "Water part = ½ × 9.81 × 3.0² = 44.1 kN", "Total = 59.4 kN, against 27.0 kN when dry: 2.2 times"],
          answer: ["59.4 kN per meter. The wall now slides."] }),
        good("On site", ["Gravel and filter fabric behind the wall, with weepholes that you can see dripping after rain.", "Compact the backfill in thin layers with light equipment near the stem.", "Place main vertical bars at the soil face. That is the tension side of the stem."]),
        bad("Easy to get wrong", ["Main bars on the outside face because it is easier to reach.", "Adding a fence, a driveway or a higher fill later without a check.", "Excavating in front of the toe for a drain."]),
      ] }),
    L({ slug: "lesson-column-buckling", specialization: "steel", category: "steel-members", tags: ["column", "connection"], refs: [],
      title: "Why a long steel post is weak", summary: "Slenderness in plain words, with one post worked at 3 m and at 6 m.",
      sections: [
        text("The idea", "Squeeze a short steel post and it crushes. Squeeze a long one and it bows sideways long before the steel is tired. What matters is the ratio KL/r: the effective length over the radius of gyration, which measures how far the steel sits from the center."),
        handProblem("One post, two heights", {
          statement: "A steel pipe post is pinned at both ends. Its design area is 2,000 mm² and r = 38 mm. Compare its strength at 3 m and at 6 m.",
          given: ["Fy = 248 MPa, E = 200,000 MPa", "K = 1.0", "φ = 0.90"], find: "Design compressive strength at each height",
          steps: ["The formula changes at KL/r = 4.71 √(E / Fy) = 133.8", "At 3 m: KL/r = 3,000 / 38 = 78.9; Fe = π²E / 78.9² = 316.7 MPa", "Fcr = 0.658^(248 / 316.7) × 248 = 178.7 MPa, so φPn = 0.90 × 178.7 × 2,000 = 321.6 kN",
            "At 6 m: KL/r = 157.9, above 133.8; Fe = 79.2 MPa", "Fcr = 0.877 × 79.2 = 69.4 MPa, so φPn = 0.90 × 69.4 × 2,000 = 125.0 kN"],
          answer: ["3 m: 322 kN", "6 m: 125 kN. Twice the height leaves 39% of the strength."] }),
        list("Three ways to make it stronger", ["Brace it at mid-height in both directions. The 6 m post acts like a 3 m post again.", "Use a bigger, thinner section with the same weight. The steel moves outward and r grows.", "Fix the ends, if the connection and the footing can really hold them."]),
        bad("Where it bites on site", ["Removing a brace because it is in the way of a duct.", "Stacking two shores to reach a high soffit without lacing them.", "Assuming that higher-grade steel fixes a slender post. Past the limit, Fy is not in the formula."]),
      ] }),
    L({ slug: "lesson-water-pressure", code_edition: NA, specialization: "cele", category: "water-plumbing", tags: ["construction"], refs: [],
      title: "Will the shower be strong enough?", summary: "Pressure from the tank height, less what the pipe eats, worked for two pipe sizes.",
      sections: [
        text("The idea", "Every meter of height gives 9.81 kPa. Moving water loses part of it to friction in pipes and fittings. The rest is what comes out of the shower. The width of the tank does not matter, only how high the water stands above the outlet."),
        handProblem("Roof tank to a shower", {
          statement: "The water level in a roof tank is 12 m above a shower head. The pipe run is 30 m long, fittings included, and carries 0.4 L/s. Compare inside diameters of 20 mm and 25 mm.",
          given: ["Hazen–Williams C = 140, smooth plastic pipe", "hf = 10.67 L Q^1.852 / (C^1.852 d^4.87)", "Q = 0.0004 m³/s"], find: "Pressure left at the shower for each pipe",
          steps: ["Pressure with no flow = 9.81 × 12 = 117.7 kPa", "20 mm: velocity = 1.27 m/s and hf = 3.25 m, so 9.81 × (12 − 3.25) = 85.8 kPa is left", "25 mm: velocity = 0.81 m/s and hf = 1.10 m, so 9.81 × (12 − 1.10) = 106.9 kPa is left"],
          answer: ["20 mm pipe: about 86 kPa", "25 mm pipe: about 107 kPa"] }),
        list("What to remember", ["Friction falls very fast with diameter: here 5 mm more cuts the loss to about a third.", "Raising the tank by 1 m gives only 9.81 kPa. Often a bigger pipe is cheaper.", "Two showers running together means more flow in the shared pipe, and the loss grows almost with the square of the flow."]),
        bad("Common mistakes", ["Using the nominal size as the inside diameter. Check the pipe table: thick-walled plastic is smaller inside.", "Forgetting elbows, tees, valves and the meter.", "Fixing a weak top-floor shower with a bigger tank instead of a higher one or a pump."]),
        good("Try it", ["Pipe Puzzle levels 6 to 9 in Games size a whole supply line, from the meter to the last fixture."]),
      ] }),
    L({ slug: "lesson-cutting-bars", code_edition: NA, specialization: "quantity-surveying", category: "estimating-takeoff", tags: ["rebar", "takeoff", "beam"], refs: [],
      title: "Cutting bars without feeding the scrap pile", summary: "Stirrup count and cut length for one beam, then the best stock length to buy.",
      sections: [
        text("The idea", "Rebar is sold in fixed lengths and used in odd ones. The waste is decided in the office, when someone picks the stock length and mixes the cuts, not at the bending table."),
        handProblem("Stirrups of one beam", {
          statement: "A 250 × 400 mm beam has a clear span of 5.0 m and 40 mm cover to 10 mm stirrups. The plan reads: 1 at 50, 8 at 100 from each support, rest at 200 mm.",
          given: ["Hook allowance = 110 mm each, tail and bend together", "10 mm bar = 0.617 kg/m"], find: "Number of stirrups, cut length and bars to buy",
          steps: ["Outside size = (250 − 80) × (400 − 80) = 170 × 320 mm", "Cut length = 2 × (170 + 320) + 2 × 110 = 1,200 mm", "From each end: 1 + 8 = 9 stirrups, reaching 50 + 800 = 850 mm", "Middle = 5,000 − 2 × 850 = 3,300 mm; 3,300 / 200 = 16.5, so 17 spaces and 16 stirrups between",
            "Total = 9 + 16 + 9 = 34 stirrups", "A 6 m bar gives exactly 5 pieces. 34 / 5 = 6.8, so buy 7 bars = 42 m = 25.9 kg"],
          answer: ["34 stirrups, cut at 1.20 m", "7 bars of 10 mm × 6 m"] }),
        table("40 pieces of 3.60 m: which stock length?", ["Stock", "Pieces per bar", "Left over", "Waste"], [["6.0 m", "1", "2.40 m", "40%"], ["7.5 m", "2", "0.30 m", "4%"], ["9.0 m", "2", "1.80 m", "20%"], ["10.5 m", "2", "3.30 m", "31%"], ["12.0 m", "3", "1.20 m", "10%"]]),
        text("Mix the cuts", "The best plan often combines two lengths. A 12 m bar gives two pieces of 3.60 m and two of 2.40 m with nothing left. List every cut of one diameter first, long ones on top, then fill each bar with the longest piece that still fits."),
        good("On site", ["Give the bender a cutting list by diameter, with a mark for each piece.", "Bend one stirrup, check it in the form, then cut the rest.", "Keep offcuts sorted by diameter. They become chairs, dowels and spacers."]),
        bad("Easy to get wrong", ["Using the beam size instead of the size inside the cover.", "Forgetting the hooks: here they are 18% of the stirrup.", "Counting spaces and calling them stirrups."]),
      ] }),
    L({ slug: "lesson-formwork-pressure", code_edition: "ACI 347 basis (verify)", specialization: "concrete", category: "concrete-formwork", tags: ["formwork", "concreting", "safety"], refs: [],
      title: "What fresh concrete does to formwork", summary: "Side pressure on a column form and the load on one slab prop, both worked.",
      sections: [
        text("The idea", "Until it sets, concrete behaves like a liquid 2.4 times as heavy as water. Fill a form fast and the full height pushes on the bottom. Fill it slowly in warm weather and the lower part has already stiffened, so the pressure stops growing."),
        handProblem("Column form, 3 m high", {
          statement: "A 3 m column is poured with normal concrete at 30 °C. Compare a full-height fast pour with a rate of 2 m per hour.",
          given: ["Concrete = 24 kN/m³", "ACI 347 for columns: p = 7.2 + 785R / (T + 17.8), in kPa, not under 30 kPa and not over the full liquid head", "Normal cement, no retarder, slump up to 175 mm, normal internal vibration"], find: "Pressure at the bottom and the force on one tie that holds 0.6 × 0.6 m",
          steps: ["Fast pour: p = 24 × 3 = 72 kPa", "At 2 m per hour: p = 7.2 + 785 × 2 / (30 + 17.8) = 40.0 kPa", "Tie force = 72 × 0.36 = 25.9 kN for the fast pour, 14.4 kN for the slow one"],
          answer: ["72 kPa fast, 40 kPa slow", "The slow pour needs a tie a little over half as strong"] }),
        handProblem("Load on one slab prop", {
          statement: "A 150 mm slab is poured on props spaced 1.2 m both ways. Allow 0.5 kPa for the forms and 2.4 kPa for crew and equipment.",
          given: ["Concrete = 24 kN/m³"], find: "Load per prop",
          steps: ["Slab = 24 × 0.15 = 3.6 kPa", "Total = 3.6 + 0.5 + 2.4 = 6.5 kPa", "One prop carries 1.2 × 1.2 = 1.44 m², so 6.5 × 1.44 = 9.4 kN, close to one tonne"],
          answer: ["9.4 kN per prop"] }),
        good("On site", ["Agree the pour rate with whoever designed the form, and tell the pump operator.", "Brace the props both ways and put a sole plate under each.", "Keep one person watching the forms from a safe place during the pour."]),
        bad("Watch out", ["Retarder, cool weather, high slump and self-compacting concrete all push the pressure toward the full liquid head.", "Props on fresh fill soften after rain.", "A heap of concrete dumped at one spot can double the load on the props under it."]),
      ] }),
    L({ slug: "lesson-progress-billing", code_edition: "RA 12009 IRR (verify)", specialization: "cost-estimation", category: "estimating-cost", tags: ["estimating", "construction"], refs: [],
      title: "From percent complete to money in the bank", summary: "One government progress billing worked line by line: advance payment, recoupment, retention and delay.",
      sections: [
        text("The idea", "A progress billing starts with work done, not with money needed. Measure each BOQ item, multiply by its price, add it up, then take away what was already billed and what the contract holds back."),
        table("Usual terms of a government infrastructure contract", ["Term", "Value", "What it does"], [
          ["Advance payment", "Up to 15% of the contract price", "Paid early against a security, then taken back from each billing"], ["Retention", "10% of each payment until half the work is done", "None after that if the work is on schedule and satisfactory"],
          ["Liquidated damages", "At least 0.1% of the unfinished part, per day", "At 10% of the contract price the agency may terminate"], ["Variation orders", "Up to 10% of the original price in total", "Up to 20% only in urgent cases, with approval of the head of the agency"] ], false),
        handProblem("Third billing on a ₱10 million contract", {
          statement: "Measured work is 40% to date and the last billing stopped at 25%. The contractor took the full 15% advance. The schedule called for 45% by now.",
          given: ["Contract price = ₱10,000,000", "Advance recovered at 15% of each billing", "Retention = 10%"], find: "Amount due before taxes, and the slippage",
          steps: ["This billing = (40% − 25%) × 10,000,000 = ₱1,500,000", "Less recoupment = 15% × 1,500,000 = ₱225,000", "Less retention = 10% × 1,500,000 = ₱150,000", "Due before taxes = 1,500,000 − 225,000 − 150,000 = ₱1,125,000", "Slippage = 40% − 45% = −5%"],
          answer: ["₱1,125,000 before withholding taxes", "5% behind schedule"] }),
        handProblem("The cost of finishing late", {
          statement: "The same contract passes its completion date with ₱1,000,000 of work unfinished and finishes 12 days late.",
          given: ["Rate = 0.1% of the unfinished part per day"], find: "Liquidated damages",
          steps: ["Per day = 0.001 × 1,000,000 = ₱1,000", "12 days = ₱12,000"], answer: ["₱12,000"] }),
        good("Bill faster", ["Measure every week, not only at the end of the month.", "Attach what the checker will ask for: measurement sheets, photos with dates, test results, approved drawings.", "Settle quantities with the inspector before you print the billing."]),
        bad("Easy to get wrong", ["Billing materials on site as finished work when the contract does not allow it.", "Doing extra work on a verbal instruction, with no approved variation order.", "Planning cash as if 100% of the billing arrives. Here 75% does."]),
        text("Private contracts", "Terms are whatever was signed: another down payment, another retention, another release date. Read the clause before you copy this example, and check the current rules before a government bid."),
      ] }),
    L({ slug: "lesson-earthwork-volumes", code_edition: NA, specialization: "quantity-surveying", category: "earthworks-excavation", tags: ["takeoff", "inspection"], refs: [],
      title: "Three volumes of the same soil", summary: "Bank, loose and compacted: how many trucks for 100 m³ of fill, and how to pass a density test.",
      sections: [
        text("The idea", "Dig soil and it swells. Compact it and it shrinks, often to less than it was in the ground. The dry mass is the only thing that stays the same, so use it to go from one volume to another."),
        handProblem("Trucks for 100 m³ of compacted fill", {
          statement: "Borrow soil has a dry density of 1.60 t/m³ in the ground and swells 25% when dug. The fill must reach 95% of a maximum dry density of 1.90 t/m³. Trucks carry 10 m³ loose.",
          given: ["Compacted volume = 100 m³", "Moisture in the borrow = 8%, optimum = 13%"], find: "Bank and loose volumes, truckloads and water to add",
          steps: ["Target dry density = 0.95 × 1.90 = 1.805 t/m³", "Dry mass = 100 × 1.805 = 180.5 t", "Bank volume = 180.5 / 1.60 = 112.8 m³", "Loose volume = 112.8 × 1.25 = 141.0 m³, so 15 truckloads", "Water = (13% − 8%) × 180.5 = 9.0 t, about 9,000 L"],
          answer: ["112.8 m³ in the ground, 141 m³ on trucks", "15 truckloads and about 9 m³ of water"] }),
        handProblem("Did the layer pass?", {
          statement: "A sand cone test finds a hole of 0.00205 m³. The soil from it weighs 4.10 kg wet, with 12% moisture.",
          given: ["Maximum dry density = 1.90 t/m³", "Required = 95%"], find: "Relative compaction",
          steps: ["Wet density = 4.10 / 0.00205 = 2,000 kg/m³", "Dry density = 2,000 / 1.12 = 1,786 kg/m³", "Relative compaction = 1,786 / 1,900 = 94.0%"], answer: ["94.0%: fails, roll it again and retest"] }),
        good("On site", ["Spread thin, even layers. A 200 mm limit is common.", "Squeeze a handful: it should hold together without wetting your palm.", "Test each layer before the next one covers it."]),
        bad("Easy to get wrong", ["Paying the hauler by loose volume and billing by compacted volume, without the ratio in the price.", "Rolling dry soil more instead of adding water.", "Testing only where the roller passed most."]),
      ] }),

    /* ---------- worked problems ---------- */
    L({ slug: "problems-hydraulics-site", code_edition: NA, specialization: "cele", category: "water-hydraulics", tags: ["wall", "construction"], refs: [],
      title: "Worked problems: hydraulics around a site", summary: "An open canal, a gate, an empty tank that wants to float, and friction in a pipe.",
      sections: [
        handProblem("1. Flow in a lined canal", { statement: "A rectangular concrete canal is 1.2 m wide and runs 0.6 m deep on a slope of 0.002.", given: ["n = 0.013"], find: "Velocity, flow and type of flow",
          steps: ["A = 1.2 × 0.6 = 0.72 m²; P = 1.2 + 2 × 0.6 = 2.4 m; R = 0.30 m", "V = (1 / 0.013) × 0.30^(2/3) × 0.002^(1/2) = 1.54 m/s", "Q = 0.72 × 1.54 = 1.11 m³/s", "Froude number = 1.54 / √(9.81 × 0.6) = 0.64, under 1"],
          answer: ["V = 1.54 m/s, Q = 1.11 m³/s", "Subcritical (calm) flow"] }),
        handProblem("2. Force on a gate", { statement: "A vertical gate is 1.2 m wide and 1.5 m high. Its top edge is 2.0 m under water.", given: ["γ = 9.81 kN/m³"], find: "Total force and where it acts",
          steps: ["Depth to the center = 2.0 + 0.75 = 2.75 m; A = 1.8 m²", "F = 9.81 × 2.75 × 1.8 = 48.6 kN", "Below the center by I / (A × h) = (1.2 × 1.5³ / 12) / (1.8 × 2.75) = 0.068 m"],
          answer: ["F = 48.6 kN", "2.82 m below the water surface"] }),
        handProblem("3. Will the empty tank float?", { statement: "An underground concrete tank measures 3 × 4 m outside and is 2.5 m deep. Empty, it weighs 250 kN. Ignore soil friction.", given: ["Groundwater normally stands 1.0 m below its top", "After a flood it reaches the top"], find: "Safety against floating in both cases",
          steps: ["Normal: uplift = 9.81 × 3 × 4 × 1.5 = 176.6 kN; safety = 250 / 176.6 = 1.42", "Flood: uplift = 9.81 × 3 × 4 × 2.5 = 294.3 kN; safety = 250 / 294.3 = 0.85"],
          answer: ["1.42 in normal conditions", "0.85 in a flood: it floats unless it is filled, anchored or heavier"] }),
        handProblem("4. Friction in a pipe", { statement: "A 150 mm pipe, 200 m long, carries 20 L/s.", given: ["f = 0.020"], find: "Head loss and pressure loss",
          steps: ["V = 0.020 / (π × 0.15² / 4) = 1.13 m/s", "hf = 0.020 × (200 / 0.15) × 1.13² / (2 × 9.81) = 1.74 m", "Pressure loss = 9.81 × 1.74 = 17.1 kPa"], answer: ["hf = 1.74 m, or 17.1 kPa"] }),
      ] }),
    L({ slug: "problems-soil-mechanics", code_edition: NA, specialization: "cele", category: "earthworks-soils", tags: ["footing", "wall"], refs: [],
      title: "Worked problems: soil mechanics", summary: "Phase relations, effective stress, bearing capacity and a slope before and after rain.",
      sections: [
        handProblem("1. What is in the soil?", { statement: "A 1,000 cm³ sample weighs 1.92 kg wet and 1.68 kg after drying.", given: ["Gs = 2.68"], find: "Moisture content, void ratio, porosity and saturation",
          steps: ["w = (1.92 − 1.68) / 1.68 = 14.3%", "Dry density = 1.68 g/cm³, so e = 2.68 / 1.68 − 1 = 0.595", "n = 0.595 / 1.595 = 37.3%", "S = w Gs / e = 0.1429 × 2.68 / 0.595 = 64.3%"], answer: ["w = 14.3%, e = 0.595, n = 37.3%, S = 64.3%"] }),
        handProblem("2. When the water table rises", { statement: "Sand weighs 17 kN/m³ above the water table and 20 kN/m³ below it. The water table is 2 m deep. Find the effective stress at 6 m, then again after it rises to the surface.", given: ["γw = 9.81 kN/m³"], find: "Effective stress in both cases",
          steps: ["Before: total = 17 × 2 + 20 × 4 = 114.0 kPa; water = 9.81 × 4 = 39.2 kPa; effective = 74.8 kPa", "After: total = 20 × 6 = 120.0 kPa; water = 9.81 × 6 = 58.9 kPa; effective = 61.1 kPa"], answer: ["74.8 kPa falls to 61.1 kPa, an 18% loss of the stress that gives sand its strength"] }),
        handProblem("3. Bearing capacity of a square footing", { statement: "A 2 m square footing sits 1.5 m deep in dry sand with φ = 30° and γ = 18 kN/m³. Use Terzaghi's factors.", given: ["Nq = 22.5, Nγ = 19.7", "c = 0", "Safety factor = 3"], find: "Allowable pressure and load",
          steps: ["q = 18 × 1.5 = 27 kPa", "qult = 27 × 22.5 + 0.4 × 18 × 2 × 19.7 = 607.5 + 283.7 = 891.2 kPa", "qall = 891.2 / 3 = 297.1 kPa", "Load = 297.1 × 4 = 1,188 kN"], answer: ["qall = 297 kPa, about 1,188 kN", "Settlement may allow less"] }),
        handProblem("4. A slope before and after rain", { statement: "A long sandy slope stands at 20°. Its friction angle is 30° and it has no cohesion. Compare it dry and with water seeping along the slope up to the surface.", given: ["Saturated unit weight = 20 kN/m³"], find: "Safety factor in both cases",
          steps: ["Dry: tan 30° / tan 20° = 0.577 / 0.364 = 1.59", "With seepage: multiply by γ' / γsat = 10.19 / 20 = 0.51", "Safety = 0.51 × 1.59 = 0.81"], answer: ["1.59 dry, 0.81 soaked: it slides"] }),
      ] }),
    L({ slug: "problems-steel-connections", specialization: "steel", category: "steel-bolting", tags: ["connection", "bolting-activity", "welding-activity", "beam"], refs: [],
      title: "Worked problems: bolts, welds and a steel beam", summary: "Bolt shear, a fillet weld and picking a beam for strength and stiffness.",
      sections: [
        handProblem("1. Bolts in shear", { statement: "A splice uses four 20 mm A325 bolts in single shear, with threads in the shear plane.", given: ["Nominal shear stress = 330 MPa", "φ = 0.75", "Bolt area = 314.2 mm²"], find: "Design shear strength of the group",
          steps: ["One bolt = 0.75 × 330 × 314.2 = 77.8 kN", "Four bolts = 311.0 kN", "Bearing and tear-out of the plates still have to be checked"], answer: ["311 kN"] }),
        handProblem("2. Fillet weld", { statement: "A plate is held by two 6 mm fillet welds, each 150 mm long, parallel to the force. E70 electrode.", given: ["FEXX = 482 MPa", "φ = 0.75"], find: "Design strength of the welds",
          steps: ["Throat = 0.707 × 6 = 4.24 mm", "Stress = 0.75 × 0.60 × 482 = 216.9 MPa", "Strength = 216.9 × 4.24 × 300 / 1,000 = 276.0 kN"], answer: ["276 kN, or 0.92 kN per mm of weld"] }),
        handProblem("3. Pick a beam", { statement: "A 6 m simple beam with full lateral support carries 8 kN/m dead and 12 kN/m live load.", given: ["Fy = 248 MPa, E = 200,000 MPa", "Live-load deflection limit L/360"], find: "Required Zx and Ix",
          steps: ["wu = 1.2 × 8 + 1.6 × 12 = 28.8 kN/m", "Mu = 28.8 × 6² / 8 = 129.6 kN·m", "Zx = 129.6 × 10⁶ / (0.90 × 248) = 580.6 × 10³ mm³", "Limit = 6,000 / 360 = 16.7 mm", "Ix = 5 × 12 × 6,000⁴ / (384 × 200,000 × 16.67) = 60.8 × 10⁶ mm⁴"], answer: ["Zx ≥ 581 × 10³ mm³ and Ix ≥ 60.8 × 10⁶ mm⁴", "Choose a section that meets both"] }),
      ] }),

    /* ---------- flashcards ---------- */
    L({ slug: "flashcards-building-code", code_edition: "PD 1096, BP 344 (verify)", specialization: "cele", category: "learn-regulations", tags: ["pre-construction", "stair", "inspection"], refs: [],
      title: "Flashcards: Building Code and accessibility", summary: "16 cards on room sizes, ceilings, stairs, exits and ramps. Check the current rules before you use them in a design.",
      sections: [deck("PD 1096 and BP 344", [
        ["Smallest habitable room?", "6.00 m², at least 2.00 m wide"], ["Smallest kitchen?", "3.00 m², at least 1.50 m wide"], ["Smallest toilet and bath?", "1.20 m², at least 0.90 m wide"], ["Ceiling height with natural ventilation?", "2.70 m"],
        ["Ceiling height with artificial ventilation?", "2.40 m, but 2.70 m for the first storey of a multi-storey building"], ["Clear height above and below a mezzanine?", "1.80 m"], ["Window opening for a room?", "At least 10% of the floor area"], ["Smallest width of a court?", "2.00 m"],
        ["Riser and run of a stair?", "Riser up to 200 mm, run at least 250 mm"], ["Stair width for more than 50 people?", "1.10 m; 900 mm for 50 or fewer"], ["Headroom over a stair?", "2.00 m"], ["Vertical distance between landings?", "Up to 3.60 m"],
        ["Stair handrail height?", "800 to 900 mm above the nosing"], ["Smallest required exit door?", "900 mm wide and 2.00 m high"], ["Steepest accessible ramp?", "1:12"], ["Landings on an accessible ramp?", "At least 1.50 m long, at most every 6 m of ramp"],
      ], false)] }),
    L({ slug: "flashcards-contracts-billing", code_edition: "RA 12009 IRR (verify)", specialization: "cost-estimation", category: "learn-regulations", tags: ["estimating", "construction", "turnover"], refs: [],
      title: "Flashcards: contracts, billing and claims", summary: "15 cards on government contract terms and the words used in every payment dispute.",
      sections: [deck("Contracts and billing", [
        ["Which law governs government procurement now?", "RA 12009, the New Government Procurement Act. It replaced RA 9184"], ["Largest advance payment?", "15% of the contract price"], ["Retention on progress payments?", "10% until half the work is done, then none if the work is on schedule and satisfactory"],
        ["Liquidated damages?", "At least 0.1% of the unfinished part per day of delay"], ["When may the agency terminate for delay?", "When liquidated damages reach 10% of the contract price"], ["Limit on variation orders?", "10% of the original price in total, up to 20% only in urgent cases with approval"],
        ["Performance security in cash?", "10% of the contract price"], ["Performance security by surety bond?", "30% of the contract price"], ["Defects liability period?", "One year from completion to final acceptance"],
        ["Recoupment?", "Taking back the advance payment from each billing"], ["Slippage?", "Actual percent complete minus planned percent complete. Negative means behind"], ["As-stake and as-built?", "Quantities checked at the start, and what was really built at the end"],
        ["Provisional sum?", "An allowance for work that is not defined yet"], ["Remeasurement contract?", "You are paid for measured quantities at the bid rates"], ["Lump sum contract?", "You are paid the price, whatever the quantity turns out to be"],
      ], false)] }),
    L({ slug: "flashcards-math-mechanics", code_edition: NA, specialization: "cele", category: "learn-cele", tags: ["beam"], refs: [],
      title: "Flashcards: math and mechanics", summary: "18 cards on the formulas that come back in every other subject.",
      sections: [deck("Math and mechanics", [
        ["Cosine law?", "c² = a² + b² − 2ab cos C"], ["Sine law?", "a / sin A = b / sin B = c / sin C"], ["Area of a triangle from its sides?", "√(s(s − a)(s − b)(s − c)), with s = half the perimeter"], ["Sum of an arithmetic series?", "n(a₁ + aₙ) / 2"],
        ["Sum of a geometric series?", "a₁(1 − rⁿ) / (1 − r)"], ["Combinations of n things taken r?", "n! / (r!(n − r)!)"], ["Volume of a frustum?", "h(A₁ + A₂ + √(A₁A₂)) / 3"], ["Prismoidal formula?", "V = L(A₁ + 4Am + A₂) / 6"],
        ["Simpson's one-third rule?", "(d / 3)(first + last + 4 × odd + 2 × even ordinates)"], ["Moment of inertia of a rectangle, about its center and its base?", "bh³ / 12 and bh³ / 3"], ["Moment of inertia of a circle?", "πD⁴ / 64"], ["Parallel axis theorem?", "I = Ic + Ad²"],
        ["Bending stress?", "f = Mc / I"], ["Largest shear stress in a rectangle?", "1.5 V / A"], ["Shortening of a bar?", "δ = PL / AE"], ["Thermal change in length?", "δ = αL ΔT"],
        ["Hoop stress in a thin pipe?", "pD / 2t"], ["Block on a slope: when does it slide?", "When tan θ is more than the friction coefficient"],
      ])] }),
    L({ slug: "flashcards-roads-pavements", code_edition: "DPWH / AASHTO basis (verify)", specialization: "cele", category: "learn-cele", tags: ["inspection", "construction"], refs: [],
      title: "Flashcards: roads and pavements", summary: "14 cards on pavement layers, joints, asphalt and field tests.",
      sections: [deck("Roads and pavements", [
        ["Layers of a flexible pavement, bottom up?", "Subgrade, subbase, base, asphalt surface"], ["How does a rigid pavement carry load?", "The slab bends and spreads it over a wide area"], ["What does CBR compare?", "The soil's resistance to a piston with that of standard crushed stone"], ["Usual limit for one embankment layer (DPWH Item 104)?", "200 mm"],
        ["Prime coat goes where?", "On a granular base, about 1 to 2 L/m²"], ["Tack coat goes where?", "On an old or paved surface, about 0.2 to 0.7 L/m²"], ["Flexural strength for concrete pavement (Item 311)?", "3.8 MPa at 14 days, third-point loading"], ["Dowel bar?", "Smooth bar across a transverse joint. It passes load and lets the slab slide"],
        ["Tie bar?", "Deformed bar across a longitudinal joint. It holds two lanes together"], ["Why cut contraction joints early?", "To choose where the slab cracks before shrinkage chooses"], ["Alligator cracking points to?", "Fatigue, often with a weak or wet base"], ["Rutting?", "A groove in the wheel path, from a soft mix or weak layers below"],
        ["AASHTO T 99 and T 180?", "Standard and modified Proctor compaction"], ["Why does a road need a crown?", "To shed rain sideways before it soaks in"],
      ], false)] }),
  ],
};
export default batch;
