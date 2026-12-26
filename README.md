# NeuraDraw

A real-time collaborative multiplayer drawing game with **AI doodle recognition** (Top-3 QuickDraw classifier on the backend **or** locally in a browser Web Worker), live named colored pen cursors, Party Mode (AI Pictionary), timelapse replay, and a handcrafted **Scribble Party** UI with Light & Dark themes.

## Features

- **Real-time Collaborative Canvas (`1600×1000` logical, `3200×2000` backing):** Pointer Events with capture, `ResizeObserver` letterboxing so every screen size aligns identically, white-backed PNG export, and deterministic seeded Spray strokes.
- **Drawing Tools:** Marker (`1`), Spray (`2`), Calligraphy Nib (`3`), and Glow (`4`) brushes shown as inline stroke previews, Eraser (`E`), Brush (`B`), size slider (`1–80px`, `[` `]`), ceramic paint-pot swatches, recent colors, custom color picker, and canvas clear with confirm dialog.
- **Per-User Undo / Redo:** Server-backed stroke operation log with owner checks so `Ctrl/Cmd+Z` and `Ctrl/Cmd+Shift+Z` / `Ctrl/Cmd+Y` undo or redo **only your own** strokes without wiping friends' drawings.
- **Live Named Pen Cursors:** Every peer hovering or drawing gets a distinct deterministically colored angled SVG pen (or eraser block) anchored to their exact logical pointer, with a live ink-color dot and drawing ripple.
- **Top-3 AI Doodle Recognition ("The Guesser"):** Off by default; room hosts toggle recognition per room. Displays `#1` with an animated confidence bar plus `#2` and `#3` runner-up bars, last 5 guess stickers, expressive SVG pencil mascot states, and confetti when a new label scores `>= 80%`.
  - **Server AI (default):** `Xenova/quickdraw-mobilevit-small` running in `Backend/`.
  - **Browser Worker AI (optional):** Switch in the room overflow menu (**AI: Browser worker**) to run QuickDraw locally via WASM/WebGPU in a dedicated Web Worker — zero server RAM load!
- **Party Mode (AI Pictionary):** Host starts timed rotating-drawer rounds (`1–5` rounds, `45/60/90s`). Drawer picks from 3 QuickDraw-compatible words (secret word sent strictly to the drawer), friends race to guess in chat with `"So close!"` hints, and **The Guesser** earns `+250` points if it spots the word at `>= 70%`. Includes live scoreboard and end-of-match podium.
- **Room Chat & QR Invites:** Live room chat drawer (`Guesses & Chat`), 10-character uppercase hex room codes with paste-friendly tile input, direct share links, and scannable QR codes.
- **Timelapse Replay & WebM Export:** Replay recorded strokes at `1× / 2× / 4×` speed with a scrub slider and export as **WebM** (when supported by the browser).
- **Scribble Party UI & Dark Mode:** Daytime **Sky** and **Midnight Drafting Desk** dark mode (with zero-flash persistence), self-hosted **Fredoka**, **Nunito**, and **JetBrains Mono** fonts, optional WebAudio sound cues (off by default), interactive local Login scratch pad, and responsive layouts from `390×844` phones to `1920×1080` desktops.
- **Authentication:** Registration, login, JWT access tokens (15m, carrying `username`), `httpOnly` rotating refresh cookies (7d), and MongoDB-backed session revocation.

## Tech Stack

- **Frontend** (`Frontend/`): React 19, Vite 7, React Router DOM 7, **Tailwind CSS 4** (`@tailwindcss/vite`), **Base UI** (`@base-ui/react`), **Motion** (`motion/react`), Lucide icons, `input-otp`, `qrcode`, `canvas-confetti`, `@huggingface/transformers` (lazy Web Worker), Fontsource fonts, Axios, Socket.IO Client 4, Vitest, ESLint.
- **Backend** (`Backend/`): Node.js (`>=20`), Express 5, Socket.IO 4, Mongoose 9, `sharp`, `@huggingface/transformers`, `jsonwebtoken`, `bcryptjs`, `cookie-parser`, `dotenv`.
- **Containerization:** Docker & Docker Compose (`compose.yaml`, `Frontend/Dockerfile`, `Backend/Dockerfile`).

## Project Structure

```text
NeuraDraw/
├── compose.yaml                         # Full-stack local Docker Compose (mongo + backend + frontend)
├── Backend/
│   ├── src/
│   │   ├── app.js                       # Express app, trust proxy, CORS, /health, /api/auth
│   │   ├── config/cors.js               # Origin allowlist (FRONTEND_ORIGIN + localhost dev)
│   │   ├── ai/sketch.js                 # Whiteboard preprocessing + Top-3 QuickDraw inference
│   │   ├── controllers/auth.controller.js # Register, login, refresh rotation, logout
│   │   ├── db/db.js                     # MongoDB connection
│   │   ├── models/                      # Mongoose schemas (user, session)
│   │   ├── routes/auth.routes.js        # /api/auth endpoints
│   │   └── sockets/
│   │       ├── drawingSocket.js         # Rooms, drawing, undo/redo, cursors, AI relay, chat & Party Mode
│   │       ├── gameWords.js             # QuickDraw-compatible Party Mode words & guess matching
│   │       └── snapshot.js              # PNG/JPEG snapshot validation & data URL restoration
│   ├── test/
│   │   ├── drawingSocket.test.js        # Room AI, snapshots, and race-condition tests
│   │   ├── partyAndUndo.test.js         # Per-user undo/redo, cursors, Party Mode & AI scoring tests
│   │   └── sketch.test.js               # Sketch preprocessing & snapshot validation tests
│   ├── server.js                        # HTTP + Socket.IO entrypoint
│   ├── Dockerfile
│   └── package.json
└── Frontend/
    ├── src/
    │   ├── App.jsx                      # Routes: /, /login, /lobby, /room/:roomId, /dashboard
    │   ├── Login.jsx                    # Split desktop DoodlePad + auth card (shy Guesser)
    │   ├── Lobby.jsx                    # 10-tile hex code input, New room dialog, tilted sticker grid
    │   ├── RoomPage.jsx                 # 100dvh room shell, slim top bar, menus & dialogs
    │   ├── DrawingApp.jsx               # Canvas stage, cursors, shortcuts, local AI worker wiring
    │   ├── components/
    │   │   ├── Guesser.jsx              # Original SVG pencil mascot + Top-3 guess bubble + stickers
    │   │   ├── ToolDock.jsx             # Desktop artist caddy / mobile compact dock / 2-col landscape
    │   │   ├── RemoteCursors.jsx        # Per-user colored angled pen/eraser cursors + ink dot
    │   │   ├── PartyOverlay.jsx         # Party HUD, word picker, podium, chat & guesses drawer
    │   │   ├── ShareDialog.jsx          # Direct invite link + scannable QR code
    │   │   ├── ReplayDialog.jsx         # Stroke timelapse replay + WebM export
    │   │   ├── DoodlePad.jsx            # Local-only Login scratch pad
    │   │   ├── ThemeToggle.jsx          # Tactile Sun/Moon light/dark mode switch
    │   │   ├── BrushPreview.jsx         # Inline SVG stroke previews
    │   │   ├── BrandMark.jsx            # NeuraDraw logo mark & wordmark
    │   │   ├── TopBar.jsx               # Theme, sound & logout controls
    │   │   └── ui/                      # Restyled Base UI primitives (Scribble Party tokens)
    │   ├── hooks/                       # useCanvas, useRoomSocket, useLocalAiWorker, useTheme, useSound
    │   ├── lib/                         # canvasMath, brushes, motion, sound, utils
    │   ├── workers/quickdrawWorker.js   # Browser-side QuickDraw MobileViT Web Worker
    │   ├── snapshot.js                  # Bounded binary PNG snapshot encoder
    │   ├── api.js                       # VITE_API_URL resolver
    │   └── socket.js                    # Shared authenticated Socket.IO client + refresh mutex
    ├── COMPONENTS.md                    # Third-party UI component & dependency license log
    ├── vercel.json                      # SPA rewrite rule for Vercel
    ├── nginx.conf                       # SPA fallback & caching for Docker/Nginx
    └── vite.config.js                   # Tailwind v4 plugin, @ alias, ES worker format, port 5000
```

## Prerequisites

- **Node.js** `>=20` (24 recommended; Vite 7 and Mongoose 9 require Node `20.19+` or `22.12+`).
- **MongoDB** (local Docker container or MongoDB Atlas).
- **Docker** (optional, for running the full stack via Compose).

## Local Environment Variables

Create **`Backend/.env`** (generate a secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`):

```env
NODE_ENV=development
PORT=3000
MONGO_URI=mongodb://127.0.0.1:27017/neuradraw
JWT_SECRET=replace_with_generated_secret
FRONTEND_ORIGIN=http://localhost:5000
HF_MODEL=Xenova/quickdraw-mobilevit-small
HF_HOME=./.cache/huggingface
```

Create **`Frontend/.env`**:

```env
VITE_API_URL=http://localhost:3000
```

Both `.env` files are gitignored. Never put server secrets in `VITE_*` variables.

## Running Locally

### Option A — Local Node + MongoDB in Docker

Start MongoDB once:

```bash
docker run -d --name neuradraw-mongo -p 127.0.0.1:27017:27017 -v neuradraw_mongo_data:/data/db mongo:7
# Later restarts: docker start neuradraw-mongo
```

Start Backend and Frontend in separate terminals:

```bash
cd Backend && npm ci && npm run dev
```

```bash
cd Frontend && npm ci && npm run dev
```

Open **`http://localhost:5000`**.

### Option B — Full Stack via Docker Compose

From the repository root (stop any host process on ports `3000`/`5000` first):

```bash
JWT_SECRET=your_strong_random_secret docker compose up --build
```

- Frontend (Nginx): **`http://localhost:5000`**
- Backend & Socket.IO: **`http://localhost:3000`** (`GET /health`)
- Persistent volumes: `mongo_data` (database) and `hf_cache` (HuggingFace model cache)

## Cloud Deployment (Vercel + Render)

> `compose.yaml` is only for local Docker / self-hosted VPS setups — Vercel and Render build `Frontend/` and `Backend/` directly.

### Vercel (`Frontend/`)
- **Root Directory:** `Frontend` *(capital `F`)*
- **Framework Preset:** `Vite` (`npm run build` → `dist`)
- **Env Var:** `VITE_API_URL=https://<your-render-service>.onrender.com` *(no trailing slash; redeploy after changing)*
- SPA rewrites are configured in `Frontend/vercel.json`.
- *Note:* `@huggingface/transformers` emits a lazy-loaded ORT WASM asset (~26 MB) used only when a user switches to **AI: Browser worker**.

### Render (`Backend/`)
- **Root Directory:** `Backend` *(capital `B`)*
- **Node Version:** `20+`
- **Build Command:** `npm ci --omit=dev`
- **Start Command:** `npm start`
- **Health Check Path:** `/health`
- **Env Vars:** `NODE_ENV=production`, `MONGO_URI` (Atlas URI allowing Render IPs), `JWT_SECRET`, `FRONTEND_ORIGIN=https://<your-vercel-app>.vercel.app` *(no trailing slash; comma-separated for multiple origins)*.
- *Free-tier tip:* On 512 MB RAM instances, server-side MobileViT inference can hit OOM on first load. Users can toggle **Overflow → AI: Browser worker** inside any room to run AI client-side instead.

## API & Socket Reference

### REST Endpoints (`/api/auth`)

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create an account (`username`, `email`, `password`) |
| `POST` | `/api/auth/login` | Authenticate, set `httpOnly` refresh cookie, return access JWT |
| `POST` | `/api/auth/getUser` | Fetch authenticated user (`Authorization: Bearer <token>`) |
| `POST` | `/api/auth/getToken` | Rotate refresh cookie and issue a new 15m access JWT |
| `POST` | `/api/auth/logout` | Revoke session and clear refresh cookie |
| `GET` | `/health` | Readiness check (`200` when MongoDB connected, `503` otherwise) |

### Socket.IO Events

- **Lobby & rooms:** `lobby:list`, `lobby:rooms`, `room:create`, `room:join` (returns `room`, `isHost`, `snapshot`, `strokes`, `party`, `userId`), `room:leave`, `room:close`, `room:closed`, `room:member_count`.
- **Canvas sync & tools:** `drawing` (`prevPoint`, `currentPoint`, `color`, `brushSize`, `brushType`, `isEraser`, optional `seed`, optional `strokeId`), `room:clear_canvas` / `room:canvas_cleared`, `room:undo` / `room:redo` / `room:board_sync`.
- **Live cursors:** `cursor:move` (volatile relay with `username`, `x`, `y`, `color`, `isEraser`, `isDrawing`), `cursor:leave`.
- **AI recognition:** `room:ai_toggle` / `room:ai_state`, `stroke_completed` (`{ roomId, imageSnapshot, skipServerAi? }`), `ai:client_prediction` (relays verified browser-worker top-3 predictions), `ai_prediction` (`{ roomId, predictions, error? }`, top 3).
- **Chat & Party Mode:** `chat:message`, `chat:hint`, `party:start` / `party:stop`, `party:choose_word`, `party:word_choices`, `party:secret_word`, `party:state`.

Active rooms, stroke logs, scores, and snapshots live in backend memory; restarting the backend clears active rooms.

## Keyboard Shortcuts (Inside a Room)

| Key | Action |
| --- | --- |
| `B` | Brush |
| `E` | Eraser |
| `1`–`4` | Marker, Spray, Nib, Glow |
| `[` / `]` | Decrease / increase brush size |
| `Ctrl/Cmd+Z` | Undo your last stroke |
| `Ctrl/Cmd+Shift+Z` or `Ctrl/Cmd+Y` | Redo your undone stroke |

## Scripts

**Backend (`Backend/`):**
- `npm run dev` — Start server with `nodemon`
- `npm start` — Start server with `node server.js`
- `npm test` — Offline unit, snapshot, cursor, undo/redo, and Party Mode Socket.IO tests (`15` tests)
- `npm run test:ai` — Real QuickDraw model smoke test

**Frontend (`Frontend/`):**
- `npm run dev` / `npm start` — Start Vite dev server (port `5000`)
- `npm run build` — Production build to `dist/`
- `npm run preview` — Preview production build
- `npm run lint` — Run ESLint
- `npm test` — Run Vitest (`8` tests)
