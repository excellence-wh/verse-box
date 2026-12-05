import { createFileRoute } from "@tanstack/react-router";
import { SeedsPage } from "@/pages/seeds";

export const Route = createFileRoute("/_app/seeds")({
  component: SeedsPage,
});
