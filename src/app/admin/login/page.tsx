import { redirect } from "next/navigation";
import { getAdmin, ensureBootstrapOwner } from "@/lib/auth";
import { q } from "@/lib/db";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  if (await getAdmin()) redirect("/admin");
  await ensureBootstrapOwner();
  const [{ n }] = await q<{ n: number }>("SELECT count(*)::int AS n FROM admin_users");
  return (
    <div className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-sm">
        <p className="font-display text-3xl font-semibold">Ammima&rsquo;s Masala</p>
        <h1 className="mt-1 font-sans text-base font-semibold text-ink-soft">Store admin</h1>
        {n === 0 ? (
          <div className="mt-8 rounded-2xl bg-white p-6 text-sm leading-relaxed" role="alert">
            <p className="font-semibold">No admin account yet.</p>
            <p className="mt-2 text-ink-soft">
              Set <code>ADMIN_EMAIL</code> and <code>ADMIN_PASSWORD</code> (10+ characters) in the environment and reload this page. The first login creates the owner account.
            </p>
          </div>
        ) : (
          <LoginForm />
        )}
      </div>
    </div>
  );
}
