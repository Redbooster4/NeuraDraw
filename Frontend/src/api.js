function resolveFallbackApiUrl() {
  if (typeof window === "undefined" || !window.location?.hostname) {
    return "http://localhost:3000";
  }

  const { protocol, hostname, port, origin } = window.location;
  if (import.meta.env.PROD && (!port || port === "80" || port === "443")) {
    return origin;
  }

  return `${protocol}//${hostname}:3000`;
}

export const API_URL = (import.meta.env.VITE_API_URL || resolveFallbackApiUrl()).replace(/\/+$/, "");
