import { useRef, useState, useEffect } from "react";
import { getSocket, isSocketAuthError, refreshSocketAuth } from "./socket";

function applyBrushType(ctx, brushType, prevPoint, currentPoint, brushSize, color) {
  switch (brushType) {
    case "normal": {
      ctx.beginPath();
      ctx.moveTo(prevPoint.x, prevPoint.y);
      ctx.lineTo(currentPoint.x, currentPoint.y);
      ctx.stroke();
      break;
    }
    case "spray": {
      const density = brushSize;
      ctx.fillStyle = color;
      for (let i = 0; i < density; i += 1) {
        const offsetX = (Math.random() - 0.5) * brushSize;
        const offsetY = (Math.random() - 0.5) * brushSize;
        ctx.beginPath();
        ctx.arc(currentPoint.x + offsetX, currentPoint.y + offsetY, 1, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "calligraphy": {
      const dx = currentPoint.x - prevPoint.x;
      const dy = currentPoint.y - prevPoint.y;
      const speed = Math.sqrt(dx * dx + dy * dy);
      ctx.lineWidth = brushSize * (1 - Math.min(speed / 20, 0.8));
      ctx.beginPath();
      ctx.moveTo(prevPoint.x, prevPoint.y);
      ctx.lineTo(currentPoint.x, currentPoint.y);
      ctx.stroke();
      break;
    }
    case "glow": {
      ctx.shadowColor = color;
      ctx.shadowBlur = brushSize;
      ctx.lineWidth = brushSize / 2;
      ctx.beginPath();
      ctx.moveTo(prevPoint.x, prevPoint.y);
      ctx.lineTo(currentPoint.x, currentPoint.y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      break;
    }
    default:
      break;
  }
}

function DrawingApp({ roomId, onRoomState, onRoomError, onRoomClosed, onAuthExpired }) {
  // All state and refs
  const containerRef=useRef(null);
  const canvasRef=useRef(null);
  const ctxRef=useRef(null);
  const lastPointRef=useRef(null);
  const isDrawingRef=useRef(false);
  const socketRef=useRef(null);
  const isJoinedRef=useRef(false);
  const isLoadingSnapshotRef=useRef(false);
  const pendingRemoteStrokesRef=useRef([]);
  const aiTimeoutRef=useRef(null);

  const [color, setColor]=useState("#000000");
  const [brushSize, setBrushSize]=useState(6);
  const [isEraser, setIsEraser]=useState(false);
  const [brushType, setBrushType]=useState('normal');
  const [isJoined, setIsJoined]=useState(false);
  const [isHost, setIsHost]=useState(false);
  const [isAIEnabled, setIsAIEnabled]=useState(false);
  const [isAIToggling, setIsAIToggling]=useState(false);
  const [aiError, setAiError]=useState("");

  const [aiSuggest, setIsAISuggest] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  
  useEffect(() => {
    let disposed = false;
    const socket = getSocket();
    socketRef.current = socket;
    const canvas=canvasRef.current;
    if(canvas)
   {
      const container=containerRef.current;
      const rect=container.getBoundingClientRect();
      const styles=window.getComputedStyle(container);
      const innerWidth=Math.max(1, rect.width - parseFloat(styles.paddingLeft || 0) - parseFloat(styles.paddingRight || 0));
      const innerHeight=Math.max(1, rect.height - parseFloat(styles.paddingTop || 0) - parseFloat(styles.paddingBottom || 0));
      const dpr=window.devicePixelRatio || 1;
      canvas.width=Math.max(1, Math.floor(innerWidth * dpr));
      canvas.height=Math.max(1, Math.floor(innerHeight * dpr));
      canvas.style.width=`${innerWidth}px`;
      canvas.style.height=`${innerHeight}px`;

      const ctx=canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctxRef.current=ctx;
   }

    const drawRemoteStroke = (data) => {
      if (isLoadingSnapshotRef.current) {
        pendingRemoteStrokesRef.current.push({ type: "drawing", data });
        return;
      }
      const{prevPoint, currentPoint, color, brushSize, brushType, isEraser}=data;
      const ctx=ctxRef.current;
      if (!ctx||!currentPoint) return;
      ctx.globalCompositeOperation=isEraser?"destination-out":"source-over";
      ctx.strokeStyle=color;
      ctx.lineWidth=brushSize;
      
      if(!prevPoint) 
     {
        ctx.beginPath();
        ctx.moveTo(currentPoint.x, currentPoint.y);
      }
      else{
        applyBrushType(ctx, brushType, prevPoint, currentPoint, brushSize, color);
      }
    };

    const drawSnapshot = (snapshot, done) => {
      if (!snapshot || !canvas || !ctxRef.current) {
        done();
        return;
      }

      isLoadingSnapshotRef.current = true;
      const image = new Image();
      const finishSnapshot = () => {
        if (disposed) return;
        isLoadingSnapshotRef.current = false;
        pendingRemoteStrokesRef.current.splice(0).forEach((event) => {
          if (event.type === "clear") {
            const dpr = window.devicePixelRatio || 1;
            ctxRef.current.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
          } else {
            drawRemoteStroke(event.data);
          }
        });
        done();
      };
      image.onload = () => {
        if (disposed) return;
        const ctx = ctxRef.current;
        const dpr = window.devicePixelRatio || 1;
        ctx.save();
        ctx.globalCompositeOperation = "source-over";
        ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
        ctx.drawImage(image, 0, 0, canvas.width / dpr, canvas.height / dpr);
        ctx.restore();
        finishSnapshot();
      };
      image.onerror = finishSnapshot;
      image.src = snapshot;
    };

    const joinRoom = () => {
      isJoinedRef.current = false;
      isLoadingSnapshotRef.current = false;
      pendingRemoteStrokesRef.current = [];
      setIsJoined(false);
      setIsAIToggling(false);
      setAiError("");
      socket.emit("room:join", { roomId }, (result) => {
        if (disposed) return;
        if (result?.error) {
          onRoomError?.(result.error);
          return;
        }

        drawSnapshot(result.snapshot, () => {
          isJoinedRef.current = true;
          setIsJoined(true);
          setIsHost(result.isHost);
          setIsAIEnabled(result.room.aiEnabled);
          onRoomState?.({
            room: result.room,
            isHost: result.isHost,
            aiEnabled: result.room.aiEnabled,
            memberCount: result.room.memberCount,
          });
        });
      });
    };

    const handleMemberCount = ({ roomId: updatedRoomId, memberCount, isHost }) => {
      if (updatedRoomId !== roomId) return;
      if (typeof isHost === "boolean") setIsHost(isHost);
      onRoomState?.({ memberCount, isHost });
    };

    const handleAIState = ({ roomId: updatedRoomId, enabled }) => {
      if (updatedRoomId !== roomId) return;
      setIsAIEnabled(enabled);
      if (!enabled) {
        setIsAnalyzing(false);
        setIsAISuggest(null);
      }
      setAiError("");
      onRoomState?.({ aiEnabled: enabled });
    };

    const handleAiPrediction = (data) => {
      if (data.roomId && data.roomId !== roomId) return;
      setIsAnalyzing(false);
      if(data.predictions?.[0]){
        const top = data.predictions[0];
        setIsAISuggest({
          label: top.label.replace(/_/g, ' '),
          confidence: Math.round(top.score * 100)
        });
        if (aiTimeoutRef.current) clearTimeout(aiTimeoutRef.current);
        aiTimeoutRef.current = setTimeout(() => setIsAISuggest(null), 4000);
      }
    };

    const handleCanvasCleared = ({ roomId: clearedRoomId }) => {
      if (clearedRoomId !== roomId || !canvas || !ctxRef.current) return;
      if (isLoadingSnapshotRef.current) {
        pendingRemoteStrokesRef.current.push({ type: "clear" });
        return;
      }
      const dpr = window.devicePixelRatio || 1;
      ctxRef.current.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
    };

    const handleRoomClosed = ({ roomId: closedRoomId }) => {
      if (closedRoomId === roomId) onRoomClosed?.();
    };

    const handleConnectError = async (error) => {
      const message = error?.message || "Could not connect to the room.";
      if (isSocketAuthError(message)) {
        const refreshed = await refreshSocketAuth();
        if (disposed) return;
        if (refreshed) {
          socket.connect();
          return;
        }
        onAuthExpired?.();
        return;
      }
      onRoomError?.(message);
    };
    const handleDisconnect = () => {
      isJoinedRef.current = false;
      setIsJoined(false);
      setIsAnalyzing(false);
      setIsAIToggling(false);
    };

    socket.on("drawing", drawRemoteStroke);
    socket.on("ai_prediction", handleAiPrediction);
    socket.on("room:member_count", handleMemberCount);
    socket.on("room:ai_state", handleAIState);
    socket.on("room:canvas_cleared", handleCanvasCleared);
    socket.on("connect", joinRoom);
    socket.on("connect_error", handleConnectError);
    socket.on("disconnect", handleDisconnect);
    socket.on("room:closed", handleRoomClosed);

    if (socket.connected) joinRoom();
    else socket.connect();

    return () => {
      disposed = true;
      if (aiTimeoutRef.current) clearTimeout(aiTimeoutRef.current);
      document.body.style.overflow = "";
      socket.off("drawing", drawRemoteStroke);
      socket.off("ai_prediction", handleAiPrediction);
      socket.off("room:member_count", handleMemberCount);
      socket.off("room:ai_state", handleAIState);
      socket.off("room:canvas_cleared", handleCanvasCleared);
      socket.off("connect", joinRoom);
      socket.off("connect_error", handleConnectError);
      socket.off("disconnect", handleDisconnect);
      socket.off("room:closed", handleRoomClosed);
      if (socket.connected && isJoinedRef.current) {
        socket.emit("room:leave", { roomId });
      }
      isJoinedRef.current = false;
    };
  }, [roomId, onRoomState, onRoomError, onRoomClosed, onAuthExpired]);

  const getPoint=(e) =>{
    const canvas=canvasRef.current;
    const rect=canvas.getBoundingClientRect();
    let clientX, clientY;
    if (e.touches && e.touches[0])
   {
      clientX=e.touches[0].clientX;
      clientY=e.touches[0].clientY;
    } 
    else{
      clientX=e.clientX;
      clientY=e.clientY;
    }
    return{x: clientX - rect.left, y: clientY - rect.top};
  };

  const startDrawing=(e) =>{
    if (!isJoinedRef.current) return;
    document.body.style.overflow = "hidden";
    if(e.cancelable) e.preventDefault();
    const point=getPoint(e);
    isDrawingRef.current=true;
    lastPointRef.current=point;

    const ctx=ctxRef.current;
    ctx.beginPath();
    ctx.moveTo(point.x, point.y);

    // console.log("Check", { 
    // hasSocketRef: !!socketRef.current, 
    // isConnected: socketRef.current?.connected 
    // });

    if(socketRef.current) 
   {
      socketRef.current.emit('drawing',{
        prevPoint: null,
        currentPoint: point,
        color, brushSize, brushType, isEraser
      });
    }
  };

  const draw=(e) =>{
    if (!isJoinedRef.current) return;
    if(e.cancelable) e.preventDefault();
    if(!isDrawingRef.current) return;
    const point=getPoint(e);
    const lastPoint=lastPointRef.current;
    
    const ctx=ctxRef.current;
    ctx.lineWidth=brushSize;
    ctx.globalCompositeOperation=isEraser?"destination-out":"source-over";
    ctx.strokeStyle=color;
    
    if(lastPoint){
      applyBrushType(ctx, brushType, lastPoint, point, brushSize, color);
    }
    // console.log("Check", { 
    // hasSocketRef: !!socketRef.current, 
    // isConnected: socketRef.current?.connected 
    // });
    if(socketRef.current && lastPoint)
    {
      socketRef.current.emit('drawing',{
        prevPoint: lastPoint,
        currentPoint: point,
        color, brushSize, brushType, isEraser
      });
    }
    lastPointRef.current=point;
  };

  const preprocessForQuickDraw = (sourceCanvas) => {
    const temp = document.createElement('canvas');
    temp.width = 224//sourceCanvas.width;
    temp.height = 224//sourceCanvas.height;
    const ctx = temp.getContext('2d');
    
    ctx.fillStyle='#FFFFFF';
    ctx.fillRect(0, 0, 224, 224);//temp.width, temp.height);
    ctx.drawImage(sourceCanvas, 0, 0, 224, 224);//sourceCanvas.width, sourceCanvas.height);
    return temp;
  };

  const getCanvasBlob=(canvasElement, format="image/jpeg", quality=0.9) => {
    return new Promise((resolve)=>{
      canvasElement.toBlob((blob)=>resolve(blob), format, quality);
    });
  };

  const stopDrawing= async () =>{
    if(!isDrawingRef.current) return;
    isDrawingRef.current=false;
    document.body.style.overflow = "";
    ctxRef.current.closePath();
  
    const canvas=canvasRef.current;
    const snapshotCanvas = document.createElement("canvas");
    snapshotCanvas.width = canvas.width;
    snapshotCanvas.height = canvas.height;
    const snapshotContext = snapshotCanvas.getContext("2d");
    snapshotContext.fillStyle = "#FFFFFF";
    snapshotContext.fillRect(0, 0, snapshotCanvas.width, snapshotCanvas.height);
    snapshotContext.drawImage(canvas, 0, 0);
    const dataURL=snapshotCanvas.toDataURL("image/jpeg", 0.85);

    // console.log("Check", { 
    // hasSocketRef: !!socketRef.current, 
    // isConnected: socketRef.current?.connected 
    // });

    if(socketRef.current && isJoinedRef.current){
      if (!isAIEnabled) {
        socketRef.current.emit("stroke_completed", { imageSnapshot: dataURL });
        return;
      }
      try{
        const aiReadyCanvas = preprocessForQuickDraw(canvas);
        const imageBlob = await getCanvasBlob(aiReadyCanvas, "image/jpeg", 0.9);

        //debug
        // const debugBlob = await getCanvasBlob(aiReadyCanvas, "image/jpeg", 0.9);
        // const url = URL.createObjectURL(debugBlob);
        // const a = document.createElement('a');
        // a.href = url;
        // a.download = 'debug_sketch.jpg';
        // a.click();
        //
        if(imageBlob){
          setIsAnalyzing(true);
          socketRef.current.emit("stroke_completed", {imageSnapshot: dataURL});
        }
      }
      catch(blobError){
        console.log("Failed to generate or emit Blob", blobError);
      }
    }
  };

  const clearCanvas=() =>{
    if (!isJoinedRef.current) return;
    const canvas=canvasRef.current;
    const ctx=canvas.getContext("2d");
    const cssW=canvas.width / (window.devicePixelRatio || 1);
    const cssH=canvas.height / (window.devicePixelRatio || 1);
    ctx.clearRect(0, 0, cssW, cssH);
    setIsAISuggest(null);
    setIsAnalyzing(false);
    socketRef.current?.emit("room:clear_canvas");
  };

  const toggleAIEnhancement = () => {
    if (!isHost || !isJoinedRef.current || isAIToggling) return;
    setAiError("");
    setIsAIToggling(true);
    socketRef.current?.emit("room:ai_toggle", {
      roomId,
      enabled: !isAIEnabled,
    }, (result) => {
      setIsAIToggling(false);
      if (result?.error) {
        setAiError(result.error);
        return;
      }
      setIsAIEnabled(result.aiEnabled);
      onRoomState?.({ aiEnabled: result.aiEnabled });
    });
  };

  //PNG format
  const saveImage=() =>{
    const canvas=canvasRef.current;
    const dataURL=canvas.toDataURL("image/png", 1.0);
    const link=document.createElement("a");
    link.href=dataURL;
    link.download=`drawing_${new Date().toISOString().replace(/[:.]/g, "-")}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  
  const toggleEraser=() => setIsEraser((v) => !v);

  return(
    <div className="flex h-full min-h-0 w-full flex-col bg-white text-gray-900">
      
      <div className="mb-3 flex flex-wrap justify-center gap-3 items-center p-3 rounded-lg bg-gray-50">

        <label className="text-sm font-medium text-gray-900">
          Color:
        </label>
        <input
          aria-label="Brush color"
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          className="w-10 h-8 rounded cursor-pointer border"
        />

        <label className="text-sm font-medium text-gray-900">
          Brush: 
        </label>
        <select
          value={brushType}
          onChange={(e) => setBrushType(e.target.value)}
          className="px-2 py-1 border border-gray-300 rounded text-sm cursor-pointer bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
          <option value="normal">Normal</option>
          <option value="spray">Spray</option>
          <option value="calligraphy">Calligraphy</option>
          <option value="glow">Glow</option>
        </select>

        <label className="text-sm font-medium text-gray-900">
          Brush Size:
        </label>
        <input
          aria-label="Brush size"
          type="range"
          min={1}
          max={80}
          value={brushSize}
          onChange={(e) => setBrushSize(Number(e.target.value))}
          className="w-32 accent-blue-500 cursor-pointer"
        />
        <span className="text-gray-900">
          {brushSize}px
        </span>

        <button
          className={`px-4 py-1 rounded-md border shadow-sm transition ${
            isEraser ? "bg-gray-300 text-gray-900" : "bg-white hover:bg-gray-100"
          }`}
          onClick={toggleEraser}
          title="Toggle eraser">
          Eraser
        </button>

        <button
          type="button"
          aria-pressed={isAIEnabled}
          disabled={!isJoined || !isHost || isAIToggling}
          onClick={toggleAIEnhancement}
          title={isHost ? "Toggle AI doodle recognition for everyone in this room" : "Only the room host can change this setting"}
          className={`rounded-md border px-4 py-1 font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${
            isAIEnabled ? "border-indigo-700 bg-indigo-600 text-white hover:bg-indigo-700" : "border-indigo-300 bg-white text-indigo-700 hover:bg-indigo-50"
          }`}
        >
          {isAIToggling
            ? "Updating AI…"
            : !isHost
              ? `AI Enhancement: ${isAIEnabled ? "On" : "Off"}`
              : isAIEnabled
                ? "AI Enhancement: On"
                : "Enable AI Enhancement"}
        </button>
        {aiError && <span role="alert" className="text-sm text-red-600">{aiError}</span>}
        
        <button
          className="px-4 py-1 rounded-md border shadow-sm transition bg-white hover:bg-gray-100"
          onClick={clearCanvas}
          title="Clear canvas">
          Clear all
        </button>
        
        <button
          className="px-4 py-1 rounded-md border shadow-sm bg-green-500 text-white hover:bg-green-600 transition"
          onClick={saveImage}
          title="Save as PNG">
          Save PNG
        </button>

      </div>

      <div
        ref={containerRef}
        className="relative min-h-0 flex-1 shadow-lg overflow-y-auto p-2 bg-white">
        <canvas
          ref={canvasRef}
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
          style={{
            display: "block",
            background: "white",
            border: "1px solid black",
            borderRadius: '8px',
            cursor: 'crosshair',
            pointerEvents: isJoined ? "auto" : "none"
          }}
        />
        {!isJoined && (
          <div className="absolute inset-2 flex items-center justify-center rounded-lg bg-white/80 text-sm font-medium text-gray-600">
            Joining room…
          </div>
        )}
      </div>

      {(isAnalyzing || aiSuggest) && (
      <div className={`absolute bottom-4 right-4 px-4 py-3 rounded-xl font-semibold shadow-lg z-50 flex items-center gap-2 transition-all duration-300 ${
        isAnalyzing ? 'bg-indigo-500 text-white' : 'bg-emerald-500 text-white'
      }`}>
        {isAnalyzing ? (
          <>
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            AI Thinking...
          </>
        ) : (
          <>
            ✨ "{aiSuggest?.label}"
            <span className="bg-white/20 px-2 py-0.5 rounded text-sm">
              {aiSuggest?.confidence}%
            </span>
          </>
        )}
      </div>
    )}
    </div>
  );
}
export default DrawingApp;
