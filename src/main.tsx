import { ThemeProvider, ToastProvider } from 'puxel';
import "puxel/puxel.css";
import "./app.css";
import { I18nProvider } from "@lingui/react";
import { RouterProvider } from "@tanstack/react-router";
import React from "react";
import ReactDOM from "react-dom/client";
import { ProfileProvider } from "@/features/profiles";
import { InstanceProvider } from "@/features/instances";
import { i18n } from "@/i18n";
import { router } from "./router";


const appTitle = import.meta.env.VITE_APP_TITLE;
if (appTitle) {
  document.title = appTitle;
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <I18nProvider i18n={i18n}>
      <ThemeProvider defaultTheme="paper">
        <ToastProvider>
          <ProfileProvider>
            <InstanceProvider>
              <RouterProvider router={router} />
            </InstanceProvider>
          </ProfileProvider>
        </ToastProvider>
      </ThemeProvider>
    </I18nProvider>
  </React.StrictMode>,
);
