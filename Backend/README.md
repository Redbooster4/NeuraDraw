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
- `HF_MODEL` — Optional model override (defaults to `Xenova/quickdraw-mobilevit-small`)

## Local Setup

```bash
npm install
npm run dev   # or: npm start
```

## Docker

```bash
docker compose up --build
```

## Endpoints & Socket Events

- **Endpoints & Health**: `GET /health`, Auth REST API (`/api/auth`: `POST /register`, `POST /login`, `POST /getUser`, `POST /getToken`, `POST /logout`)
- **Socket.IO**: Lobby room listing, room create/join/leave/close, host-controlled AI toggle, and room-scoped drawing and classification events

Active rooms and their latest canvas snapshots are stored in memory and are cleared when the backend restarts.
