import styles from "./uiPrimitives.module.css";

export type LinearProgressProps = {
  /** 0–100 */
  value: number;
  className?: string;
  id?: string;
  "aria-label"?: string;
};

export function LinearProgress({
  value,
  className,
  id,
  "aria-label": ariaLabel,
}: LinearProgressProps) {
  const v = Math.min(100, Math.max(0, value));
  const classes = [styles.linearProgressTrack, className].filter(Boolean).join(" ");
  return (
    <div
      id={id}
      className={classes}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v)}
      aria-label={ariaLabel ?? "Progress"}
    >
      <div className={styles.linearProgressFill} style={{ width: `${v}%` }} />
    </div>
  );
}
