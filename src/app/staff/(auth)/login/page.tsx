import { LoginForm } from "@/components/staff-auth-forms";
export const dynamic = "force-dynamic";
export default function Login() {
  return (<><h1 className="mb-4 mt-1 text-2xl font-semibold">Staff sign in</h1><LoginForm /></>);
}
