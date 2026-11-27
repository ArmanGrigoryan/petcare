import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { CancelButton } from "./CancelButton";
import { db } from "@/lib/db";
import { STATUS_FLOW } from "@/lib/workflow";
import { formatPrice, pick } from "@/lib/site";

export const dynamic = "force-dynamic";

// Private page: never indexed.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function BookingPage({ params }: PageProps<"/[lang]/booking/[token]">) {
  const { lang, token } = await params;
  if (!hasLocale(lang)) notFound();
  const d = await getDictionary(lang);
  const b = await db.booking.findUnique({ where: { token }, include: { service: true, groomer: true, customer: true, pet: true } });
  if (!b) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <h1 className="text-3xl font-bold">{d.confirm.notFound}</h1>
      </div>
    );
  }
  const when = new Intl.DateTimeFormat(lang, { dateStyle: "full", timeStyle: "short", timeZone: "UTC" }).format(b.startsAt);
  const cancelled = b.status === "CANCELLED";
  const idx = STATUS_FLOW.indexOf(b.status as (typeof STATUS_FLOW)[number]);
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <h1 className="text-4xl font-bold">{d.confirm.title}</h1>
      <p className="mt-3 text-lg">{d.confirm.thanks.replace("{name}", b.customer.name.split(" ")[0])}</p>

      <h2 className="mt-6 text-lg font-bold">{d.confirm.progress}</h2>
      {cancelled ? (
        <p className="mt-2 font-semibold text-danger" data-testid="status">{d.confirm.status.CANCELLED}</p>
      ) : (
        <ol className="mt-2 grid gap-2" aria-label={d.confirm.progress}>
          {STATUS_FLOW.map((s, i) => (
            <li key={s} aria-current={i === idx ? "step" : undefined} className={`flex items-center gap-3 rounded border p-2 ${i < idx ? "border-ok text-ok" : i === idx ? "border-charcoal bg-charcoal font-bold text-white" : "border-line text-muted"}`}>
              <span aria-hidden="true" className="grid size-6 place-items-center rounded-full border text-xs">{i < idx ? "✓" : i + 1}</span>
              <span {...(i === idx ? { "data-testid": "status" } : {})}>{d.confirm.status[s]}</span>
            </li>
          ))}
        </ol>
      )}

      <dl className="card mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
        <dt className="font-semibold">{d.confirm.pet}</dt>
        <dd>{b.pet.name} ({b.pet.species === "dog" ? d.book.dog : d.book.cat}{b.pet.breed ? `, ${b.pet.breed}` : ""})</dd>
        <dt className="font-semibold">{d.book.step2}</dt>
        <dd>{pick(b.service, "name", lang)} ({b.service.durationMin} min)</dd>
        <dt className="font-semibold">{d.book.step3}</dt>
        <dd>{b.groomer.name}</dd>
        <dt className="font-semibold">{d.book.step4}</dt>
        <dd>{when}</dd>
        <dt className="font-semibold">{d.book.total}</dt>
        <dd>{formatPrice(b.priceCents, lang)}</dd>
        <dt className="font-semibold">{d.confirm.ref}</dt>
        <dd className="font-mono text-sm">{b.id.slice(-8).toUpperCase()}</dd>
      </dl>

      {(b.status === "BOOKED" || b.status === "CHECKED_IN") && <CancelButton token={token} labels={d.confirm} />}
      {!cancelled && <p className="mt-2 text-sm text-muted">{d.confirm.cancelNote}</p>}
      <p className="mt-6 text-sm text-muted">{d.confirm.keep} <span className="break-all font-mono">/{lang}/booking/{token}</span></p>
      <p className="mt-1 text-sm text-muted">{d.confirm.emailNote}</p>
    </div>
  );
}
