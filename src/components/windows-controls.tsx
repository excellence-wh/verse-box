import { useLingui } from "@lingui/react/macro";
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Button, Icon } from 'puxel';
import { useEffect, useState } from 'react';

function MaximizeIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="miter"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="1" y="1" width="10" height="10" />
    </svg>
  );
}

function RestoreIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="miter"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="1" y="4" width="7" height="7" />
      <path d="M4 4V1h7v7H8" />
    </svg>
  );
}

export function WindowControls() {
  const { t } = useLingui();
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!isTauri()) return;

    const appWindow = getCurrentWindow();
    let disposed = false;
    let unlisten: (() => void) | undefined;

    const syncMaximized = () => {
      appWindow
        .isMaximized()
        .then((value) => {
          if (!disposed) setIsMaximized(value);
        })
        .catch(() => {});
    };

    syncMaximized();
    appWindow
      .onResized(syncMaximized)
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {});

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  if (!isTauri()) return null;

  const appWindow = getCurrentWindow();

  return (
    <div className="app-window-controls" data-tauri-drag-region="false">
      <Button
        variant="ghost"
        icon
        aria-label={t`Minimize`}
        onClick={() => void appWindow.minimize()}
      >
        <Icon name="minus" />
      </Button>
      <Button
        variant="ghost"
        icon
        aria-label={isMaximized ? t`Restore` : t`Maximize`}
        onClick={() => void appWindow.toggleMaximize()}
      >
        {isMaximized ? <RestoreIcon /> : <MaximizeIcon />}
      </Button>
      <Button
        className="app-window-close"
        variant="ghost"
        icon
        aria-label={t`Close`}
        onClick={() => void appWindow.close()}
      >
        <Icon name="times" />
      </Button>
    </div>
  );
}
