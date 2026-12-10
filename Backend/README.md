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
- **AI Inference**: `@huggingface/inference` (`Xenova/quickdraw-mobilevit-small`)
- **Auth & Email**: JWT (`jsonwebtoken`), `bcryptjs`, `cookie-parser`, Nodemailer + `google-auth-library`

## Environment Variables (`.env`)

- `PORT` — HTTP/Socket.IO port (e.g. `3000`)
- `MONGO_URI` — MongoDB connection string
- `JWT_SECRET` — Secret used to sign and verify JWT tokens
- `HF_TOKEN` — Hugging Face API token for remote doodle classification
- `HF_MODEL` — Optional model override (defaults to `Xenova/quickdraw-mobilevit-small`)
- `GOOGLE_USER` — Gmail address for OTP emails
- `GOOGLE_CLIENT_ID` — Google OAuth2 client ID
- `GOOGLE_CLIENT_SECRET` — Google OAuth2 client secret
- `GOOGLE_REFRESH_TOKEN` — Google OAuth2 refresh token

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

- **Auth REST API (`/api/auth`)**: `POST /register`, `POST /verify`, `POST /login`, `POST /getUser`, `POST /getToken`, `POST /logout`
- **Socket.IO**: `drawing` (broadcast strokes), `stroke_completed` (analyze canvas snapshot), `ai_prediction` (return top doodle classification)
