import { useCallback, useState } from "react";
import { Eraser, Trash2 } from "lucide-react";
import { BRUSH_TYPES, DEFAULT_PAINT_POTS } from "@/lib/brushes";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "@/lib/canvasMath";
import { useCanvas } from "@/hooks/useCanvas";
import { BrushPreview } from "./BrushPreview";
import { cn } from "@/lib/utils";

const DOODLE_COLORS = DEFAULT_PAINT_POTS.slice(0, 6);

export function DoodlePad({ onActivityChange }) {
  const [color, setColor] = useState("#1B1B1F");
  const [brushType, setBrushType] = useState("normal");
  const [isEraser, setIsEraser] = useState(false);
  const [hasInk, setHasInk] = useState(false);

  const handleStrokeStart = useCallback(() => {
    setHasInk(true);
    onActivityChange?.(true);
  }, [onActivityChange]);

  const handleStrokeEnd = useCallback(() => {
    onActivityChange?.(false);
  }, [onActivityChange]);

  const { containerRef, canvasRef, ctxRef, cursorRingRef, displaySize, pointerHandlers } = useCanvas({
    color,
    brushSize: isEraser ? 28 : 12,
    brushType,
    isEraser,
    enabled: true,
    onStrokeStart: handleStrokeStart,
    onStrokeEnd: handleStrokeEnd,
  });

  const handleClear = () => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.restore();
    setHasInk(false);
  };

  return (
    <div className="flex w-full flex-col items-center justify-center gap-3">
      <div
        ref={containerRef}
        className="relative flex w-full items-center justify-center p-1"
        style={{ height: "min(460px, 60dvh)" }}
      >
        <div
          className="canvas-sheet relative overflow-hidden"
          style={{ width: displaySize.width, height: displaySize.height }}
        >
          {!hasInk && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center select-none">
              <p className="font-display text-2xl font-bold text-[#1B1B1F]/40">Try drawing here</p>
              <p className="text-sm font-bold text-[#4A4A55]/75">
                Local scratch pad — nothing is saved or sent
              </p>
            </div>
          )}
          <canvas
            ref={canvasRef}
            aria-label="Local scratch drawing pad"
            className="block h-full w-full cursor-crosshair touch-none"
            {...pointerHandlers}
          />
          <div
            ref={cursorRingRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 rounded-full border-2 border-[#1B1B1F] opacity-0"
          />
        </div>
      </div>

      {/* Compact tactile scratch bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border-[3px] border-frame bg-paper p-2.5 shadow-toy-sm">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Scratch pad colors">
          {DOODLE_COLORS.map((pot) => {
            const active = !isEraser && color === pot.value;
            return (
              <button
                key={pot.value}
                type="button"
                aria-label={`Color ${pot.name}`}
                aria-pressed={active}
                onClick={() => {
                  setColor(pot.value);
                  setIsEraser(false);
                }}
                className={cn(
                  "relative h-9 w-9 cursor-pointer rounded-full border-[2.5px] border-frame shadow-toy-xs transition-transform hover:-translate-y-0.5 hover:scale-105 active:scale-90",
                  active && "ring-[3px] ring-ocean-ink ring-offset-2 ring-offset-paper"
                )}
                style={{ backgroundColor: pot.value }}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[6px] top-[5px] h-1.5 w-2 -rotate-12 rounded-full bg-canvas-paper opacity-55"
                />
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {BRUSH_TYPES.map((brush) => {
            const active = !isEraser && brushType === brush.id;
            return (
              <button
                key={brush.id}
                type="button"
                onClick={() => {
                  setBrushType(brush.id);
                  setIsEraser(false);
                }}
                aria-label={brush.label}
                aria-pressed={active}
                title={brush.label}
                className={cn(
                  "inline-flex h-[44px] w-[46px] cursor-pointer items-center justify-center rounded-[10px] border-[2.5px] bg-canvas-paper transition-colors",
                  active
                    ? "border-frame ring-[2.5px] ring-ocean-ink ring-inset shadow-toy-xs"
                    : "border-frame/60 hover:border-frame"
                )}
              >
                <BrushPreview type={brush.id} color={color} className="h-4 w-7" />
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setIsEraser((v) => !v)}
            aria-label="Eraser"
            aria-pressed={isEraser}
            title="Eraser"
            className={cn(
              "inline-flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[10px] border-[2.5px] border-frame transition-colors",
              isEraser
                ? "bg-sun text-on-accent shadow-toy-xs"
                : "bg-paper-warm text-ink hover:bg-paper-edge"
            )}
          >
            <Eraser className="h-4 w-4" strokeWidth={2.6} />
          </button>

          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear scratch pad"
            title="Clear"
            className="inline-flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[10px] border-[2.5px] border-frame bg-tomato-wash text-tomato-ink hover:bg-tomato hover:text-on-accent"
          >
            <Trash2 className="h-4 w-4" strokeWidth={2.6} />
          </button>
        </div>
      </div>
    </div>
  );
}
