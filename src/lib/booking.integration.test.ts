import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { BookingError, cancelBookingByToken, changeStatus, createBooking, getAvailability } from "@/lib/booking";

// Runs against the demo database (seeded). Uses a future Wednesday so "now" never interferes.
function futureWednesday(offset = 14) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  while (d.getUTCDay() !== 3) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
const date = futureWednesday();
const emailDomain = "@petcare-test.example";
let fullGroomId = "", catGroomId = "", bathId = "";
let femkeId = "", bramId = "", inesId = "";

const dogReq = (startMin: number, over: Record<string, unknown> = {}) => ({
  serviceId: fullGroomId, groomerId: bramId, date, startMin, name: "Test Owner", email: `owner${emailDomain}`, locale: "en" as const,
  petName: "Rocky", species: "dog" as const, size: "LARGE" as const, ...over,
});

const cleanup = async () => {
  const ids = (await db.customer.findMany({ where: { email: { endsWith: emailDomain } }, select: { id: true } })).map((c) => c.id);
  await db.booking.deleteMany({ where: { customerId: { in: ids } } });
  await db.pet.deleteMany({ where: { customerId: { in: ids } } });
  await db.customer.deleteMany({ where: { id: { in: ids } } });
};

beforeAll(async () => {
  fullGroomId = (await db.service.findUniqueOrThrow({ where: { slug: "dog-full-groom" } })).id; // dog, 120 min
  catGroomId = (await db.service.findUniqueOrThrow({ where: { slug: "cat-groom" } })).id; // cat, 60 min
  bathId = (await db.service.findUniqueOrThrow({ where: { slug: "dog-bath-brush" } })).id; // dog, 60 min
  femkeId = (await db.groomer.findUniqueOrThrow({ where: { slug: "femke" } })).id; // dog + cat
  bramId = (await db.groomer.findUniqueOrThrow({ where: { slug: "bram" } })).id; // dog only
  inesId = (await db.groomer.findUniqueOrThrow({ where: { slug: "ines" } })).id; // cat only
  await cleanup();
});
afterAll(async () => {
  await cleanup();
  await db.$disconnect();
});

describe("species skills", () => {
  it("offers only dog groomers for a dog service", async () => {
    const ids = (await getAvailability(fullGroomId, date, "any")).map((a) => a.groomerId).sort();
    expect(ids).toEqual([femkeId, bramId].sort());
  });
  it("offers only cat groomers for a cat service", async () => {
    const ids = (await getAvailability(catGroomId, date, "any")).map((a) => a.groomerId).sort();
    expect(ids).toEqual([femkeId, inesId].sort());
  });
  it("rejects a cat groomer for a dog service on the server", async () => {
    await expect(createBooking(dogReq(10 * 60, { groomerId: inesId }))).rejects.toMatchObject({ code: "SLOT_TAKEN" });
  });
  it("rejects a dog booked into a cat service", async () => {
    await expect(createBooking(dogReq(10 * 60, { serviceId: catGroomId, groomerId: femkeId }))).rejects.toMatchObject({ code: "INVALID" });
  });
});

describe("size pricing, double booking and pet history", () => {
  let token = "";
  it("charges the large-dog price (9500) on the server for a 120-minute full groom", async () => {
    const b = await createBooking(dogReq(13 * 60 + 30, { priceCents: 1 }));
    token = b.token;
    expect(b.priceCents).toBe(9500);
    expect(b.endsAt.getTime() - b.startsAt.getTime()).toBe(120 * 60_000);
  });
  it("charges the small-dog price (3500) for a small dog bath", async () => {
    const b = await createBooking(dogReq(9 * 60, { serviceId: bathId, groomerId: femkeId, petName: "Pip", size: "SMALL" }));
    expect(b.priceCents).toBe(3500);
  });
  it("blocks overlapping times for the same groomer and rejects an overlapping booking", async () => {
    const [bram] = await getAvailability(fullGroomId, date, bramId);
    for (const t of [12 * 60 + 30, 13 * 60 + 30, 14 * 60 + 30]) expect(bram.slots).not.toContain(t);
    await expect(createBooking(dogReq(14 * 60, { petName: "Other" }))).rejects.toMatchObject({ code: "SLOT_TAKEN" });
  });
  it("lets only one of two simultaneous bookings win", async () => {
    const results = await Promise.allSettled([createBooking(dogReq(9 * 60, { petName: "A1" })), createBooking(dogReq(9 * 60 + 30, { petName: "A2" }))]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason).toBeInstanceOf(BookingError);
  });
  it("keeps visit history on the correct pet when an owner has two pets", async () => {
    const owner = await db.customer.findFirstOrThrow({ where: { email: `owner${emailDomain}` }, include: { pets: true } });
    const rocky = owner.pets.find((p) => p.name === "Rocky")!;
    const pip = owner.pets.find((p) => p.name === "Pip")!;
    expect(owner.pets.length).toBeGreaterThanOrEqual(2);
    const rockyVisits = await db.booking.findMany({ where: { petId: rocky.id } });
    const pipVisits = await db.booking.findMany({ where: { petId: pip.id } });
    expect(rockyVisits.every((b) => b.priceCents === 9500)).toBe(true);
    expect(pipVisits).toHaveLength(1);
    expect(pipVisits[0].priceCents).toBe(3500);
  });
  it("reopens the time after cancellation", async () => {
    await cancelBookingByToken(token);
    const [bram] = await getAvailability(fullGroomId, date, bramId);
    expect(bram.slots).toContain(13 * 60 + 30);
  });
  it("rejects invalid input", async () => {
    await expect(createBooking(dogReq(14 * 60, { email: "nope" }))).rejects.toMatchObject({ code: "INVALID" });
    await expect(createBooking(dogReq(14 * 60, { petName: " " }))).rejects.toMatchObject({ code: "INVALID" });
  });
});

describe("grooming status workflow", () => {
  it("goes booked -> checked-in -> grooming -> ready for pickup -> completed and rejects skipping", async () => {
    const day = futureWednesday(35);
    const b = await createBooking(dogReq(10 * 60, { date: day, petName: "Flow", groomerId: bramId, serviceId: bathId }));
    await expect(changeStatus(b.id, "GROOMING", "test")).rejects.toMatchObject({ code: "BAD_TRANSITION" });
    for (const s of ["CHECKED_IN", "GROOMING", "READY_FOR_PICKUP", "COMPLETED"] as const) {
      expect((await changeStatus(b.id, s, "test")).status).toBe(s);
    }
    expect(await db.activityLog.count({ where: { entityId: b.id, action: "visit.ready_for_pickup" } })).toBe(1);
  });
  it("does not allow cancelling once grooming has started", async () => {
    const day = futureWednesday(42);
    const b = await createBooking(dogReq(10 * 60, { date: day, petName: "Late", groomerId: bramId, serviceId: bathId }));
    await changeStatus(b.id, "CHECKED_IN", "test");
    await changeStatus(b.id, "GROOMING", "test");
    await expect(changeStatus(b.id, "CANCELLED", "test")).rejects.toMatchObject({ code: "BAD_TRANSITION" });
  });
});
