import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Info, TriangleAlert, X } from "lucide-react";
import { SPRING_BOUNCY } from "@/lib/motion";
import { cn } from "@/lib/utils";

const ToastContext = createContext({ toast: () => {} });

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const timersRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    ({ title, description, variant = "paper", duration = 3200 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev.slice(-2), { id, title, description, variant }]);
      const timer = setTimeout(() => dismiss(id), duration);
      timersRef.current.set(id, timer);
      return id;
    },
    [dismiss]
  );

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-4 left-1/2 z-[120] flex w-[min(92vw,380px)] -translate-x-1/2 flex-col gap-2"
      >
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 20, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.9 }}
              transition={SPRING_BOUNCY}
              className={cn(
                "pointer-events-auto flex items-start gap-3 rounded-[12px] border-[3px] border-frame px-4 py-3 shadow-toy-md",
                item.variant === "success" && "bg-leaf text-on-accent",
                item.variant === "error" && "bg-tomato text-on-accent",
                item.variant === "ai" && "bg-tangerine text-on-accent",
                item.variant === "paper" && "bg-paper text-ink"
              )}
              role={item.variant === "error" ? "alert" : "status"}
            >
              <span className="mt-0.5 shrink-0">
                {item.variant === "success" && <Check className="h-5 w-5" strokeWidth={3} />}
                {item.variant === "error" && <TriangleAlert className="h-5 w-5" strokeWidth={2.75} />}
                {(item.variant === "ai" || item.variant === "paper") && (
                  <Info className="h-5 w-5" strokeWidth={2.75} />
                )}
              </span>
              <div className="min-w-0 flex-1">
                {item.title && <p className="font-display text-base font-bold leading-snug">{item.title}</p>}
                {item.description && (
                  <p className="mt-0.5 text-sm font-bold leading-snug">{item.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border-2 border-frame bg-paper text-ink hover:bg-paper-warm"
              >
                <X className="h-4 w-4" strokeWidth={2.75} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  return useContext(ToastContext);
}
