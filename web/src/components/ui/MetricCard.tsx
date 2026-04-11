import styles from "./MetricCard.module.css";

export type MetricCardProps = {
  label: string;
  value: string;
  className?: string;
};

export function MetricCard({ label, value, className }: MetricCardProps) {
  const classes = [styles.card, className].filter(Boolean).join(" ");
  return (
    <div className={classes}>
      <span className={styles.label}>{label}</span>
      <span className={styles.value}>{value}</span>
    </div>
  );
}
