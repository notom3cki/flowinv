import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { canAccessOwner } from "./access";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

export type Account = {
  id: string;
  email: string;
  createdAt: string;
  isStaff: boolean;
  isAdmin: boolean;
  isYou: boolean;
  sharedOwners: string[];
};

async function requireAdmin(supabase: SupabaseClient<Database>, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error || data !== true) throw new Error("Only an admin can manage staff access");
}

export const listAccounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Account[]> => {
    await requireAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const users = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (users.error) throw new Error("Could not load accounts");
    const roles = await supabaseAdmin.from("user_roles").select("user_id, role");
    if (roles.error) throw new Error("Could not load accounts");
    const grants = await supabaseAdmin.from("account_data_access").select("grantee_id,owner_id").limit(10000);
    if (grants.error) throw new Error("Could not load access grants");
    const has = (id: string, role: string) => roles.data.some((r) => r.user_id === id && r.role === role);
    return users.data.users
      .map((u) => ({
        id: u.id,
        email: u.email ?? "(no email)",
        createdAt: u.created_at,
        isStaff: has(u.id, "staff"),
        isAdmin: has(u.id, "admin"),
        isYou: u.id === context.userId,
        sharedOwners: (grants.data ?? []).filter(g => g.grantee_id === u.id).map(g => g.owner_id),
      }))
      .sort((a, b) => Number(a.isStaff) - Number(b.isStaff) || b.createdAt.localeCompare(a.createdAt));
  });

export const setStaffAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ userId: z.string().uuid(), allowed: z.boolean() }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.allowed) {
      const { error } = await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: data.userId, role: "staff" }, { onConflict: "user_id,role", ignoreDuplicates: true });
      if (error) throw new Error("Could not approve this account");
    } else {
      if (data.userId === context.userId) throw new Error("You cannot remove your own access");
      const admin = await supabaseAdmin
        .from("user_roles")
        .select("id")
        .eq("user_id", data.userId)
        .eq("role", "admin")
        .maybeSingle();
      if (admin.error || admin.data) throw new Error("An admin's access cannot be removed here");
      const { error } = await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId).eq("role", "staff");
      if (error) throw new Error("Could not remove access");
    }
    return { ok: true };
  });

export const setAccountDataAccess = createServerFn({ method: "POST" })
 .middleware([requireSupabaseAuth])
 .inputValidator(z.object({ granteeId: z.string().uuid(), ownerId: z.string().uuid(), allowed: z.boolean() }))
 .handler(async ({ data, context }) => {
   await requireAdmin(context.supabase, context.userId);
   if (data.granteeId === data.ownerId) throw new Error("Accounts already have access to their own data");
   const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
   const grantee = await supabaseAdmin.auth.admin.getUserById(data.granteeId);
   const owner = await supabaseAdmin.auth.admin.getUserById(data.ownerId);
   if (grantee.error || owner.error) throw new Error("Account no longer exists");
   const result = data.allowed
     ? await supabaseAdmin.from("account_data_access").upsert({grantee_id: data.granteeId, owner_id: data.ownerId}, {onConflict: "grantee_id,owner_id"})
     : await supabaseAdmin.from("account_data_access").delete().eq("grantee_id",data.granteeId).eq("owner_id",data.ownerId);
   if (result.error) throw new Error("Could not change account access");
   return { ok: true };
 });

export const listAccessibleAccounts = createServerFn({ method: "GET" })
 .middleware([requireSupabaseAuth])
 .handler(async ({ context }): Promise<{ id: string; label: string }[]> => {
   const staff = await context.supabase.rpc("has_role", {_user_id:context.userId,_role:"staff"});
   if (staff.data !== true) throw new Error("No account access");
   const admin = await context.supabase.rpc("has_role", {_user_id:context.userId,_role:"admin"});
   const grants = await context.supabase.from("account_data_access").select("owner_id").eq("grantee_id",context.userId).limit(1000);
   if (grants.error) throw new Error("Could not load account access");
   const ids = new Set([context.userId,...(grants.data ?? []).map(g=>g.owner_id)]);
   const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
   const users = await supabaseAdmin.auth.admin.listUsers({page:1,perPage:1000});
   if(users.error) throw new Error("Could not load accounts");
   return users.data.users.filter(u=>canAccessOwner(context.userId,u.id,{isStaff:true,isAdmin:admin.data===true}, [...ids])).map(u=>({id:u.id,label:u.id===context.userId?"My account":u.email ?? "Account"})).sort((a,b)=>a.id===context.userId?-1:b.id===context.userId?1:a.label.localeCompare(b.label));
 });
