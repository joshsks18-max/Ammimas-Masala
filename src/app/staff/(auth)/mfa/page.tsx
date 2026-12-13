import { redirect } from "next/navigation";
import { MfaForm } from "@/components/staff-auth-forms";
import { readSession } from "@/lib/auth/session";
export const dynamic = "force-dynamic";
export default async function Mfa() {
  const s = await readSession();
  if (!s) redirect("/staff/login");
  if (s.mfaVerified) redirect("/staff");
  return (<><h1 className="mb-4 mt-1 text-2xl font-semibold">Two-step verification</h1><MfaForm /></>);
}
