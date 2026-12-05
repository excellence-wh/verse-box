import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { AppLayout } from "@/layouts";

const ROUTES = {
  play: "/play",
  marketplace: "/marketplace",
  skins: "/skins",
  seeds: "/seeds",
  screenshot: "/screenshot",
  new: "/new",
  settings: "/settings",
} as const;

export const Route = createFileRoute("/_app")({
  component: AppLayoutRoute,
});

function AppLayoutRoute() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const activeKey = pathname.split("/")[1] || "play";

  const handleNavigate = (key: string) => {
    const to = ROUTES[key as keyof typeof ROUTES];
    if (to) {
      void navigate({ to });
    }
  };

  return (
    <AppLayout activeKey={activeKey} onNavigate={handleNavigate}>
      <Outlet />
    </AppLayout>
  );
}
