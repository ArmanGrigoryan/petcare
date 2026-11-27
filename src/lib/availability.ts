// Pure slot logic. All times are shop-local wall-clock, stored as UTC instants
// (documented simplification: the demo shop has a single timezone).

export type Interval = { start: number; end: number }; // minutes from midnight

export type DayRules = {
  startMin: number;
  endMin: number;
  breakStart?: number | null;
  breakEnd?: number | null;
};

export const SLOT_STEP_MIN = 15;

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

/** Free start times (minutes) for a service of `durationMin` on one day for one groomer. */
export function freeSlots(
  rules: DayRules | null,
  durationMin: number,
  busy: Interval[],
  opts: { nowMin?: number; step?: number } = {},
): number[] {
  if (!rules || durationMin <= 0) return [];
  const step = opts.step ?? SLOT_STEP_MIN;
  const blocked: Interval[] = [...busy];
  if (rules.breakStart != null && rules.breakEnd != null) {
    blocked.push({ start: rules.breakStart, end: rules.breakEnd });
  }
  const slots: number[] = [];
  for (let t = rules.startMin; t + durationMin <= rules.endMin; t += step) {
    if (opts.nowMin != null && t < opts.nowMin) continue;
    const candidate = { start: t, end: t + durationMin };
    if (!blocked.some((b) => overlaps(candidate, b))) slots.push(t);
  }
  return slots;
}

export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60).toString().padStart(2, "0");
  const m = (min % 60).toString().padStart(2, "0");
  return `${h}:${m}`;
}
