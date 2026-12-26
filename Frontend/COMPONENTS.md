# NeuraDraw Frontend Components & Dependencies

All imported components are restyled to the **Scribble Party** Light & Dark design system tokens (`Frontend/src/index.css`) and written in plain JSX.

| Component / Package | Source | License | Used For |
|---|---|---|---|
| `@base-ui/react` (`dialog`, `alert-dialog`, `menu`, `popover`, `slider`, `switch`, `tooltip`) | Base UI (MUI) | MIT | Accessible headless primitives restyled in `src/components/ui/*` |
| `input-otp` | guilhermerodz/input-otp | MIT | 10-tile pasteable hexadecimal room code input in `Lobby.jsx` |
| `class-variance-authority` | joe-bell/cva | Apache-2.0 | Button & badge variants |
| `clsx`, `tailwind-merge` | clsx / tailwind-merge | MIT | `cn()` class merge helper |
| `lucide-react` | Lucide | ISC | Unified stroke vector icons across all screens |
| `motion` (`motion/react`) | Motion | MIT | Single general-purpose animation library (springs, `layoutId`, `AnimatePresence`, confidence ticker) |
| `canvas-confetti` | catdad/canvas-confetti | ISC | Confetti burst strictly when a new AI label scores >= 80% |
| `qrcode` | soldair/node-qrcode | MIT | Real scannable invite QR codes in `ShareDialog.jsx` |
| `@huggingface/transformers` | Hugging Face | Apache-2.0 | Lazy-loaded inside `src/workers/quickdrawWorker.js` for optional client-side AI inference |
| `@fontsource/fredoka` | Fontsource / Google Fonts | SIL OFL 1.1 | Self-hosted display font (headings, buttons, speech bubble) |
| `@fontsource/nunito` | Fontsource / Google Fonts | SIL OFL 1.1 | Self-hosted UI body & form font |
| `@fontsource/jetbrains-mono` | Fontsource / JetBrains | SIL OFL 1.1 | Self-hosted monospace font (room codes, shortcuts, confidence %) |

## Original Project Components

- `src/components/BrandMark.jsx` — NeuraDraw pencil-nib SVG mark & Fredoka wordmark
- `src/components/ThemeToggle.jsx` — Tactile Sun / Moon light & dark mode switch (`localStorage["neuradraw:theme"]`)
- `src/components/Guesser.jsx` — Original animated SVG pencil mascot (8 states, pointer-tailed bubble, Top-3 guess bars, last 5 guess stickers)
- `src/components/ToolDock.jsx` — Desktop artist caddy / mobile compact bottom dock / 2-column short-landscape palette with Undo/Redo, paint pots, recent colors, custom picker
- `src/components/RemoteCursors.jsx` — Deterministic per-user colored angled SVG pen/eraser cursors with active ink dot & drawing ripple
- `src/components/PartyOverlay.jsx` — Party Mode HUD, start dialog, word picker, match podium, and room chat/guesses drawer
- `src/components/ShareDialog.jsx` — Direct invite URL + scannable QR code dialog
- `src/components/ReplayDialog.jsx` — Stroke timelapse replay (`1x / 2x / 4x`, scrub slider, guarded WebM export)
- `src/components/BrushPreview.jsx` — Inline SVG stroke previews for Marker, Spray, Nib, Glow
- `src/components/DoodlePad.jsx` — Local-only Login scratch pad reusing `useCanvas` & `lib/brushes.js`
- `src/components/TopBar.jsx` — Theme toggle, sound toggle, and logout controls
- `src/components/ui/toast.jsx` — Animated Scribble Party toast queue (`motion/react`)
