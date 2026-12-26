---
title: NeuraDraw
emoji: 🎨
colorFrom: purple
colorTo: blue
sdk: docker
app_file: server.js
pinned: false
---

# NeuraDraw Backend

Express + Socket.IO backend for **NeuraDraw**, an AI-powered multi-user collaborative drawing app.

## Stack

- **Server**: Node.js, Express 5, Socket.IO 4
- **Database**: MongoDB via Mongoose 9
- **AI Inference**: `@huggingface/transformers` (`Xenova/quickdraw-mobilevit-small`, local ONNX inference)
- **Authentication**: JWT (`jsonwebtoken`), `bcryptjs`, `cookie-parser`

## Environment Variables (`.env`)

- `PORT` — HTTP/Socket.IO port (e.g. `3000`)
- `MONGO_URI` — MongoDB connection string
- `JWT_SECRET` — Secret used to sign and verify JWT tokens
- `FRONTEND_ORIGIN` — Optional deployed frontend origin allowed by HTTP and Socket.IO CORS
- `HF_MODEL` — Optional QuickDraw-compatible image classifier, defaulting to `Xenova/quickdraw-mobilevit-small`
- `HF_HOME` — Optional Transformers.js cache directory. Relative paths resolve from `Backend/`. Defaults to `.cache/huggingface`.

## Local Setup

Configure [both local environment files](../README.md#local-environment) and start MongoDB before starting the server.

```bash
npm ci
npm test
npm run test:ai
npm run dev   # or: npm start
```

The standard tests use loopback sockets and local image fixtures. The separate model check and the first AI-enabled stroke need the model files. A cold cache downloads them from Hugging Face. A populated cache works offline.

The browser sends a transparent PNG with a maximum edge of 2048 pixels. If a PNG exceeds 3,500,000 bytes, the browser reduces both dimensions and retries. The server checks the format, byte count and dimensions before storing the board. It returns a data URL on join. Only the recognition copy is converted to a centered 28×28 grayscale sketch. A room has at most one running prediction and one waiting snapshot. See the [backend review](../BACKEND_REVIEW.md) for the measured results.

## Docker

The backend-only container needs a database reachable from inside the container. For a local database included in the stack, use the [root Compose setup](../README.md#running-full-stack-with-docker-compose).

```bash
docker compose up --build
```

## Endpoints & Socket Events

- **Endpoints & Health**: `GET /health`, Auth REST API (`/api/auth`: `POST /register`, `POST /login`, `POST /getUser`, `POST /getToken`, `POST /logout`)
- **Socket.IO**: Lobby room listing, room create/join/leave/close, host-controlled AI toggle, and room-scoped drawing and classification events

Active rooms and their latest canvas snapshots are stored in memory and are cleared when the backend restarts.
