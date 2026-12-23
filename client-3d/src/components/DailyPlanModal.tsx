import { useState } from 'react';
import { BellOff, BellRing, CalendarClock, Clock, MessageSquare, Target, X } from 'lucide-react';
import { formatHms } from '../world/types';

export type MorningWakeMode = 'alarm' | 'notification' | 'off';

export interface DailyStudyPlan {
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM (24h)
  goalHours: number;
  wakeMode?: MorningWakeMode;
  skipped?: boolean;
}

const DAILY_PLAN_KEY = 'studyhub_daily_plan_v1';

export function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function loadDailyPlan(): DailyStudyPlan | null {
  try {
    const raw = window.localStorage.getItem(DAILY_PLAN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailyStudyPlan;
    if (!parsed || typeof parsed.startTime !== 'string' || typeof parsed.goalHours !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function loadTodayPlan(): DailyStudyPlan | null {
  const saved = loadDailyPlan();
  if (!saved || saved.date !== getTodayIso()) return null;
  return saved;
}

export function saveDailyPlan(plan: Omit<DailyStudyPlan, 'date'>): DailyStudyPlan {
  const record: DailyStudyPlan = {
    date: getTodayIso(),
    startTime: plan.startTime,
    goalHours: Math.max(0.5, Math.min(18, plan.goalHours)),
    wakeMode: plan.wakeMode ?? 'alarm',
    skipped: plan.skipped,
  };
  try {
    window.localStorage.setItem(DAILY_PLAN_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
  return record;
}

export function formatTime12h(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':');
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

const QUICK_START_TIMES: { label: string; value: string }[] = [
  { label: '5:30 AM', value: '05:30' },
  { label: '6:00 AM', value: '06:00' },
  { label: '7:00 AM', value: '07:00' },
  { label: '8:00 AM', value: '08:00' },
  { label: '9:00 AM', value: '09:00' },
];

const QUICK_HOURS = [2, 4, 6, 8, 10, 12];

interface DailyPlanModalProps {
  existingPlan: DailyStudyPlan | null;
  focusSeconds: number;
  onSave: (plan: DailyStudyPlan) => void;
  onSkip: () => void;
}

export function DailyPlanModal({
  existingPlan,
  focusSeconds,
  onSave,
  onSkip,
}: DailyPlanModalProps) {
  const lastSaved = existingPlan ?? loadDailyPlan();
  const [startTime, setStartTime] = useState(lastSaved?.startTime || '06:00');
  const [goalHours, setGoalHours] = useState(String(lastSaved?.goalHours || 6));
  const [wakeMode, setWakeMode] = useState<MorningWakeMode>(lastSaved?.wakeMode ?? 'alarm');
  const [error, setError] = useState<string | null>(null);

  const parsedHours = Number(goalHours);
  const goalSec = !Number.isNaN(parsedHours) && parsedHours > 0 ? parsedHours * 3600 : 0;
  const pct = goalSec > 0 ? Math.min(100, Math.round((focusSeconds / goalSec) * 100)) : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!startTime) {
      setError('Pick a morning start time');
      return;
    }
    if (Number.isNaN(parsedHours) || parsedHours < 0.5 || parsedHours > 18) {
      setError('Enter between 0.5 and 18 hours');
      return;
    }
    onSave(
      saveDailyPlan({
        startTime,
        goalHours: Math.round(parsedHours * 2) / 2,
        wakeMode,
        skipped: false,
      }),
    );
  };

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
        zIndex: 70,
        padding: 14,
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: 'min(420px, 100%)',
          maxHeight: '88dvh',
          overflowY: 'auto',
          background:
            'radial-gradient(115% 65% at 12% 0%, #f1e6b8 0%, rgba(241,230,184,0) 60%), radial-gradient(105% 70% at 92% 4%, #dceadf 0%, rgba(220,234,223,0) 58%), linear-gradient(180deg, #f4f1e6 0%, #eceee8 52%, #e6ebe3 100%)',
          border: '1px solid rgba(44, 48, 46, 0.08)',
          borderRadius: 24,
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          boxShadow: '0 20px 50px rgba(30, 33, 31, 0.2)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 8px rgba(44,48,46,0.06)',
              flexShrink: 0,
            }}
          >
            <CalendarClock size={19} color="#D49A14" />
          </div>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#1E211F', flex: 1 }}>
            Today's Study Plan
          </h3>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Close study plan"
            style={{
              width: 32,
              height: 32,
              borderRadius: '50%',
              border: 'none',
              background: 'rgba(255,255,255,0.9)',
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

        {/* Live progress preview if user already has a saved plan for today */}
        {existingPlan && !existingPlan.skipped && goalSec > 0 && (
          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              padding: '10px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              boxShadow: '0 4px 12px rgba(30,33,31,0.04)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#4E7C57' }}>
                Today's progress · {pct}%
              </span>
              <span className="mono-timer" style={{ fontSize: 11.5, color: '#1E211F' }}>
                {formatHms(focusSeconds)} / {parsedHours}h
              </span>
            </div>
            <div
              style={{
                width: '100%',
                height: 7,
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
                  background: pct >= 100 ? '#5D8A66' : 'linear-gradient(90deg, #FFC424 0%, #F5AA08 100%)',
                }}
              />
            </div>
          </div>
        )}

        {/* Morning start time */}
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
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: '#575B54' }}>
              <Clock size={14} color="#D49A14" /> Morning start time
            </span>
            <span style={{ fontSize: 11.5, fontWeight: 800, color: '#9C6D00' }}>
              {formatTime12h(startTime)}
            </span>
          </div>

          <input
            type="time"
            value={startTime}
            onChange={(e) => {
              setStartTime(e.target.value);
              if (error) setError(null);
            }}
            style={{
              width: '100%',
              border: '1.5px solid rgba(44,48,46,0.1)',
              borderRadius: 999,
              padding: '10px 14px',
              fontSize: 14.5,
              fontWeight: 700,
              background: '#F8F7F2',
              color: '#1E211F',
              outline: 'none',
            }}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {QUICK_START_TIMES.map((t) => {
              const active = startTime === t.value;
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => {
                    setStartTime(t.value);
                    if (error) setError(null);
                  }}
                  style={{
                    flex: '1 1 68px',
                    border: active ? '1.5px solid #F5AA08' : '1px solid rgba(44,48,46,0.09)',
                    borderRadius: 999,
                    padding: '6px 8px',
                    fontSize: 11,
                    fontWeight: 700,
                    background: active ? 'rgba(245,170,8,0.18)' : '#F5F4EE',
                    color: active ? '#9C6D00' : '#575B54',
                    cursor: 'pointer',
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Daily study hours goal */}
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
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: '#575B54' }}>
              <Target size={14} color="#4E7C57" /> Daily study goal
            </span>
            <span style={{ fontSize: 11.5, fontWeight: 800, color: '#4E7C57' }}>
              {!Number.isNaN(parsedHours) && parsedHours > 0 ? `${parsedHours} hrs` : '—'}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 7 }}>
            {QUICK_HOURS.map((h) => {
              const active = Number(goalHours) === h;
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => {
                    setGoalHours(String(h));
                    if (error) setError(null);
                  }}
                  style={{
                    border: active ? '1.5px solid #F5AA08' : '1px solid rgba(44,48,46,0.1)',
                    borderRadius: 999,
                    padding: '9px 8px',
                    fontSize: 13,
                    fontWeight: 700,
                    background: active
                      ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                      : '#F7F6F1',
                    color: active ? '#1E211F' : '#4D524E',
                    boxShadow: active ? '0 4px 12px rgba(245,170,8,0.22)' : 'none',
                    cursor: 'pointer',
                  }}
                >
                  {h} hrs
                </button>
              );
            })}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: '#F8F7F2',
              border: '1.5px solid rgba(44,48,46,0.09)',
              borderRadius: 999,
              padding: '7px 14px',
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 700, color: '#6B6E6B' }}>Custom</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.5"
              min="0.5"
              max="18"
              value={goalHours}
              onChange={(e) => {
                setGoalHours(e.target.value);
                if (error) setError(null);
              }}
              style={{
                flex: 1,
                minWidth: 0,
                border: 'none',
                background: 'transparent',
                fontSize: 14,
                fontWeight: 800,
                color: '#1E211F',
                textAlign: 'right',
                outline: 'none',
                fontVariantNumeric: 'tabular-nums',
              }}
            />
            <span style={{ fontSize: 12, fontWeight: 700, color: '#6B6E6B' }}>hours</span>
          </div>

          {error && (
            <div style={{ fontSize: 12, fontWeight: 700, color: '#C44E48', paddingLeft: 4 }}>
              {error}
            </div>
          )}
        </div>

        {/* Morning wake-up reminder mode */}
        <div
          style={{
            background: '#fff',
            borderRadius: 18,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 9,
            boxShadow: '0 4px 14px rgba(30,33,31,0.04)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: '#575B54' }}>Morning reminder</span>
            <span style={{ fontSize: 10.5, fontWeight: 700, color: wakeMode === 'off' ? '#7A7D77' : '#9C6D00' }}>
              {wakeMode === 'alarm'
                ? '60s alarm · every 5m'
                : wakeMode === 'notification'
                  ? 'Popup · every 5m'
                  : 'Off'}
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 7 }}>
            {([
              { id: 'alarm', label: 'Alarm', Icon: BellRing },
              { id: 'notification', label: 'Popup', Icon: MessageSquare },
              { id: 'off', label: 'Off', Icon: BellOff },
            ] as const).map((opt) => {
              const active = wakeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setWakeMode(opt.id)}
                  style={{
                    border: active ? '1.5px solid #F5AA08' : '1px solid rgba(44,48,46,0.1)',
                    borderRadius: 999,
                    padding: '9px 6px',
                    fontSize: 12,
                    fontWeight: 700,
                    background: active
                      ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                      : '#F7F6F1',
                    color: active ? '#1E211F' : '#4D524E',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    cursor: 'pointer',
                  }}
                >
                  <opt.Icon size={13} /> {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={onSkip}
            style={{
              flex: 1,
              border: '1px solid rgba(44,48,46,0.1)',
              borderRadius: 999,
              padding: '11px 14px',
              fontSize: 13.5,
              fontWeight: 700,
              background: '#fff',
              color: '#4D524E',
              cursor: 'pointer',
            }}
          >
            Later
          </button>
          <button
            type="submit"
            style={{
              flex: 1.5,
              border: 'none',
              borderRadius: 999,
              padding: '11px 16px',
              fontSize: 13.5,
              fontWeight: 800,
              background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
              color: '#1E211F',
              boxShadow: '0 6px 16px rgba(245,170,8,0.26)',
              cursor: 'pointer',
            }}
          >
            Save Plan
          </button>
        </div>
      </form>
    </div>
  );
}
