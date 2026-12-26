---
title: NeuraDraw
emoji: 🎨
colorFrom: blue
colorTo: yellow
sdk: docker
app_file: server.js
pinned: false
---

# NeuraDraw Backend

Express 5 + Socket.IO 4 backend for **NeuraDraw** — real-time multiplayer drawing, live named pen cursors, per-user undo/redo, Party Mode (AI Pictionary), and Top-3 QuickDraw doodle recognition.

## Stack

- **Server**: Node.js (`>=20`), Express 5, Socket.IO 4 (`maxHttpBufferSize: 5_000_000`)
- **Database**: MongoDB via Mongoose 9
- **Image & AI Pipeline**: `sharp`, `@huggingface/transformers` (`Xenova/quickdraw-mobilevit-small`, Top-3 local ONNX inference)
- **Authentication**: JWT (`jsonwebtoken`, carrying `id`, `username`, `sessionId`), `bcryptjs`, `cookie-parser`

## Environment Variables

- `NODE_ENV` — `development` or `production` (controls secure cross-site cookie flags + CORS)
- `PORT` — HTTP/Socket.IO port (default `3000`)
- `MONGO_URI` — MongoDB connection string (required)
- `JWT_SECRET` — Secret used to sign and verify JWT tokens (required; server refuses to boot without it)
- `FRONTEND_ORIGIN` — Comma-separated allowed frontend origins for HTTP and Socket.IO CORS (`http://localhost:5000`, `5173`, `3001` are allowed by default)
- `HF_MODEL` — Optional QuickDraw-compatible classifier (default `Xenova/quickdraw-mobilevit-small`)
- `HF_HOME` — Optional Transformers.js cache directory (relative paths resolve from `Backend/`; default `.cache/huggingface`)

## Local Setup

Configure [both local environment files](../README.md#local-environment-variables) and start MongoDB before starting the server:

```bash
npm ci
npm test      # 15 offline unit & Socket.IO integration tests
npm run dev   # or: npm start
```

Run `npm run test:ai` to verify real QuickDraw inference (downloads the model into `HF_HOME` on first run; cached thereafter).

## Snapshot & AI Pipeline

- Browsers upload bounded transparent PNGs (`<= 2048px` max edge, `<= 3,500,000` bytes). Legacy PNG/JPEG data URLs are also accepted.
- `sharp` validates magic bytes, dimensions, and pixel limits before storing `room.snapshot` (returned as a data URL to late joiners).
- Only the recognition copy is flattened onto white and rasterized to a centered `28×28` grayscale sketch for `classifier(image, { top_k: 3 })`.
- At most one prediction runs and one newest snapshot waits per room; clears, disables, and room closes cancel stale results cleanly.
- Clients using the optional **Browser worker** AI mode send `skipServerAi: true` on `stroke_completed` and relay verified Top-3 predictions via `ai:client_prediction`.

## Render / Docker Deployment

- **Root Directory:** `Backend` (`>=20` Node)
- **Build Command:** `npm ci --omit=dev`
- **Start Command:** `npm start`
- **Health Check:** `GET /health` (`200` when MongoDB connected, `503` when disconnected)
- `app.set("trust proxy", 1)` is configured so `x-forwarded-proto: https` automatically sets `secure: true; sameSite: "none"` refresh cookies behind Render/reverse proxies.
- On 512 MB RAM hosts, server-side MobileViT inference can hit memory limits; use the frontend's **Overflow → AI: Browser worker** option to offload inference to the browser.

For full-stack local Docker (MongoDB + Backend + Frontend), run from the repository root:

```bash
JWT_SECRET=your_strong_random_secret docker compose up --build
```

## Endpoints & Socket Events

- **REST**: `GET /`, `GET /health`, `/api/auth` (`POST /register`, `/login`, `/getUser`, `/getToken`, `/logout`)
- **Lobby & Rooms**: `lobby:list`, `lobby:rooms`, `room:create`, `room:join`, `room:leave`, `room:close`, `room:closed`, `room:member_count`
- **Canvas & History**: `drawing` (with optional `seed` and owner-checked `strokeId`), `room:clear_canvas` / `room:canvas_cleared`, `room:undo`, `room:redo`, `room:board_sync`
- **Live Cursors**: `cursor:move` (volatile relay with `username`, `color`, `isEraser`, `isDrawing`), `cursor:leave`
- **AI**: `room:ai_toggle`, `room:ai_state`, `stroke_completed`, `ai:client_prediction`, `ai_prediction` (Top-3)
- **Chat & Party Mode**: `chat:message`, `chat:hint`, `party:start`, `party:choose_word`, `party:stop`, `party:word_choices`, `party:secret_word`, `party:state`

Active rooms, stroke logs, scores, and snapshots are stored in memory and cleared when the backend restarts.
