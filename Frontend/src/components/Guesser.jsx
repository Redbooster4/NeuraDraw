import { useEffect, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from "motion/react";
import confetti from "canvas-confetti";
import { BUBBLE_TRANSITION, SPRING_BOUNCY, SPRING_MASCOT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

const CONFETTI_COLORS = ["#FFD23F", "#FF5A4E", "#3CCB7F", "#FF9F1C", "#1267D6"];
const SPRING_PUPIL = { type: "spring", stiffness: 360, damping: 26 };

function ConfidenceTicker({ value }) {
  const reduced = usePrefersReducedMotion();
  const count = useMotionValue(reduced ? value : 0);
  const rounded = useTransform(count, (latest) => `${Math.round(latest)}%`);

  useEffect(() => {
    if (reduced) {
      count.set(value);
      return undefined;
    }
    const controls = animate(count, value, { duration: 0.48, ease: [0.22, 1, 0.36, 1] });
    return () => controls.stop();
  }, [value, reduced, count]);

  return <motion.span className="font-mono text-xs font-bold tabular-nums">{rounded}</motion.span>;
}

/**
 * Original SVG pencil mascot ("The Guesser") with independently animatable
 * eyes, pupils, eyebrows, blush cheeks, mouth, hands, eraser cap, and body.
 *
 * Supported states:
 * idle | watching | thinking | excited | guessed | asleep | unavailable | shy
 */
export function Guesser({
  state = "idle",
  guess = null,
  topPredictions = [],
  recentGuesses = [],
  celebrationCount = 0,
  message = "",
  compact = false,
  orientation = "vertical",
  className,
  showStickers = false,
  hideBubble = false,
  tiltHint = 0,
  lookAt = null, // { x: -1..1, y: -1..1 }
}) {
  const reduced = usePrefersReducedMotion();
  const [blink, setBlink] = useState(false);

  // Occasional natural blink — restrained so it feels alive without distracting.
  useEffect(() => {
    if (reduced || state === "asleep" || state === "shy") return undefined;
    let timeoutId;
    let innerTimeoutId;
    const scheduleBlink = () => {
      timeoutId = setTimeout(() => {
        setBlink(true);
        innerTimeoutId = setTimeout(() => setBlink(false), 135);
        scheduleBlink();
      }, 3400 + Math.random() * 3200);
    };
    scheduleBlink();
    return () => {
      clearTimeout(timeoutId);
      clearTimeout(innerTimeoutId);
    };
  }, [reduced, state]);

  // Confetti bursts strictly when Room socket increments celebrationCount (new label >= 80%).
  useEffect(() => {
    if (celebrationCount <= 0 || reduced) return;
    try {
      confetti({
        particleCount: 52,
        spread: 72,
        origin: { x: 0.62, y: 0.48 },
        colors: CONFETTI_COLORS,
        ticks: 145,
        gravity: 1.05,
        scalar: 0.92,
        disableForReducedMotion: true,
      });
    } catch {
      // Ignore confetti errors in restricted headless environments.
    }
  }, [celebrationCount, reduced]);

  const eyesClosed = state === "asleep" || blink;
  const eyesHappy = state === "guessed" && guess?.confidence >= 80;
  const handsUp = state === "shy";
  const showBlush = state === "shy" || state === "excited" || eyesHappy;

  const pupilOffsetX =
    state === "thinking"
      ? -3.2
      : state === "watching" && lookAt
        ? lookAt.x * 3.4
        : state === "watching"
          ? -2.2
          : lookAt
            ? lookAt.x * 2.5
            : 0;
  const pupilOffsetY =
    state === "thinking"
      ? -1.6
      : state === "watching" && lookAt
        ? lookAt.y * 2.4
        : lookAt
          ? lookAt.y * 2
          : 0;

  const bodyPose = (() => {
    switch (state) {
      case "asleep":
        return { rotate: -6, y: 4, scale: 0.98 };
      case "watching":
        return { rotate: -4 + tiltHint, y: 0, scale: 1 };
      case "thinking":
        return { rotate: 6 + tiltHint, y: -3, scale: 1.02 };
      case "excited":
        return { rotate: -3 + tiltHint, y: -6, scale: 1.06 };
      case "guessed":
        return {
          rotate: guess?.confidence >= 80 ? 2 : 0,
          y: guess?.confidence >= 80 ? -7 : -2,
          scale: guess?.confidence >= 80 ? 1.06 : 1.02,
        };
      case "unavailable":
        return { rotate: -3 + tiltHint, y: 2, scale: 0.98 };
      case "shy":
        return { rotate: tiltHint, y: 2, scale: 1 };
      case "idle":
      default:
        return { rotate: tiltHint, y: 0, scale: 1 };
    }
  })();

  const isHorizontal = orientation === "horizontal";

  const bubbleContent = (() => {
    if (message) {
      return <span className="font-display text-sm font-semibold leading-snug">{message}</span>;
    }
    switch (state) {
      case "asleep":
        return <span className="font-display text-sm font-semibold">Zzz… AI is off</span>;
      case "thinking":
        return (
          <span className="inline-flex items-center gap-2 font-display text-sm font-semibold">
            Hmm… looking
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              <span className="nd-thinking-dot h-1.5 w-1.5 rounded-full bg-on-accent" />
              <span className="nd-thinking-dot h-1.5 w-1.5 rounded-full bg-on-accent" />
              <span className="nd-thinking-dot h-1.5 w-1.5 rounded-full bg-on-accent" />
            </span>
          </span>
        );
      case "guessed": {
        if (!guess) return null;
        const pct = Math.max(0, Math.min(100, guess.confidence));
        const highConf = pct >= 80;
        return (
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-1 font-display text-sm font-bold leading-tight">
              <span>Is it a</span>
              <span className="inline-flex items-center rounded-[6px] border-2 border-[#1B1B1F] bg-sun px-1.5 py-0.5 text-on-accent leading-none">
                {guess.label}
              </span>
              <span className="-ml-0.5">?</span>
            </div>
            <div className="flex items-center gap-2">
              <div
                aria-hidden="true"
                className="h-2.5 flex-1 overflow-hidden rounded-full border-2 border-[#1B1B1F] bg-canvas-paper"
              >
                <motion.div
                  initial={reduced ? { scaleX: pct / 100 } : { scaleX: 0 }}
                  animate={{ scaleX: pct / 100 }}
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  className={cn(
                    "h-full origin-left rounded-full",
                    highConf ? "bg-ocean" : "bg-tangerine"
                  )}
                />
              </div>
              <ConfidenceTicker value={pct} />
            </div>
            {topPredictions.length > 1 && !compact && (
              <div className="mt-0.5 flex flex-col gap-1 border-t-2 border-[#1B1B1F]/15 pt-1.5">
                {topPredictions.slice(1, 3).map((alt, i) => (
                  <div key={alt.rawLabel} className="flex items-center gap-1.5 text-[11px] font-bold">
                    <span className="max-w-[82px] truncate font-display leading-none opacity-85">
                      #{i + 2} {alt.label}
                    </span>
                    <div
                      aria-hidden="true"
                      className="h-1.5 flex-1 overflow-hidden rounded-full border border-[#1B1B1F]/40 bg-canvas-paper/90"
                    >
                      <motion.div
                        initial={reduced ? { scaleX: alt.confidence / 100 } : { scaleX: 0 }}
                        animate={{ scaleX: alt.confidence / 100 }}
                        transition={{ duration: 0.4, delay: i * 0.06 }}
                        className={cn(
                          "h-full origin-left rounded-full",
                          highConf ? "bg-[#1B1B1F]/70" : "bg-ocean"
                        )}
                      />
                    </div>
                    <span className="font-mono text-[10px] tabular-nums opacity-85">
                      {alt.confidence}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }
      case "unavailable":
        return <span className="font-display text-sm font-semibold">Can’t see that one yet</span>;
      case "watching":
        return <span className="font-display text-sm font-semibold">Draw something!</span>;
      default:
        return null;
    }
  })();

  const bubbleStyle =
    state === "guessed" && guess?.confidence >= 80
      ? "bg-leaf text-on-accent"
      : state === "thinking"
        ? "bg-tangerine text-on-accent"
        : state === "unavailable"
          ? "bg-tomato-wash text-ink"
          : state === "asleep"
            ? "bg-paper-edge text-ink"
            : "bg-paper text-ink";

  const bubbleTailBg =
    state === "guessed" && guess?.confidence >= 80
      ? "bg-leaf"
      : state === "thinking"
        ? "bg-tangerine"
        : state === "unavailable"
          ? "bg-tomato-wash"
          : state === "asleep"
            ? "bg-paper-edge"
            : "bg-paper";

  return (
    <div
      className={cn(
        "flex items-center gap-2.5",
        isHorizontal ? "flex-row" : "flex-col",
        className
      )}
    >
      <div
        className={cn(
          "flex items-center gap-3",
          isHorizontal ? "flex-row" : "flex-col"
        )}
      >
        {/* Original Handcrafted Pencil Character SVG */}
        <motion.div
          animate={reduced ? undefined : bodyPose}
          transition={SPRING_MASCOT}
          className={cn(
            "relative shrink-0 origin-bottom",
            compact ? "h-[68px] w-[68px]" : "h-[108px] w-[108px]"
          )}
          aria-hidden="true"
        >
          <svg viewBox="0 0 120 120" className="h-full w-full overflow-visible" fill="none">
            {/* Grounded tabletop contact shadow */}
            <ellipse cx="60" cy="112" rx="28" ry="5.5" fill="#1B1B1F" opacity="0.16" />

            {/* Eraser Cap */}
            <rect
              x="36"
              y="10"
              width="48"
              height="20"
              rx="10"
              fill="#FF5A4E"
              stroke="#1B1B1F"
              strokeWidth="4"
            />
            {/* Flat eraser shine crescent */}
            <path
              d="M44 16 Q49 13 56 14"
              stroke="#FFE7E4"
              strokeWidth="3"
              strokeLinecap="round"
            />

            {/* Metal Ferrule */}
            <rect
              x="36"
              y="24"
              width="48"
              height="11"
              fill="#EAE7DF"
              stroke="#1B1B1F"
              strokeWidth="4"
            />
            <line x1="36" y1="28" x2="84" y2="28" stroke="#1B1B1F" strokeWidth="2.2" />
            <line x1="36" y1="31.5" x2="84" y2="31.5" stroke="#1B1B1F" strokeWidth="1.6" />

            {/* Chunky Pencil Body */}
            <rect
              x="36"
              y="35"
              width="48"
              height="51"
              fill="#FFD23F"
              stroke="#1B1B1F"
              strokeWidth="4"
            />
            {/* Flat side facets for handcrafted hexagonal pencil feel */}
            <rect x="40" y="37" width="8" height="47" fill="#FFF6CC" opacity="0.72" />
            <rect x="73" y="37" width="9" height="47" fill="#F2BE1A" opacity="0.55" />

            {/* Sharpened Wood Cone & Graphite Tip */}
            <path
              d="M36 86 L60 112 L84 86 Z"
              fill="#F5D3A1"
              stroke="#1B1B1F"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path d="M40 86 L60 108 L49 86 Z" fill="#FFF0D9" opacity="0.7" />
            <path d="M52 103 L60 112 L68 103 Z" fill="#1B1B1F" />
            <path d="M56 105 L59 109 L58 105 Z" fill="#FFFFFF" opacity="0.35" />

            {/* Blush Cheeks */}
            <motion.g
              initial={false}
              animate={{ opacity: showBlush ? 0.85 : 0 }}
              transition={{ duration: 0.2 }}
            >
              <ellipse cx="43.5" cy="69" rx="4.5" ry="2.8" fill="#FF5A4E" />
              <ellipse cx="76.5" cy="69" rx="4.5" ry="2.8" fill="#FF5A4E" />
            </motion.g>

            {/* Eyebrows */}
            <motion.g
              animate={
                reduced
                  ? undefined
                  : {
                      y:
                        state === "thinking"
                          ? -3
                          : state === "excited" || state === "guessed"
                            ? -4
                            : state === "asleep"
                              ? 2
                              : 0,
                    }
              }
              transition={SPRING_BOUNCY}
            >
              <path
                d={state === "thinking" ? "M43 48 L54 44.5" : state === "unavailable" ? "M43 45 L54 48" : "M44 47 Q49 43.5 54 47"}
                stroke="#1B1B1F"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <path
                d={state === "thinking" ? "M66 44.5 L77 48" : state === "unavailable" ? "M66 48 L77 45" : "M66 47 Q71 43.5 76 47"}
                stroke="#1B1B1F"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            </motion.g>

            {/* Eyes */}
            {eyesClosed ? (
              <>
                <path d="M44 58 Q49 63 54 58" stroke="#1B1B1F" strokeWidth="3.6" strokeLinecap="round" />
                <path d="M66 58 Q71 63 76 58" stroke="#1B1B1F" strokeWidth="3.6" strokeLinecap="round" />
              </>
            ) : eyesHappy ? (
              <>
                <path d="M44 60 Q49 51.5 54 60" stroke="#1B1B1F" strokeWidth="3.9" strokeLinecap="round" />
                <path d="M66 60 Q71 51.5 76 60" stroke="#1B1B1F" strokeWidth="3.9" strokeLinecap="round" />
              </>
            ) : (
              <>
                <circle cx="49" cy="58" r="7.6" fill="#FFFFFF" stroke="#1B1B1F" strokeWidth="3" />
                <circle cx="71" cy="58" r="7.6" fill="#FFFFFF" stroke="#1B1B1F" strokeWidth="3" />
                <motion.circle
                  animate={reduced ? undefined : { cx: 49 + pupilOffsetX, cy: 58 + pupilOffsetY }}
                  transition={SPRING_PUPIL}
                  cx="49"
                  cy="58"
                  r="3.3"
                  fill="#1B1B1F"
                />
                <motion.circle
                  animate={reduced ? undefined : { cx: 71 + pupilOffsetX, cy: 58 + pupilOffsetY }}
                  transition={SPRING_PUPIL}
                  cx="71"
                  cy="58"
                  r="3.3"
                  fill="#1B1B1F"
                />
                <circle cx="51" cy="55.8" r="1.3" fill="#FFFFFF" />
                <circle cx="73" cy="55.8" r="1.3" fill="#FFFFFF" />
              </>
            )}

            {/* Mouth */}
            {state === "asleep" && <circle cx="60" cy="73.5" r="3" fill="#1B1B1F" />}
            {state === "thinking" && (
              <path d="M54 74.5 Q60 71 66 74.5" stroke="#1B1B1F" strokeWidth="3" strokeLinecap="round" />
            )}
            {(state === "idle" || state === "watching") && (
              <path d="M52.5 72.5 Q60 78 67.5 72.5" stroke="#1B1B1F" strokeWidth="3" strokeLinecap="round" />
            )}
            {(state === "excited" || state === "guessed") && (
              <path
                d="M50.5 70 Q60 84 69.5 70 Z"
                fill="#FF5A4E"
                stroke="#1B1B1F"
                strokeWidth="3"
                strokeLinejoin="round"
              />
            )}
            {state === "unavailable" && (
              <path d="M54 75.5 L66 72" stroke="#1B1B1F" strokeWidth="3" strokeLinecap="round" />
            )}
            {state === "shy" && (
              <path d="M56 75 Q60 77.5 64 75" stroke="#1B1B1F" strokeWidth="3" strokeLinecap="round" />
            )}

            {/* Hands — pure x/y slide squarely over eyes when password is hidden */}
            <motion.g
              initial={false}
              animate={handsUp ? { x: 14, y: -15 } : { x: 0, y: 0 }}
              transition={SPRING_MASCOT}
            >
              <rect
                x="23"
                y="65"
                width="20"
                height="16"
                rx="8"
                fill="#FFFFFF"
                stroke="#1B1B1F"
                strokeWidth="3.5"
              />
            </motion.g>
            <motion.g
              initial={false}
              animate={handsUp ? { x: -14, y: -15 } : { x: 0, y: 0 }}
              transition={SPRING_MASCOT}
            >
              <rect
                x="77"
                y="65"
                width="20"
                height="16"
                rx="8"
                fill="#FFFFFF"
                stroke="#1B1B1F"
                strokeWidth="3.5"
              />
            </motion.g>

            {/* Asleep Zzz vector letters */}
            {state === "asleep" && (
              <g fill="var(--nd-ink)" fontFamily="Fredoka, sans-serif" fontWeight="700">
                <text x="86" y="34" fontSize="14">z</text>
                <text x="95" y="23" fontSize="17">Z</text>
              </g>
            )}
          </svg>
        </motion.div>

        {/* Speech Bubble with ink-outlined pointer tail */}
        <AnimatePresence mode="wait">
          {!hideBubble && bubbleContent && (
            <motion.div
              key={`${state}-${guess?.id || message || "static"}`}
              initial={BUBBLE_TRANSITION.initial}
              animate={BUBBLE_TRANSITION.animate}
              exit={BUBBLE_TRANSITION.exit}
              className={cn(
                "relative min-w-[140px] max-w-[230px] rounded-[12px] border-[3px] border-frame px-3.5 py-2.5 shadow-toy-sm",
                bubbleStyle
              )}
              role="status"
              aria-live="polite"
            >
              {/* Speech bubble pointer tail */}
              {isHorizontal ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute -left-[9px] top-1/2 h-3.5 w-3.5 -translate-y-1/2 rotate-45 border-b-[3px] border-l-[3px] border-frame",
                    bubbleTailBg
                  )}
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute -top-[9px] left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-l-[3px] border-t-[3px] border-frame",
                    bubbleTailBg
                  )}
                />
              )}
              <div className="relative z-10">{bubbleContent}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Last 5 valid guesses as vinyl stickers */}
      {showStickers && recentGuesses.length > 0 && (
        <div
          aria-label="Recent AI guesses"
          className={cn(
            "flex flex-wrap justify-center gap-1.5",
            isHorizontal ? "max-w-full justify-start" : "mt-1 max-w-[216px]"
          )}
        >
          <AnimatePresence initial={false}>
            {recentGuesses.map((item, idx) => (
              <motion.span
                key={item.rawLabel}
                layout
                initial={{ opacity: 0, scale: 0.72, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0, rotate: idx % 2 === 0 ? -2.2 : 2 }}
                whileHover={reduced ? undefined : { rotate: 0, scale: 1.07, y: -2 }}
                exit={{ opacity: 0, scale: 0.7 }}
                transition={SPRING_BOUNCY}
                className={cn(
                  "inline-flex cursor-default items-center gap-1.5 rounded-[8px] border-[2.5px] border-frame px-2 py-1 text-xs font-bold leading-none shadow-toy-xs",
                  item.confidence >= 80 ? "bg-sun text-on-accent" : "bg-paper text-ink"
                )}
              >
                <span className="max-w-[100px] truncate font-display">{item.label}</span>
                <span className="font-mono text-[11px] tabular-nums">{item.confidence}%</span>
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
