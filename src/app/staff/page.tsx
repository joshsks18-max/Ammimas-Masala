import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Dashboard } from "./Dashboard";

export default async function StaffHome() {
  const s = await getSession();
  if (!s || !s.mfaVerified) redirect("/staff/login");
  return <Dashboard user={{ name: s.user.name, role: s.user.role }} />;
}
