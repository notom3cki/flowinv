import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Brand } from "@/components/brand";
import { Field, TextField } from "@/components/form-bits";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";

const RETURN_KEY = "invflow.returnTo";

function safePath(path: string | null | undefined): string | null {
  return path && path.startsWith("/") && !path.startsWith("//") ? path : null;
}

function GoogleLogo() {
  return (
    <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" style={{ width: 18, height: 18 }}>
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

function MicrosoftLogo() {
  return (
    <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21" style={{ width: 18, height: 18 }}>
      <path fill="#F25022" d="M1 1h9v9H1z" />
      <path fill="#7FBA00" d="M11 1h9v9h-9z" />
      <path fill="#00A4EF" d="M1 11h9v9H1z" />
      <path fill="#FFB900" d="M11 11h9v9h-9z" />
    </svg>
  );
}

// Provider buttons follow the providers' brand rules (white, grey border), so they do not use theme colors.
const PROVIDER_BUTTON =
  "flex h-14 w-full cursor-pointer items-center justify-center gap-[10px] rounded-xl border border-[#747775] bg-[#FFFFFF] px-3 text-sm font-medium leading-5 text-[#1F1F1F] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
    typeof search["redirect"] === "string" ? { redirect: search["redirect"] } : {},
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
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
  const target = safePath(redirect) ?? "/prices";

  useEffect(() => {
    // After Google/Microsoft sign-in the browser returns here; go to the page saved before leaving.
    const go = () => {
      const saved = safePath(sessionStorage.getItem(RETURN_KEY));
      sessionStorage.removeItem(RETURN_KEY);
      void navigate({ to: saved ?? target, replace: true });
    };
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) go();
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) go();
    });
    return () => data.subscription.unsubscribe();
  }, [navigate, target]);

  async function oauth(provider: "google" | "microsoft") {
    setBusy(true);
    try {
      sessionStorage.setItem(RETURN_KEY, target);
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: `${window.location.origin}/auth`,
      });
      if (result.error) throw result.error;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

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
        {mode !== "forgot" && (
          <>
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              or
              <span className="h-px flex-1 bg-border" />
            </div>
            <button type="button" className={PROVIDER_BUTTON} disabled={busy} onClick={() => void oauth("google")}>
              <GoogleLogo />
              Continue with Google
            </button>
            <button type="button" className={PROVIDER_BUTTON} disabled={busy} onClick={() => void oauth("microsoft")}>
              <MicrosoftLogo />
              Continue with Outlook
            </button>
          </>
        )}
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
