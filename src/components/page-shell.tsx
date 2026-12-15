import type { ReactNode } from "react";
import "./page-shell.css";

export interface PageShellProps {
  title: string;
  description: string;
  hint: ReactNode;
  icon?: ReactNode;
}

export function PageShell({ title, description, hint, icon }: PageShellProps) {
  return (
    <section className="page">
      <header className="page-head">
        {icon ? <span className="page-icon">{icon}</span> : null}
        <div className="page-heading">
          <h1 className="page-title">{title}</h1>
          <p className="page-description">{description}</p>
        </div>
      </header>

      <div className="page-empty">{hint}</div>
    </section>
  );
}

export default PageShell;
