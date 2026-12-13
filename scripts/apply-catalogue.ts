// npm run catalogue:apply            → add missing products/packs, retire old packs, report price differences
// npm run catalogue:apply -- --prices → also overwrite database prices with data/catalogue.json
// npm run catalogue:apply -- --content → also overwrite names, descriptions and images
import { PrismaClient } from "@prisma/client";
import { applyCatalogue } from "../prisma/catalogue";

const db = new PrismaClient();
const args = new Set(process.argv.slice(2));
applyCatalogue(db, { prices: args.has("--prices"), content: args.has("--content") })
  .then((r) => console.log(r.length ? r.join("\n") : "Catalogue already matches."))
  .finally(() => db.$disconnect());
