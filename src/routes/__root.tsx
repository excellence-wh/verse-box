import { createRootRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useProfiles } from "@/features/profiles";

export const Route = createRootRoute({
  component: RootLayout,
});

function RootLayout() {
  const navigate = useNavigate();
  const { profiles, isLoading } = useProfiles();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  useEffect(() => {
    if (!isLoading && profiles.length === 0 && pathname !== "/welcome") {
      void navigate({ to: "/welcome", replace: true });
    }
  }, [isLoading, profiles.length, pathname, navigate]);

  return <Outlet />;
}
