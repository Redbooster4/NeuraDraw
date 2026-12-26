const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { readSnapshot, snapshotUrl } = require("./snapshot");
const { classifySketch } = require("../ai/sketch");

const rooms = new Map();
const MAX_ROOM_NAME_LENGTH = 40;
const MAX_ROOM_MEMBERS = 20;
const BRUSH_TYPES = new Set(["normal", "spray", "calligraphy", "glow"]);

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
  const { color, brushSize, brushType, isEraser } = data;
  return { prevPoint, currentPoint, color, brushSize, brushType, isEraser };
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
  await socket.leave(room.channel);

  if (room.hostUserId === socket.data.userId) {
    const nextMemberId = room.members.keys().next().value;
    room.hostUserId = nextMemberId ? room.members.get(nextMemberId) : null;
  }

  if (room.members.size === 0) {
    clearBoard(room);
    rooms.delete(roomId);
  } else {
    broadcastRoomStatus(io, room);
  }

  broadcastRoomList(io);
}

module.exports = function (io, classify = classifySketch) {
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Authentication required"));

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (!decoded.id) return next(new Error("Invalid authentication token"));
      socket.data.userId = String(decoded.id);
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
        snapshot: null,
        drawers: new Set(),
        submission: null,
        pending: null,
        analyzing: false,
        aiEnabled: false,
        createdAt: new Date().toISOString(),
      };
      rooms.set(id, room);
      room.members.set(socket.id, socket.data.userId);
      socket.data.activeRoomId = id;
      await socket.join(room.channel);

      reply(ack, { room: roomSummary(room), isHost: true, snapshot: null });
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
      socket.data.activeRoomId = roomId;
      await socket.join(room.channel);

      const result = {
        room: roomSummary(room),
        isHost: room.hostUserId === socket.data.userId,
        snapshot: snapshotUrl(room.snapshot),
      };
      reply(ack, result);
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

    socket.on("drawing", (data) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room) return;
      const segment = readSegment(data);
      if (!segment) return;

      if (segment.prevPoint && !room.drawers.has(socket.id)) {
        room.drawers.add(socket.id);
        cancelPrediction(room);
      }
      socket.to(room.channel).emit("drawing", segment);
    });

    socket.on("stroke_completed", async (data, ack) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room || (data?.roomId && data.roomId !== room.id) || !room.drawers.delete(socket.id)) {
        return reply(ack, { skipped: true });
      }

      const submission = { analyze: room.aiEnabled };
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

    socket.on("disconnect", async () => {
      await leaveActiveRoom(socket, io);
      console.log(`User disconnected from drawing lobby: ${socket.id}`);
    });
  });
};
