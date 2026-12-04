import { createFileRoute } from "@tanstack/react-router";
import { ScreenshotPage } from "@/pages/screenshot";

export const Route = createFileRoute("/_app/screenshot")({
  component: ScreenshotPage,
});
