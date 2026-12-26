import { useCallback, useEffect, useRef, useState } from "react";
import {
  BACKING_HEIGHT,
  BACKING_SCALE,
  BACKING_WIDTH,
  clientToLogical,
  computeLetterboxSize,
  getDisplayScale,
  nextStrokeSeed,
} from "@/lib/canvasMath";
import { applyBrushSegment, exportCanvasWithWhiteBg } from "@/lib/brushes";

function createStrokeId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function useCanvas({
  color,
  brushSize,
  brushType,
  isEraser,
  enabled = true,
  onStrokeSegment,
  onStrokeStart,
  onStrokeEnd,
  onCursorMove,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const ctxRef = useRef(null);
  const cursorRingRef = useRef(null);

  const isDrawingRef = useRef(false);
  const activePointerIdRef = useRef(null);
  const activeStrokeIdRef = useRef(null);
  const lastPointRef = useRef(null);
  const hasSegmentsRef = useRef(false);
  const lastCursorSentRef = useRef(0);

  const [displaySize, setDisplaySize] = useState({ width: 800, height: 500 });
  const [displayScale, setDisplayScale] = useState(0.5);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = BACKING_WIDTH;
    canvas.height = BACKING_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(BACKING_SCALE, 0, 0, BACKING_SCALE, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctxRef.current = ctx;
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const updateSize = () => {
      const styles = window.getComputedStyle(container);
      const padX = parseFloat(styles.paddingLeft || "0") + parseFloat(styles.paddingRight || "0");
      const padY = parseFloat(styles.paddingTop || "0") + parseFloat(styles.paddingBottom || "0");
      const innerW = Math.max(1, container.clientWidth - padX);
      const innerH = Math.max(1, container.clientHeight - padY);
      const next = computeLetterboxSize(innerW, innerH);
      setDisplaySize(next);
      setDisplayScale(getDisplayScale(next));
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const updateCursorRing = useCallback(
    (clientX, clientY, visible) => {
      const ring = cursorRingRef.current;
      const canvas = canvasRef.current;
      if (!ring || !canvas) return;
      if (!visible) {
        ring.style.opacity = "0";
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const scale = getDisplayScale(rect);
      const diameter = Math.max(6, brushSize * scale);
      ring.style.opacity = "1";
      ring.style.width = `${diameter}px`;
      ring.style.height = `${diameter}px`;
      ring.style.transform = `translate3d(${x - diameter / 2}px, ${y - diameter / 2}px, 0)`;
    },
    [brushSize]
  );

  const handlePointerDown = useCallback(
    (event) => {
      if (!enabled) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (activePointerIdRef.current !== null && activePointerIdRef.current !== event.pointerId) return;

      const canvas = canvasRef.current;
      const ctx = ctxRef.current;
      if (!canvas || !ctx) return;

      event.preventDefault();
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if browser rejects capture on synthetic pointer events.
      }

      const rect = canvas.getBoundingClientRect();
      const point = clientToLogical(event.clientX, event.clientY, rect, { clamp: true });
      const seed = nextStrokeSeed();
      const strokeId = createStrokeId();

      activePointerIdRef.current = event.pointerId;
      activeStrokeIdRef.current = strokeId;
      isDrawingRef.current = true;
      hasSegmentsRef.current = false;
      lastPointRef.current = point;

      onStrokeStart?.({ strokeId });

      applyBrushSegment(ctx, {
        brushType,
        prevPoint: null,
        currentPoint: point,
        brushSize,
        color,
        isEraser,
        seed,
        backingScale: BACKING_SCALE,
      });

      onStrokeSegment?.({
        prevPoint: null,
        currentPoint: point,
        color,
        brushSize,
        brushType,
        isEraser,
        seed,
        strokeId,
      });

      if (event.pointerType === "mouse") {
        updateCursorRing(event.clientX, event.clientY, true);
      }
    },
    [enabled, brushType, brushSize, color, isEraser, onStrokeStart, onStrokeSegment, updateCursorRing]
  );

  const handlePointerMove = useCallback(
    (event) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const point = clientToLogical(event.clientX, event.clientY, rect, { clamp: true });

      if (event.pointerType === "mouse") {
        updateCursorRing(event.clientX, event.clientY, enabled);
      }

      // Throttled live named cursor broadcast (~30Hz max)
      if (onCursorMove) {
        const now = performance.now();
        if (now - lastCursorSentRef.current >= 28) {
          lastCursorSentRef.current = now;
          onCursorMove(point, isDrawingRef.current);
        }
      }

      if (!isDrawingRef.current || activePointerIdRef.current !== event.pointerId) return;
      const ctx = ctxRef.current;
      if (!ctx) return;

      event.preventDefault();
      const prevPoint = lastPointRef.current;
      if (!prevPoint) {
        lastPointRef.current = point;
        return;
      }

      const seed = nextStrokeSeed();
      const strokeId = activeStrokeIdRef.current;
      if (!hasSegmentsRef.current) {
        hasSegmentsRef.current = true;
      }

      applyBrushSegment(ctx, {
        brushType,
        prevPoint,
        currentPoint: point,
        brushSize,
        color,
        isEraser,
        seed,
        backingScale: BACKING_SCALE,
      });

      onStrokeSegment?.({
        prevPoint,
        currentPoint: point,
        color,
        brushSize,
        brushType,
        isEraser,
        seed,
        strokeId,
      });

      lastPointRef.current = point;
    },
    [enabled, brushType, brushSize, color, isEraser, onStrokeSegment, onCursorMove, updateCursorRing]
  );

  const finishStroke = useCallback(
    (event) => {
      if (!isDrawingRef.current) return;
      if (event && activePointerIdRef.current !== null && event.pointerId !== activePointerIdRef.current) {
        return;
      }

      const canvas = canvasRef.current;
      if (canvas && activePointerIdRef.current !== null) {
        try {
          if (canvas.hasPointerCapture(activePointerIdRef.current)) {
            canvas.releasePointerCapture(activePointerIdRef.current);
          }
        } catch {
          // Safe cleanup.
        }
      }

      const hadSegments = hasSegmentsRef.current;
      const strokeId = activeStrokeIdRef.current;
      const finalPoint = lastPointRef.current;
      isDrawingRef.current = false;
      activePointerIdRef.current = null;
      activeStrokeIdRef.current = null;
      lastPointRef.current = null;
      hasSegmentsRef.current = false;

      if (finalPoint && onCursorMove) {
        onCursorMove(finalPoint, false);
      }
      onStrokeEnd?.({ hadSegments, strokeId });
    },
    [onStrokeEnd, onCursorMove]
  );

  const handlePointerLeave = useCallback(
    (event) => {
      if (event.pointerType === "mouse") {
        updateCursorRing(0, 0, false);
      }
    },
    [updateCursorRing]
  );

  const isActivelyDrawing = useCallback(() => isDrawingRef.current && hasSegmentsRef.current, []);

  const exportPNG = useCallback((filenamePrefix = "neuradraw") => {
    const dataUrl = exportCanvasWithWhiteBg(canvasRef.current, "image/png");
    if (!dataUrl) return false;
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `${filenamePrefix}_${new Date().toISOString().replace(/[:.]/g, "-")}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  }, []);

  return {
    containerRef,
    canvasRef,
    ctxRef,
    cursorRingRef,
    displaySize,
    displayScale,
    isActivelyDrawing,
    exportPNG,
    pointerHandlers: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: finishStroke,
      onPointerCancel: finishStroke,
      onPointerLeave: handlePointerLeave,
    },
  };
}
