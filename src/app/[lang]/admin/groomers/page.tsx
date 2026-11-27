import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { addTimeOff, removeTimeOff, saveHours } from "../actions";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const hhmm = (m: number | null | undefined) => (m == null ? "" : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);

export default async function GroomersAdmin({ params }: PageProps<"/[lang]/admin/groomers">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang, ["OWNER"]);
  const d = await getDictionary(lang);
  const t = d.admin.groomers;
  const groomers = await db.groomer.findMany({ include: { hours: true, timeOff: { orderBy: { startsAt: "asc" } } }, orderBy: { name: "asc" } });
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <div>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      {groomers.map((b) => (
        <article key={b.id} className="card mt-6">
          <h2 className="text-xl font-bold">{b.name}</h2>
          <form action={saveHours.bind(null, lang)} className="mt-3 overflow-x-auto">
            <input type="hidden" name="groomerId" value={b.id} />
            <table className="w-full min-w-[640px] text-sm">
              <caption className="sr-only">{t.hours}</caption>
              <thead>
                <tr className="text-left">
                  <th scope="col" className="py-1">{t.day}</th><th scope="col">{t.start}</th><th scope="col">{t.end}</th><th scope="col">{t.break}</th><th scope="col">{t.off}</th>
                </tr>
              </thead>
              <tbody>
                {order.map((wd) => {
                  const h = b.hours.find((x) => x.weekday === wd);
                  return (
                    <tr key={wd}>
                      <th scope="row" className="py-1 text-left font-normal">{d.days[wd]}</th>
                      <td><input aria-label={`${d.days[wd]} ${t.start}`} name={`start${wd}`} type="time" defaultValue={hhmm(h?.startMin)} className="field !min-h-[36px] max-w-[120px]" /></td>
                      <td><input aria-label={`${d.days[wd]} ${t.end}`} name={`end${wd}`} type="time" defaultValue={hhmm(h?.endMin)} className="field !min-h-[36px] max-w-[120px]" /></td>
                      <td className="flex gap-1">
                        <input aria-label={`${d.days[wd]} ${t.break}`} name={`bs${wd}`} type="time" defaultValue={hhmm(h?.breakStart)} className="field !min-h-[36px] max-w-[110px]" />
                        <input aria-label={`${d.days[wd]} ${t.break}`} name={`be${wd}`} type="time" defaultValue={hhmm(h?.breakEnd)} className="field !min-h-[36px] max-w-[110px]" />
                      </td>
                      <td><input aria-label={`${d.days[wd]} ${t.off}`} type="checkbox" name={`off${wd}`} defaultChecked={!h} className="size-5" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <button className="btn mt-3">{t.save}</button>
          </form>

          <h3 className="mt-6 text-lg font-bold">{t.timeOff}</h3>
          <ul className="mt-2 grid gap-1">
            {b.timeOff.map((o) => (
              <li key={o.id} className="flex items-center gap-3 text-sm">
                {o.startsAt.toISOString().slice(0, 10)} → {o.endsAt.toISOString().slice(0, 10)} {o.reason && `(${o.reason})`}
                <form action={removeTimeOff.bind(null, lang, o.id)}><button className="btn btn-ghost !min-h-[32px] !px-2">×</button></form>
              </li>
            ))}
          </ul>
          <form action={addTimeOff.bind(null, lang)} className="mt-3 flex flex-wrap items-end gap-3">
            <input type="hidden" name="groomerId" value={b.id} />
            <div><label className="label" htmlFor={`from-${b.id}`}>{t.from}</label><input id={`from-${b.id}`} name="from" type="date" required className="field" /></div>
            <div><label className="label" htmlFor={`to-${b.id}`}>{t.to}</label><input id={`to-${b.id}`} name="to" type="date" required className="field" /></div>
            <div><label className="label" htmlFor={`reason-${b.id}`}>{t.reason}</label><input id={`reason-${b.id}`} name="reason" maxLength={120} className="field" /></div>
            <button className="btn btn-ghost">{t.add}</button>
          </form>
        </article>
      ))}
    </div>
  );
}
