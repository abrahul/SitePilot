import { Prisma, type AttendanceStatus, type EmploymentType } from "@prisma/client";

export const INDIA_STAGES = [
  "Site preparation", "Excavation", "Foundation", "Footing", "Plinth", "Ground filling", "PCC", "Structural frame", "Columns", "Beams", "Slab", "Masonry", "Roofing", "Electrical rough-in", "Plumbing rough-in", "Plastering", "Flooring", "Waterproofing", "Doors and windows", "Painting", "Electrical finishing", "Plumbing finishing", "Fixtures", "Exterior works", "Landscaping", "Cleaning", "Final inspection", "Handover",
] as const;

export function overallProgress(percentages: number[]) {
  if (!percentages.length) return 0;
  return Math.round(percentages.reduce((total, value) => total + value, 0) / percentages.length);
}

export function attendanceCost(wage: Prisma.Decimal, employment: EmploymentType, status: AttendanceStatus) {
  if (employment === "CONTRACTOR_WORKER" || employment === "MONTHLY_STAFF") return new Prisma.Decimal(0);
  const units = { PRESENT: "1", HALF_DAY: "0.5", ABSENT: "0", OVERTIME: "1.5" }[status];
  return wage.times(units);
}

export function indianDate(value: string) { return new Date(`${value}T12:00:00+05:30`); }
export function indiaTodayISO(now = new Date()) { return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10); }
export function selectedSiteDate(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return indiaTodayISO();
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : indiaTodayISO();
}
