import { useEffect, useRef } from 'react';

import './PixelTrail.css';

const GooeyFilter = ({ id = 'goo-filter', strength = 10 }) => (
  <svg className="goo-filter-container">
    <defs>
      <filter id={id}>
        <feGaussianBlur in="SourceGraphic" stdDeviation={strength} result="blur" />
        <feColorMatrix
          in="blur"
          type="matrix"
          values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 19 -9"
          result="goo"
        />
        <feComposite in="SourceGraphic" in2="goo" operator="atop" />
      </filter>
    </defs>
  </svg>
);

export default function PixelTrail({
  gridSize = 40,
  trailSize = 0.1,
  maxAge = 250,
  interpolate = 5,
  easingFunction = x => x,
  canvasProps = {},
  gooeyFilter,
  color = '#ffffff',
  className = ''
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const points = [];
    let lastPoint = null;
    let rafId = null;

    const resize = () => {
      const parent = canvas.parentElement;
      const width = parent ? parent.clientWidth : window.innerWidth;
      const height = parent ? parent.clientHeight : window.innerHeight;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const addPoint = (x, y, now) => {
      if (lastPoint && interpolate > 0) {
        const dx = x - lastPoint.x;
        const dy = y - lastPoint.y;
        const dist = Math.hypot(dx, dy);
        const steps = Math.min(20, Math.max(1, Math.floor(dist / Math.max(1, interpolate))));
        for (let i = 1; i < steps; i++) {
          const t = i / steps;
          points.push({ x: lastPoint.x + dx * t, y: lastPoint.y + dy * t, time: now });
        }
      }
      points.push({ x, y, time: now });
      lastPoint = { x, y };
    };

    const onPointerMove = e => {
      const rect = canvas.getBoundingClientRect();
      addPoint(e.clientX - rect.left, e.clientY - rect.top, performance.now());
    };

    const onPointerLeave = () => {
      lastPoint = null;
    };

    const render = now => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      ctx.clearRect(0, 0, width, height);

      while (points.length > 0 && now - points[0].time > maxAge) {
        points.shift();
      }

      if (points.length > 0 && width > 0 && height > 0) {
        const base = Math.max(width, height);
        const cellSize = base / gridSize;
        const radius = trailSize * base * 0.5;
        const cellAlpha = new Map();

        for (const p of points) {
          const ageRatio = Math.min(1, (now - p.time) / maxAge);
          const alpha = Math.max(0, 1 - easingFunction(ageRatio));
          if (alpha <= 0) continue;

          const minCol = Math.floor((p.x - radius) / cellSize);
          const maxCol = Math.floor((p.x + radius) / cellSize);
          const minRow = Math.floor((p.y - radius) / cellSize);
          const maxRow = Math.floor((p.y + radius) / cellSize);

          for (let row = minRow; row <= maxRow; row++) {
            for (let col = minCol; col <= maxCol; col++) {
              const cx = (col + 0.5) * cellSize;
              const cy = (row + 0.5) * cellSize;
              if (Math.hypot(cx - p.x, cy - p.y) <= radius) {
                const key = `${col},${row}`;
                const prev = cellAlpha.get(key) || 0;
                if (alpha > prev) cellAlpha.set(key, alpha);
              }
            }
          }
        }

        ctx.fillStyle = color;
        for (const [key, alpha] of cellAlpha) {
          const [col, row] = key.split(',').map(Number);
          ctx.globalAlpha = alpha;
          ctx.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
        }
        ctx.globalAlpha = 1;
      }

      rafId = requestAnimationFrame(render);
    };

    resize();
    window.addEventListener('resize', resize);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);
    rafId = requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [gridSize, trailSize, maxAge, interpolate, easingFunction, color]);

  return (
    <>
      {gooeyFilter && <GooeyFilter id={gooeyFilter.id} strength={gooeyFilter.strength} />}
      <canvas
        ref={canvasRef}
        {...canvasProps}
        className={`pixel-canvas ${className}`}
        style={{
          ...canvasProps.style,
          ...(gooeyFilter ? { filter: `url(#${gooeyFilter.id})` } : {})
        }}
      />
    </>
  );
}
