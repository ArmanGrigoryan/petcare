"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { BookingError, changeStatus } from "@/lib/booking";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import type { Status } from "@/lib/workflow";

// Every mutation re-checks the session on the server. Hiding buttons in the UI is not authorization.

async function log(actor: string, action: string, entity: string, entityId?: string, detail?: string) {
  await db.activityLog.create({ data: { actor, action, entity, entityId, detail } });
}

/** A groomer may only act on their own appointments; the owner on all. */
async function assertCanTouch(user: { id: string; role: string }, bookingId: string) {
  const booking = await db.booking.findUnique({ where: { id: bookingId } });
  if (!booking) return null;
  if (user.role === "GROOMER") {
    const mine = await db.groomer.findUnique({ where: { userId: user.id } });
    if (!mine || mine.id !== booking.groomerId) throw new Error("Forbidden");
  }
  return booking;
}

export async function moveVisit(lang: string, bookingId: string, to: Status) {
  const user = await requireUser(lang);
  if (!(await assertCanTouch(user, bookingId))) return;
  try {
    await changeStatus(bookingId, to, user.email);
  } catch (e) {
    if (!(e instanceof BookingError)) throw e; // stale page: ignore invalid transitions
  }
  revalidatePath(`/${lang}/admin`, "layout");
}

export async function saveNotes(lang: string, bookingId: string, formData: FormData) {
  const user = await requireUser(lang);
  if (!(await assertCanTouch(user, bookingId))) return;
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 500);
  await db.booking.update({ where: { id: bookingId }, data: { groomingNotes: notes || null } });
  await log(user.email, "visit.notes", "Booking", bookingId);
  revalidatePath(`/${lang}/admin`, "layout");
}

const serviceSchema = z.object({
  id: z.string(),
  durationMin: z.coerce.number().int().min(10).max(480),
  small: z.coerce.number().min(0).max(1000),
  medium: z.coerce.number().min(0).max(1000),
  large: z.coerce.number().min(0).max(1000),
  active: z.boolean(),
});

export async function saveService(lang: string, formData: FormData) {
  const user = await requireUser(lang, ["OWNER"]);
  const p = serviceSchema.safeParse({
    id: formData.get("id"), durationMin: formData.get("durationMin"), small: formData.get("small"), medium: formData.get("medium"), large: formData.get("large"),
    active: formData.get("active") === "on",
  });
  if (!p.success) return;
  await db.service.update({
    where: { id: p.data.id },
    data: { durationMin: p.data.durationMin, priceSmallCents: Math.round(p.data.small * 100), priceMediumCents: Math.round(p.data.medium * 100), priceLargeCents: Math.round(p.data.large * 100), active: p.data.active },
  });
  await log(user.email, "service.updated", "Service", p.data.id);
  revalidatePath(`/${lang}`, "layout");
}

const toMin = (v: FormDataEntryValue | null) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? ""));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

export async function saveHours(lang: string, formData: FormData) {
  const user = await requireUser(lang, ["OWNER"]);
  const groomerId = String(formData.get("groomerId"));
  for (let weekday = 0; weekday < 7; weekday++) {
    const off = formData.get(`off${weekday}`) === "on";
    const start = toMin(formData.get(`start${weekday}`));
    const end = toMin(formData.get(`end${weekday}`));
    const bs = toMin(formData.get(`bs${weekday}`));
    const be = toMin(formData.get(`be${weekday}`));
    if (off || start == null || end == null || end <= start) {
      await db.workingHours.deleteMany({ where: { groomerId, weekday } });
      continue;
    }
    const validBreak = bs != null && be != null && be > bs && bs >= start && be <= end;
    const data = { startMin: start, endMin: end, breakStart: validBreak ? bs : null, breakEnd: validBreak ? be : null };
    await db.workingHours.upsert({ where: { groomerId_weekday: { groomerId, weekday } }, update: data, create: { groomerId, weekday, ...data } });
  }
  await log(user.email, "hours.updated", "Groomer", groomerId);
  revalidatePath(`/${lang}`, "layout");
}

export async function addTimeOff(lang: string, formData: FormData) {
  const user = await requireUser(lang, ["OWNER"]);
  const groomerId = String(formData.get("groomerId"));
  const from = new Date(`${formData.get("from")}T00:00:00.000Z`);
  const to = new Date(`${formData.get("to")}T23:59:59.000Z`);
  if (isNaN(+from) || isNaN(+to) || to < from) return;
  await db.timeOff.create({ data: { groomerId, startsAt: from, endsAt: to, reason: String(formData.get("reason") ?? "").slice(0, 120) || null } });
  await log(user.email, "timeoff.added", "Groomer", groomerId);
  revalidatePath(`/${lang}`, "layout");
}

export async function removeTimeOff(lang: string, id: string) {
  const user = await requireUser(lang, ["OWNER"]);
  await db.timeOff.delete({ where: { id } });
  await log(user.email, "timeoff.removed", "TimeOff", id);
  revalidatePath(`/${lang}`, "layout");
}

const petField = z.object({ name: z.string().trim().min(1).max(40), species: z.enum(["dog", "cat"]), size: z.enum(["SMALL", "MEDIUM", "LARGE"]) });
const customerSchema = z.object({ name: z.string().trim().min(2).max(80), email: z.string().trim().email().max(120), phone: z.string().trim().max(30).optional() });

/** Owner creates a customer with up to two pets in one step. */
export async function createCustomer(lang: string, formData: FormData) {
  const user = await requireUser(lang, ["OWNER"]);
  const c = customerSchema.safeParse({ name: formData.get("name"), email: formData.get("email"), phone: formData.get("phone") || undefined });
  const pets = [1, 2]
    .map((i) => ({ name: formData.get(`pet${i}Name`), species: formData.get(`pet${i}Species`), size: formData.get(`pet${i}Size`) }))
    .filter((p) => String(p.name ?? "").trim() !== "")
    .map((p) => petField.safeParse(p));
  if (!c.success || pets.length === 0 || pets.some((p) => !p.success)) redirect(`/${lang}/admin/customers?error=1`);
  const customer = await db.customer.upsert({
    where: { email: c.data.email.toLowerCase() },
    update: { name: c.data.name, phone: c.data.phone },
    create: { name: c.data.name, email: c.data.email.toLowerCase(), phone: c.data.phone },
  });
  for (const p of pets) {
    if (!p.success) continue;
    await db.pet.upsert({
      where: { customerId_name: { customerId: customer.id, name: p.data.name } },
      update: { species: p.data.species, size: p.data.size },
      create: { customerId: customer.id, ...p.data },
    });
  }
  await log(user.email, "customer.created", "Customer", customer.id);
  revalidatePath(`/${lang}/admin`, "layout");
  redirect(`/${lang}/admin/customers/${customer.id}`);
}
