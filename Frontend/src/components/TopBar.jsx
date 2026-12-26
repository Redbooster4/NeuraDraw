import { useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { LogOut, Volume2, VolumeX } from "lucide-react";
import { API_URL } from "@/api";
import { disconnectSocket } from "@/socket";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";

function TopBar({ soundEnabled = false, onToggleSound, showSoundToggle = true }) {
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
    <div className="flex items-center gap-2">
      <ThemeToggle />
      {showSoundToggle && onToggleSound && (
        <Button
          variant="paper"
          size="icon"
          onClick={onToggleSound}
          aria-label={soundEnabled ? "Mute sounds" : "Turn sounds on"}
          aria-pressed={soundEnabled}
          title={soundEnabled ? "Sound on" : "Sound off"}
        >
          {soundEnabled ? (
            <Volume2 className="h-5 w-5" strokeWidth={2.5} />
          ) : (
            <VolumeX className="h-5 w-5 text-ink-muted" strokeWidth={2.5} />
          )}
        </Button>
      )}
      <Button
        variant="paper"
        onClick={handleLogout}
        disabled={isLoggingOut}
      >
        <LogOut className="h-4 w-4" strokeWidth={2.6} />
        <span>{isLoggingOut ? "Logging out…" : "Log out"}</span>
      </Button>
    </div>
  );
}

export default TopBar;
