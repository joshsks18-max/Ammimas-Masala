import { PrismaClient } from "@prisma/client";
import { withSchema } from "./db-url";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// Prisma uses parameterised queries for every call; raw SQL in this codebase
// only uses tagged templates ($queryRaw`...`), which are parameterised too.
export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasourceUrl: withSchema(process.env.DATABASE_URL, process.env.DB_SCHEMA),
    log: process.env.PRISMA_LOG === "1" ? ["query", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
