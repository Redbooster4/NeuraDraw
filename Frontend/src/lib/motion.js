// Centralized Scribble Party motion tokens for motion/react.
export const EASE_OUT_SNAP = [0.22, 1, 0.36, 1];
export const EASE_POP = [0.34, 1.56, 0.64, 1];

export const SPRING_TACTILE = {
  type: "spring",
  stiffness: 520,
  damping: 30,
  mass: 0.7,
};

export const SPRING_BOUNCY = {
  type: "spring",
  stiffness: 420,
  damping: 22,
  mass: 0.85,
};

export const SPRING_MASCOT = {
  type: "spring",
  stiffness: 340,
  damping: 24,
  mass: 0.9,
};

export const SPRING_PANEL = {
  type: "spring",
  stiffness: 380,
  damping: 30,
  mass: 0.9,
};

export const STAGGER_FAST = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.055,
      delayChildren: 0.04,
    },
  },
};

export const ENTRANCE_UP = {
  hidden: { opacity: 0, y: 18, scale: 0.97 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: SPRING_PANEL,
  },
};

export const STICKER_ENTER = {
  initial: { opacity: 0, y: 20, scale: 0.94 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: SPRING_BOUNCY,
  },
  exit: {
    opacity: 0,
    scale: 0.88,
    y: -8,
    transition: { duration: 0.16, ease: EASE_OUT_SNAP },
  },
};

export const BUBBLE_TRANSITION = {
  initial: { opacity: 0, y: 10, scale: 0.88 },
  animate: { opacity: 1, y: 0, scale: 1, transition: SPRING_BOUNCY },
  exit: { opacity: 0, y: -6, scale: 0.92, transition: { duration: 0.14 } },
};
