# PetCare – pet grooming booking demo

A demo pet grooming website with online booking, pet profiles and a staff workflow. **Fictional business, demo data only.**
Languages: English (default), Dutch, French (`/en`, `/nl`, `/fr`).

## What it does
- **Customer:** add a pet (dog or cat, name, size, optional breed/age/temperament note), choose a service (price depends on pet size), a groomer or "any available", a date and a free time. Only services for the pet's species and **only groomers who work with that species** are offered, in the UI and on the server. A private link shows live status (booked -> checked in -> grooming -> ready for pickup -> completed) and allows cancelling until grooming starts.
- **Multiple pets per owner:** the same email + pet name is the same pet, so each pet keeps its own visit history. (No customer accounts: the demo identifies owners by email and private booking links.)
- **Staff admin (`/en/admin`):** dashboard (pets today with status, upcoming, revenue from demo data, repeat-visit rate, service mix), day/week calendar, appointments with search and the strict status workflow plus grooming notes, services with price per size (owner), groomers' hours/breaks/time off (owner), customers and pets (owner: create a customer with two pets, open a pet's visit history), activity log (owner). Groomers only see and change their own appointments.
- **No double booking:** availability is re-checked on the server and a PostgreSQL exclusion constraint (`booking_no_overlap`) makes overlapping bookings for one groomer impossible, even under simultaneous requests.

## Stack
Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · PostgreSQL + Prisma 7 · Auth.js (credentials) · Zod · Vitest · Playwright

## Setup
```bash
npm install
cp .env.example .env        # fill DATABASE_URL, DIRECT_URL, AUTH_SECRET
npx prisma migrate deploy   # create tables
npx prisma db seed          # demo data (this also RESETS the database)
npm run dev
```
Local PostgreSQL option: `docker run -e POSTGRES_PASSWORD=pw -p 5432:5432 postgres:16`, then use `postgresql://postgres:pw@localhost:5432/postgres` for both URLs.

Demo logins (fake accounts, password `demo1234`): `owner@petcare.demo` (owner), `femke@petcare.demo` (groomer).
**Reset the demo:** `npm run db:seed` wipes everything and recreates the demo data.

## Tests
```bash
npm test                    # unit + integration tests (integration tests use the database in .env)
npm run build && npx playwright test   # end-to-end workflow (BASE_URL=... to test a deployment)
node scripts/check-i18n.mjs # EN/NL/FR dictionaries have identical keys
```

## Deployment (free tier)
Vercel (Hobby) + Neon (free Postgres). Set `DATABASE_URL` (pooled), `DIRECT_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`, `NEXT_PUBLIC_SITE_URL` in the Vercel project settings, then deploy.

## SEO and privacy notes
Unique titles/descriptions, canonical + hreflang, Open Graph, `sitemap.xml`, `robots.txt`, Schema.org JSON-LD (`LocalBusiness`, `ItemList` of `Service` with `AggregateOffer`); no invented address, rating or phone. Admin, login, booking-token and lookup pages are `noindex`, disallowed in robots and excluded from the sitemap. Technical SEO does not guarantee rankings.
Collected data is minimal: owner name, email, optional phone, pet name/species/size and optional breed, age range and a short temperament note. No payment or health records. The privacy page is a placeholder to replace before real use.

## Simulated / simplified
- No emails, no payments. Prices are guidance by pet size.
- Groomer photos are generated initials. No gallery page.
