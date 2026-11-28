import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { saveService } from "../actions";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { pick } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function ServicesAdmin({ params }: PageProps<"/[lang]/admin/services">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang, ["OWNER"]);
  const d = await getDictionary(lang);
  const t = d.admin.services;
  const services = await db.service.findMany({ orderBy: [{ requiredSkill: "asc" }, { priceSmallCents: "asc" }] });
  const eur = (c: number) => (c / 100).toFixed(2);
  return (
    <div>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <ul className="mt-6 grid gap-4">
        {services.map((s) => (
          <li key={s.id} className="card">
            <form action={saveService.bind(null, lang)} className="grid items-end gap-4 sm:grid-cols-[1fr_110px_110px_110px_110px_auto_auto]">
              <input type="hidden" name="id" value={s.id} />
              <div>
                <p className="label">{t.name}</p>
                <p className="py-2">{pick(s, "name", lang)} <span className="text-sm text-muted">({s.requiredSkill === "dog" ? d.book.dog : d.book.cat})</span></p>
              </div>
              <div><label className="label" htmlFor={`dur-${s.id}`}>{t.duration}</label><input id={`dur-${s.id}`} name="durationMin" type="number" min={10} max={480} defaultValue={s.durationMin} className="field" /></div>
              <div><label className="label" htmlFor={`ps-${s.id}`}>{t.priceSmall}</label><input id={`ps-${s.id}`} name="small" type="number" min={0} step="0.01" defaultValue={eur(s.priceSmallCents)} className="field" /></div>
              <div><label className="label" htmlFor={`pm-${s.id}`}>{t.priceMedium}</label><input id={`pm-${s.id}`} name="medium" type="number" min={0} step="0.01" defaultValue={eur(s.priceMediumCents)} className="field" /></div>
              <div><label className="label" htmlFor={`pl-${s.id}`}>{t.priceLarge}</label><input id={`pl-${s.id}`} name="large" type="number" min={0} step="0.01" defaultValue={eur(s.priceLargeCents)} className="field" /></div>
              <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" name="active" defaultChecked={s.active} className="size-5" /> {t.active}</label>
              <button className="btn">{t.save}</button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
