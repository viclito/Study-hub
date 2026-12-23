import { BellOff, BellRing, Check, Clock, Coffee, Play, Smartphone, Volume2, X } from 'lucide-react';
import { CheckInAlertMode } from '../net/timerNotification';
import { ZONE_META, ZoneType } from '../world/types';

export const CHECK_IN_OPTIONS: { label: string; minutes: number }[] = [
  { label: '5 min', minutes: 5 },
  { label: '10 min', minutes: 10 },
  { label: '15 min', minutes: 15 },
  { label: '30 min', minutes: 30 },
  { label: '1 hr', minutes: 60 },
  { label: 'Off', minutes: 0 },
];

export const ALERT_MODE_OPTIONS: { id: CheckInAlertMode; label: string }[] = [
  { id: 'alarm', label: 'Alarm' },
  { id: 'sound', label: 'Sound' },
  { id: 'vibrate', label: 'Vibrate' },
  { id: 'silent', label: 'Silent' },
];

export const DEFAULT_CHECK_IN_MINUTES = 30;
export const DEFAULT_ALERT_MODE: CheckInAlertMode = 'alarm';
export const CHECK_IN_RESPONSE_SECONDS = 60;

export function isCheckInEligibleZone(zone: ZoneType, activeMeetingId: string | null): boolean {
  if (activeMeetingId) return false;
  return zone === 'STUDY_CENTER' || zone === 'DOUBT_CENTER' || zone === 'CO_STUDY';
}

export function formatCheckInLabel(minutes: number): string {
  if (minutes <= 0) return 'Off';
  if (minutes === 60) return '1 hr';
  return `${minutes} min`;
}

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const mm = m % 60;
    return `${h}h ${mm}m`;
  }
  return m > 0 ? `${m}m ${String(rem).padStart(2, '0')}s` : `${rem}s`;
}

export function playCheckInChime(mode: CheckInAlertMode = 'alarm'): void {
  if (mode === 'silent') return;
  try {
    if (
      (mode === 'alarm' || mode === 'vibrate') &&
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    ) {
      navigator.vibrate(mode === 'alarm' ? [260, 120, 260, 120, 260] : [180, 100, 180]);
    }
    if (mode === 'vibrate') return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = mode === 'alarm' ? [659.25, 880, 659.25, 880] : [587.33, 880];
    const peak = mode === 'alarm' ? 0.2 : 0.11;
    const spacing = mode === 'alarm' ? 0.22 : 0.16;

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = mode === 'alarm' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + i * spacing);
      gain.gain.setValueAtTime(0.0001, now + i * spacing);
      gain.gain.exponentialRampToValueAtTime(peak, now + i * spacing + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * spacing + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * spacing);
      osc.stop(now + i * spacing + 0.3);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // Audio may be blocked until user interaction
  }
}

const MODAL_SURFACE = {
  background:
    'radial-gradient(115% 65% at 12% 0%, #f1e6b8 0%, rgba(241,230,184,0) 60%), radial-gradient(105% 70% at 92% 4%, #dceadf 0%, rgba(220,234,223,0) 58%), linear-gradient(180deg, #f4f1e6 0%, #eceee8 52%, #e6ebe3 100%)',
  border: '1px solid rgba(44, 48, 46, 0.08)',
  borderRadius: 24,
  boxShadow: '0 20px 50px rgba(30, 33, 31, 0.18)',
} as const;

interface CheckInSettingsModalProps {
  intervalMinutes: number;
  alertMode: CheckInAlertMode;
  isTracking: boolean;
  secondsUntilNext: number;
  onSelectInterval: (minutes: number) => void;
  onSelectAlertMode: (mode: CheckInAlertMode) => void;
  onClose: () => void;
}

export function CheckInSettingsModal({
  intervalMinutes,
  alertMode,
  isTracking,
  secondsUntilNext,
  onSelectInterval,
  onSelectAlertMode,
  onClose,
}: CheckInSettingsModalProps) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(30, 33, 31, 0.38)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 60,
        padding: 14,
      }}
    >
      <div
        style={{
          ...MODAL_SURFACE,
          width: 'min(420px, 100%)',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              background: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 8px rgba(44,48,46,0.06)',
              flexShrink: 0,
            }}
          >
            <Clock size={17} color="#D49A14" />
          </div>
          <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 800, color: '#1E211F', flex: 1 }}>
            Presence Check-in
          </h3>
          <button
            onClick={onClose}
            aria-label="Close check-in settings"
            style={{
              width: 32,
              height: 32,
              borderRadius: '50%',
              border: 'none',
              background: 'rgba(255,255,255,0.85)',
              color: '#3F4441',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            background: '#fff',
            borderRadius: 18,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            boxShadow: '0 4px 14px rgba(30,33,31,0.04)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: '#575B54' }}>Check every</span>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                padding: '3px 9px',
                borderRadius: 999,
                background: intervalMinutes > 0 ? 'rgba(245,170,8,0.16)' : 'rgba(44,48,46,0.07)',
                color: intervalMinutes > 0 ? '#9C6D00' : '#575B54',
              }}
            >
              {intervalMinutes <= 0
                ? 'Disabled'
                : isTracking
                  ? `Next in ${formatCountdown(secondsUntilNext)}`
                  : 'Paused in Exam & Meetings'}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 8,
            }}
          >
            {CHECK_IN_OPTIONS.map((opt) => {
              const selected = opt.minutes === intervalMinutes;
              return (
                <button
                  key={opt.minutes}
                  onClick={() => onSelectInterval(opt.minutes)}
                  style={{
                    border: selected ? '1.5px solid #F5AA08' : '1px solid rgba(44,48,46,0.1)',
                    borderRadius: 999,
                    padding: '10px 8px',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: selected
                      ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                      : '#F7F6F1',
                    color: selected ? '#1E211F' : '#4D524E',
                    boxShadow: selected ? '0 4px 12px rgba(245,170,8,0.24)' : 'none',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Alarm / Alert style */}
        <div
          style={{
            background: '#fff',
            borderRadius: 18,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            boxShadow: '0 4px 14px rgba(30,33,31,0.04)',
          }}
        >
          <span style={{ fontSize: 12.5, fontWeight: 700, color: '#575B54' }}>Alert style</span>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 8,
            }}
          >
            {ALERT_MODE_OPTIONS.map((opt) => {
              const selected = opt.id === alertMode;
              const Icon =
                opt.id === 'alarm'
                  ? BellRing
                  : opt.id === 'sound'
                    ? Volume2
                    : opt.id === 'vibrate'
                      ? Smartphone
                      : BellOff;
              return (
                <button
                  key={opt.id}
                  onClick={() => {
                    onSelectAlertMode(opt.id);
                    playCheckInChime(opt.id);
                  }}
                  style={{
                    border: selected ? '1.5px solid #F5AA08' : '1px solid rgba(44,48,46,0.1)',
                    borderRadius: 999,
                    padding: '9px 10px',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: selected
                      ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                      : '#F7F6F1',
                    color: selected ? '#1E211F' : '#4D524E',
                    boxShadow: selected ? '0 4px 12px rgba(245,170,8,0.24)' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  <Icon size={14} /> {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          onClick={onClose}
          style={{
            border: 'none',
            borderRadius: 999,
            padding: '11px 18px',
            fontSize: 13.5,
            fontWeight: 800,
            cursor: 'pointer',
            background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
            color: '#1E211F',
            boxShadow: '0 6px 16px rgba(245,170,8,0.26)',
          }}
        >
          Done
        </button>
      </div>
    </div>
  );
}

interface CheckInPromptModalProps {
  zone: ZoneType;
  intervalMinutes: number;
  secondsLeft: number;
  onConfirmHere: () => void;
  onStepAway: () => void;
  onChangeInterval: () => void;
}

/** Non-blocking floating notification banner for Study / Doubts / Co-Study rooms. */
export function CheckInPromptModal({
  zone,
  intervalMinutes,
  secondsLeft,
  onConfirmHere,
  onStepAway,
  onChangeInterval,
}: CheckInPromptModalProps) {
  const pct = Math.max(0, Math.min(100, (secondsLeft / CHECK_IN_RESPONSE_SECONDS) * 100));
  return (
    <div
      style={{
        position: 'fixed',
        top: 'calc(54px + env(safe-area-inset-top, 0px))',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 65,
        width: 'min(420px, calc(100vw - 24px))',
        pointerEvents: 'auto',
      }}
    >
      <div
        style={{
          background: 'rgba(255, 253, 248, 0.96)',
          backdropFilter: 'blur(12px)',
          border: '1.5px solid rgba(245, 170, 8, 0.45)',
          borderRadius: 20,
          padding: '10px 12px 9px',
          boxShadow: '0 14px 36px rgba(30, 33, 31, 0.16)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 4px 12px rgba(245,170,8,0.28)',
            }}
          >
            <BellRing size={17} color="#1E211F" />
          </div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 800, color: '#1E211F', lineHeight: 1.2 }}>
              Still in {ZONE_META[zone].shortLabel}?
            </div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: secondsLeft <= 15 ? '#C44E48' : '#6B6E6B',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginTop: 2,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <span>{secondsLeft}s</span>
              <span>·</span>
              <button
                onClick={onChangeInterval}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: '#7A7D77',
                  fontSize: 11,
                  fontWeight: 700,
                  padding: 0,
                  textDecoration: 'underline',
                  cursor: 'pointer',
                }}
              >
                {formatCheckInLabel(intervalMinutes)}
              </button>
            </div>
          </div>

          <button
            onClick={onStepAway}
            title="Step away"
            style={{
              border: '1px solid rgba(44,48,46,0.12)',
              borderRadius: 999,
              padding: '7px 11px',
              fontSize: 12,
              fontWeight: 700,
              background: '#fff',
              color: '#4D524E',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <Coffee size={13} /> Away
          </button>

          <button
            onClick={onConfirmHere}
            style={{
              border: 'none',
              borderRadius: 999,
              padding: '7px 14px',
              fontSize: 12.5,
              fontWeight: 800,
              background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
              color: '#1E211F',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              boxShadow: '0 4px 12px rgba(245,170,8,0.28)',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <Check size={14} /> Yes
          </button>
        </div>

        <div
          style={{
            width: '100%',
            height: 4,
            borderRadius: 999,
            background: 'rgba(44,48,46,0.08)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: '100%',
              borderRadius: 999,
              background:
                secondsLeft <= 15
                  ? '#C44E48'
                  : 'linear-gradient(90deg, #FFC424 0%, #F5AA08 100%)',
              transition: 'width 0.35s linear',
            }}
          />
        </div>
      </div>
    </div>
  );
}

interface AwayPausedModalProps {
  zone: ZoneType;
  onResume: () => void;
  onStayLobby: () => void;
}

export function AwayPausedModal({ zone, onResume, onStayLobby }: AwayPausedModalProps) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(30, 33, 31, 0.42)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 75,
        padding: 16,
      }}
    >
      <div
        style={{
          ...MODAL_SURFACE,
          width: 'min(350px, 100%)',
          padding: 22,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 14,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            width: 50,
            height: 50,
            borderRadius: '50%',
            background: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(44,48,46,0.08)',
          }}
        >
          <Coffee size={24} color="#D49A14" />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <h3 style={{ margin: 0, fontSize: 18.5, fontWeight: 800, color: '#1E211F' }}>
            Paused while away
          </h3>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: '#575B54' }}>
            Moved out of {ZONE_META[zone].shortLabel}
          </span>
        </div>
        <div style={{ width: '100%', display: 'flex', gap: 8 }}>
          <button
            onClick={onStayLobby}
            style={{
              flex: 1,
              border: '1px solid rgba(44,48,46,0.1)',
              borderRadius: 999,
              padding: '11px 10px',
              fontSize: 13.5,
              fontWeight: 700,
              background: '#fff',
              color: '#3F4441',
              cursor: 'pointer',
            }}
          >
            Lobby
          </button>
          <button
            onClick={onResume}
            style={{
              flex: 1.3,
              border: 'none',
              borderRadius: 999,
              padding: '11px 12px',
              fontSize: 13.5,
              fontWeight: 800,
              background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
              color: '#1E211F',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              boxShadow: '0 6px 16px rgba(245,170,8,0.26)',
              cursor: 'pointer',
            }}
          >
            <Play size={14} fill="#1E211F" /> Resume
          </button>
        </div>
      </div>
    </div>
  );
}
