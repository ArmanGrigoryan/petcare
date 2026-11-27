import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../../dictionaries";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { formatPrice, pick } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function CustomerDetail({ params }: PageProps<"/[lang]/admin/customers/[id]">) {
  const { lang, id } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang, ["OWNER"]);
  const d = await getDictionary(lang);
  const t = d.admin.customers;
  const customer = await db.customer.findUnique({
    where: { id },
    include: { pets: { orderBy: { name: "asc" }, include: { bookings: { orderBy: { startsAt: "desc" }, include: { service: true, groomer: true } } } } },
  });
  if (!customer) notFound();
  return (
    <div>
      <Link href={`/${lang}/admin/customers`} className="underline">← {t.back}</Link>
      <h1 className="mt-3 text-3xl font-bold">{customer.name}</h1>
      <p className="text-muted">{customer.email}{customer.phone ? ` · ${customer.phone}` : ""}</p>
      <div className="mt-6 grid gap-6">
        {customer.pets.map((p) => (
          <section key={p.id} className="card" aria-labelledby={`pet-${p.id}`} data-testid={`pet-${p.name}`}>
            <h2 id={`pet-${p.id}`} className="text-2xl font-bold">{p.name}</h2>
            <p className="text-sm text-muted">
              {p.species === "dog" ? d.book.dog : d.book.cat} · {p.size === "SMALL" ? d.book.small : p.size === "MEDIUM" ? d.book.medium : d.book.large}
              {p.breed ? ` · ${p.breed}` : ""}{p.ageRange ? ` · ${d.book[p.ageRange as "young" | "adult" | "senior"]}` : ""}
            </p>
            {p.temperament && <p className="mt-1 text-sm"><strong>{t.temperament}:</strong> {p.temperament}</p>}
            <h3 className="mt-4 font-bold">{t.history}</h3>
            {p.bookings.length === 0 ? (
              <p className="text-muted">{t.noHistory}</p>
            ) : (
              <ul className="mt-2 grid gap-2">
                {p.bookings.map((b) => (
                  <li key={b.id} className="rounded border border-line bg-white p-2 text-sm">
                    <span className="font-mono">{b.startsAt.toISOString().slice(0, 10)}</span> · {pick(b.service, "name", lang)} · {b.groomer.name} · {formatPrice(b.priceCents, lang)} · <strong>{d.confirm.status[b.status]}</strong>
                    {b.groomingNotes && <p className="mt-1 text-muted">{b.groomingNotes}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
