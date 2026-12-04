import { createFileRoute, Link } from "@tanstack/react-router";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { Button } from "@/components/ui/button";
import { Construction } from "lucide-react";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign In — Under Construction | D4TECH Movies" },
      { name: "description", content: "Login is temporarily unavailable while we finish authentication." },
    ],
  }),
  component: LoginUnderConstruction,
});

function LoginUnderConstruction() {
  return (
    <AuthLayout
      title="Under construction"
      subtitle="Login is temporarily turned off while we finish this feature."
      foot={
        <>
          You can still browse titles.{" "}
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
          Sign in and registration are not active right now. Please check back soon — browsing and
          watching available content still works.
        </p>
        <Button asChild className="rounded-full">
          <Link to="/">Continue browsing</Link>
        </Button>
      </div>
    </AuthLayout>
  );
}
