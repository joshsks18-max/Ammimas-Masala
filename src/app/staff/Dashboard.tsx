"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatINR } from "@/lib/money";
import { nextStatus, statusLabel, type OrderStatus, type Fulfillment } from "@/lib/order-status";
import { announce } from "@/components/Announcer";

type Order = {
  id: string; ref: string; status: OrderStatus; statusLabel: string; fulfillment: Fulfillment;
  customerName: string; customerPhone: string; address: { line1: string; line2?: string; landmark?: string; city: string; state: string; pincode: string } | null;
  notes: string | null; promisedAt: string | null; promisedLabel: string | null; estimatedAt: string | null; paidAt: string | null; totalPaise: number;
  items: { name: string; variant: string; modifiers: string[]; quantity: number }[];
  issues: { at: string; message: string }[]; timeline: { at: string; message: string; actor: string }[];
};
type Alert = { id: number; kind: string; severity: string; message: string; createdAt: string };
type Role = "OWNER" | "KITCHEN";

const fmt = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));
const NEW: OrderStatus[] = ["PAID"];
const ACTIVE: OrderStatus[] = ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"];

async function api(path: string, body?: object) {
  const res = await fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401) { window.location.assign("/staff/login"); }
  return { ok: res.ok, status: res.status, json };
}

export function Dashboard({ user }: { user: { name: string; role: Role } }) {
  const [tab, setTab] = useState<"new" | "active" | "done" | "menu" | "settings">("new");
  const [orders, setOrders] = useState<Order[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const known = useRef<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    const r = await api("/api/staff/orders");
    if (!r.ok) { setMsg({ kind: "error", text: r.json.error ?? "Couldn't load orders." }); return; }
    const list: Order[] = r.json.orders;
    const fresh = list.filter((o) => o.status === "PAID" && !known.current.has(o.id));
    if (known.current.size && fresh.length) announce(`${fresh.length} new paid ${fresh.length === 1 ? "order" : "orders"}`);
    list.forEach((o) => known.current.add(o.id));
    setOrders(list); setAlerts(r.json.alerts); setLastSync(new Date());
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser-only state / fetches on mount
  useEffect(() => { refresh(); const id = setInterval(refresh, 15_000); return () => clearInterval(id); }, [refresh]);
  const newCount = orders.filter((o) => NEW.includes(o.status)).length;
  useEffect(() => { document.title = `${newCount ? `(${newCount}) ` : ""}Kitchen dashboard | Ammima's Masala`; }, [newCount]);

  async function act(o: Order, body: object, okText: string) {
    setMsg(null);
    const r = await api(`/api/staff/orders/${o.id}`, body);
    setMsg(r.ok ? { kind: "ok", text: okText } : { kind: "error", text: r.json.error ?? "That didn't work." });
    announce(r.ok ? okText : r.json.error ?? "Action failed");
    await refresh();
  }

  const lists = {
    new: orders.filter((o) => NEW.includes(o.status)),
    active: orders.filter((o) => ACTIVE.includes(o.status)),
    done: orders.filter((o) => !NEW.includes(o.status) && !ACTIVE.includes(o.status)),
  };

  return (
    <div className="container">
      <div className="staff-top">
        <h1 style={{ fontSize: "1.4rem", margin: 0, marginRight: "auto" }}>Kitchen dashboard</h1>
        <span className="small muted">{user.name} · {user.role === "OWNER" ? "Owner" : "Kitchen"}{lastSync ? ` · updated ${lastSync.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : ""}</span>
        <button className="btn btn-secondary" onClick={refresh}>Refresh</button>
        <button className="btn btn-ghost" onClick={async () => { await api("/api/staff/auth", { action: "logout" }); window.location.assign("/staff/login"); }}>Sign out</button>
      </div>

      {alerts.length > 0 && (
        <section className="alert-bar" aria-label="Alerts">
          {alerts.map((a) => (
            <div key={a.id} className={`alert ${a.severity === "critical" ? "alert-error" : "alert-warn"}`} role="alert" style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
              <span><strong>{a.severity === "critical" ? "Urgent: " : ""}</strong>{a.message} <span className="small">({fmt(a.createdAt)})</span></span>
              <button className="btn btn-secondary" onClick={async () => { await api("/api/staff/admin", { action: "alert-resolve", id: a.id }); refresh(); }}>Dismiss</button>
            </div>
          ))}
        </section>
      )}
      {msg && <p className={`alert alert-${msg.kind}`} role={msg.kind === "error" ? "alert" : "status"}>{msg.text}</p>}

      <div className="tabs" role="tablist" aria-label="Dashboard sections">
        {([["new", `New (${lists.new.length})`], ["active", `In progress (${lists.active.length})`], ["done", "Done"], ["menu", "Menu & sold out"], ...(user.role === "OWNER" ? [["settings", "Owner settings"]] : [])] as [typeof tab, string][]).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} aria-controls={`panel-${k}`} id={`tab-${k}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {(tab === "new" || tab === "active" || tab === "done") && (
          lists[tab].length ? lists[tab].map((o) => <OrderCard key={o.id} o={o} role={user.role} act={act} />)
            : <p className="panel muted">{tab === "new" ? "No new orders. New paid orders appear here automatically." : "Nothing here yet."}</p>
        )}
        {tab === "menu" && <MenuPanel role={user.role} />}
        {tab === "settings" && user.role === "OWNER" && <SettingsPanel />}
      </div>
    </div>
  );
}

function OrderCard({ o, role, act }: { o: Order; role: Role; act: (o: Order, body: object, ok: string) => Promise<void> }) {
  const [eta, setEta] = useState("");
  const [note, setNote] = useState("");
  const next = nextStatus(o.status, o.fulfillment);
  const cls = o.status === "PAID" ? "new" : ACTIVE.includes(o.status) ? "active" : "done";
  const nextLabel: Partial<Record<OrderStatus, string>> = { ACCEPTED: "Accept order", PREPARING: "Start preparing", READY_FOR_PICKUP: "Mark ready for pickup", OUT_FOR_DELIVERY: "Mark out for delivery", COMPLETED: o.fulfillment === "PICKUP" ? "Mark collected" : "Mark delivered" };
  return (
    <article className={`order-card ${cls}`} aria-labelledby={`o-${o.id}`}>
      <header>
        <span><span className="order-ref" id={`o-${o.id}`}>{o.ref}</span> <span className={`badge${o.fulfillment === "PICKUP" ? "" : " badge-sample"}`}>{o.fulfillment === "PICKUP" ? "Pickup" : "Delivery"}</span></span>
        <strong>{o.statusLabel}</strong>
      </header>
      <dl className="kv" style={{ marginTop: 8 }}>
        <dt>Promised</dt><dd><strong>{o.promisedLabel ?? "—"}</strong></dd>
        {o.estimatedAt && <><dt>Estimate</dt><dd>{fmt(o.estimatedAt)}</dd></>}
        <dt>Paid</dt><dd>{o.paidAt ? fmt(o.paidAt) : "—"} · {formatINR(o.totalPaise)}</dd>
        <dt>Customer</dt><dd>{o.customerName} · <a href={`tel:+91${o.customerPhone}`}>{o.customerPhone}</a></dd>
        {o.address && <><dt>Address</dt><dd>{[o.address.line1, o.address.line2, o.address.landmark, o.address.city, o.address.state, o.address.pincode].filter(Boolean).join(", ")}</dd></>}
      </dl>
      <ul className="order-items">
        {o.items.map((i, k) => <li key={k}><strong>{i.quantity} × {i.name}</strong> — {i.variant}{i.modifiers.length > 0 && <span className="mods">+ {i.modifiers.join(", ")}</span>}</li>)}
      </ul>
      {o.notes && <p className="alert alert-warn" style={{ margin: "8px 0" }}><strong>Customer note:</strong> {o.notes}</p>}
      {o.issues.map((i, k) => <p key={k} className="alert alert-error" style={{ margin: "8px 0" }}><strong>Customer reported:</strong> {i.message} <span className="small">({fmt(i.at)})</span></p>)}

      {next && (
        <div className="order-actions">
          <button className="btn btn-primary" onClick={() => act(o, { action: "advance", from: o.status }, `${o.ref}: ${statusLabel(next, o.fulfillment)}`)}>{nextLabel[next]}</button>
        </div>
      )}
      {(o.status === "PAID" || ACTIVE.includes(o.status)) && (
        <details style={{ marginTop: 10 }}>
          <summary style={{ cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center" }}>Update estimate or message customer</summary>
          <form onSubmit={(e) => { e.preventDefault(); if (eta) act(o, { action: "eta", estimatedAt: new Date(eta + ":00+05:30").toISOString(), note: note || undefined }, "Estimate updated"); else if (note) act(o, { action: "note", message: note }, "Message sent to customer's tracking page"); setNote(""); }}>
            <div className="row-2">
              <div className="field"><label htmlFor={`eta-${o.id}`}>New estimated {o.fulfillment === "PICKUP" ? "ready" : "dispatch"} time (IST)</label><input id={`eta-${o.id}`} type="datetime-local" className="input" value={eta} onChange={(e) => setEta(e.target.value)} /></div>
              <div className="field"><label htmlFor={`note-${o.id}`}>Message (shown on tracking page)</label><input id={`note-${o.id}`} className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></div>
            </div>
            <button className="btn btn-secondary" type="submit">Save update</button>
          </form>
        </details>
      )}
      {role === "OWNER" && ["PAID", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP"].includes(o.status) && (
        <button className="btn btn-ghost" style={{ marginTop: 6 }} onClick={() => {
          const reason = window.prompt(`Cancel ${o.ref} and refund ${formatINR(o.totalPaise)} in full? Enter a reason for the customer:`);
          if (reason && reason.trim().length >= 3) act(o, { action: "cancel", reason: reason.trim() }, `${o.ref} cancelled and refunded`);
        }}>Cancel &amp; refund (owner)</button>
      )}
      <details style={{ marginTop: 6 }}>
        <summary style={{ cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center" }} className="small muted">History</summary>
        <ul className="small" style={{ paddingLeft: 18 }}>{o.timeline.map((t, k) => <li key={k}>{fmt(t.at)} — {t.message} <span className="muted">({t.actor})</span></li>)}</ul>
      </details>
    </article>
  );
}

type MenuProduct = { id: number; name: string; isAvailable: boolean; variants: { id: number; label: string; pricePaise: number; stock: number | null; isAvailable: boolean }[] };

function MenuPanel({ role }: { role: Role }) {
  const [products, setProducts] = useState<MenuProduct[]>([]);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => { const r = await api("/api/staff/catalog"); if (r.ok) setProducts(r.json.products); }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser-only state / fetches on mount
  useEffect(() => { load(); }, [load]);
  const post = async (body: object, text: string) => {
    const r = await api("/api/staff/catalog", body);
    setMsg(r.ok ? text : r.json.error ?? "Failed"); announce(r.ok ? text : "Failed"); load();
  };
  return (
    <div className="panel">
      <p className="muted small" style={{ marginTop: 0 }}>Sold-out changes apply immediately to the menu, carts and checkout.{role === "OWNER" ? " Prices and stock counts are owner-only." : ""}</p>
      {msg && <p role="status" className="alert alert-ok">{msg}</p>}
      {products.map((p) => (
        <div key={p.id} role="group" aria-labelledby={`mp-${p.id}`} style={{ borderBottom: "1px solid var(--line)", padding: "10px 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <strong id={`mp-${p.id}`}>{p.name}</strong>
            <button className={`btn ${p.isAvailable ? "btn-secondary" : "btn-primary"}`} onClick={() => post({ action: "product-availability", productId: p.id, available: !p.isAvailable }, `${p.name} ${p.isAvailable ? "marked sold out" : "back on sale"}`)}>
              {p.isAvailable ? "Mark whole item sold out" : "Put back on sale"}
            </button>
          </div>
          <table className="simple" style={{ marginTop: 6 }}>
            <thead><tr><th>Size</th><th>Price</th><th>Stock</th><th>Available</th></tr></thead>
            <tbody>
              {p.variants.map((v) => (
                <tr key={v.id}>
                  <td>{v.label}</td>
                  <td>{role === "OWNER" ? <EditNum label={`Price for ${p.name} ${v.label} in rupees`} value={v.pricePaise / 100} onSave={(n) => post({ action: "variant-price", variantId: v.id, pricePaise: Math.round((n ?? 0) * 100) }, "Price updated")} /> : formatINR(v.pricePaise)}</td>
                  <td>{role === "OWNER" ? <EditNum label={`Stock for ${p.name} ${v.label}`} value={v.stock} allowNull onSave={(n) => post({ action: "variant-stock", variantId: v.id, stock: n }, "Stock updated")} /> : v.stock ?? "Untracked"}</td>
                  <td><label style={{ display: "inline-flex", gap: 6, alignItems: "center", minHeight: 44 }}><input type="checkbox" checked={v.isAvailable} style={{ width: 22, height: 22 }} onChange={() => post({ action: "variant-availability", variantId: v.id, available: !v.isAvailable }, `${p.name} ${v.label} ${v.isAvailable ? "sold out" : "available"}`)} />{v.isAvailable ? "Yes" : "Sold out"}</label></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

function EditNum({ value, onSave, label, allowNull }: { value: number | null; onSave: (n: number | null) => void; label: string; allowNull?: boolean }) {
  const [v, setV] = useState(value === null ? "" : String(value));
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser-only state / fetches on mount
  useEffect(() => setV(value === null ? "" : String(value)), [value]);
  return (
    <form style={{ display: "flex", gap: 4 }} onSubmit={(e) => { e.preventDefault(); if (v === "" && allowNull) onSave(null); else if (!isNaN(Number(v))) onSave(Number(v)); }}>
      <input aria-label={label} className="input" style={{ width: 90, minHeight: 40 }} inputMode="decimal" value={v} placeholder={allowNull ? "∞" : ""} onChange={(e) => setV(e.target.value)} />
      <button className="btn btn-ghost" type="submit" aria-label={`Save ${label}`}>Save</button>
    </form>
  );
}

type AdminData = { settings: { orderingPaused: boolean; pausedMessage: string; approvals: Record<string, boolean> }; closures: { id: number; day: string; reason: string; blockAllOrders: boolean }[]; staff: { id: number; email: string; name: string; role: Role; active: boolean; mfaEnabled: boolean }[] };

function SettingsPanel() {
  const [d, setD] = useState<AdminData | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [closure, setClosure] = useState({ day: "", reason: "", blockAllOrders: false });
  const [newStaff, setNewStaff] = useState({ email: "", name: "", role: "KITCHEN" as Role, password: "" });
  const load = useCallback(async () => { const r = await api("/api/staff/admin"); if (r.ok) setD(r.json); }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser-only state / fetches on mount
  useEffect(() => { load(); }, [load]);
  const post = async (body: object, text: string) => {
    const r = await api("/api/staff/admin", body);
    setMsg(r.ok ? { kind: "ok", text } : { kind: "error", text: r.json.error ?? "Failed" }); load();
  };
  if (!d) return <p role="status">Loading…</p>;
  return (
    <div style={{ display: "grid", gap: 16 }}>
      {msg && <p className={`alert alert-${msg.kind}`} role={msg.kind === "error" ? "alert" : "status"}>{msg.text}</p>}
      <section className="panel">
        <h2>Online ordering</h2>
        <p>{d.settings.orderingPaused ? "Ordering is PAUSED — customers can browse but not pay." : "Ordering is open."}</p>
        <button className={`btn ${d.settings.orderingPaused ? "btn-primary" : "btn-secondary"}`} onClick={() => post({ action: "pause", paused: !d.settings.orderingPaused }, d.settings.orderingPaused ? "Ordering resumed" : "Ordering paused")}>
          {d.settings.orderingPaused ? "Resume ordering" : "Pause all ordering"}
        </button>
      </section>
      <section className="panel">
        <h2>Closures &amp; holidays</h2>
        <ul>{d.closures.map((c) => <li key={c.id}>{c.day} — {c.reason} {c.blockAllOrders ? "(no orders)" : "(pickup closed, delivery orders accepted)"} <button className="btn btn-ghost" onClick={() => post({ action: "closure-remove", id: c.id }, "Closure removed")}>Remove</button></li>)}</ul>
        <form onSubmit={(e) => { e.preventDefault(); post({ action: "closure-add", ...closure }, "Closure added"); }} className="row-2">
          <div className="field"><label htmlFor="cday">Date</label><input id="cday" type="date" className="input" required value={closure.day} onChange={(e) => setClosure({ ...closure, day: e.target.value })} /></div>
          <div className="field"><label htmlFor="creason">Reason</label><input id="creason" className="input" required value={closure.reason} onChange={(e) => setClosure({ ...closure, reason: e.target.value })} /></div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 44 }}><input type="checkbox" checked={closure.blockAllOrders} onChange={(e) => setClosure({ ...closure, blockAllOrders: e.target.checked })} /> Stop all online orders that day</label>
          <button className="btn btn-secondary" type="submit">Add closure</button>
        </form>
      </section>
      <section className="panel">
        <h2>Staff accounts</h2>
        <table className="simple"><thead><tr><th>Name</th><th>Role</th><th>2FA</th><th>Actions</th></tr></thead><tbody>
          {d.staff.map((s) => (
            <tr key={s.id}><td>{s.name}<br /><span className="small muted">{s.email}</span></td><td>{s.role}</td><td>{s.mfaEnabled ? "On" : "Not set up"}</td>
              <td><button className="btn btn-ghost" onClick={() => post({ action: "staff-active", id: s.id, active: !s.active }, "Updated")}>{s.active ? "Deactivate" : "Reactivate"}</button>
                <button className="btn btn-ghost" onClick={() => post({ action: "staff-reset-mfa", id: s.id }, "2FA reset — they'll set it up at next sign-in")}>Reset 2FA</button></td></tr>
          ))}
        </tbody></table>
        <form onSubmit={(e) => { e.preventDefault(); post({ action: "staff-add", ...newStaff }, "Staff member added"); setNewStaff({ email: "", name: "", role: "KITCHEN", password: "" }); }} style={{ marginTop: 12 }}>
          <h3>Add staff member</h3>
          <div className="row-2">
            <div className="field"><label htmlFor="sname">Name</label><input id="sname" className="input" required value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="semail">Email</label><input id="semail" type="email" className="input" required value={newStaff.email} onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })} /></div>
            <div className="field"><label htmlFor="srole">Role</label><select id="srole" className="input" value={newStaff.role} onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value as Role })}><option value="KITCHEN">Kitchen</option><option value="OWNER">Owner</option></select></div>
            <div className="field"><label htmlFor="spw">Temporary password (12+ characters)</label><input id="spw" type="password" className="input" minLength={12} required autoComplete="new-password" value={newStaff.password} onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })} /></div>
          </div>
          <button className="btn btn-secondary" type="submit">Add</button>
        </form>
      </section>
      <section className="panel">
        <h2>Launch approvals</h2>
        <p className="small muted">Sample content stays in staging until each item is approved (edit via settings JSON — see staff guide).</p>
        <ul>{Object.entries(d.settings.approvals).map(([k, v]) => <li key={k}>{k}: {v ? "✅ approved" : "⏳ awaiting approval"}</li>)}</ul>
      </section>
    </div>
  );
}
