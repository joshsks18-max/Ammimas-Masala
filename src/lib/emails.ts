import "server-only";
import { schema } from "@/db";
import { formatINR } from "./money";
import { escapeHtml } from "./alerts";
import { trackingUrl } from "./tracking";
import { statusLabel } from "./order-status";
import { DEFAULT_SETTINGS } from "./settings";

type Order = typeof schema.orders.$inferSelect;
type Item = typeof schema.orderItems.$inferSelect;
const B = DEFAULT_SETTINGS.business;

function shell(title: string, inner: string) {
  return `<!doctype html><html><body style="margin:0;background:#f7efe3;font-family:Arial,Helvetica,sans-serif;color:#2b1a12">
<div style="max-width:560px;margin:0 auto;padding:24px">
<p style="font-family:Georgia,serif;font-size:22px;color:#9c2a1a;margin:0 0 16px">Ammima's Masala</p>
<div style="background:#fffaf2;border-radius:12px;padding:24px;border:1px solid #ead9c2">
<h1 style="font-size:20px;margin:0 0 12px">${escapeHtml(title)}</h1>${inner}</div>
<p style="font-size:12px;color:#6b5546;margin-top:16px">Questions? Call or WhatsApp ${escapeHtml(B.phone)} or reply to ${escapeHtml(B.email)}.</p>
</div></body></html>`;
}

function fulfilmentLine(o: Order) {
  if (o.fulfillment === "PICKUP") return `Pickup: ${o.promisedLabel ?? ""}`;
  const a = o.address!;
  return `Delivery to: ${[a.line1, a.line2, a.landmark, a.city, a.state, a.pincode].filter(Boolean).join(", ")}\n${o.promisedLabel ?? ""}`;
}

export function receiptEmail(o: Order, items: Item[], token: string) {
  const url = trackingUrl(token);
  const lines = items.map((i) => {
    const mods = i.modifiers.length ? ` (${i.modifiers.map((m) => m.label).join(", ")})` : "";
    return { text: `${i.quantity} × ${i.productName} — ${i.variantLabel}${mods}: ${formatINR(i.lineTotalPaise)}`, i, mods };
  });
  const taxLine = o.taxMode === "inclusive" ? `Includes GST: ${formatINR(o.taxPaise)}` : o.taxMode === "exclusive" ? `GST: ${formatINR(o.taxPaise)}` : "";
  const text = [
    `Thank you, ${o.customerName}! Your payment is confirmed and order ${o.ref} has been sent to our kitchen.`, "",
    ...lines.map((l) => l.text), "",
    `Subtotal: ${formatINR(o.subtotalPaise)}`, taxLine,
    `${o.fulfillment === "DELIVERY" ? "Delivery" : "Pickup"}: ${o.deliveryFeePaise ? formatINR(o.deliveryFeePaise) : "Free"}`,
    `Total paid: ${formatINR(o.totalPaise)}`, "", fulfilmentLine(o), "",
    `Track your order (private link — please don't share): ${url}`,
  ].filter((x) => x !== undefined).join("\n");
  const rows = lines.map((l) => `<tr><td style="padding:6px 0">${l.i.quantity} × ${escapeHtml(l.i.productName)} <span style="color:#6b5546">— ${escapeHtml(l.i.variantLabel)}${escapeHtml(l.mods)}</span></td><td style="text-align:right">${formatINR(l.i.lineTotalPaise)}</td></tr>`).join("");
  const html = shell(`Order ${o.ref} confirmed`, `
<p>Thank you, ${escapeHtml(o.customerName)}! Your payment is confirmed and your order has been sent to our kitchen.</p>
<table style="width:100%;border-collapse:collapse;font-size:14px">${rows}
<tr><td style="padding-top:10px;border-top:1px solid #ead9c2">Subtotal</td><td style="text-align:right;padding-top:10px;border-top:1px solid #ead9c2">${formatINR(o.subtotalPaise)}</td></tr>
${taxLine ? `<tr><td style="color:#6b5546">${escapeHtml(taxLine.split(":")[0])}</td><td style="text-align:right;color:#6b5546">${formatINR(o.taxPaise)}</td></tr>` : ""}
<tr><td>${o.fulfillment === "DELIVERY" ? "Delivery" : "Pickup"}</td><td style="text-align:right">${o.deliveryFeePaise ? formatINR(o.deliveryFeePaise) : "Free"}</td></tr>
<tr><td style="font-weight:bold;padding-top:6px">Total paid</td><td style="text-align:right;font-weight:bold;padding-top:6px">${formatINR(o.totalPaise)}</td></tr></table>
<p style="white-space:pre-line;margin-top:16px">${escapeHtml(fulfilmentLine(o))}</p>
<p><a href="${url}" style="display:inline-block;background:#9c2a1a;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none">Track your order</a></p>
<p style="font-size:12px;color:#6b5546">This tracking link is private to you. Please don't share it.</p>`);
  return { subject: `Order ${o.ref} confirmed — Ammima's Masala`, text, html };
}

export function statusEmail(o: Order, status: "READY_FOR_PICKUP" | "OUT_FOR_DELIVERY", token: string) {
  const label = statusLabel(status, o.fulfillment);
  const url = trackingUrl(token);
  const body = status === "READY_FOR_PICKUP" ? "Your order is packed and ready to collect. Please bring your order reference." : "Your order has left our kitchen and is on its way to you.";
  return {
    subject: `${label}: order ${o.ref}`,
    text: `${body}\n\nTrack your order: ${url}`,
    html: shell(label, `<p>${body}</p><p><a href="${url}" style="color:#9c2a1a">Track your order</a></p>`),
  };
}

export function refundEmail(o: Order, amountPaise: number, token: string) {
  const url = trackingUrl(token);
  const body = `We've issued a refund of ${formatINR(amountPaise)} for order ${o.ref} to your original payment method. Banks usually take 5–7 working days to show it. We're sorry for the inconvenience.`;
  return { subject: `Refund for order ${o.ref}`, text: `${body}\n\nDetails: ${url}`, html: shell("Refund issued", `<p>${escapeHtml(body)}</p><p><a href="${url}" style="color:#9c2a1a">View order</a></p>`) };
}
