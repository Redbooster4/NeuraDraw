import { useCallback, useEffect, useRef, useState } from "react";
import { encodeSnapshot } from "@/snapshot";
import { getSocket, isSocketAuthError, refreshSocketAuth } from "@/socket";
import { BACKING_SCALE, LOGICAL_HEIGHT, LOGICAL_WIDTH, formatPrediction, isUsablePrediction } from "@/lib/canvasMath";
import { applyBrushSegment } from "@/lib/brushes";
import { playSound } from "@/lib/sound";

const MAX_RECENT_GUESSES = 5;

export function useRoomSocket({
  roomId,
  canvasRef,
  ctxRef,
  onRoomState,
  onRoomError,
  onRoomClosed,
  onAuthExpired,
}) {
  const socketRef = useRef(null);
  const isJoinedRef = useRef(false);
  const isLoadingSnapshotRef = useRef(false);
  const pendingRemoteStrokesRef = useRef([]);
  const snapshotVersionRef = useRef(null);
  const lastCelebratedLabelRef = useRef("");
  const lastGuessLabelRef = useRef("");
  const hasJoinedOnceRef = useRef(false);
  const localDrawingCheckRef = useRef(() => false);

  const [isJoined, setIsJoined] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [isAIEnabled, setIsAIEnabled] = useState(false);
  const [isAIToggling, setIsAIToggling] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiError, setAiError] = useState("");
  const [guess, setGuess] = useState(null);
  const [recentGuesses, setRecentGuesses] = useState([]);
  const [noGuessYet, setNoGuessYet] = useState(false);
  const [celebrationCount, setCelebrationCount] = useState(0);

  const clearLogicalCanvas = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.restore();
  }, [ctxRef]);

  const resetPredictionState = useCallback(() => {
    setIsAnalyzing(false);
    setGuess(null);
    setNoGuessYet(false);
    setAiError("");
  }, []);

  const registerLocalStrokeActive = useCallback((getterFn) => {
    localDrawingCheckRef.current = getterFn;
  }, []);

  const cancelPendingSnapshot = useCallback(() => {
    snapshotVersionRef.current = null;
  }, []);

  useEffect(() => {
    let disposed = false;
    let joinVersion = 0;
    const socket = getSocket();
    socketRef.current = socket;

    const drawRemoteStroke = (data) => {
      if (isLoadingSnapshotRef.current) {
        pendingRemoteStrokesRef.current.push({ type: "drawing", data });
        return;
      }
      const ctx = ctxRef.current;
      if (!ctx || !data?.currentPoint) return;

      if (!data.prevPoint) {
        setIsAnalyzing(false);
        setNoGuessYet(false);
        applyBrushSegment(ctx, {
          brushType: data.brushType,
          prevPoint: null,
          currentPoint: data.currentPoint,
          brushSize: data.brushSize,
          color: data.color,
          isEraser: data.isEraser,
          seed: data.seed ?? 0,
          backingScale: BACKING_SCALE,
        });
        return;
      }

      applyBrushSegment(ctx, {
        brushType: data.brushType,
        prevPoint: data.prevPoint,
        currentPoint: data.currentPoint,
        brushSize: data.brushSize,
        color: data.color,
        isEraser: data.isEraser,
        seed: data.seed ?? 0,
        backingScale: BACKING_SCALE,
      });
    };

    const drawSnapshot = (snapshot, version, done) => {
      const canvas = canvasRef.current;
      const ctx = ctxRef.current;
      if (!snapshot || !canvas || !ctx) {
        clearLogicalCanvas();
        done();
        return;
      }

      isLoadingSnapshotRef.current = true;
      const image = new Image();
      const finishSnapshot = () => {
        if (disposed || version !== joinVersion) return;
        isLoadingSnapshotRef.current = false;
        const queued = pendingRemoteStrokesRef.current.splice(0);
        queued.forEach((event) => {
          if (event.type === "clear") {
            clearLogicalCanvas();
          } else {
            drawRemoteStroke(event.data);
          }
        });
        done();
      };

      image.onload = () => {
        if (disposed || version !== joinVersion) return;
        const currentCtx = ctxRef.current;
        if (currentCtx) {
          currentCtx.save();
          currentCtx.globalCompositeOperation = "source-over";
          currentCtx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
          currentCtx.drawImage(image, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
          currentCtx.restore();
        }
        finishSnapshot();
      };

      image.onerror = () => {
        if (disposed || version !== joinVersion) return;
        setAiError("The room's saved drawing could not be restored.");
        finishSnapshot();
      };

      image.src = snapshot;
    };

    const joinRoom = () => {
      const version = ++joinVersion;
      isJoinedRef.current = false;
      isLoadingSnapshotRef.current = false;
      pendingRemoteStrokesRef.current = [];
      setIsJoined(false);
      setIsAIToggling(false);
      setAiError("");

      socket.emit("room:join", { roomId }, (result) => {
        if (disposed || version !== joinVersion) return;
        if (result?.error) {
          setIsReconnecting(false);
          onRoomError?.(result.error);
          return;
        }

        setIsHost(Boolean(result.isHost));
        setIsAIEnabled(Boolean(result.room?.aiEnabled));
        setIsReconnecting(false);
        onRoomState?.({
          room: result.room,
          isHost: Boolean(result.isHost),
          aiEnabled: Boolean(result.room?.aiEnabled),
          memberCount: result.room?.memberCount ?? 0,
        });

        drawSnapshot(result.snapshot, version, () => {
          isJoinedRef.current = true;
          setIsJoined(true);
          if (!hasJoinedOnceRef.current) {
            hasJoinedOnceRef.current = true;
            playSound("join");
          }
        });
      });
    };

    const handleMemberCount = ({ roomId: updatedRoomId, memberCount, isHost: nextHost }) => {
      if (updatedRoomId !== roomId) return;
      if (typeof nextHost === "boolean") setIsHost(nextHost);
      onRoomState?.({ memberCount, isHost: nextHost });
    };

    const handleAIState = ({ roomId: updatedRoomId, enabled }) => {
      if (updatedRoomId !== roomId) return;
      setIsAIEnabled(Boolean(enabled));
      if (!enabled) {
        setIsAnalyzing(false);
        setGuess(null);
        setNoGuessYet(false);
      }
      setAiError("");
      onRoomState?.({ aiEnabled: Boolean(enabled) });
    };

    const handleAiPrediction = (data) => {
      if (data?.roomId && data.roomId !== roomId) return;
      if (localDrawingCheckRef.current()) return;

      setIsAnalyzing(false);
      if (data?.error) {
        setAiError(data.error);
        setGuess(null);
        setNoGuessYet(false);
        return;
      }

      setAiError("");
      const top = data?.predictions?.[0];
      if (!isUsablePrediction(top)) {
        setGuess(null);
        setNoGuessYet(true);
        return;
      }

      const formatted = {
        ...formatPrediction(top),
        id: `${Date.now()}-${top.label}`,
      };
      const isNewLabel = formatted.rawLabel !== lastGuessLabelRef.current;
      lastGuessLabelRef.current = formatted.rawLabel;
      setGuess(formatted);
      setNoGuessYet(false);

      setRecentGuesses((prev) => {
        const filtered = prev.filter((item) => item.rawLabel !== formatted.rawLabel);
        return [formatted, ...filtered].slice(0, MAX_RECENT_GUESSES);
      });

      if (formatted.score >= 0.8 && formatted.rawLabel !== lastCelebratedLabelRef.current) {
        lastCelebratedLabelRef.current = formatted.rawLabel;
        setCelebrationCount((count) => count + 1);
        playSound("celebrate");
      } else if (isNewLabel) {
        playSound("guess");
      }
    };

    const handleCanvasCleared = ({ roomId: clearedRoomId }) => {
      if (clearedRoomId !== roomId) return;
      snapshotVersionRef.current = null;
      resetPredictionState();
      setRecentGuesses([]);
      lastGuessLabelRef.current = "";
      lastCelebratedLabelRef.current = "";
      if (isLoadingSnapshotRef.current) {
        pendingRemoteStrokesRef.current.push({ type: "clear" });
        return;
      }
      clearLogicalCanvas();
    };

    const handleRoomClosed = ({ roomId: closedRoomId }) => {
      if (closedRoomId !== roomId) return;
      isJoinedRef.current = false;
      onRoomClosed?.();
    };

    const handleConnectError = async (error) => {
      const message = error?.message || "Could not connect to the room.";
      if (isSocketAuthError(message)) {
        const refreshed = await refreshSocketAuth();
        if (disposed) return;
        if (refreshed) {
          socket.connect();
          return;
        }
        onAuthExpired?.();
        return;
      }
      setIsReconnecting(false);
      onRoomError?.(message);
    };

    const handleDisconnect = () => {
      joinVersion += 1;
      isJoinedRef.current = false;
      snapshotVersionRef.current = null;
      setIsJoined(false);
      setIsReconnecting(hasJoinedOnceRef.current);
      setIsAIToggling(false);
      resetPredictionState();
    };

    socket.on("drawing", drawRemoteStroke);
    socket.on("ai_prediction", handleAiPrediction);
    socket.on("room:member_count", handleMemberCount);
    socket.on("room:ai_state", handleAIState);
    socket.on("room:canvas_cleared", handleCanvasCleared);
    socket.on("connect", joinRoom);
    socket.on("connect_error", handleConnectError);
    socket.on("disconnect", handleDisconnect);
    socket.on("room:closed", handleRoomClosed);

    if (socket.connected) joinRoom();
    else socket.connect();

    return () => {
      disposed = true;
      snapshotVersionRef.current = null;
      socket.off("drawing", drawRemoteStroke);
      socket.off("ai_prediction", handleAiPrediction);
      socket.off("room:member_count", handleMemberCount);
      socket.off("room:ai_state", handleAIState);
      socket.off("room:canvas_cleared", handleCanvasCleared);
      socket.off("connect", joinRoom);
      socket.off("connect_error", handleConnectError);
      socket.off("disconnect", handleDisconnect);
      socket.off("room:closed", handleRoomClosed);
      if (socket.connected && isJoinedRef.current) {
        socket.emit("room:leave", { roomId });
      }
      isJoinedRef.current = false;
    };
  }, [
    roomId,
    canvasRef,
    ctxRef,
    onRoomState,
    onRoomError,
    onRoomClosed,
    onAuthExpired,
    clearLogicalCanvas,
    resetPredictionState,
  ]);

  const emitDrawing = useCallback((payload) => {
    const socket = socketRef.current;
    if (!socket?.connected || !isJoinedRef.current) return;
    socket.emit("drawing", payload);
  }, []);

  const submitSnapshot = useCallback(async () => {
    const socket = socketRef.current;
    const canvas = canvasRef.current;
    if (!canvas || !socket?.connected || !isJoinedRef.current) return;

    const version = Symbol();
    snapshotVersionRef.current = version;
    setAiError("");
    setNoGuessYet(false);

    try {
      const imageSnapshot = await encodeSnapshot(canvas);
      if (version !== snapshotVersionRef.current || !socket.connected || !isJoinedRef.current) return;
      socket.timeout(10000).emit("stroke_completed", { roomId, imageSnapshot }, (error, result) => {
        if (version !== snapshotVersionRef.current) return;
        setIsAnalyzing(Boolean(result?.analyzing));
        if (error || result?.error) {
          setAiError(result?.error || "The whiteboard snapshot could not be synced.");
        }
      });
    } catch (error) {
      if (version !== snapshotVersionRef.current) return;
      setIsAnalyzing(false);
      setAiError(error?.message || "Could not sync the drawing snapshot.");
    }
  }, [canvasRef, roomId]);

  const clearRoomCanvas = useCallback(() => {
    if (!isJoinedRef.current) return false;
    snapshotVersionRef.current = null;
    clearLogicalCanvas();
    resetPredictionState();
    setRecentGuesses([]);
    lastGuessLabelRef.current = "";
    lastCelebratedLabelRef.current = "";
    socketRef.current?.emit("room:clear_canvas");
    return true;
  }, [clearLogicalCanvas, resetPredictionState]);

  const toggleAI = useCallback(() => {
    if (!isHost || !isJoinedRef.current || isAIToggling) return;
    setAiError("");
    setIsAIToggling(true);
    socketRef.current?.emit(
      "room:ai_toggle",
      { roomId, enabled: !isAIEnabled },
      (result) => {
        setIsAIToggling(false);
        if (result?.error) {
          setAiError(result.error);
          return;
        }
        const nextEnabled = Boolean(result?.aiEnabled);
        setIsAIEnabled(nextEnabled);
        if (!nextEnabled) {
          setIsAnalyzing(false);
          setGuess(null);
          setNoGuessYet(false);
        }
        onRoomState?.({ aiEnabled: nextEnabled });
      }
    );
  }, [isHost, isAIToggling, isAIEnabled, roomId, onRoomState]);

  const retryConnect = useCallback(() => {
    setIsReconnecting(true);
    const socket = socketRef.current || getSocket();
    socket.connect();
  }, []);

  return {
    isJoined,
    isJoinedRef,
    isReconnecting,
    isHost,
    isAIEnabled,
    isAIToggling,
    isAnalyzing,
    aiError,
    guess,
    recentGuesses,
    noGuessYet,
    celebrationCount,
    emitDrawing,
    submitSnapshot,
    clearRoomCanvas,
    toggleAI,
    retryConnect,
    cancelPendingSnapshot,
    registerLocalStrokeActive,
  };
}
