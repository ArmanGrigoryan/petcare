import { describe, expect, it } from "vitest";
import { freeSlots, overlaps } from "./availability";

const day = { startMin: 9 * 60, endMin: 18 * 60, breakStart: 12 * 60, breakEnd: 13 * 60 };

describe("overlaps", () => {
  it("treats touching intervals as non-overlapping", () => {
    expect(overlaps({ start: 60, end: 120 }, { start: 120, end: 180 })).toBe(false);
  });
  it("detects partial overlap", () => {
    expect(overlaps({ start: 60, end: 130 }, { start: 120, end: 180 })).toBe(true);
  });
});

describe("freeSlots", () => {
  it("returns nothing on a day off", () => {
    expect(freeSlots(null, 30, [])).toEqual([]);
  });
  it("does not offer slots that run into the break", () => {
    const s = freeSlots(day, 90, []);
    expect(s).toContain(9 * 60);
    expect(s).toContain(10 * 60 + 30); // ends exactly 12:00
    expect(s).not.toContain(11 * 60); // would end 12:30
    expect(s).toContain(13 * 60);
  });
  it("does not offer slots past closing time", () => {
    const s = freeSlots(day, 90, []);
    expect(Math.max(...s)).toBe(16 * 60 + 30);
  });
  it("removes slots overlapping an existing 90 minute booking", () => {
    const s = freeSlots(day, 90, [{ start: 13 * 60, end: 14 * 60 + 30 }]);
    expect(s).not.toContain(13 * 60);
    expect(s).not.toContain(14 * 60);
    expect(s).toContain(14 * 60 + 30);
  });
  it("reopens the slot after a cancellation (booking removed from busy list)", () => {
    expect(freeSlots(day, 90, [])).toContain(13 * 60);
  });
  it("skips slots in the past", () => {
    const s = freeSlots(day, 30, [], { nowMin: 15 * 60 });
    expect(Math.min(...s)).toBe(15 * 60);
  });
});
