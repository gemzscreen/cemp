// v3.5.0: Government costing mode (DPWH DUPA layout, 5% VAT, OCM / profit ceiling check). Code-only release.
import type { Batch } from "../types";
const batch: Batch = {
  version: "v3.5.0",
  batch_name: "Government costing mode",
  notes: [
    "Project costing has a Private / Government switch: government work carries 5% VAT inside each item (DPWH DUPA style), private work 12% VAT once on the total",
    "Government mode shows a detailed unit price analysis (DUPA) per item: labour, equipment, materials, direct cost, OCM, profit, VAT, total and unit cost; the Excel file gets a linked DUPA sheet",
    "Minor tools as a % of labour (added to equipment), as in DPWH DUPAs",
    "OCM and profit are checked against indicative DPWH ceilings by estimated direct cost, with a reminder to verify against the current department order",
  ],
  clauses: [],
  entries: [],
};
export default batch;
