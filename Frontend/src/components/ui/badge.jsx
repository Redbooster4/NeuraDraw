import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-[8px] border-[2.5px] border-frame px-2.5 py-1 font-display text-xs font-semibold leading-none whitespace-nowrap",
  {
    variants: {
      variant: {
        paper: "bg-paper text-ink",
        sun: "bg-sun text-on-accent",
        leaf: "bg-leaf text-on-accent",
        tangerine: "bg-tangerine text-on-accent",
        tomato: "bg-tomato text-on-accent",
        ocean: "bg-ocean text-on-ocean",
        muted: "bg-paper-edge text-ink",
      },
    },
    defaultVariants: {
      variant: "paper",
    },
  }
);

function Badge({ className, variant, ...props }) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge };
