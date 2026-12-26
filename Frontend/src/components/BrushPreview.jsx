export function BrushPreview({ type, color = "#1B1B1F", className = "h-5 w-9" }) {
  switch (type) {
    case "spray":
      return (
        <svg viewBox="0 0 36 20" className={className} aria-hidden="true" fill={color}>
          <circle cx="5" cy="11" r="1.4" />
          <circle cx="8" cy="7" r="1.1" />
          <circle cx="10" cy="13" r="1.6" />
          <circle cx="13" cy="9" r="1.3" />
          <circle cx="16" cy="12" r="1.7" />
          <circle cx="18" cy="6" r="1.2" />
          <circle cx="21" cy="10" r="1.5" />
          <circle cx="24" cy="13" r="1.3" />
          <circle cx="26" cy="7" r="1.6" />
          <circle cx="29" cy="11" r="1.2" />
          <circle cx="32" cy="9" r="1.4" />
        </svg>
      );
    case "calligraphy":
      return (
        <svg viewBox="0 0 36 20" className={className} aria-hidden="true" fill="none">
          <path
            d="M4 15 C9 15 11 4 17 5 C22 6 24 14 32 7"
            stroke={color}
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            d="M4 15 C9 15 11 4 17 5"
            stroke="#FFFFFF"
            strokeWidth="0.8"
            strokeLinecap="round"
            opacity="0.35"
          />
        </svg>
      );
    case "glow":
      return (
        <svg viewBox="0 0 36 20" className={className} aria-hidden="true" fill="none">
          <path
            d="M5 13 C12 4 24 16 31 7"
            stroke={color}
            strokeWidth="9"
            strokeLinecap="round"
            opacity="0.28"
          />
          <path
            d="M5 13 C12 4 24 16 31 7"
            stroke={color}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </svg>
      );
    case "normal":
    default:
      return (
        <svg viewBox="0 0 36 20" className={className} aria-hidden="true" fill="none">
          <path
            d="M5 13 C11 5 23 15 31 7"
            stroke={color}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}
