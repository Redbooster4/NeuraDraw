import { Popover as BasePopover } from "@base-ui/react/popover";
import { cn } from "@/lib/utils";

const Popover = BasePopover.Root;
const PopoverTrigger = BasePopover.Trigger;
const PopoverClose = BasePopover.Close;

function PopoverContent({ className, side = "right", align = "center", sideOffset = 10, children }) {
  return (
    <BasePopover.Portal>
      <BasePopover.Positioner side={side} align={align} sideOffset={sideOffset} className="z-[100]">
        <BasePopover.Popup
          className={cn(
            "rounded-[12px] border-[3px] border-frame bg-paper p-3 text-ink shadow-toy-md outline-none transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.34,1.56,0.64,1)] data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
            className
          )}
        >
          {children}
        </BasePopover.Popup>
      </BasePopover.Positioner>
    </BasePopover.Portal>
  );
}

export { Popover, PopoverTrigger, PopoverClose, PopoverContent };
