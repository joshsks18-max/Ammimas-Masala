# Staff guide — Ammima's Masala

Everything happens at **your-domain.in/staff** on your phone. Add it to your home screen
(Chrome menu → *Add to Home screen*) so it opens like an app.

## Signing in

1. Enter your email and password.
2. Enter the 6-digit code from your authenticator app (Google Authenticator, Microsoft Authenticator,
   or the password manager you use). The **first time**, you'll scan a QR code to set this up.
3. You stay signed in for up to 12 hours, or 2 hours if you don't use it. Five wrong passwords lock the
   account for 15 minutes.

Lost your phone or password? Ask the owner: *Settings → Team → Reset password & MFA* gives you a
temporary password and you set up two-step verification again. If the **owner** is locked out, the
developer runs `npm run staff:create -- --email … --reset`.

## Who can do what

| | Kitchen staff | Owner |
| --- | :---: | :---: |
| See and accept orders, set ETA, move orders along, message customers | ✓ | ✓ |
| Mark a pack size sold out / back in stock, set stock counts | ✓ | ✓ |
| Pause and resume online ordering | ✓ | ✓ |
| Change prices, cancel & refund an order | | ✓ |
| Edit hours, closures, pickup address, contacts; add, deactivate or reset staff | | ✓ |
| Approve content for launch | | ✓ |

## The orders board (Orders)

New paid orders appear at the top, oldest first. **Only paid orders appear** — if a customer's payment
is still pending or failed, it never shows here, so you never pack something that wasn't paid for.

For each order:

1. **Accept order** — set the estimate:
   - *Pickup*: the time the customer can collect.
   - *Delivery*: the date you expect the parcel to arrive.
   You can add a short message. The customer sees it on their tracking page and gets an email.
2. **Mark as: Packing** when you start packing.
3. **Mark as: Ready for pickup** (pickup orders), or **Mark as: Out for delivery** (delivery orders) —
   for delivery, type the courier name and tracking number so the customer can follow the parcel.
4. **Mark as: Completed** when it has been collected or delivered.

Things to know:

- The status **never moves on its own**. Customers only see what you mark.
- If two people tap the same button at once, only the first one counts; the other sees a message.
- Running late? Use **Update estimate** and add a message — the customer is emailed.
- *Send an update to the customer* sends a message without changing the status.
- A red **Customer message waiting** label means the customer wrote in from their tracking page
  ("late or not right"). Open the order, reply by phone/WhatsApp/email, then tap **Mark handled**.
- An order waiting 30 minutes without being accepted (during opening hours) sends an alert to the owner.

## Products & stock

- **Mark sold out** on a pack size stops new orders for it immediately. Customers who already have it in
  their cart are told before paying and can't be charged for it.
- **Stock count** (optional): set how many jars you have. Each paid order takes one off; at 0 it shows
  as sold out automatically. Leave it blank for items you can always make (dry masalas).
- **Save price** (owner only): prices include GST. Orders already placed keep the price they were
  bought at.

## Pausing orders

**Pause online ordering** (top of *Settings*) stops new checkouts right away — use it when you're
overwhelmed, travelling, or out of an ingredient. Type a short message customers will see
(e.g. "Back on Monday"). Paid orders already placed stay on the board. Tap **Resume** to reopen.

For planned holidays, the owner adds a **closure** date in *Settings* instead.

## Cancelling and refunds (owner)

Open the order → **Cancel order & refund in full** → type a reason the customer will see. The refund is
started in Razorpay right away; banks usually take 5–7 working days to return it. If the refund fails,
an alert appears and the system keeps retrying.

## Alerts

The **Alerts** tab shows anything that needs a person: a payment that couldn't be matched, a refund that
failed, an email that couldn't be sent, or a paid order no one accepted. Each alert says what happened.
Fix it, then tap **Mark resolved**.

## Before going live (owner, once)

*Settings → Launch approval*: check prices, hours, delivery fees, pickup address, allergens and the
policy pages. When everything is correct, type `APPROVE`. Until you do, the live site does not take
orders.
