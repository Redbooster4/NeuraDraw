import { useCallback, useEffect, useRef, useState } from "react";

const SAMPLE_WIDTH = 400;
const SAMPLE_HEIGHT = 250;

export function useLocalAiWorker({ enabled, onResult }) {
  const workerRef = useRef(null);
  const requestIdRef = useRef(0);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  const [status, setStatus] = useState("idle"); // idle | loading | ready | error
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!enabled) return undefined;
    if (typeof Worker === "undefined") {
      setStatus("error");
      setError("Web Workers are not supported in this browser.");
      return undefined;
    }

    const worker = new Worker(new URL("../workers/quickdrawWorker.js", import.meta.url), {
      type: "module",
    });
    workerRef.current = worker;

    worker.onmessage = (event) => {
      const msg = event.data;
      if (msg?.type === "status") {
        setStatus(msg.status);
        if (typeof msg.progress === "number") setProgress(msg.progress);
        setError(msg.error || "");
      } else if (msg?.type === "result") {
        if (msg.requestId !== requestIdRef.current) return;
        onResultRef.current?.(msg);
      }
    };

    worker.onerror = () => {
      setStatus("error");
      setError("Local AI worker failed to start.");
    };

    worker.postMessage({ type: "warmup" });

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [enabled]);

  const classifyCanvas = useCallback((sourceCanvas) => {
    const worker = workerRef.current;
    if (!worker || !sourceCanvas) return false;
    const offscreen = document.createElement("canvas");
    offscreen.width = SAMPLE_WIDTH;
    offscreen.height = SAMPLE_HEIGHT;
    const ctx = offscreen.getContext("2d");
    if (!ctx) return false;
    ctx.drawImage(sourceCanvas, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
    const imgData = ctx.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
    const requestId = ++requestIdRef.current;
    // Transfer the underlying buffer with zero copy overhead.
    worker.postMessage(
      {
        type: "classify",
        requestId,
        rgba: imgData.data.buffer,
        width: SAMPLE_WIDTH,
        height: SAMPLE_HEIGHT,
      },
      [imgData.data.buffer]
    );
    return true;
  }, []);

  return {
    localAiStatus: status,
    localAiProgress: progress,
    localAiError: error,
    classifyCanvas,
  };
}
