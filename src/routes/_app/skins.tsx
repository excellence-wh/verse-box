import { createFileRoute } from "@tanstack/react-router";
import { SkinSelectorPage } from "@/pages/skins";

export const Route = createFileRoute("/_app/skins")({
  component: SkinSelectorPage,
});
