"use client";

import * as React from "react";
import { Progress as ProgressPrimitive } from "radix-ui";
import { cn } from "../../lib/utils";

type ProgressProps = React.ComponentProps<typeof ProgressPrimitive.Root> & {
  indeterminate?: boolean;
};

function Progress({
  className,
  value,
  indeterminate = false,
  ...props
}: ProgressProps) {
  const safeValue = indeterminate ? null : Math.max(0, Math.min(100, value ?? 0));
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={safeValue}
      className={cn(
        "relative h-2 w-full overflow-hidden rounded-full bg-secondary",
        className,
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className={cn(
          "h-full flex-1 bg-primary transition-transform duration-300 ease-out",
          indeterminate && "w-2/5 animate-pulse rounded-full",
        )}
        style={
          indeterminate
            ? undefined
            : { transform: `translateX(-${100 - (safeValue ?? 0)}%)` }
        }
      />
    </ProgressPrimitive.Root>
  );
}

export { Progress };
