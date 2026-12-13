"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { OrderStatus } from "@prisma/client";
import * as A from "@/lib/staff-actions";

type R = A.ActionResult;

function useRun() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();
  const run = (fn: () => Promise<R>) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? (r.message ? { ok: true, text: r.message } : null) : { ok: false, text: r.error });
      router.refresh();
    });
  const Msg = () => (msg ? <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-leaf" : "text-chilli"}`}>{msg.text}</p> : null);
  return { pending, run, Msg };
}

/** Polls for new orders. Never changes order state — just refreshes the view. */
export function AutoRefresh({ seconds = 15, newCount }: { seconds?: number; newCount: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  useEffect(() => {
    document.title = newCount ? `(${newCount}) New orders · Ammima's Kitchen` : "Orders · Ammima's Kitchen";
  }, [newCount]);
  return null;
}


export function AcceptForm({ orderId, suggested }: { orderId: string; suggested: string }) {
  const { pending, run, Msg } = useRun();
  const [when, setWhen] = useState(suggested);
  const [note, setNote] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => A.acceptOrder(orderId, when, note)); }} className="space-y-2">
      <label className="label" htmlFor={`eta-${orderId}`}>Promise ready / delivered by (IST)</label>
      <input id={`eta-${orderId}`} type="datetime-local" className="field" value={when} onChange={(e) => setWhen(e.target.value)} required />
      <label className="label" htmlFor={`an-${orderId}`}>Message to customer <span className="font-normal text-muted">(optional)</span></label>
      <input id={`an-${orderId}`} className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
      <button className="btn btn-primary w-full" disabled={pending} data-testid="accept-order">{pending ? "Accepting…" : "Accept order"}</button>
      <Msg />
    </form>
  );
}

export function AdvanceForm({ orderId, status, nextLabel, isDeliveryDispatch }: { orderId: string; status: OrderStatus; nextLabel: string; isDeliveryDispatch: boolean }) {
  const { pending, run, Msg } = useRun();
  const [note, setNote] = useState("");
  const [courier, setCourier] = useState("");
  const [tracking, setTracking] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => A.advanceOrder(orderId, status, note, courier, tracking)); }} className="space-y-2">
      {isDeliveryDispatch && (
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label" htmlFor={`c-${orderId}`}>Courier</label><input id={`c-${orderId}`} className="field" value={courier} onChange={(e) => setCourier(e.target.value)} placeholder="e.g. DTDC" /></div>
          <div><label className="label" htmlFor={`t-${orderId}`}>Tracking no.</label><input id={`t-${orderId}`} className="field" value={tracking} onChange={(e) => setTracking(e.target.value)} /></div>
        </div>
      )}
      <label className="label" htmlFor={`n-${orderId}`}>Message to customer <span className="font-normal text-muted">(optional)</span></label>
      <input id={`n-${orderId}`} className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
      <button className="btn btn-primary w-full" disabled={pending} data-testid="advance-order">{pending ? "Updating…" : `Mark as: ${nextLabel}`}</button>
      <Msg />
    </form>
  );
}

export function EtaForm({ orderId, current }: { orderId: string; current: string }) {
  const { pending, run, Msg } = useRun();
  const [when, setWhen] = useState(current);
  const [note, setNote] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => A.updateEta(orderId, when, note)); }} className="space-y-2">
      <label className="label" htmlFor="eta-upd">New estimate (IST)</label>
      <input id="eta-upd" type="datetime-local" className="field" value={when} onChange={(e) => setWhen(e.target.value)} />
      <input aria-label="Reason (optional)" placeholder="Reason (optional)" className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
      <button className="btn btn-secondary w-full" disabled={pending}>Update estimate</button>
      <Msg />
    </form>
  );
}

export function NoteForm({ orderId }: { orderId: string }) {
  const { pending, run, Msg } = useRun();
  const [note, setNote] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await A.addCustomerNote(orderId, note); if (r.ok) setNote(""); return r; }); }} className="space-y-2">
      <label className="label" htmlFor="cnote">Send an update to the customer</label>
      <textarea id="cnote" className="field" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
      <button className="btn btn-secondary w-full" disabled={pending}>Send update</button>
      <Msg />
    </form>
  );
}

export function CancelForm({ orderId }: { orderId: string }) {
  const { pending, run, Msg } = useRun();
  const [reason, setReason] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => A.cancelAndRefund(orderId, reason)); }} className="space-y-2">
      <label className="label" htmlFor="cr">Reason shown to customer</label>
      <input id="cr" className="field" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} maxLength={300} />
      <button className="btn w-full border-2 border-chilli text-chilli" disabled={pending} data-testid="cancel-refund">Cancel order &amp; refund in full</button>
      <Msg />
    </form>
  );
}

export function HandledButton({ id }: { id: string }) {
  const { pending, run, Msg } = useRun();
  return (<><button className="text-sm font-semibold underline" disabled={pending} onClick={() => run(() => A.markContactHandled(id))}>Mark handled</button><Msg /></>);
}

export function VariantRow({ v }: { v: { id: string; label: string; soldOut: boolean; stockQty: number | null; pricePaise: number }; isOwner: boolean }) {
  const { pending, run, Msg } = useRun();
  const [stock, setStock] = useState(v.stockQty === null ? "" : String(v.stockQty));
  return (
    <div className="flex flex-wrap items-end gap-3 py-2">
      <p className="w-36 font-medium">{v.label}</p>
      <div>
        <label className="text-xs font-semibold" htmlFor={`s-${v.id}`}>Stock (blank = not tracked)</label>
        <input id={`s-${v.id}`} className="field w-28" inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value)} />
      </div>
      <button className="btn btn-secondary" disabled={pending} onClick={() => run(() => A.setVariantAvailability(v.id, v.soldOut, stock))}>Save stock</button>
      <button className={`btn ${v.soldOut ? "btn-primary" : "border-2 border-chilli text-chilli"}`} disabled={pending} onClick={() => run(() => A.setVariantAvailability(v.id, !v.soldOut, stock))} data-testid={`toggle-soldout-${v.id}`}>
        {v.soldOut ? "Mark back in stock" : "Mark sold out"}
      </button>
      <Msg />
    </div>
  );
}

export function PriceForm({ id, pricePaise }: { id: string; pricePaise: number }) {
  const { pending, run, Msg } = useRun();
  const [rs, setRs] = useState(String(pricePaise / 100));
  return (
    <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => A.setVariantPrice(id, rs)); }}>
      <div><label className="text-xs font-semibold" htmlFor={`p-${id}`}>Price ₹ (owner)</label><input id={`p-${id}`} className="field w-28" inputMode="decimal" value={rs} onChange={(e) => setRs(e.target.value)} /></div>
      <button className="btn btn-secondary" disabled={pending}>Save price</button>
      <Msg />
    </form>
  );
}

export function PauseToggle({ paused }: { paused: boolean }) {
  const { pending, run, Msg } = useRun();
  return (
    <div>
      <button className={`btn ${paused ? "btn-primary" : "border-2 border-chilli text-chilli"}`} disabled={pending} onClick={() => run(() => A.togglePause(!paused))}>
        {paused ? "Resume online ordering" : "Pause online ordering"}
      </button>
      <Msg />
    </div>
  );
}

export function SettingsForm({ s }: { s: { orderingPaused: boolean; pauseMessage: string; pickupEnabled: boolean; deliveryEnabled: boolean; pickupAddress: string; contactPhone: string; contactEmail: string; hours: Record<string, string> } }) {
  const { pending, run, Msg } = useRun();
  const [v, setV] = useState(s);
  const days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => A.saveStoreSettings(v)); }} className="space-y-4">
      <label className="flex items-center gap-2"><input type="checkbox" checked={v.deliveryEnabled} onChange={(e) => setV({ ...v, deliveryEnabled: e.target.checked })} className="h-5 w-5" /> Delivery enabled</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={v.pickupEnabled} onChange={(e) => setV({ ...v, pickupEnabled: e.target.checked })} className="h-5 w-5" /> Pickup enabled</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={v.orderingPaused} onChange={(e) => setV({ ...v, orderingPaused: e.target.checked })} className="h-5 w-5" /> Pause all online ordering</label>
      <div><label className="label" htmlFor="pm">Pause message</label><input id="pm" className="field" value={v.pauseMessage} onChange={(e) => setV({ ...v, pauseMessage: e.target.value })} /></div>
      <div><label className="label" htmlFor="pa">Pickup address</label><input id="pa" className="field" value={v.pickupAddress} onChange={(e) => setV({ ...v, pickupAddress: e.target.value })} /></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor="cp">Contact phone</label><input id="cp" className="field" value={v.contactPhone} onChange={(e) => setV({ ...v, contactPhone: e.target.value })} /></div>
        <div><label className="label" htmlFor="ce">Contact email</label><input id="ce" className="field" value={v.contactEmail} onChange={(e) => setV({ ...v, contactEmail: e.target.value })} /></div>
      </div>
      <fieldset>
        <legend className="label">Kitchen hours (IST) — e.g. 10:00-13:00,16:00-19:00; blank = closed</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {days.map((d) => (
            <div key={d} className="flex items-center gap-2"><label htmlFor={`h-${d}`} className="w-10 font-semibold uppercase">{d}</label><input id={`h-${d}`} className="field" value={v.hours[d] ?? ""} onChange={(e) => setV({ ...v, hours: { ...v.hours, [d]: e.target.value } })} /></div>
          ))}
        </div>
      </fieldset>
      <button className="btn btn-primary" disabled={pending}>Save settings</button>
      <Msg />
    </form>
  );
}

export function ClosureForm() {
  const { pending, run, Msg } = useRun();
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => A.addClosure(date, reason)); }}>
      <div><label className="label" htmlFor="cd">Date</label><input id="cd" type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} required /></div>
      <div className="flex-1"><label className="label" htmlFor="crs">Reason</label><input id="crs" className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Pongal holiday" required /></div>
      <button className="btn btn-secondary" disabled={pending}>Add closure</button>
      <Msg />
    </form>
  );
}

export function RemoveClosure({ id }: { id: string }) {
  const { pending, run } = useRun();
  return <button className="text-sm underline" disabled={pending} onClick={() => run(() => A.removeClosure(id))}>Remove</button>;
}

export function ApproveForm() {
  const { pending, run, Msg } = useRun();
  const [c, setC] = useState("");
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => A.approveContent(c)); }}>
      <div><label className="label" htmlFor="ap">Type APPROVE</label><input id="ap" className="field" value={c} onChange={(e) => setC(e.target.value)} /></div>
      <button className="btn btn-primary" disabled={pending}>Approve content for launch</button>
      <Msg />
    </form>
  );
}

export function StaffForm() {
  const { pending, run, Msg } = useRun();
  const [v, setV] = useState({ email: "", name: "", password: "" });
  return (
    <form className="grid gap-2 sm:grid-cols-4 sm:items-end" onSubmit={(e) => { e.preventDefault(); run(() => A.addStaff(v.email, v.name, v.password)); }}>
      <div><label className="label" htmlFor="sn">Name</label><input id="sn" className="field" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
      <div><label className="label" htmlFor="se">Email</label><input id="se" type="email" className="field" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></div>
      <div><label className="label" htmlFor="sp">Temporary password</label><input id="sp" type="password" autoComplete="new-password" className="field" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} /></div>
      <button className="btn btn-secondary" disabled={pending}>Add kitchen staff</button>
      <div className="sm:col-span-4"><Msg /></div>
    </form>
  );
}

export function StaffActiveToggle({ id, active }: { id: string; active: boolean }) {
  const { pending, run, Msg } = useRun();
  return (<><button className="text-sm underline" disabled={pending} onClick={() => run(() => A.setStaffActive(id, !active))}>{active ? "Deactivate" : "Reactivate"}</button><Msg /></>);
}

export function StaffResetForm({ id, name }: { id: string; name: string }) {
  const { pending, run, Msg } = useRun();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState("");
  if (!open) return <button type="button" className="ml-2 inline-flex min-h-11 items-center text-sm underline" onClick={() => setOpen(true)}>Reset password & MFA</button>;
  return (
    <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await A.resetStaffAccess(id, pw); if (r.ok) setPw(""); return r; }); }}>
      <div><label className="label" htmlFor={`rp-${id}`}>New temporary password for {name}</label><input id={`rp-${id}`} type="password" autoComplete="new-password" className="field" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
      <button className="btn btn-secondary" disabled={pending}>Reset</button>
      <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
      <div className="w-full"><Msg /></div>
    </form>
  );
}

export function ResolveAlert({ id }: { id: string }) {
  const { pending, run } = useRun();
  return <button className="btn btn-secondary" disabled={pending} onClick={() => run(() => A.resolveAlert(id))}>Mark resolved</button>;
}

export function HandleEnquiry({ id }: { id: string }) {
  const { pending, run } = useRun();
  return <button className="btn btn-secondary" disabled={pending} onClick={() => run(() => A.markEnquiryHandled(id))}>Mark handled</button>;
}
