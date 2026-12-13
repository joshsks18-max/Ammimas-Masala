import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { nowMs } from "@/lib/clock";
import { requireStaff } from "@/lib/auth/session";
import { getSettings } from "@/lib/catalog";
import { formatISTDate, type WeeklyHours } from "@/lib/hours";
import { ApproveForm, ClosureForm, RemoveClosure, SettingsForm, StaffActiveToggle, StaffResetForm, StaffForm } from "@/components/staff-ui";

export default async function Settings() {
  const user = await requireStaff();
  if (user.role !== "OWNER") notFound(); // page hidden; every action re-checks OWNER on the server too
  const [s, closures, staff, zones] = await Promise.all([
    getSettings(),
    db.closure.findMany({ where: { date: { gte: new Date(nowMs() - 86400000) } }, orderBy: { date: "asc" } }),
    db.staffUser.findMany({ orderBy: { createdAt: "asc" } }),
    db.deliveryZone.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  const wh = s.weeklyHours as WeeklyHours;
  const hours = Object.fromEntries((["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const).map((d) => [d, (wh[d] ?? []).map(([a, b]) => `${a}-${b}`).join(",")]));
  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-semibold">Settings</h1>
      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="mb-3 text-xl font-semibold">Launch approval</h2>
        {s.contentApprovedAt ? <p className="text-leaf">Approved by {s.contentApprovedBy} on {formatISTDate(s.contentApprovedAt)}.</p> : (
          <>
            <p className="mb-3 text-sm">Sample prices, hours, delivery fees, allergen details and policies are showing. In production the shop stays closed to orders until you approve them here.</p>
            <ApproveForm />
          </>
        )}
      </section>
      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="mb-3 text-xl font-semibold">Store</h2>
        <SettingsForm s={{ orderingPaused: s.orderingPaused, pauseMessage: s.pauseMessage ?? "", pickupEnabled: s.pickupEnabled, deliveryEnabled: s.deliveryEnabled, pickupAddress: s.pickupAddress, contactPhone: s.contactPhone, contactEmail: s.contactEmail, hours }} />
      </section>
      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="mb-3 text-xl font-semibold">Closures (holidays)</h2>
        <ul className="mb-3 space-y-1">{closures.map((c) => <li key={c.id}>{formatISTDate(c.date)} — {c.reason} <RemoveClosure id={c.id} /></li>)}</ul>
        <ClosureForm />
      </section>
      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="mb-3 text-xl font-semibold">Delivery zones</h2>
        <table className="w-full text-left text-sm"><thead><tr><th>Zone</th><th>PIN prefixes</th><th>Fee</th><th>Free above</th><th>Days</th></tr></thead>
          <tbody>{zones.map((z) => <tr key={z.id} className="border-t border-line"><td className="py-1">{z.name}</td><td>{z.pincodePrefixes.join(", ")}</td><td>₹{z.feePaise / 100}</td><td>{z.freeAboveSubtotalPaise ? `₹${z.freeAboveSubtotalPaise / 100}` : "—"}</td><td>{z.etaDaysMin}–{z.etaDaysMax}</td></tr>)}</tbody></table>
        <p className="mt-2 text-xs text-muted">Zone changes are made by the developer (prisma/seed.ts or SQL) until a zone editor is added.</p>
      </section>
      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="mb-3 text-xl font-semibold">Team</h2>
        <ul className="mb-4 space-y-1">{staff.map((u) => <li key={u.id}>{u.name} · {u.email} · {u.role} · MFA {u.totpEnabled ? "on" : "pending"} · {u.active ? "active" : "inactive"} {u.id !== user.id && <><StaffActiveToggle id={u.id} active={u.active} /><StaffResetForm id={u.id} name={u.name} /></>}</li>)}</ul>
        <StaffForm />
      </section>
    </div>
  );
}
