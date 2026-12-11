import axios from "axios";
import { io } from "socket.io-client";
import { API_URL } from "./api";

let socket;
let refreshPromise = null;

export function getSocket() {
  const token = localStorage.getItem("token");
  if (!socket) {
    socket = io(API_URL, {
      autoConnect: false,
      auth: { token },
      transports: ["websocket", "polling"],
      withCredentials: true,
    });
  } else {
    socket.auth = { token };
  }
  return socket;
}

export function isSocketAuthError(message) {
  return (
    typeof message === "string" &&
    (message.includes("Authentication required") ||
      message.includes("authentication token"))
  );
}

export async function refreshSocketAuth() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = axios
    .post(`${API_URL}/api/auth/getToken`, {}, { withCredentials: true })
    .then((resp) => {
      const nextToken = resp.data?.accessToken;
      if (!nextToken) return false;
      localStorage.setItem("token", nextToken);
      if (socket) socket.auth = { token: nextToken };
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

export function disconnectSocket() {
  if (!socket) return;
  socket.disconnect();
  socket = undefined;
}
