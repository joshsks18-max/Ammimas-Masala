import { db } from "../db";
import { sha256 } from "../tokens";

/** The tracking token is the only key to a customer's order. Only its hash is queryable. */
export function findOrderByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return Promise.resolve(null);
  return db.order.findUnique({
    where: { trackingTokenHash: sha256(token) },
    include: {
      items: true,
      events: { where: { visibleToCustomer: true }, orderBy: { createdAt: "asc" } },
      payments: { orderBy: { createdAt: "desc" } },
    },
  });
}
