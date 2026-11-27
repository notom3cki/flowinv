import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Brand } from "@/components/brand";
import { Field, TextField } from "@/components/form-bits";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
    typeof search["redirect"] === "string" ? { redirect: search["redirect"] } : {},
  head: () => ({
    meta: [
      { title: "Sign in — InvFlow" },
      { name: "description", content: "Sign in to InvFlow to see contract prices and check invoices." },
      { property: "og:title", content: "Sign in — InvFlow" },
      { property: "og:description", content: "Sign in to InvFlow to see contract prices and check invoices." },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";

function AuthPage() {
  const navigate = useNavigate();
  const { redirect } = Route.useSearch();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Only same-site paths are allowed as the return target.
  const target = redirect && redirect.startsWith("/") && !redirect.startsWith("//") ? redirect : "/prices";

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: target, replace: true });
    });
  }, [navigate, target]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await navigate({ to: target, replace: true });
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (data.session) await navigate({ to: target, replace: true });
        else setNotice("Check your email and tap the link to confirm your account, then sign in.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice("If that email has an account, a reset link is on its way.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Reset password";

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-10">
      <Link to="/">
        <Brand />
      </Link>
      <form onSubmit={submit} className="mt-auto flex flex-col gap-4 pb-4">
        <h1 className="text-3xl font-bold">{title}</h1>
        {notice && <p className="rounded-xl bg-success-soft p-4 text-base text-foreground">{notice}</p>}
        <Field label="Email">
          <TextField type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        {mode !== "forgot" && (
          <Field label="Password">
            <TextField
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
        )}
        <Button type="submit" size="xl" disabled={busy} className="mt-2 w-full">
          {busy ? "Please wait…" : mode === "forgot" ? "Send reset link" : title}
        </Button>
        <div className="flex flex-col items-center gap-1">
          {mode !== "signin" && (
            <Button type="button" variant="link" size="touch" onClick={() => setMode("signin")}>
              Back to sign in
            </Button>
          )}
          {mode === "signin" && (
            <>
              <Button type="button" variant="link" size="touch" onClick={() => setMode("signup")}>
                Create an account
              </Button>
              <Button type="button" variant="link" size="touch" onClick={() => setMode("forgot")}>
                Forgot password?
              </Button>
            </>
          )}
        </div>
      </form>
    </main>
  );
}
