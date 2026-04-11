"use client";

import { Sparkles } from "lucide-react";
import styles from "./uiPrimitives.module.css";

export type ActionPillProps = {
  className?: string;
  /** When true, the primary action is available (full accent + pulse). */
  ready?: boolean;
  onStartProcessing?: () => void;
};

export function ActionPill({
  className,
  ready = false,
  onStartProcessing,
}: ActionPillProps) {
  const classes = [
    styles.actionPill,
    !ready && styles.actionPillDisabled,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const squareClasses = [
    styles.actionSquare,
    ready && styles.actionSquareReady,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes}>
      <span className={styles.actionLabel}>Start processing</span>
      <button
        type="button"
        className={squareClasses}
        aria-label="Start processing"
        disabled={!ready}
        onClick={() => {
          if (ready) onStartProcessing?.();
        }}
      >
        <span className={styles.actionSquareIcon}>
          <Sparkles size={18} strokeWidth={2} aria-hidden />
        </span>
      </button>
    </div>
  );
}
