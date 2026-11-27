import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../dictionaries";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { formatPrice, pick } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function Dashboard({ params, searchParams }: PageProps<"/[lang]/admin">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const sp = await searchParams;
  const user = await requireUser(lang);
  const d = await getDictionary(lang);
  const t = d.admin.dashboard;

  const mine = user.role === "GROOMER" ? await db.groomer.findUnique({ where: { userId: user.id } }) : null;
  const scope = mine ? { groomerId: mine.id } : {};
  const dayStart = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z");
  const dayEnd = new Date(dayStart.getTime() + 86_400_000);
  const weekEnd = new Date(dayStart.getTime() + 8 * 86_400_000);
  const active = { not: "CANCELLED" } as const;

  const [today, upcoming, revenue, byService, perPet] = await Promise.all([
    db.booking.findMany({ where: { ...scope, status: active, startsAt: { gte: dayStart, lt: dayEnd } }, include: { service: true, pet: true, customer: true, groomer: true }, orderBy: { startsAt: "asc" } }),
    db.booking.count({ where: { ...scope, status: active, startsAt: { gte: dayEnd, lt: weekEnd } } }),
    db.booking.aggregate({ where: { ...scope, status: { in: ["COMPLETED", "READY_FOR_PICKUP", "GROOMING", "CHECKED_IN", "BOOKED"] } }, _sum: { priceCents: true } }),
    db.booking.groupBy({ by: ["serviceId"], where: { ...scope, status: active }, _count: true, orderBy: { _count: { serviceId: "desc" } } }),
    db.booking.groupBy({ by: ["petId"], where: { ...scope, status: "COMPLETED" }, _count: true }),
  ]);
  const services = await db.service.findMany();
  const repeatRate = perPet.length ? Math.round((perPet.filter((p) => p._count >= 2).length / perPet.length) * 100) : 0;

  return (
    <div>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      {sp.forbidden && <p className="err mt-2" role="alert">{d.admin.forbidden}</p>}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card"><p className="text-sm text-muted">{t.today}</p><p className="text-3xl font-bold" data-testid="today-count">{today.length}</p></div>
        <div className="card"><p className="text-sm text-muted">{t.upcoming}</p><p className="text-3xl font-bold">{upcoming}</p></div>
        <div className="card"><p className="text-sm text-muted">{t.revenue}</p><p className="text-3xl font-bold">{formatPrice(revenue._sum.priceCents ?? 0, lang)}</p></div>
        <div className="card"><p className="text-sm text-muted">{t.cancellations}</p><p className="text-3xl font-bold">{repeatRate}%</p></div>
      </div>

      <h2 className="mt-8 text-xl font-bold">{t.queue}</h2>
      {today.length === 0 ? (
        <p className="mt-2 text-muted">{t.none}</p>
      ) : (
        <ul className="mt-2 grid gap-2">
          {today.map((b) => (
            <li key={b.id} className="card flex flex-wrap justify-between gap-2 py-3">
              <span className="font-mono">{b.startsAt.toISOString().slice(11, 16)}</span>
              <strong>{b.pet.name}</strong>
              <span>{pick(b.service, "name", lang)}</span>
              <span className="text-muted">{b.groomer.name}</span>
              <span className="font-semibold">{d.confirm.status[b.status]}</span>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 text-xl font-bold">{t.popular}</h2>
      {byService.length === 0 ? (
        <p className="mt-2 text-muted">{t.none}</p>
      ) : (
        <ol className="mt-2 grid gap-2">
          {byService.map((r) => {
            const s = services.find((x) => x.id === r.serviceId);
            return (
              <li key={r.serviceId} className="card flex justify-between py-3">
                <span>{s ? pick(s, "name", lang) : "?"}</span>
                <strong>{r._count}</strong>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
