# NeuraDraw

An AI-powered collaborative multi-user drawing application built with React, Vite, Express, Socket.IO, MongoDB, and Hugging Face Transformers.

## Features

- **Real-time Collaborative Canvas**: Multi-user stroke broadcasting over Socket.IO (`drawing` events).
- **AI Doodle Recognition**: Automatically classifies completed strokes (`stroke_completed`) using `Xenova/quickdraw-mobilevit-small` via the Hugging Face Inference API (`@huggingface/inference`) and emits `ai_prediction` results back to the canvas.
- **Drawing Tools**: Normal, Spray, Calligraphy, and Glow brushes, adjustable brush size (`1–80px`), color picker, eraser, canvas clear, dark mode toggle, and PNG export.
- **Authentication & Email OTP**: User registration with 6-digit email OTP verification (Nodemailer + Google OAuth2), JWT access/refresh tokens, and session management stored in MongoDB.

## Tech Stack

- **Frontend** (`Frontend/`): React 19, Vite 7, React Router DOM 7, Tailwind CSS 3, Axios, Socket.IO Client 4, Vitest, ESLint
- **Backend** (`Backend/`): Node.js, Express 5, Socket.IO 4, Mongoose 9, `@huggingface/inference`, `jsonwebtoken`, `bcryptjs`, `nodemailer`, `google-auth-library`, `dotenv`
- **Containerization**: Docker & Docker Compose (`Backend/Dockerfile`, `Backend/compose.yaml`)

## Project Structure

```text
NeuraDraw/
├── Backend/
│   ├── src/
│   │   ├── app.js                  # Express app, CORS, middleware, auth routes
│   │   ├── controllers/
│   │   │   └── auth.controller.js  # Register, login, OTP verify, token & logout logic
│   │   ├── db/
│   │   │   └── db.js               # MongoDB connection
│   │   ├── models/                 # Mongoose schemas (user, session, otp)
│   │   ├── routes/
│   │   │   └── auth.routes.js      # /api/auth endpoints
│   │   ├── service/
│   │   │   └── email.service.js    # Gmail OAuth2 Nodemailer transporter
│   │   ├── sockets/
│   │   │   └── drawingSocket.js    # Real-time drawing & AI inference handler
│   │   └── utils/
│   │       └── utils.js            # OTP generation & email HTML template
│   ├── server.js                   # HTTP + Socket.IO entrypoint
│   ├── Dockerfile
│   ├── compose.yaml
│   └── package.json
├── Frontend/
│   ├── src/
│   │   ├── App.jsx                 # Routes (/login, /dashboard)
│   │   ├── Login.jsx               # Login & registration/OTP flow
│   │   ├── DrawingApp.jsx          # Collaborative HTML5 canvas + AI toast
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
- **Google OAuth2 credentials** (for sending registration OTP emails via Gmail)
- **Docker** (optional, for running the backend container)

## Environment Variables (`Backend/.env`)

Create a `.env` file in `Backend/`:

```env
PORT=3000
MONGO_URI=mongodb://localhost:27017/neuradraw
JWT_SECRET=your_jwt_secret

# Hugging Face Inference API
HF_TOKEN=your_huggingface_api_token
# Optional override (defaults to Xenova/quickdraw-mobilevit-small)
# HF_MODEL=Xenova/quickdraw-mobilevit-small

# Gmail OAuth2 credentials for OTP verification emails
GOOGLE_USER=your_email@gmail.com
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REFRESH_TOKEN=your_google_refresh_token
```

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

Vite starts the frontend on `http://localhost:5000` (configured in `Frontend/vite.config.js`). Open it in your browser—it redirects `/` to `/login`, and connects to the backend at `http://localhost:3000`.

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
| `POST` | `/api/auth/register` | Register a user and send an OTP verification email |
| `POST` | `/api/auth/verify` | Verify email OTP |
| `POST` | `/api/auth/login` | Authenticate user and issue JWT tokens |
| `POST` | `/api/auth/getUser` | Fetch authenticated user details |
| `POST` | `/api/auth/getToken` | Refresh access token |
| `POST` | `/api/auth/logout` | Invalidate session and log out |

### Socket.IO Events

- `drawing` *(client ↔ server)*: Broadcasts stroke segments (`prevPoint`, `currentPoint`, `color`, `brushSize`, `brushType`, `isEraser`) to connected clients.
- `stroke_completed` *(client → server)*: Sends `imageSnapshot` (base64 data URL) when a stroke finishes (`>= 5` points) for classification.
- `ai_prediction` *(server → client)*: Returns `{ predictions }` from `Xenova/quickdraw-mobilevit-small`.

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
