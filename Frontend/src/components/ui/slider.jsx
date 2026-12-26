import { Slider as BaseSlider } from "@base-ui/react/slider";
import { cn } from "@/lib/utils";

function Slider({
  className,
  value,
  onValueChange,
  min = 1,
  max = 80,
  step = 1,
  "aria-label": ariaLabel,
  ...props
}) {
  return (
    <BaseSlider.Root
      value={value}
      onValueChange={onValueChange}
      min={min}
      max={max}
      step={step}
      className={cn("relative flex w-full touch-none select-none items-center py-2", className)}
      {...props}
    >
      <BaseSlider.Control className="flex w-full cursor-pointer items-center py-2">
        <BaseSlider.Track className="relative h-3.5 w-full overflow-hidden rounded-full border-[2.5px] border-frame bg-paper-edge">
          <BaseSlider.Indicator className="h-full rounded-full bg-ocean" />
        </BaseSlider.Track>
        <BaseSlider.Thumb
          aria-label={ariaLabel}
          className="block h-6 w-6 rounded-full border-[3px] border-frame bg-sun shadow-toy-xs outline-none transition-transform duration-100 hover:scale-110 active:scale-95 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ocean-ink"
        />
      </BaseSlider.Control>
    </BaseSlider.Root>
  );
}

export { Slider };
