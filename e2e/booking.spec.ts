import { expect, test } from "@playwright/test";

// Demo workflow: owner creates a customer with two pets, the customer books grooming for one pet,
// staff moves the visit to "ready for pickup", and the history belongs to the right pet only.
function randomOpenDay() {
  for (;;) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + 40 + Math.floor(Math.random() * 250));
    if ([2, 3, 4, 5, 6].includes(d.getUTCDay())) return d.toISOString().slice(0, 10); // open Tue-Sat
  }
}
const stamp = Date.now();
const email = `e2e-${stamp}@example.com`;
const dog = `Fido${stamp}`;
const cat = `Whiskers${stamp}`;

test("customer with two pets: book one, move to ready for pickup, history stays with the right pet", async ({ page, browser }) => {
  // 1. Owner creates the customer with two pets.
  const ctx = await browser.newContext();
  const admin = await ctx.newPage();
  await admin.goto("/en/login");
  await admin.getByLabel("Email").fill("owner@petcare.demo");
  await admin.getByLabel("Password").fill("demo1234");
  await admin.getByRole("button", { name: "Sign in" }).click();
  await expect(admin.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await admin.goto("/en/admin/customers");
  await admin.getByLabel("Owner name").fill("E2E Owner");
  await admin.getByLabel("Email").fill(email);
  await admin.getByLabel("Pet 1 name").fill(dog);
  await admin.getByLabel("Species").first().selectOption("dog");
  await admin.getByLabel("Size").first().selectOption("LARGE");
  await admin.getByLabel("Pet 2 name (optional)").fill(cat);
  await admin.getByLabel("Species").nth(1).selectOption("cat");
  await admin.getByLabel("Size").nth(1).selectOption("SMALL");
  await admin.getByRole("button", { name: "Add customer" }).click();
  await expect(admin.getByRole("heading", { name: "E2E Owner" })).toBeVisible();
  await expect(admin.getByRole("heading", { name: dog })).toBeVisible();
  await expect(admin.getByRole("heading", { name: cat })).toBeVisible();

  // 2. Customer books the dog (dog service, only dog groomers offered).
  await page.goto("/en/book");
  await expect(page.getByLabel("Cat groom")).toHaveCount(0); // cat service hidden for a dog
  await expect(page.getByLabel("Inès Laurent")).toHaveCount(0); // cat-only groomer hidden for a dog
  await page.getByLabel("Pet name").fill(dog);
  await page.getByRole("radio", { name: /^Large/ }).check();
  await page.getByLabel("Dog bath & brush").check();
  await page.getByLabel("Choose a date").fill(randomOpenDay());
  await page.locator(".chip").first().click();
  await page.getByLabel("Your name").fill("E2E Owner");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
  await expect(page.getByTestId("status")).toHaveText("Booked");
  const bookingUrl = page.url();

  // 3. Staff moves the visit step by step to "ready for pickup".
  await admin.goto(`/en/admin/bookings?q=${encodeURIComponent(email)}`);
  for (const [button, status] of [["Move to: Checked in", "Checked in"], ["Move to: Grooming", "Grooming"], ["Move to: Ready for pickup", "Ready for pickup"]]) {
    await admin.getByRole("button", { name: button }).click();
    await expect(admin.getByTestId("row-status")).toHaveText(status);
  }
  await expect(admin.getByRole("button", { name: "Move to: Completed" })).toBeVisible();
  await page.goto(bookingUrl);
  await expect(page.getByTestId("status")).toHaveText("Ready for pickup");

  // 4. History belongs to the dog, not the cat.
  await admin.getByRole("link", { name: dog }).click();
  await expect(admin.getByTestId(`pet-${dog}`)).toContainText("Ready for pickup");
  await expect(admin.getByTestId(`pet-${cat}`)).toContainText("No visits yet.");
  await ctx.close();
});

test("groomer sees only own pages; owner pages redirect; signed-out visitors go to login", async ({ page, browser }) => {
  await page.goto("/en/admin/bookings");
  await expect(page).toHaveURL(/\/en\/login/);
  const ctx = await browser.newContext();
  const g = await ctx.newPage();
  await g.goto("/en/login");
  await g.getByLabel("Email").fill("femke@petcare.demo");
  await g.getByLabel("Password").fill("demo1234");
  await g.getByRole("button", { name: "Sign in" }).click();
  await expect(g.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await g.goto("/en/admin/customers");
  await expect(g).toHaveURL(/forbidden=1/);
  await ctx.close();
  const robots = await page.request.get("/robots.txt");
  expect(await robots.text()).toContain("Disallow: /*/admin");
});

test("pages exist in all three languages", async ({ page }) => {
  for (const [lang, h1] of [["en", "Happy pets. Calm grooming."], ["nl", "Blije dieren. Rustig trimmen."], ["fr", "Animaux heureux. Toilettage serein."]]) {
    await page.goto(`/${lang}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
  }
});
