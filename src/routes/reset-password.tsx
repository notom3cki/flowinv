import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Brand } from "@/components/brand";
import { Field, TextField } from "@/components/form-bits";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Set a new password — InvFlow" },
      { name: "description", content: "Choose a new password for your InvFlow account." },
      { property: "og:title", content: "Set a new password — InvFlow" },
      { property: "og:description", content: "Choose a new password for your InvFlow account." },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setReady(true);
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    void supabase.auth.getSession().then(({ data: s }) => {
      if (s.session) setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return void toast.error(error.message);
    toast.success("Password changed");
    await navigate({ to: "/prices", replace: true });
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-10">
      <Brand />
      <form onSubmit={submit} className="mt-auto flex flex-col gap-4 pb-4">
        <h1 className="text-3xl font-bold">Set a new password</h1>
        {!ready && (
          <p className="rounded-xl bg-warning-soft p-4 text-base">Open this page from the reset link in your email.</p>
        )}
        <Field label="New password">
          <TextField type="password" autoComplete="new-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" size="xl" disabled={busy || !ready} className="w-full">
          {busy ? "Saving…" : "Save password"}
        </Button>
      </form>
    </main>
  );
}
