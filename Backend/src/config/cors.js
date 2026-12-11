const LOCAL_ORIGIN_PATTERN =
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

function getAllowedOrigins() {
  const envOrigins = (process.env.FRONTEND_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  return new Set([
    "http://localhost:5000",
    "http://localhost:5173",
    "http://localhost:3001",
    ...envOrigins,
  ]);
}

function isOriginAllowed(origin) {
  if (!origin) return true;
  const normalized = origin.replace(/\/+$/, "");
  if (getAllowedOrigins().has(normalized)) return true;
  if (process.env.NODE_ENV !== "production" && LOCAL_ORIGIN_PATTERN.test(normalized)) {
    return true;
  }
  return false;
}

function corsOrigin(origin, callback) {
  return callback(null, isOriginAllowed(origin));
}

module.exports = {
  corsOrigin,
  isOriginAllowed,
};
