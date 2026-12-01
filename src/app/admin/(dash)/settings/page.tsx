import { requireAdmin } from "@/lib/auth";
import { q } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { razorpayConfigured } from "@/lib/razorpay";
import { shiprocketConfigured } from "@/lib/shiprocket";
import { POLICIES, SITE } from "@/lib/site";
import { addAdminUser, changePassword, saveSettings } from "../../actions";
import { Card, Flash, PageHead } from "../ui";

const rupees = (p: number | null) => (p == null ? "" : String(p / 100));

function Section({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <form action={saveSettings} className="grid gap-4">
      <input type="hidden" name="section" value={id} />
      {children}
      <button className="btn btn-primary justify-self-start">Save</button>
    </form>
  );
}

function Status({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className="flex items-center gap-2">
      <span className={`h-2.5 w-2.5 rounded-full ${ok ? "bg-coriander" : "bg-chilli"}`} aria-hidden="true" />
      {label}: <strong>{ok ? "connected" : "not connected"}</strong>
    </li>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const admin = await requireAdmin("owner");
  const st = await getSettings();
  const users = await q<{ id: number; email: string; name: string; role: string }>("SELECT id, email, name, role FROM admin_users ORDER BY id");
  return (
    <>
      <PageHead title="Settings & content" />
      <Flash searchParams={searchParams} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Integrations">
          <ul className="grid gap-2 text-sm">
            <Status ok={razorpayConfigured()} label="Razorpay payments" />
            <Status ok={Boolean(process.env.RAZORPAY_WEBHOOK_SECRET)} label="Razorpay webhook" />
            <Status ok={shiprocketConfigured()} label="Shiprocket shipping" />
            <Status ok={Boolean(process.env.NEXT_PUBLIC_GA_ID)} label="Google Analytics 4" />
            <Status ok={Boolean(process.env.NEXT_PUBLIC_META_PIXEL_ID)} label="Meta Pixel" />
            <Status ok={Boolean(process.env.STORE_DATABASE_URL)} label="Production database" />
          </ul>
          <p className="mt-4 text-xs leading-relaxed text-ink-soft">
            Keys are set as environment variables on your host, never in this dashboard. Razorpay webhook URL: <code>{SITE.url}/api/payments/razorpay/webhook</code> (events: payment.captured, order.paid, payment.failed).
          </p>
        </Card>

        <Card title="Offer and announcement">
          <Section id="offer">
            <label className="flex items-center gap-3 text-sm font-semibold">
              <input type="checkbox" name="enabled" defaultChecked={st.offer.enabled} className="h-5 w-5 accent-plum" /> Offer is running
            </label>
            <div className="grid grid-cols-3 gap-3">
              <div className="field"><label htmlFor="eligibleSize">Pack size that qualifies</label><input id="eligibleSize" name="eligibleSize" defaultValue={st.offer.eligibleSize} className="input" /></div>
              <div className="field"><label htmlFor="freeGrams">Free grams per pack</label><input id="freeGrams" name="freeGrams" inputMode="numeric" defaultValue={st.offer.freeGrams} className="input" /></div>
              <div className="field"><label htmlFor="label">Badge text</label><input id="label" name="label" defaultValue={st.offer.label} className="input" /></div>
            </div>
            <div className="field"><label htmlFor="announcement">Announcement bar</label><input id="announcement" name="announcement" defaultValue={st.announcement} className="input" /></div>
          </Section>
        </Card>

        <Card title="Shipping and payment options">
          <Section id="shipping">
            <div className="grid grid-cols-2 gap-3">
              <div className="field"><label htmlFor="flatFee">Shipping charge per order (₹)</label><input id="flatFee" name="flatFee" inputMode="decimal" defaultValue={rupees(st.shipping.flatFeePaise)} className="input" /></div>
              <div className="field"><label htmlFor="freeAbove">Free shipping above (₹, optional)</label><input id="freeAbove" name="freeAbove" inputMode="decimal" defaultValue={rupees(st.shipping.freeAbovePaise)} className="input" /></div>
            </div>
            <div className="field"><label htmlFor="pickupPincode">Pickup PIN code (for delivery checks)</label><input id="pickupPincode" name="pickupPincode" inputMode="numeric" maxLength={6} defaultValue={st.shipping.pickupPincode} className="input w-40" /></div>
            <label className="flex items-center gap-3 text-sm font-semibold">
              <input type="checkbox" name="codEnabled" defaultChecked={st.payments.codEnabled} className="h-5 w-5 accent-plum" /> Offer Cash on Delivery
            </label>
            <div className="field"><label htmlFor="codMax">COD limit per order (₹, optional)</label><input id="codMax" name="codMax" inputMode="decimal" defaultValue={rupees(st.payments.codMaxPaise)} className="input w-40" /></div>
          </Section>
        </Card>

        <Card title="Website content">
          <Section id="site">
            <div className="field"><label htmlFor="aboutIntro">About page introduction</label><textarea id="aboutIntro" name="aboutIntro" rows={3} defaultValue={st.content.aboutIntro} className="input" /></div>
            <div className="field"><label htmlFor="storyBody">Homepage story (blank line between paragraphs)</label><textarea id="storyBody" name="storyBody" rows={5} defaultValue={st.content.storyBody} className="input" /></div>
            <div className="field">
              <label htmlFor="instagramPosts">Instagram posts to show (one link per line, up to 6)</label>
              <textarea id="instagramPosts" name="instagramPosts" rows={4} defaultValue={st.instagramPosts.join("\n")} className="input" placeholder="https://www.instagram.com/p/…" />
            </div>
            <label className="flex items-center gap-3 text-sm font-semibold">
              <input type="checkbox" name="whatsappEnabled" defaultChecked={st.whatsappEnabled} className="h-5 w-5 accent-plum" /> Show WhatsApp button ({SITE.phone} must be on WhatsApp)
            </label>
          </Section>
        </Card>

        <Card title="Food labelling and business details">
          <Section id="compliance">
            <p className="text-xs text-ink-soft">Shown on product pages and in the footer. Enter only details from your actual licences and registrations.</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="field"><label htmlFor="fssai">FSSAI licence / registration no.</label><input id="fssai" name="fssai" defaultValue={st.compliance.fssai} className="input" /></div>
              <div className="field"><label htmlFor="gstin">GSTIN</label><input id="gstin" name="gstin" defaultValue={st.compliance.gstin} className="input" /></div>
            </div>
            <div className="field"><label htmlFor="manufacturer">Manufacturer / packer name</label><input id="manufacturer" name="manufacturer" defaultValue={st.compliance.manufacturer} className="input" /></div>
            <div className="field"><label htmlFor="manufacturerAddress">Manufacturer address</label><textarea id="manufacturerAddress" name="manufacturerAddress" rows={2} defaultValue={st.compliance.manufacturerAddress} className="input" /></div>
            <div className="field"><label htmlFor="customerCareNote">Customer care note (optional)</label><input id="customerCareNote" name="customerCareNote" defaultValue={st.compliance.customerCareNote} className="input" /></div>
          </Section>
        </Card>

        <Card title="Policies" className="xl:col-span-2">
          <Section id="policies">
            <p className="text-xs text-ink-soft">Have these reviewed for your business before going live. Blank policies show a &ldquo;being finalised&rdquo; notice.</p>
            <div className="grid gap-4 lg:grid-cols-2">
              {POLICIES.map((p) => (
                <div key={p.slug} className="field">
                  <label htmlFor={p.slug}>{p.title}</label>
                  <textarea id={p.slug} name={p.slug} rows={8} defaultValue={st.policies[p.slug] ?? ""} className="input" />
                </div>
              ))}
            </div>
          </Section>
        </Card>

        <Card title="Team">
          <ul className="mb-5 grid gap-1 text-sm">
            {users.map((u) => (
              <li key={u.id}>{u.name} ({u.email}), {u.role}{u.id === admin.id ? ", you" : ""}</li>
            ))}
          </ul>
          <form action={addAdminUser} className="grid gap-3 border-t border-mist pt-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="field"><label htmlFor="u-name">Name</label><input id="u-name" name="name" className="input" /></div>
              <div className="field"><label htmlFor="u-email">Email</label><input id="u-email" name="email" type="email" className="input" required /></div>
              <div className="field"><label htmlFor="u-pw">Temporary password</label><input id="u-pw" name="password" type="password" minLength={10} className="input" required /></div>
              <div className="field">
                <label htmlFor="u-role">Role</label>
                <select id="u-role" name="role" className="input"><option value="staff">Staff: orders, products, reviews</option><option value="owner">Owner: everything</option></select>
              </div>
            </div>
            <button className="btn btn-ghost justify-self-start">Add team member</button>
          </form>
        </Card>
        <Card title="Your password">
          <form action={changePassword} className="grid gap-3">
            <div className="field"><label htmlFor="pw-cur">Current password</label><input id="pw-cur" name="current" type="password" autoComplete="current-password" className="input" required /></div>
            <div className="field"><label htmlFor="pw-new">New password (10+ characters)</label><input id="pw-new" name="next" type="password" autoComplete="new-password" minLength={10} className="input" required /></div>
            <button className="btn btn-ghost justify-self-start">Change password</button>
          </form>
        </Card>
      </div>
    </>
  );
}
