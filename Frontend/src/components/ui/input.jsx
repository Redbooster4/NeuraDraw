import { forwardRef } from "react";
import { cn } from "@/lib/utils";

const Input = forwardRef(function Input({ className, type = "text", ...props }, ref) {
  return (
    <input
      ref={ref}
      type={type}
      className={cn(
        "min-h-[46px] w-full rounded-[12px] border-[3px] border-frame bg-paper px-3.5 py-2 text-base font-bold text-ink placeholder:font-semibold placeholder:text-ink-muted/75 shadow-toy-xs transition-[box-shadow,background-color,border-color] duration-150 focus-visible:bg-paper-warm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ocean-ink disabled:cursor-not-allowed disabled:bg-paper-edge disabled:opacity-75",
        className
      )}
      {...props}
    />
  );
});

export { Input };
