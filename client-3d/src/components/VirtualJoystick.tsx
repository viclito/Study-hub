import { useRef, useState } from 'react';
import { Move } from 'lucide-react';

interface VirtualJoystickProps {
  onChange: (dx: number, dy: number) => void;
  size?: number;
}

export function VirtualJoystick({ onChange, size = 104 }: VirtualJoystickProps) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const maxRadius = size / 2 - 22;

  const updateFromClient = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, maxRadius);
    const scale = dist > 0 ? clampedDist / dist : 0;
    const cx = dx * scale;
    const cy = dy * scale;
    setKnob({ x: cx, y: cy });
    onChange(cx / maxRadius, cy / maxRadius);
  };

  const reset = () => {
    setDragging(false);
    setKnob({ x: 0, y: 0 });
    onChange(0, 0);
  };

  return (
    <div
      ref={containerRef}
      aria-label="Movement joystick"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (!dragging) return;
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={reset}
      onPointerCancel={reset}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: 'rgba(255, 252, 247, 0.55)',
        border: `1.6px solid ${dragging ? 'var(--slate)' : 'rgba(107, 110, 107, 0.45)'}`,
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        touchAction: 'none',
        userSelect: 'none',
        cursor: 'grab',
        backdropFilter: 'blur(4px)',
        opacity: dragging ? 0.92 : 0.38,
        transition: 'opacity 180ms ease',
      }}
    >
      {[
        { top: 8, left: '50%', transform: 'translateX(-50%)' },
        { bottom: 8, left: '50%', transform: 'translateX(-50%)' },
        { left: 8, top: '50%', transform: 'translateY(-50%)' },
        { right: 8, top: '50%', transform: 'translateY(-50%)' },
      ].map((pos, i) => (
        <span
          key={i}
          style={{
            position: 'absolute',
            width: 5,
            height: 5,
            borderRadius: '50%',
            background: 'var(--border)',
            ...pos,
          }}
        />
      ))}
      <div
        style={{
          width: 38,
          height: 38,
          borderRadius: '50%',
          background: dragging ? 'var(--slate)' : 'var(--card)',
          border: `1.8px solid ${dragging ? 'var(--ink)' : 'var(--slate)'}`,
          transform: `translate(${knob.x}px, ${knob.y}px)`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: dragging ? 'var(--card-elevated)' : 'var(--slate)',
          pointerEvents: 'none',
        }}
      >
        <Move size={15} />
      </div>
    </div>
  );
}
