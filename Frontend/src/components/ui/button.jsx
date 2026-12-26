import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-[12px] border-[3px] border-frame font-display font-semibold whitespace-nowrap select-none cursor-pointer toy-pressable shadow-toy-sm disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none disabled:translate-x-0 disabled:translate-y-0",
  {
    variants: {
      variant: {
        sun: "bg-sun text-on-accent hover:bg-sun-press",
        paper: "bg-paper text-ink hover:bg-paper-warm",
        tomato: "bg-tomato text-on-accent hover:bg-tomato-press",
        leaf: "bg-leaf text-on-accent hover:bg-leaf-press",
        tangerine: "bg-tangerine text-on-accent hover:bg-tangerine-press",
        ocean: "bg-ocean text-on-ocean hover:bg-ocean-press",
        ink: "bg-ink text-paper hover:opacity-90",
        ghost:
          "border-transparent bg-transparent text-ink shadow-none hover:bg-paper/60 hover:border-frame hover:shadow-toy-xs active:translate-x-[1px] active:translate-y-[1px]",
      },
      size: {
        default: "min-h-[44px] px-4 py-2 text-base leading-none",
        sm: "min-h-[44px] px-3 py-1.5 text-sm leading-none",
        lg: "min-h-[50px] px-6 py-3 text-lg leading-none",
        icon: "h-[44px] w-[44px] p-0",
        "icon-lg": "h-[48px] w-[48px] p-0",
      },
    },
    defaultVariants: {
      variant: "sun",
      size: "default",
    },
  }
);

function Button({ className, variant, size, type = "button", ...props }) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export { Button };
