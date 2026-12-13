/** Points Prisma at a separate Postgres schema (DB_SCHEMA) so a preview never touches other data in the same database. */
export function withSchema(url: string | undefined, schema: string | undefined): string | undefined {
  if (!url || !schema) return url;
  const u = new URL(url);
  u.searchParams.set("schema", schema);
  return u.toString();
}
