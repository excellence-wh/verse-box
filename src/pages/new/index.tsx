import { useLingui } from "@lingui/react/macro";
import { Plus } from "lucide-react";
import { PageShell } from "@/components/page-shell";

export function NewPage() {
  const { t } = useLingui();

  return (
    <PageShell
      title={t`New`}
      description={t`Create a new world, session or project.`}
      icon={<Plus />}
      hint={t`The creation flow will start here.`}
    />
  );
}
