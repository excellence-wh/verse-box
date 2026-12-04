import { useEffect } from "react";
import type { ReactNode } from "react";
import { revealMainWindow } from "@/lib/window-loader";
import { Header, type HeaderNavItem } from "./header";
import {
  SiderMenu,
  DEFAULT_SIDER_ITEMS,
  DEFAULT_SIDER_SECONDARY_ITEMS,
  type SiderMenuItem,
} from "./sider-menu";
import "./layout.css";

export { Header, type HeaderNavItem, type HeaderProps } from "./header";
export {
  SiderMenu,
  DEFAULT_SIDER_ITEMS,
  DEFAULT_SIDER_SECONDARY_ITEMS,
  SiderFooter,
  type SiderFooterProps,
  type SiderMenuItem,
  type SiderMenuProps,
} from "./sider-menu";

export interface AppLayoutProps {
  children?: ReactNode;
  /** Brand text shown in the header. Defaults to VITE_APP_TITLE. */
  title?: string;
  headerItems?: HeaderNavItem[];
  siderItems?: SiderMenuItem[];
  siderSecondaryItems?: SiderMenuItem[];
  activeKey?: string;
  onNavigate?: (key: string) => void;
  siderExtra?: ReactNode;
  siderFooter?: ReactNode;
}

export function AppLayout({
  children,
  title,
  headerItems,
  siderItems = DEFAULT_SIDER_ITEMS,
  siderSecondaryItems = DEFAULT_SIDER_SECONDARY_ITEMS,
  activeKey = "play",
  onNavigate,
  siderExtra,
  siderFooter,
}: AppLayoutProps) {
  useEffect(() => {
    void revealMainWindow();
  }, []);

  return (
    <div className="app-shell">
      <Header
        title={title}
        items={headerItems}
        activeKey={activeKey}
        onNavigate={onNavigate}
      />
      <div className="app-body">
        <SiderMenu
          items={siderItems}
          secondaryItems={siderSecondaryItems}
          activeKey={activeKey}
          onSelect={onNavigate}
          extra={siderExtra}
          footer={siderFooter}
        />
        <main className="app-main">{children}</main>
      </div>
    </div>
  );
}

export default AppLayout;
