const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomBytes } = require("node:crypto");
const { createServer } = require("node:http");
const jwt = require("jsonwebtoken");
const sharp = require("sharp");
const { Server } = require("socket.io");
const { io: connect } = require("socket.io-client");
const drawingSocket = require("../src/sockets/drawingSocket");

process.env.JWT_SECRET = randomBytes(32).toString("hex");

async function openRoom(t, classify) {
  const server = createServer();
  const io = new Server(server);
  drawingSocket(io, classify);
  const clients = [];
  t.after(async () => {
    clients.forEach((client) => client.disconnect());
    await io.close();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  async function join(id) {
    const client = connect(`http://127.0.0.1:${server.address().port}`, {
      transports: ["websocket"],
      reconnection: false,
      auth: { token: jwt.sign({ id, sessionId: "test" }, process.env.JWT_SECRET) },
    });
    clients.push(client);
    await once(client, "connect", { signal: AbortSignal.timeout(3000) });
    return client;
  }
  const host = await join("host");
  const { room } = await host.timeout(3000).emitWithAck("room:create", { name: "Whiteboard" });
  const roomId = room.id;
  const toggle = (enabled) => host.timeout(3000).emitWithAck("room:ai_toggle", { roomId, enabled });
  const submit = (imageSnapshot) => {
    host.emit("drawing", {
      prevPoint: { x: 10, y: 5 }, currentPoint: { x: 60, y: 5 },
      brushType: "normal", color: "#000000", brushSize: 6, isEraser: false,
    });
    return host.timeout(3000).emitWithAck("stroke_completed", { roomId, imageSnapshot });
  };
  return { host, roomId, join, toggle, submit };
}

function png(color) {
  return sharp({ create: { width: 8, height: 8, channels: 4, background: color } }).png().toBuffer();
}

function nextPrediction(socket) {
  return once(socket, "ai_prediction", { signal: AbortSignal.timeout(3000) }).then(([data]) => data);
}

test("AI is host-controlled and off by default, and snapshots survive a bad upload", async (t) => {
  const classify = t.mock.fn(async () => [{ label: "square", score: 0.81 }]);
  const { roomId, join, toggle, submit } = await openRoom(t, classify);
  const image = await png("black");
  assert.deepEqual(await submit(image), { analyzing: false });
  assert.ok((await submit(Buffer.from("invalid"))).error);
  const guest = await join("guest");
  const result = await guest.timeout(3000).emitWithAck("room:join", { roomId });
  assert.equal(result.snapshot, "data:image/png;base64," + image.toString("base64"));
  assert.ok((await guest.timeout(3000).emitWithAck("room:ai_toggle", { roomId, enabled: true })).error);
  assert.equal(classify.mock.callCount(), 0);

  await toggle(true);
  const received = nextPrediction(guest);
  assert.deepEqual(await submit(image), { analyzing: true });
  assert.deepEqual(await received, { roomId, predictions: [{ label: "square", score: 0.81 }] });
  assert.equal(classify.mock.callCount(), 1);
});

test("invalid segments and completions arriving after a clear cannot replace the board", async (t) => {
  const classify = t.mock.fn();
  const { host, roomId, toggle } = await openRoom(t, classify);
  await toggle(true);
  const imageSnapshot = await png("black");
  const segment = {
    prevPoint: { x: 10, y: 5 }, currentPoint: { x: 60, y: 5 },
    brushType: "spray", color: "#000000", brushSize: 6, isEraser: false,
  };
  const complete = () => host.timeout(3000).emitWithAck("stroke_completed", { roomId, imageSnapshot });
  for (const invalid of [{ brushSize: 81 }, { currentPoint: { x: null, y: 4 } }, { brushType: "unknown" }]) {
    host.emit("drawing", { ...segment, ...invalid });
    assert.deepEqual(await complete(), { skipped: true });
  }
  host.emit("drawing", segment);
  await host.timeout(3000).emitWithAck("room:clear_canvas");
  assert.deepEqual(await complete(), { skipped: true });
  assert.equal((await host.timeout(3000).emitWithAck("room:join", { roomId })).snapshot, null);
  assert.equal(classify.mock.callCount(), 0);
});

test("an erased board dismisses predictions without invoking the model", async (t) => {
  const { host, roomId, toggle, submit } = await openRoom(t);
  await toggle(true);
  const received = nextPrediction(host);
  await submit(await png("transparent"));
  assert.deepEqual(await received, { roomId, predictions: [] });
});

test("only the latest board is classified after an in-flight prediction", async (t) => {
  let finish;
  const current = new Promise((resolve) => { finish = resolve; });
  const seen = [];
  const { host, toggle, submit } = await openRoom(t, async ({ bytes }) => {
    seen.push(bytes);
    if (seen.length === 1) return current;
    return [{ label: "star", score: 0.96 }];
  });
  await toggle(true);
  const first = await png("blue");
  const last = await png("yellow");
  await submit(first);
  await submit(await png("red"));
  await submit(last);
  const received = nextPrediction(host);
  finish([{ label: "circle", score: 0.88 }]);
  assert.equal((await received).predictions[0].label, "star");
  assert.deepEqual(seen, [first, last]);
});

for (const cancel of ["clear", "disable"]) {
  test(`${cancel} prevents a delayed prediction from reappearing`, async (t) => {
    let finish;
    const current = new Promise((resolve) => { finish = resolve; });
    let calls = 0;
    const { host, roomId, toggle, submit } = await openRoom(t, async () => {
      if (++calls === 1) return current;
      return [{ label: "sun", score: 0.9 }];
    });
    await toggle(true);
    await submit(await png("black"));
    if (cancel === "clear") {
      await host.timeout(3000).emitWithAck("room:clear_canvas");
      assert.equal((await host.timeout(3000).emitWithAck("room:join", { roomId })).snapshot, null);
    } else {
      await toggle(false);
      await toggle(true);
    }
    const received = nextPrediction(host);
    finish([{ label: "old", score: 1 }]);
    await submit(await png("green"));
    assert.equal((await received).predictions[0].label, "sun");
  });
}

test("model errors produce an explicit failure instead of a made-up prediction", async (t) => {
  t.mock.method(console, "error", () => {});
  const { host, toggle, submit } = await openRoom(t, async () => {
    throw new Error("output.logits is not iterable");
  });
  await toggle(true);
  const received = nextPrediction(host);
  await submit(await png("black"));
  const result = await received;
  assert.deepEqual(result.predictions, []);
  assert.match(result.error, /unavailable/);
});
