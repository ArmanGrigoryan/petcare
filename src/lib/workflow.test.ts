import { describe, expect, it } from "vitest";
import { canTransition, nextStatus, priceForSize } from "./workflow";

describe("grooming workflow", () => {
  it("follows booked -> checked-in -> grooming -> ready for pickup -> completed", () => {
    expect(nextStatus("BOOKED")).toBe("CHECKED_IN");
    expect(nextStatus("CHECKED_IN")).toBe("GROOMING");
    expect(nextStatus("GROOMING")).toBe("READY_FOR_PICKUP");
    expect(nextStatus("READY_FOR_PICKUP")).toBe("COMPLETED");
    expect(nextStatus("COMPLETED")).toBeNull();
    expect(nextStatus("CANCELLED")).toBeNull();
  });
  it("does not allow skipping steps or reopening", () => {
    expect(canTransition("BOOKED", "GROOMING")).toBe(false);
    expect(canTransition("CHECKED_IN", "READY_FOR_PICKUP")).toBe(false);
    expect(canTransition("COMPLETED", "BOOKED")).toBe(false);
  });
  it("allows cancelling only before grooming starts", () => {
    expect(canTransition("BOOKED", "CANCELLED")).toBe(true);
    expect(canTransition("CHECKED_IN", "CANCELLED")).toBe(true);
    expect(canTransition("GROOMING", "CANCELLED")).toBe(false);
  });
});

describe("size pricing", () => {
  const prices = { priceSmallCents: 3500, priceMediumCents: 4800, priceLargeCents: 6500 };
  it("picks the price for the pet size", () => {
    expect(priceForSize(prices, "SMALL")).toBe(3500);
    expect(priceForSize(prices, "MEDIUM")).toBe(4800);
    expect(priceForSize(prices, "LARGE")).toBe(6500);
  });
});
