// Dumps the SA validation cases and the engine's results as JSON for scripts/sa-check.py.
// Run: npx tsx scripts/sa-dump.ts | python3 scripts/sa-check.py
import { SA_CASES, analyse } from "@/lib/sa";

const out = SA_CASES.map((c) => ({ ...c, result: analyse(c.model, { steps: true }) }));
process.stdout.write(JSON.stringify(out));
