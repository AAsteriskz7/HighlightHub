import styles from "./uiPrimitives.module.css";

export type GridButtonProps = {
  label: string;
  active?: boolean;
  className?: string;
  tile?: boolean;
};

export function GridButton({
  label,
  active,
  className,
  tile,
}: GridButtonProps) {
  const base = tile
    ? active
      ? styles.gridBtnTileActive
      : styles.gridBtnTile
    : active
      ? styles.gridBtnActive
      : styles.gridBtn;
  const classes = [base, className].filter(Boolean).join(" ");
  return (
    <button
      type="button"
      className={classes}
      aria-pressed={active ?? false}
    >
      {label}
    </button>
  );
}
