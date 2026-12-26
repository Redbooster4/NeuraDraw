import { motion } from "motion/react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import { SPRING_BOUNCY } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * Chunky tactile Sun / Moon tabletop switch for Scribble Party.
 * Switches smoothly between daytime Sky and Midnight Drafting Desk.
 */
export function ThemeToggle({ className, compact = false, onToggleSound }) {
  const { isDark, toggleTheme } = useTheme();

  const handleClick = () => {
    onToggleSound?.();
    toggleTheme();
  };

  if (compact) {
    return (
      <motion.button
        type="button"
        onClick={handleClick}
        whileTap={{ scale: 0.9 }}
        transition={SPRING_BOUNCY}
        aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        aria-pressed={isDark}
        title={isDark ? "Light mode" : "Dark mode"}
        className={cn(
          "inline-flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[12px] border-[3px] border-frame bg-paper text-ink shadow-toy-sm toy-pressable",
          isDark && "bg-paper-warm text-sun",
          className
        )}
      >
        <motion.span
          key={isDark ? "moon-icon" : "sun-icon"}
          initial={{ rotate: -45, scale: 0.6, opacity: 0 }}
          animate={{ rotate: 0, scale: 1, opacity: 1 }}
          transition={SPRING_BOUNCY}
          className="flex items-center justify-center"
        >
          {isDark ? (
            <Moon className="h-5 w-5" strokeWidth={2.5} />
          ) : (
            <Sun className="h-5 w-5" strokeWidth={2.6} />
          )}
        </motion.span>
      </motion.button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={cn(
        "relative inline-flex h-[44px] w-[82px] shrink-0 cursor-pointer items-center rounded-full border-[3px] border-frame p-1 shadow-toy-sm toy-pressable",
        isDark ? "bg-sky-deep" : "bg-sun-wash",
        className
      )}
    >
      {/* Background track icons (subtle static anchors) */}
      <span
        aria-hidden="true"
        className="pointer-events-none flex w-full items-center justify-between px-1.5"
      >
        <Sun
          className={cn(
            "h-4 w-4 transition-opacity duration-200",
            isDark ? "text-ink/50 opacity-85" : "opacity-0"
          )}
          strokeWidth={2.6}
        />
        <Moon
          className={cn(
            "h-4 w-4 transition-opacity duration-200",
            isDark ? "opacity-0" : "text-ink-muted opacity-70"
          )}
          strokeWidth={2.6}
        />
      </span>

      {/* Spring-driven sliding toy thumb */}
      <motion.span
        layout
        initial={false}
        animate={{ x: isDark ? 36 : 0 }}
        transition={SPRING_BOUNCY}
        className={cn(
          "absolute left-1 top-1 flex h-[30px] w-[32px] items-center justify-center rounded-full border-[2.5px] border-frame shadow-toy-xs",
          isDark ? "bg-paper text-sun" : "bg-sun text-on-accent"
        )}
      >
        <motion.span
          key={isDark ? "dark" : "light"}
          initial={{ rotate: isDark ? -60 : 60, scale: 0.65 }}
          animate={{ rotate: 0, scale: 1 }}
          transition={SPRING_BOUNCY}
          className="flex items-center justify-center"
        >
          {isDark ? (
            <Moon className="h-4 w-4 fill-sun" strokeWidth={2.4} />
          ) : (
            <Sun className="h-4 w-4 fill-on-accent/15" strokeWidth={2.6} />
          )}
        </motion.span>
      </motion.span>
    </button>
  );
}
