import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import {
  ArrowLeft,
  Check,
  Copy,
  Cpu,
  Download,
  Film,
  Gamepad2,
  LogOut,
  MessageSquare,
  Moon,
  MoreHorizontal,
  QrCode,
  Sun,
  Trash2,
  TriangleAlert,
  Users,
  Volume2,
  VolumeX,
  Wand2,
  XCircle,
} from "lucide-react";
import { API_URL } from "@/api";
import { disconnectSocket, getSocket } from "@/socket";
import { useSound } from "@/hooks/useSound";
import { useTheme } from "@/hooks/useTheme";
import DrawingApp from "./DrawingApp";
import { Guesser } from "@/components/Guesser";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ShareDialog } from "@/components/ShareDialog";
import { ReplayDialog } from "@/components/ReplayDialog";
import {
  PartyHud,
  PartyPodiumDialog,
  PartyStartDialog,
  WordPickerDialog,
} from "@/components/PartyOverlay";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogClose, AlertDialogContent } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";

const AI_ENGINE_KEY = "neuradraw:aiEngine";

function RoomPage() {
  const { roomId: routeRoomId = "" } = useParams();
  const roomId = routeRoomId.toUpperCase();
  const navigate = useNavigate();
  const drawingRef = useRef(null);
  const { toast } = useToast();
  const { soundEnabled, toggleSound, playSound } = useSound();
  const { isDark, toggleTheme } = useTheme();

  const [room, setRoom] = useState(null);
  const [memberCount, setMemberCount] = useState(0);
  const [isHost, setIsHost] = useState(false);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [isJoined, setIsJoined] = useState(false);
  const [isAIToggling, setIsAIToggling] = useState(false);
  const [strokes, setStrokes] = useState([]);
  const [party, setParty] = useState(null);
  const [wordChoices, setWordChoices] = useState([]);
  const [secretWord, setSecretWord] = useState("");
  const [aiEngine, setAiEngine] = useState(() => {
    try {
      return localStorage.getItem(AI_ENGINE_KEY) === "local" ? "local" : "server";
    } catch {
      return "server";
    }
  });

  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [replayOpen, setReplayOpen] = useState(false);
  const [partyStartOpen, setPartyStartOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const socket = getSocket();

  const handleRoomState = useCallback((update) => {
    if (update.room) setRoom(update.room);
    if (typeof update.memberCount === "number") setMemberCount(update.memberCount);
    if (typeof update.isHost === "boolean") setIsHost(update.isHost);
    if (update.currentUserId !== undefined) setCurrentUserId(update.currentUserId);
    if (typeof update.aiEnabled === "boolean") setAiEnabled(update.aiEnabled);
    if (typeof update.isJoined === "boolean") setIsJoined(update.isJoined);
    if (typeof update.isAIToggling === "boolean") setIsAIToggling(update.isAIToggling);
    if (Array.isArray(update.strokes)) setStrokes(update.strokes);
    if (update.party !== undefined) setParty(update.party);
    if (Array.isArray(update.wordChoices)) setWordChoices(update.wordChoices);
    if (typeof update.secretWord === "string") setSecretWord(update.secretWord);
    if (update.room) setError("");
  }, []);

  // Auto-open chat drawer when Party Mode starts.
  useEffect(() => {
    if (party?.mode === "party" && party?.phase === "drawing") {
      setChatOpen(true);
    }
  }, [party?.mode, party?.phase]);

  const handleRoomError = useCallback((message) => {
    if (!message || message === "websocket error" || message === "xhr poll error") {
      setError("Could not reach the drawing server. Check your connection or return to the lobby.");
      return;
    }
    setError(message);
  }, []);

  const handleRoomClosed = useCallback(() => {
    navigate("/lobby", { replace: true, state: { notice: "The room was closed by its host." } });
  }, [navigate]);

  const handleAuthExpired = useCallback(() => {
    localStorage.removeItem("token");
    disconnectSocket();
    navigate("/login", { replace: true });
  }, [navigate]);

  const handleLeave = () => {
    playSound("click");
    if (socket.connected) socket.emit("room:leave", { roomId });
    navigate("/lobby");
  };

  const handleConfirmClose = () => {
    setConfirmCloseOpen(false);
    if (!socket.connected) {
      toast({
        title: "Not connected",
        description: "Reconnect to the room before closing it.",
        variant: "error",
      });
      return;
    }
    socket.emit("room:close", { roomId }, (result) => {
      if (result?.error) {
        toast({ title: "Could not close room", description: result.error, variant: "error" });
        return;
      }
      navigate("/lobby", { replace: true, state: { notice: "Room closed." } });
    });
  };

  const handleConfirmClear = () => {
    setConfirmClearOpen(false);
    const ok = drawingRef.current?.clearCanvas();
    if (ok) {
      playSound("click");
      toast({ title: "Canvas cleared for everyone", variant: "paper", duration: 2200 });
    }
  };

  const handleExportPNG = () => {
    const ok = drawingRef.current?.exportPNG();
    if (ok) {
      playSound("click");
      toast({ title: "Saved PNG with white paper", variant: "success", duration: 2200 });
    }
  };

  const handleToggleAiEngine = () => {
    const next = aiEngine === "local" ? "server" : "local";
    setAiEngine(next);
    try {
      localStorage.setItem(AI_ENGINE_KEY, next);
    } catch {
      // Ignore storage error.
    }
    playSound("click");
    toast({
      title: next === "local" ? "AI Engine: Browser Worker" : "AI Engine: Server",
      description:
        next === "local"
          ? "Runs QuickDraw locally in your browser (zero server RAM)."
          : "Uses the backend QuickDraw classifier.",
      variant: "ai",
      duration: 2800,
    });
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomId);
      setCopied(true);
      playSound("click");
      toast({ title: `Copied ${roomId}`, variant: "success", duration: 2000 });
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast({
        title: "Could not copy code",
        description: `Select and copy ${roomId} manually.`,
        variant: "error",
      });
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await axios.post(`${API_URL}/api/auth/logout`, {}, { withCredentials: true });
    } catch (logoutErr) {
      console.error("Backend logout cleanup failed:", logoutErr);
    } finally {
      localStorage.removeItem("token");
      disconnectSocket();
      navigate("/login", { replace: true });
    }
  };

  const activeMembers = memberCount || room?.memberCount || 0;
  const maxMembers = room?.maxMembers || 20;
  const isPartyActive = party?.mode === "party";
  const isDrawer = Boolean(party?.drawerId && party.drawerId === currentUserId);

  return (
    <main className="sky-tabletop flex h-[100dvh] w-full flex-col gap-2 overflow-hidden p-2 sm:p-3">
      {/* Slim Room Top Bar */}
      <header className="flex shrink-0 items-center justify-between gap-2 rounded-[12px] border-[3px] border-frame bg-paper px-2.5 py-1.5 shadow-toy-sm sm:px-3">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            variant="paper"
            size="icon"
            onClick={handleLeave}
            aria-label="Back to lobby"
            title="Back to lobby"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={2.75} />
          </Button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate font-display text-lg font-bold leading-tight text-ink sm:text-xl">
                {error ? "Room unavailable" : room?.name || "Joining room…"}
              </h1>
              {isHost && (
                <Badge variant="sun" className="hidden sm:inline-flex">
                  Host
                </Badge>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyCode}
            aria-label={`Copy room code ${roomId}`}
            title="Copy room code"
            className="hidden xl:inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[10px] border-[2.5px] border-frame bg-paper-warm px-2.5 font-mono text-xs font-bold tracking-wider text-ink hover:bg-sun-wash"
          >
            <span>{roomId}</span>
            {copied ? (
              <Check className="h-3.5 w-3.5 text-leaf-ink" strokeWidth={3} />
            ) : (
              <Copy className="h-3.5 w-3.5 text-ink-muted" strokeWidth={2.5} />
            )}
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Live seat count */}
          <Badge variant="paper" className="tabular-nums">
            <Users className="h-3.5 w-3.5" strokeWidth={2.5} />
            <span>
              {activeMembers}/{maxMembers}
            </span>
          </Badge>

          {/* Party Mode trigger (Host) */}
          {isHost && !isPartyActive && !error && (
            <Button
              variant="sun"
              size="sm"
              disabled={!isJoined}
              onClick={() => setPartyStartOpen(true)}
              className="hidden lg:inline-flex"
            >
              <Gamepad2 className="h-4 w-4" strokeWidth={2.6} />
              <span>Party</span>
            </Button>
          )}

          {/* Share / QR Invite */}
          <Button
            variant="paper"
            size="icon"
            disabled={Boolean(error)}
            onClick={() => setShareOpen(true)}
            aria-label="Invite with QR code"
            title="Invite with QR code"
            className="hidden sm:inline-flex"
          >
            <QrCode className="h-4 w-4" strokeWidth={2.6} />
          </Button>

          {/* Chat & Guesses toggle */}
          <Button
            variant={chatOpen ? "ocean" : "paper"}
            size="icon"
            disabled={!isJoined || Boolean(error)}
            onClick={() => setChatOpen((v) => !v)}
            aria-label={chatOpen ? "Hide chat" : "Open chat"}
            aria-pressed={chatOpen}
            title="Chat & guesses"
          >
            <MessageSquare className="h-4 w-4" strokeWidth={2.6} />
          </Button>

          {/* AI Guesser Switch (host) or read-only status (peer) */}
          {isHost ? (
            <label
              className="hidden sm:inline-flex min-h-[40px] items-center gap-2 rounded-[10px] border-[2.5px] border-frame bg-paper-warm px-2.5"
              title="Toggle AI Guesser for everyone in this room"
            >
              <span className="font-display text-xs font-bold text-ink">AI</span>
              <Switch
                checked={aiEnabled}
                disabled={!isJoined || isAIToggling}
                onCheckedChange={() => {
                  playSound("click");
                  drawingRef.current?.toggleAI();
                }}
                aria-label="Toggle AI Guesser"
              />
            </label>
          ) : (
            <Badge variant={aiEnabled ? "tangerine" : "muted"} className="hidden sm:inline-flex">
              <Wand2 className="h-3.5 w-3.5" strokeWidth={2.5} />
              {aiEnabled ? "AI on" : "AI off"}
            </Badge>
          )}

          {/* Theme Toggle */}
          <ThemeToggle compact className="hidden md:inline-flex" onToggleSound={() => playSound("click")} />

          {/* Export PNG */}
          <Button
            variant="paper"
            size="sm"
            onClick={handleExportPNG}
            disabled={!isJoined}
            aria-label="Save PNG"
            title="Save PNG with white background"
            className="hidden xl:inline-flex"
          >
            <Download className="h-4 w-4" strokeWidth={2.6} />
            <span>Save PNG</span>
          </Button>

          {/* Overflow Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="paper" size="icon" aria-label="More room options" title="More options">
                  <MoreHorizontal className="h-5 w-5" strokeWidth={2.75} />
                </Button>
              }
            />
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setShareOpen(true)} disabled={Boolean(error)}>
                <QrCode className="h-4 w-4" strokeWidth={2.5} />
                <span>Invite / QR code</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleCopyCode}>
                <Copy className="h-4 w-4" strokeWidth={2.5} />
                <span>Copy code ({roomId})</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setReplayOpen(true)} disabled={!isJoined}>
                <Film className="h-4 w-4" strokeWidth={2.5} />
                <span>Timelapse replay</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExportPNG} disabled={!isJoined}>
                <Download className="h-4 w-4" strokeWidth={2.5} />
                <span>Save PNG</span>
              </DropdownMenuItem>
              {isHost && !isPartyActive && (
                <DropdownMenuItem onClick={() => setPartyStartOpen(true)} disabled={!isJoined}>
                  <Gamepad2 className="h-4 w-4" strokeWidth={2.5} />
                  <span>Start Party Mode</span>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleToggleAiEngine}>
                <Cpu className="h-4 w-4" strokeWidth={2.5} />
                <span>AI: {aiEngine === "local" ? "Browser worker" : "Server"}</span>
              </DropdownMenuItem>
              {isHost && (
                <DropdownMenuItem
                  onClick={() => drawingRef.current?.toggleAI()}
                  disabled={!isJoined || isAIToggling}
                  className="sm:hidden"
                >
                  <Wand2 className="h-4 w-4" strokeWidth={2.5} />
                  <span>{aiEnabled ? "Turn AI off" : "Turn AI on"}</span>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={toggleSound}>
                {soundEnabled ? (
                  <Volume2 className="h-4 w-4" strokeWidth={2.5} />
                ) : (
                  <VolumeX className="h-4 w-4" strokeWidth={2.5} />
                )}
                <span>{soundEnabled ? "Sound: on" : "Sound: off"}</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  playSound("click");
                  toggleTheme();
                }}
              >
                {isDark ? (
                  <Sun className="h-4 w-4" strokeWidth={2.5} />
                ) : (
                  <Moon className="h-4 w-4" strokeWidth={2.5} />
                )}
                <span>{isDark ? "Light mode" : "Dark mode"}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                destructive
                disabled={!isJoined}
                onClick={() => setConfirmClearOpen(true)}
              >
                <Trash2 className="h-4 w-4" strokeWidth={2.5} />
                <span>Clear all</span>
              </DropdownMenuItem>
              {isHost && (
                <DropdownMenuItem destructive onClick={() => setConfirmCloseOpen(true)}>
                  <XCircle className="h-4 w-4" strokeWidth={2.5} />
                  <span>Close room</span>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={isLoggingOut} onClick={handleLogout}>
                <LogOut className="h-4 w-4" strokeWidth={2.5} />
                <span>{isLoggingOut ? "Logging out…" : "Log out"}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Party Mode HUD (only visible when Party Mode is active) */}
      {isPartyActive && !error && (
        <PartyHud
          party={party}
          secretWord={secretWord}
          isDrawer={isDrawer}
          isHost={isHost}
          onStopParty={() => drawingRef.current?.stopParty()}
        />
      )}

      {/* Main Room Stage */}
      <section className="relative flex min-h-0 flex-1 items-stretch justify-center overflow-hidden">
        {error ? (
          <div className="flex flex-1 items-center justify-center overflow-y-auto p-2 sm:p-4">
            <div
              role="alert"
              className="flex max-h-full w-full max-w-md flex-col items-center gap-2.5 overflow-y-auto rounded-[14px] border-[3px] border-frame bg-paper p-3.5 text-center shadow-toy-lg sm:gap-4 sm:p-6"
            >
              <Guesser state="unavailable" compact hideBubble />
              <div className="flex flex-col gap-1">
                <h2 className="inline-flex items-center justify-center gap-2 font-display text-xl font-bold text-ink sm:text-2xl">
                  <TriangleAlert className="h-5 w-5 shrink-0 text-tomato-ink sm:h-6 sm:w-6" strokeWidth={2.6} />
                  Can’t open this room
                </h2>
                <p className="text-sm font-bold text-ink-muted">{error}</p>
              </div>
              <Button variant="sun" size="lg" onClick={() => navigate("/lobby")}>
                Back to lobby
              </Button>
            </div>
          </div>
        ) : (
          <DrawingApp
            ref={drawingRef}
            roomId={roomId}
            aiEngine={aiEngine}
            chatOpen={chatOpen}
            onCloseChat={() => setChatOpen(false)}
            onRoomState={handleRoomState}
            onRoomError={handleRoomError}
            onRoomClosed={handleRoomClosed}
            onAuthExpired={handleAuthExpired}
            onPlaySound={playSound}
          />
        )}
      </section>

      {/* Dialogs */}
      <ShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        roomId={roomId}
        roomName={room?.name}
        onCopied={(title) => toast({ title, variant: "success", duration: 2000 })}
      />

      <ReplayDialog open={replayOpen} onOpenChange={setReplayOpen} strokes={strokes} />

      <PartyStartDialog
        open={partyStartOpen}
        onOpenChange={setPartyStartOpen}
        onStart={(opts) => drawingRef.current?.startParty(opts)}
      />

      <WordPickerDialog
        choices={wordChoices}
        onChoose={(word) => drawingRef.current?.chooseWord(word)}
      />

      <PartyPodiumDialog
        party={party}
        isHost={isHost}
        onPlayAgain={() => setPartyStartOpen(true)}
        onBackToFree={() => drawingRef.current?.stopParty()}
        onWatchReplay={() => setReplayOpen(true)}
      />

      {/* Confirm Clear Dialog */}
      <AlertDialog open={confirmClearOpen} onOpenChange={setConfirmClearOpen}>
        <AlertDialogContent
          title="Clear the board?"
          description="This wipes everyone’s drawing in this room right away and cannot be undone."
        >
          <AlertDialogClose render={<Button variant="paper">Cancel</Button>} />
          <Button variant="tomato" onClick={handleConfirmClear}>
            <Trash2 className="h-4 w-4" strokeWidth={2.6} />
            Clear all
          </Button>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm Close Room Dialog (Host Only) */}
      <AlertDialog open={confirmCloseOpen} onOpenChange={setConfirmCloseOpen}>
        <AlertDialogContent
          title="Close this room?"
          description="Everyone in this room will be sent back to the lobby and the board will be deleted."
        >
          <AlertDialogClose render={<Button variant="paper">Cancel</Button>} />
          <Button variant="tomato" onClick={handleConfirmClose}>
            <XCircle className="h-4 w-4" strokeWidth={2.6} />
            Close room
          </Button>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

export default RoomPage;
