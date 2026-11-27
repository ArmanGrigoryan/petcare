# PROJECT_STATUS – 04 PetCare

**Status:** complete except the limitations below.

## Links
- Repo: https://github.com/ArmanGrigoryan/petcare (branch `main`)
- Live demo: https://petcare-ebon-chi.vercel.app (Vercel Hobby + Neon free Postgres, eu-central-1)
- Demo logins (fake): `owner@petcare.demo` (owner), `femke@petcare.demo` (groomer), password `demo1234`

## Architecture
Built on the 02 BeautyDesk foundation (timed slots, skills, exclusion constraint) with: `Pet` model (unique per owner + name), `Service.requiredSkill` = species, price per size, grooming status workflow (`src/lib/workflow.ts`), per-visit grooming notes, owner pages for customers/pets with visit history.

## Verified (actually run)
- `npx vitest run`: 25 passed (slot logic, workflow rules, species skills for dog/cat services, cat groomer rejected for a dog service, dog rejected for a cat service, server size pricing 9500/3500 ignoring client price, overlap rejection, simultaneous-request race, history stays with the correct pet, cancel reopens, workflow incl. skip rejected and no cancel once grooming started).
- Playwright e2e locally: 3 passed (owner creates customer with two pets, customer books the dog with only dog services/groomers shown, staff moves visit to ready for pickup, customer page follows, history on the dog and "No visits yet" on the cat; groomer blocked from owner pages; signed-out redirect; EN/NL/FR homepages).
- Playwright e2e against the production URL: 3 passed.
- `npm run build`, `npx tsc --noEmit`, `npx eslint src prisma e2e` clean; `node scripts/check-i18n.mjs` ok.

## Known limitations
- No customer accounts: owners are identified by email + private booking link, so "prior visits for authenticated customers" is only visible to staff.
- No emails/payments (simulated). No gallery page. Calendar is a list view (day/week), not a visual grid. One pet per booking.
- Accessibility audit / Lighthouse not run; layouts not screenshot-reviewed.
- Demo and production share one Neon database; `npx prisma db seed` resets it. E2E runs leave `e2e-*@example.com` customers/pets behind.

## Next action
Project 05 (BloomShop).
