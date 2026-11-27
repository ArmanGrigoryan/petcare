import "dotenv/config";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL }) });

const services = [
  { slug: "dog-bath-brush", requiredSkill: "dog", durationMin: 60, priceSmallCents: 3500, priceMediumCents: 4800, priceLargeCents: 6500, nameEn: "Dog bath & brush", nameNl: "Hond baden & borstelen", nameFr: "Bain et brossage chien",
    descEn: "Bath, blow-dry, brushing and ear check.", descNl: "Baden, föhnen, borstelen en oorcontrole.", descFr: "Bain, séchage, brossage et contrôle des oreilles." },
  { slug: "dog-full-groom", requiredSkill: "dog", durationMin: 120, priceSmallCents: 5500, priceMediumCents: 7500, priceLargeCents: 9500, nameEn: "Dog full groom", nameNl: "Hond volledig trimmen", nameFr: "Toilettage complet chien",
    descEn: "Bath, haircut or trim, nails and ears (guidance price).", descNl: "Baden, knippen of trimmen, nagels en oren (richtprijs).", descFr: "Bain, coupe ou taille, griffes et oreilles (prix indicatif)." },
  { slug: "cat-groom", requiredSkill: "cat", durationMin: 60, priceSmallCents: 4500, priceMediumCents: 5500, priceLargeCents: 6500, nameEn: "Cat groom", nameNl: "Kat verzorgen", nameFr: "Toilettage chat",
    descEn: "Gentle brushing, coat care and nail trim.", descNl: "Zacht borstelen, vachtverzorging en nagels knippen.", descFr: "Brossage doux, soin du pelage et coupe des griffes." },
  { slug: "nail-trim", requiredSkill: "dog", durationMin: 30, priceSmallCents: 1500, priceMediumCents: 1500, priceLargeCents: 2000, nameEn: "Dog nail trim", nameNl: "Hond nagels knippen", nameFr: "Coupe des griffes chien",
    descEn: "Quick nail trim and paw check.", descNl: "Snel nagels knippen en pootcontrole.", descFr: "Coupe rapide des griffes et contrôle des pattes." },
];

const groomers = [
  { slug: "femke", name: "Femke Aerts", skills: ["dog", "cat"], bioEn: "Calm with nervous pets; dogs and cats (demo profile).", bioNl: "Rustig met angstige dieren; honden en katten (demoprofiel).", bioFr: "Calme avec les animaux anxieux ; chiens et chats (profil de démonstration)." },
  { slug: "bram", name: "Bram Goossens", skills: ["dog"], bioEn: "Large breeds and full grooms (demo profile).", bioNl: "Grote rassen en volledige trimbeurten (demoprofiel).", bioFr: "Grandes races et toilettages complets (profil de démonstration)." },
  { slug: "ines", name: "Inès Laurent", skills: ["cat"], bioEn: "Cat specialist (demo profile).", bioNl: "Kattenspecialiste (demoprofiel).", bioFr: "Spécialiste des chats (profil de démonstration)." },
];

type Size = "SMALL" | "MEDIUM" | "LARGE";
const owners: { name: string; pets: { name: string; species: string; breed: string; size: Size; ageRange: string; temperament?: string }[] }[] = [
  { name: "Katrien Declercq", pets: [{ name: "Max", species: "dog", breed: "Labrador", size: "LARGE", ageRange: "adult" }, { name: "Luna", species: "cat", breed: "European shorthair", size: "SMALL", ageRange: "senior", temperament: "Shy, prefers a quiet room" }] },
  { name: "Mehdi Bouzid", pets: [{ name: "Coco", species: "dog", breed: "Cavalier King Charles", size: "SMALL", ageRange: "young" }] },
  { name: "Elise Vandenberghe", pets: [{ name: "Bella", species: "dog", breed: "Border collie", size: "MEDIUM", ageRange: "adult" }, { name: "Milo", species: "cat", breed: "Maine coon", size: "MEDIUM", ageRange: "adult" }] },
  { name: "Jonas Verhoeven", pets: [{ name: "Rex", species: "dog", breed: "German shepherd", size: "LARGE", ageRange: "senior", temperament: "Nervous around dryers" }] },
];

async function main() {
  await db.activityLog.deleteMany();
  await db.booking.deleteMany();
  await db.pet.deleteMany();
  await db.customer.deleteMany();
  await db.timeOff.deleteMany();
  await db.workingHours.deleteMany();
  await db.groomer.deleteMany();
  await db.service.deleteMany();
  await db.user.deleteMany();

  const hash = await bcrypt.hash("demo1234", 10);
  await db.user.create({ data: { email: "owner@petcare.demo", name: "Demo Owner", passwordHash: hash, role: "OWNER" } });
  const femkeUser = await db.user.create({ data: { email: "femke@petcare.demo", name: "Femke Aerts", passwordHash: hash, role: "GROOMER" } });

  const sv: Awaited<ReturnType<typeof db.service.create>>[] = [];
  for (const s of services) sv.push(await db.service.create({ data: s }));
  const gr: Awaited<ReturnType<typeof db.groomer.create>>[] = [];
  for (const g of groomers) {
    const row = await db.groomer.create({ data: { ...g, userId: g.slug === "femke" ? femkeUser.id : null } });
    gr.push(row);
    for (const weekday of [2, 3, 4, 5, 6]) await db.workingHours.create({ data: { groomerId: row.id, weekday, startMin: 540, endMin: 1020, breakStart: 750, breakEnd: 810 } });
  }

  const pets: Awaited<ReturnType<typeof db.pet.create>>[] = [];
  for (const [i, o] of owners.entries()) {
    const c = await db.customer.create({ data: { name: o.name, email: `demo.owner${i + 1}@example.com` } });
    for (const p of o.pets) pets.push(await db.pet.create({ data: { customerId: c.id, ...p } }));
  }

  // Demo history so the dashboard and pet histories are not empty.
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  let n = 0;
  for (let back = 1; back <= 28; back++) {
    const day = new Date(today.getTime() - back * 86_400_000);
    if (![2, 3, 4, 5, 6].includes(day.getUTCDay())) continue;
    const pet = pets[(n + back) % pets.length];
    const options = sv.filter((s) => s.requiredSkill === pet.species);
    const service = options[n % options.length];
    const groomer = gr.find((g) => g.skills.includes(service.requiredSkill))!;
    const startsAt = new Date(day.getTime() + (570 + (n % 4) * 60) * 60_000);
    const price = pet.size === "SMALL" ? service.priceSmallCents : pet.size === "MEDIUM" ? service.priceMediumCents : service.priceLargeCents;
    await db.booking.create({ data: {
      token: randomBytes(18).toString("base64url"), serviceId: service.id, groomerId: groomer.id, customerId: pet.customerId, petId: pet.id,
      startsAt, endsAt: new Date(startsAt.getTime() + service.durationMin * 60_000), priceCents: price,
      status: n % 9 === 0 ? "CANCELLED" : "COMPLETED", cancelledAt: n % 9 === 0 ? startsAt : null,
      groomingNotes: n % 9 === 0 ? null : ["Coat in good shape", "Matting behind the ears, handled gently", "Calm and cooperative", "Needed extra drying time"][n % 4],
    } });
    n++;
  }
  console.log(`Seeded: ${sv.length} services, ${gr.length} groomers, ${owners.length} customers, ${pets.length} pets, ${n} past visits. Logins: owner@petcare.demo / femke@petcare.demo, password demo1234`);
}

main().finally(() => db.$disconnect());
