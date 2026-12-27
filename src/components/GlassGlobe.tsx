import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';

interface Point3D {
  x: number;
  y: number;
  z: number;
}

const DEG = Math.PI / 180;

function latLonTo3D(latDeg: number, lonDeg: number): Point3D {
  const lat = latDeg * DEG;
  const lon = lonDeg * DEG;
  return {
    x: Math.cos(lat) * Math.sin(lon),
    y: Math.sin(lat),
    z: Math.cos(lat) * Math.cos(lon),
  };
}

function rotatePoint(p: Point3D, rotX: number, rotY: number): Point3D {
  // Rotate around Y axis (longitude spin)
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const x1 = p.x * cosY + p.z * sinY;
  const z1 = -p.x * sinY + p.z * cosY;

  // Rotate around X axis (tilt)
  const cosX = Math.cos(rotX);
  const sinX = Math.sin(rotX);
  const y2 = p.y * cosX - z1 * sinX;
  const z2 = p.y * sinX + z1 * cosX;

  return { x: x1, y: y2, z: z2 };
}

// Restrained global anchor nodes (no fake financial values — visual spatial perspective only)
const NODES: Array<{ label: string; lat: number; lon: number; accent: 'emerald' | 'cyan' | 'silver' }> = [
  { label: 'India (INR base)', lat: 20.59, lon: 78.96, accent: 'emerald' },
  { label: 'London', lat: 51.5, lon: -0.12, accent: 'cyan' },
  { label: 'Singapore', lat: 1.35, lon: 103.82, accent: 'silver' },
  { label: 'New York', lat: 40.71, lon: -74.0, accent: 'cyan' },
  { label: 'Tokyo', lat: 35.67, lon: 139.65, accent: 'silver' },
  { label: 'Dubai', lat: 25.2, lon: 55.27, accent: 'emerald' },
];

const PARTICLES: Array<{ lat: number; lon: number; r: number }> = [
  { lat: 34, lon: 22, r: 1.16 },
  { lat: -18, lon: 118, r: 1.2 },
  { lat: 12, lon: -44, r: 1.14 },
  { lat: -42, lon: -110, r: 1.18 },
  { lat: 56, lon: 150, r: 1.22 },
  { lat: -8, lon: 64, r: 1.15 },
];

interface GlassGlobeProps {
  isDark?: boolean;
}

/**
 * Lightweight pure SVG/CSS 3D projected rotating glass globe.
 * Zero WebGL overhead — smooth mouse/touch drag rotation & zoom.
 */
export function GlassGlobe({ isDark = true }: GlassGlobeProps) {
  const [rotY, setRotY] = useState(-1.25); // Start angled toward India
  const [rotX, setRotX] = useState(0.32);
  const [zoom, setZoom] = useState(1);
  const [dragging, setDragging] = useState(false);

  const dragRef = useRef<{ x: number; y: number; rotX: number; rotY: number } | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(48, now - last);
      last = now;
      if (!document.hidden && !draggingRef.current) {
        setRotY((prev) => prev + dt * 0.00028);
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const radius = 108 * zoom;
  const cx = 160;
  const cy = 148;

  const graticule = useMemo(() => {
    const lines: Array<{ d: string; front: boolean; key: string }> = [];
    const latLines = [-60, -30, 0, 30, 60];
    const lonLines = [-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150, 180];

    const pushCurve = (pts: Point3D[], prefix: string) => {
      let current = '';
      let isFront: boolean | null = null;
      let segIdx = 0;
      for (const raw of pts) {
        const p = rotatePoint(raw, rotX, rotY);
        const front = p.z >= 0;
        const sx = cx + p.x * radius;
        const sy = cy - p.y * radius;
        if (isFront === null || front !== isFront) {
          if (current) {
            lines.push({ d: current, front: isFront ?? false, key: `${prefix}-${segIdx++}` });
          }
          current = `M${sx.toFixed(1)},${sy.toFixed(1)}`;
          isFront = front;
        } else {
          current += ` L${sx.toFixed(1)},${sy.toFixed(1)}`;
        }
      }
      if (current && isFront !== null) {
        lines.push({ d: current, front: isFront, key: `${prefix}-${segIdx}` });
      }
    };

    for (const lat of latLines) {
      const pts: Point3D[] = [];
      for (let lon = -180; lon <= 180; lon += 6) {
        pts.push(latLonTo3D(lat, lon));
      }
      pushCurve(pts, `lat-${lat}`);
    }

    for (const lon of lonLines) {
      const pts: Point3D[] = [];
      for (let lat = -84; lat <= 84; lat += 6) {
        pts.push(latLonTo3D(lat, lon));
      }
      pushCurve(pts, `lon-${lon}`);
    }

    return lines;
  }, [radius, rotX, rotY]);

  const projectedNodes = useMemo(
    () =>
      NODES.map((n) => {
        const p = rotatePoint(latLonTo3D(n.lat, n.lon), rotX, rotY);
        return {
          ...n,
          sx: cx + p.x * radius,
          sy: cy - p.y * radius,
          z: p.z,
        };
      }),
    [radius, rotX, rotY]
  );

  // Subtle curved arc connecting India to global nodes on front hemisphere
  const orbitalArcs = useMemo(() => {
    const origin = latLonTo3D(20.59, 78.96);
    const targets = [
      latLonTo3D(51.5, -0.12),
      latLonTo3D(1.35, 103.82),
      latLonTo3D(25.2, 55.27),
    ];
    return targets.map((t, idx) => {
      const pts: string[] = [];
      let avgZ = 0;
      const steps = 20;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const interp: Point3D = {
          x: origin.x + (t.x - origin.x) * u,
          y: origin.y + (t.y - origin.y) * u,
          z: origin.z + (t.z - origin.z) * u,
        };
        const len = Math.hypot(interp.x, interp.y, interp.z) || 1;
        const lift = 1 + Math.sin(u * Math.PI) * 0.22;
        const p = rotatePoint(
          { x: (interp.x / len) * lift, y: (interp.y / len) * lift, z: (interp.z / len) * lift },
          rotX,
          rotY
        );
        avgZ += p.z;
        pts.push(`${i === 0 ? 'M' : 'L'}${(cx + p.x * radius).toFixed(1)},${(cy - p.y * radius).toFixed(1)}`);
      }
      return { d: pts.join(' '), visible: avgZ / (steps + 1) > -0.15, key: idx };
    });
  }, [radius, rotX, rotY]);

  const projectedParticles = useMemo(
    () =>
      PARTICLES.map((pt, idx) => {
        const base = latLonTo3D(pt.lat, pt.lon);
        const p = rotatePoint({ x: base.x * pt.r, y: base.y * pt.r, z: base.z * pt.r }, rotX, rotY);
        return {
          key: idx,
          sx: cx + p.x * radius,
          sy: cy - p.y * radius,
          opacity: p.z > 0 ? 0.65 : 0.2,
        };
      }),
    [radius, rotX, rotY]
  );

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    setDragging(true);
    dragRef.current = { x: e.clientX, y: e.clientY, rotX, rotY };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    setRotY(dragRef.current.rotY + dx * 0.0085);
    setRotX(Math.max(-1.05, Math.min(1.05, dragRef.current.rotX + dy * 0.007)));
  };

  const handlePointerEnd = () => {
    draggingRef.current = false;
    setDragging(false);
    dragRef.current = null;
  };

  const wireFront = isDark ? 'rgba(197,204,213,0.34)' : 'rgba(51,65,85,0.28)';
  const wireBack = isDark ? 'rgba(197,204,213,0.09)' : 'rgba(51,65,85,0.08)';
  const rimStroke = isDark ? 'rgba(56,189,248,0.42)' : 'rgba(3,105,161,0.3)';

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative w-full max-w-[340px]">
        <svg
          viewBox="0 0 320 296"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          role="img"
          aria-label="Interactive rotating global perspective globe. Drag to rotate."
          className={`w-full h-auto touch-none select-none ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        >
          <defs>
            <radialGradient id="lucent-globe-halo" cx="50%" cy="50%" r="50%">
              <stop offset="58%" stopColor={isDark ? 'rgba(52,211,153,0.20)' : 'rgba(4,120,87,0.14)'} />
              <stop offset="82%" stopColor={isDark ? 'rgba(56,189,248,0.12)' : 'rgba(3,105,161,0.08)'} />
              <stop offset="100%" stopColor="rgba(0,0,0,0)" />
            </radialGradient>
            <radialGradient id="lucent-globe-core" cx="35%" cy="30%" r="68%">
              <stop offset="0%" stopColor={isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.85)'} />
              <stop offset="55%" stopColor={isDark ? 'rgba(12,18,26,0.45)' : 'rgba(214,226,240,0.48)'} />
              <stop offset="100%" stopColor={isDark ? 'rgba(5,6,8,0.72)' : 'rgba(148,163,184,0.25)'} />
            </radialGradient>
          </defs>

          {/* Outer atmospheric halo */}
          <circle cx={cx} cy={cy} r={radius * 1.28} fill="url(#lucent-globe-halo)" />

          {/* Glass sphere body */}
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="url(#lucent-globe-core)"
            stroke={rimStroke}
            strokeWidth={1.15}
          />

          {/* Back hemisphere wireframe */}
          <g fill="none" stroke={wireBack} strokeWidth={0.8}>
            {graticule
              .filter((g) => !g.front)
              .map((g) => (
                <path key={g.key} d={g.d} />
              ))}
          </g>

          {/* Front hemisphere wireframe */}
          <g fill="none" stroke={wireFront} strokeWidth={0.95}>
            {graticule
              .filter((g) => g.front)
              .map((g) => (
                <path key={g.key} d={g.d} />
              ))}
          </g>

          {/* Subtle orbital signal arcs from INR baseline */}
          <g fill="none" stroke="#34D399" strokeWidth={1.25} strokeDasharray="3 4" opacity={0.62}>
            {orbitalArcs
              .filter((a) => a.visible)
              .map((a) => (
                <path key={a.key} d={a.d} />
              ))}
          </g>

          {/* Floating orbital particles */}
          {projectedParticles.map((p) => (
            <circle
              key={p.key}
              cx={p.sx}
              cy={p.sy}
              r={1.6}
              fill="#38BDF8"
              opacity={p.opacity}
            />
          ))}

          {/* Spatial anchor nodes */}
          {projectedNodes.map((n) => {
            if (n.z < -0.1) return null;
            const color =
              n.accent === 'emerald'
                ? '#34D399'
                : n.accent === 'cyan'
                  ? '#38BDF8'
                  : isDark
                    ? '#E8ECF2'
                    : '#475569';
            return (
              <g key={n.label} opacity={Math.max(0.25, n.z + 0.25)}>
                <circle cx={n.sx} cy={n.sy} r={n.accent === 'emerald' ? 7 : 5} fill={color} opacity={0.22} />
                <circle cx={n.sx} cy={n.sy} r={n.accent === 'emerald' ? 3.2 : 2.3} fill={color} />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.12).toFixed(2))))}
          aria-label="Zoom out globe"
          className="glass-btn flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-[46px] text-center text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.24, Number((z + 0.12).toFixed(2))))}
          aria-label="Zoom in globe"
          className="glass-btn flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setRotY(-1.25);
            setRotX(0.32);
            setZoom(1);
          }}
          aria-label="Reset globe view"
          className="glass-btn inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Reset</span>
        </button>
      </div>
      <p className="text-center text-[11px] text-[var(--text-muted)] max-w-xs">
        Drag to rotate · All stored balances and calculations remain denominated strictly in INR (integer paise).
      </p>
    </div>
  );
}
