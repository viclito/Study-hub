import { X } from 'lucide-react';
import { formatHms, ZONE_META, ZoneType } from '../world/types';

interface AnalyticsModalProps {
  focusSeconds: number;
  breakSeconds: number;
  zoneSeconds: Record<ZoneType, number>;
  helperPoints: number;
  onClose: () => void;
}

export function AnalyticsModal({
  focusSeconds,
  breakSeconds,
  zoneSeconds,
  helperPoints,
  onClose,
}: AnalyticsModalProps) {
  const maxVal = Math.max(1, ...Object.values(zoneSeconds));

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(44, 48, 46, 0.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 50,
        padding: 18,
      }}
    >
      <div
        style={{
          width: 'min(620px, 100%)',
          background: 'var(--paper)',
          border: '1.5px solid var(--border)',
          borderRadius: 18,
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <h2 style={{ fontSize: 18, fontWeight: 700 }}>Focus & Study Analytics</h2>
          <button
            onClick={onClose}
            style={{
              marginLeft: 'auto',
              border: '1px solid var(--border)',
              background: 'var(--card-elevated)',
              borderRadius: 10,
              padding: 6,
              display: 'flex',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
          {[
            { label: 'Total Focus', val: formatHms(focusSeconds), dot: 'var(--slate)' },
            { label: 'Resting Breaks', val: formatHms(breakSeconds), dot: 'var(--terracotta)' },
            { label: 'Helper Karma', val: `${helperPoints} pts`, dot: 'var(--sage)' },
          ].map((m) => (
            <div
              key={m.label}
              style={{
                background: 'var(--card-elevated)',
                border: '1.5px solid var(--border)',
                borderRadius: 12,
                padding: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--ink-muted)' }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: m.dot }} />
                {m.label}
              </div>
              <div className="mono-timer" style={{ fontSize: 20, marginTop: 6 }}>
                {m.val}
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            background: 'var(--card-elevated)',
            border: '1.5px solid var(--border)',
            borderRadius: 12,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 13.5, fontWeight: 700 }}>Time by Study Space</div>
          {(['EXAM_HALL', 'STUDY_CENTER', 'DOUBT_CENTER', 'CO_STUDY', 'MEETING_ROOM', 'LOUNGE'] as ZoneType[]).map(
            (z) => {
              const s = zoneSeconds[z] ?? 0;
              return (
                <div key={z}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                    <span style={{ fontWeight: 600 }}>{ZONE_META[z].label}</span>
                    <span className="mono-timer">{formatHms(s)}</span>
                  </div>
                  <div style={{ height: 8, background: 'var(--card)', borderRadius: 6, overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.max(s > 0 ? 4 : 0, (s / maxVal) * 100)}%`,
                        background: ZONE_META[z].color,
                      }}
                    />
                  </div>
                </div>
              );
            },
          )}
        </div>
      </div>
    </div>
  );
}
