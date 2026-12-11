require("dotenv").config();
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { pipeline, RawImage } = require("@huggingface/transformers");

const rooms = new Map();
const userStrokes = new Map();
const MAX_ROOM_NAME_LENGTH = 40;
const MAX_ROOM_MEMBERS = 20;
const MAX_SNAPSHOT_LENGTH = 5_000_000;
const MODEL_ID = process.env.HF_MODEL || "Xenova/quickdraw-mobilevit-small";
let classifierPromise = null;

function getClassifier() {
  if (!classifierPromise) {
    classifierPromise = pipeline("image-classification", MODEL_ID).catch((error) => {
      classifierPromise = null;
      throw error;
    });
  }
  return classifierPromise;
}

async function prepareSketchImage(blob) {
  const gray = (await RawImage.fromBlob(blob)).grayscale();
  const { width, height, data } = gray;

  let sum = 0;
  for (let i = 0; i < data.length; i += 1) {
    sum += data[i];
  }
  const mean = data.length > 0 ? sum / data.length : 0;
  const shouldInvert = mean > 127;

  const normalized = new Uint8ClampedArray(data.length);
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = y * width + x;
      const val = shouldInvert ? 255 - data[idx] : data[idx];
      normalized[idx] = val;
      if (val > 25) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return new RawImage(normalized, width, height, 1);
  }

  const boxW = maxX - minX + 1;
  const boxH = maxY - minY + 1;
  const side = Math.max(boxW, boxH);
  const pad = Math.max(4, Math.round(side * 0.15));
  const squareSize = side + pad * 2;
  const squareData = new Uint8ClampedArray(squareSize * squareSize);
  const offsetX = Math.floor((squareSize - boxW) / 2);
  const offsetY = Math.floor((squareSize - boxH) / 2);

  for (let y = 0; y < boxH; y += 1) {
    for (let x = 0; x < boxW; x += 1) {
      squareData[(offsetY + y) * squareSize + (offsetX + x)] =
        normalized[(minY + y) * width + (minX + x)];
    }
  }

  return new RawImage(squareData, squareSize, squareSize, 1);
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
  userStrokes.delete(socket.id);

  const room = rooms.get(roomId);
  if (!room) return;

  room.members.delete(socket.id);
  await socket.leave(room.channel);

  if (room.hostUserId === socket.data.userId) {
    const nextMemberId = room.members.keys().next().value;
    room.hostUserId = nextMemberId ? room.members.get(nextMemberId) : null;
  }

  if (room.members.size === 0) {
    rooms.delete(roomId);
  } else {
    broadcastRoomStatus(io, room);
  }

  broadcastRoomList(io);
}

module.exports = function (io) {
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
        aiEnabled: false,
        createdAt: new Date().toISOString(),
      };
      rooms.set(id, room);
      room.members.set(socket.id, socket.data.userId);
      socket.data.activeRoomId = id;
      userStrokes.set(socket.id, []);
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
          snapshot: room.snapshot,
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
      userStrokes.set(socket.id, []);
      await socket.join(room.channel);

      const result = {
        room: roomSummary(room),
        isHost: room.hostUserId === socket.data.userId,
        snapshot: room.snapshot,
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

      io.to(room.channel).emit("room:closed", { roomId });
      const memberSockets = [...room.members.keys()]
        .map((socketId) => io.sockets.sockets.get(socketId))
        .filter(Boolean);
      await Promise.all(memberSockets.map(async (memberSocket) => {
        memberSocket.data.activeRoomId = null;
        userStrokes.delete(memberSocket.id);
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
      const result = { roomId, enabled: room.aiEnabled };
      io.to(room.channel).emit("room:ai_state", result);
      broadcastRoomList(io);
      reply(ack, { aiEnabled: room.aiEnabled });
    });

    socket.on("room:clear_canvas", (ack) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room) return reply(ack, { error: "Join a room before clearing the canvas." });

      room.snapshot = null;
      for (const socketId of room.members.keys()) userStrokes.set(socketId, []);
      socket.to(room.channel).emit("room:canvas_cleared", { roomId: room.id });
      reply(ack, { success: true });
    });

    socket.on("drawing", (data) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room || !data || !data.currentPoint) return;

      socket.to(room.channel).emit("drawing", data);
      const strokes = userStrokes.get(socket.id);
      if (strokes && strokes.length < 5000) {
        strokes.push(data.currentPoint);
      }
    });

    socket.on("stroke_completed", async (data) => {
      const room = rooms.get(socket.data.activeRoomId);
      if (!room) return;

      const imageSnapshot = typeof data?.imageSnapshot === "string" ? data.imageSnapshot : "";
      const isDataUrl = /^data:image\/[a-zA-Z0-9.+-]+;base64,/.test(imageSnapshot);
      if (isDataUrl && imageSnapshot.length <= MAX_SNAPSHOT_LENGTH) {
        room.snapshot = imageSnapshot;
      }

      const points = userStrokes.get(socket.id) || [];
      if (!room.aiEnabled || points.length < 5 || !isDataUrl) {
        userStrokes.set(socket.id, []);
        if (room.aiEnabled && isDataUrl) {
          io.to(room.channel).emit("ai_prediction", { roomId: room.id, predictions: [] });
        } else {
          socket.emit("ai_prediction", { roomId: room.id, predictions: [] });
        }
        return;
      }

      try {
        const trimmed = imageSnapshot.trim();
        const mimeMatch = trimmed.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
        const mimeType = mimeMatch ? mimeMatch[1] : "image/png";
        const base64 = trimmed.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
        const buffer = Buffer.from(base64, "base64");
        const blob = new Blob([buffer], { type: mimeType });

        let aiSuggestions;
        try {
          const classifier = await getClassifier();
          const sketchImage = await prepareSketchImage(blob);
          const results = await classifier(sketchImage, { top_k: 1 });
          aiSuggestions = Array.isArray(results) ? results.slice(0, 1) : [];
        } catch (error) {
          if (error.message?.includes("logits is not iterable")) {
            aiSuggestions = [{ label: "User Doodle", score: 1.0 }];
          } else {
            throw error;
          }
        }

        io.to(room.channel).emit("ai_prediction", {
          roomId: room.id,
          predictions: aiSuggestions,
        });
      } catch (error) {
        console.log("AI analysis", error);
        socket.emit("ai_prediction", { roomId: room.id, predictions: [] });
      } finally {
        userStrokes.set(socket.id, []);
      }
    });

    socket.on("disconnect", async () => {
      await leaveActiveRoom(socket, io);
      console.log(`User disconnected from drawing lobby: ${socket.id}`);
    });
  });
};
