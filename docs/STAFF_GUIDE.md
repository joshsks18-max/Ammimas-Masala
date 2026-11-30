# Kitchen dashboard — staff guide

Open **https://YOUR_DOMAIN/staff** on your phone. Add it to your home screen for one-tap access.

## Signing in
1. Enter your email and password.
2. **First time:** install Google Authenticator or Microsoft Authenticator, scan the QR code, and type the 6-digit code. **Every time after:** type the current code from the app.
3. Lost your phone? Ask the owner to press **Reset 2FA** next to your name; you'll set it up again at your next sign-in.
4. You're signed out after 2 hours without activity. Never share your password or codes.

## Handling orders
The board refreshes every 15 seconds; the browser tab shows **(2)** when new paid orders are waiting.

| Tab | What's in it |
|---|---|
| **New** | Paid orders not yet accepted. Only **paid** orders ever appear — unpaid checkouts never reach you. |
| **In progress** | Accepted, preparing, ready / out for delivery |
| **Done** | Collected, delivered, cancelled, refunded (last 7 days) |

Each card shows the order reference (e.g. **AM-7K3QX9**), **Pickup** or **Delivery**, the promised time, every item with its size and add-ons (glass jar, gift wrap), the customer's note, phone number and address.

Press the big button to move the order forward one step:

**Accept order → Start preparing → Mark ready for pickup** (pickup) / **Mark out for delivery** (courier) **→ Mark collected / delivered**

Each press is shown instantly on the customer's tracking page with the time. "Ready for pickup" and "Out for delivery" also email the customer. Please **accept new orders within 20 minutes** — otherwise the owner gets an alert.

**Running late or need to tell the customer something?** Open *Update estimate or message customer*, set a new time and/or a short message, and press **Save update**. It appears on their tracking page.

**Customer reported a problem?** It shows in red on the card and as an alert at the top. Call them using the number on the card.

## Sold out
**Menu & sold out** tab:
- **Mark whole item sold out** hides it from new orders immediately (it shows "Sold out" on the website). Customers who already have it in their cart are told and can keep the rest of their order.
- Untick **Available** for a single size (e.g. just the 1 kg pack).
- **Put back on sale** when restocked.

## Owner-only
Kitchen accounts cannot see or do these:
- **Cancel & refund** an order (full refund to the customer's original payment method).
- **Owner settings:** pause all online ordering, add holiday closures, add/deactivate staff, reset 2FA.
- Change prices and stock counts (in the Menu tab).
- Locked out completely? Run `STAFF_PASSWORD='new-strong-password' npm run staff -- set-password you@domain` from a trusted computer, or ask your developer.

## Alerts at the top of the dashboard
- **Urgent: paid order not accepted** — accept it now or call the customer.
- **Could not send email** — phone the customer to confirm their order.
- **Refund failed / payment mismatch** — check the Razorpay dashboard, then dismiss.
Press **Dismiss** once handled.
