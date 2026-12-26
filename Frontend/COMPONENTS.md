# NeuraDraw Frontend Components & Dependencies

All imported components are restyled to the **Scribble Party** design system tokens (`Frontend/src/index.css`) and written in plain JSX.

| Component / Package | Source | License | Used For |
|---|---|---|---|
| `@base-ui/react` (`dialog`, `alert-dialog`, `menu`, `popover`, `slider`, `switch`, `tooltip`) | Base UI (MUI) | MIT | Accessible headless primitives restyled in `src/components/ui/*` |
| `input-otp` | guilhermerodz/input-otp | MIT | 10-tile pasteable hexadecimal room code input in `Lobby.jsx` |
| `class-variance-authority` | joe-bell/cva | Apache-2.0 | Typed button & badge variants |
| `clsx`, `tailwind-merge` | clsx / tailwind-merge | MIT | `cn()` class merge helper |
| `lucide-react` | Lucide | ISC | Unified stroke vector icons across all screens |
| `motion` (`motion/react`) | Motion | MIT | Single general-purpose animation library (springs, layoutId, AnimatePresence, confidence ticker) |
| `canvas-confetti` | catdad/canvas-confetti | ISC | Confetti burst strictly when a new AI label scores >= 80% |
| `@fontsource/fredoka` | Fontsource / Google Fonts | SIL OFL 1.1 | Self-hosted display font (headings, buttons, speech bubble) |
| `@fontsource/nunito` | Fontsource / Google Fonts | SIL OFL 1.1 | Self-hosted UI body & form font |
| `@fontsource/jetbrains-mono` | Fontsource / JetBrains | SIL OFL 1.1 | Self-hosted monospace font (room codes, shortcuts, confidence %) |

## Original Project Components

- `src/components/BrandMark.jsx` — NeuraDraw pencil-nib SVG mark & Fredoka wordmark
- `src/components/Guesser.jsx` — Original animated SVG pencil mascot with 8 states + speech bubble + last 5 guess stickers
- `src/components/ToolDock.jsx` — Desktop left floating dock / mobile bottom dock with popovers, paint pots, recent colors, custom color picker
- `src/components/BrushPreview.jsx` — Inline SVG stroke previews for Marker, Spray, Nib, Glow
- `src/components/DoodlePad.jsx` — Local-only Login scratch pad reusing `useCanvas` & `lib/brushes.js`
- `src/components/TopBar.jsx` — Sound toggle + Log out controls
- `src/components/ui/toast.jsx` — Animated Scribble Party toast queue (`motion/react`)
