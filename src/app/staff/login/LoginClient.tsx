"use client";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/Brand";

type Step = "password" | "mfa" | "enroll";

async function post(body: object) {
  const res = await fetch("/api/staff/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { ok: res.ok, json: await res.json().catch(() => ({})) };
}

export function LoginClient({ initialStep }: { initialStep: Step }) {
  const [step, setStep] = useState<Step>(initialStep);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [enroll, setEnroll] = useState<{ qr: string; secret: string } | null>(null);
  const errRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => { if (error) errRef.current?.focus(); }, [error]);
  useEffect(() => {
    if (step === "enroll" && !enroll) post({ action: "enroll-begin" }).then(({ ok, json }) => ok ? setEnroll(json) : setError(json.error));
  }, [step, enroll]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setBusy(true);
    const r = step === "password" ? await post({ action: "login", email, password })
      : await post({ action: step === "mfa" ? "mfa" : "enroll-confirm", code: code.replace(/\s/g, "") });
    setBusy(false);
    if (!r.ok) { setError(r.json.error ?? "Sign-in failed."); return; }
    if (step === "password") { setStep(r.json.next); setCode(""); return; }
    window.location.assign("/staff");
  }

  return (
    <div className="container" style={{ maxWidth: 420, paddingTop: 48 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 16 }}><BrandMark /><strong style={{ fontFamily: "var(--font-display)", fontSize: "1.3rem" }}>Kitchen dashboard</strong></div>
      <form className="panel" onSubmit={submit} noValidate>
        <h1 style={{ fontSize: "1.5rem" }}>{step === "password" ? "Staff sign in" : step === "mfa" ? "Two-factor code" : "Set up two-factor sign-in"}</h1>
        {error && <p ref={errRef} tabIndex={-1} className="alert alert-error" role="alert">{error}</p>}
        {step === "password" && <>
          <div className="field"><label htmlFor="email">Email</label><input id="email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          <div className="field"><label htmlFor="password">Password</label><input id="password" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
        </>}
        {step === "enroll" && (
          <div>
            <p>Two-factor sign-in is required for all staff. Scan this QR code with Google Authenticator, Microsoft Authenticator or a similar app, then enter the 6-digit code.</p>
            {enroll ? <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={enroll.qr} alt="QR code for your authenticator app" width={220} height={220} style={{ background: "#fff", padding: 8, borderRadius: 8 }} />
              <p className="small muted">Can&apos;t scan? Enter this key manually: <code style={{ wordBreak: "break-all" }} data-testid="totp-secret">{enroll.secret}</code></p>
            </> : <p role="status">Preparing…</p>}
          </div>
        )}
        {step !== "password" && (
          <div className="field"><label htmlFor="code">6-digit code</label><input id="code" className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} /></div>
        )}
        <button className="btn btn-primary btn-block" type="submit" disabled={busy}>{busy ? "Checking…" : step === "password" ? "Continue" : "Verify"}</button>
      </form>
      <p className="small muted" style={{ marginTop: 12 }}>Lost your phone? Ask the owner to reset your two-factor sign-in.</p>
    </div>
  );
}
