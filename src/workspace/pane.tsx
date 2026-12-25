import { createContext, type ReactNode, useContext } from "react";

import { ArrowRightIcon } from "@/ui/icons/arrow-right";
import { IconAction } from "@/ui/widgets/icon-action";

import styles from "./workspace.module.css";

const BackContext = createContext<(() => void) | null>(null);

/// Every page header gets a back button to the account list.
export const BackProvider = BackContext.Provider;

/// A page: fills the window below the toolbar and slides in when opened.
export function Page({ children }: { children: ReactNode }) {
  return <div className={styles.page}>{children}</div>;
}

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
  const back = useContext(BackContext);
  return (
    <header className={styles.head}>
      {back ? (
        <IconAction
          className="text-muted-foreground"
          icon={<ArrowRightIcon className="rotate-180" />}
          iconSize={15}
          label="Back to accounts (Esc)"
          onClick={back}
          size="icon-sm"
          variant="ghost"
        />
      ) : null}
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
