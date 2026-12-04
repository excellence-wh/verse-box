import { createFileRoute } from "@tanstack/react-router";
import { MarketplacePage } from "@/pages/marketplace";

export const Route = createFileRoute("/_app/marketplace")({
  component: MarketplacePage,
});
