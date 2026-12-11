# NeuraDraw

An AI-powered collaborative multi-user drawing application built with React, Vite, Express, Socket.IO, MongoDB, and Hugging Face Transformers.

## Features

- **Real-time Collaborative Canvas**: Multi-user stroke broadcasting over Socket.IO (`drawing` events).
- **Drawing Lobby & Rooms**: Create, browse, join, leave, and close shared rooms. Room codes let people join directly, and drawings stay within each room.
- **AI Doodle Recognition**: Off by default; room hosts can enable or disable per-room doodle classification using `Xenova/quickdraw-mobilevit-small` locally on the backend via `@huggingface/transformers`.
- **Drawing Tools**: Normal, Spray, Calligraphy, and Glow brushes, adjustable brush size (`1–80px`), color picker, eraser, canvas clear, and PNG export.
- **Authentication**: Password-based registration and login, JWT access/refresh tokens, and session management stored in MongoDB.

## Tech Stack

- **Frontend** (`Frontend/`): React 19, Vite 7, React Router DOM 7, Tailwind CSS 3, Axios, Socket.IO Client 4, Vitest, ESLint
- **Backend** (`Backend/`): Node.js, Express 5, Socket.IO 4, Mongoose 9, `@huggingface/transformers`, `jsonwebtoken`, `bcryptjs`, `dotenv`
- **Containerization**: Docker & Docker Compose (`Backend/Dockerfile`, `Backend/compose.yaml`)

## Project Structure

```text
NeuraDraw/
├── Backend/
│   ├── src/
│   │   ├── app.js                  # Express app, CORS, middleware, auth routes
│   │   ├── controllers/
│   │   │   └── auth.controller.js  # Registration, login, token & logout logic
│   │   ├── db/
│   │   │   └── db.js               # MongoDB connection
│   │   ├── models/                 # Mongoose schemas (user, session)
│   │   ├── routes/
│   │   │   └── auth.routes.js      # /api/auth endpoints
│   │   ├── sockets/
│   │   │   └── drawingSocket.js    # Lobby, room management, drawing & AI events
│   ├── server.js                   # HTTP + Socket.IO entrypoint
│   ├── Dockerfile
│   ├── compose.yaml
│   └── package.json
├── Frontend/
│   ├── src/
│   │   ├── App.jsx                 # Login, lobby, and room routes
│   │   ├── Login.jsx               # Login & registration flow
│   │   ├── Lobby.jsx               # Create, browse, and join rooms
│   │   ├── RoomPage.jsx            # Room controls and shared drawing canvas
│   │   ├── DrawingApp.jsx          # Collaborative HTML5 canvas + AI toast
│   │   ├── api.js                  # Backend URL configuration
│   │   ├── socket.js                # Authenticated shared Socket.IO connection
│   │   ├── TopBar.jsx              # Header & logout action
│   │   └── components/
│   │       └── PixelTrail.jsx      # Background visual effect
│   ├── vite.config.js              # Dev server on port 5000
│   ├── vitest.config.js
│   └── package.json
└── .github/workflows/              # CI workflows (pr-check, backend-test, frontend-build)
```

## Prerequisites

- **Node.js** `>= 18.17` (CI uses Node 20; `sharp` requires `^18.17.0 || ^20.3.0 || >=21.0.0`)
- **MongoDB** instance (local or MongoDB Atlas)
- **Docker** (optional, for running the backend container)

## Environment Variables (`Backend/.env`)

Create a `.env` file in `Backend/`:

```env
PORT=3000
MONGO_URI=mongodb://localhost:27017/neuradraw
JWT_SECRET=your_jwt_secret
FRONTEND_ORIGIN=http://localhost:5000

# Optional AI model override (defaults to Xenova/quickdraw-mobilevit-small)
# HF_MODEL=Xenova/quickdraw-mobilevit-small
```

For deployment, set `FRONTEND_ORIGIN` in the backend environment to the frontend's public origin and set `VITE_API_URL` when building the frontend to the backend URL. The frontend defaults to `http://localhost:3000` for local development.

## Getting Started

### 1. Backend Setup

```bash
cd Backend
npm install
```

Start the backend server:

```bash
# Development (with nodemon)
npm run dev

# Production
npm start
```

The backend listens on `PORT` (default `3000`). Note that `Backend/src/app.js` configures CORS for `http://localhost:5000`, `http://localhost:5173`, and `http://localhost:3001`.

### 2. Frontend Setup

In a separate terminal:

```bash
cd Frontend
npm install
npm run dev
```

Vite starts the frontend on `http://localhost:5000` (configured in `Frontend/vite.config.js`). Open it in your browser—it redirects `/` to `/login` and connects to the backend at `http://localhost:3000` by default.

### Running Full Stack with Docker Compose

From the repository root:

```bash
JWT_SECRET=your_strong_secret docker compose up --build
```

- Frontend is served at `http://localhost:5000` (configured with SPA fallback in `Frontend/nginx.conf`).
- Backend API & Socket.IO are exposed at `http://localhost:3000` (`GET /health` for readiness checks).

### Split Cloud Deployment (Vercel/Netlify + Render/Railway/Fly)

1. **Backend (`Backend/`)**:
   - Deploy with `Backend/Dockerfile` or Node `>=20` (`npm ci --omit=dev && npm start`).
   - Set `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, and `FRONTEND_ORIGIN` (comma-separated allowed frontend URLs).
   - Point platform health checks to `GET /health`.
2. **Frontend (`Frontend/`)**:
   - Build with `VITE_API_URL` set to your public backend URL (`npm ci && npm run build`).
   - SPA routing fallbacks are included for Vercel (`Frontend/vercel.json`), Netlify/Render/Cloudflare Pages (`Frontend/public/_redirects`), and Nginx (`Frontend/nginx.conf`).

### Running Backend with Docker

```bash
cd Backend
docker compose up --build
```

Or build and run the Dockerfile directly:

```bash
cd Backend
docker build -t neuradraw-backend .
docker run -p 3000:3000 --env-file .env neuradraw-backend
```

## API & Socket Reference

### REST Endpoints (`/api/auth`)

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create an account with a username, email, and password |
| `POST` | `/api/auth/login` | Authenticate user and issue JWT tokens |
| `POST` | `/api/auth/getUser` | Fetch authenticated user details |
| `POST` | `/api/auth/getToken` | Refresh access token |
| `POST` | `/api/auth/logout` | Invalidate session and log out |

### Socket.IO Events

- `lobby:list` / `lobby:rooms`: Request and receive the active room list.
- `room:create` / `room:join`: Create a room or join it with its room code. Rooms allow up to 20 participants.
- `room:leave` / `room:close`: Leave a room or close it as its host.
- `room:ai_toggle`: Enable or disable AI doodle recognition for a room. Only the host can change this setting.
- `drawing` *(client ↔ server)*: Broadcasts stroke segments (`prevPoint`, `currentPoint`, `color`, `brushSize`, `brushType`, `isEraser`) to connected clients.
- Drawing and clear events are scoped to the active room. New members receive the latest canvas snapshot.
- `stroke_completed` *(client → server)*: Sends `imageSnapshot` (base64 data URL) when a stroke finishes (`>= 5` points) for classification.
- `ai_prediction` *(server → client)*: Returns `{ predictions }` from `Xenova/quickdraw-mobilevit-small`.

Active rooms and their canvas snapshots are held in backend memory. Restarting the backend closes rooms and clears their canvases.

## Scripts

**Backend (`Backend/`):**
- `npm run dev` — Start server with `nodemon`
- `npm start` — Start server with `node server.js`
- `npm test` — Placeholder test script

**Frontend (`Frontend/`):**
- `npm run dev` / `npm start` — Start Vite dev server (port `5000`)
- `npm run build` — Build production bundle to `dist/`
- `npm run preview` — Preview production build
- `npm run lint` — Run ESLint
- `npm test` — Run Vitest (`vitest run`)
