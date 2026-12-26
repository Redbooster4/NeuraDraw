const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const Client = require("socket.io-client");
const drawingSocket = require("../src/sockets/drawingSocket");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

function createTestServer(classify) {
  const server = http.createServer();
  const io = new Server(server, { cors: { origin: true } });
  drawingSocket(io, classify);
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise((done) => io.close(() => server.close(done))),
      });
    });
  });
}

function connectClient(url, id, username) {
  const token = jwt.sign({ id, username }, process.env.JWT_SECRET);
  return new Promise((resolve, reject) => {
    const client = Client(url, { auth: { token }, transports: ["websocket"] });
    client.once("connect", () => resolve(client));
    client.once("connect_error", reject);
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve) => {
    if (payload === undefined) socket.emit(event, resolve);
    else socket.emit(event, payload, resolve);
  });
}

function onceEvent(socket, event, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeoutMs);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

test("per-user undo and redo remove only the caller's own strokes", async (t) => {
  const srv = await createTestServer(async () => []);
  t.after(srv.close);

  const host = await connectClient(srv.url, "u1", "Alice");
  const peer = await connectClient(srv.url, "u2", "Bob");
  t.after(() => { host.disconnect(); peer.disconnect(); });

  const created = await emitAck(host, "room:create", { name: "Undo Room" });
  const roomId = created.room.id;
  await emitAck(peer, "room:join", { roomId });

  host.emit("drawing", {
    prevPoint: null,
    currentPoint: { x: 100, y: 100 },
    color: "#1B1B1F",
    brushSize: 8,
    brushType: "normal",
    isEraser: false,
    seed: 123,
    strokeId: "s-alice-1",
  });
  const bobRelayedPromise = onceEvent(host, "drawing");
  peer.emit("drawing", {
    prevPoint: null,
    currentPoint: { x: 300, y: 300 },
    color: "#FF5A4E",
    brushSize: 10,
    brushType: "spray",
    isEraser: false,
    seed: 456,
    strokeId: "s-bob-1",
  });
  await bobRelayedPromise;

  // Alice undoes her stroke — Bob's stroke must remain!
  const syncAfterUndoPromise = onceEvent(peer, "room:board_sync");
  const undoRes = await emitAck(host, "room:undo");
  assert.equal(undoRes.success, true);
  assert.equal(undoRes.canRedo, true);
  const syncAfterUndo = await syncAfterUndoPromise;
  assert.deepEqual(syncAfterUndo.strokes.map((s) => s.id), ["s-bob-1"]);

  // Alice redoes her stroke — both strokes restored!
  const syncAfterRedoPromise = onceEvent(peer, "room:board_sync");
  const redoRes = await emitAck(host, "room:redo");
  assert.equal(redoRes.success, true);
  const syncAfterRedo = await syncAfterRedoPromise;
  assert.deepEqual(syncAfterRedo.strokes.map((s) => s.id), ["s-bob-1", "s-alice-1"]);
});

test("cursor:move relays username and coordinates to peers", async (t) => {
  const srv = await createTestServer(async () => []);
  t.after(srv.close);

  const host = await connectClient(srv.url, "u1", "Alice");
  const peer = await connectClient(srv.url, "u2", "Bob");
  t.after(() => { host.disconnect(); peer.disconnect(); });

  const created = await emitAck(host, "room:create", { name: "Cursor Room" });
  await emitAck(peer, "room:join", { roomId: created.room.id });

  const cursorPromise = onceEvent(peer, "cursor:move");
  host.emit("cursor:move", { x: 640, y: 320, color: "#1267D6", isEraser: false });
  const cursor = await cursorPromise;
  assert.equal(cursor.username, "Alice");
  assert.equal(cursor.x, 640);
  assert.equal(cursor.y, 320);
  assert.equal(cursor.color, "#1267D6");
});

test("Party Mode keeps secret word private, awards chat guesses and AI Guesser wins", async (t) => {
  const srv = await createTestServer(async () => []);
  t.after(srv.close);

  const host = await connectClient(srv.url, "u1", "Alice");
  const peer = await connectClient(srv.url, "u2", "Bob");
  t.after(() => { host.disconnect(); peer.disconnect(); });

  const created = await emitAck(host, "room:create", { name: "Party Room" });
  const roomId = created.room.id;
  await emitAck(peer, "room:join", { roomId });
  await emitAck(host, "room:ai_toggle", { roomId, enabled: true });

  const choicesPromise = onceEvent(host, "party:word_choices");
  const startRes = await emitAck(host, "party:start", { rounds: 1, roundSeconds: 60 });
  assert.equal(startRes.success, true);

  const { choices } = await choicesPromise;
  assert.equal(choices.length, 3);
  const chosenWord = choices[0];

  const waitForPhase = (socket, targetPhase) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for phase ${targetPhase}`)), 2000);
      const onState = (state) => {
        if (state.phase === targetPhase) {
          clearTimeout(timer);
          socket.off("party:state", onState);
          resolve(state);
        }
      };
      socket.on("party:state", onState);
    });

  const secretPromise = onceEvent(host, "party:secret_word");
  const peerStatePromise = waitForPhase(peer, "drawing");
  await emitAck(host, "party:choose_word", { word: chosenWord });

  const secretPayload = await secretPromise;
  assert.equal(secretPayload.word, chosenWord);
  const peerState = await peerStatePromise;
  assert.equal(peerState.phase, "drawing");
  assert.equal(peerState.wordHint.includes("_"), true);
  assert.equal(peerState.revealedWord, "");

  // AI Guesser hits >= 70% on the secret word -> scores +250!
  const aiScorePromise = onceEvent(host, "party:state");
  host.emit("ai:client_prediction", {
    predictions: [
      { label: chosenWord.replace(/ /g, "_"), score: 0.82 },
      { label: "banana", score: 0.1 },
    ],
  });
  const afterAi = await aiScorePromise;
  const guesserEntry = afterAi.scores.find((s) => s.id === "__guesser__");
  assert.equal(guesserEntry.score, 250);

  // Bob guesses the exact word -> wins points and ends round!
  const roundEndRes = await emitAck(peer, "chat:message", { text: chosenWord });
  assert.equal(roundEndRes.guessed, true);
  assert.ok(roundEndRes.points >= 100);
});
