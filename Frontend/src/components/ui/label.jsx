import { cn } from "@/lib/utils";

function Label({ className, ...props }) {
  return (
    <label
      className={cn("block text-sm font-extrabold leading-none text-ink select-none", className)}
      {...props}
    />
  );
}

export { Label };
