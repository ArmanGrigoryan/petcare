"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { loadSlots, submitBooking } from "./actions";

type Dict = {
  step1: string; step2: string; step3: string; step4: string; step5: string; species: string; dog: string; cat: string; petName: string; size: string;
  small: string; medium: string; large: string; smallHint: string; mediumHint: string; largeHint: string; breed: string; age: string; young: string; adult: string;
  senior: string; ageNone: string; temperament: string; anyGroomer: string; pickDate: string; pickTime: string; noSlots: string; loading: string; name: string;
  email: string; phone: string; submit: string; submitting: string; privacy: string; with: string; total: string;
  errors: { name: string; email: string; pet: string; slot: string; past: string; generic: string; choose: string };
};
type Service = { id: string; slug: string; name: string; durationMin: number; species: string; prices: { SMALL: number; MEDIUM: number; LARGE: number }; priceLabels: { SMALL: string; MEDIUM: string; LARGE: string } };
type Groomer = { id: string; slug: string; name: string; skills: string[] };
type Slots = { groomerId: string; name: string; slots: number[] }[];
type Size = "SMALL" | "MEDIUM" | "LARGE";

const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const today = () => new Date().toISOString().slice(0, 10);

export function BookingForm({ lang, dict, services, groomers, initialService, initialGroomer }: {
  lang: "en" | "nl" | "fr"; dict: Dict; services: Service[]; groomers: Groomer[]; initialService?: string; initialGroomer?: string;
}) {
  const router = useRouter();
  const startService = services.find((s) => s.slug === initialService);
  const [species, setSpecies] = useState<"dog" | "cat">((startService?.species as "dog" | "cat") ?? "dog");
  const [petName, setPetName] = useState("");
  const [size, setSize] = useState<Size>("MEDIUM");
  const [breed, setBreed] = useState("");
  const [ageRange, setAgeRange] = useState<"" | "young" | "adult" | "senior">("");
  const [temperament, setTemperament] = useState("");
  const [pickedServiceId, setServiceId] = useState(startService?.id ?? "");
  const [pickedGroomerId, setGroomerId] = useState(groomers.find((g) => g.slug === initialGroomer)?.id ?? "any");
  const [date, setDate] = useState(today());
  const [slots, setSlots] = useState<Slots | null>(null);
  const [choice, setChoice] = useState<{ groomerId: string; startMin: number } | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<keyof Dict["errors"] | null>(null);
  const [pending, start] = useTransition();

  // Only services for this species, and only groomers who work with this species, are offered.
  const speciesServices = services.filter((s) => s.species === species);
  const serviceId = speciesServices.some((s) => s.id === pickedServiceId) ? pickedServiceId : (speciesServices[0]?.id ?? "");
  const qualified = groomers.filter((g) => g.skills.includes(species));
  const groomerId = pickedGroomerId === "any" || qualified.some((g) => g.id === pickedGroomerId) ? pickedGroomerId : "any";
  const service = services.find((s) => s.id === serviceId);

  useEffect(() => {
    if (!serviceId) return;
    let cancelled = false;
    // Intentional: reset the list while the new day/groomer/service loads.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSlots(null);
    setChoice(null);
    loadSlots(serviceId, date, groomerId).then((r) => !cancelled && setSlots(r));
    return () => { cancelled = true; };
  }, [serviceId, date, groomerId]);

  // With "any groomer", show each start time once and assign the first free qualified groomer.
  const times: { startMin: number; groomerId: string }[] = [];
  for (const g of slots ?? []) for (const t of g.slots) if (!times.some((x) => x.startMin === t)) times.push({ startMin: t, groomerId: g.groomerId });
  times.sort((a, b) => a.startMin - b.startMin);
  const chosenGroomer = groomers.find((g) => g.id === choice?.groomerId);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (petName.trim().length < 1) return setError("pet");
    if (!choice) return setError("choose");
    if (name.trim().length < 2) return setError("name");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("email");
    start(async () => {
      const res = await submitBooking({
        serviceId, groomerId: choice.groomerId, date, startMin: choice.startMin, name, email, phone: phone || undefined,
        petName: petName.trim(), species, size, breed: breed || undefined, ageRange: ageRange || undefined, temperament: temperament || undefined, locale: lang,
      });
      if (res.ok) router.push(`/${lang}/booking/${res.token}`);
      else {
        setError(res.error);
        if (res.error === "slot") loadSlots(serviceId, date, groomerId).then(setSlots);
      }
    });
  }

  const radio = "flex cursor-pointer items-center gap-3 rounded border border-line bg-white p-3 has-[:checked]:border-charcoal has-[:checked]:ring-2 has-[:checked]:ring-brass";
  const sizes: [Size, string, string][] = [["SMALL", dict.small, dict.smallHint], ["MEDIUM", dict.medium, dict.mediumHint], ["LARGE", dict.large, dict.largeHint]];
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-8">
      <fieldset className="card">
        <legend className="px-1 text-lg font-bold">1. {dict.step1}</legend>
        <p className="label mt-2">{dict.species}</p>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={dict.species}>
          {(["dog", "cat"] as const).map((sp) => (
            <label key={sp} className={radio}>
              <input type="radio" name="species" className="size-5" checked={species === sp} onChange={() => setSpecies(sp)} />
              <span className="font-semibold">{sp === "dog" ? dict.dog : dict.cat}</span>
            </label>
          ))}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="petName">{dict.petName}</label>
            <input id="petName" className="field" maxLength={40} value={petName} onChange={(e) => setPetName(e.target.value)} aria-invalid={error === "pet"} />
            {error === "pet" && <p className="err" role="alert">{dict.errors.pet}</p>}
          </div>
          <div>
            <label className="label" htmlFor="breed">{dict.breed}</label>
            <input id="breed" className="field" maxLength={60} value={breed} onChange={(e) => setBreed(e.target.value)} />
          </div>
        </div>
        <p className="label mt-4">{dict.size}</p>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={dict.size}>
          {sizes.map(([k, label, hint]) => (
            <label key={k} className={radio}>
              <input type="radio" name="size" className="size-5" checked={size === k} onChange={() => setSize(k)} />
              <span><span className="font-semibold">{label}</span> <span className="text-sm text-muted">({hint})</span></span>
            </label>
          ))}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="age">{dict.age}</label>
            <select id="age" className="field" value={ageRange} onChange={(e) => setAgeRange(e.target.value as typeof ageRange)}>
              <option value="">{dict.ageNone}</option>
              <option value="young">{dict.young}</option>
              <option value="adult">{dict.adult}</option>
              <option value="senior">{dict.senior}</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="temperament">{dict.temperament}</label>
            <textarea id="temperament" className="field" rows={2} maxLength={200} value={temperament} onChange={(e) => setTemperament(e.target.value)} />
          </div>
        </div>
      </fieldset>

      <fieldset className="card">
        <legend className="px-1 text-lg font-bold">2. {dict.step2}</legend>
        <div className="mt-2 grid gap-2" role="radiogroup">
          {speciesServices.map((s) => (
            <label key={s.id} className={radio}>
              <input type="radio" name="service" className="size-5" checked={serviceId === s.id} onChange={() => setServiceId(s.id)} />
              <span className="flex-1 font-semibold">{s.name}</span>
              <span className="text-sm text-muted">{s.durationMin} min · {s.priceLabels[size]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="card">
        <legend className="px-1 text-lg font-bold">3. {dict.step3}</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2" role="radiogroup">
          {[{ id: "any", name: dict.anyGroomer }, ...qualified].map((g) => (
            <label key={g.id} className={radio}>
              <input type="radio" name="groomer" className="size-5" checked={groomerId === g.id} onChange={() => setGroomerId(g.id)} />
              <span className="font-semibold">{g.name}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="card">
        <legend className="px-1 text-lg font-bold">4. {dict.step4}</legend>
        <label className="label mt-2" htmlFor="date">{dict.pickDate}</label>
        <input id="date" type="date" className="field max-w-xs" min={today()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <p className="label mt-4">{dict.pickTime}</p>
        <div aria-live="polite">
          {slots === null ? (
            <p className="text-muted">{dict.loading}</p>
          ) : times.length === 0 ? (
            <p className="text-muted">{dict.noSlots}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {times.map((t) => (
                <button type="button" key={t.startMin} className="chip" aria-pressed={choice?.startMin === t.startMin} onClick={() => setChoice({ groomerId: t.groomerId, startMin: t.startMin })}>
                  {fmt(t.startMin)}
                </button>
              ))}
            </div>
          )}
        </div>
      </fieldset>

      <fieldset className="card">
        <legend className="px-1 text-lg font-bold">5. {dict.step5}</legend>
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="name">{dict.name}</label>
            <input id="name" className="field" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={error === "name"} />
            {error === "name" && <p className="err" role="alert">{dict.errors.name}</p>}
          </div>
          <div>
            <label className="label" htmlFor="email">{dict.email}</label>
            <input id="email" type="email" className="field" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={error === "email"} />
            {error === "email" && <p className="err" role="alert">{dict.errors.email}</p>}
          </div>
          <div>
            <label className="label" htmlFor="phone">{dict.phone}</label>
            <input id="phone" type="tel" className="field" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>
        <p className="mt-3 text-sm text-muted">{dict.privacy}</p>
      </fieldset>

      {service && choice && (
        <p className="card font-semibold" aria-live="polite">
          {petName || "…"} · {service.name} · {dict.with} {chosenGroomer?.name} · {date} {fmt(choice.startMin)} · {dict.total}: {service.priceLabels[size]}
        </p>
      )}
      {error && !["name", "email", "pet"].includes(error) && <p className="err text-base" role="alert">{dict.errors[error]}</p>}
      <button type="submit" className="btn w-full sm:w-auto" disabled={pending}>{pending ? dict.submitting : dict.submit}</button>
    </form>
  );
}
