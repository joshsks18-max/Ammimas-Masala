import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { LoginClient } from "./LoginClient";

export default async function StaffLogin() {
  const s = await getSession();
  if (s?.mfaVerified) redirect("/staff");
  const step = !s ? "password" : s.user.mfaEnabled ? "mfa" : "enroll";
  return <LoginClient initialStep={step} />;
}
