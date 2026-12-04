import { createFileRoute, Link, Outlet, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { BarChart3, LogOut, PackagePlus, ReceiptText, Tags, Users } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { SelectField } from "@/components/form-bits";
import { listAccessibleAccounts } from "@/lib/staff.functions";
import { ACCOUNT_SCOPE_KEY } from "@/lib/account-scope";
import { accessFromRoles } from "@/lib/access";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { redirect: location.href } });
    // The database enforces this too; the check here only decides which screen to show.
    const roles = await supabase.from("user_roles").select("role").eq("user_id", data.user.id);
    const access = accessFromRoles((roles.data ?? []).map((r) => r.role));
    const accounts = access.isStaff ? await listAccessibleAccounts() : [];
    const saved = sessionStorage.getItem(ACCOUNT_SCOPE_KEY);
    const accountId = accounts.some(a=>a.id===saved) ? saved ?? data.user.id : data.user.id;
    sessionStorage.setItem(ACCOUNT_SCOPE_KEY,accountId);
    return { user: data.user, access, accounts, accountId };
  },
  component: AppLayout,
});

const TABS = [
  { to: "/prices", label: "Price list", icon: Tags },
  { to: "/invoices", label: "Invoices", icon: ReceiptText },
  { to: "/reports", label: "Reports", icon: BarChart3 },
  { to: "/new-products", label: "New products", icon: PackagePlus },
] as const;

function AppLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { user, access, accounts, accountId } = Route.useRouteContext();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    sessionStorage.removeItem(ACCOUNT_SCOPE_KEY);
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  if (!access.isStaff) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-10">
        <Brand />
        <div className="mt-auto flex flex-col gap-4 pb-4">
          <h1 className="text-3xl font-bold">No access</h1>
          <p className="text-base text-muted-foreground">
            Access for {user.email} has been removed. Ask a manager to give it back.
          </p>
          <Button size="xl" className="w-full" onClick={() => void router.invalidate()}>
            Check again
          </Button>
          <Button variant="ghost" size="touch" onClick={signOut}>
            <LogOut />
            Sign out
          </Button>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
          <Brand />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Sections">
            {TABS.map((tab) => (
              <Link
                key={tab.to}
                to={tab.to}
                className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                activeProps={{ className: "bg-secondary text-secondary-foreground" }}
              >
                {tab.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center">
            {access.isAdmin && (
              <Button asChild variant="ghost" size="touch">
                <Link to="/staff" aria-label="Administration">
                  <Users />
                  <span className="hidden sm:inline">Admin</span>
                </Link>
              </Button>
            )}
            <Button variant="ghost" size="touch" onClick={signOut} aria-label="Sign out">
              <LogOut />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      {access.isStaff && accounts.length > 1 && (
        <div className="mx-auto max-w-5xl px-4 pt-4">
          <SelectField aria-label="Current account" value={accountId} onChange={async e=>{
            sessionStorage.setItem(ACCOUNT_SCOPE_KEY,e.target.value);
            await queryClient.cancelQueries();
            queryClient.clear();
            await router.invalidate();
          }}>
            {accounts.map(a=><option key={a.id} value={a.id}>{a.label}</option>)}
          </SelectField>
        </div>
      )}
      <main key={accountId} className="mx-auto max-w-5xl px-4 pb-48 pt-5 md:pb-12">
        <Outlet />
      </main>

      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {TABS.map((tab) => (
          <Link
            key={tab.to}
            to={tab.to}
            className="flex h-[4.5rem] flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground"
            activeProps={{ className: "text-primary [&_svg]:stroke-[2.4]" }}
          >
            <tab.icon className="size-6" />
            {tab.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
