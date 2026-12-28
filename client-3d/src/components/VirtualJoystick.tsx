import { memo, useRef, useState } from 'react';
import { Move } from 'lucide-react';

interface VirtualJoystickProps {
  onChange: (dx: number, dy: number) => void;
  size?: number;
}

export const VirtualJoystick = memo(function VirtualJoystick({ onChange, size = 104 }: VirtualJoystickProps) {
  const [dragging, setDragging] = useState(false);
  const draggingRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const rectRef = useRef<DOMRect | null>(null);
  const maxRadius = size / 2 - 22;

  const setKnobTransform = (cx: number, cy: number) => {
    if (knobRef.current) {
      knobRef.current.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    }
  };

  const updateFromClient = (clientX: number, clientY: number) => {
    const rect = rectRef.current ?? containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, maxRadius);
    const scale = dist > 0 ? clampedDist / dist : 0;
    const cx = dx * scale;
    const cy = dy * scale;
    setKnobTransform(cx, cy);
    onChange(cx / maxRadius, cy / maxRadius);
  };

  const reset = () => {
    draggingRef.current = false;
    rectRef.current = null;
    setDragging(false);
    setKnobTransform(0, 0);
    onChange(0, 0);
  };

  return (
    <div
      ref={containerRef}
      aria-label="Movement joystick"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        rectRef.current = e.currentTarget.getBoundingClientRect();
        draggingRef.current = true;
        setDragging(true);
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={reset}
      onPointerCancel={reset}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: 'rgba(255, 252, 247, 0.88)',
        border: `1.6px solid ${dragging ? 'var(--slate)' : 'rgba(107, 110, 107, 0.45)'}`,
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        touchAction: 'none',
        userSelect: 'none',
        cursor: 'grab',
        opacity: dragging ? 0.94 : 0.46,
        transition: 'opacity 160ms ease',
        willChange: 'opacity',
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
        ref={knobRef}
        style={{
          width: 38,
          height: 38,
          borderRadius: '50%',
          background: dragging ? 'var(--slate)' : 'var(--card)',
          border: `1.8px solid ${dragging ? 'var(--ink)' : 'var(--slate)'}`,
          transform: 'translate3d(0px, 0px, 0)',
          willChange: 'transform',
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
});
