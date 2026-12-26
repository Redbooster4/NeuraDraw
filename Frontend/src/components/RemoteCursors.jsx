import { AnimatePresence, motion } from "motion/react";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "@/lib/canvasMath";

// Curated distinct Scribble Party pen colors assigned deterministically per user
// so two players drawing with black ink still look unmistakably different.
const USER_CURSOR_PALETTE = [
  { fill: "#FF5A4E", text: "#1B1B1F" }, // Tomato
  { fill: "#1267D6", text: "#FFFFFF" }, // Ocean
  { fill: "#3CCB7F", text: "#1B1B1F" }, // Leaf
  { fill: "#FF9F1C", text: "#1B1B1F" }, // Tangerine
  { fill: "#FFD23F", text: "#1B1B1F" }, // Sun
  { fill: "#D9468F", text: "#FFFFFF" }, // Berry
  { fill: "#0EA5A4", text: "#1B1B1F" }, // Teal
  { fill: "#7C4A2D", text: "#FFFFFF" }, // Cocoa
];

function getUserCursorTheme(userId = "", fallbackName = "") {
  const key = String(userId || fallbackName || "guest");
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return USER_CURSOR_PALETTE[hash % USER_CURSOR_PALETTE.length];
}

function PenCursorSvg({ color, isEraser, isDrawing }) {
  if (isEraser) {
    return (
      <svg
        viewBox="0 0 32 32"
        className="h-7 w-7 -translate-x-[3px] -translate-y-[26px] drop-shadow-[2px_2px_0px_rgba(27,27,31,0.55)]"
        fill="none"
      >
        <path
          d="M5 23L17 11l8 8-9 9H9l-4-5z"
          fill="#FFFFFF"
          stroke="#1B1B1F"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M17 11l5-5a2.8 2.8 0 014 0l4 4a2.8 2.8 0 010 4l-5 5-8-8z"
          fill={color}
          stroke="#1B1B1F"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <circle cx="4" cy="27" r={isDrawing ? 3 : 2} fill="#1B1B1F" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 32 32"
      className="h-8 w-8 -translate-x-[3px] -translate-y-[29px] drop-shadow-[2px_2px_0px_rgba(27,27,31,0.55)]"
      fill="none"
    >
      {/* Angled physical pen body anchored so tip lands at (3, 29) */}
      <path
        d="M6.5 19.5L21 5l6 6-14.5 14.5-8.5 3 2.5-9z"
        fill={color}
        stroke="#1B1B1F"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* Flat specular highlight stripe along barrel */}
      <path d="M9.5 18.5L21 7l1.8 1.8L11.3 20.3l-1.8-1.8z" fill="#FFFFFF" opacity="0.38" />
      {/* Metal ferrule / cap end */}
      <path
        d="M19.5 6.5l4-4a2.5 2.5 0 013.5 0l2.5 2.5a2.5 2.5 0 010 3.5l-4 4-6-6z"
        fill="#EAE7DF"
        stroke="#1B1B1F"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Wooden cone & crisp ink nib tip */}
      <path
        d="M6.5 19.5l6 6-8.5 3 2.5-9z"
        fill="#F5D3A1"
        stroke="#1B1B1F"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M4 28.5l1.4-4.2 2.8 2.8-4.2 1.4z" fill="#1B1B1F" />
    </svg>
  );
}

/**
 * Non-interactive overlay rendering each peer's custom colored angled pen/eraser
 * cursor anchored precisely to their logical 1600x1000 pointer coordinate.
 */
export function RemoteCursors({ cursors = [] }) {
  if (!cursors.length) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <AnimatePresence>
        {cursors.map((cursor) => {
          const leftPct = (cursor.x / LOGICAL_WIDTH) * 100;
          const topPct = (cursor.y / LOGICAL_HEIGHT) * 100;
          const theme = getUserCursorTheme(cursor.userId, cursor.username);
          const inkDotColor = cursor.color || theme.fill;

          return (
            <motion.div
              key={cursor.socketId}
              initial={{ opacity: 0, scale: 0.65 }}
              animate={{
                opacity: 1,
                scale: 1,
                left: `${leftPct}%`,
                top: `${topPct}%`,
              }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{
                left: { duration: 0.06, ease: "linear" },
                top: { duration: 0.06, ease: "linear" },
                opacity: { duration: 0.14 },
                scale: { duration: 0.14 },
              }}
              className="absolute left-0 top-0"
            >
              {/* Subtle pulsing ink ring at exact tip when peer is actively drawing */}
              {cursor.isDrawing && (
                <span
                  className="pointer-events-none absolute -left-2.5 -top-2.5 h-5 w-5 animate-ping rounded-full opacity-55"
                  style={{ backgroundColor: cursor.isEraser ? "#1B1B1F" : inkDotColor }}
                />
              )}

              {/* Angled pen / eraser icon pointing straight to pointer coordinate */}
              <motion.div
                animate={{
                  rotate: cursor.isDrawing ? -10 : 0,
                  scale: cursor.isDrawing ? 1.06 : 1,
                }}
                transition={{ type: "spring", stiffness: 460, damping: 28 }}
                className="origin-bottom-left"
              >
                <PenCursorSvg
                  color={theme.fill}
                  isEraser={cursor.isEraser}
                  isDrawing={cursor.isDrawing}
                />
              </motion.div>

              {/* Crisp floating name pill in user's signature color */}
              <span
                className="absolute left-[18px] top-[-6px] inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] border-2 border-[#1B1B1F] px-2 py-0.5 font-display text-[11px] font-bold leading-none shadow-toy-xs"
                style={{
                  backgroundColor: theme.fill,
                  color: theme.text,
                }}
              >
                <span className="max-w-[96px] truncate">{cursor.username}</span>
                {!cursor.isEraser && (
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-[#1B1B1F]"
                    style={{ backgroundColor: inkDotColor }}
                  />
                )}
              </span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
