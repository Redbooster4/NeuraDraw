import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { OTPInput, REGEXP_ONLY_DIGITS_AND_CHARS } from "input-otp";
import {
  CheckCircle2,
  LoaderCircle,
  Plus,
  RefreshCw,
  TriangleAlert,
  Users,
  Wand2,
} from "lucide-react";
import { disconnectSocket, getSocket, isSocketAuthError, refreshSocketAuth } from "@/socket";
import { ROOM_CODE_LENGTH, isValidRoomCode, normalizeRoomCode } from "@/lib/canvasMath";
import { ENTRANCE_UP, SPRING_BOUNCY, STAGGER_FAST } from "@/lib/motion";
import { useSound } from "@/hooks/useSound";
import { BrandMark } from "@/components/BrandMark";
import TopBar from "@/components/TopBar";
import { Guesser } from "@/components/Guesser";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const STICKER_TILTS = [-1.4, 1.1, -0.7, 1.3, -1.0, 0.8];

function RoomCodeTiles({ value, onChange, disabled }) {
  const handleValueChange = (raw) => {
    onChange(normalizeRoomCode(raw));
  };

  return (
    <OTPInput
      id="room-code-input"
      value={value}
      onChange={handleValueChange}
      maxLength={ROOM_CODE_LENGTH}
      pattern={REGEXP_ONLY_DIGITS_AND_CHARS}
      disabled={disabled}
      inputMode="text"
      autoComplete="off"
      pasteTransformer={(pasted) => normalizeRoomCode(pasted)}
      aria-label="Ten-character hexadecimal room code"
      containerClassName="group w-full"
      render={({ slots }) => (
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-10 sm:gap-1.5">
          {slots.map((slot, idx) => (
            <div
              key={idx}
              className={cn(
                "relative flex h-[48px] w-full items-center justify-center rounded-[10px] border-[3px] border-frame bg-paper font-mono text-lg font-bold uppercase text-ink shadow-toy-xs transition-transform duration-100",
                slot.isActive && "z-10 -translate-y-0.5 border-ocean-ink ring-2 ring-ocean-ink ring-offset-2 ring-offset-paper",
                slot.char && "bg-sun-wash",
                disabled && "bg-paper-edge/60 text-ink-muted"
              )}
            >
              {slot.char ?? ""}
              {slot.hasFakeCaret && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none h-5 w-[3px] animate-pulse rounded-full bg-ocean-ink"
                />
              )}
            </div>
          ))}
        </div>
      )}
    />
  );
}

function Lobby() {
  const [rooms, setRooms] = useState([]);
  const [hasLoadedRooms, setHasLoadedRooms] = useState(false);
  const [roomName, setRoomName] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [createError, setCreateError] = useState("");
  const [error, setError] = useState("");
  const [connectionState, setConnectionState] = useState("connecting"); // connecting | connected | disconnected
  const [busyAction, setBusyAction] = useState(""); // "" | "create" | "code" | roomId
  const location = useLocation();
  const navigate = useNavigate();
  const { soundEnabled, toggleSound, playSound } = useSound();

  const socket = getSocket();

  const requestRooms = useCallback(() => {
    socket.emit("lobby:list", (result) => {
      setHasLoadedRooms(true);
      if (result?.rooms) {
        setRooms(result.rooms);
      } else {
        setError(result?.error || "Could not load rooms. Try reconnecting.");
      }
    });
  }, [socket]);

  useEffect(() => {
    let disposed = false;

    const handleRooms = (nextRooms) => {
      setHasLoadedRooms(true);
      setRooms(nextRooms);
    };

    const handleConnect = () => {
      setConnectionState("connected");
      setError("");
      requestRooms();
    };

    const handleDisconnect = () => {
      setConnectionState("disconnected");
      setBusyAction("");
    };

    const handleConnectError = async (connectionError) => {
      setConnectionState("disconnected");
      setBusyAction("");
      const rawMessage = connectionError?.message || "";
      const friendlyMessage =
        rawMessage === "websocket error" || rawMessage === "xhr poll error" || !rawMessage
          ? "Could not reach the drawing server."
          : rawMessage;
      if (isSocketAuthError(rawMessage)) {
        const refreshed = await refreshSocketAuth();
        if (disposed) return;
        if (refreshed) {
          setConnectionState("connecting");
          socket.connect();
          return;
        }
        localStorage.removeItem("token");
        disconnectSocket();
        navigate("/login", { replace: true });
        return;
      }
      setError(friendlyMessage);
    };

    socket.on("lobby:rooms", handleRooms);
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);

    if (socket.connected) {
      setConnectionState("connected");
      requestRooms();
    } else {
      setConnectionState("connecting");
      socket.connect();
    }

    return () => {
      disposed = true;
      socket.off("lobby:rooms", handleRooms);
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
    };
  }, [navigate, requestRooms, socket]);

  const enterRoom = (eventName, payload, actionKey) => {
    if (connectionState !== "connected" || busyAction) return;
    setError("");
    setCreateError("");
    setBusyAction(actionKey);
    playSound("click");

    socket.emit(eventName, payload, (result) => {
      setBusyAction("");
      if (result?.error) {
        if (actionKey === "create") setCreateError(result.error);
        else setError(result.error);
        return;
      }
      if (result?.room?.id) {
        setCreateDialogOpen(false);
        navigate(`/room/${result.room.id}`);
      }
    });
  };

  const handleCreateRoom = (event) => {
    event.preventDefault();
    const trimmed = roomName.trim();
    if (!trimmed) {
      setCreateError("Give your room a name (1–40 characters).");
      return;
    }
    enterRoom("room:create", { name: trimmed }, "create");
  };

  const handleJoinByCode = (event) => {
    event.preventDefault();
    const normalized = normalizeRoomCode(roomCode);
    if (!isValidRoomCode(normalized)) {
      setError("Enter all 10 hex characters (0–9, A–F) for the room code.");
      return;
    }
    enterRoom("room:join", { roomId: normalized }, "code");
  };

  const handleReconnect = () => {
    setError("");
    setConnectionState("connecting");
    socket.connect();
  };

  const isConnected = connectionState === "connected";
  const isBusy = Boolean(busyAction);
  const codeReady = isValidRoomCode(roomCode);

  return (
    <main className="sky-tabletop min-h-[100dvh] w-full px-4 py-4 sm:px-6 md:py-6">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
        {/* Lobby Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border-[3px] border-frame bg-paper px-4 py-3 shadow-toy-md sm:px-5">
          <div className="flex flex-wrap items-center gap-3">
            <BrandMark />
            <span
              className={cn(
                "inline-flex items-center gap-2 rounded-[8px] border-[2.5px] border-frame px-2.5 py-1 font-display text-xs font-semibold leading-none",
                connectionState === "connected" && "bg-leaf-wash text-leaf-ink",
                connectionState === "connecting" && "bg-sun-wash text-ink",
                connectionState === "disconnected" && "bg-tomato-wash text-tomato-ink"
              )}
              role="status"
            >
              <span
                className={cn(
                  "h-2.5 w-2.5 rounded-full border-2 border-[#1B1B1F]",
                  connectionState === "connected" && "bg-leaf",
                  connectionState === "connecting" && "bg-sun animate-pulse",
                  connectionState === "disconnected" && "bg-tomato"
                )}
              />
              {connectionState === "connected"
                ? "Connected"
                : connectionState === "connecting"
                  ? "Connecting…"
                  : "Disconnected"}
            </span>
          </div>
          <TopBar soundEnabled={soundEnabled} onToggleSound={toggleSound} />
        </header>

        {/* Primary Action Row: Join with code + New room */}
        <motion.section
          variants={STAGGER_FAST}
          initial="hidden"
          animate="show"
          className="grid gap-4 lg:grid-cols-12"
        >
          <motion.div variants={ENTRANCE_UP} className="lg:col-span-8">
            <Card className="h-full">
              <CardHeader className="pb-2">
                <CardTitle>Join with a code</CardTitle>
                <CardDescription>
                  Paste or type a 10-character hex code (0–9, A–F).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleJoinByCode} className="flex flex-col gap-3.5">
                  <RoomCodeTiles
                    value={roomCode}
                    onChange={(next) => {
                      setRoomCode(next);
                      if (error) setError("");
                    }}
                    disabled={!isConnected || isBusy}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="font-mono text-xs font-bold tabular-nums text-ink-muted">
                      {roomCode.length}/{ROOM_CODE_LENGTH} characters
                    </span>
                    <Button
                      type="submit"
                      variant="sun"
                      disabled={!isConnected || isBusy || !codeReady}
                    >
                      {busyAction === "code" && (
                        <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2.75} />
                      )}
                      <span>{busyAction === "code" ? "Joining…" : "Join room"}</span>
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div variants={ENTRANCE_UP} className="lg:col-span-4">
            <Card className="flex h-full flex-col justify-between">
              <CardHeader className="pb-2">
                <CardTitle>New room</CardTitle>
                <CardDescription>Host a fresh 16:10 paper board for up to 20 people.</CardDescription>
              </CardHeader>
              <CardContent className="pt-2">
                <Button
                  variant="sun"
                  size="lg"
                  disabled={!isConnected || isBusy}
                  onClick={() => {
                    setCreateError("");
                    playSound("click");
                    setCreateDialogOpen(true);
                  }}
                  className="w-full"
                >
                  <Plus className="h-5 w-5" strokeWidth={3} />
                  <span>New room</span>
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        </motion.section>

        {/* Connection / Error / Notice Banners */}
        <AnimatePresence initial={false}>
          {connectionState === "disconnected" && (
            <motion.div
              key="lobby-disconnected"
              role="alert"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border-[3px] border-frame bg-tomato-wash px-4 py-3 text-sm font-bold text-tomato-ink shadow-toy-sm"
            >
              <span className="inline-flex items-center gap-2">
                <TriangleAlert className="h-5 w-5 shrink-0" strokeWidth={2.6} />
                Disconnected from the drawing server. Reconnect to view or join rooms.
              </span>
              <Button variant="paper" size="sm" onClick={handleReconnect}>
                <RefreshCw className="h-4 w-4" strokeWidth={2.6} />
                <span>Reconnect</span>
              </Button>
            </motion.div>
          )}

          {error && connectionState !== "disconnected" && (
            <motion.p
              key="lobby-error"
              role="alert"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex items-center gap-2 rounded-[12px] border-[3px] border-frame bg-tomato-wash px-4 py-3 text-sm font-bold text-tomato-ink shadow-toy-sm"
            >
              <TriangleAlert className="h-5 w-5 shrink-0" strokeWidth={2.6} />
              <span>{error}</span>
            </motion.p>
          )}

          {location.state?.notice && (
            <motion.p
              key="lobby-notice"
              role="status"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex items-center gap-2 rounded-[12px] border-[3px] border-frame bg-leaf-wash px-4 py-3 text-sm font-bold text-leaf-ink shadow-toy-sm"
            >
              <CheckCircle2 className="h-5 w-5 shrink-0" strokeWidth={2.6} />
              <span>{location.state.notice}</span>
            </motion.p>
          )}
        </AnimatePresence>

        {/* Open Rooms Sticker Grid */}
        <section aria-label="Open rooms" className="flex flex-col gap-3 pb-6">
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-2xl font-bold text-ink">Open rooms</h1>
            <Badge variant="paper" className="tabular-nums">
              {hasLoadedRooms
                ? `${rooms.length} open`
                : connectionState === "disconnected"
                  ? "Offline"
                  : "Loading…"}
            </Badge>
          </div>

          {!hasLoadedRooms && connectionState !== "disconnected" ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading rooms">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-[168px] animate-pulse rounded-[12px] border-[3px] border-frame bg-paper/75 p-5 shadow-toy-sm"
                >
                  <div className="h-6 w-2/3 rounded-[6px] bg-paper-edge" />
                  <div className="mt-3 h-5 w-1/2 rounded-[6px] bg-paper-edge" />
                  <div className="mt-8 h-10 w-full rounded-[10px] bg-paper-edge" />
                </div>
              ))}
            </div>
          ) : rooms.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={SPRING_BOUNCY}
              className="flex flex-col items-center justify-center gap-4 rounded-[12px] border-[3px] border-frame bg-paper px-6 py-10 text-center shadow-toy-md sm:flex-row sm:text-left"
            >
              <Guesser
                state="idle"
                message="No rooms yet. Try drawing a cat, a bicycle, or a house!"
                orientation="horizontal"
              />
              <Button
                variant="sun"
                disabled={!isConnected || isBusy}
                onClick={() => {
                  setCreateError("");
                  setCreateDialogOpen(true);
                }}
              >
                <Plus className="h-5 w-5" strokeWidth={3} />
                <span>Create room</span>
              </Button>
            </motion.div>
          ) : (
            <motion.ul layout className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <AnimatePresence initial={false}>
                {rooms.map((room, index) => {
                  const isFull = room.memberCount >= room.maxMembers;
                  const tilt = STICKER_TILTS[index % STICKER_TILTS.length];
                  const isJoiningThis = busyAction === room.id;

                  return (
                    <motion.li
                      key={room.id}
                      layout
                      initial={{ opacity: 0, y: 18, scale: 0.92, rotate: tilt }}
                      animate={{ opacity: 1, y: 0, scale: 1, rotate: tilt }}
                      exit={{ opacity: 0, scale: 0.85, y: -10 }}
                      whileHover={isFull ? undefined : { rotate: 0, y: -5, scale: 1.02 }}
                      transition={SPRING_BOUNCY}
                      className="flex flex-col justify-between gap-4 overflow-hidden rounded-[12px] border-[3px] border-frame bg-paper shadow-toy-md"
                    >
                      {/* Vinyl sticker top tab strip — instant state scan */}
                      <div
                        aria-hidden="true"
                        className={cn(
                          "h-2.5 w-full border-b-[2.5px] border-frame",
                          isFull ? "bg-tomato" : room.aiEnabled ? "bg-tangerine" : "bg-paper-edge"
                        )}
                      />
                      <div className="flex flex-1 flex-col justify-between gap-4 px-4 pb-4">
                        <div className="min-w-0">
                          <h2 className="truncate font-display text-xl font-bold leading-snug text-ink">
                            {room.name}
                          </h2>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <span className="rounded-[6px] border-2 border-frame bg-paper-warm px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-ink">
                              {room.id}
                            </span>
                            <Badge variant={room.aiEnabled ? "tangerine" : "muted"}>
                              <Wand2 className="h-3.5 w-3.5" strokeWidth={2.5} />
                              {room.aiEnabled ? "AI on" : "AI off"}
                            </Badge>
                            {room.mode === "party" && (
                              <Badge variant="sun">Party</Badge>
                            )}
                          </div>
                          <p className="mt-2.5 inline-flex items-center gap-1.5 text-sm font-bold tabular-nums text-ink-muted">
                            <Users className="h-4 w-4" strokeWidth={2.5} />
                            <span>
                              {room.memberCount} / {room.maxMembers} seats
                            </span>
                          </p>
                        </div>

                        <Button
                          variant={isFull ? "paper" : "sun"}
                          disabled={!isConnected || isBusy || isFull}
                          onClick={() => enterRoom("room:join", { roomId: room.id }, room.id)}
                          className="w-full"
                        >
                          {isJoiningThis && (
                            <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2.75} />
                          )}
                          <span>
                            {isFull ? "Full" : isJoiningThis ? "Joining…" : "Join room"}
                          </span>
                        </Button>
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </motion.ul>
          )}
        </section>
      </div>

      {/* Create Room Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent
          title="New room"
          description="Pick a short name so friends can spot your table."
        >
          <form onSubmit={handleCreateRoom} className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="new-room-name">Room name</Label>
                <span className="font-mono text-xs font-bold tabular-nums text-ink-muted">
                  {roomName.trim().length}/40
                </span>
              </div>
              <Input
                id="new-room-name"
                value={roomName}
                onChange={(e) => {
                  setRoomName(e.target.value);
                  if (createError) setCreateError("");
                }}
                maxLength={40}
                placeholder="Friday sketch session"
                autoFocus
              />
            </div>

            {createError && (
              <p
                role="alert"
                className="flex items-center gap-2 rounded-[10px] border-[2.5px] border-frame bg-tomato-wash px-3 py-2 text-sm font-bold text-tomato-ink"
              >
                <TriangleAlert className="h-4 w-4 shrink-0" strokeWidth={2.6} />
                <span>{createError}</span>
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <Button
                variant="paper"
                onClick={() => setCreateDialogOpen(false)}
                disabled={busyAction === "create"}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="sun"
                disabled={!isConnected || busyAction === "create" || !roomName.trim()}
              >
                {busyAction === "create" && (
                  <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2.75} />
                )}
                <span>{busyAction === "create" ? "Creating…" : "Create room"}</span>
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}

export default Lobby;
