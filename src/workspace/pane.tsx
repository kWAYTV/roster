import type { ReactNode } from "react";

import styles from "./workspace.module.css";

export function PaneHead({
  leading,
  title,
  subtitle,
  actions,
}: {
  actions?: ReactNode;
  leading?: ReactNode;
  subtitle?: ReactNode;
  title: ReactNode;
}) {
  return (
    <header className={styles.head}>
      {leading}
      <div className={styles.headText}>
        <h2 className={styles.title}>{title}</h2>
        {subtitle ? <div className={styles.subtitle}>{subtitle}</div> : null}
      </div>
      {actions ? <div className={styles.headActions}>{actions}</div> : null}
    </header>
  );
}

export function PaneBody({ children }: { children: ReactNode }) {
  return <div className={styles.body}>{children}</div>;
}

export function Section({
  title,
  aside,
  children,
}: {
  aside?: ReactNode;
  children?: ReactNode;
  title: string;
}) {
  return (
    <section aria-label={title} className={styles.section}>
      <div className={styles.sectionHead}>
        <h3 className={styles.sectionTitle}>{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Facts({ children }: { children: ReactNode }) {
  return <dl className={styles.facts}>{children}</dl>;
}

export function Fact({
  label,
  children,
  title,
}: {
  children: ReactNode;
  label: string;
  title?: string;
}) {
  return (
    <>
      <dt>{label}</dt>
      <dd title={title}>{children}</dd>
    </>
  );
}
