import { useLingui } from "@lingui/react/macro";
import { Settings } from "lucide-react";
import { Button, Tooltip } from "puxel";
import type { MouseEvent } from "react";

export interface SiderFooterProps {
  activeKey?: string;
  onSelect?: (key: string) => void;
}

export function SiderFooter({ activeKey = "play", onSelect }: SiderFooterProps) {
  const { t } = useLingui();
  const isSettingsActive = activeKey === "settings";
  const label = t`Settings`;

  const handleSelect = (key: string) => (event: MouseEvent<HTMLButtonElement>) => {
    if (event.detail > 0) {
      event.currentTarget.blur();
    }
    onSelect?.(key);
  };

  return (
    <div className="px-sider-footer-actions">
      <Tooltip content={label}>
        <Button
          className="px-sider-item"
          variant={isSettingsActive ? "primary" : "default"}
          icon
          pixelated
          aria-label={label}
          aria-current={isSettingsActive ? "page" : undefined}
          onClick={handleSelect("settings")}
        >
          <Settings />
        </Button>
      </Tooltip>
    </div>
  );
}

export default SiderFooter;
