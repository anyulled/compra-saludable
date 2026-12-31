import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const alertVariants = cva(
  "relative flex w-full items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[13px] leading-snug [&_svg]:mt-0.5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border-border bg-secondary/70 text-foreground",
        warning: "border-[#e5d29c] bg-[#fcf3df] text-[#6b4b12]",
        destructive: "border-[#f0dfd8] bg-[#fff1ed] text-destructive",
        success: "border-[#c7ddc9] bg-[#edf5ee] text-[#275840]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

type AlertProps = React.ComponentProps<"div"> &
  VariantProps<typeof alertVariants>;

function Alert({ className, variant, role = "status", ...props }: AlertProps) {
  return (
    <div
      data-slot="alert"
      role={role}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn("flex-1 text-[13px] leading-snug", className)}
      {...props}
    />
  );
}

export { Alert, AlertDescription, alertVariants };
