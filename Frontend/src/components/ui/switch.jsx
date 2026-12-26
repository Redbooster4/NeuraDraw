import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { cn } from "@/lib/utils";

function Switch({ className, checked, onCheckedChange, disabled, "aria-label": ariaLabel, ...props }) {
  return (
    <BaseSwitch.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={ariaLabel}
      className={cn(
        "relative inline-flex h-[32px] w-[58px] shrink-0 cursor-pointer items-center rounded-full border-[3px] border-frame p-0.5 shadow-toy-xs transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-65",
        checked ? "bg-tangerine" : "bg-paper-edge",
        className
      )}
      {...props}
    >
      <BaseSwitch.Thumb
        className={cn(
          "block h-[22px] w-[22px] rounded-full border-[2.5px] border-frame bg-canvas-paper transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
          checked ? "translate-x-[26px]" : "translate-x-0"
        )}
      />
    </BaseSwitch.Root>
  );
}

export { Switch };
