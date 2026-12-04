import { Button, ThemeSwitcher } from "puxel";
import type { ReactNode } from "react";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { WindowControls } from "@/components/windows-controls";
import "./header.css";

export interface HeaderNavItem {
  key: string;
  label: string;
  icon?: ReactNode;
}

export interface HeaderProps {
  /** Brand text. Defaults to VITE_APP_TITLE. */
  title?: string;
  items?: HeaderNavItem[];
  activeKey?: string;
  onNavigate?: (key: string) => void;
  onLogoClick?: () => void;
  onSearch?: () => void;
  onGithub?: () => void;
  showThemeSwitcher?: boolean;
}



export function Header({
  title = import.meta.env.VITE_APP_TITLE ?? "verse-box",
  items = [],
  activeKey = "play",
  onNavigate,
  onLogoClick,
  showThemeSwitcher = true,
}: HeaderProps) {
  return (
    <div className="px-site-header px-app-titlebar" role="banner" data-tauri-drag-region="deep">
      <button type="button" className="px-site-logo" onClick={onLogoClick} aria-label={title}>
        <span className="px-display px-display--sm">{title}</span>
      </button>

      {items.length > 0 ? (
        <div className="px-site-nav" role="navigation" aria-label="Main navigation">
          {items.map((item) => {
            const isActive = item.key === activeKey;

            return (
              <Button
                key={item.key}
                variant={isActive ? "primary" : "default"}
                pixel
                pixelated
                aria-current={isActive ? "page" : undefined}
                onClick={() => onNavigate?.(item.key)}
              >
                {item.icon}
                {item.label}
              </Button>
            );
          })}
        </div>
      ) : null}

      <div className="px-site-right">
        <LocaleSwitcher />
        {showThemeSwitcher ? <ThemeSwitcher className="px-site-themes" label={null} /> : null}
        <WindowControls />
      </div>
    </div>
  );
}

export default Header;
