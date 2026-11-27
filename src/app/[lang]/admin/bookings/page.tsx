import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { moveVisit, saveNotes } from "../actions";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { formatPrice, pick } from "@/lib/site";
import { nextStatus, type Status } from "@/lib/workflow";

export const dynamic = "force-dynamic";

const STATUSES = ["BOOKED", "CHECKED_IN", "GROOMING", "READY_FOR_PICKUP", "COMPLETED", "CANCELLED"] as const;

export default async function Appointments({ params, searchParams }: PageProps<"/[lang]/admin/bookings">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const user = await requireUser(lang);
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const q = one(sp.q).trim();
  const status = one(sp.status);
  const d = await getDictionary(lang);
  const t = d.admin.bookings;

  const mine = user.role === "GROOMER" ? await db.groomer.findUnique({ where: { userId: user.id } }) : null;
  const rows = await db.booking.findMany({
    where: {
      ...(mine ? { groomerId: mine.id } : {}),
      ...(STATUSES.includes(status as never) ? { status: status as (typeof STATUSES)[number] } : {}),
      ...(q ? { OR: [{ customer: { name: { contains: q, mode: "insensitive" } } }, { customer: { email: { contains: q, mode: "insensitive" } } }, { pet: { name: { contains: q, mode: "insensitive" } } }] } : {}),
    },
    include: { service: true, groomer: true, customer: true, pet: true },
    orderBy: { startsAt: "desc" },
    take: 100,
  });

  return (
    <div>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <form className="mt-4 flex flex-wrap gap-3" role="search">
        <input name="q" defaultValue={q} placeholder={t.search} aria-label={t.search} className="field max-w-xs" />
        <select name="status" defaultValue={status} aria-label={t.status} className="field max-w-[220px]">
          <option value="">{t.all}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{d.confirm.status[s]}</option>)}
        </select>
        <button className="btn">OK</button>
      </form>

      {rows.length === 0 ? (
        <p className="mt-6 text-muted">{t.empty}</p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {rows.map((b) => {
            const next = nextStatus(b.status as Status);
            const canCancel = b.status === "BOOKED" || b.status === "CHECKED_IN";
            return (
              <li key={b.id} className="card">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-mono">{b.startsAt.toISOString().slice(0, 10)} {b.startsAt.toISOString().slice(11, 16)}</p>
                  <p className="font-semibold" data-testid="row-status">{d.confirm.status[b.status]}</p>
                </div>
                <p className="mt-1">
                  <Link href={`/${lang}/admin/customers/${b.customerId}`} className="font-bold underline">{b.pet.name}</Link>{" "}
                  <span className="text-muted">({b.pet.species === "dog" ? d.book.dog : d.book.cat}{b.pet.breed ? `, ${b.pet.breed}` : ""})</span> · {b.customer.name} · <span className="text-muted">{b.customer.email}</span>
                </p>
                <p className="text-sm">{pick(b.service, "name", lang)} · {b.groomer.name} · {formatPrice(b.priceCents, lang)}</p>
                {b.pet.temperament && <p className="mt-1 text-sm text-muted">{b.pet.temperament}</p>}
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  {next && (
                    <form action={moveVisit.bind(null, lang, b.id, next)}>
                      <button className="btn !min-h-[36px] !px-3">{t.advance}: {d.confirm.status[next]}</button>
                    </form>
                  )}
                  {canCancel && (
                    <form action={moveVisit.bind(null, lang, b.id, "CANCELLED")}>
                      <button className="btn btn-danger !min-h-[36px] !px-3">{t.cancel}</button>
                    </form>
                  )}
                  <form action={saveNotes.bind(null, lang, b.id)} className="flex flex-1 flex-wrap items-end gap-2">
                    <label className="sr-only" htmlFor={`n-${b.id}`}>{t.notes}</label>
                    <input id={`n-${b.id}`} name="notes" defaultValue={b.groomingNotes ?? ""} placeholder={t.notes} maxLength={500} className="field min-w-[200px] flex-1 !min-h-[36px]" />
                    <button className="btn btn-ghost !min-h-[36px] !px-3">{t.saveNotes}</button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
