# NeuraDraw UI Rebuild — Phase 0 (Map) & Phase 1 (Direction)

## Goal Description

Rebuild `Frontend/` into a cohesive, chunky, tabletop party drawing game (**"Scribble Party"**) while keeping `Backend/` untouched and preserving every route, auth call, token refresh path, socket event name, and payload shape (adding only an optional `seed` field on `drawing` events).

This plan covers **Phases 0 and 1 only**—read-only research, architecture mapping, design system, wireframes, and component shortlist—and **stops for your approval** before creating the `ui-rebuild` branch or editing any source files.

> [!NOTE]
> **Skill availability check (Brief §6):**
> - Present and read for Phases 0–1: `code-architect-explainer`, `ui-ux-pro-max`, `brand`, `design`.
> - **Missing** for Phase 1/4: `frontend-design` (not installed in this environment).
> - **Missing** for later phases: `emil-design-eng`, `animate`, `review-animations`, `web-design-guidelines`.
> - Present for later phases: `design-system`, `ui-styling`, `anti-slop-design`.
> - `ui-ux-pro-max` was run **read-only** (`--design-system -p NeuraDraw -f markdown`) during planning; its purple/dark Swiss defaults are overridden by Brief §§3–3c. Persisting `design-system/neuradraw/MASTER.md` (with the approved Scribble Party tokens) is queued for approval.

---

## User Review Required

> [!WARNING]
> **1. Snapshot Format Mismatch Between Brief §5 and Live Backend (`Backend/src/sockets/snapshot.js`)**
> Uncommitted changes already in the working tree refactored the backend AI & snapshot pipeline:
> - **Binary input (`ArrayBuffer` / `Buffer`)** is hardcoded to `format = "png"` and validated for PNG magic bytes (`89 50 4E 47 ...`) and `IEND` footer. Sending a **binary JPEG** will be **rejected** with `"Could not read the whiteboard snapshot."`
> - **Data URL string (`data:image/jpeg;base64,...`)** *is* accepted by `readSnapshot()` (up to 3.5 MB decoded, max `4096×4096`, `MAX_PIXELS = 2048×2048`), and `prepareSketchImage()` flattens both PNG and JPEG onto white before `findInk()` (threshold `12` for PNG, `25` for JPEG).
>
> **Decision needed:**
> - **Option A (Recommended):** Keep `Frontend/src/snapshot.js` encoding **binary PNG** (`1600×1000` logical canvas, transparent ink preserved so late-joiners get clean layers, composited to white only for PNG *export*). Preserves existing `snapshot.test.js` and avoids base64 overhead (~33% smaller wire size) and stricter JPEG ink thresholding (`25` vs `12`).
> - **Option B:** Strictly follow Brief §5 by sending a **`data:image/jpeg;base64,...` data URL** (`1600×1000`, white background, quality `0.85`). Compatible with `readSnapshot()`, but late-join snapshots become opaque white rectangles and `snapshot.test.js` must be updated.

> [!IMPORTANT]
> **2. Uncommitted Working-Tree Changes Already Exist**
> `git status` shows uncommitted modifications/additions on `main`:
> - Modified: `Backend/package.json`, `Backend/package-lock.json`, `Backend/src/sockets/drawingSocket.js`, `Frontend/index.html` *(note: the unused `ml5` script is **already removed** in this diff!)*, `Frontend/src/DrawingApp.jsx`.
> - Deleted: `Backend/.env.example`.
> - Untracked: `.agents/`, `Backend/src/ai/`, `Backend/src/sockets/snapshot.js`, `Backend/test/`, `Frontend/src/snapshot.js`, `Frontend/src/snapshot.test.js`, `NeuraDraw_UI_prompt.md`.
>
> Please confirm whether we should branch `ui-rebuild` **from the current working tree as-is** (leaving your uncommitted `Backend/` edits untouched and committing only our `Frontend/` work on `ui-rebuild`), or wait for you to commit/stash first.

> [!IMPORTANT]
> **3. Component Shortlist & Package Approval (Brief §3c & Rule 6)**
> Review the shortlist table in Phase 1 below before any installs happen. In particular:
> - **21st.dev** CLI requires network access (unavailable inside the sandbox) and allows only 2 copies/day on the free plan. Recommendation: **skip 21st.dev** unless you want to spend a copy later; `neobrutalism.dev` already includes `input-otp`, `slider`, `switch`, `dialog`, `alert-dialog`, `tooltip`, `dropdown-menu`, `popover`, and `toast`, and custom Scribble Party swatches/dock match §3b cleanly with zero gradient/glass stripping.
> - **Animation library:** Keep **one** library (`motion`, imported as `motion/react`) — adapt any Magic UI snippet that imports `framer-motion`.
> - **Confetti:** Magic UI `confetti` depends on `canvas-confetti` (~12 KB gzipped). Confirm adding it, or prefer a tiny custom SVG/canvas confetti burst with zero extra package.
> - **`neobrutalism.dev` primitives:** Their latest registry uses **Base UI** (`@base-ui-components/react` with `render={...}` prop instead of Radix `asChild`). Confirm Base UI is fine (we won't mix Radix and Base UI).

---

## Open Questions

1. **Snapshot format:** Option A (binary PNG on the wire, white-backed PNG on export) or Option B (JPEG 0.85 data URL on the wire)?
2. **Git branch baseline:** Create `ui-rebuild` from current HEAD leaving uncommitted `Backend/` changes untouched, or wait for you to commit them first?
3. **Helper text tokens:** Brief §3 defines 8 core tokens (`sky`, `paper`, `ink`, `sun`, `tomato`, `leaf`, `tangerine`, `ocean`). May we add 4 dark semantic ink helper tokens strictly for accessible `≥ 4.5:1` small text on paper?
   - `--color-ink-muted: #4A4A55` (`8.74:1` on paper, `4.93:1` on sky)
   - `--color-tomato-ink: #B42318` (`6.57:1` on paper)
   - `--color-leaf-ink: #146C43` (`6.45:1` on paper)
   - `--color-tangerine-ink: #9A4A00` (`6.26:1` on paper)
   *(Never used as bright fills; buttons/badges still use the 8 core tokens with `#1B1B1F` ink text.)*
4. **Extra packages:** Approve `lucide-react`, `motion`, `@fontsource/fredoka`, `@fontsource/nunito`, `@fontsource/jetbrains-mono`, `canvas-confetti`, plus whatever `neobrutalism.dev` CLI pulls in (`@base-ui-components/react`, `class-variance-authority`, `clsx`, `tailwind-merge`)?
5. **Persist `design-system/neuradraw/MASTER.md`:** On approval, write it using the **Scribble Party** tokens (not the purple defaults printed by `ui-ux-pro-max`)?
6. **Backend / MongoDB availability for Phase 6 verification:** Will a local Backend + MongoDB instance be running when we reach multiplayer verification in Phase 6?

---

# Phase 0 — Architecture Map (Codebase, Data Flow & Socket Contract)

## 1. High-Level Summary

NeuraDraw is a React 19 + Vite 7 + Socket.IO single-page app (`Frontend/`) paired with an Express + Socket.IO + MongoDB backend (`Backend/`). Users authenticate with JWT access tokens (`localStorage["token"]`) and an `httpOnly` refresh cookie (`refreshToken`), connect over Socket.IO to an in-memory room lobby (max 20 members per room, 10-char hex uppercase room IDs), draw collaboratively on a shared HTML5 Canvas, and optionally receive single-label doodle classifications from a server-side QuickDraw MobileViT model (`Xenova/quickdraw-mobilevit-small` via `@huggingface/transformers`).

**Verified fact check vs Brief §1:**
- `Frontend/`: React `^19.1.1`, Vite `^7.1.2`, React Router `^7.15.1`, Tailwind **`^3.4.19`**, `socket.io-client ^4.2.0`, `axios ^1.16.1`, Vitest `^3.1.4`, plain JSX. ✓
- `Backend/`: Express + Socket.IO (`maxHttpBufferSize: 5_000_000`) + MongoDB + `sharp` + `@huggingface/transformers`. AI is a single-label classifier returning `[{ label, score }]` (or `[]` when canvas is blank). ✓
- Screens: `Login.jsx`, `Lobby.jsx`, `RoomPage.jsx`, `DrawingApp.jsx`, `TopBar.jsx`, `components/PixelTrail.jsx` (+ `PixelTrail.css`). ✓
- **Delta from Brief §1/§5:** `Frontend/index.html` already has the `ml5` script removed in the current working tree (title is still `"AI Drawing App"`). `Backend/src/ai/sketch.js` does **not** return `"User Doodle"` anymore (it returns `[]` on blank canvas), though the UI will still defensively treat empty results and `"User Doodle"` as `"no guess"`.

## 2. Architecture & Contracts

### 2.1 Routes (`Frontend/src/App.jsx`)
| Route | Component | Guard |
|---|---|---|
| `/` | `HomeRoute` | Redirects to `/lobby` if `localStorage.getItem("token")`, else `/login` |
| `/login` | `Login` | Public (login + register toggle) |
| `/lobby` | `Lobby` | `ProtectedRoute` (`localStorage.getItem("token")` check only; real validation on Socket handshake) |
| `/room/:roomId` | `RoomPage` | `ProtectedRoute` |
| `/dashboard` | `<Navigate to="/lobby" replace />` | Legacy alias |
| `*` | `<Navigate to="/" replace />` | Catch-all |

### 2.2 API Base URL (`Frontend/src/api.js`)
- `VITE_API_URL` (trailing slashes stripped), else:
  - In `PROD` on default port (`""`, `"80"`, `"443"`): `window.location.origin`
  - Otherwise: `${protocol}//${hostname}:3000`

### 2.3 Auth REST Contract (`Backend/src/routes/auth.routes.js`)
| Endpoint | Request Body / Headers | Success Response | Error Cases | Side Effects |
|---|---|---|---|---|
| `POST /api/auth/register` | `{ username, email, password }` (`withCredentials: true`) | `201 { message }` | `400` missing/short pw (`<6`), `409` duplicate | Inserts hashed user in MongoDB |
| `POST /api/auth/login` | `{ identifier, password }` (`withCredentials: true`) | `201 { message, user: { _id, username, email }, token }` | `400` missing / not found / wrong pw | Creates `Session`, sets `httpOnly` `refreshToken` cookie (7d); `Frontend` stores `resp.data.token` in `localStorage["token"]` (15m JWT) |
| `POST /api/auth/getToken` | Cookie `refreshToken` (`withCredentials: true`) | `200 { message, accessToken }` | `401` missing/invalid/expired/revoked | Rotates `refreshToken` cookie & DB hash; `Frontend` updates `localStorage["token"]` and `socket.auth.token` |
| `POST /api/auth/logout` | Cookie `refreshToken` (`withCredentials: true`) | `200 { message }` | Always clears cookie on server | Revokes session; `Frontend` removes `localStorage["token"]`, disconnects socket, navigates `/login` |
| `POST /api/auth/getUser` | `Authorization: Bearer <token>` | `200 { message, user }` | `401` / `404` | Unused by `Frontend` currently |

### 2.4 Socket.IO Contract (`Backend/src/sockets/drawingSocket.js` & `Frontend/src/socket.js`)
Connection: singleton socket, `autoConnect: false`, `auth: { token }`, `transports: ["websocket", "polling"]`, `withCredentials: true`.
Auth middleware verifies `socket.handshake.auth.token` JWT; on failure emits `connect_error` with `"Authentication required"` / `"Invalid authentication token"` / `"Invalid or expired authentication token"` (matched by `isSocketAuthError()`).

**Client → Server Events:**
| Event | Payload | Ack Response | Server Behavior |
|---|---|---|---|
| `lobby:list` | *(none)* | `{ rooms: RoomSummary[] }` | Sorted alphabetically by `name` |
| `room:create` | `{ name: string (1–40 chars) }` | `{ room, isHost: true, snapshot: null }` \| `{ error }` | Leaves any active room first; creates 10-char hex uppercase ID; broadcasts `lobby:rooms` |
| `room:join` | `{ roomId: string }` | `{ room, isHost, snapshot: dataUrl \| null }` \| `{ error }` | Case-insensitive trim/uppercase; rejects missing or full (≥20); idempotent if already in room; broadcasts `room:member_count` & `lobby:rooms` |
| `room:leave` | `{ roomId?: string }` | `{ success: true }` \| `{ error }` | Transfers host to oldest remaining socket if host left; deletes room if empty |
| `room:close` | `{ roomId: string }` | `{ success: true }` \| `{ error }` | Host-only; clears board, emits `room:closed` to channel, kicks sockets, deletes room, broadcasts `lobby:rooms` |
| `room:ai_toggle` | `{ roomId: string, enabled: boolean }` | `{ aiEnabled: boolean }` \| `{ error }` | Host-only, must be in room; cancels `room.pending` & in-flight `submission.analyze` if turning off; emits `room:ai_state` & `lobby:rooms` |
| `room:clear_canvas` | *(none — uses `socket.data.activeRoomId`)* | `{ success: true }` \| `{ error }` | Clears snapshot/drawers/submission/pending; emits `room:canvas_cleared` to **others** (`socket.to(channel)`) |
| `drawing` | `{ prevPoint: {x,y}\|null, currentPoint: {x,y}, color, brushSize, brushType, isEraser, seed?: number }` *(only `seed` is permitted addition)* | *(none)* | Relays verbatim to `socket.to(channel)`; if `prevPoint` is truthy, adds `socket.id` to `room.drawers` |
| `stroke_completed` | `{ roomId, imageSnapshot: ArrayBuffer \| dataUrl }` | `{ analyzing: boolean }` \| `{ skipped: true }` \| `{ error }` | Requires `room.drawers.delete(socket.id)`; validates snapshot via `readSnapshot()`; saves `room.snapshot`; runs `predictLatest()` if `submission.analyze` is true |

**Server → Client Events:**
| Event | Payload | Client Handling |
|---|---|---|
| `lobby:rooms` | `RoomSummary[]` where `{ id, name, memberCount, maxMembers: 20, aiEnabled, createdAt }` | Replaces Lobby room list |
| `room:member_count` | `{ roomId, memberCount, isHost }` | Updates header count & host privilege (supports automatic host handoff) |
| `room:ai_state` | `{ roomId, enabled }` | Syncs AI switch; clears analyzing/guess/error when `false` |
| `room:canvas_cleared` | `{ roomId }` | Resets drawing refs, cancels pending AI timeout, clears canvas (or queues if snapshot is loading) |
| `room:closed` | `{ roomId }` | Navigates to `/lobby` with notice `"The room was closed by its host."` |
| `drawing` | Same payload as emitted by peer | Draws locally or pushes into `pendingRemoteStrokesRef` while snapshot is loading |
| `ai_prediction` | `{ roomId, predictions: [{ label, score }], error?: string }` | Stops analyzing indicator, displays error or top prediction (`label.replace(/_/g, " ")`, `Math.round(score * 100)`) |

### 2.5 Module Responsibilities (Current)
- `Frontend/src/socket.js` — Singleton socket factory, `isSocketAuthError()`, deduplicated `refreshSocketAuth()` (`refreshPromise` mutex), `disconnectSocket()`.
- `Frontend/src/snapshot.js` — Downscales canvas >`2048px` edge, encodes PNG `ArrayBuffer`, retries at `0.5x` down to `512px` if >`3.5 MB`.
- `Frontend/src/Login.jsx` — Split dark layout with WebGL/canvas `PixelTrail` (contains purple `#594bf9`/`#7F77DD`, low contrast on `#1a1556`), login/register forms.
- `Frontend/src/Lobby.jsx` — Light gray Tailwind-3 layout; creates/joins rooms, lists open rooms.
- `Frontend/src/RoomPage.jsx` — Header with room metadata, copy code, leave, close (host), logout (`TopBar`); embeds `DrawingApp` in `h-[78vh]`.
- `Frontend/src/DrawingApp.jsx` — 589-line monolith mixing socket lifecycle, canvas setup, pointer/touch handlers, brush math, snapshot upload, AI prediction state, toolbar HTML, and toast overlay.
- `Frontend/src/TopBar.jsx` — Standalone red `Logout` button only.

## 3. Data Flow Diagrams

```mermaid
flowchart LR
  subgraph Client["Frontend (React 19)"]
    L["Login.jsx"]
    LB["Lobby.jsx"]
    RP["RoomPage.jsx"]
    DA["DrawingApp.jsx (to split)"]
    SK["socket.js"]
    SN["snapshot.js"]
  end
  subgraph Server["Backend (Express + Socket.IO)"]
    AUTH["/api/auth/*"]
    DS["drawingSocket.js"]
    RS["snapshot.js (sharp)"]
    AI["ai/sketch.js (MobileViT)"]
    DB[("MongoDB")]
  end
  L -- "POST login/register" --> AUTH
  AUTH <--> DB
  SK -- "POST getToken (cookie)" --> AUTH
  LB -- "lobby:list / room:create / room:join" --> DS
  RP -- "room:leave / room:close" --> DS
  DA -- "drawing / room:clear_canvas / room:ai_toggle" --> DS
  DA --> SN -- "stroke_completed" --> DS
  DS --> RS --> AI
  AI -- "ai_prediction" --> DS
  DS -- "drawing / room:* / lobby:rooms" --> SK
```

```mermaid
sequenceDiagram
  participant A as Drawer (Client A)
  participant S as drawingSocket.js
  participant M as MobileViT Classifier
  participant B as Peer (Client B)

  A->>S: drawing { prevPoint: null, currentPoint, ... }
  S->>B: drawing (verbatim relay)
  loop each pointermove
    A->>S: drawing { prevPoint, currentPoint, ..., seed }
    S->>B: drawing (verbatim relay)
    Note over S: adds A.id to room.drawers
  end
  A->>A: encodeSnapshot() (guarded by snapshotVersion Symbol)
  A->>S: stroke_completed { roomId, imageSnapshot } (10s timeout)
  S->>S: room.drawers.delete(A.id) + readSnapshot()
  S-->>A: ack { analyzing: room.aiEnabled }
  alt room.aiEnabled == true
    S->>M: predictLatest() (coalesces newest room.pending)
    M-->>S: [{ label, score }] or []
    S->>A: ai_prediction { roomId, predictions, error? }
    S->>B: ai_prediction { roomId, predictions, error? }
  end
```

## 4. State, Concurrency & Race Conditions
- **Refresh deduplication:** `socket.js` uses a module-level `refreshPromise` so simultaneous `connect_error` events trigger only one `POST /api/auth/getToken` (critical because the backend rotates `refreshTokenHash` on every refresh).
- **Late-join snapshot buffering:** While `image.onload` decodes the join snapshot, incoming `drawing` and `room:canvas_cleared` events queue in `pendingRemoteStrokesRef` and replay once the image finishes drawing.
- **Stale encode cancellation:** `snapshotVersion.current = Symbol()` prevents a slow snapshot encode from emitting after a newer stroke, clear, or disconnect.
- **Server prediction coalescing:** `predictLatest()` keeps only the latest `room.pending` snapshot during cold model loads and drops results if `room.pending !== snapshot` (e.g., cleared, closed, AI disabled, or superseded).
- **Automatic host handoff:** When the host disconnects or leaves, the server assigns `room.hostUserId` to the next entry in `room.members` and sends updated `isHost` via `room:member_count`.
- **Single-socket room cleanup:** On unmount of `DrawingApp`, it emits `room:leave` *only if* `isJoinedRef.current` is true (prevents accidentally leaving if a route changed before join ack arrived).

## 5. Edge Cases, Bugs & Gotchas Found in Current Code
1. **Canvas coordinate mismatch (Critical):** `DrawingApp.jsx` sizes the canvas once on mount from `container.getBoundingClientRect()` and sends **raw CSS pixel coordinates** on `drawing`. Two users with different window sizes see misaligned strokes and clipped late-join snapshots. *(Fixed in Phase 3 with fixed `1600×1000` logical space, `3200×2000` backing store, `ResizeObserver` letterboxing.)*
2. **Non-deterministic spray:** `applyBrushType` calls `Math.random()` independently on sender and receiver, so dots differ between users. *(Fixed in Phase 3 with seeded PRNG + `seed` field on `drawing`.)*
3. **`glow` and `lineCap`/`lineJoin` bugs:** `lineCap` and `lineJoin` default to `"butt"`/`"miter"`; `ctx.shadowBlur = brushSize` is not scaled to the backing store ratio (`2x`), and `calligraphy` divides raw speed by `20` (must operate in logical units). Also `applyBrushType` leaves `ctx.lineWidth` altered after `calligraphy`/`glow` until reset by the next segment.
4. **Mouse + Touch legacy handlers:** Uses `document.body.style.overflow = "hidden"` hack, no pointer capture, doesn't ignore secondary pointers, and `onMouseLeave` abruptly terminates strokes. *(Fixed in Phase 3 with Pointer Events + `setPointerCapture` + `touch-action: none`.)*
5. **Transparent PNG export:** `saveImage()` calls `canvas.toDataURL("image/png", 1.0)` directly, so exported PNGs have a transparent background instead of white paper. *(Fixed in Phase 3 by compositing onto a white offscreen canvas.)*
6. **Stale closure on `handleRoomState`:** `DrawingApp.jsx` emits `room:clear_canvas` without an ack handler (errors silently ignored), and `RoomPage.jsx` displays `memberCount || room?.memberCount || 0`.
7. **Misleading `Login.jsx` field & bug:** Login input is named `email` with placeholder `"Username or Email"`, and `handleLogin` sends `identifier: data.email || data.username`, but validation checks `!data.email.trim()`. Also typo `"Registeration"`.
8. **Misleading `Lobby.jsx` copy:** Says `"AI enhancement on/off"` — the AI is a **classifier**, not an image enhancer! *(Brief §1 & §3b.)*
9. **AI error / `User Doodle` / blank handling:** Current `DrawingApp.jsx` hides `aiSuggest` after 4 seconds with `setTimeout`, has no guess history, and doesn't guard against `label === "User Doodle"`.
10. **No `room:clear_canvas` / `room:close` confirmation dialogs:** Both fire immediately with a single click.
11. **`DrawingApp.jsx` uses `transition-all` and purple (`indigo-*`, `#594bf9`)** across `Login`, `Lobby`, `RoomPage`, and `DrawingApp`. `Login.jsx` uses `<h1>` twice on desktop.
12. **Stale `index.html` title:** `"AI Drawing App"` → change to `"NeuraDraw"`.
13. **Room ID validation & paste:** `room:create` allows 1–40 char names; `roomId` is always 10 uppercase hex chars (`crypto.randomBytes(5).toString("hex").toUpperCase()`), so letter-tile input should have **10 tiles**.
14. **Existing `Backend` note:** `room:close` emits `room:closed` then clears `activeRoomId` and leaves rooms; `DrawingApp`'s unmount cleanup checks `isJoinedRef.current`, which is still `true` when `navigate("/lobby")` triggers unmount! Harmless on server (`room:leave` when `activeRoomId` is null returns `{ success: true }`), though we should clear `isJoinedRef.current = false` inside `handleRoomClosed` too for cleanliness.
15. **Double-click join race:** Lobby `enterRoom` guards with `isBusy`, and `RoomPage` handles direct URL entry (`/room/:roomId`) including missing/full rooms via `onRoomError`.

---

# Phase 1 — Design System, Wireframes & Component Shortlist

## 1. Visual Identity & Brand Direction ("Scribble Party")

- **Personality:** Bright tabletop party drawing game — chunky, outlined, toy-like, tactile, fast to react. Think crayons, paint pots, and vinyl stickers on a sky-blue table.
- **Voice & Copy Rules (Zero AI Slop — Brief §3b):**
  - Headings are plain actions/states: `"Log in"`, `"Create account"`, `"Join with a code"`, `"New room"`, `"Open rooms"`.
  - Buttons name the exact action: `"Log in"`, `"Create account"`, `"Create room"`, `"Join room"`, `"Copy code"`, `"Clear all"`, `"Close room"`, `"Save PNG"`, `"Log out"`.
  - Errors explain **what happened + what to do**: e.g., `"Room not found. Check the 10-character code or start a new room."`
  - **Banned words:** "Welcome back", "Your canvas is waiting", "Unleash", "Elevate", "Seamless", "Effortless", "Powered by AI", "Magic", "AI enhancement" (use **"AI Guesser"** / **"Guesser"**).
  - **Banned visuals:** gradients, glows/neon on UI chrome *(glow brush on canvas stays)*, glassmorphism/`backdrop-blur`, blurred blobs, aurora/beam/meteor/shimmer, cursor trails, sparkle marks (`✦`, `✨`), emoji as icons, soft large shadows, cards-inside-cards, 3 equal feature cards, centered hero taglines, decorative badges, `transition-all`, default palette classes (`gray-*`, `indigo-*`), purple/violet/indigo/lavender anywhere in UI chrome.

## 2. Color Tokens & Verified WCAG Contrast Ratios

Computed with relative luminance formula against exact hex values from Brief §3:

| Token CSS Variable | Hex | Semantic Job | Verified Contrast Pairs |
|---|---|---|---|
| `--color-sky` | `#7CCBFF` | Page background (+ low-contrast static scribble SVG pattern; never under paper) | Ink `#1B1B1F` on sky: **9.68:1** [AA+] |
| `--color-paper` | `#FFFFFF` | Cards, forms, modals, drawing sheet, speech bubble | Ink `#1B1B1F` on paper: **17.17:1** [AA+] |
| `--color-ink` | `#1B1B1F` | Outlines (3px), hard offset shadows, body/heading text, ink button fill | White on ink: **17.17:1** [AA+] |
| `--color-sun` | `#FFD23F` | Primary CTA ("Log in", "Create room", "Join room") | Ink on sun: **11.89:1** [AA+] |
| `--color-tomato` | `#FF5A4E` | Destructive actions ("Clear all", "Close room", error banners) | Ink on tomato: **5.58:1** [AA+] *(white on tomato is 3.08:1 — FORBIDDEN)* |
| `--color-leaf` | `#3CCB7F` | Success, connected status, active tool/confirmation | Ink on leaf: **8.21:1** [AA+] *(white on leaf is 2.09:1 — FORBIDDEN)* |
| `--color-tangerine` | `#FF9F1C` | AI Guesser accent, AI toggle ON, guess stickers | Ink on tangerine: **8.36:1** [AA+] *(white on tangerine is 2.05:1 — FORBIDDEN)* |
| `--color-ocean` | `#1267D6` | Links (on paper only!), active selection, focus ring, selected border | White on ocean: **5.33:1** [AA+]; Ocean on paper: **5.33:1** [AA+] *(ocean on sky is 3.01:1 — FORBIDDEN)* |

**Proposed helper ink tokens (pending Open Question #3 — text-only on paper/sky):**
- `--color-ink-muted: #4A4A55` (`8.74:1` on paper, `4.93:1` on sky) — subtle metadata, helper text, placeholders
- `--color-tomato-ink: #B42318` (`6.57:1` on paper) — inline field error text
- `--color-leaf-ink: #146C43` (`6.45:1` on paper) — inline success text
- `--color-tangerine-ink: #9A4A00` (`6.26:1` on paper) — AI status text on paper

**Paint-pot default swatches (for the canvas brush only — any color allowed):**
Ink `#1B1B1F`, Tomato `#FF5A4E`, Tangerine `#FF9F1C`, Sun `#FFD23F`, Leaf `#3CCB7F`, Ocean `#1267D6`, Sky `#7CCBFF`, Berry `#D9468F`, Cocoa `#7C4A2D`, Slate `#64748B`, Plus recent colors (up to 5, persisted in `localStorage`) + custom native/popover color picker.

## 3. Typography, Shape, Motion & Audio Tokens

- **Fonts (self-hosted via `@fontsource*`, zero external font CDN):**
  - `--font-display`: `'Fredoka', system-ui, sans-serif` (weights 500, 600, 700) — headings, buttons, speech bubble, Guesser stickers.
  - `--font-sans`: `'Nunito', system-ui, sans-serif` (weights 400, 600, 700, 800) — labels, body, metadata, errors.
  - `--font-mono`: `'JetBrains Mono', ui-monospace, monospace` (weights 600, 700) — 10-char room codes, keycap shortcuts, confidence `%`.
- **Shape & Elevation:**
  - `--border-ink`: `3px solid #1B1B1F`
  - `--radius-card`: `12px` (stickers, inputs, panels, buttons, dialogs)
  - `--radius-pill`: `9999px` (only for status dots, paint pots, brush size live dot)
  - `--shadow-sm`: `3px 3px 0px #1B1B1F` (buttons, tiles, stickers, tooltips)
  - `--shadow-md`: `5px 5px 0px #1B1B1F` (cards, forms, tool dock, speech bubble)
  - `--shadow-lg`: `7px 7px 0px #1B1B1F` (dialogs, drawing sheet frame)
  - **Press mechanic:** default `translate(0, 0)` with `--shadow-sm`; `:hover` lifts `-1px, -1px` (`4px 4px 0 #1B1B1F`); `:active` drops `translate(3px, 3px)` with `box-shadow: 0 0 0 #1B1B1F`.
  - **Focus ring:** `outline: 3px solid var(--color-ocean); outline-offset: 2px;` (on sky backgrounds, add an outer white halo or use `outline: 3px solid var(--color-ink); box-shadow: 0 0 0 6px var(--color-paper);` so focus contrast stays ≥4.5:1 against sky!).
- **Touch targets:** Minimum `44×44px` for every button, swatch, switch, tile, and icon control; `≥8px` gap between interactive targets.
- **Sky Scribble Background:** One original, static, repeating inline SVG tile (doodled pencil waves, tiny loops, dashed arcs, paper-plane squiggles) rendered in `#5DB4EB` (low-contrast tone-on-tone on `#7CCBFF`, `opacity` or solid tint). Placed on the `body`/page wrapper **outside** the white drawing paper. Never animated.
- **Motion (respecting `prefers-reduced-motion: reduce`):**
  - Only `transform` and `opacity` animated — never `transition-all`.
  - Shared spring/ease tokens: crisp press (`90ms ease-out`), sticker bounce (`spring { stiffness: 420, damping: 24 }`), dialog pop (`180ms` enter / `120ms` exit).
  - Under `prefers-reduced-motion: reduce`: disable bounces, confetti burst, and sticker tilt transitions (instant state swap).
- **WebAudio Sound Effects (`src/lib/sound.js`):**
  - **Off by default**, mute/unmute toggle stored in `localStorage["neuradraw:sound"]`, accessible from Room top bar overflow/controls and Lobby header.
  - Three synthesized tones (no audio files needed):
    - `click` — short filtered woody pop (180→90 Hz, 40ms) on button/tool switch
    - `join` — two-note ascending chime (C5→E5, 160ms) when entering a room / peer joins
    - `guess` — playful soft blip (G4→B4→D5, 220ms) when Guesser calls out a new label (`≥80%` adds a bright fifth).

## 4. Signature Moment: "The Guesser" (Original SVG Pencil Character)

An original chunky, ink-outlined pencil character (`src/components/Guesser.jsx`) with expressive animated eyes, graphite tip pointing toward the drawing sheet, pink/tomato eraser cap, and a speech bubble with hard offset shadow.

| State | Trigger | Visual | Speech Bubble Copy |
|---|---|---|---|
| **Asleep** | Room AI is `off` (or Login idle fallback) | Closed curved eyes (`∪`), soft slow bob disabled under reduced motion | `"Zzz… AI is off"` (compact badge when AI off) |
| **Watching** | AI is `on`, waiting for stroke | Open pupils subtly tracking or centered, alert posture | `"Draw something!"` (or last guess dimmed) |
| **Thinking** | `isAnalyzing === true` | Wide curious eyes looking toward paper, tilted angle | `"Hmm… looking"` (simple 3-dot CSS pulse, no shimmer/spinner soup) |
| **Guessed** | `ai_prediction` with valid label (not empty, not `"User Doodle"`) | Happy arched eyes (`∩` if ≥80%, raised brows if <80%), short bounce | `"Is it a cat? 87%"` (number counts up quickly via Number Ticker / motion) |
| **No guess** | Empty `predictions` or `label === "User Doodle"` | Shrugging curious eyes | `"Not sure yet — add a line"` |
| **Shy (Login only)** | Password input focused & hidden | Both chunky hands slide up over its eyes | *(no bubble; uncovers when "Show password" is toggled on)* |

- **Confetti rule:** Fires **only** when a **new** valid label arrives with `score >= 0.80` (same label repeated does not re-fire). Confetti uses Scribble Party colors (`#FFD23F`, `#FF5A4E`, `#3CCB7F`, `#FF9F1C`, `#1267D6`).
- **Last 5 guesses strip:** Small rotated paper sticker pills beside/under the Guesser showing up to 5 recent valid guesses (`cat 87%`, `bicycle 62%`, …). No invented scores or totals.

## 5. Wireframes (All 3 Screens — Desktop & Mobile)

### 5.1 Login / Register

**Desktop (`1440×900`) — Split 50/50 on Sky `#7CCBFF` with static scribble SVG**
```text
+------------------------------------------------------------------------------+
| [NeuraDraw wordmark]                                  (sky w/ scribble bg)   |
|                                                                              |
|  +----------------------------------+     +-------------------------------+  |
|  |  LOCAL DOODLE SHEET (paper)      |     |       /^\  [Guesser peeks]    |  |
|  |  (3px ink border, 7px shadow)    |     |      |o o| (covers eyes on pw)|  |
|  |                                  |     |  +-------------------------+  |  |
|  |   Draw anything before login!    |     |  | Log in                  |  |  |
|  |   (uses same brush engine,       |     |  |                         |  |  |
|  |    local-only, never sent)       |     |  | [Log in] [Create acct]  |  |  |
|  |                                  |     |  |                         |  |  |
|  |                                  |     |  | Label: Username / Email |  |  |
|  |                                  |     |  | [_____________________] |  |  |
|  |                                  |     |  | Label: Password         |  |  |
|  |  [●][●][●][●] [Pen][Spray][Clear]|     |  | [_________________] [◎] |  |  |
|  +----------------------------------+     |  | [inline error slot]     |  |  |
|                                           |  | [   Log in (sun)      ] |  |  |
|                                           |  | Reserve height so mode  |  |  |
|                                           |  | switch NEVER jumps!     |  |  |
|                                           |  +-------------------------+  |  |
+------------------------------------------------------------------------------+
```
- **No-layout-jump toggle:** Both Login and Register forms share a fixed-height container (`min-h` reserved for the extra `Username` field row, or clean grid collapse with reserved slot so the card bottom and Guesser stay anchored).
- **Mobile (`390×844` & `844×390`):** Form **only** (doodle sheet hidden below `md:`), Guesser peeking compactly above the card, full-width 48px inputs & sun primary CTA, single column, comfortable padding, zero horizontal scroll.

### 5.2 Lobby

**Desktop (`1440×900`)**
```text
+------------------------------------------------------------------------------+
|  [NeuraDraw]                 [● Connected (leaf)]  [Sound off] [Log out]     |
|------------------------------------------------------------------------------|
|  +-----------------------------------+  +---------------------------------+  |
|  | JOIN WITH A CODE                  |  | NEW ROOM                        |  |
|  | [A][1][B][2][C][3][D][4][E][5]    |  | Label: Room name (max 40)       |  |
|  |  (10 mono tiles, accepts paste)   |  | [Friday sketch session________] |  |
|  | [   Join room (sun)            ]  |  | [   Create room (sun)        ]  |  |
|  +-----------------------------------+  +---------------------------------+  |
|                                                                              |
|  [Notice / Disconnected / Error banner — role="alert" when error]            |
|                                                                              |
|  OPEN ROOMS (3)                                                              |
|  +---------------------+  +---------------------+  +---------------------+   |
|  | (-1.5deg tilt)      |  | (+1deg tilt)        |  | (-0.8deg tilt)      |   |
|  | Friday Sketches     |  | Cat Club            |  | Packed Party        |   |
|  | [A1B2C3D4E5] (mono) |  | [9F02C4D1AA] (mono) |  | [DEADBEEF01] (mono) |   |
|  | 3 / 20  [AI on]     |  | 1 / 20  [AI off]    |  | 20 / 20 [AI on]     |   |
|  | [    Join (sun)   ] |  | [    Join (sun)   ] |  | [  Full (disabled)] |   |
|  +---------------------+  +---------------------+  +---------------------+   |
|                                                                              |
|  Empty state: [Guesser] "No rooms yet! Try drawing a cat, bicycle, or house."|
+------------------------------------------------------------------------------+
```
- **States:** `loading` (chunky outlined skeleton cards), `empty` (Guesser suggests drawing a cat, bicycle, or house), `disconnected` (tomato banner + retry button), `error` (actionable error banner).
- **Mobile (`390×844`):** Stacked header (NeuraDraw + Connected dot + Sound + Log out), **Join with a code** (10 tiles wrap cleanly 5×2 or shrink proportionally keeping `≥32×44px` hit height — wait: Brief says touch targets `≥44px`! Let's use **2 rows of 5 tiles** (`5×2`, each ~`52×48px`) on narrow `<480px` phones so every single tile easily exceeds `44×44px` with zero cramped tapping!), **New room**, then single-column tilted sticker cards.

### 5.3 Room (`100dvh`, zero page scroll)

**Desktop (`1440×900`)**
```text
+------------------------------------------------------------------------------+
| [<] [Room Name]  [A1B2C3D4E5 ⧉]  [● 3/20]  [AI: OFF/ON]  [Save PNG] [⋯]     |
|                                    (host toggle / peer read-only)   (menu:   |
|                                                              Clear, Close*,  |
|                                                              Sound, Log out) |
|                                                              *host only      |
+------------------------------------------------------------------------------+
|  +--------+                                                                  |
|  | DOCK   |    +-------------------------------------------+   +-----------+ |
|  | [Pen]B |    |                                           |   |  /^\      | |
|  | [Era]E |    |                                           |   | |o o|     | |
|  | ------ |    |       PAPER CANVAS (1600 x 1000)          |   |           | |
|  | [~~~~]1|    |       Backing store 3200 x 2000           |   | +-------+ | |
|  | [::::]2|    |       Letterboxed via ResizeObserver      |   | |Is it a| | |
|  | [////]3|    |       3px ink border + 7px hard shadow    |   | |cat?87%| | |
|  | [====]4|    |       Cursor ring matches brush size      |   | +-------+ | |
|  | ------ |    |                                           |   | Stickers: | |
|  |  (●)   |    |                                           |   | [cat 87%] | |
|  | [||||] |    |                                           |   | [dog 41%] | |
|  | ------ |    |                                           |   +-----------+ |
|  | ● ● ●  |    +-------------------------------------------+                 |
|  | ● ● ●  |                                                                  |
|  | [Recents]                                                                 |
|  | [+]    |                                                                  |
|  +--------+                                                                  |
+------------------------------------------------------------------------------+
```

**Mobile Portrait (`390×844`) — `100dvh`, zero page scroll**
```text
+----------------------------------+
| [<] Room Name [3/20] [AI]  [⋯]   |  <- slim 52px bar (copy code inside bar/⋯)
| [↻ Rotate for more room     [×]] |  <- dismissible hint (portrait only)
| [Guesser bubble compact strip]   |  <- slim horizontal pill beside/above paper
+----------------------------------+
|  +----------------------------+  |
|  |   PAPER (1600x1000 fit)    |  |
|  |   letterboxed, centered    |  |
|  +----------------------------+  |
+----------------------------------+
| [Pen][Era][Brushes▾][Size▾][●▾]  |  <- bottom dock (44px+ targets, popovers)
+----------------------------------+
```
- **Mobile Landscape (`844×390`):** Slim 44–48px top bar, compact vertical dock on the left, maximum letterboxed 1600×1000 paper in center, compact Guesser badge top-right inside sky gutter.
- **Room States:** `joining` (paper card with Guesser watching + `"Joining room…"`), `reconnecting` (tangerine banner + drawing paused), `room not found` / `room full` (clean paper state card with `"Back to lobby"` CTA), `closed by host` (navigates to Lobby with clear notice banner).
- **Confirm Dialogs:** `"Clear the board for everyone?"` (tomato confirm button) and `"Close this room?"` (host only, tomato confirm button).

## 6. Component Shortlist (Live-Verified per Brief §3c)

> Every name below was verified via live web search on `neobrutalism.dev`, `magicui.design`, and `reactbits.dev`. **No component will be left in default styling** — every imported file is converted to JSX (stripping TS types & `next/*`), restyled to Scribble Party tokens, `3px` ink borders, hard offset shadows, `Fredoka`/`Nunito`/`JetBrains Mono`, and logged in `Frontend/COMPONENTS.md`.

| Screen(s) | Component | Source | URL / Install | License | New Packages |
|---|---|---|---|---|---|
| All | `Button` | neobrutalism.dev | `https://neobrutalism.dev/r/button.json` | MIT | `@base-ui-components/react`, `class-variance-authority`, `clsx`, `tailwind-merge` *(shared base kit)* |
| Login, Lobby | `Card` | neobrutalism.dev | `https://neobrutalism.dev/r/card.json` | MIT | *(none extra)* |
| Login, Lobby | `Input` + `Label` | neobrutalism.dev | `https://neobrutalism.dev/r/input.json`, `label.json` | MIT | *(none extra)* |
| Lobby | `InputOTP` (10-tile room code, paste-aware) | neobrutalism.dev | `https://neobrutalism.dev/r/input-otp.json` | MIT | `input-otp` |
| Lobby, Room | `Badge` (member count / status only — never decorative) | neobrutalism.dev | `https://neobrutalism.dev/r/badge.json` | MIT | *(none extra)* |
| Room | `Dialog` / `AlertDialog` (confirm clear & close) | neobrutalism.dev | `https://neobrutalism.dev/r/alert-dialog.json` | MIT | *(shared Base UI)* |
| Room | `Slider` (brush size 1–80) | neobrutalism.dev | `https://neobrutalism.dev/r/slider.json` | MIT | *(shared Base UI)* |
| Room | `Switch` (AI Guesser toggle) | neobrutalism.dev | `https://neobrutalism.dev/r/switch.json` | MIT | *(shared Base UI)* |
| Room | `Tooltip` (tool names + `[B]`, `[E]`, `[1–4]`, `[ ]` shortcuts) | neobrutalism.dev | `https://neobrutalism.dev/r/tooltip.json` | MIT | *(shared Base UI)* |
| Room | `DropdownMenu` (overflow: Clear, Close, Sound, Log out) | neobrutalism.dev | `https://neobrutalism.dev/r/dropdown-menu.json` | MIT | *(shared Base UI)* |
| Room | `Popover` (custom color picker + mobile dock trays) | neobrutalism.dev | `https://neobrutalism.dev/r/popover.json` | MIT | *(shared Base UI)* |
| Lobby, Room | `Toast` (copy code, errors, AI updates — Base UI native, not Sonner) | neobrutalism.dev | `https://neobrutalism.dev/r/toast.json` | MIT | *(shared Base UI)* |
| Room (Guesser) | `Confetti` (fires only on **new** label ≥80%) | Magic UI | `@magicui/confetti` | MIT | `canvas-confetti` |
| Room (Guesser) | `NumberTicker` (confidence %, adapted from `framer-motion` → `motion/react`) | Magic UI | `@magicui/number-ticker` | MIT | `motion` *(shared)* |
| Room (Guesser) | `AnimatedList` (last 5 guess stickers, adapted → `motion/react`) | Magic UI | `@magicui/animated-list` | MIT | `motion` *(shared)* |
| All | Icons | `lucide-react` | `npm i lucide-react` | ISC | `lucide-react` |
| All | Self-hosted fonts | Fontsource | `@fontsource/fredoka`, `@fontsource/nunito`, `@fontsource/jetbrains-mono` | SIL OFL 1.1 | `@fontsource/*` |
| Login / Lobby / Room | `Guesser`, `ToolDock`, `ColorPotPicker`, `ScribblePattern`, `BrushPreview` | Custom (JSX) | Built directly to Scribble Party tokens | Project | *(none)* |

**Explicitly skipped (per §3b & §3c):**
- `react-bits` `ShinyText` (uses shimmer gradient — banned by §3b), `Dock` (magnification conflicts with fixed 44px+ fat toy buttons; optional `ClickSpark` skipped to keep visual chrome restrained, or can be added in Phase 5 if desired).
- `21st.dev` (CLI needs network access outside sandbox; free tier limited to 2 copies/day; `neobrutalism.dev` already supplies `input-otp` + base kit cleanly without needing gradient/glass rework).

## 7. Planned Modularization for `Frontend/src/` (Phases 2–5)

| Path | Responsibility |
|---|---|
| `src/styles/` or `src/index.css` | Tailwind 4 `@import "tailwindcss"`, `@theme` Scribble Party tokens, press mechanics, reduced-motion overrides, static sky SVG pattern |
| `src/lib/utils.js` | `cn()` helper for shadcn/neobrutalism components |
| `src/lib/canvasMath.js` | Pure functions: `LOGICAL_WIDTH=1600`, `LOGICAL_HEIGHT=1000`, `BACKING_SCALE=2`, client↔logical coordinate mapping, letterbox sizing, seeded PRNG (`mulberry32`) for deterministic spray |
| `src/lib/brushes.js` | Shared brush engine (`normal`, `spray`, `calligraphy`, `glow`) used by **both** Room canvas and Login local doodle sheet (`lineCap`/`lineJoin: "round"`, `shadowBlur` scaled for backing store) |
| `src/lib/sound.js` | WebAudio cues (`click`, `join`, `guess`), off by default, `localStorage` persisted |
| `src/hooks/useRoomSocket.js` | Socket lifecycle, join/rejoin, snapshot buffer queue, host/AI/member count sync, clear/close, auth refresh |
| `src/hooks/useCanvas.js` | `ResizeObserver` letterboxing, Pointer Events + capture, single-pointer guard, cursor ring geometry, white-backed PNG export, snapshot encode guard |
| `src/components/ui/*` | Restyled JSX components from `neobrutalism.dev` (Base UI) |
| `src/components/Guesser.jsx` | Original SVG pencil mascot + speech bubble + shy login state + last 5 guess stickers + confetti trigger |
| `src/components/ToolDock.jsx` | Left desktop / bottom mobile dock with brush previews, eraser, size slider + live dot, paint pots, recent colors, custom picker, shortcuts |
| `src/components/ScribbleBg.jsx` | Static low-contrast sky scribble pattern |
| `src/components/DoodlePad.jsx` | Local-only Login doodle sheet reusing `lib/brushes.js` |
| `src/components/ui/*.test.js` / `src/lib/canvasMath.test.js` | Vitest unit tests for coordinate mapping, letterboxing clamping, and deterministic seeded spray |
| `Frontend/COMPONENTS.md` | Full source + license log for every imported component |

---

## Roadmap for Phases 2–6 (Not Started — Awaiting Approval)

- **Phase 2 (Foundation):** Create `ui-rebuild` branch, persist `design-system/neuradraw/MASTER.md`, upgrade Tailwind 3→4 via official upgrade tool, configure `@` alias + `components.json` (`"tsx": false`), confirm build, add Fontsource fonts + tokens + `neobrutalism.dev` base kit, log in `COMPONENTS.md`, commit.
- **Phase 3 (Canvas Engine):** Extract `lib/canvasMath.js`, `lib/brushes.js`, `hooks/useRoomSocket.js`, `hooks/useCanvas.js`; fixed `1600×1000` / `3200×2000` canvas; Pointer Events; seeded spray (`seed` field on `drawing`); white-backed PNG export; snapshot per your Option A/B decision; update `index.html` title to `NeuraDraw`; add Vitest tests; commit.
- **Phase 4 (Screens):** Delete `PixelTrail.jsx`/`.css`; rebuild Room (with shortcuts, confirm dialogs, portrait hint), then Lobby (10-tile pasteable code input, tilted sticker cards, all states), then Login (split local doodle pad, form-only mobile, show-password toggle, no jump); commit.
- **Phase 5 (Juice):** Press physics, Guesser SVG + shy eyes + confetti (`≥80%` new label) + 5-guess stickers, WebAudio cues (off by default); commit.
- **Phase 6 (Audit & Verification):** Lint/test/build, grep slop gate, Playwright/browser screenshots at `1440×900`, `390×844`, `844×390`, fresh review subagent critique against §§3–3b, fix & repeat until zero hits, dual-user multiplayer test if backend/MongoDB available; final report.

---

## Verification Plan (After Approval of Phases 0 & 1)

- **Automated Tests (Phases 2–6):** `npm run lint`, `npm test` (verifying `snapshot.test.js` + new `canvasMath.test.js` actually execute), `npm run build` inside `Frontend/`.
- **Slop Gate (Phase 6):** Search `Frontend/src` for `purple`, `violet`, `indigo`, `lavender`, `gradient`, `backdrop-blur`, `transition-all`, `PixelTrail`, sparkle chars (`✦`, `✨`), `gray-`, `slate-`, `blue-`, etc. Zero hits required.
- **Visual & Multiplayer Verification (Phase 6):** Screenshots at `1440×900`, `390×844`, and `844×390` across all screens/states, plus independent subagent audit and two-window room test at mismatched viewport sizes.
