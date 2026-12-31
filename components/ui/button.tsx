import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "../../lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg text-[13px] font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:bg-[#e6eae4] disabled:text-[#4f5f55] disabled:border-[#ccd3ca] disabled:opacity-100 [&_svg]:pointer-events-none [&_svg]:shrink-0 cursor-pointer disabled:cursor-not-allowed",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-[#244b38]",
        secondary:
          "border border-input bg-[#f5f8f3] text-accent-foreground hover:bg-[#e8f0e4]",
        outline:
          "border border-input bg-card text-foreground hover:bg-muted/60",
        ghost: "text-foreground hover:bg-muted/70",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-[#70251b]",
        destructiveOutline:
          "border border-[#e3c2bc] bg-[#faece7] text-destructive hover:bg-[#f3dcd4] hover:text-[#70251b]",
        link: "text-accent-foreground underline-offset-4 hover:underline p-0 h-auto",
      },
      size: {
        default: "h-9 max-[650px]:min-h-11 px-3.5 py-2",
        sm: "h-8 max-[650px]:min-h-11 rounded-md px-2.5 text-xs",
        lg: "h-10 max-[650px]:min-h-11 rounded-lg px-5 text-sm",
        icon: "size-9 max-[650px]:size-11 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  };

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  type = "button",
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      type={asChild ? undefined : type}
      {...props}
    />
  );
}

export { Button, buttonVariants };
