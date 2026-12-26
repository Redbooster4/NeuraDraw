import { Menu as BaseMenu } from "@base-ui/react/menu";
import { cn } from "@/lib/utils";

const DropdownMenu = BaseMenu.Root;
const DropdownMenuTrigger = BaseMenu.Trigger;

function DropdownMenuContent({ className, side = "bottom", align = "end", sideOffset = 8, children }) {
  return (
    <BaseMenu.Portal>
      <BaseMenu.Positioner side={side} align={align} sideOffset={sideOffset} className="z-[100]">
        <BaseMenu.Popup
          className={cn(
            "min-w-[210px] rounded-[12px] border-[3px] border-frame bg-paper p-1.5 text-ink shadow-toy-md outline-none transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
            className
          )}
        >
          {children}
        </BaseMenu.Popup>
      </BaseMenu.Positioner>
    </BaseMenu.Portal>
  );
}

function DropdownMenuItem({ className, destructive = false, children, ...props }) {
  return (
    <BaseMenu.Item
      className={cn(
        "flex min-h-[44px] w-full cursor-pointer select-none items-center gap-2.5 rounded-[8px] px-3 py-2 font-display text-sm font-semibold outline-none transition-colors duration-100 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-45",
        destructive
          ? "text-tomato-ink data-[highlighted]:bg-tomato data-[highlighted]:text-on-accent"
          : "text-ink data-[highlighted]:bg-sun data-[highlighted]:text-on-accent",
        className
      )}
      {...props}
    >
      {children}
    </BaseMenu.Item>
  );
}

function DropdownMenuSeparator({ className }) {
  return <BaseMenu.Separator className={cn("my-1 h-[2.5px] rounded-full bg-paper-edge", className)} />;
}

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
};
