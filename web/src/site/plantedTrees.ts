import type { Species } from "../../../shared/types";
import { species as catalog } from "../map/demo";

export type Status = "alive" | "stressed" | "dead";
export type Symptom = "scorch" | "wilt" | "yellow" | "bare" | "trunk";
interface Check { symptom?: Symptom; month: number; status: Status; note: string }
export interface Tree { id: string; site: string; species: Species; checks: Check[]; replacedAt?: number }

export const MONTHS = ["Dec 25", "Jan 26", "Feb 26", "Mar 26", "Apr 26", "May 26", "Jun 26", "Jul 26", "Aug 26", "Sep 26", "Oct 26", "Nov 26"];
const HOT = new Set([3, 4, 5]); // Mar–May
export const SITES: [string, string[], number][] = [
  ["Lat Krabang meadow", ["yangna", "pradu", "yomhin", "inthanin"], 31],
  ["Sukhumvit Rd, On Nut", ["pradu", "pikul", "jik", "sok", "inthanin", "yangna"], 28],
  ["Southern parcel, Bang Khun Thian", ["jik", "wa", "inthanin", "pradu"], 40],
  ["Rama I Road, Siam", ["yangna", "jik"], 2],
];
const NOTES: Record<Status, Pick<Check, "note" | "symptom">[]> = {
  alive: [{note:"New leaves, healthy colour"}, {note:"Canopy filling out"}, {note:"Healthy, no action"}],
  stressed: [
    {symptom:"scorch", note:"Leaf scorch after hot spell: water twice a week"},
    {symptom:"wilt", note:"Wilting: check the tree guard and water"},
    {symptom:"yellow", note:"Yellowing leaves: inspect drainage"},
  ],
  dead: [
    {symptom:"bare", note:"No live leaves: replace next month"},
    {symptom:"trunk", note:"Snapped trunk: replace with a guarded sapling"},
  ],
};

function rng(seed: number) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function sampleTrees(): Tree[] {
  const r = rng(2026);
  const trees: Tree[] = [];
  for (const [site, ids, n] of SITES) for (let i = 0; i < n; i++) {
    const sp = catalog.get(ids[i % ids.length])!;
    const checks: Check[] = [];
    let state: Status = "alive", replacedAt: number | undefined;
    for (let m = 0; m < 12; m++) {
      const month = (m + 11) % 12 + 1; // Dec=12, Jan=1, ...
      const heat = HOT.has(month) ? (sp.floodTolerant ? 2.2 : 3) : 1;
      if (state === "dead") { state = "alive"; replacedAt = m; }
      else if (state === "stressed") state = r() < 0.72 ? "alive" : r() < 0.5 ? "stressed" : "dead";
      else state = r() < 0.035 * heat ? "stressed" : r() < 0.006 * heat ? "dead" : "alive";
      const pool = NOTES[state];
      checks.push({ month: m, status: state, ...pool[Math.floor(r() * pool.length)] });
    }
    trees.push({ id: `T-${String(trees.length + 1).padStart(3, "0")}`, site, species: sp, checks, replacedAt });
  }
  return trees;
}
