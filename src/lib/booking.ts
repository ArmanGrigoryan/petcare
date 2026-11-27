import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { freeSlots, type Interval } from "@/lib/availability";
import { canTransition, priceForSize, type Status } from "@/lib/workflow";

export const bookingInput = z.object({
  serviceId: z.string().min(1),
  groomerId: z.string().min(1), // a concrete groomer id, or "any"
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startMin: z.number().int().min(0).max(24 * 60),
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  phone: z.string().trim().max(30).optional(),
  petName: z.string().trim().min(1).max(40),
  species: z.enum(["dog", "cat"]),
  size: z.enum(["SMALL", "MEDIUM", "LARGE"]),
  breed: z.string().trim().max(60).optional(),
  ageRange: z.enum(["young", "adult", "senior"]).optional(),
  temperament: z.string().trim().max(200).optional(),
  locale: z.enum(["en", "nl", "fr"]).default("en"),
});
export type BookingInput = z.infer<typeof bookingInput>;

export class BookingError extends Error {
  constructor(public code: "SLOT_TAKEN" | "NOT_FOUND" | "INVALID" | "PAST" | "BAD_TRANSITION") {
    super(code);
  }
}

const dayStart = (date: string) => new Date(`${date}T00:00:00.000Z`);
const at = (date: string, min: number) => new Date(dayStart(date).getTime() + min * 60_000);
const minutesOf = (d: Date, date: string) => Math.round((d.getTime() - dayStart(date).getTime()) / 60_000);

/** Free start times for a service/day, per groomer. */
export async function getAvailability(serviceId: string, date: string, groomerId?: string) {
  const service = await db.service.findUnique({ where: { id: serviceId } });
  if (!service || !service.active) throw new BookingError("NOT_FOUND");
  const weekday = dayStart(date).getUTCDay();
  const groomers = await db.groomer.findMany({
    where: { active: true, skills: { has: service.requiredSkill }, ...(groomerId && groomerId !== "any" ? { id: groomerId } : {}) },
    include: {
      hours: { where: { weekday } },
      timeOff: { where: { startsAt: { lt: at(date, 24 * 60) }, endsAt: { gt: at(date, 0) } } },
      bookings: {
        where: { status: { not: "CANCELLED" }, startsAt: { lt: at(date, 24 * 60) }, endsAt: { gt: at(date, 0) } },
      },
    },
  });
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const nowMin = date === todayStr ? now.getUTCHours() * 60 + now.getUTCMinutes() : date < todayStr ? 24 * 60 : undefined;
  return groomers.map((b) => {
    const busy: Interval[] = [
      ...b.bookings.map((x) => ({ start: minutesOf(x.startsAt, date), end: minutesOf(x.endsAt, date) })),
      ...b.timeOff.map((x) => ({
        start: Math.max(0, minutesOf(x.startsAt, date)),
        end: Math.min(24 * 60, minutesOf(x.endsAt, date)),
      })),
    ];
    return { groomerId: b.id, name: b.name, slots: freeSlots(b.hours[0] ?? null, service.durationMin, busy, { nowMin }) };
  });
}

/** Creates a booking. Re-validates availability server-side; the DB exclusion constraint is the final guard. */
export async function createBooking(raw: unknown) {
  const parsed = bookingInput.safeParse(raw);
  if (!parsed.success) throw new BookingError("INVALID");
  const input = parsed.data;
  const service = await db.service.findUnique({ where: { id: input.serviceId } });
  if (!service || !service.active) throw new BookingError("NOT_FOUND");
  // Dog services are only for dogs, cat services only for cats.
  if (service.requiredSkill !== input.species) throw new BookingError("INVALID");

  const availability = await getAvailability(input.serviceId, input.date, input.groomerId);
  const chosen = availability.find((a) => a.slots.includes(input.startMin));
  if (!chosen) throw new BookingError(input.date < new Date().toISOString().slice(0, 10) ? "PAST" : "SLOT_TAKEN");

  const startsAt = at(input.date, input.startMin);
  const endsAt = at(input.date, input.startMin + service.durationMin);
  const token = randomBytes(18).toString("base64url");
  try {
    return await db.$transaction(async (tx) => {
      const customer = await tx.customer.upsert({
        where: { email: input.email.toLowerCase() },
        update: { name: input.name, phone: input.phone },
        create: { name: input.name, email: input.email.toLowerCase(), phone: input.phone },
      });
      // Same owner + same pet name = same pet, so visit history stays with the right pet.
      const pet = await tx.pet.upsert({
        where: { customerId_name: { customerId: customer.id, name: input.petName } },
        update: { species: input.species, size: input.size, breed: input.breed || null, ageRange: input.ageRange ?? null, temperament: input.temperament || null },
        create: { customerId: customer.id, name: input.petName, species: input.species, size: input.size, breed: input.breed || null, ageRange: input.ageRange ?? null, temperament: input.temperament || null },
      });
      const booking = await tx.booking.create({
        data: {
          token, serviceId: service.id, groomerId: chosen.groomerId, customerId: customer.id, petId: pet.id,
          startsAt, endsAt, priceCents: priceForSize(service, input.size), locale: input.locale,
        },
      });
      await tx.activityLog.create({
        data: { actor: "customer", action: "booking.created", entity: "Booking", entityId: booking.id, detail: `${service.slug} ${input.date} ${input.startMin}` },
      });
      return booking;
    });
  } catch (e) {
    // 23P01 = exclusion_violation (overlap lost a race)
    if (JSON.stringify(e).includes("23P01") || String(e).includes("booking_no_overlap")) throw new BookingError("SLOT_TAKEN");
    throw e;
  }
}

export async function changeStatus(bookingId: string, to: Status, actor: string) {
  return db.$transaction(async (tx) => {
    const b = await tx.booking.findUnique({ where: { id: bookingId } });
    if (!b) throw new BookingError("NOT_FOUND");
    if (!canTransition(b.status as Status, to)) throw new BookingError("BAD_TRANSITION");
    const updated = await tx.booking.update({ where: { id: bookingId }, data: { status: to, cancelledAt: to === "CANCELLED" ? new Date() : null } });
    await tx.activityLog.create({ data: { actor, action: `visit.${to.toLowerCase()}`, entity: "Booking", entityId: bookingId, detail: `${b.status} -> ${to}` } });
    return updated;
  });
}

export async function cancelBookingByToken(token: string) {
  const booking = await db.booking.findUnique({ where: { token } });
  if (!booking) throw new BookingError("NOT_FOUND");
  if (booking.status === "CANCELLED") return booking;
  return changeStatus(booking.id, "CANCELLED", "customer");
}
