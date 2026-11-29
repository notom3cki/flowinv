import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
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
    const has = (id: string, role: string) => roles.data.some((r) => r.user_id === id && r.role === role);
    return users.data.users
      .map((u) => ({
        id: u.id,
        email: u.email ?? "(no email)",
        createdAt: u.created_at,
        isStaff: has(u.id, "staff"),
        isAdmin: has(u.id, "admin"),
        isYou: u.id === context.userId,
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
