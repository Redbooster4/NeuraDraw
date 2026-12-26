import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import { cn } from "@/lib/utils";

const TooltipProvider = BaseTooltip.Provider;

function Tooltip({ children, content, shortcut, side = "right", sideOffset = 8, disabled = false }) {
  if (disabled || !content) return children;

  return (
    <BaseTooltip.Root>
      <BaseTooltip.Trigger render={children} />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner side={side} sideOffset={sideOffset} className="z-[110]">
          <BaseTooltip.Popup
            className={cn(
              "inline-flex items-center gap-2 rounded-[10px] border-[2.5px] border-tooltip-border bg-tooltip-bg px-2.5 py-1.5 font-sans text-xs font-bold text-tooltip-fg shadow-toy-xs transition-[transform,opacity] duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0"
            )}
          >
            <span>{content}</span>
            {shortcut && (
              <kbd className="rounded-[5px] border border-tooltip-fg/35 bg-tooltip-fg/12 px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none text-sun">
                {shortcut}
              </kbd>
            )}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}

export { TooltipProvider, Tooltip };
