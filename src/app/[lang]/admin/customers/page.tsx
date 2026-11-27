import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { createCustomer } from "../actions";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function CustomersAdmin({ params, searchParams }: PageProps<"/[lang]/admin/customers">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang, ["OWNER"]);
  const sp = await searchParams;
  const d = await getDictionary(lang);
  const t = d.admin.customers;
  const customers = await db.customer.findMany({ include: { pets: { orderBy: { name: "asc" } }, _count: { select: { bookings: true } } }, orderBy: { createdAt: "desc" }, take: 200 });

  const petFields = (i: 1 | 2) => (
    <div className="grid gap-3 sm:grid-cols-3">
      <div>
        <label className="label" htmlFor={`pet${i}Name`}>{i === 1 ? t.pet1 : t.pet2}</label>
        <input id={`pet${i}Name`} name={`pet${i}Name`} maxLength={40} required={i === 1} className="field" />
      </div>
      <div>
        <label className="label" htmlFor={`pet${i}Species`}>{t.species}</label>
        <select id={`pet${i}Species`} name={`pet${i}Species`} className="field">
          <option value="dog">{d.book.dog}</option>
          <option value="cat">{d.book.cat}</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`pet${i}Size`}>{t.size}</label>
        <select id={`pet${i}Size`} name={`pet${i}Size`} defaultValue="MEDIUM" className="field">
          <option value="SMALL">{d.book.small}</option>
          <option value="MEDIUM">{d.book.medium}</option>
          <option value="LARGE">{d.book.large}</option>
        </select>
      </div>
    </div>
  );

  return (
    <div>
      <h1 className="text-3xl font-bold">{t.title}</h1>

      <form action={createCustomer.bind(null, lang)} className="card mt-6 grid gap-4">
        <h2 className="text-xl font-bold">{t.addTitle}</h2>
        {sp.error && <p className="err" role="alert">{d.book.errors.generic}</p>}
        <div className="grid gap-3 sm:grid-cols-3">
          <div><label className="label" htmlFor="c-name">{t.ownerName}</label><input id="c-name" name="name" required minLength={2} maxLength={80} className="field" /></div>
          <div><label className="label" htmlFor="c-email">{t.email}</label><input id="c-email" name="email" type="email" required className="field" /></div>
          <div><label className="label" htmlFor="c-phone">{t.phone}</label><input id="c-phone" name="phone" maxLength={30} className="field" /></div>
        </div>
        {petFields(1)}
        {petFields(2)}
        <button className="btn w-fit">{t.add}</button>
      </form>

      {customers.length === 0 ? (
        <p className="mt-6 text-muted">{t.empty}</p>
      ) : (
        <table className="mt-8 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-2">{t.ownerName}</th><th scope="col">{t.email}</th><th scope="col">{t.pets}</th><th scope="col">{t.visits}</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id} className="border-b border-line">
                <td className="py-2"><Link href={`/${lang}/admin/customers/${c.id}`} className="font-semibold underline">{c.name}</Link></td>
                <td>{c.email}</td>
                <td>{c.pets.map((p) => p.name).join(", ") || "–"}</td>
                <td>{c._count.bookings}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
