import { ChevronDown } from "lucide-react";
import styles from "./uiPrimitives.module.css";

export type AccordionSettingProps = {
  label: string;
  className?: string;
};

export function AccordionSetting({ label, className }: AccordionSettingProps) {
  const classes = [styles.accordionRow, className].filter(Boolean).join(" ");
  return (
    <button type="button" className={classes}>
      <span>{label}</span>
      <ChevronDown className={styles.chevron} size={18} strokeWidth={2} aria-hidden />
    </button>
  );
}
