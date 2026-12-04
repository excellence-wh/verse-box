import { useLingui } from "@lingui/react/macro";
import { Shirt } from "lucide-react";
import { PageShell } from "@/components/page-shell";

export function SkinSelectorPage() {
  const { t } = useLingui();

  return (
    <PageShell
      title={t`Skin selector`}
      description={t`Pick a look before you jump in.`}
      icon={<Shirt />}
      hint={t`Skin previews, outfits and unlocked cosmetics will live here.`}
    />
  );
}
