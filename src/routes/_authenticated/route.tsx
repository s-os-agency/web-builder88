import { createFileRoute, Outlet } from "@tanstack/react-router";

// No sign-in: each visitor's apps live in their own browser (src/lib/local-db.ts).
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  component: () => <Outlet />,
});
