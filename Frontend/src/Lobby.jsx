import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import TopBar from "./TopBar";
import { disconnectSocket, getSocket, isSocketAuthError, refreshSocketAuth } from "./socket";

function Lobby() {
  const [rooms, setRooms] = useState([]);
  const [roomName, setRoomName] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [error, setError] = useState("");
  const [isConnected, setIsConnected] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const socket = getSocket();

  const requestRooms = useCallback(() => {
    socket.emit("lobby:list", (result) => {
      if (result?.rooms) setRooms(result.rooms);
      else setError(result?.error || "Could not load rooms.");
    });
  }, [socket]);

  useEffect(() => {
    let disposed = false;
    const handleRooms = (nextRooms) => setRooms(nextRooms);
    const handleConnect = () => {
      setIsConnected(true);
      setError("");
      requestRooms();
    };
    const handleDisconnect = () => {
      setIsConnected(false);
      setIsBusy(false);
    };
    const handleConnectError = async (connectionError) => {
      setIsConnected(false);
      setIsBusy(false);
      const message = connectionError?.message || "Could not connect to the drawing server.";
      if (isSocketAuthError(message)) {
        const refreshed = await refreshSocketAuth();
        if (disposed) return;
        if (refreshed) {
          socket.connect();
          return;
        }
        localStorage.removeItem("token");
        disconnectSocket();
        navigate("/login", { replace: true });
        return;
      }
      setError(message);
    };

    socket.on("lobby:rooms", handleRooms);
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);

    if (socket.connected) {
      setIsConnected(true);
      requestRooms();
    } else {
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

  const enterRoom = (eventName, payload) => {
    if (!isConnected || isBusy) return;
    setError("");
    setIsBusy(true);
    socket.emit(eventName, payload, (result) => {
      setIsBusy(false);
      if (result?.error) {
        setError(result.error);
        return;
      }
      if (result?.room?.id) navigate(`/room/${result.room.id}`);
    });
  };

  const handleCreateRoom = (event) => {
    event.preventDefault();
    enterRoom("room:create", { name: roomName });
  };

  const handleJoinByCode = (event) => {
    event.preventDefault();
    enterRoom("room:join", { roomId: roomCode });
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 p-4">
      <div className="mx-auto max-w-5xl">
        <header className="mb-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-gray-800">Drawing Lobby</h1>
              <p className="mt-1 text-sm text-gray-500">
                Create a room or join a live session with its room code.
              </p>
            </div>
            <TopBar />
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className={`h-2.5 w-2.5 rounded-full ${isConnected ? "bg-green-500" : "bg-red-500"}`} />
            <span className="text-gray-600">{isConnected ? "Connected" : "Connecting to server…"}</span>
          </div>
        </header>

        <section className="mb-6 grid gap-4 md:grid-cols-2">
          <form onSubmit={handleCreateRoom} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-lg">
            <h2 className="mb-4 text-xl font-semibold text-gray-800">Create a room</h2>
            <label htmlFor="room-name" className="mb-2 block text-sm font-medium text-gray-700">
              Room name
            </label>
            <div className="flex gap-3">
              <input
                id="room-name"
                value={roomName}
                onChange={(event) => setRoomName(event.target.value)}
                maxLength={40}
                placeholder="Friday sketch session"
                className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-gray-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
              />
              <button
                type="submit"
                disabled={!isConnected || isBusy || !roomName.trim()}
                className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Create
              </button>
            </div>
            <p className="mt-2 text-xs text-gray-500">Rooms support up to 20 people.</p>
          </form>

          <form onSubmit={handleJoinByCode} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-lg">
            <h2 className="mb-4 text-xl font-semibold text-gray-800">Join with a code</h2>
            <label htmlFor="room-code" className="mb-2 block text-sm font-medium text-gray-700">
              Room code
            </label>
            <div className="flex gap-3">
              <input
                id="room-code"
                value={roomCode}
                onChange={(event) => setRoomCode(event.target.value.toUpperCase())}
                maxLength={10}
                placeholder="A1B2C3D4E5"
                className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 font-mono uppercase tracking-widest text-gray-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
              />
              <button
                type="submit"
                disabled={!isConnected || isBusy || !roomCode.trim()}
                className="rounded-lg bg-gray-800 px-4 py-2 font-semibold text-white transition hover:bg-gray-900 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Join
              </button>
            </div>
          </form>
        </section>

        {error && (
          <p role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}
        {location.state?.notice && (
          <p className="mb-5 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {location.state.notice}
          </p>
        )}

        <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-lg">
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="text-xl font-semibold text-gray-800">Open rooms</h2>
            <span className="text-sm text-gray-500">{rooms.length} available</span>
          </div>
          {rooms.length === 0 ? (
            <div className="rounded-xl bg-gray-50 px-4 py-10 text-center text-gray-500">
              No rooms are open yet. Create one to get started.
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {rooms.map((room) => (
                <li key={room.id} className="flex items-center justify-between gap-4 rounded-xl border border-gray-200 p-4">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-gray-800">{room.name}</h3>
                    <p className="mt-1 font-mono text-xs tracking-widest text-gray-500">{room.id}</p>
                    <p className="mt-1 text-sm text-gray-500">
                      {room.memberCount}/{room.maxMembers} people
                    </p>
                    <p className={`mt-1 text-xs font-medium ${room.aiEnabled ? "text-indigo-600" : "text-gray-500"}`}>
                      AI enhancement {room.aiEnabled ? "on" : "off"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => enterRoom("room:join", { roomId: room.id })}
                    disabled={!isConnected || isBusy || room.memberCount >= room.maxMembers}
                    className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Join
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

export default Lobby;
