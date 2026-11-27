import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { pick } from "@/lib/site";

export const dynamic = "force-dynamic";

const addDays = (d: string, n: number) => new Date(new Date(`${d}T00:00:00.000Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);

export default async function Calendar({ params, searchParams }: PageProps<"/[lang]/admin/calendar">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const user = await requireUser(lang);
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(one(sp.date) ?? "") ? one(sp.date)! : new Date().toISOString().slice(0, 10);
  const view = one(sp.view) === "week" ? "week" : "day";
  const d = await getDictionary(lang);
  const t = d.admin.calendar;

  const days = view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(date, i)) : [date];
  const mine = user.role === "GROOMER" ? await db.groomer.findUnique({ where: { userId: user.id } }) : null;
  const bookings = await db.booking.findMany({
    where: { ...(mine ? { groomerId: mine.id } : {}), status: { not: "CANCELLED" }, startsAt: { gte: new Date(`${days[0]}T00:00:00.000Z`), lt: new Date(`${addDays(days[days.length - 1], 1)}T00:00:00.000Z`) } },
    include: { service: true, groomer: true, customer: true, pet: true },
    orderBy: { startsAt: "asc" },
  });
  const step = view === "week" ? 7 : 1;
  const nav = (n: number, v = view) => `/${lang}/admin/calendar?view=${v}&date=${addDays(date, n)}`;

  return (
    <div>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Link className="btn btn-ghost" href={nav(-step)}>{t.prev}</Link>
        <Link className="btn btn-ghost" href={`/${lang}/admin/calendar?view=${view}`}>{t.today}</Link>
        <Link className="btn btn-ghost" href={nav(step)}>{t.next}</Link>
        <span className="mx-2 font-semibold">{date}</span>
        <Link className={`btn ${view === "day" ? "" : "btn-ghost"}`} href={`/${lang}/admin/calendar?view=day&date=${date}`}>{t.day}</Link>
        <Link className={`btn ${view === "week" ? "" : "btn-ghost"}`} href={`/${lang}/admin/calendar?view=week&date=${date}`}>{t.week}</Link>
      </div>
      <div className="mt-6 grid gap-6">
        {days.map((day) => {
          const list = bookings.filter((b) => b.startsAt.toISOString().slice(0, 10) === day);
          const wd = d.days[new Date(`${day}T00:00:00.000Z`).getUTCDay()];
          return (
            <section key={day} aria-label={day}>
              <h2 className="text-lg font-bold">{wd} {day}</h2>
              {list.length === 0 ? (
                <p className="text-muted">{t.empty}</p>
              ) : (
                <ul className="mt-2 grid gap-2">
                  {list.map((b) => (
                    <li key={b.id} className="card flex flex-wrap gap-x-6 gap-y-1 py-3">
                      <span className="font-mono">{b.startsAt.toISOString().slice(11, 16)}–{b.endsAt.toISOString().slice(11, 16)}</span>
                      <strong>{b.groomer.name}</strong>
                      <span>{pick(b.service, "name", lang)}</span>
                      <strong>{b.pet.name}</strong>
                      <span className="text-muted">{b.customer.name}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
