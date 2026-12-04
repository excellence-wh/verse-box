import { useLingui } from "@lingui/react/macro";
import { Camera } from "lucide-react";
import { PageShell } from "@/components/page-shell";

export function ScreenshotPage() {
  const { t } = useLingui();

  return (
    <PageShell
      title={t`Screenshot`}
      description={t`Capture and review moments from your sessions.`}
      icon={<Camera />}
      hint={t`Your screenshot gallery and capture actions will live here.`}
    />
  );
}
