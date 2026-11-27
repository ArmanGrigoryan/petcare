import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "./dictionaries";
import { alternates, siteUrl } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const d = await getDictionary(lang);
  return {
    title: d.meta.homeTitle,
    description: d.meta.homeDesc,
    alternates: alternates(lang),
    openGraph: { title: d.meta.homeTitle, description: d.meta.homeDesc, url: `/${lang}`, locale: lang },
    twitter: { title: d.meta.homeTitle, description: d.meta.homeDesc },
  };
}

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const d = await getDictionary(lang);

  // Structured data only states what the demo actually contains. No address, rating or phone is invented.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: "PetCare Demo Grooming",
    description: d.meta.homeDesc,
    url: `${siteUrl}/${lang}`,
    inLanguage: lang,
    openingHoursSpecification: [
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], opens: "09:00", closes: "17:00" },
    ],
    hasOfferCatalog: { "@type": "OfferCatalog", name: d.services.title, url: `${siteUrl}/${lang}/services` },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <section className="bg-charcoal text-[#f3f6ee]">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
          <div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-[#f7c873]">{d.home.eyebrow}</p>
            <h1 className="text-4xl font-bold leading-tight md:text-6xl">{d.home.title}</h1>
            <p className="mt-5 max-w-lg text-lg text-[#cfe0cf]">{d.home.lead}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={`/${lang}/book`} className="btn !bg-[#f7c873] !border-[#f7c873] !text-[#1b1613]">
                {d.home.cta}
              </Link>
              <Link href={`/${lang}/services`} className="btn btn-ghost !text-[#f3f6ee] !border-[#f3f6ee]">
                {d.home.seeServices}
              </Link>
            </div>
          </div>
          <div aria-hidden="true" className="relative mx-auto aspect-[4/5] w-full max-w-sm">
            <svg viewBox="0 0 320 400" className="h-full w-full">
              <rect width="320" height="400" rx="8" fill="#2b4c37" />
              <g fill="#f7c873">
                <ellipse cx="160" cy="250" rx="62" ry="52" />
                <ellipse cx="86" cy="170" rx="22" ry="30" transform="rotate(-20 86 170)" />
                <ellipse cx="134" cy="128" rx="22" ry="32" transform="rotate(-6 134 128)" />
                <ellipse cx="186" cy="128" rx="22" ry="32" transform="rotate(6 186 128)" />
                <ellipse cx="234" cy="170" rx="22" ry="30" transform="rotate(20 234 170)" />
              </g>
              <rect x="40" y="350" width="240" height="8" rx="4" fill="#f7c873" />
            </svg>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-4 py-14 md:grid-cols-3" aria-label="Why PetCare">
        {[
          [d.home.why1, d.home.why1d],
          [d.home.why2, d.home.why2d],
          [d.home.why3, d.home.why3d],
        ].map(([t, text]) => (
          <div key={t} className="card">
            <h2 className="text-xl font-bold">{t}</h2>
            <p className="mt-2 text-muted">{text}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-4 md:grid-cols-2">
        <div className="card">
          <h2 className="text-xl font-bold">{d.home.hoursTitle}</h2>
          <p className="mt-2">{d.home.hours}</p>
          <p>{d.home.closed}</p>
        </div>
        <div className="card">
          <h2 className="text-xl font-bold">{d.home.locationTitle}</h2>
          <p className="mt-2 text-muted">{d.home.location}</p>
        </div>
      </section>
    </>
  );
}
