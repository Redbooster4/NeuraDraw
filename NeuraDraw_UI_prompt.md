# NeuraDraw UI rebuild

You are the lead product designer and frontend engineer for NeuraDraw, a real-time multiplayer drawing app with AI doodle recognition. Rebuild its UI so it feels like a colorful party drawing game that people want to send to friends, not a form-based CRUD app. Where this brief and a skill disagree, this brief wins.

## 1. Facts about the codebase (verify, then rely on them)

- `Frontend/`: React 19, Vite 7, React Router 7, **Tailwind 3**, Socket.IO client, plain JSX.
- `Backend/`: Express, Socket.IO, MongoDB. The AI is a QuickDraw **classifier** that returns one label and a score. It does not generate or enhance images.
- Screens: `Login.jsx`, `Lobby.jsx`, `RoomPage.jsx` + `DrawingApp.jsx`, `TopBar.jsx`, `components/PixelTrail.jsx`.
- Current problems: the login is dark while lobby and room are light; violet `#594BF9` text on `#1A1556` has too little contrast; the toolbar is native form controls; the header crowds out the canvas.

## 2. Hard rules

1. Change `Frontend/` only. Do not touch `Backend/`.
2. Keep every socket event name, payload field, auth call, token refresh path and route. The one permitted addition is a `seed` field on `drawing` events.
3. Do not fake features. There are no turns, timers, scores, leaderboards, undo/redo, remote cursors, member names, avatars, chat or image generation. The game feel comes from the look and the way things respond.
4. Upgrade to Tailwind 4 with the official upgrade tool, then set up shadcn with `"tsx": false` and the `@` path alias. Confirm the app still builds before any redesign.
5. Keep the app in JSX. Convert any TSX component you bring in, and replace `next/*` imports.
6. Allowed packages: `lucide-react`, `motion`, `@fontsource*`, and what a chosen component needs. List each one and why. Ask before adding a second animation or UI library.
7. Work on a new git branch, `ui-rebuild`, and commit after each phase.

## 3. Design direction: "scribble party"

A bright tabletop drawing game: chunky, outlined, toy-like and quick to respond. Think crayons, paint pots and stickers. Take the energy of party drawing games without copying any game's art, logo or layout.

- Tokens: sky `#7CCBFF` (page), paper `#FFFFFF`, ink `#1B1B1F`, sun `#FFD23F`, tomato `#FF5A4E`, leaf `#3CCB7F`, tangerine `#FF9F1C`, ocean `#1267D6`.
- **No purple, violet, indigo or lavender anywhere in the interface.** (The user's paint colors may include any color.)
- Each color has a job: sun for the main action, tomato for destructive, leaf for success and connected, tangerine for AI, ocean for links and selection. Ink text on bright fills; white text only on ocean or ink. Ocean text sits on paper only, never directly on sky.
- Type (self-hosted): Fredoka for headings and buttons, Nunito for UI text, JetBrains Mono for room codes.
- Shape: 3px ink outlines, hard offset shadows with no blur, 12px radius. Buttons drop into their shadow when pressed.
- One original, simple SVG pattern of hand-drawn scribbles on the sky background, low contrast and static. Never under the paper.
- Game feel: paint-pot color swatches, fat tool buttons, room codes as letter tiles, rooms as slightly tilted sticker cards, a short bounce on state changes. Respect `prefers-reduced-motion`.
- Optional sounds (click, join, guess) made with WebAudio, off by default, with a mute switch.
- Signature moment, "the Guesser": an original pencil character with eyes, drawn as SVG, sits by the paper and calls out the AI's guess in a speech bubble: "Is it a cat? 87%". States: asleep (AI off), watching, thinking, guessed. Confetti only when a new label scores 80% or more. Keep the last five guesses as small stickers. Treat an empty result, or the label `User Doodle` (a backend fallback), as "no guess".

## 3b. Zero AI slop (hard fail)

Any one of these in the finished UI means the work is not done:

**Visual:** gradients, glow or neon on the interface (the glow *brush* stays), glassmorphism or backdrop blur, blurred blobs, aurora/beam/meteor/shimmer effects, cursor trails, sparkle marks, emoji as icons, large soft shadows, cards inside cards, three equal feature cards, a centered hero with a tagline, badges that carry no information.

**Copy:** "Welcome back", "Your canvas is waiting", "Unleash", "Elevate", "Seamless", "Effortless", "Powered by AI", "Magic". Button labels name the action. Errors say what happened and what to do. Playful is fine; filler is not.

**Honesty:** no invented stats, testimonials, user counts, avatars or sample rooms.

**Code:** no `transition-all`, no default palette classes (`indigo-600`, `gray-50`), no one-off hex values outside the tokens, no component left in its library's default styling.

**Test for every element:** what does it do for someone drawing or joining friends? If there is no answer, delete it.

## 3c. Components: source the best, then make them ours

Search these before building a component by hand. Check each name exists in the live catalog; do not guess.

| Source | Use for | Install |
|---|---|---|
| neobrutalism.dev (MIT) | Base kit: button, card, input, dialog, slider, switch, tooltip, dropdown, toast | `npx shadcn@latest add https://neobrutalism.dev/r/<name>.json` |
| Magic UI (MIT) | `confetti`, `number-ticker`, `animated-list` | `npx shadcn@latest add @magicui/<name>` |
| React Bits (MIT + Commons Clause) | A few playful touches such as click sparks, a dock, or heading animation | `npx shadcn@latest add @react-bits/<Name>-JS-TW` |
| 21st.dev | The standout pieces only: tool dock, color picker, room code input | `npx -y @21st-dev/cli@latest find "<thing>"`, then `npx -y @21st-dev/cli@latest add <user>/<slug>` |
| Vercel templates | Layout ideas only | Do not scaffold or copy a Next.js app |

- 21st.dev's free plan allows **2 component copies a day**, so compare previews first and spend them on the pieces that matter most. If the limit is hit, use the free sources.
- Section 3b beats any catalog. Skip components built on gradients, beams or sparkles, however popular.
- Restyle every import to the tokens, outlines and fonts above. It must look like one product, not a component showcase.
- In Phase 1, show me a shortlist (screen, component, source, link, license, new packages) and wait for approval.
- Keep a `COMPONENTS.md` recording the source and license of each one.

## 4. Screens

**Login / register.** Split layout on desktop, single column on mobile. Remove `PixelTrail`. In its place, give a blank sheet where visitors can doodle before signing in, using the same brush code (local only, never sent). On mobile, show the form only. The heading is just "Log in" or "Create account". The Guesser peeks over the form and covers its eyes while the password is hidden. Real labels, show-password toggle, inline errors, loading state, switch between login and register with no layout jump.

**Lobby.** "Join with a code" (letter tiles that accept paste) and "New room" are the two big actions. Room sticker cards show name, code, seats used of 20, AI on/off and a disabled "Full" state. Include loading, empty (the Guesser suggests drawing a cat, a bicycle or a house), disconnected and error states.

**Room.** Full viewport (`100dvh`), no page scroll.
- Slim top bar: back, room name, copy code, people count, AI switch (host can change it; others see it read-only), export PNG, overflow menu (clear all, close room, log out). Clear and close need a confirm dialog.
- Floating tool dock: left side on desktop, bottom on mobile. Brush and eraser; four brush types shown as stroke previews; size slider with a live dot; color swatches, recent colors and a custom picker.
- Cursor ring that matches brush size.
- Shortcuts: `B` brush, `E` eraser, `[` `]` size, `1`–`4` brush type, ignored while typing. Show them in tooltips.
- States: joining, reconnecting, room not found, room full, closed by host.

## 5. Canvas engine (fix before styling the room)

- Today the canvas is sized once on mount and raw screen pixels are sent to other users, so different screen sizes do not line up. Use a fixed logical canvas of 1600×1000. Backing store 3200×2000. Scale the element with CSS to fit, letterboxed, using `ResizeObserver`. Send and draw logical coordinates only.
- Replace mouse and touch handlers with Pointer Events, pointer capture and `touch-action: none`. Ignore secondary pointers. Remove the `document.body.style.overflow` workaround.
- Set `lineCap` and `lineJoin` to `round`. Scale `shadowBlur` to the backing store.
- Spray uses `Math.random`, so each user sees different dots. Use a seeded generator and send `seed` with the stroke.
- `stroke_completed` snapshot: 1600×1000, white background, JPEG 0.85. PNG export also gets a white background.
- On narrow portrait screens, show a dismissible "rotate for more room" hint.
- Split `DrawingApp.jsx` into hooks (room socket, canvas) and small components. Add Vitest tests for coordinate mapping and the seeded spray.
- Also remove the unused ml5 script from `index.html` and set the title to NeuraDraw.

## 6. Skills, by phase

Run `/skills` first. Read each skill's `SKILL.md` before using it. If one is missing, say so and continue. Do not use the `trader-*` skills, `slides`, or the migration skills.

| Phase | Work | Skills |
|---|---|---|
| 0. Map | Trace data flow and the socket contract | `code-architect-explainer` |
| 1. Direction | Sections 3 to 3c override any palette, style or font the skills suggest. Design system and wireframes for all three screens, desktop and mobile | `ui-ux-pro-max` (run its search script with `--design-system -p NeuraDraw --persist`), `brand`, `design`, `frontend-design` |
| 2. Foundation | Tailwind 4 and shadcn setup, tokens as CSS variables, base kit from section 3c | `design-system`, `ui-styling` |
| 3. Canvas | Section 5 | none needed |
| 4. Screens | Room first, then lobby, then login | `ui-styling`, `ui-ux-pro-max`, `frontend-design` |
| 5. Juice | Press states, bounces, dialogs, the Guesser, confetti, sounds | `emil-design-eng`, `animate`, `review-animations` |
| 6. Audit | Accessibility, then a ruthless visual critique; fix what they find | `web-design-guidelines`, `anti-slop-design` |

If subagents are available, use them for independent reviews, not for editing the same files.

## 7. Definition of done

Check by running it, not by reading code.

- `npm run lint`, `npm test` and `npm run build` pass in `Frontend/` (they can pass with no tests, so confirm the new tests actually run).
- With `/browser`, screenshot every screen and state at 1440×900, 390×844 and 844×390. Look at each, list what is weak, fix it, and repeat at least twice.
- **Slop gate:** search `Frontend/src` (including imported components) for `purple`, `violet`, `indigo`, `gradient`, `backdrop-blur`, `transition-all`, `PixelTrail`, sparkle characters and default palette classes, and clear every hit. Then have a fresh subagent that did not build the UI judge the screenshots against sections 3 and 3b, listing each violation by screen. Fix and repeat until it finds none. Show me its last report.
- Two different users (use a private window for the second) in one room at different window sizes: strokes, spray, eraser, clear, late join and AI toggle all match.
- Text contrast is at least 4.5:1, everything works by keyboard with visible focus, touch targets are at least 44px.
- No console errors. Drawing stays smooth at brush size 80 with glow.

Finish with a short report: what changed, screenshots, and anything not verified and why. If the backend or MongoDB cannot run, ask me; do not claim multiplayer works.
