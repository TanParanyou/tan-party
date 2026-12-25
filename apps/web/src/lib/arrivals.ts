import type { Guest } from "@tan-party/contracts";

const SLOT_MS = 10 * 60_000;
const SLOTS = 6;

/** Check-ins per 10 minutes: the last hour up to the most recent arrival. */
export function arrivalsByTime(guests: Pick<Guest, "checkedInAt">[]): { at: number; count: number }[] {
  const slots = guests.flatMap(({ checkedInAt }) =>
    checkedInAt ? [Math.floor(new Date(checkedInAt).getTime() / SLOT_MS)] : []
  );
  if (slots.length === 0) return [];
  const last = slots.reduce((a, b) => Math.max(a, b));
  return Array.from({ length: SLOTS }, (_, i) => {
    const slot = last - SLOTS + 1 + i;
    return { at: slot * SLOT_MS, count: slots.filter((one) => one === slot).length };
  });
}

/** Biggest department first; the key is null for guests without one. */
export function arrivalsByDepartment(guests: Pick<Guest, "checkedInAt" | "department">[]) {
  const groups = new Map<string | null, { department: string | null; arrived: number; total: number }>();
  for (const { department, checkedInAt } of guests) {
    const group = groups.get(department) ?? { department, arrived: 0, total: 0 };
    groups.set(department, { department, arrived: group.arrived + (checkedInAt ? 1 : 0), total: group.total + 1 });
  }
  return [...groups.values()].sort((a, b) => b.total - a.total);
}
