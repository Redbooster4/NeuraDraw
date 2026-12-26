import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Pause, Play, RotateCcw } from "lucide-react";
import { BACKING_SCALE, LOGICAL_HEIGHT, LOGICAL_WIDTH } from "@/lib/canvasMath";
import { applyBrushSegment } from "@/lib/brushes";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";

const REPLAY_WIDTH = 960;
const REPLAY_HEIGHT = 600;
const REPLAY_SCALE = REPLAY_WIDTH / LOGICAL_WIDTH;

export function ReplayDialog({ open, onOpenChange, strokes = [] }) {
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const indexRef = useRef(0);

  const flatSegments = useMemo(() => {
    const all = [];
    for (const stroke of strokes) {
      if (!Array.isArray(stroke?.segments)) continue;
      for (const seg of stroke.segments) {
        if (seg?.currentPoint) all.push(seg);
      }
    }
    return all;
  }, [strokes]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(2);
  const [progress, setProgress] = useState(0);
  const [isExporting, setIsExporting] = useState(false);

  const renderUpTo = useCallback(
    (count) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, REPLAY_WIDTH, REPLAY_HEIGHT);
      ctx.setTransform(REPLAY_SCALE, 0, 0, REPLAY_SCALE, 0, 0);

      const safeCount = Math.max(0, Math.min(flatSegments.length, count));
      for (let i = 0; i < safeCount; i++) {
        const seg = flatSegments[i];
        applyBrushSegment(ctx, {
          brushType: seg.brushType,
          prevPoint: seg.prevPoint,
          currentPoint: seg.currentPoint,
          brushSize: seg.brushSize,
          color: seg.color,
          isEraser: seg.isEraser,
          seed: seg.seed ?? 0,
          backingScale: BACKING_SCALE * REPLAY_SCALE,
        });
      }
      ctx.restore();
    },
    [flatSegments]
  );

  useEffect(() => {
    if (!open) {
      setIsPlaying(false);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }
    indexRef.current = 0;
    setProgress(0);
    setTimeout(() => {
      renderUpTo(0);
      if (flatSegments.length > 0) setIsPlaying(true);
    }, 60);
  }, [open, flatSegments.length, renderUpTo]);

  useEffect(() => {
    if (!isPlaying || !open) return undefined;

    const tick = () => {
      const next = Math.min(flatSegments.length, indexRef.current + speed * 2);
      indexRef.current = next;
      renderUpTo(next);
      setProgress(next);
      if (next >= flatSegments.length) {
        setIsPlaying(false);
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, open, speed, flatSegments.length, renderUpTo]);

  const handleRestart = () => {
    indexRef.current = 0;
    setProgress(0);
    renderUpTo(0);
    if (flatSegments.length > 0) setIsPlaying(true);
  };

  const supportedWebmMime =
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    typeof MediaRecorder.isTypeSupported === "function"
      ? MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : MediaRecorder.isTypeSupported("video/webm")
          ? "video/webm"
          : ""
      : "";

  const handleExportWebM = () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof canvas.captureStream !== "function" || !supportedWebmMime) {
      return;
    }
    if (flatSegments.length === 0) return;

    setIsExporting(true);
    setIsPlaying(false);
    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: supportedWebmMime });
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `neuradraw-timelapse-${Date.now()}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      setIsExporting(false);
    };

    recorder.start();
    let idx = 0;
    const step = Math.max(2, Math.ceil(flatSegments.length / 110));
    const drawFrame = () => {
      idx = Math.min(flatSegments.length, idx + step);
      indexRef.current = idx;
      setProgress(idx);
      renderUpTo(idx);
      if (idx < flatSegments.length) {
        requestAnimationFrame(drawFrame);
      } else {
        setTimeout(() => recorder.stop(), 400);
      }
    };
    requestAnimationFrame(drawFrame);
  };

  const supportsWebm = Boolean(
    typeof window !== "undefined" &&
      typeof HTMLCanvasElement !== "undefined" &&
      typeof HTMLCanvasElement.prototype.captureStream === "function" &&
      supportedWebmMime
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Timelapse replay"
        description={
          flatSegments.length === 0
            ? "Draw some strokes first to unlock timelapse playback."
            : `${strokes.length} strokes recorded on this ${LOGICAL_WIDTH}×${LOGICAL_HEIGHT} board.`
        }
        className="max-w-2xl"
      >
        <div className="flex flex-col gap-3">
          <div className="canvas-sheet overflow-hidden">
            <canvas
              ref={canvasRef}
              width={REPLAY_WIDTH}
              height={REPLAY_HEIGHT}
              className="block aspect-[16/10] w-full"
            />
          </div>

          <Slider
            min={0}
            max={Math.max(1, flatSegments.length)}
            value={progress}
            onValueChange={(val) => {
              const next = Array.isArray(val) ? val[0] : val;
              setIsPlaying(false);
              indexRef.current = next;
              setProgress(next);
              renderUpTo(next);
            }}
            aria-label="Replay timeline"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Button
                variant="sun"
                size="sm"
                disabled={flatSegments.length === 0 || isExporting}
                onClick={() => {
                  if (progress >= flatSegments.length) handleRestart();
                  else setIsPlaying((p) => !p);
                }}
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4" strokeWidth={2.6} />
                ) : (
                  <Play className="h-4 w-4" strokeWidth={2.6} />
                )}
                <span>{isPlaying ? "Pause" : progress >= flatSegments.length ? "Replay" : "Play"}</span>
              </Button>

              <Button
                variant="paper"
                size="icon"
                onClick={handleRestart}
                disabled={flatSegments.length === 0 || isExporting}
                aria-label="Restart replay"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={2.5} />
              </Button>

              <div className="flex items-center gap-1 rounded-[10px] border-2 border-frame bg-paper-edge p-0.5">
                {[1, 2, 4].map((mult) => (
                  <button
                    key={mult}
                    type="button"
                    onClick={() => setSpeed(mult)}
                    className={`min-h-[34px] cursor-pointer rounded-[7px] px-2 font-mono text-xs font-bold ${
                      speed === mult ? "bg-ocean text-on-ocean" : "text-ink"
                    }`}
                  >
                    {mult}x
                  </button>
                ))}
              </div>
            </div>

            {supportsWebm && (
              <Button
                variant="leaf"
                size="sm"
                disabled={flatSegments.length === 0 || isExporting}
                onClick={handleExportWebM}
              >
                <Download className="h-4 w-4" strokeWidth={2.6} />
                <span>{isExporting ? "Exporting…" : "Export WebM"}</span>
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
