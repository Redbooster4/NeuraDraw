import { useCallback, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import DrawingApp from "./DrawingApp";
import TopBar from "./TopBar";
import { disconnectSocket, getSocket } from "./socket";

function RoomPage() {
  const { roomId: routeRoomId = "" } = useParams();
  const roomId = routeRoomId.toUpperCase();
  const navigate = useNavigate();
  const [room, setRoom] = useState(null);
  const [memberCount, setMemberCount] = useState(0);
  const [isHost, setIsHost] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [copied, setCopied] = useState(false);
  const socket = getSocket();

  const handleRoomState = useCallback((update) => {
    if (update.room) setRoom(update.room);
    if (typeof update.memberCount === "number") setMemberCount(update.memberCount);
    if (typeof update.isHost === "boolean") setIsHost(update.isHost);
    if (typeof update.aiEnabled === "boolean") setAiEnabled(update.aiEnabled);
    setError("");
  }, []);

  const handleRoomError = useCallback((message) => setError(message), []);

  const handleRoomClosed = useCallback(() => {
    navigate("/lobby", { replace: true, state: { notice: "The room was closed by its host." } });
  }, [navigate]);

  const handleAuthExpired = useCallback(() => {
    localStorage.removeItem("token");
    disconnectSocket();
    navigate("/login", { replace: true });
  }, [navigate]);

  const handleLeave = () => {
    if (socket.connected) socket.emit("room:leave", { roomId });
    navigate("/lobby");
  };

  const handleClose = () => {
    setActionError("");
    if (!socket.connected) {
      setActionError("Reconnect to the room before closing it.");
      return;
    }
    socket.emit("room:close", { roomId }, (result) => {
      if (result?.error) {
        setActionError(result.error);
        return;
      }
      navigate("/lobby", { replace: true, state: { notice: "Room closed." } });
    });
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setActionError("Could not copy the room code. You can select and copy it manually.");
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 p-4">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold tracking-tight text-gray-800">
                {room?.name || "Joining room…"}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500">
                <span>
                  Room code: <strong className="font-mono tracking-widest text-gray-800">{roomId}</strong>
                </span>
                <button type="button" onClick={handleCopyCode} className="font-semibold text-indigo-600 hover:text-indigo-800">
                  {copied ? "Copied" : "Copy code"}
                </button>
                <span>{memberCount || room?.memberCount || 0}/{room?.maxMembers || 20} people</span>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${aiEnabled ? "bg-indigo-50 text-indigo-700" : "bg-gray-100 text-gray-600"}`}>
                  AI {aiEnabled ? "on" : "off"}
                </span>
                {isHost && <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">Host</span>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleLeave}
                className="rounded-lg border border-gray-300 bg-white px-4 py-2 font-semibold text-gray-700 transition hover:bg-gray-100"
              >
                Leave room
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white transition hover:bg-red-700"
                >
                  Close room
                </button>
              )}
              <TopBar />
            </div>
          </div>
        </header>

        {(error || actionError) && (
          <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{error || actionError}</span>
            {error && (
              <button type="button" onClick={() => navigate("/lobby")} className="font-semibold underline">
                Return to lobby
              </button>
            )}
          </div>
        )}

        <section className="flex h-[78vh] min-h-[480px] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl">
          <div className="flex min-w-0 flex-1">
            <DrawingApp
              roomId={roomId}
              onRoomState={handleRoomState}
              onRoomError={handleRoomError}
              onRoomClosed={handleRoomClosed}
              onAuthExpired={handleAuthExpired}
            />
          </div>
        </section>
      </div>
    </main>
  );
}

export default RoomPage;
