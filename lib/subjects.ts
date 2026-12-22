// v3.32.0: the subjects CEMP teaches. A subject gathers lessons, problems, decks, tools and practices from the topic tree
// (lib/taxonomy.ts) plus single entries that the tree files elsewhere (most board-exam decks sit under "learn-cele").
// An entry can be in more than one subject. New entry with a normal category = no change here; a "learn-*" entry needs its slug added.
import { categoryOf } from "@/lib/taxonomy";

export type Subject = {
  slug: string; name: string; icon: string; blurb: string;
  /** topic-tree leaves */ cats: string[];
  /** entries the tree files somewhere else */ slugs?: string[];
  /** lib/games.ts slugs */ games: string[];
  /** darkwizscroll topic id (/scroll?topic=) */ scroll: string;
  /** other pages of the app that belong here */ links?: { href: string; name: string; note: string }[];
};

export const SUBJECTS: Subject[] = [
  { slug: "civil-engineering", name: "Civil engineering", icon: "bridge", scroll: "roads", games: ["truss"],
    blurb: "Surveying, roads and transport, the codes behind the work, and the board-exam outlines.",
    cats: ["learn-global"],
    slugs: ["cele-exam-overview", "cele-outline-psad", "cele-outline-amsthc", "cele-outline-hge", "problems-surveying-roads", "flashcards-surveying-transport", "flashcards-roads-pavements"] },
  { slug: "construction", name: "Construction", icon: "crane", scroll: "concreting", games: ["hazard", "splice"],
    blurb: "Concrete, formwork, masonry, welding, safety and quality: how the work is done and checked on site.",
    cats: ["concrete-pouring", "concrete-formwork", "concrete-curing-testing", "concrete-materials", "masonry-chb", "masonry-plaster", "masonry-finishes", "steel-welding", "lumber-general", "safety-program", "safety-inspection", "safety-stats", "quality-plans", "quality-inspection", "learn-regulations"] },
  { slug: "quantity-surveying", name: "Quantity surveying", icon: "takeoff", scroll: "estimating", games: ["qty"],
    blurb: "Take-off, cost build-up, contracts, billing and claims.",
    cats: ["estimating-takeoff", "estimating-cost"], slugs: ["problems-amsthc", "flashcards-cm-qs-safety", "flashcards-contracts-billing", "lesson-earthwork-volumes"],
    links: [{ href: "/estimate", name: "Estimating calculators", note: "Quantities for footings, slabs, walls, finishes and plumbing, with the working shown" }] },
  { slug: "structural-engineering", name: "Structural engineering", icon: "frame", scroll: "behavior", games: ["truss", "beam", "splice"],
    blurb: "Loads, shear and moment, reinforced concrete, steel and connections.",
    cats: ["concrete-design", "concrete-rebar", "steel-members", "steel-bolting", "steel-welding", "steel-stands"],
    slugs: ["cele-outline-psad", "problems-psad", "problems-structural-analysis", "flashcards-structural-analysis", "flashcards-reinforced-concrete", "flashcards-structural-steel", "nscp-vs-source-codes"],
    links: [{ href: "/analysis", name: "Structural Analysis", note: "Draw a 2D or 3D frame and see its shear, moment and deflection" }] },
  { slug: "project-management", name: "Project management", icon: "gantt", scroll: "site", games: ["cpm"],
    blurb: "Planning, critical path, crashing, quality plans and getting paid.",
    cats: ["estimating-scheduling", "quality-plans"], slugs: ["problems-amsthc", "flashcards-cm-qs-safety", "flashcards-contracts-billing", "lesson-progress-billing"] },
  { slug: "calculations", name: "Arithmetic and calculations", icon: "sums", scroll: "estimating", games: ["qty"],
    blurb: "Maths and mechanics review, engineering economy, and everyday site sums.",
    cats: [], slugs: ["cele-outline-amsthc", "problems-economy-equipment", "problems-amsthc", "flashcards-math-mechanics", "flashcards-engineering-economy", "lesson-mix-water", "lesson-earthwork-volumes", "tool-concrete-materials-takeoff", "tool-rebar-weight-takeoff", "tool-cost-buildup"],
    links: [{ href: "/conversions", name: "Conversions", note: "Units, rebar tables, steel sections and material weights" }] },
  { slug: "plumbing", name: "Plumbing", icon: "tap", scroll: "water", games: ["pipe"],
    blurb: "Fixture units, pipe sizes, slopes, vents, tanks and septic systems.",
    cats: ["water-plumbing", "water-septic", "water-tanks"],
    links: [{ href: "/estimate/sanitary", name: "Sanitary drainage sizing", note: "Branch, stack and building drain from the fixtures" }, { href: "/estimate/water-line", name: "Water supply sizing", note: "Supply, main and branches from fixtures and pressure" }] },
  { slug: "soil-works", name: "Soil works", icon: "soil", scroll: "geo", games: [],
    blurb: "Excavation, bearing, footings, settlement and retaining walls.",
    cats: ["earthworks-excavation", "earthworks-foundations", "earthworks-soils"], slugs: ["cele-outline-hge", "problems-hge", "flashcards-hydraulics-geotech"] },
  { slug: "water-works", name: "Water works and hydraulics", icon: "waves", scroll: "water", games: ["pipe"],
    blurb: "Water pressure, flow in pipes and channels, and forces on gates and tanks.",
    cats: ["water-hydraulics", "water-tanks"], slugs: ["cele-outline-hge", "problems-hge", "flashcards-hydraulics-geotech", "lesson-water-pressure"] },
];

export const subjectBySlug = (slug: string) => SUBJECTS.find((s) => s.slug === slug);

export type LearnEntry = { slug: string; title: string; summary: string | null; module: string; status: string; category: string | null; spec: string | null; tags: string[]; created_at: string };
/** Columns for `entries` that `toLearnEntry` reads. */
export const LEARN_COLS = "slug,title,summary,module,status,category,created_at, specializations(slug), entry_tags(tags(slug))";
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export const toLearnEntry = (e: any): LearnEntry => ({
  slug: e.slug, title: e.title, summary: e.summary, module: e.module, status: e.status, category: e.category, created_at: e.created_at,
  spec: one<{ slug: string }>(e.specializations)?.slug ?? null, tags: (e.entry_tags ?? []).map((t: { tags: unknown }) => one(t.tags as { slug: string })?.slug).filter(Boolean),
});

export type LearnKind = "lesson" | "problems" | "cards";
/** What a Learn entry is, from its slug prefix. */
export const learnKind = (slug: string): LearnKind => (slug.startsWith("problems-") ? "problems" : slug.startsWith("flashcards-") ? "cards" : "lesson");
export const KIND_NAME: Record<LearnKind, string> = { lesson: "Lesson", problems: "Worked problems", cards: "Flashcards" };
/** "Flashcards: roads and pavements" → "Roads and pavements", where the kind is already shown beside it. */
export const shortTitle = (t: string) => { const s = t.replace(/^(Flashcards|Worked problems): /, ""); return s[0].toUpperCase() + s.slice(1); };

export const inSubject = (s: Subject, e: LearnEntry) => !!s.slugs?.includes(e.slug) || s.cats.includes(categoryOf(e));
