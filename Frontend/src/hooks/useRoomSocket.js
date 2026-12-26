import { useCallback, useEffect, useRef, useState } from "react";
import { encodeSnapshot } from "@/snapshot";
import { getSocket, isSocketAuthError, refreshSocketAuth } from "@/socket";
import { BACKING_SCALE, LOGICAL_HEIGHT, LOGICAL_WIDTH, formatPrediction, isUsablePrediction } from "@/lib/canvasMath";
import { applyBrushSegment, replayStrokesToContext } from "@/lib/brushes";
import { playSound } from "@/lib/sound";

const MAX_RECENT_GUESSES = 5;
const MAX_CHAT_MESSAGES = 80;
const CURSOR_TTL_MS = 4000;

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
  const strokesRef = useRef([]);
  const hintTimerRef = useRef(null);

  const [isJoined, setIsJoined] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [isAIEnabled, setIsAIEnabled] = useState(false);
  const [isAIToggling, setIsAIToggling] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiError, setAiError] = useState("");
  const [guess, setGuess] = useState(null);
  const [topPredictions, setTopPredictions] = useState([]);
  const [recentGuesses, setRecentGuesses] = useState([]);
  const [noGuessYet, setNoGuessYet] = useState(false);
  const [celebrationCount, setCelebrationCount] = useState(0);

  const [strokes, setStrokes] = useState([]);
  const [canRedo, setCanRedo] = useState(false);
  const [remoteCursors, setRemoteCursors] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatHint, setChatHint] = useState("");
  const [party, setParty] = useState(null);
  const [wordChoices, setWordChoices] = useState([]);
  const [secretWord, setSecretWord] = useState("");

  const syncStrokesState = useCallback((nextStrokes) => {
    strokesRef.current = nextStrokes;
    setStrokes(nextStrokes);
  }, []);

  const appendStrokeSegmentLocally = useCallback((ownerId, segment) => {
    if (!segment?.strokeId) return;
    const list = strokesRef.current;
    let found = null;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].id === segment.strokeId) {
        found = list[i];
        break;
      }
    }
    if (found) {
      found.segments.push(segment);
      return;
    }
    const next = [...list.slice(-399), { id: segment.strokeId, ownerId: ownerId || "local", segments: [segment] }];
    strokesRef.current = next;
    setStrokes(next);
  }, []);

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
    setTopPredictions([]);
    setNoGuessYet(false);
    setAiError("");
  }, []);

  const registerLocalStrokeActive = useCallback((getterFn) => {
    localDrawingCheckRef.current = getterFn;
  }, []);

  const cancelPendingSnapshot = useCallback(() => {
    snapshotVersionRef.current = null;
  }, []);

  // Periodically prune stale remote cursors.
  useEffect(() => {
    const timer = setInterval(() => {
      const cutoff = Date.now() - CURSOR_TTL_MS;
      setRemoteCursors((prev) => {
        const filtered = prev.filter((c) => c.updatedAt >= cutoff);
        return filtered.length === prev.length ? prev : filtered;
      });
    }, 1500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let disposed = false;
    let joinVersion = 0;
    const socket = getSocket();
    socketRef.current = socket;

    const applyPredictionList = (rawList, errorMessage = "") => {
      setIsAnalyzing(false);
      if (errorMessage) {
        setAiError(errorMessage);
        setGuess(null);
        setTopPredictions([]);
        setNoGuessYet(false);
        return;
      }

      setAiError("");
      const usable = (Array.isArray(rawList) ? rawList : [])
        .filter(isUsablePrediction)
        .slice(0, 3)
        .map((p) => ({ ...formatPrediction(p), id: `${Date.now()}-${p.label}` }));

      if (usable.length === 0) {
        setGuess(null);
        setTopPredictions([]);
        setNoGuessYet(true);
        return;
      }

      const top = usable[0];
      const isNewLabel = top.rawLabel !== lastGuessLabelRef.current;
      lastGuessLabelRef.current = top.rawLabel;
      setGuess(top);
      setTopPredictions(usable);
      setNoGuessYet(false);

      setRecentGuesses((prev) => {
        const filtered = prev.filter((item) => item.rawLabel !== top.rawLabel);
        return [top, ...filtered].slice(0, MAX_RECENT_GUESSES);
      });

      if (top.score >= 0.8 && top.rawLabel !== lastCelebratedLabelRef.current) {
        lastCelebratedLabelRef.current = top.rawLabel;
        setCelebrationCount((count) => count + 1);
        playSound("celebrate");
      } else if (isNewLabel) {
        playSound("guess");
      }
    };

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
      }

      appendStrokeSegmentLocally("remote", data);
      applyBrushSegment(ctx, {
        brushType: data.brushType,
        prevPoint: data.prevPoint || null,
        currentPoint: data.currentPoint,
        brushSize: data.brushSize,
        color: data.color,
        isEraser: data.isEraser,
        seed: data.seed ?? 0,
        backingScale: BACKING_SCALE,
      });
    };

    const drawSnapshot = (snapshot, serverStrokes, version, done) => {
      const canvas = canvasRef.current;
      const ctx = ctxRef.current;
      if (Array.isArray(serverStrokes)) {
        syncStrokesState(serverStrokes);
      }

      if (!snapshot && Array.isArray(serverStrokes) && serverStrokes.length > 0 && ctx) {
        replayStrokesToContext(ctx, serverStrokes, LOGICAL_WIDTH, LOGICAL_HEIGHT, BACKING_SCALE);
        done();
        return;
      }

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
            syncStrokesState([]);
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
        if (Array.isArray(serverStrokes) && serverStrokes.length > 0 && ctxRef.current) {
          replayStrokesToContext(ctxRef.current, serverStrokes, LOGICAL_WIDTH, LOGICAL_HEIGHT, BACKING_SCALE);
        } else {
          setAiError("The room's saved drawing could not be restored.");
        }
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
        setCurrentUserId(result.userId || null);
        setIsAIEnabled(Boolean(result.room?.aiEnabled));
        setIsReconnecting(false);
        if (result.party) setParty(result.party);
        onRoomState?.({
          room: result.room,
          isHost: Boolean(result.isHost),
          aiEnabled: Boolean(result.room?.aiEnabled),
          memberCount: result.room?.memberCount ?? 0,
        });

        drawSnapshot(result.snapshot, result.strokes, version, () => {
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
        resetPredictionState();
      }
      setAiError("");
      onRoomState?.({ aiEnabled: Boolean(enabled) });
    };

    const handleAiPrediction = (data) => {
      if (data?.roomId && data.roomId !== roomId) return;
      if (localDrawingCheckRef.current()) return;
      applyPredictionList(data?.predictions, data?.error || "");
    };

    const handleBoardSync = ({ roomId: syncRoomId, strokes: nextStrokes }) => {
      if (syncRoomId !== roomId || !Array.isArray(nextStrokes)) return;
      snapshotVersionRef.current = null;
      syncStrokesState(nextStrokes);
      replayStrokesToContext(ctxRef.current, nextStrokes, LOGICAL_WIDTH, LOGICAL_HEIGHT, BACKING_SCALE);
      resetPredictionState();
    };

    const handleCanvasCleared = ({ roomId: clearedRoomId }) => {
      if (clearedRoomId !== roomId) return;
      snapshotVersionRef.current = null;
      resetPredictionState();
      setRecentGuesses([]);
      setCanRedo(false);
      syncStrokesState([]);
      lastGuessLabelRef.current = "";
      lastCelebratedLabelRef.current = "";
      if (isLoadingSnapshotRef.current) {
        pendingRemoteStrokesRef.current.push({ type: "clear" });
        return;
      }
      clearLogicalCanvas();
    };

    const handleCursorMove = (cursor) => {
      if (!cursor?.socketId) return;
      setRemoteCursors((prev) => {
        const entry = { ...cursor, updatedAt: Date.now() };
        const idx = prev.findIndex((c) => c.socketId === cursor.socketId);
        if (idx === -1) return [...prev.slice(-19), entry];
        const next = [...prev];
        next[idx] = entry;
        return next;
      });
    };

    const handleCursorLeave = ({ socketId }) => {
      if (!socketId) return;
      setRemoteCursors((prev) => prev.filter((c) => c.socketId !== socketId));
    };

    const handleChatMessage = (msg) => {
      if (msg?.roomId && msg.roomId !== roomId) return;
      setChatMessages((prev) => [...prev.slice(-(MAX_CHAT_MESSAGES - 1)), msg]);
    };

    const handleChatHint = ({ text }) => {
      if (!text) return;
      setChatHint(text);
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
      hintTimerRef.current = setTimeout(() => setChatHint(""), 3500);
    };

    const handlePartyState = (nextParty) => {
      if (nextParty?.roomId && nextParty.roomId !== roomId) return;
      setParty(nextParty);
      if (nextParty?.phase !== "choosing") setWordChoices([]);
      if (nextParty?.phase !== "drawing") setSecretWord("");
    };

    const handleWordChoices = ({ roomId: targetId, choices }) => {
      if (targetId !== roomId) return;
      setWordChoices(Array.isArray(choices) ? choices : []);
    };

    const handleSecretWord = ({ roomId: targetId, word }) => {
      if (targetId !== roomId) return;
      setSecretWord(word || "");
      setWordChoices([]);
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
      setRemoteCursors([]);
      resetPredictionState();
    };

    socket.on("drawing", drawRemoteStroke);
    socket.on("ai_prediction", handleAiPrediction);
    socket.on("room:member_count", handleMemberCount);
    socket.on("room:ai_state", handleAIState);
    socket.on("room:board_sync", handleBoardSync);
    socket.on("room:canvas_cleared", handleCanvasCleared);
    socket.on("cursor:move", handleCursorMove);
    socket.on("cursor:leave", handleCursorLeave);
    socket.on("chat:message", handleChatMessage);
    socket.on("chat:hint", handleChatHint);
    socket.on("party:state", handlePartyState);
    socket.on("party:word_choices", handleWordChoices);
    socket.on("party:secret_word", handleSecretWord);
    socket.on("connect", joinRoom);
    socket.on("connect_error", handleConnectError);
    socket.on("disconnect", handleDisconnect);
    socket.on("room:closed", handleRoomClosed);

    if (socket.connected) joinRoom();
    else socket.connect();

    return () => {
      disposed = true;
      snapshotVersionRef.current = null;
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
      socket.off("drawing", drawRemoteStroke);
      socket.off("ai_prediction", handleAiPrediction);
      socket.off("room:member_count", handleMemberCount);
      socket.off("room:ai_state", handleAIState);
      socket.off("room:board_sync", handleBoardSync);
      socket.off("room:canvas_cleared", handleCanvasCleared);
      socket.off("cursor:move", handleCursorMove);
      socket.off("cursor:leave", handleCursorLeave);
      socket.off("chat:message", handleChatMessage);
      socket.off("chat:hint", handleChatHint);
      socket.off("party:state", handlePartyState);
      socket.off("party:word_choices", handleWordChoices);
      socket.off("party:secret_word", handleSecretWord);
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
    appendStrokeSegmentLocally,
    syncStrokesState,
  ]);

  const emitDrawing = useCallback(
    (payload) => {
      const socket = socketRef.current;
      if (!socket?.connected || !isJoinedRef.current) return;
      appendStrokeSegmentLocally(currentUserId || "local", payload);
      setCanRedo(false);
      socket.emit("drawing", payload);
    },
    [appendStrokeSegmentLocally, currentUserId]
  );

  const emitCursor = useCallback((point, color, isEraser, isDrawing = false) => {
    const socket = socketRef.current;
    if (!socket?.connected || !isJoinedRef.current || !point) return;
    socket.emit("cursor:move", { x: point.x, y: point.y, color, isEraser, isDrawing });
  }, []);

  const submitSnapshot = useCallback(
    async ({ skipServerAi = false } = {}) => {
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
        socket.timeout(10000).emit(
          "stroke_completed",
          { roomId, imageSnapshot, skipServerAi },
          (error, result) => {
            if (version !== snapshotVersionRef.current) return;
            setIsAnalyzing(Boolean(result?.analyzing));
            if (error || result?.error) {
              setAiError(result?.error || "The whiteboard snapshot could not be synced.");
            }
          }
        );
      } catch (error) {
        if (version !== snapshotVersionRef.current) return;
        setIsAnalyzing(false);
        setAiError(error?.message || "Could not sync the drawing snapshot.");
      }
    },
    [canvasRef, roomId]
  );

  const publishClientPredictions = useCallback(
    (predictions, errorMessage = "") => {
      setIsAnalyzing(false);
      if (errorMessage) {
        setAiError(errorMessage);
        return;
      }
      const socket = socketRef.current;
      if (socket?.connected && isJoinedRef.current && isAIEnabled && predictions?.length > 0) {
        socket.emit("ai:client_prediction", { predictions });
      }
    },
    [isAIEnabled]
  );

  const clearRoomCanvas = useCallback(() => {
    if (!isJoinedRef.current) return false;
    snapshotVersionRef.current = null;
    clearLogicalCanvas();
    resetPredictionState();
    setRecentGuesses([]);
    setCanRedo(false);
    syncStrokesState([]);
    lastGuessLabelRef.current = "";
    lastCelebratedLabelRef.current = "";
    socketRef.current?.emit("room:clear_canvas");
    return true;
  }, [clearLogicalCanvas, resetPredictionState, syncStrokesState]);

  const undoStroke = useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected || !isJoinedRef.current) return;
    socket.emit("room:undo", (result) => {
      if (result?.success) {
        setCanRedo(Boolean(result.canRedo));
        playSound("click");
      }
    });
  }, []);

  const redoStroke = useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected || !isJoinedRef.current) return;
    socket.emit("room:redo", (result) => {
      if (result?.success) {
        setCanRedo(Boolean(result.canRedo));
        playSound("click");
      }
    });
  }, []);

  const toggleAI = useCallback(() => {
    if (!isHost || !isJoinedRef.current || isAIToggling) return;
    setAiError("");
    setIsAIToggling(true);
    socketRef.current?.emit("room:ai_toggle", { roomId, enabled: !isAIEnabled }, (result) => {
      setIsAIToggling(false);
      if (result?.error) {
        setAiError(result.error);
        return;
      }
      const nextEnabled = Boolean(result?.aiEnabled);
      setIsAIEnabled(nextEnabled);
      if (!nextEnabled) resetPredictionState();
      onRoomState?.({ aiEnabled: nextEnabled });
    });
  }, [isHost, isAIToggling, isAIEnabled, roomId, onRoomState, resetPredictionState]);

  const sendChat = useCallback((text) => {
    const socket = socketRef.current;
    if (!socket?.connected || !isJoinedRef.current || !text.trim()) return;
    socket.emit("chat:message", { text: text.trim() });
  }, []);

  const startParty = useCallback((options = {}) => {
    const socket = socketRef.current;
    if (!socket?.connected || !isJoinedRef.current) return;
    socket.emit("party:start", options);
  }, []);

  const chooseWord = useCallback((word) => {
    const socket = socketRef.current;
    if (!socket?.connected || !isJoinedRef.current) return;
    socket.emit("party:choose_word", { word });
  }, []);

  const stopParty = useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected || !isJoinedRef.current) return;
    socket.emit("party:stop");
  }, []);

  const retryConnect = useCallback(() => {
    setIsReconnecting(true);
    const socket = socketRef.current || getSocket();
    socket.connect();
  }, []);

  const canUndo = strokes.some((s) => s.ownerId === currentUserId);

  return {
    isJoined,
    isJoinedRef,
    isReconnecting,
    isHost,
    currentUserId,
    isAIEnabled,
    isAIToggling,
    isAnalyzing,
    aiError,
    guess,
    topPredictions,
    recentGuesses,
    noGuessYet,
    celebrationCount,
    strokes,
    canUndo,
    canRedo,
    remoteCursors,
    chatMessages,
    chatHint,
    party,
    wordChoices,
    secretWord,
    emitDrawing,
    emitCursor,
    submitSnapshot,
    publishClientPredictions,
    clearRoomCanvas,
    undoStroke,
    redoStroke,
    toggleAI,
    sendChat,
    startParty,
    chooseWord,
    stopParty,
    retryConnect,
    cancelPendingSnapshot,
    registerLocalStrokeActive,
    setIsAnalyzing,
  };
}
