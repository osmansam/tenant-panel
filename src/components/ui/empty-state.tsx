import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../utils/cn";

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
  ...props
}: EmptyStateProps) {
  const accessibleName = typeof title === "string" ? title : undefined;

  return (
    <div
      role="status"
      aria-label={accessibleName}
      className={cn(
        "flex min-h-44 flex-col items-center justify-center px-5 py-10 text-center",
        className,
      )}
      {...props}
    >
      {icon && (
        <div
          className="mb-4 flex size-10 items-center justify-center rounded-ui-lg border border-ui-border bg-ui-surface text-ui-muted shadow-ui-sm [&>svg]:size-[18px]"
          aria-hidden="true"
        >
          {icon}
        </div>
      )}
      <h3 className="text-sm font-semibold tracking-tight text-ui-foreground">{title}</h3>
      {description && <div className="mt-1 max-w-sm text-[13px] leading-5 text-ui-muted">{description}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
