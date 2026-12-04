import { createFileRoute, Link } from "@tanstack/react-router";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { Button } from "@/components/ui/button";
import { Construction } from "lucide-react";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: "Register — Under Construction | D4TECH Movies" },
      { name: "description", content: "Registration is temporarily unavailable." },
    ],
  }),
  component: RegisterUnderConstruction,
});

function RegisterUnderConstruction() {
  return (
    <AuthLayout
      title="Under construction"
      subtitle="Account registration is temporarily turned off."
      foot={
        <>
          Prefer to explore?{" "}
          <Link to="/" className="text-primary">
            Back to home
          </Link>
        </>
      }
    >
      <div className="flex flex-col items-center gap-4 py-6 text-center">
        <div className="grid h-16 w-16 place-items-center rounded-2xl bg-primary/15 text-primary">
          <Construction className="h-8 w-8" />
        </div>
        <p className="max-w-sm text-sm text-muted-foreground">
          Create-account is not available at the moment. You can keep browsing movies and come back
          later to register.
        </p>
        <Button asChild className="rounded-full">
          <Link to="/">Continue browsing</Link>
        </Button>
      </div>
    </AuthLayout>
  );
}
