// Catalogue (from data/catalogue.json, the confirmed 500 g / 1 kg retail prices) + SAMPLE settings.
// Hours, delivery fees, stock and allergen states are placeholders the owner must approve
// (see docs/STATUS.md). Free shipping is disabled everywhere until a threshold is approved. Re-runnable.
import { PrismaClient } from "@prisma/client";
import { applyCatalogue } from "./catalogue";
import { hashPassword } from "../src/lib/auth/password";

const db = new PrismaClient();
const rs = (n: number) => n * 100; // rupees → paise

async function main() {
  // Products, packs and prices come from data/catalogue.json. Existing edits are kept unless SEED_OVERWRITE=1.
  const overwrite = process.env.SEED_OVERWRITE === "1";
  for (const line of await applyCatalogue(db, { prices: overwrite, content: overwrite })) console.log(line);

  const hours = { mon: [["10:00", "19:00"]], tue: [["10:00", "19:00"]], wed: [["10:00", "19:00"]], thu: [["10:00", "19:00"]], fri: [["10:00", "19:00"]], sat: [["10:00", "17:00"]], sun: [] };
  await db.storeSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      pickupAddress: "Ammima's Kitchen, Chennai, Tamil Nadu (full street address to be supplied by the owner)",
      pickupMapUrl: null,
      weeklyHours: hours,
      contactPhone: "+91 98437 57270",
      contactWhatsapp: "919843757270",
      contactEmail: "joshvaxavier19@gmail.com",
    },
  });

  const zones = [
    { name: "Chennai", pincodePrefixes: ["600", "601", "602", "603"], feePaise: rs(40), freeAboveSubtotalPaise: null, etaDaysMin: 1, etaDaysMax: 2, sortOrder: 1 },
    { name: "Tamil Nadu & Puducherry", pincodePrefixes: ["60", "61", "62", "63", "64"], feePaise: rs(60), freeAboveSubtotalPaise: null, etaDaysMin: 2, etaDaysMax: 4, sortOrder: 2 },
    { name: "Rest of India", pincodePrefixes: ["*"], feePaise: rs(80), freeAboveSubtotalPaise: null, etaDaysMin: 3, etaDaysMax: 7, sortOrder: 3 },
    { name: "Remote areas (NE, Andaman & Nicobar, Lakshadweep, Ladakh)", pincodePrefixes: ["78", "79", "737", "744", "6825", "194"], feePaise: rs(150), freeAboveSubtotalPaise: null, etaDaysMin: 6, etaDaysMax: 10, sortOrder: 4 },
  ];
  if ((await db.deliveryZone.count()) === 0) await db.deliveryZone.createMany({ data: zones });
  // Free shipping stays off until the owner approves a threshold.
  await db.deliveryZone.updateMany({ where: { freeAboveSubtotalPaise: { not: null } }, data: { freeAboveSubtotalPaise: null } });

  if (process.env.APP_ENV !== "production") {
    for (const [email, name, role, pw] of [
      ["owner@ammima.test", "Owner (dev)", "OWNER", "dev-owner-password-1"],
      ["kitchen@ammima.test", "Kitchen staff (dev)", "STAFF", "dev-kitchen-password-1"],
    ] as const) {
      const exists = await db.staffUser.findUnique({ where: { email } });
      if (!exists) await db.staffUser.create({ data: { email, name, role, passwordHash: await hashPassword(pw) } });
    }
    console.log("Dev staff: owner@ammima.test / dev-owner-password-1, kitchen@ammima.test / dev-kitchen-password-1 (MFA enrolment on first sign-in)");
  }
  console.log("Seed complete.");
}

main().finally(() => db.$disconnect());
