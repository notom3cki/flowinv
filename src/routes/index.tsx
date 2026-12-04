import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "InvFlow — supplier prices under control" },
      { name: "description", content: "Keep supplier contract prices in one place and check every invoice against them." },
      { property: "og:title", content: "InvFlow — supplier prices under control" },
      { property: "og:description", content: "Keep supplier contract prices in one place and check every invoice against them." },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/prices", replace: true });
    });
  }, [navigate]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-between px-6 py-10">
      <Brand />
      <div>
        <h1 className="text-4xl font-bold leading-tight text-foreground">Know what you agreed. Spot what you were charged.</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Contract prices per case from every supplier, and each invoice checked against them.
        </p>
      </div>
      <Button asChild size="xl" className="w-full">
        <Link to="/auth">Sign in</Link>
      </Button>
    </main>
  );
}
