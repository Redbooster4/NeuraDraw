# NeuraDraw — Phases 0 and 1

**Direction proposed for approval: Scribble Party**

The architecture review, design research, component catalog checks and preliminary wireframes are complete. An independent agent also reviewed the socket contract.

Plan Mode prevents repository changes, so the branch, persisted design documents and phase commits remain pending. No application code or dependencies have changed.

## Phase 0 — Architecture map

### Verified technology stack

| Area | Current implementation |
|---|---|
| Frontend | React 19, Vite 7, JSX |
| Styling | Tailwind CSS 3.4 |
| Routing | React Router 7 |
| Networking | Axios, Socket.IO |
| Backend | Express 5, Socket.IO, MongoDB |
| Recognition | QuickDraw MobileViT classifier |
| Testing | Vitest |

### Application flow

```text
                    NeuraDraw
                        │
                 Token available?
                   /          \
                 No            Yes
                 │              │
           Login/Register ───► Lobby
                                │
                         Create / Join
                                │
                            RoomPage
                         ┌──────┴──────┐
                       TopBar      DrawingApp
                                       │
                              Shared Socket.IO
                              ┌────────┴────────┐
                         Other players     Classifier
```

Preserve `/`, `/login`, `/lobby`, `/room/:roomId`, `/dashboard` and existing redirects.

Registration returns users to login. Login stores the access token. Socket authentication uses the shared connection and existing credentialed refresh request to `/api/auth/getToken`. Logout retains its existing endpoint and cleanup.

### Socket contract

| Event | Direction | Purpose |
|---|---|---|
| `lobby:list` | Client → server | Retrieve rooms |
| `lobby:rooms` | Server → client | Live room updates |
| `room:create` | Client → server | Create a named room |
| `room:join` | Client → server | Join and receive snapshot |
| `room:leave` | Client → server | Leave room |
| `room:close` | Client → server | Host closes room |
| `room:closed` | Server → client | Return members to lobby |
| `room:member_count` | Server → client | Membership and host updates |
| `room:ai_toggle` | Client → server | Host changes recognition |
| `room:ai_state` | Server → client | Synchronize recognition state |
| `drawing` | Bidirectional | Relay brush segments |
| `stroke_completed` | Client → server | Submit board snapshot |
| `ai_prediction` | Server → client | Recognition result or error |
| `room:clear_canvas` | Client → server | Clear shared board |
| `room:canvas_cleared` | Server → client | Synchronize clearing |

Preserve all payloads and acknowledgements. The only proposed protocol addition remains `seed` on `drawing`.

### Important findings affecting the design

- **Room codes contain ten uppercase hexadecimal characters.** The join control must support digits and A–F, including paste.
- Room names accept 1–40 trimmed characters. Capacity is 20 connected sockets.
- Any member can clear the canvas. Only the host can close the room or change AI settings. Host ownership can transfer.
- The last disconnect deletes the room. Reconnection must handle a missing room.
- The backend accepts JPEG snapshots as data URLs. Binary snapshots currently require PNG. The later canvas work must preserve this distinction.
- Snapshots must continue when AI is disabled because late joiners depend on them.
- Only the submitting client receives the analysis acknowledgement. Other participants receive completed predictions.
- The unused ml5 script has already been removed in the current working tree. The document title still needs updating.

Existing uncommitted frontend and backend work will be preserved.

## Phase 1 — Design direction

### Visual system

The experience should resemble a physical drawing table covered with paper, paint pots and stickers. The canvas remains the quietest and largest surface.

| Token | Color | Role |
|---|---|---|
| Sky | `#7CCBFF` | Application background |
| Paper | `#FFFFFF` | Drawing surface and forms |
| Ink | `#1B1B1F` | Text, outlines and shadows |
| Sun | `#FFD23F` | Primary actions |
| Tomato | `#FF5A4E` | Destructive actions |
| Leaf | `#3CCB7F` | Connected and success states |
| Tangerine | `#FF9F1C` | AI recognition |
| Ocean | `#1267D6` | Selection and links |

Calculated contrast ratios meet the requested 4.5:1 minimum for the proposed text combinations.

| Combination | Contrast |
|---|---:|
| Ink on paper | 17.17:1 |
| Ink on sun | 11.89:1 |
| Ink on sky | 9.68:1 |
| Ink on tomato | 5.58:1 |
| White on ocean | 5.33:1 |

### Typography and interaction

| Element | Specification |
|---|---|
| Headings | Fredoka 700, 32–48px |
| Buttons | Fredoka 600, 18px |
| Interface text | Nunito 600–800, 16px |
| Room codes | JetBrains Mono 700 |
| Outlines | 3px solid ink |
| Corner radius | 12px |
| Shadows | 4px horizontal and vertical offset, zero blur |
| Spacing | 4px base, primarily 8–24px |
| Touch targets | Minimum 44×44px |
| Button press | Translate into shadow over 80ms |
| State bounce | 180–240ms |
| Keyboard focus | Visible, high-contrast double outline |

Use a single original, static SVG scribble pattern on sky surfaces. Keep paper completely clean. Disable decorative motion under reduced-motion preferences.

The UI/UX skill's general design-system search suggested an unsuitable showcase layout. Its focused Neubrutalism search supported the brief's thick outlines, hard shadows, flat colors and playful styling. The supplied palette and typography take precedence.

### The Guesser

An original yellow pencil character with an expressive face, drawn in SVG.

| State | Appearance |
|---|---|
| Asleep | Closed eyes, resting position |
| Watching | Open eyes, slight forward lean |
| Thinking | Concentrated expression |
| Guessed | Raised eyebrows and speech bubble |
| Password hidden | Covers its eyes |
| Recognition unavailable | Neutral expression with actionable feedback |

Display the latest five valid guesses as local stickers. Trigger a single short confetti burst when a new label reaches 80% confidence. Filter empty predictions and `User Doodle`. Never display invented predictions.

## Wireframes

These are proposed layout wireframes. Bracketed values represent live application data.

### 1. Login and registration

**Desktop · 1440×900**

```text
┌──────────────────────────────────────────────────────────────┐
│ NeuraDraw                  Sky with subtle scribbles         │
│                                                              │
│  ┌──────────────────────────────┐        Guesser             │
│  │                              │   ┌────────────────────┐   │
│  │                              │   │ Log in             │   │
│  │                              │   │                    │   │
│  │      Blank drawing paper     │   │ Email              │   │
│  │                              │   │ [                ] │   │
│  │        Local doodles         │   │ Password           │   │
│  │                              │   │ [          Show  ] │   │
│  │                              │   │ [    Log in      ] │   │
│  │                              │   │ Create account     │   │
│  └──────────────────────────────┘   └────────────────────┘   │
│       Brush   Colors   Clear                                  │
└──────────────────────────────────────────────────────────────┘
```

**Mobile · 390×844**

```text
┌─────────────────────────┐
│ NeuraDraw               │
│                         │
│        Guesser          │
│ ┌─────────────────────┐ │
│ │ Log in              │ │
│ │                     │ │
│ │ Email               │ │
│ │ [                 ] │ │
│ │ Password            │ │
│ │ [            Show ] │ │
│ │                     │ │
│ │ [     Log in      ] │ │
│ │ Create account      │ │
│ └─────────────────────┘ │
└─────────────────────────┘
```

Desktop uses approximately 60% of the available content width for local drawing. Registration adds the username field within reserved form space. Mobile removes the drawing sheet. Doodles remain entirely local.

### 2. Lobby

**Desktop · 1440×900**

```text
┌──────────────────────────────────────────────────────────────┐
│ NeuraDraw                          Connected      Log out    │
│                                                              │
│ Join with a code                        [ + New room ]       │
│ [ ][ ][ ][ ][ ][ ][ ][ ][ ][ ] [ Join ]                     │
│                                                              │
│ Open rooms                                                   │
│                                                              │
│ ┌───────────────────────┐   ┌───────────────────────┐        │
│ │ [Room name]           │   │ [Room name]           │        │
│ │ [Room code]           │   │ [Room code]           │        │
│ │ [Seats]   [AI state]  │   │ [Seats]   [AI state]  │        │
│ │ [Join room]           │   │ [Full]                │        │
│ └───────────────────────┘   └───────────────────────┘        │
└──────────────────────────────────────────────────────────────┘
```

**Mobile · 390×844**

```text
┌─────────────────────────┐
│ NeuraDraw       Log out │
│ Connected               │
│                         │
│ Join with a code        │
│ [ ][ ][ ][ ][ ][ ][ ][ ][ ][ ] 
│ [      Join room      ] │
│ [     + New room      ] │
│                         │
│ Open rooms              │
│ ┌─────────────────────┐ │
│ │ [Room name]         │ │
│ │ [Room code]         │ │
│ │ [Seats]  [AI state] │ │
│ │ [Join room]         │ │
│ └─────────────────────┘ │
└─────────────────────────┘
```

Use one accessible input styled as ten compact visual tiles. The entire input is a single touch target. New room opens a name-entry dialog.

Room stickers alternate slight rotations of ±1°. Loading, empty, disconnected, full and error states receive explicit layouts. The empty lobby features the Guesser suggesting a cat, bicycle or house.

### 3. Drawing room

**Desktop · 1440×900**

```text
┌──────────────────────────────────────────────────────────────┐
│ Back  [Name]  [Code] Copy  [Seats]  AI [Switch]  PNG  More  │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│ ┌──────┐  ┌─────────────────────────────────────┐            │
│ │Brush │  │                                     │  Guesser   │
│ │Erase │  │                                     │  ┌───────┐ │
│ │──────│  │                                     │  │ Guess │ │
│ │Types │  │                                     │  └───────┘ │
│ │1 2   │  │           Drawing paper             │            │
│ │3 4   │  │              16 : 10                │  Recent    │
│ │──────│  │                                     │  guesses   │
│ │Size  │  │                                     │            │
│ │Colors│  │                                     │            │
│ │Custom│  │                                     │            │
│ └──────┘  └─────────────────────────────────────┘            │
└──────────────────────────────────────────────────────────────┘
```

**Mobile · 390×844**

```text
┌─────────────────────────┐
│ Back  [Name] Copy  More │
│ [Seats]  AI [Switch] PNG│
│                         │
│ Guesser  [Guess bubble] │
│                         │
│ ┌─────────────────────┐ │
│ │                     │ │
│ │    Drawing paper    │ │
│ │       16 : 10       │ │
│ └─────────────────────┘ │
│                         │
│ [Recent guesses]        │
│ Rotate for more room  × │
│                         │
│ ┌─────────────────────┐ │
│ │ Brush Erase Type    │ │
│ │ Size       Colors   │ │
│ └─────────────────────┘ │
└─────────────────────────┘
```

**Landscape mobile · 844×390**

Use a compact single-row header, bottom tool strip and expandable controls. Place the Guesser beside the paper in the available letterbox space.

The room occupies `100dvh` without page scrolling. Keep the paper unobstructed. Tool settings expand on demand. Clear and close require confirmation, and host-only actions follow live permissions.

## Component shortlist for approval

The following registry names and dependencies were checked against the live catalogs.

| Screen | Component and source | License | New packages |
|---|---|---|---|
| All | [Neobrutalism Button](https://neobrutalism.dev/r/button.json) | MIT | `@base-ui/react`, `class-variance-authority` |
| Login, lobby | [Input](https://neobrutalism.dev/r/input.json) | MIT | Shared utilities |
| Lobby | [Card](https://neobrutalism.dev/r/card.json) | MIT | Shared utilities |
| Lobby | [Input OTP](https://neobrutalism.dev/r/input-otp.json), adapted for room codes | MIT | `input-otp` |
| Lobby, room | [Dialog](https://neobrutalism.dev/r/dialog.json) | MIT | `@base-ui/react`, `lucide-react` |
| Room | [Slider](https://neobrutalism.dev/r/slider.json) | MIT | `@base-ui/react` |
| Room | [Switch](https://neobrutalism.dev/r/switch.json) | MIT | `@base-ui/react` |
| Room | [Tooltip](https://neobrutalism.dev/r/tooltip.json) | MIT | `@base-ui/react` |
| Room | [Dropdown Menu](https://neobrutalism.dev/r/dropdown-menu.json) | MIT | `@base-ui/react`, `lucide-react` |
| Room | [Magic UI Confetti](https://magicui.design/docs/components/confetti) | MIT | `canvas-confetti` |

Licenses verified against the [Neobrutalism repository](https://github.com/ekmas/neobrutalism-components) and [Magic UI repository](https://github.com/magicuidesign/magicui).

### Additional proposed dependencies

| Package | Reason |
|---|---|
| `lucide-react` | Consistent accessible tool icons |
| `clsx`, `tailwind-merge` | Shared component class utilities |
| `@fontsource-variable/fredoka` | Self-hosted headings and buttons |
| `@fontsource-variable/nunito` | Self-hosted interface typography |
| `@fontsource-variable/jetbrains-mono` | Self-hosted room codes |

Use CSS for press feedback and short bounces. This keeps `canvas-confetti` as the only proposed animation dependency.

### Original components

- **Guesser** — original SVG character and expressions.
- **Tool dock** — composed from the approved controls with drawing-specific stroke previews.
- **Paint pots** — custom swatches, recent colors and an accessible custom color control.
- **Scribble pattern** — original static SVG background.
- **Guess stickers** — local history with lightweight CSS entry motion.

I reviewed the [React Bits catalog](https://reactbits.dev/get-started/index), [21st.dev catalog](https://docs.21st.dev/community/components/s/animated) and [Vercel whiteboard reference](https://domains.vercel.com/templates/next.js/liveblocks-tldraw-whiteboard). The proposed dock keeps tool positions predictable during drawing. No 21st.dev copy allowance has been consumed.

## Delivery and approval gate

When repository writes are enabled, record the approved work exclusively under `Frontend/` on `ui-rebuild`.

| Phase | Deliverable | Commit |
|---|---|---|
| 0 | Architecture map and socket contract | `docs: map NeuraDraw architecture and socket contract` |
| 1 | Design system, responsive wireframes and `COMPONENTS.md` | `docs: define scribble party design direction` |

Run the requested design-system persistence command with `--persist --output-dir Frontend`, then reconcile its generated recommendations with the approved brief before committing.

**Verification status**

- Architecture and socket contract inspected and independently reviewed.
- Component manifests and licenses checked.
- Proposed text contrast calculated.
- `ui-ux-pro-max`, `brand` and `design` skills consulted.
- `code-architect-explainer` and `frontend-design` unavailable.
- Design search executed without persistence due to Plan Mode.
- No implementation, installation, browser screenshots or multiplayer testing performed.

**Approval requested for the Scribble Party direction, responsive layouts and component shortlist. Phase 2 remains on hold.**
