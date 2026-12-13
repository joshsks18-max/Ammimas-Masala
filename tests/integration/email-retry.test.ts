// Receipt email failure: order stays available, email retried with backoff, alert after max attempts.
import { describe, expect, it, vi } from "vitest";

let failing = true;
const sent: { to: string; subject: string; text: string }[] = [];
vi.mock("@/lib/notify/mailer", () => ({
  sendMail: async (m: { to: string; subject: string; text: string }) => {
    if (failing) throw new Error("SMTP 421 try later");
    sent.push(m);
  },
}));

import { db } from "@/lib/db";
import { MAX_ATTEMPTS, processOutbox } from "@/lib/notify/outbox";
import { findOrderByToken } from "@/lib/orders/lookup";
import { checkout, pay, sendWebhook, GHEE_1KG, setStock } from "./helpers";

describe("receipt email", () => {
  it("retries after failure; tracking link in email; order unaffected", async () => {
    await setStock(GHEE_1KG, 5);
    const r = await checkout([{ variantId: GHEE_1KG, optionIds: [], quantity: 1 }]);
    await sendWebhook((await pay(r.providerOrderId, "success")).paymentId, "payment.captured");
    await new Promise((res) => setTimeout(res, 100));
    await processOutbox(10, r.order.id);
    let n = await db.notification.findFirstOrThrow({ where: { orderId: r.order.id, kind: "RECEIPT" } });
    expect(n.status).toBe("PENDING");
    expect(n.attempts).toBeGreaterThanOrEqual(1);
    expect((await findOrderByToken(r.token))?.status).toBe("PAID"); // order still available

    failing = false;
    await db.notification.update({ where: { id: n.id }, data: { nextAttemptAt: new Date() } });
    await processOutbox(10, r.order.id);
    n = await db.notification.findFirstOrThrow({ where: { id: n.id } });
    expect(n.status).toBe("SENT");
    const mail = sent.find((m) => m.subject.includes(r.orderRef))!;
    expect(mail.text).toContain(`/order/${r.token}`);
  });

  it("raises an alert after the final attempt", async () => {
    failing = true;
    const r = await checkout([{ variantId: GHEE_1KG, optionIds: [], quantity: 1 }]);
    await sendWebhook((await pay(r.providerOrderId, "success")).paymentId, "payment.captured");
    // Payment fires an immediate background send; let that attempt finish so it can't race this one.
    let n = await db.notification.findFirstOrThrow({ where: { orderId: r.order.id, kind: "RECEIPT" } });
    for (let i = 0; i < 50 && n.attempts < 1; i++) {
      await new Promise((res) => setTimeout(res, 20));
      n = await db.notification.findUniqueOrThrow({ where: { id: n.id } });
    }
    await db.notification.update({ where: { id: n.id }, data: { attempts: MAX_ATTEMPTS - 1, nextAttemptAt: new Date() } });
    await processOutbox(10, r.order.id);
    expect((await db.notification.findUniqueOrThrow({ where: { id: n.id } })).status).toBe("FAILED");
    expect(await db.alert.count({ where: { kind: "EMAIL_FAILED", orderId: r.order.id } })).toBe(1);
  });
});
