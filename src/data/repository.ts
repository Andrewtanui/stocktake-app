// Reference data for the counter app, and the lookups screens use. The data
// itself is loaded once at start-up by the active data source (mock or
// Dataverse, see ./source) and handed to setReference(); screens never read
// the JSON or call Dataverse directly.

import { defaultPackCode } from "../shared/count-rules";
import { hasLayout, layoutOf, parseSection, parseZone, zoneFits, zoneInSections, zoneSite } from "../shared/sections";
import type {
  Assignment,
  PackType,
  Site,
  SiteCode,
  StockCategory,
  StockTake,
  VarianceReason,
  XbsLine,
  ZoneCell,
} from "./types";

export interface Reference {
  stockTake: StockTake;
  sites: Site[];
  packTypes: PackType[];
  lines: XbsLine[];
  /** My areas in this stock take: one per warehouse, Ibero first. */
  assignments: Assignment[];
}

// Live ES-module bindings: importers see the values set by setReference().
let lines: XbsLine[] = [];
export let STOCK_TAKE: StockTake;
export let SITES: Site[] = [];
export let PACK_TYPES: PackType[] = [];
export let ASSIGNMENTS: Assignment[] = [];

export function setReference(r: Reference) {
  lines = r.lines;
  STOCK_TAKE = r.stockTake;
  SITES = r.sites;
  PACK_TYPES = r.packTypes;
  ASSIGNMENTS = r.assignments;
}

/* ---------- my areas ---------- */

/*
 * Ibero has two buildings in one compound, each with its own floor plan (src/shared/sections.ts):
 * the Export Warehouse (IBR) and Mill Export (IBM). One count team covers both, so a counter can
 * have sections in each. Location codes don't overlap between them (bays 1–14 vs 15–24), so a stack's
 * building is read from its code.
 */

/** My assignments in Ibero's buildings, Export Warehouse first. */
export const layoutAssignments = () => ASSIGNMENTS.filter((a) => hasLayout(a.site));
/** My Ibero assignment in this building, or in the first one I count in. */
export const iberoAssignment = (s?: SiteCode) => (s ? ASSIGNMENTS.find((a) => a.site === s) : layoutAssignments()[0]);
/** Third-party sites I'm assigned to. */
export const mySites = () => ASSIGNMENTS.filter((a) => !hasLayout(a.site)).map((a) => a.site);
/** Ibero buildings set up in this environment (Mill Export only once its site exists). */
export const layoutSites = () => SITES.filter((x) => hasLayout(x.code));
/** The Ibero building a stack is in, from its zone code. */
export const stackSite = (z: string): SiteCode => (zoneSite(z) as SiteCode | undefined) ?? "IBR";
/** "Ibero row D, bays 1–7 · AGL whole site" */
export const myAreaWords = () => ASSIGNMENTS.map((a) => a.label).join(" · ");
/** 100% (zero-out) only: the crew this counter is on (every assignment shares it). Undefined otherwise. */
export const myRole = (): "dispatch" | "receive" | undefined => ASSIGNMENTS.find((a) => a.role)?.role;

/**
 * Is this Ibero stack mine? With sections (random allocation) a stack is mine when
 * its first bay is in one of my sections, so a stack between two rows has one
 * counter. Older assignments by whole rows show it to the counters of both rows.
 */
export function isMyStack(z: string) {
  const at = stackSite(z);
  const a = iberoAssignment(at);
  if (!a) return false;
  return a.sections.length ? zoneInSections(z, a.sections, at) : zoneRows(z).some((r) => a.rows.includes(r));
}

/** Is this floor-map bay in my area (stacks between rows are marked through isMyStack)? */
export function isMyBay(row: string, bay: number, at: SiteCode = "IBR") {
  const a = iberoAssignment(at);
  if (!a) return false;
  if (!a.sections.length) return a.rows.includes(row);
  return a.sections.some((t) => {
    const s = parseSection(t, at);
    if (!s) return false;
    if (s.bay != null) return bay === s.bay; // ISS-53 bay column: the whole bay, any row
    return !s.between && s.row === row && bay >= s.bayFrom && bay <= s.bayTo;
  });
}

/** Rows I count in, in this building (highlighted on the floor map). Empty for ISS-53 bay-column allocation. */
export const myRows = (at: SiteCode = "IBR") => iberoAssignment(at)?.rows ?? [];

/** ISS-53: the whole bay columns I'm allocated in this building (empty for old row-based assignments). */
export const myBayCols = (at: SiteCode = "IBR"): number[] =>
  (iberoAssignment(at)?.sections ?? []).map((t) => parseSection(t, at)?.bay).filter((b): b is number => b != null);

export const site = (c: SiteCode) => SITES.find((s) => s.code === c)!;

export const allLines = () => lines;
export const linesAt = (wh: SiteCode) => lines.filter((l) => l.wh === wh);
export const linesInZone = (zone: string) => lines.filter((l) => hasLayout(l.wh) && l.z === zone);
export const linesForOutturn = (o: string) => lines.filter((l) => l.o === o);

export const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);

/* ---------- settings: packing types (one table, shared with XBS) ---------- */

export const pack = (id: string) => PACK_TYPES.find((p) => p.id === id) ?? PACK_TYPES[0];
/** Light grades are bagged at 50 kg; XBS weights confirm it (LIGHTS = bags × 50 + pockets). */
export const defaultPack = (grade: string) =>
  defaultPackCode(grade, PACK_TYPES.map((p) => ({ code: p.id, kg: p.kg, gradePattern: p.gradePattern })));

export const CATEGORIES: StockCategory[] = [
  "Current stock",
  "Processing stock",
  "Work in progress",
  "Sweepings",
  "Loose bags",
  "Disputed stock",
  "Direct purchase (not in XBS)",
  "Ex-office stock",
  "Franchise",
];
/**
 * Categories counted without an XBS outturn, from the "Other stock" screen: the warehouse's
 * sub-products first (Finance's "Subproducts" line: ex-office, sweepings, franchise), then the rest.
 */
export const OTHER_CATEGORIES: StockCategory[] = ["Ex-office stock", "Sweepings", "Franchise", "Loose bags", "Disputed stock", "Direct purchase (not in XBS)"];
// Sub-products (the subproducts register covers these; not physically counted unless XBS holds them).
// Hidden on third-party sites — they're Ibero warehouse categories, not third-party stock.
export const SUBPRODUCT_CATEGORIES: StockCategory[] = ["Ex-office stock", "Sweepings", "Franchise"];
/** Ex-office sweepings are graded Type 1, 2 or 3 (the warehouse's sub-products report). */
export const EX_OFFICE_TYPES = ["TYPE 1", "TYPE 2", "TYPE 3"];

export const REASONS: VarianceReason[] = [
  "Part of the lot is at another location",
  "Bags moved here, not yet received in XBS",
  "Bags left this stack, not yet posted out",
  "Torn or re-bagged bags",
  "Pocket weighed differently",
  "Tag missing or unreadable",
  "Stack blocked, couldn't reach every bag",
  "Not sure, supervisor to check",
];

/* ---------- locations ---------- */

// Location code (XBS's "Zone" column), e.g. "D-02/03-4" = row D, bays 2–3, zone 4; "A/B-14-1" = a
// stack between rows A and B, bay 14, zone 1. Words and parsing are shared with the Hub (src/shared/sections.ts).
export { parseZone };

/** Every row a stack touches (one, or two when it sits between rows). */
export function zoneRows(z: string) {
  const p = parseZone(z);
  if (!p) return [];
  const rows = layoutOf(stackSite(z)).rows;
  return rows.slice(rows.indexOf(p.row), rows.indexOf(p.rowTo) + 1).split("");
}

export function zoneWords(z: string) {
  const p = parseZone(z);
  if (!p) return z;
  const rows = p.between ? `Between rows ${p.row} and ${p.rowTo}` : `Row ${p.row}`;
  const bays = p.bayTo !== p.bay ? `bays ${p.bay}–${p.bayTo}` : `bay ${p.bay}`;
  // Name the building only for Mill Export, so the Export Warehouse reads as before.
  const at = stackSite(z);
  const building = at !== "IBR" && SITES.some((x) => x.code === at) ? `${site(at).short} · ` : "";
  return `${building}${rows} · ${bays} · zone ${p.zone}`;
}

/** "a row A–G and a bay 1–14" (both buildings' ranges once Mill Export is set up). */
export function layoutHint(at?: SiteCode) {
  const ls = at ? [at] : layoutSites().map((x) => x.code);
  return ls
    .map((c) => {
      const l = layoutOf(c);
      const where = ls.length > 1 ? ` (${site(c).short})` : "";
      return `a row ${l.rows[0]}–${l.rows[l.rows.length - 1]} and a bay ${l.bayFrom}–${l.bayTo}${where}`;
    })
    .join(", or ");
}

/**
 * Reads a bay however the counter types it, in one building. Monthly count sheets use "D-05"
 * (row letter + bay); 100% count sheets use grid codes like "D005". Both, plus "D5", "d 05" and
 * "D-05-1", resolve to the same row and bay.
 */
export function readLocation(input: string, at: SiteCode = "IBR"): { row: string; bay: number } | null {
  // Also takes between-row and multi-bay forms ("A/B-14", "D2/3"); it goes to the first row and bay.
  const m = input.trim().toUpperCase().match(/^([A-Z])(?:\s*\/\s*[A-Z])?\s*-?\s*0*(\d{1,2})(?:\s*\/\s*\d{1,2})?(?:\s*-\s*\d+)?$/);
  if (!m) return null;
  const l = layoutOf(at);
  const bay = +m[2];
  if (!l.rows.includes(m[1]) || bay < l.bayFrom || bay > l.bayTo) return null;
  return { row: m[1], bay };
}
/**
 * Builds the location code from where a counter says an outturn is: a full code ("D-05-1",
 * "A/B-14-1"), or a bay ("D5", "D-05", "A/B-14", "D2/3") plus a zone. Only real locations are
 * accepted: the code must fit one of Ibero's floor plans (rows, bays, zones 1–18), so a typo
 * like "D-05/07" or zone 25 is caught here rather than at the reconciliation.
 */
export function locationCode(input: string, zone: number, at?: SiteCode): string | null {
  const t = input.trim().toUpperCase().replace(/\s+/g, "");
  // Scoped to one building when `at` is given (the receiver picks the destination warehouse first),
  // so a bay is validated against that building's floor plan and not merged into the other one.
  const fits = (z: string) => (at ? zoneFits(z, at) : layoutSites().some((x) => zoneFits(z, x.code)));
  if (parseZone(t)) return fits(t) ? t : null;
  const m = t.match(/^([A-Z])(?:\/([A-Z]))?-?0*(\d{1,2})(?:\/0*(\d{1,2}))?$/);
  if (!m || zone < 1) return null;
  const pad = (b: number) => String(b).padStart(2, "0");
  const code = `${m[1]}${m[2] ? "/" + m[2] : ""}-${pad(+m[3])}${m[4] ? "/" + pad(+m[4]) : ""}-${zone}`;
  return fits(code) ? code : null;
}

/** Ibero stacks where XBS has this lot (no quantities — counting is blind). */
export const iberoLocationsOf = (lot: Lot) => [...new Set(lot.parts.filter((p) => hasLayout(p.wh) && p.z && zoneFits(p.z, p.wh)).map((p) => p.z!))].sort();

export const bayCode = (row: string, bay: number) => `${row}-${String(bay).padStart(2, "0")}`;
export const gridCode = (row: string, bay: number) => `${row}${String(bay).padStart(3, "0")}`;

/** One building's floor map: every bay of its layout, with the stacks XBS has stock on. */
export function iberoGrid(at: SiteCode = "IBR"): ZoneCell[] {
  const l = layoutOf(at);
  const cells = new Map<string, ZoneCell>();
  for (const r of l.rows)
    for (let b = l.bayFrom; b <= l.bayTo; b++) cells.set(r + b, { row: r, bay: b, zones: [], bags: 0 });
  // A stack shows in every bay it covers, including both rows when it sits between them.
  for (const x of linesAt(at)) {
    const p = x.z && zoneFits(x.z, at) ? parseZone(x.z) : null;
    if (!p) continue;
    const rows = zoneRows(x.z!);
    for (const r of rows)
      for (let b = p.bay; b <= p.bayTo; b++) {
        const c = cells.get(r + b);
        if (!c) continue;
        if (!c.zones.includes(x.z!)) c.zones.push(x.z!);
        c.bags += x.bg;
        if (p.between) {
          c.between ??= { up: false, down: false };
          if (r !== rows[0]) c.between.up = true;
          if (r !== rows[rows.length - 1]) c.between.down = true;
        }
      }
  }
  for (const c of cells.values()) c.zones.sort();
  return [...cells.values()];
}

const byFloor = (a: string, b: string) => {
  const pa = parseZone(a)!;
  const pb = parseZone(b)!;
  return pa.row.localeCompare(pb.row) || pa.bay - pb.bay || a.localeCompare(b);
};

/** My Ibero stacks in both buildings: Export Warehouse first, then by row and bay. */
export function myStacks() {
  const zs = [...new Set(lines.filter((x) => hasLayout(x.wh) && x.z && zoneFits(x.z, x.wh)).map((x) => x.z!))].filter(isMyStack);
  return zs.sort((a, b) => (stackSite(a) === stackSite(b) ? byFloor(a, b) : stackSite(a) === "IBR" ? -1 : 1));
}

/** The bay a full location sits in: the code without its trailing zone ("A-01-3" → "A-01", "A/B-14-1" → "A/B-14", "D-02/03-4" → "D-02/03"). */
export const bayOf = (z: string) => z.replace(/-\d+$/, "");

/** My Ibero bays (row + bay), in floor order — the checklist unit. */
export function myBays() {
  const bays: string[] = [];
  for (const z of myStacks()) {
    const b = bayOf(z);
    if (!bays.includes(b)) bays.push(b);
  }
  return bays;
}

/** Every lot XBS expects anywhere in this bay (across all its zones). */
export function expectedLotsInBay(bay: string) {
  return groupByBatch(lines.filter((l) => hasLayout(l.wh) && l.z && zoneFits(l.z, l.wh) && bayOf(l.z) === bay));
}

/** Human words for a bay, with no zone: "Export Warehouse · row A · bay 1". */
export function bayWords(bay: string) {
  return zoneWords(bay + "-1").replace(/ · zone \d+$/, "");
}

/** Export Warehouse stacks touching these rows (stacks between two rows count for both). */
export function zonesInRows(rows: string[]) {
  return [...new Set(linesAt("IBR").map((x) => x.z!).filter((z) => z && parseZone(z) && zoneRows(z).some((r) => rows.includes(r))))].sort(byFloor);
}

/* ---------- lots ---------- */

export interface Lot {
  batch: string;
  head: XbsLine;
  parts: XbsLine[];
  units: number;
  bags: number;
  pockets: number;
  kg: number;
}

/** Warehouse and Blocked-for-Processing rows of one batch at one place, shown as one lot. */
export function groupByBatch(ls: XbsLine[]): Lot[] {
  const m = new Map<string, XbsLine[]>();
  for (const l of ls) m.set(l.b, [...(m.get(l.b) ?? []), l]);
  return [...m.entries()].map(([batch, parts]) => ({
    batch,
    head: parts[0],
    parts,
    units: sum(parts, (p) => p.u),
    bags: sum(parts, (p) => p.bg),
    pockets: sum(parts, (p) => p.pk),
    kg: sum(parts, (p) => p.kg),
  }));
}

/** Expected lots at a stack. At third-party sites XBS has no stacks, so every lot at the site is a candidate. */
export function expectedLots(code: SiteCode, stack: string) {
  return groupByBatch(hasLayout(code) ? linesInZone(stack) : linesAt(code).filter((l) => l.t === "W"));
}

/** Where else XBS expects this outturn — used for the split-lot prompt. */
export function elsewhere(l: XbsLine) {
  return lines.filter((x) => x.o === l.o && !(x.wh === l.wh && x.z === l.z));
}

/** Closest expected outturn when a counter types one that XBS doesn't know here. */
export function closestOutturn(typed: string, candidates: string[]) {
  const dist = (a: string, b: string) => {
    let d = Math.abs(a.length - b.length);
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) d++;
    return d;
  };
  const best = [...candidates].sort((a, b) => dist(typed, a) - dist(typed, b))[0];
  return best && dist(typed, best) <= 3 ? best : null;
}
