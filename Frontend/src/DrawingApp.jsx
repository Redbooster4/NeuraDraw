import { useCallback, useEffect, useImperativeHandle, useRef, forwardRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { LoaderCircle, RefreshCw, Smartphone, X } from "lucide-react";
import { BRUSH_TYPES, MAX_BRUSH_SIZE, MIN_BRUSH_SIZE } from "@/lib/brushes";
import { useCanvas } from "@/hooks/useCanvas";
import { useRoomSocket } from "@/hooks/useRoomSocket";
import { useLocalAiWorker } from "@/hooks/useLocalAiWorker";
import { ToolDock } from "@/components/ToolDock";
import { Guesser } from "@/components/Guesser";
import { RemoteCursors } from "@/components/RemoteCursors";
import { RoomChatPanel } from "@/components/PartyOverlay";
import { Button } from "@/components/ui/button";

const ROTATE_HINT_KEY = "neuradraw:hideRotateHint";

const DrawingApp = forwardRef(function DrawingApp(
  {
    roomId,
    aiEngine = "server",
    chatOpen = false,
    onCloseChat,
    onRoomState,
    onRoomError,
    onRoomClosed,
    onAuthExpired,
    onPlaySound,
  },
  ref
) {
  const [color, setColor] = useState("#1B1B1F");
  const [brushSize, setBrushSize] = useState(8);
  const [isEraser, setIsEraser] = useState(false);
  const [brushType, setBrushType] = useState("normal");
  const [showRotateHint, setShowRotateHint] = useState(() => {
    try {
      return localStorage.getItem(ROTATE_HINT_KEY) !== "1";
    } catch {
      return true;
    }
  });

  const socketApiHolder = useRef(null);
  const aiEngineRef = useRef(aiEngine);
  aiEngineRef.current = aiEngine;
  const colorRef = useRef(color);
  colorRef.current = color;
  const eraserRef = useRef(isEraser);
  eraserRef.current = isEraser;
  const localClassifyRef = useRef(null);

  const handleStrokeStart = useCallback(() => {
    socketApiHolder.current?.cancelPendingSnapshot();
  }, []);

  const handleStrokeSegment = useCallback((payload) => {
    socketApiHolder.current?.emitDrawing(payload);
  }, []);

  const handleStrokeEnd = useCallback(({ hadSegments }) => {
    if (!hadSegments) return;
    const api = socketApiHolder.current;
    const useLocal = aiEngineRef.current === "local" && api?.isAIEnabled;
    api?.submitSnapshot({ skipServerAi: useLocal });
    if (useLocal && canvasRefObj.current) {
      api.setIsAnalyzing(true);
      localClassifyRef.current?.(canvasRefObj.current);
    }
  }, []);

  const handleCursorMove = useCallback((point, isDrawingNow = false) => {
    socketApiHolder.current?.emitCursor(point, colorRef.current, eraserRef.current, isDrawingNow);
  }, []);

  const {
    containerRef,
    canvasRef,
    ctxRef,
    cursorRingRef,
    displaySize,
    isActivelyDrawing,
    exportPNG,
    pointerHandlers,
  } = useCanvas({
    color,
    brushSize,
    brushType,
    isEraser,
    enabled: true,
    onStrokeStart: handleStrokeStart,
    onStrokeSegment: handleStrokeSegment,
    onStrokeEnd: handleStrokeEnd,
    onCursorMove: handleCursorMove,
  });

  const canvasRefObj = useRef(null);
  canvasRefObj.current = canvasRef.current;

  const roomSocket = useRoomSocket({
    roomId,
    canvasRef,
    ctxRef,
    onRoomState,
    onRoomError,
    onRoomClosed,
    onAuthExpired,
  });

  socketApiHolder.current = roomSocket;

  const localAi = useLocalAiWorker({
    enabled: aiEngine === "local" && roomSocket.isAIEnabled,
    onResult: (msg) => {
      if (msg.error) {
        roomSocket.publishClientPredictions([], msg.error);
      } else {
        roomSocket.publishClientPredictions(msg.predictions || []);
      }
    },
  });

  localClassifyRef.current = localAi.classifyCanvas;

  useEffect(() => {
    roomSocket.registerLocalStrokeActive(isActivelyDrawing);
  }, [roomSocket, isActivelyDrawing]);

  useImperativeHandle(
    ref,
    () => ({
      clearCanvas: () => roomSocket.clearRoomCanvas(),
      exportPNG: () => exportPNG("neuradraw"),
      toggleAI: () => roomSocket.toggleAI(),
      undo: () => roomSocket.undoStroke(),
      redo: () => roomSocket.redoStroke(),
      startParty: (opts) => roomSocket.startParty(opts),
      stopParty: () => roomSocket.stopParty(),
      chooseWord: (word) => roomSocket.chooseWord(word),
      sendChat: (text) => roomSocket.sendChat(text),
    }),
    [roomSocket, exportPNG]
  );

  // Sync live room metadata back to RoomPage header & dialogs.
  useEffect(() => {
    onRoomState?.({
      isJoined: roomSocket.isJoined,
      isHost: roomSocket.isHost,
      currentUserId: roomSocket.currentUserId,
      aiEnabled: roomSocket.isAIEnabled,
      isAIToggling: roomSocket.isAIToggling,
      aiError: roomSocket.aiError,
      strokes: roomSocket.strokes,
      party: roomSocket.party,
      wordChoices: roomSocket.wordChoices,
      secretWord: roomSocket.secretWord,
      localAiStatus: localAi.localAiStatus,
      localAiProgress: localAi.localAiProgress,
    });
  }, [
    onRoomState,
    roomSocket.isJoined,
    roomSocket.isHost,
    roomSocket.currentUserId,
    roomSocket.isAIEnabled,
    roomSocket.isAIToggling,
    roomSocket.aiError,
    roomSocket.strokes,
    roomSocket.party,
    roomSocket.wordChoices,
    roomSocket.secretWord,
    localAi.localAiStatus,
    localAi.localAiProgress,
  ]);

  const isPartyDrawing =
    roomSocket.party?.mode === "party" && roomSocket.party?.phase === "drawing";
  const isCurrentDrawer =
    !isPartyDrawing || roomSocket.party?.drawerId === roomSocket.currentUserId;
  const canDraw = roomSocket.isJoined && isCurrentDrawer;

  // Keyboard shortcuts (ignored while typing in form controls).
  useEffect(() => {
    const onKeyDown = (event) => {
      const target = event.target;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }

      // Per-user Undo / Redo
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) roomSocket.redoStroke();
        else roomSocket.undoStroke();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        roomSocket.redoStroke();
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const key = event.key.toLowerCase();
      if (key === "b") {
        setIsEraser(false);
        onPlaySound?.("click");
      } else if (key === "e") {
        setIsEraser(true);
        onPlaySound?.("click");
      } else if (key === "[") {
        setBrushSize((s) => Math.max(MIN_BRUSH_SIZE, s - (s > 12 ? 4 : 2)));
      } else if (key === "]") {
        setBrushSize((s) => Math.min(MAX_BRUSH_SIZE, s + (s >= 12 ? 4 : 2)));
      } else if (["1", "2", "3", "4"].includes(key)) {
        const index = Number(key) - 1;
        const found = BRUSH_TYPES[index];
        if (found) {
          setBrushType(found.id);
          setIsEraser(false);
          onPlaySound?.("click");
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onPlaySound, roomSocket]);

  const dismissRotateHint = () => {
    setShowRotateHint(false);
    try {
      localStorage.setItem(ROTATE_HINT_KEY, "1");
    } catch {
      // Ignore storage error.
    }
  };

  const guesserState = !roomSocket.isAIEnabled
    ? "asleep"
    : roomSocket.aiError || (aiEngine === "local" && localAi.localAiStatus === "error")
      ? "unavailable"
      : roomSocket.isAnalyzing || (aiEngine === "local" && localAi.localAiStatus === "loading")
        ? "thinking"
        : roomSocket.guess
          ? "guessed"
          : "watching";

  const guesserMessage = !roomSocket.isAIEnabled
    ? ""
    : aiEngine === "local" && localAi.localAiStatus === "loading"
      ? `Loading local AI (${localAi.localAiProgress}%)`
      : aiEngine === "local" && localAi.localAiError
        ? localAi.localAiError
        : roomSocket.aiError
          ? roomSocket.aiError
          : roomSocket.noGuessYet
            ? "Not sure yet — add a line"
            : "";

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-2 overflow-hidden md:flex-row md:items-center md:gap-3">
      {/* Reconnecting banner */}
      <AnimatePresence>
        {roomSocket.isReconnecting && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="fixed left-1/2 top-[68px] z-[80] flex -translate-x-1/2 items-center gap-3 rounded-[12px] border-[3px] border-frame bg-tangerine px-4 py-2 text-sm font-bold text-on-accent shadow-toy-md"
          >
            <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2.75} />
            <span>Reconnecting to room…</span>
            <Button
              variant="paper"
              size="sm"
              onClick={roomSocket.retryConnect}
              className="min-h-[34px] px-2.5 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={2.75} />
              Retry
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dismissible portrait rotate hint (narrow portrait screens only) */}
      {showRotateHint && (
        <div className="flex items-center justify-between gap-2 rounded-[10px] border-[2.5px] border-frame bg-sun-wash px-3 py-1.5 text-xs font-bold text-ink shadow-toy-xs sm:hidden landscape:hidden">
          <span className="inline-flex items-center gap-1.5">
            <Smartphone className="h-4 w-4 shrink-0 rotate-90" strokeWidth={2.5} />
            Rotate your phone for more drawing room
          </span>
          <button
            type="button"
            onClick={dismissRotateHint}
            aria-label="Dismiss rotate hint"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border-2 border-frame bg-paper text-ink"
          >
            <X className="h-3.5 w-3.5" strokeWidth={2.75} />
          </button>
        </div>
      )}

      {/* Mobile compact Guesser strip above paper */}
      <div className="flex shrink-0 items-center justify-between gap-2 md:hidden">
        <Guesser
          state={guesserState}
          guess={roomSocket.guess}
          topPredictions={roomSocket.topPredictions}
          recentGuesses={roomSocket.recentGuesses}
          celebrationCount={roomSocket.celebrationCount}
          message={guesserMessage}
          compact
          orientation="horizontal"
          showStickers={false}
        />
      </div>

      {/* Left Tool Dock (desktop) */}
      <div className="hidden md:flex max-h-full min-h-0 shrink-0 items-center self-stretch">
        <ToolDock
          color={color}
          onColorChange={setColor}
          brushSize={brushSize}
          onBrushSizeChange={setBrushSize}
          brushType={brushType}
          onBrushTypeChange={setBrushType}
          isEraser={isEraser}
          onSetEraser={setIsEraser}
          canUndo={roomSocket.canUndo && canDraw}
          canRedo={roomSocket.canRedo && canDraw}
          onUndo={roomSocket.undoStroke}
          onRedo={roomSocket.redoStroke}
          onToolSound={() => onPlaySound?.("click")}
        />
      </div>

      {/* Center Paper Canvas Container — NEVER animated during drawing */}
      <div
        ref={containerRef}
        className="relative flex h-full min-h-0 min-w-0 flex-1 items-center justify-center self-stretch p-1 sm:p-2"
      >
        <div
          className="canvas-sheet relative overflow-hidden"
          style={{ width: displaySize.width, height: displaySize.height }}
        >
          <canvas
            ref={canvasRef}
            aria-label="Shared drawing canvas"
            className="block h-full w-full cursor-crosshair touch-none"
            style={{ pointerEvents: canDraw ? "auto" : "none" }}
            {...pointerHandlers}
          />
          <RemoteCursors cursors={roomSocket.remoteCursors} />
          <div
            ref={cursorRingRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 flex items-center justify-center rounded-full opacity-0"
            style={{
              border: isEraser ? "2px dashed #1B1B1F" : "2px solid #1B1B1F",
              backgroundColor: isEraser ? "rgba(255,255,255,0.55)" : "transparent",
            }}
          >
            {!isEraser && (
              <span
                className="h-1.5 w-1.5 rounded-full border border-[#FFFFFF]/80"
                style={{ backgroundColor: color }}
              />
            )}
          </div>

          {isPartyDrawing && !isCurrentDrawer && (
            <div className="pointer-events-none absolute left-3 top-3 rounded-[8px] border-2 border-[#1B1B1F] bg-sun px-2.5 py-1 font-display text-xs font-bold text-on-accent shadow-toy-xs">
              Watching {roomSocket.party?.drawerName} draw
            </div>
          )}

          {!roomSocket.isJoined && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-canvas-paper/92">
              <LoaderCircle className="h-8 w-8 animate-spin text-ocean" strokeWidth={2.75} />
              <p className="font-display text-lg font-bold text-[#1B1B1F]">Joining room…</p>
            </div>
          )}
        </div>
      </div>

      {/* Desktop Right Guesser Sidebar (hidden when Chat drawer is open on compact laptops) */}
      <aside
        aria-label="AI Guesser"
        className={
          chatOpen
            ? "hidden xl:flex w-[196px] shrink-0 flex-col items-center justify-center gap-3 self-center"
            : "hidden md:flex w-[176px] lg:w-[220px] shrink-0 flex-col items-center justify-center gap-3 self-center"
        }
      >
        <Guesser
          state={guesserState}
          guess={roomSocket.guess}
          topPredictions={roomSocket.topPredictions}
          recentGuesses={roomSocket.recentGuesses}
          celebrationCount={roomSocket.celebrationCount}
          message={guesserMessage}
          showStickers
          lookAt={isActivelyDrawing() ? { x: -1, y: 0.2 } : null}
        />
      </aside>

      {/* Optional Room Chat & Party Guesses Drawer */}
      <div className="hidden md:flex h-full min-h-0 shrink-0 items-stretch">
        <RoomChatPanel
          open={chatOpen}
          onClose={onCloseChat}
          messages={roomSocket.chatMessages}
          hint={roomSocket.chatHint}
          scores={roomSocket.party?.scores || []}
          isParty={roomSocket.party?.mode === "party"}
          onSend={roomSocket.sendChat}
        />
      </div>

      {/* Mobile Chat Slide-Over */}
      {chatOpen && (
        <div className="fixed inset-x-2 bottom-[74px] top-[64px] z-[75] flex justify-end md:hidden">
          <RoomChatPanel
            open={chatOpen}
            onClose={onCloseChat}
            messages={roomSocket.chatMessages}
            hint={roomSocket.chatHint}
            scores={roomSocket.party?.scores || []}
            isParty={roomSocket.party?.mode === "party"}
            onSend={roomSocket.sendChat}
          />
        </div>
      )}

      {/* Mobile Bottom Tool Dock */}
      <div className="md:hidden">
        <ToolDock
          color={color}
          onColorChange={setColor}
          brushSize={brushSize}
          onBrushSizeChange={setBrushSize}
          brushType={brushType}
          onBrushTypeChange={setBrushType}
          isEraser={isEraser}
          onSetEraser={setIsEraser}
          canUndo={roomSocket.canUndo && canDraw}
          canRedo={roomSocket.canRedo && canDraw}
          onUndo={roomSocket.undoStroke}
          onRedo={roomSocket.redoStroke}
          onToolSound={() => onPlaySound?.("click")}
        />
      </div>
    </div>
  );
});

export default DrawingApp;
