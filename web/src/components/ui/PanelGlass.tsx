import type { HTMLAttributes, ReactNode } from "react";

export type PanelGlassProps = HTMLAttributes<HTMLDivElement> & {
  children?: ReactNode;
};

export function PanelGlass({
  className,
  children,
  ...rest
}: PanelGlassProps) {
  const classes = ["panel-glass", className].filter(Boolean).join(" ");
  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  );
}
