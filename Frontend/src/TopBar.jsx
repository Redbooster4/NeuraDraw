import { useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { API_URL } from "./api";
import { disconnectSocket } from "./socket";

function TopBar() {
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await axios.post(`${API_URL}/api/auth/logout`, {}, { withCredentials: true });
    } catch (error) {
      console.error("Backend logout cleanup failed:", error);
    } finally {
      localStorage.removeItem("token");
      disconnectSocket();
      navigate("/login", { replace: true });
    }
  };

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={isLoggingOut}
      className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white transition hover:bg-red-700 disabled:cursor-wait disabled:opacity-60"
    >
      {isLoggingOut ? "Logging out…" : "Logout"}
    </button>
  );
}

export default TopBar;
