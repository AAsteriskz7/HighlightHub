import { PanelGlass, type PanelGlassProps } from "./PanelGlass";
import styles from "./uiPrimitives.module.css";

export function SidebarContainer({
  className,
  children,
  ...rest
}: PanelGlassProps) {
  const classes = [styles.sidebarContainer, className]
    .filter(Boolean)
    .join(" ");
  return (
    <PanelGlass className={classes} {...rest}>
      {children}
    </PanelGlass>
  );
}
