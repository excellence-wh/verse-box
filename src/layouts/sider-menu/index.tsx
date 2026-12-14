import { useLingui } from "@lingui/react/macro";
import { Camera, Cloud, Play, Plus, Shirt, Store } from "lucide-react";
import { Button, Tooltip } from "puxel";
import type { ReactNode } from "react";
import { SiderFooter } from "./footer";
import "./sider-menu.css";

export { SiderFooter, type SiderFooterProps } from "./footer";

export interface SiderMenuItem {
  key: string;
  /** Optional custom label; defaults are translated by key. */
  label?: string;
  icon?: ReactNode;
}

export interface SiderMenuProps {
  items?: SiderMenuItem[];
  /** Items rendered below the divider. */
  secondaryItems?: SiderMenuItem[];
  activeKey?: string;
  onSelect?: (key: string) => void;
  /** Content rendered below the secondary items, before the footer. */
  extra?: ReactNode;
  /** Replaces the default Settings footer when provided. */
  footer?: ReactNode;
  ariaLabel?: string;
}

export const DEFAULT_SIDER_ITEMS: SiderMenuItem[] = [
  { key: "play", icon: <Play /> },
  { key: "marketplace", icon: <Store /> },
  { key: "skins", icon: <Shirt /> },
  { key: "screenshot", icon: <Camera /> },
  { key: "cloud", icon: <Cloud /> },
];

export const DEFAULT_SIDER_SECONDARY_ITEMS: SiderMenuItem[] = [
  { key: "new", icon: <Plus /> },
];

interface SiderNavListProps {
  items: SiderMenuItem[];
  activeKey: string;
  onSelect?: (key: string) => void;
  ariaLabel: string;
}

function SiderNavList({ items, activeKey, onSelect, ariaLabel }: SiderNavListProps) {
  const { t } = useLingui();

  if (items.length === 0) return null;

  const getLabel = (item: SiderMenuItem) => {
    if (item.label) return item.label;

    switch (item.key) {
      case "play":
        return t`Play`;
      case "marketplace":
        return t`Marketplace`;
      case "skins":
        return t`Skin selector`;
      case "screenshot":
        return t`Screenshot`;
      case "cloud":
        return t`Cloud storage`;
      case "new":
        return t`New`;
      case "settings":
        return t`Settings`;
      default:
        return item.key;
    }
  };

  return (
    <div className="px-sider-nav" role="navigation" aria-label={ariaLabel}>
      {items.map((item) => {
        const isActive = item.key === activeKey;
        const label = getLabel(item);

        return (
          <Tooltip key={item.key} content={label}>
            <Button
              className="px-sider-item"
              variant={isActive ? "primary" : "default"}
              icon
              pixelated
              aria-label={label}
              aria-current={isActive ? "page" : undefined}
              onClick={(event) => {
                // Pointer clicks keep focus on the button, which keeps the
                // CSS tooltip visible. Keyboard activation keeps focus.
                if (event.detail > 0) {
                  event.currentTarget.blur();
                }
                onSelect?.(item.key);
              }}
            >
              {item.icon}
            </Button>
          </Tooltip>
        );
      })}
    </div>
  );
}

export function SiderMenu({
  items = DEFAULT_SIDER_ITEMS,
  secondaryItems = DEFAULT_SIDER_SECONDARY_ITEMS,
  activeKey = "play",
  onSelect,
  extra,
  footer,
  ariaLabel,
}: SiderMenuProps) {
  const { t } = useLingui();
  const primaryLabel = ariaLabel ?? t`Main navigation`;

  return (
    <div className="px-sider">
      <SiderNavList
        items={items}
        activeKey={activeKey}
        onSelect={onSelect}
        ariaLabel={primaryLabel}
      />

      <div className="px-sider-divider" role="separator" aria-orientation="horizontal" />

      <SiderNavList
        items={secondaryItems}
        activeKey={activeKey}
        onSelect={onSelect}
        ariaLabel={t`Secondary navigation`}
      />

      {extra ? <div className="px-sider-extra">{extra}</div> : null}

      <div className="px-sider-footer">
        {footer ?? (
          <SiderFooter activeKey={activeKey} onSelect={onSelect} />
        )}
      </div>
    </div>
  );
}

export default SiderMenu;
