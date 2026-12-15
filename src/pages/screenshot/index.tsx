import { Trans, useLingui } from "@lingui/react/macro";
import { Camera } from "lucide-react";
import { PageShell } from "@/components/page-shell";

export function ScreenshotPage() {
  const { t } = useLingui();

  return (
    <PageShell
      title={t`Screenshot`}
      description={t`Capture and review moments from your sessions.`}
      icon={<Camera />}
      hint={
        <Trans>
          Press <kbd>F2</kbd> in-game to capture a screenshot. Your captures will
          appear here.
        </Trans>
      }
    />
  );
}
