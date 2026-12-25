import { Button } from "@/ui/primitives/button";

import styles from "./workspace.module.css";

/// Sits under the list while accounts are selected.
export function SelectionBar({
  count,
  onOpen,
  onClear,
}: {
  count: number;
  onClear: () => void;
  onOpen: () => void;
}) {
  return (
    <div className={styles.selectionBar}>
      <span className={styles.selectionCount}>{count} selected</span>
      <Button onClick={onClear} size="sm" variant="ghost">
        Clear
      </Button>
      <Button onClick={onOpen} size="sm">
        Actions
      </Button>
    </div>
  );
}
