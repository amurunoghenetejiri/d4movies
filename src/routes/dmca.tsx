import { createFileRoute, redirect } from "@tanstack/react-router";

/** DMCA page removed — redirect to Copyright. */
export const Route = createFileRoute("/dmca")({
  beforeLoad: () => {
    throw redirect({ to: "/copyright" });
  },
});
