"use client";
import { useActionState } from "react";
import { enrolAction, loginAction, mfaAction, type FormState } from "@/lib/auth/actions";

function Err({ s }: { s: FormState }) {
  return s?.error ? <p role="alert" className="error-text" id="form-err">{s.error}</p> : null;
}

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <div><label htmlFor="email" className="label">Email</label><input id="email" name="email" type="email" autoComplete="username" required className="field" defaultValue={state?.email} key={state?.email ?? ""} aria-describedby={state?.error ? "form-err" : undefined} /></div>
      <div><label htmlFor="password" className="label">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required className="field" /></div>
      <Err s={state} />
      <button className="btn btn-primary w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

function CodeForm({ act, cta }: { act: typeof mfaAction; cta: string }) {
  const [state, action, pending] = useActionState(act, undefined);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="code" className="label">6-digit code from your authenticator app</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required className="field text-center text-2xl tracking-[0.4em]" aria-describedby={state?.error ? "form-err" : undefined} />
      </div>
      <Err s={state} />
      <button className="btn btn-primary w-full" disabled={pending}>{pending ? "Checking…" : cta}</button>
    </form>
  );
}
export const MfaForm = () => <CodeForm act={mfaAction} cta="Verify" />;
export const EnrolForm = () => <CodeForm act={enrolAction} cta="Turn on two-step verification" />;
