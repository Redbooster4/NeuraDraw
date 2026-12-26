import { cn } from "@/lib/utils";

export function BrandMark({ className, compact = false }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <span
        aria-hidden="true"
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border-[3px] border-frame bg-sun shadow-toy-xs"
      >
        <svg viewBox="0 0 32 32" className="h-6 w-6" fill="none">
          <path
            d="M7 22.5L21.5 8l4 4L11 26.5 5.5 28 7 22.5z"
            fill="#FFFFFF"
            stroke="#1B1B1F"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M18.5 11l4 4" stroke="#1B1B1F" strokeWidth="2.5" strokeLinecap="round" />
          <path
            d="M5.5 28l4.5-1.5"
            stroke="#FF5A4E"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="24" cy="23" r="3.5" fill="#1267D6" stroke="#1B1B1F" strokeWidth="2" />
        </svg>
      </span>
      {!compact && (
        <span className="font-display text-2xl font-bold leading-none tracking-tight text-ink">
          NeuraDraw
        </span>
      )}
    </span>
  );
}
