// v3.25.0: dates printed by server-rendered pages. The server runs on UTC, so a bare toLocaleString() showed times 8 hours
// behind (and the wrong day before 8 AM). Brunei and the Philippines share UTC+8 all year, so one zone covers both.
const TZ = "Asia/Manila";
/** "22 Dec 2026" */
export const day = (iso: string | number | Date) => new Date(iso).toLocaleDateString("en-GB", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
/** "22 Dec 2026, 15:43" */
export const dayTime = (iso: string | number | Date) => new Date(iso).toLocaleString("en-GB", { timeZone: TZ, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
