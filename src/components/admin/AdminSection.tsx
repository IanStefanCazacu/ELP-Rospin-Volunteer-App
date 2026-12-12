import type { ReactNode } from 'react';

/**
 * One admin tool as its own collapsible card, closed by default. Native <details>/<summary>:
 * keyboard and screen-reader accessible without JavaScript; the heading stays in the outline.
 */
export function AdminSection({ id, title, intro, children, defaultOpen = false }: {
  id: string;
  title: string;
  intro?: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <details className="card admin-section" id={id} open={defaultOpen}>
      <summary className="admin-section__summary">
        <span className="admin-section__text">
          <h2 id={`${id}-heading`}>{title}</h2>
          {intro && <span className="muted admin-section__intro">{intro}</span>}
        </span>
        <span className="admin-section__chevron" aria-hidden="true" />
      </summary>
      <div className="admin-section__body stack">{children}</div>
    </details>
  );
}
