import { useLingui } from "@lingui/react/macro";
import { Languages } from "lucide-react";
import { Button, Tooltip } from "puxel";
import { activateLocale, isLocale, type Locale } from "@/i18n";

export function LocaleSwitcher() {
  const { i18n, t } = useLingui();
  const current: Locale = isLocale(i18n.locale) ? i18n.locale : "en";
  const next: Locale = current === "en" ? "zh-CN" : "en";
  const label = t`Switch language`;

  return (
    <Tooltip content={label}>
      <Button
        className="px-site-locale"
        variant="ghost"
        pixelated
        aria-label={label}
        onClick={() => activateLocale(next)}
      >
        <Languages />
        {current === "en" ? "EN" : "中文"}
      </Button>
    </Tooltip>
  );
}

export default LocaleSwitcher;
