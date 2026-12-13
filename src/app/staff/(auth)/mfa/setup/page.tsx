/* eslint-disable @next/next/no-img-element */
import { EnrolForm } from "@/components/staff-auth-forms";
import { enrolmentData } from "@/lib/auth/actions";
export const dynamic = "force-dynamic";
export default async function Setup() {
  const d = await enrolmentData();
  return (
    <>
      <h1 className="mb-2 mt-1 text-2xl font-semibold">Set up two-step verification</h1>
      <p className="text-sm text-muted">Required for every staff account. Scan with Google Authenticator, Microsoft Authenticator or similar.</p>
      <img src={d.qr} alt="QR code to add Ammima's Kitchen to your authenticator app" width={220} height={220} className="mx-auto my-4" />
      <p className="text-sm">Can&rsquo;t scan? Enter this key: <code className="break-all rounded bg-ivory px-1" data-testid="totp-secret">{d.secret}</code></p>
      <div className="mt-4"><EnrolForm /></div>
    </>
  );
}
