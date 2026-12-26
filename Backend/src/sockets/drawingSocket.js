const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { readSnapshot, snapshotUrl } = require("./snapshot");
const { classifySketch } = require("../ai/sketch");
const {
  maskWord,
  normalizeGuess,
  pickWordChoices,
  isCloseGuess,
} = require("./gameWords");

const rooms = new Map();
const MAX_ROOM_NAME_LENGTH = 40;
const MAX_ROOM_MEMBERS = 20;
const MAX_STROKES = 400;
const MAX_REDO_PER_USER = 40;
const MAX_CHAT_LENGTH = 160;
const BRUSH_TYPES = new Set(["normal", "spray", "calligraphy", "glow"]);
const GUESSER_ID = "__guesser__";
const CHOOSING_SECONDS = 15;
const ROUND_END_SECONDS = 5;

function readPoint(point) {
  if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return null;
  return { x: point.x, y: point.y };
}

function readSegment(data) {
  if (!data || !BRUSH_TYPES.has(data.brushType) || typeof data.isEraser !== "boolean") return null;
  if (!Number.isInteger(data.brushSize) || data.brushSize < 1 || data.brushSize > 80) return null;
  if (typeof data.color !== "string" || !/^#[0-9a-f]{6}$/i.test(data.color)) return null;
  const prevPoint = readPoint(data.prevPoint);
  const currentPoint = readPoint(data.currentPoint);
  if (!currentPoint || (data.prevPoint != null && !prevPoint)) return null;
  const segment = {
    prevPoint,
    currentPoint,
    color: data.color,
    brushSize: data.brushSize,
    brushType: data.brushType,
    isEraser: data.isEraser,
  };
  if (Number.isInteger(data.seed) && data.seed >= 0 && data.seed <= 0xffffffff) {
    segment.seed = data.seed;
  }
  if (typeof data.strokeId === "string" && data.strokeId.trim() && data.strokeId.length <= 40) {
    segment.strokeId = data.strokeId.trim();
  }
  return segment;
}

function readPredictions(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (item) =>
        typeof item?.label === "string" &&
        item.label.trim().length > 0 &&
        item.label.length <= 64 &&
        Number.isFinite(item.score) &&
        item.score >= 0 &&
        item.score <= 1
    )
    .slice(0, 3)
    .map(({ label, score }) => ({ label: label.trim(), score }));
}

function cancelPrediction(room) {
  room.pending = null;
  if (room.submission) room.submission.analyze = false;
}

function clearBoard(room) {
  room.snapshot = null;
  room.drawers.clear();
  room.submission = null;
  room.pending = null;
  room.strokes = [];
  room.redoStacks.clear();
}

function clearPartyTimer(room) {
  if (room.party?.timer) {
    clearTimeout(room.party.timer);
    room.party.timer = null;
  }
}

function createInitialParty() {
  return {
    phase: "lobby", // lobby | choosing | drawing | round_end | game_over
    round: 0,
    totalRounds: 3,
    roundSeconds: 60,
    turnOrder: [],
    turnIndex: -1,
    drawerId: null,
    drawerName: "",
    wordChoices: [],
    secretWord: "",
    usedWords: new Set(),
    guessedUserIds: new Set(),
    scores: new Map(), // userId -> { id, name, score }
    endsAt: null,
    roundWinner: null,
    aiWonRound: false,
    lastWord: "",
    timer: null,
  };
}

function getMemberName(room, userId) {
  return room.memberNames.get(userId) || `Player-${String(userId).slice(-4)}`;
}

function serializeScores(room) {
  const list = [...room.party.scores.values()];
  return list.sort((a, b) => b.score - a.score);
}

function partySummary(room) {
  const p = room.party;
  return {
    roomId: room.id,
    mode: room.mode,
    phase: p.phase,
    round: p.round,
    totalRounds: p.totalRounds,
    roundSeconds: p.roundSeconds,
    drawerId: p.drawerId,
    drawerName: p.drawerName,
    wordHint: p.phase === "drawing" && p.secretWord ? maskWord(p.secretWord) : "",
    revealedWord: p.phase === "round_end" || p.phase === "game_over" ? p.lastWord : "",
    endsAt: p.endsAt,
    scores: serializeScores(room),
    guessedUserIds: [...p.guessedUserIds],
    roundWinner: p.roundWinner,
    aiWonRound: p.aiWonRound,
  };
}

function emitPartyState(io, room) {
  io.to(room.channel).emit("party:state", partySummary(room));
}

function emitDrawerPrivate(io, room) {
  const p = room.party;
  for (const [socketId, uid] of room.members.entries()) {
    if (uid !== p.drawerId) continue;
    const s = io.sockets.sockets.get(socketId);
    if (!s) continue;
    if (p.phase === "choosing") {
      s.emit("party:word_choices", { roomId: room.id, choices: p.wordChoices });
    } else if (p.phase === "drawing") {
      s.emit("party:secret_word", { roomId: room.id, word: p.secretWord });
    }
  }
}

function emitSystemChat(io, room, text, tone = "info") {
  io.to(room.channel).emit("chat:message", {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    roomId: room.id,
    system: true,
    tone,
    text,
    createdAt: Date.now(),
  });
}

function ensureScoreEntry(room, userId, name) {
  if (!room.party.scores.has(userId)) {
    room.party.scores.set(userId, { id: userId, name, score: 0 });
  } else if (name) {
    room.party.scores.get(userId).name = name;
  }
}

function endCurrentRound(io, room, reason = "time") {
  const p = room.party;
  if (p.phase !== "drawing" && p.phase !== "choosing") return;
  clearPartyTimer(room);
  p.lastWord = p.secretWord || p.lastWord;
  p.secretWord = "";
  p.wordChoices = [];
  p.phase = "round_end";
  p.endsAt = Date.now() + ROUND_END_SECONDS * 1000;
  emitPartyState(io, room);

  const label = p.lastWord ? `"${p.lastWord}"` : "the word";
  if (reason === "all_guessed") {
    emitSystemChat(io, room, `Everyone guessed ${label}!`, "success");
  } else if (reason === "drawer_left") {
    emitSystemChat(io, room, `The drawer left. The word was ${label}.`, "info");
  } else {
    emitSystemChat(io, room, `Time is up! The word was ${label}.`, "info");
  }

  p.timer = setTimeout(() => {
    advancePartyTurn(io, room);
  }, ROUND_END_SECONDS * 1000);
  p.timer.unref?.();
}

function startDrawingPhase(io, room, word) {
  const p = room.party;
  clearPartyTimer(room);
  clearBoard(room);
  io.to(room.channel).emit("room:canvas_cleared", { roomId: room.id });

  p.secretWord = word;
  p.lastWord = word;
  p.usedWords.add(word);
  p.wordChoices = [];
  p.guessedUserIds.clear();
  p.roundWinner = null;
  p.aiWonRound = false;
  p.phase = "drawing";
  p.endsAt = Date.now() + p.roundSeconds * 1000;

  emitPartyState(io, room);
  emitDrawerPrivate(io, room);
  emitSystemChat(io, room, `${p.drawerName} is drawing now!`, "info");

  p.timer = setTimeout(() => {
    endCurrentRound(io, room, "time");
  }, p.roundSeconds * 1000);
  p.timer.unref?.();
}

function advancePartyTurn(io, room) {
  const p = room.party;
  if (room.mode !== "party" || !rooms.has(room.id)) return;
  clearPartyTimer(room);

  const activeUserIds = [...new Set(room.members.values())];
  if (activeUserIds.length === 0) return;

  p.turnIndex += 1;
  if (p.turnIndex >= p.turnOrder.length) {
    p.round += 1;
    p.turnOrder = activeUserIds;
    p.turnIndex = 0;
  }

  if (p.round > p.totalRounds) {
    p.phase = "game_over";
    p.endsAt = null;
    p.secretWord = "";
    emitPartyState(io, room);
    emitSystemChat(io, room, "Game over! Check the podium.", "success");
    return;
  }

  // Skip drawers who left mid-game.
  let drawerId = p.turnOrder[p.turnIndex];
  while (drawerId && !activeUserIds.includes(drawerId) && p.turnIndex < p.turnOrder.length - 1) {
    p.turnIndex += 1;
    drawerId = p.turnOrder[p.turnIndex];
  }
  if (!drawerId || !activeUserIds.includes(drawerId)) {
    drawerId = activeUserIds[0];
  }

  p.drawerId = drawerId;
  p.drawerName = getMemberName(room, drawerId);
  ensureScoreEntry(room, drawerId, p.drawerName);
  p.wordChoices = pickWordChoices(3, p.usedWords);
  p.secretWord = "";
  p.guessedUserIds.clear();
  p.phase = "choosing";
  p.endsAt = Date.now() + CHOOSING_SECONDS * 1000;

  emitPartyState(io, room);
  emitDrawerPrivate(io, room);

  p.timer = setTimeout(() => {
    if (p.phase === "choosing" && p.wordChoices.length > 0) {
      startDrawingPhase(io, room, p.wordChoices[0]);
    }
  }, CHOOSING_SECONDS * 1000);
  p.timer.unref?.();
}

function checkAiPartyWin(io, room, predictions) {
  const p = room.party;
  if (room.mode !== "party" || p.phase !== "drawing" || p.aiWonRound || !p.secretWord) return;
  const top = predictions?.[0];
  if (!top || top.score < 0.7) return;
  if (normalizeGuess(top.label) !== normalizeGuess(p.secretWord)) return;

  p.aiWonRound = true;
  ensureScoreEntry(room, GUESSER_ID, "The Guesser");
  room.party.scores.get(GUESSER_ID).score += 250;
  emitSystemChat(
    io,
    room,
    `The Guesser spotted "${p.secretWord}" at ${Math.round(top.score * 100)}%! (+250)`,
    "ai"
  );
  emitPartyState(io, room);
}

// A cold model load may span several strokes. Keep only the newest waiting
// snapshot and never publish a result after a clear, close or AI toggle.
async function predictLatest(io, room, classify) {
  if (room.analyzing) return;
  room.analyzing = true;
  try {
    while (room.pending) {
      const snapshot = room.pending;
      let result;
      try {
        const predictions = await classify(snapshot);
        result = { predictions };
      } catch (error) {
        console.error("Doodle recognition failed:", error.message);
        result = { predictions: [], error: "AI recognition is unavailable. Try drawing again." };
      }
      if (room.pending !== snapshot) continue;
      room.pending = null;
      io.to(room.channel).emit("ai_prediction", { roomId: room.id, ...result });
      if (result.predictions?.length) {
        checkAiPartyWin(io, room, result.predictions);
      }
    }
  } finally {
    room.analyzing = false;
  }
}

function reply(ack, result) {
  if (typeof ack === "function") ack(result);
}

function roomChannel(roomId) {
  return `room:${roomId}`;
}

function roomSummary(room) {
  return {
    id: room.id,
    name: room.name,
    memberCount: room.members.size,
    maxMembers: MAX_ROOM_MEMBERS,
    aiEnabled: room.aiEnabled,
    mode: room.mode,
    createdAt: room.createdAt,
  };
}

function listRooms() {
  return [...rooms.values()]
    .map(roomSummary)
    .sort((left, right) => left.name.localeCompare(right.name));
}

function broadcastRoomList(io) {
  io.emit("lobby:rooms", listRooms());
}

function broadcastRoomStatus(io, room) {
  for (const socketId of room.members.keys()) {
    const memberSocket = io.sockets.sockets.get(socketId);
    if (!memberSocket) continue;
    memberSocket.emit("room:member_count", {
      roomId: room.id,
      memberCount: room.members.size,
      isHost: room.hostUserId === memberSocket.data.userId,
    });
  }
}

function createRoomId() {
  let id;
  do {
    id = crypto.randomBytes(5).toString("hex").toUpperCase();
  } while (rooms.has(id));
  return id;
}

async function leaveActiveRoom(socket, io) {
  const roomId = socket.data.activeRoomId;
  if (!roomId) return;

  socket.data.activeRoomId = null;

  const room = rooms.get(roomId);
  if (!room) return;

  room.members.delete(socket.id);
  room.drawers.delete(socket.id);
  socket.to(room.channel).emit("cursor:leave", { socketId: socket.id });
  await socket.leave(room.channel);

  if (room.hostUserId === socket.data.userId) {
    const nextMemberId = room.members.keys().next().value;
    room.hostUserId = nextMemberId ? room.members.get(nextMemberId) : null;
  }

  if (room.members.size === 0) {
    clearPartyTimer(room);
    clearBoard(room);
    rooms.delete(roomId);
  } else {
    if (
      room.mode === "party" &&
      (room.party.phase === "choosing" || room.party.phase === "drawing") &&
      room.party.drawerId === socket.data.userId
    ) {
      const stillInRoom = [...room.members.values()].includes(socket.data.userId);
      if (!stillInRoom) endCurrentRound(io, room, "drawer_left");
    }
    broadcastRoomStatus(io, room);
  }

  broadcastRoomList(io);
}

function recordStrokeSegment(room, ownerId, segment) {
  if (!segment.strokeId) return;
  let stroke = null;
  for (let i = room.strokes.length - 1; i >= 0; i--) {
    if (room.strokes[i].id === segment.strokeId && room.strokes[i].ownerId === ownerId) {
      stroke = room.strokes[i];
      break;
    }
  }
  if (!stroke) {
    stroke = { id: segment.strokeId, ownerId, segments: [] };
    room.strokes.push(stroke);
    room.redoStacks.delete(ownerId);
    if (room.strokes.length > MAX_STROKES) {
      room.strokes.splice(0, room.strokes.length - MAX_STROKES);
    }
  }
  if (stroke.segments.length < 1500) {
    stroke.segments.push(segment);
  }
}

module.exports = function (io, classify = classifySketch) {
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Authentication required"));

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (!decoded.id) return next(new Error("Invalid authentication token"));
      socket.data.userId = String(decoded.id);
      socket.data.username =
        typeof decoded.username === "string" && decoded.username.trim()
          ? decoded.username.trim().slice(0, 24)
          : `Artist-${String(decoded.id).slice(-4)}`;
      next();
    } catch (error) {
      next(new Error("Invalid or expired authentication token"));
    }
  });

  io.on("connection", (socket) => {
    socket.data.activeRoomId = null;
    console.log(`Authenticated user connected to drawing lobby: ${socket.id}`);

    socket.on("lobby:list", (ack) => {
      reply(ack, { rooms: listRooms() });
    });

    socket.on("room:create", async (data, ack) => {
      const name = typeof data?.name === "string" ? data.name.trim() : "";
      if (!name || name.length > MAX_ROOM_NAME_LENGTH) {
        return reply(ack, {
          error: `Room name must be between 1 and ${MAX_ROOM_NAME_LENGTH} characters`,
        });
      }

      await leaveActiveRoom(socket, io);
      if (!socket.connected) return;

      const id = createRoomId();
      const room = {
        id,
        name,
        channel: roomChannel(id),
        hostUserId: socket.data.userId,
        members: new Map(),
        memberNames: new Map(),
        snapshot: null,
        strokes: [],
        redoStacks: new Map(),
        drawers: new Set(),
        submission: null,
        pending: null,
        analyzing: false,
        aiEnabled: false,
        mode: "free",
        party: createInitialParty(),
        createdAt: new Date().toISOString(),
      };
      rooms.set(id, room);
      room.members.set(socket.id, socket.data.userId);
      room.memberNames.set(socket.data.userId, socket.data.username);
      socket.data.activeRoomId = id;
      await socket.join(room.channel);

      reply(ack, {
        room: roomSummary(room),
        isHost: true,
        snapshot: null,
        strokes: [],
        party: partySummary(room),
        userId: socket.data.userId,
      });
      broadcastRoomList(io);
    });

    socket.on("room:join", async (data, ack) => {
      const roomId = typeof data?.roomId === "string" ? data.roomId.trim().toUpperCase() : "";
      const room = rooms.get(roomId);
      if (!room) return reply(ack, { error: "Room not found. It may have closed." });

      if (socket.data.activeRoomId === roomId) {
        return reply(ack, {
          room: roomSummary(room),
          isHost: room.hostUserId === socket.data.userId,
          snapshot: snapshotUrl(room.snapshot),
          strokes: room.strokes,
          party: partySummary(room),
          userId: socket.data.userId,
        });
      }

      if (room.members.size >= MAX_ROOM_MEMBERS) {
        return reply(ack, { error: "This room is full." });
      }

      await leaveActiveRoom(socket, io);
      if (!socket.connected) return;
      if (rooms.get(roomId) !== room) {
        return reply(ack, { error: "Room not found. It may have closed." });
      }
      if (room.members.size >= MAX_ROOM_MEMBERS) {
        return reply(ack, { error: "This room is full." });
      }
      room.members.set(socket.id, socket.data.userId);
      room.memberNames.set(socket.data.userId, socket.data.username);
      socket.data.activeRoomId = roomId;
      await socket.join(room.channel);

      const result = {
        room: roomSummary(room),
        isHost: room.hostUserId === socket.data.userId,
        snapshot: snapshotUrl(room.snapshot),
        strokes: room.strokes,
        party: partySummary(room),
        userId: socket.data.userId,
      };
      reply(ack, result);
      emitDrawerPrivate(io, room);
      broadcastRoomStatus(io, room);
      broadcastRoomList(io);
    });

    socket.on("room:leave", async (data, ack) => {
      const requestedRoomId = typeof data?.roomId === "string"
        ? data.roomId.trim().toUpperCase()
        : socket.data.activeRoomId;
      if (socket.data.activeRoomId && requestedRoomId !== socket.data.activeRoomId) {
        return reply(ack, { error: "You are not in that room." });
      }
      await leaveActiveRoom(socket, io);
      reply(ack, { success: true });
    });

    socket.on("room:close", async (data, ack) => {
      const roomId = typeof data?.roomId === "string" ? data.roomId.trim().toUpperCase() : "";
      const room = rooms.get(roomId);
      if (!room) return reply(ack, { error: "Room not found." });
      if (room.hostUserId !== socket.data.userId) {
        return reply(ack, { error: "Only the room host can close it." });
      }

      clearPartyTimer(room);
      clearBoard(room);
      io.to(room.channel).emit("room:closed", { roomId });
      const memberSockets = [...room.members.keys()]
        .map((socketId) => io.sockets.sockets.get(socketId))
        .filter(Boolean);
      await Promise.all(memberSockets.map(async (memberSocket) => {
        memberSocket.data.activeRoomId = null;
        await memberSocket.leave(room.channel);
      }));
      rooms.delete(roomId);
      reply(ack, { success: true });
      broadcastRoomList(io);
    });

    socket.on("room:ai_toggle", (data, ack) => {
      const roomId = typeof data?.roomId === "string" ? data.roomId.trim().toUpperCase() : "";
      const room = rooms.get(roomId);
      if (!room || socket.data.activeRoomId !== roomId) {
        return reply(ack, { error: "Join the room before changing its AI setting." });
      }
      if (room.hostUserId !== socket.data.userId) {
        return reply(ack, { error: "Only the room host can change the AI setting." });
      }
      if (typeof data?.enabled !== "boolean") {
        return reply(ack, { error: "Choose whether AI enhancement should be on or off." });
      }

      room.aiEnabled = data.enabled;
      if (!room.aiEnabled) cancelPrediction(room);
      const result = { roomId, enabled: room.aiEnabled };
      io.to(room.channel).emit("room:ai_state", result);
      broadcastRoomList(io);
      reply(ack, { aiEnabled: room.aiEnabled });
    });

    socket.on("room:clear_canvas", (ack) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room) return reply(ack, { error: "Join a room before clearing the canvas." });

      clearBoard(room);
      socket.to(room.channel).emit("room:canvas_cleared", { roomId: room.id });
      reply(ack, { success: true });
    });

    // Per-user undo/redo based on the room's stroke operation log.
    socket.on("room:undo", (ack) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room) return reply(ack, { error: "Join a room first." });

      let targetIndex = -1;
      for (let i = room.strokes.length - 1; i >= 0; i--) {
        if (room.strokes[i].ownerId === socket.data.userId) {
          targetIndex = i;
          break;
        }
      }
      if (targetIndex === -1) return reply(ack, { skipped: true });

      const [removed] = room.strokes.splice(targetIndex, 1);
      const stack = room.redoStacks.get(socket.data.userId) || [];
      stack.push(removed);
      if (stack.length > MAX_REDO_PER_USER) stack.shift();
      room.redoStacks.set(socket.data.userId, stack);

      cancelPrediction(room);
      room.snapshot = null;
      io.to(room.channel).emit("room:board_sync", { roomId: room.id, strokes: room.strokes });
      reply(ack, { success: true, canRedo: stack.length > 0 });
    });

    socket.on("room:redo", (ack) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room) return reply(ack, { error: "Join a room first." });

      const stack = room.redoStacks.get(socket.data.userId);
      if (!stack || stack.length === 0) return reply(ack, { skipped: true });

      const restored = stack.pop();
      room.strokes.push(restored);
      cancelPrediction(room);
      room.snapshot = null;
      io.to(room.channel).emit("room:board_sync", { roomId: room.id, strokes: room.strokes });
      reply(ack, { success: true, canRedo: stack.length > 0 });
    });

    // Volatile live named cursors (zero DB overhead).
    socket.on("cursor:move", (data) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room) return;
      if (!Number.isFinite(data?.x) || !Number.isFinite(data?.y)) return;
      const color =
        typeof data?.color === "string" && /^#[0-9a-f]{6}$/i.test(data.color)
          ? data.color
          : "#1267D6";
      socket.to(room.channel).volatile.emit("cursor:move", {
        socketId: socket.id,
        userId: socket.data.userId,
        username: socket.data.username,
        x: Math.max(0, Math.min(1600, data.x)),
        y: Math.max(0, Math.min(1000, data.y)),
        color,
        isEraser: Boolean(data?.isEraser),
        isDrawing: Boolean(data?.isDrawing),
      });
    });

    socket.on("drawing", (data) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room) return;
      const segment = readSegment(data);
      if (!segment) return;

      if (room.mode === "party" && room.party.phase === "drawing" && room.party.drawerId !== socket.data.userId) {
        return;
      }

      if (segment.prevPoint && !room.drawers.has(socket.id)) {
        room.drawers.add(socket.id);
        cancelPrediction(room);
      }
      recordStrokeSegment(room, socket.data.userId, segment);
      socket.to(room.channel).emit("drawing", segment);
    });

    socket.on("stroke_completed", async (data, ack) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room || (data?.roomId && data.roomId !== room.id) || !room.drawers.delete(socket.id)) {
        return reply(ack, { skipped: true });
      }

      const submission = { analyze: room.aiEnabled && data?.skipServerAi !== true };
      room.submission = submission;
      const snapshot = await readSnapshot(data?.imageSnapshot);
      if (room.submission !== submission) return reply(ack, { skipped: true });
      room.submission = null;
      if (!snapshot) {
        return reply(ack, { error: "Could not read the whiteboard snapshot." });
      }

      room.snapshot = { bytes: snapshot.bytes, format: snapshot.format };
      reply(ack, { analyzing: submission.analyze });
      if (submission.analyze) {
        room.pending = snapshot;
        await predictLatest(io, room, classify);
      }
    });

    // Optional relay for browser Web Worker QuickDraw predictions.
    socket.on("ai:client_prediction", (data) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room || !room.aiEnabled) return;
      const predictions = readPredictions(data?.predictions);
      if (predictions.length === 0) return;
      io.to(room.channel).emit("ai_prediction", { roomId: room.id, predictions });
      checkAiPartyWin(io, room, predictions);
    });

    // Party Mode controls (host starts/stops, active drawer chooses word).
    socket.on("party:start", (data, ack) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room) return reply(ack, { error: "Join a room first." });
      if (room.hostUserId !== socket.data.userId) {
        return reply(ack, { error: "Only the room host can start Party Mode." });
      }

      const rounds = Math.max(1, Math.min(6, Number(data?.rounds) || 3));
      const roundSeconds = Math.max(30, Math.min(120, Number(data?.roundSeconds) || 60));

      clearPartyTimer(room);
      room.mode = "party";
      room.party = createInitialParty();
      room.party.totalRounds = rounds;
      room.party.roundSeconds = roundSeconds;
      room.party.round = 1;
      room.party.turnOrder = [...new Set(room.members.values())];
      room.party.turnIndex = -1;
      for (const uid of room.party.turnOrder) {
        ensureScoreEntry(room, uid, getMemberName(room, uid));
      }

      broadcastRoomList(io);
      advancePartyTurn(io, room);
      reply(ack, { success: true });
    });

    socket.on("party:choose_word", (data, ack) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room || room.mode !== "party") return reply(ack, { error: "Party Mode is not active." });
      if (room.party.phase !== "choosing" || room.party.drawerId !== socket.data.userId) {
        return reply(ack, { error: "Only the current drawer can pick a word." });
      }
      const word = typeof data?.word === "string" ? data.word.trim() : "";
      if (!room.party.wordChoices.includes(word)) {
        return reply(ack, { error: "Pick one of the offered words." });
      }
      startDrawingPhase(io, room, word);
      reply(ack, { success: true });
    });

    socket.on("party:stop", (ack) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room) return reply(ack, { error: "Join a room first." });
      if (room.hostUserId !== socket.data.userId) {
        return reply(ack, { error: "Only the room host can end Party Mode." });
      }
      clearPartyTimer(room);
      room.mode = "free";
      room.party = createInitialParty();
      emitPartyState(io, room);
      broadcastRoomList(io);
      emitSystemChat(io, room, "Returned to Free Draw.", "info");
      reply(ack, { success: true });
    });

    // Room chat + live Party Mode guess matching.
    socket.on("chat:message", (data, ack) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room) return reply(ack, { error: "Join a room before chatting." });
      const text = typeof data?.text === "string" ? data.text.trim().slice(0, MAX_CHAT_LENGTH) : "";
      if (!text) return reply(ack, { skipped: true });

      const p = room.party;
      if (room.mode === "party" && p.phase === "drawing" && p.secretWord) {
        const isDrawer = socket.data.userId === p.drawerId;
        const alreadyGuessed = p.guessedUserIds.has(socket.data.userId);
        const normText = normalizeGuess(text);
        const normSecret = normalizeGuess(p.secretWord);

        // Hide the secret word if the drawer accidentally types it.
        if (isDrawer && normText === normSecret) {
          socket.emit("chat:hint", { text: "Shh! Don't type the secret word." });
          return reply(ack, { blocked: true });
        }

        if (!isDrawer && !alreadyGuessed && normText === normSecret) {
          p.guessedUserIds.add(socket.data.userId);
          const remainingMs = Math.max(0, (p.endsAt || Date.now()) - Date.now());
          const ratio = Math.min(1, remainingMs / (p.roundSeconds * 1000));
          const points = Math.max(100, Math.round(100 + 400 * ratio));

          ensureScoreEntry(room, socket.data.userId, socket.data.username);
          p.scores.get(socket.data.userId).score += points;
          ensureScoreEntry(room, p.drawerId, p.drawerName);
          p.scores.get(p.drawerId).score += 75;
          if (!p.roundWinner) p.roundWinner = socket.data.username;

          emitSystemChat(io, room, `${socket.data.username} guessed the word! (+${points})`, "success");
          emitPartyState(io, room);

          const nonDrawers = [...new Set(room.members.values())].filter((id) => id !== p.drawerId);
          if (nonDrawers.length > 0 && nonDrawers.every((id) => p.guessedUserIds.has(id))) {
            endCurrentRound(io, room, "all_guessed");
          }
          return reply(ack, { guessed: true, points });
        }

        if (!isDrawer && !alreadyGuessed && isCloseGuess(text, p.secretWord)) {
          socket.emit("chat:hint", { text: `"${text}" is so close!` });
        }
      }

      io.to(room.channel).emit("chat:message", {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        roomId: room.id,
        userId: socket.data.userId,
        username: socket.data.username,
        text,
        system: false,
        createdAt: Date.now(),
      });
      reply(ack, { success: true });
    });

    socket.on("disconnect", async () => {
      await leaveActiveRoom(socket, io);
      console.log(`User disconnected from drawing lobby: ${socket.id}`);
    });
  });
};
