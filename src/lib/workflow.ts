// Pure grooming workflow + pricing rules.

export const STATUS_FLOW = ["BOOKED", "CHECKED_IN", "GROOMING", "READY_FOR_PICKUP", "COMPLETED"] as const;
export type Status = (typeof STATUS_FLOW)[number] | "CANCELLED";

export function nextStatus(s: Status): Status | null {
  if (s === "CANCELLED" || s === "COMPLETED") return null;
  return STATUS_FLOW[STATUS_FLOW.indexOf(s) + 1];
}

export function canTransition(from: Status, to: Status): boolean {
  if (to === "CANCELLED") return from === "BOOKED" || from === "CHECKED_IN"; // not once grooming has started
  return nextStatus(from) === to;
}

export type Size = "SMALL" | "MEDIUM" | "LARGE";

export function priceForSize(prices: { priceSmallCents: number; priceMediumCents: number; priceLargeCents: number }, size: Size): number {
  return size === "SMALL" ? prices.priceSmallCents : size === "MEDIUM" ? prices.priceMediumCents : prices.priceLargeCents;
}
