import { useCallback, useState } from "react";
import { motion } from "motion/react";
import { Eraser, Paintbrush, Palette, Plus, Redo2, SlidersHorizontal, Undo2 } from "lucide-react";
import { BRUSH_TYPES, DEFAULT_PAINT_POTS, MAX_BRUSH_SIZE, MIN_BRUSH_SIZE } from "@/lib/brushes";
import { SPRING_BOUNCY, SPRING_TACTILE } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { BrushPreview } from "./BrushPreview";
import { Slider } from "@/components/ui/slider";
import { Tooltip } from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const RECENT_COLORS_KEY = "neuradraw:recentColors";

function loadRecentColors() {
  try {
    const raw = localStorage.getItem(RECENT_COLORS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveRecentColors(colors) {
  try {
    localStorage.setItem(RECENT_COLORS_KEY, JSON.stringify(colors.slice(0, 5)));
  } catch {
    // Ignore storage quota / privacy errors.
  }
}

function PaintPot({ color, name, active, onClick, size = "md" }) {
  const isDark = color === "#1B1B1F" || color === "#1267D6" || color === "#7C4A2D";
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ scale: 1.08, y: -1.5 }}
      whileTap={{ scale: 0.86 }}
      transition={SPRING_TACTILE}
      aria-label={`Paint color ${name}`}
      aria-pressed={active}
      title={name}
      className={cn(
        "relative shrink-0 cursor-pointer rounded-full border-frame shadow-toy-xs transition-shadow duration-100",
        size === "md" ? "h-[44px] w-[44px] border-[2.5px]" : "h-[30px] w-[30px] border-2",
        active && "ring-[3px] ring-ocean-ink ring-offset-2 ring-offset-paper"
      )}
      style={{ backgroundColor: color }}
    >
      {/* Flat ceramic specular rim dot */}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute rounded-full opacity-55",
          size === "md" ? "left-[8px] top-[7px] h-2 w-2.5 -rotate-12 bg-paper" : "left-[5px] top-[4px] h-1.5 w-1.5 bg-paper",
          color === "#FFFFFF" && "opacity-0"
        )}
      />
      {active && (
        <motion.span
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={SPRING_BOUNCY}
          aria-hidden="true"
          className={cn(
            "absolute inset-0 m-auto rounded-full border-2",
            size === "md" ? "h-2.5 w-2.5" : "h-2 w-2",
            isDark ? "border-paper bg-paper" : "border-ink bg-ink"
          )}
        />
      )}
    </motion.button>
  );
}

function ColorGrid({ color, onSelectColor, recentColors, onPickCustom }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-5 gap-2">
        {DEFAULT_PAINT_POTS.map((pot) => (
          <PaintPot
            key={pot.value}
            color={pot.value}
            name={pot.name}
            active={color.toLowerCase() === pot.value.toLowerCase()}
            onClick={() => onSelectColor(pot.value)}
            size="md"
          />
        ))}
      </div>

      {recentColors.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t-[2px] border-paper-edge pt-2.5">
          <span className="text-xs font-extrabold text-ink-muted">Recent</span>
          <div className="flex flex-wrap gap-2">
            {recentColors.map((hex) => (
              <PaintPot
                key={hex}
                color={hex}
                name={hex}
                active={color.toLowerCase() === hex.toLowerCase()}
                onClick={() => onSelectColor(hex)}
                size="sm"
              />
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 border-t-[2px] border-paper-edge pt-2.5">
        <span className="text-xs font-extrabold text-ink-muted">Custom</span>
        <label className="relative inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[10px] border-[2px] border-frame bg-paper-warm px-3 py-1 font-mono text-xs font-bold text-ink shadow-toy-xs hover:bg-sun-wash">
          <Plus className="h-4 w-4" strokeWidth={2.75} />
          <span className="uppercase">{color}</span>
          <input
            type="color"
            aria-label="Pick custom paint color"
            value={color}
            onChange={(e) => onPickCustom(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
      </div>
    </div>
  );
}

export function ToolDock({
  color,
  onColorChange,
  brushSize,
  onBrushSizeChange,
  brushType,
  onBrushTypeChange,
  isEraser,
  onSetEraser,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onToolSound,
}) {
  const [recentColors, setRecentColors] = useState(() => loadRecentColors());

  const selectColor = useCallback(
    (nextColor, remember = false) => {
      onColorChange(nextColor);
      onSetEraser(false);
      onToolSound?.();
      if (remember) {
        setRecentColors((prev) => {
          const isDefault = DEFAULT_PAINT_POTS.some(
            (p) => p.value.toLowerCase() === nextColor.toLowerCase()
          );
          if (isDefault) return prev;
          const next = [nextColor, ...prev.filter((c) => c.toLowerCase() !== nextColor.toLowerCase())].slice(0, 5);
          saveRecentColors(next);
          return next;
        });
      }
    },
    [onColorChange, onSetEraser, onToolSound]
  );

  const liveDotSize = Math.max(6, Math.min(34, Math.round(brushSize * 0.45 + 4)));

  return (
    <>
      {/* Desktop Left Floating Artist Caddy (2-column compact grid on short landscape phones) */}
      <aside
        aria-label="Drawing tools"
        className="hidden md:flex max-h-full w-[92px] shrink-0 flex-col items-center gap-2.5 self-center rounded-[14px] border-[3px] border-frame bg-paper p-2.5 shadow-toy-md [@media(max-height:560px)]:w-[114px] [@media(max-height:560px)]:gap-2 [@media(max-height:560px)]:p-2"
      >
        {/* Brush / Eraser toggle + Undo/Redo */}
        <div className="flex w-full flex-col gap-1.5 rounded-[10px] bg-paper-edge/65 p-1 [@media(max-height:560px)]:flex-row">
          <Tooltip content="Brush" shortcut="B">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={SPRING_TACTILE}
              onClick={() => {
                onSetEraser(false);
                onToolSound?.();
              }}
              aria-label="Brush"
              aria-pressed={!isEraser}
              className={cn(
                "relative flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[8px] transition-colors",
                !isEraser ? "text-on-ocean" : "text-ink hover:bg-paper/70"
              )}
            >
              {!isEraser && (
                <motion.span
                  layoutId="desktop-mode-indicator"
                  transition={SPRING_BOUNCY}
                  className="absolute inset-0 rounded-[8px] border-2 border-frame bg-ocean shadow-toy-xs"
                />
              )}
              <Paintbrush className="relative z-10 h-5 w-5" strokeWidth={2.6} />
            </motion.button>
          </Tooltip>

          <Tooltip content="Eraser" shortcut="E">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={SPRING_TACTILE}
              onClick={() => {
                onSetEraser(true);
                onToolSound?.();
              }}
              aria-label="Eraser"
              aria-pressed={isEraser}
              className={cn(
                "relative flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[8px] transition-colors",
                isEraser ? "text-on-accent" : "text-ink hover:bg-paper/70"
              )}
            >
              {isEraser && (
                <motion.span
                  layoutId="desktop-mode-indicator"
                  transition={SPRING_BOUNCY}
                  className="absolute inset-0 rounded-[8px] border-2 border-frame bg-sun shadow-toy-xs"
                />
              )}
              <Eraser className="relative z-10 h-5 w-5" strokeWidth={2.6} />
            </motion.button>
          </Tooltip>
        </div>

        {/* Per-user Undo / Redo */}
        {(onUndo || onRedo) && (
          <div className="grid w-full grid-cols-2 gap-1 [@media(max-height:560px)]:hidden">
            <Tooltip content="Undo your stroke" shortcut="Ctrl+Z">
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                aria-label="Undo"
                className="flex h-[36px] cursor-pointer items-center justify-center rounded-[8px] border-2 border-frame bg-paper-warm text-ink shadow-toy-xs hover:bg-sun-wash disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
              >
                <Undo2 className="h-4 w-4" strokeWidth={2.6} />
              </button>
            </Tooltip>
            <Tooltip content="Redo" shortcut="Ctrl+Y">
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                aria-label="Redo"
                className="flex h-[36px] cursor-pointer items-center justify-center rounded-[8px] border-2 border-frame bg-paper-warm text-ink shadow-toy-xs hover:bg-sun-wash disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
              >
                <Redo2 className="h-4 w-4" strokeWidth={2.6} />
              </button>
            </Tooltip>
          </div>
        )}

        {/* 4 Brush Types shown as animated stroke previews on crisp mini paper swatches */}
        <div
          className="grid w-full grid-cols-1 gap-1.5 [@media(max-height:560px)]:grid-cols-2"
          role="group"
          aria-label="Brush style"
        >
          {BRUSH_TYPES.map((brush) => {
            const active = !isEraser && brushType === brush.id;
            return (
              <Tooltip key={brush.id} content={brush.label} shortcut={brush.shortcut}>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  transition={SPRING_TACTILE}
                  onClick={() => {
                    onBrushTypeChange(brush.id);
                    onSetEraser(false);
                    onToolSound?.();
                  }}
                  aria-label={brush.label}
                  aria-pressed={active}
                  className={cn(
                    "relative flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[9px] border-2 transition-colors bg-canvas-paper",
                    active
                      ? "border-frame shadow-toy-xs"
                      : "border-frame/45 hover:border-frame"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="desktop-brush-indicator"
                      transition={SPRING_BOUNCY}
                      className="pointer-events-none absolute inset-0 rounded-[7px] ring-[2.5px] ring-ocean-ink ring-inset"
                    />
                  )}
                  <motion.span
                    animate={active ? { scale: 1.08 } : { scale: 1 }}
                    transition={SPRING_BOUNCY}
                  >
                    <BrushPreview type={brush.id} color={isEraser ? "#4A4A55" : color} />
                  </motion.span>
                </motion.button>
              </Tooltip>
            );
          })}
        </div>

        <div className="h-[2px] w-full rounded-full bg-paper-edge" />

        {/* Size & Paint Triggers (side-by-side on short landscape!) */}
        <div className="flex w-full flex-col gap-2 [@media(max-height:560px)]:flex-row [@media(max-height:560px)]:gap-1.5">
          {/* Brush Size live dot + Popover Slider */}
          <Popover>
            <Tooltip content="Brush size" shortcut="[ ]">
              <PopoverTrigger
                aria-label={`Brush size ${brushSize} pixels`}
                className="flex h-[52px] w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[10px] border-2 border-frame bg-paper-warm text-ink shadow-toy-xs toy-pressable [@media(max-height:560px)]:h-[48px]"
              >
                <span className="flex h-[24px] w-[24px] items-center justify-center">
                  <motion.span
                    animate={{
                      width: Math.min(24, liveDotSize),
                      height: Math.min(24, liveDotSize),
                    }}
                    transition={SPRING_TACTILE}
                    className="rounded-full border-2 border-[#1B1B1F]"
                    style={{ backgroundColor: isEraser ? "#FFFFFF" : color }}
                  />
                </span>
                <span className="font-mono text-[11px] font-bold leading-none tabular-nums">
                  {brushSize}px
                </span>
              </PopoverTrigger>
            </Tooltip>
            <PopoverContent side="right" className="w-[230px]">
              <div className="flex items-center justify-between gap-2 pb-1">
                <span className="font-display text-sm font-bold text-ink">Brush size</span>
                <span className="font-mono text-xs font-bold tabular-nums text-ink-muted">
                  {brushSize}px
                </span>
              </div>
              <div className="my-1.5 flex h-[48px] items-center justify-center rounded-[10px] border-2 border-frame bg-canvas-paper">
                <motion.span
                  animate={{ width: liveDotSize, height: liveDotSize }}
                  transition={SPRING_TACTILE}
                  className="rounded-full border-[2.5px] border-[#1B1B1F]"
                  style={{ backgroundColor: isEraser ? "#FFFFFF" : color }}
                />
              </div>
              <Slider
                value={brushSize}
                onValueChange={(val) => onBrushSizeChange(Array.isArray(val) ? val[0] : val)}
                min={MIN_BRUSH_SIZE}
                max={MAX_BRUSH_SIZE}
                aria-label="Brush size"
              />
            </PopoverContent>
          </Popover>

          {/* Paint Pots Popover */}
          <Popover>
            <Tooltip content="Paint pots">
              <PopoverTrigger
                aria-label={`Paint color ${color}`}
                className="flex h-[48px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border-2 border-frame bg-paper-warm shadow-toy-xs toy-pressable"
              >
                <span
                  className="relative h-6 w-6 rounded-full border-2 border-frame"
                  style={{ backgroundColor: color }}
                >
                  <span
                    aria-hidden="true"
                    className="absolute left-1 top-1 h-1.5 w-1.5 rounded-full bg-paper opacity-55"
                  />
                </span>
                <Palette className="h-4 w-4 text-ink [@media(max-height:560px)]:hidden" strokeWidth={2.5} />
              </PopoverTrigger>
            </Tooltip>
            <PopoverContent side="right" align="end" className="w-[280px]">
              <ColorGrid
                color={color}
                onSelectColor={(c) => selectColor(c, false)}
                recentColors={recentColors}
                onPickCustom={(c) => selectColor(c, true)}
              />
            </PopoverContent>
          </Popover>
        </div>

        {/* Sculpted Quick-Pick Ceramic Paint Pots */}
        <div className="grid grid-cols-2 gap-1.5 pt-0.5 [@media(max-height:560px)]:hidden">
          {DEFAULT_PAINT_POTS.slice(0, 6).map((pot) => (
            <PaintPot
              key={pot.value}
              color={pot.value}
              name={pot.name}
              active={!isEraser && color.toLowerCase() === pot.value.toLowerCase()}
              onClick={() => selectColor(pot.value, false)}
              size="sm"
            />
          ))}
        </div>
      </aside>

      {/* Mobile Bottom Compact Tool Dock */}
      <nav
        aria-label="Drawing tools"
        className="flex md:hidden w-full shrink-0 items-center justify-between gap-2 rounded-[14px] border-[3px] border-frame bg-paper px-2.5 py-2 shadow-toy-md"
      >
        <div className="flex items-center gap-1 rounded-[10px] bg-paper-edge/65 p-1">
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            transition={SPRING_TACTILE}
            onClick={() => {
              onSetEraser(false);
              onToolSound?.();
            }}
            aria-label="Brush"
            aria-pressed={!isEraser}
            className={cn(
              "inline-flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[8px]",
              !isEraser ? "border-2 border-frame bg-ocean text-on-ocean shadow-toy-xs" : "text-ink"
            )}
          >
            <Paintbrush className="h-5 w-5" strokeWidth={2.6} />
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            transition={SPRING_TACTILE}
            onClick={() => {
              onSetEraser(true);
              onToolSound?.();
            }}
            aria-label="Eraser"
            aria-pressed={isEraser}
            className={cn(
              "inline-flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[8px]",
              isEraser ? "border-2 border-frame bg-sun text-on-accent shadow-toy-xs" : "text-ink"
            )}
          >
            <Eraser className="h-5 w-5" strokeWidth={2.6} />
          </motion.button>
        </div>

        {/* Brush Style Tray */}
        <Popover>
          <PopoverTrigger
            aria-label="Choose brush style"
            className="inline-flex h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border-2 border-frame bg-canvas-paper px-2.5 shadow-toy-xs toy-pressable"
          >
            <BrushPreview type={brushType} color={isEraser ? "#4A4A55" : color} className="h-5 w-8" />
          </PopoverTrigger>
          <PopoverContent side="top" align="center" className="w-[240px]">
            <p className="mb-2 font-display text-sm font-bold text-ink">Brush style</p>
            <div className="grid grid-cols-2 gap-2">
              {BRUSH_TYPES.map((brush) => {
                const active = !isEraser && brushType === brush.id;
                return (
                  <button
                    key={brush.id}
                    type="button"
                    onClick={() => {
                      onBrushTypeChange(brush.id);
                      onSetEraser(false);
                      onToolSound?.();
                    }}
                    className={cn(
                      "flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-[10px] border-2 px-2 py-1.5",
                      active
                        ? "border-frame bg-sun text-on-accent shadow-toy-xs"
                        : "border-frame/40 bg-canvas-paper text-[#1B1B1F]"
                    )}
                  >
                    <BrushPreview type={brush.id} color={color} className="h-4 w-9" />
                    <span className="font-display text-xs font-semibold">{brush.label}</span>
                  </button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>

        {/* Brush Size Tray */}
        <Popover>
          <PopoverTrigger
            aria-label={`Brush size ${brushSize} pixels`}
            className="inline-flex h-[44px] min-w-[66px] cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border-2 border-frame bg-paper-warm px-2 shadow-toy-xs toy-pressable"
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" strokeWidth={2.5} />
            <span className="font-mono text-xs font-bold tabular-nums">{brushSize}</span>
          </PopoverTrigger>
          <PopoverContent side="top" align="center" className="w-[230px]">
            <div className="flex items-center justify-between gap-2 pb-1">
              <span className="font-display text-sm font-bold text-ink">Brush size</span>
              <span className="font-mono text-xs font-bold tabular-nums text-ink-muted">
                {brushSize}px
              </span>
            </div>
            <div className="my-1.5 flex h-[44px] items-center justify-center rounded-[10px] border-2 border-frame bg-canvas-paper">
              <span
                className="rounded-full border-[2.5px] border-[#1B1B1F]"
                style={{
                  width: `${liveDotSize}px`,
                  height: `${liveDotSize}px`,
                  backgroundColor: isEraser ? "#FFFFFF" : color,
                }}
              />
            </div>
            <Slider
              value={brushSize}
              onValueChange={(val) => onBrushSizeChange(Array.isArray(val) ? val[0] : val)}
              min={MIN_BRUSH_SIZE}
              max={MAX_BRUSH_SIZE}
              aria-label="Brush size"
            />
          </PopoverContent>
        </Popover>

        {/* Mobile quick Undo */}
        {onUndo && (
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            className="inline-flex h-[44px] w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-[10px] border-2 border-frame bg-paper-warm text-ink shadow-toy-xs disabled:opacity-40"
          >
            <Undo2 className="h-4 w-4" strokeWidth={2.6} />
          </button>
        )}

        {/* Paint Pots Tray */}
        <Popover>
          <PopoverTrigger
            aria-label={`Paint color ${color}`}
            className="inline-flex h-[44px] w-[48px] cursor-pointer items-center justify-center rounded-[10px] border-2 border-frame bg-paper-warm shadow-toy-xs toy-pressable"
          >
            <span
              className="relative h-6 w-6 rounded-full border-2 border-frame"
              style={{ backgroundColor: color }}
            >
              <span
                aria-hidden="true"
                className="absolute left-1 top-1 h-1.5 w-1.5 rounded-full bg-paper opacity-55"
              />
            </span>
          </PopoverTrigger>
          <PopoverContent side="top" align="end" className="w-[280px]">
            <ColorGrid
              color={color}
              onSelectColor={(c) => selectColor(c, false)}
              recentColors={recentColors}
              onPickCustom={(c) => selectColor(c, true)}
            />
          </PopoverContent>
        </Popover>
      </nav>
    </>
  );
}
