import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { SelectField } from "@/components/form-bits";
import { Button } from "@/components/ui/button";
import { listAccounts, setStaffAccess, setAccountDataAccess, type Account } from "@/lib/staff.functions";

const accountsQuery = queryOptions({ queryKey: ["accounts"], queryFn: () => listAccounts() });

export const Route = createFileRoute("/_authenticated/staff")({
  beforeLoad: ({ context }) => {
    if (!context.access.isAdmin) throw redirect({ to: "/prices" });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(accountsQuery),
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Administration — InvFlow" },
      { name: "description", content: "Manage private accounts and access to other users’ prices and invoices." },
      { property: "og:title", content: "Administration — InvFlow" },
      { property: "og:description", content: "Manage private accounts and access to other users’ prices and invoices." },
    ],
  }),
  component: StaffPage,
});

function StaffPage() {
  const { data: accounts } = useSuspenseQuery(accountsQuery);
  const queryClient = useQueryClient();
  const grantAccess = useServerFn(setAccountDataAccess);
  const [selected, setSelected] = useState("");
  const target = accounts.find(a => a.id === selected);
  const setAccess = useServerFn(setStaffAccess);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function change(account: Account, allowed: boolean) {
    setBusyId(account.id);
    try {
      await setAccess({ data: { userId: account.id, allowed } });
      await queryClient.invalidateQueries({ queryKey: accountsQuery.queryKey });
      toast.success(allowed ? `${account.email} can now use InvFlow` : `${account.email} no longer has access`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusyId(null);
    }
  }

  async function share(ownerId: string, allowed: boolean) {
    if (!target) return;
    setBusyId(ownerId);
    try {
      await grantAccess({data:{granteeId:target.id,ownerId,allowed}});
      await queryClient.invalidateQueries({queryKey:accountsQuery.queryKey});
      toast.success(allowed ? "Account access granted" : "Account access revoked");
    } catch(err) { toast.error(err instanceof Error ? err.message : "Could not change access"); }
    finally {setBusyId(null);}
  }

  const waiting = accounts.filter((a) => !a.isStaff);
  const approved = accounts.filter((a) => a.isStaff);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Administration</h1>
        <p className="mt-1 text-base text-muted-foreground">
          New accounts have private prices and invoices. Access to another account includes viewing and changing its data.
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Access to other accounts</h2>
        <SelectField aria-label="Account receiving access" value={selected} onChange={e=>setSelected(e.target.value)}>
          <option value="">Choose an account</option>
          {accounts.filter(a=>!a.isAdmin).map(a=><option key={a.id} value={a.id}>{a.email}</option>)}
        </SelectField>
        {target && accounts.filter(a=>a.id!==target.id).map(owner=>(
          <label key={owner.id} className="flex items-center gap-3 border-b border-border py-3">
            <Checkbox aria-label={`Access to ${owner.email}`} disabled={busyId!==null || !target.isStaff} checked={target.sharedOwners.includes(owner.id)} onCheckedChange={checked=>void share(owner.id,checked===true)} />
            <span className="min-w-0 break-all">{owner.email}</span>
          </label>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Access removed</h2>
        {waiting.length === 0 && <p className="text-base text-muted-foreground">Nobody has been removed.</p>}
        {waiting.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
            <span className="min-w-0 break-all text-base font-medium">{a.email}</span>
            <Button size="touch" disabled={busyId === a.id} onClick={() => change(a, true)}>
              Give access back
            </Button>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Has access</h2>
        {approved.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
            <span className="min-w-0 break-all text-base font-medium">
              {a.email}
              {a.isYou && <span className="text-muted-foreground"> (you)</span>}
              {a.isAdmin && !a.isYou && <span className="text-muted-foreground"> (admin)</span>}
            </span>
            {!a.isAdmin && (
              <Button variant="outline" size="touch" disabled={busyId === a.id} onClick={() => change(a, false)}>
                Remove access
              </Button>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
