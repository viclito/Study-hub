import { useEffect, useState } from 'react';
import { BellOff, BellRing, CalendarClock, Clock, MessageSquare, Plus, Target, Trash2, X } from 'lucide-react';
import { getLocalDateIso } from '../world/dateUtils';
import { formatHms } from '../world/types';

export type MorningWakeMode = 'alarm' | 'notification' | 'off';

export interface BusyBlock {
  id: string;
  start: string; // HH:MM (24h)
  end: string; // HH:MM (24h)
  label?: string;
}

export interface DailyStudyPlan {
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM (24h)
  goalHours: number;
  wakeMode?: MorningWakeMode;
  busyBlocks?: BusyBlock[];
  skipped?: boolean;
}

const DAILY_PLAN_KEY = 'studyhub_daily_plan_v1';

export function getTodayIso(): string {
  return getLocalDateIso();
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
    busyBlocks: plan.busyBlocks ?? [],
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

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

function minutesToHhmm(totalMin: number): string {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(totalMin)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function mergeBusyIntervals(blocks: BusyBlock[], maxMin: number): [number, number][] {
  const raw: [number, number][] = [];
  for (const b of blocks) {
    const rs = toMinutes(b.start);
    const re = toMinutes(b.end);
    if (rs < 0 || re < 0) continue;
    const s = Math.max(0, Math.min(maxMin, rs));
    const e = Math.max(0, Math.min(maxMin, re));
    if (e > s) raw.push([s, e]);
  }
  raw.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const cur of raw) {
    if (merged.length === 0 || cur[0] > merged[merged.length - 1][1]) {
      merged.push([cur[0], cur[1]]);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], cur[1]);
    }
  }
  return merged;
}

export interface SmartPacingResult {
  completed: boolean;
  pastDeadline: boolean;
  behindPace: boolean;
  latestStartHhmm: string;
  remainingSeconds: number;
  freeMinutesUntil10Pm: number;
}

/**
 * Exact backward calculation from 10:00 PM skipping all user busy/unavailable blocks.
 * Example: 8h left, busy 17:00-19:00 -> 19:00-22:00 (3h) + 12:00-17:00 (5h) => resume by 12:00 PM!
 */
export function computeSmartPacing(
  goalHours: number,
  focusSeconds: number,
  busyBlocks: BusyBlock[] = [],
  nowDate: Date = new Date(),
): SmartPacingResult {
  const deadlineMin = 22 * 60; // 10:00 PM
  const goalSec = Math.max(0, Math.round(goalHours * 3600));
  const remSec = Math.max(0, goalSec - Math.max(0, Math.round(focusSeconds)));
  if (remSec <= 0) {
    return {
      completed: true,
      pastDeadline: false,
      behindPace: false,
      latestStartHhmm: '22:00',
      remainingSeconds: 0,
      freeMinutesUntil10Pm: 0,
    };
  }

  const nowMin = nowDate.getHours() * 60 + nowDate.getMinutes();
  const merged = mergeBusyIntervals(busyBlocks, deadlineMin);

  // Free minutes available between now and 10:00 PM after subtracting busy blocks
  let freeMin = 0;
  if (nowMin < deadlineMin) {
    let cursor = nowMin;
    for (const [s, e] of merged) {
      if (e <= cursor) continue;
      if (s > cursor) freeMin += s - cursor;
      cursor = Math.max(cursor, e);
    }
    if (cursor < deadlineMin) freeMin += deadlineMin - cursor;
  }

  // Walk backwards from 10:00 PM skipping busy blocks to find latest possible start minute
  let neededMin = Math.ceil(remSec / 60);
  let cursorBack = deadlineMin;
  for (let i = merged.length - 1; i >= 0; i--) {
    const [s, e] = merged[i];
    if (e < cursorBack) {
      const avail = cursorBack - e;
      if (avail >= neededMin) {
        cursorBack = cursorBack - neededMin;
        neededMin = 0;
        break;
      }
      neededMin -= avail;
      cursorBack = s;
    } else if (s < cursorBack) {
      cursorBack = s;
    }
  }
  const latestStartMin = neededMin > 0 ? Math.max(0, cursorBack - neededMin) : cursorBack;
  const pastDeadline = nowMin >= deadlineMin;
  const behindPace = !pastDeadline && (latestStartMin <= nowMin || neededMin > freeMin);

  return {
    completed: false,
    pastDeadline,
    behindPace,
    latestStartHhmm: minutesToHhmm(latestStartMin),
    remainingSeconds: remSec,
    freeMinutesUntil10Pm: freeMin,
  };
}

const QUICK_START_TIMES: { label: string; value: string }[] = [
  { label: '5:00 AM', value: '05:00' },
  { label: '6:00 AM', value: '06:00' },
  { label: '7:00 AM', value: '07:00' },
  { label: '8:00 AM', value: '08:00' },
  { label: '9:00 AM', value: '09:00' },
  { label: '10:00 AM', value: '10:00' },
];

const HOURS_12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => i);

function splitHhmm24(hhmm: string): { hour12: number; minute: number; period: 'AM' | 'PM' } {
  const [hRaw, mRaw] = hhmm.split(':');
  const h24 = Number(hRaw);
  const m = Number(mRaw);
  const safeH = Number.isNaN(h24) ? 6 : Math.max(0, Math.min(23, h24));
  const safeM = Number.isNaN(m) ? 0 : Math.max(0, Math.min(59, m));
  const period: 'AM' | 'PM' = safeH >= 12 ? 'PM' : 'AM';
  const hour12 = safeH % 12 === 0 ? 12 : safeH % 12;
  return { hour12, minute: safeM, period };
}

function joinHhmm24(hour12: number, minute: number, period: 'AM' | 'PM'): string {
  let h24 = hour12 % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(Math.max(0, Math.min(59, minute))).padStart(2, '0')}`;
}

function CustomTimePicker({
  value,
  onChange,
  compact = false,
  ariaLabel = 'Select time',
}: {
  value: string;
  onChange: (hhmm: string) => void;
  compact?: boolean;
  ariaLabel?: string;
}) {
  const { hour12, minute, period } = splitHhmm24(value);
  const selectStyle: React.CSSProperties = {
    border: '1px solid rgba(44,48,46,0.1)',
    borderRadius: 999,
    padding: compact ? '6px 8px' : '9px 10px',
    fontSize: compact ? 12.5 : 14,
    fontWeight: 700,
    background: '#F8F7F2',
    color: '#1E211F',
    outline: 'none',
    cursor: 'pointer',
    textAlign: 'center',
    fontVariantNumeric: 'tabular-nums',
  };

  return (
    <div
      aria-label={ariaLabel}
      style={{
        display: 'grid',
        gridTemplateColumns: compact ? '1fr auto 1fr auto' : '1fr auto 1fr 92px',
        alignItems: 'center',
        gap: compact ? 4 : 6,
        width: '100%',
      }}
    >
      <select
        aria-label={`${ariaLabel} hour`}
        value={hour12}
        onChange={(e) => onChange(joinHhmm24(Number(e.target.value), minute, period))}
        style={selectStyle}
      >
        {HOURS_12.map((h) => (
          <option key={h} value={h}>
            {String(h).padStart(2, '0')}
          </option>
        ))}
      </select>
      <span style={{ fontWeight: 800, color: '#575B54', fontSize: compact ? 12.5 : 15 }}>:</span>
      <select
        aria-label={`${ariaLabel} minute`}
        value={minute}
        onChange={(e) => onChange(joinHhmm24(hour12, Number(e.target.value), period))}
        style={selectStyle}
      >
        {MINUTES_60.map((m) => (
          <option key={m} value={m}>
            {String(m).padStart(2, '0')}
          </option>
        ))}
      </select>
      {compact ? (
        <button
          type="button"
          onClick={() => onChange(joinHhmm24(hour12, minute, period === 'AM' ? 'PM' : 'AM'))}
          style={{
            border: '1px solid rgba(245,170,8,0.45)',
            borderRadius: 999,
            padding: '6px 9px',
            fontSize: 11.5,
            fontWeight: 800,
            background: 'rgba(245,170,8,0.16)',
            color: '#9C6D00',
            cursor: 'pointer',
          }}
        >
          {period}
        </button>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 2,
            background: '#F0EFE9',
            borderRadius: 999,
            padding: 3,
          }}
        >
          {(['AM', 'PM'] as const).map((p) => {
            const active = period === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => onChange(joinHhmm24(hour12, minute, p))}
                style={{
                  border: 'none',
                  borderRadius: 999,
                  padding: '6px 0',
                  fontSize: 11.5,
                  fontWeight: 800,
                  background: active ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)' : 'transparent',
                  color: active ? '#1E211F' : '#6B6E6B',
                  cursor: 'pointer',
                }}
              >
                {p}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const QUICK_HOURS = [2, 4, 6, 8, 10, 12];

interface DailyPlanModalProps {
  existingPlan: DailyStudyPlan | null;
  focusSeconds: number;
  asPage?: boolean;
  onSave: (plan: DailyStudyPlan) => void;
  onSkip: () => void;
}

export function DailyPlanModal({
  existingPlan,
  focusSeconds,
  asPage = false,
  onSave,
  onSkip,
}: DailyPlanModalProps) {
  const lastSaved = existingPlan ?? loadDailyPlan();
  const [startTime, setStartTime] = useState(lastSaved?.startTime || '06:00');
  const [goalHours, setGoalHours] = useState(String(lastSaved?.goalHours || 6));
  const [wakeMode, setWakeMode] = useState<MorningWakeMode>(lastSaved?.wakeMode ?? 'alarm');
  const [busyBlocks, setBusyBlocks] = useState<BusyBlock[]>(lastSaved?.busyBlocks ?? []);
  const [busyStart, setBusyStart] = useState('13:00');
  const [busyEnd, setBusyEnd] = useState('14:00');
  const [busyLabel, setBusyLabel] = useState('');
  const [busyErr, setBusyErr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Sync form fields if cloud-saved plan arrives after mount (e.g. fresh reinstall / new device)
  useEffect(() => {
    if (!existingPlan) return;
    setStartTime(existingPlan.startTime || '06:00');
    setGoalHours(String(existingPlan.goalHours || 6));
    setWakeMode(existingPlan.wakeMode ?? 'alarm');
    setBusyBlocks(existingPlan.busyBlocks ?? []);
  }, [existingPlan]);

  const parsedHours = Number(goalHours);
  const goalSec = !Number.isNaN(parsedHours) && parsedHours > 0 ? parsedHours * 3600 : 0;
  const pct = goalSec > 0 ? Math.min(100, Math.round((focusSeconds / goalSec) * 100)) : 0;
  const pacing = computeSmartPacing(
    !Number.isNaN(parsedHours) && parsedHours > 0 ? parsedHours : 0,
    focusSeconds,
    busyBlocks,
  );

  const handleAddBusy = () => {
    setBusyErr(null);
    const s = toMinutes(busyStart);
    const e = toMinutes(busyEnd);
    if (s < 0 || e < 0 || e <= s) {
      setBusyErr('End time must be after start time');
      return;
    }
    const block: BusyBlock = {
      id: `b-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      start: busyStart,
      end: busyEnd,
      label: busyLabel.trim() || undefined,
    };
    setBusyBlocks((prev) =>
      [...prev, block].sort((a, b) => toMinutes(a.start) - toMinutes(b.start)),
    );
    setBusyLabel('');
  };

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
        busyBlocks,
        skipped: false,
      }),
    );
  };

  const formatHmShort = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
    return `${Math.max(1, m)}m`;
  };

  return (
    <div
      style={
        asPage
          ? {
              width: '100%',
              height: '100%',
              overflowY: 'auto',
              overflowX: 'hidden',
              background:
                'radial-gradient(115% 65% at 12% 0%, #f1e6b8 0%, rgba(241,230,184,0) 60%), radial-gradient(105% 70% at 92% 4%, #dceadf 0%, rgba(220,234,223,0) 58%), linear-gradient(180deg, #f4f1e6 0%, #eceee8 52%, #e6ebe3 100%)',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'center',
              padding: '18px 14px 28px',
            }
          : {
              position: 'fixed',
              inset: 0,
              background: 'rgba(30, 33, 31, 0.42)',
              backdropFilter: 'blur(5px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 70,
              padding: 14,
            }
      }
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: 'min(440px, 100%)',
          maxHeight: asPage ? undefined : '88dvh',
          overflowY: asPage ? undefined : 'auto',
          margin: asPage ? 'auto 0' : undefined,
          background:
            'radial-gradient(115% 65% at 12% 0%, #f1e6b8 0%, rgba(241,230,184,0) 60%), radial-gradient(105% 70% at 92% 4%, #dceadf 0%, rgba(220,234,223,0) 58%), linear-gradient(180deg, #f4f1e6 0%, #eceee8 52%, #e6ebe3 100%)',
          border: '1px solid rgba(44, 48, 46, 0.08)',
          borderRadius: 24,
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          boxShadow: asPage ? '0 10px 30px rgba(30, 33, 31, 0.08)' : '0 20px 50px rgba(30, 33, 31, 0.2)',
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

        {/* Live smart pacing summary */}
        {goalSec > 0 && (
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#4E7C57' }}>
                {pacing.completed
                  ? 'Goal completed!'
                  : pacing.pastDeadline
                    ? 'Past 10 PM target'
                    : pacing.behindPace
                      ? `Behind 10 PM pace`
                      : `Resume by ${formatTime12h(pacing.latestStartHhmm)}`}
              </span>
              <span className="mono-timer" style={{ fontSize: 11.5, color: '#1E211F' }}>
                {formatHms(focusSeconds)} / {parsedHours}h ({pct}%)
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
                  width: `${Math.max(focusSeconds > 0 ? 3 : 0, pct)}%`,
                  height: '100%',
                  borderRadius: 999,
                  background: pacing.completed
                    ? '#5D8A66'
                    : pacing.behindPace
                      ? '#C44E48'
                      : 'linear-gradient(90deg, #FFC424 0%, #F5AA08 100%)',
                }}
              />
            </div>
            {!pacing.completed && !pacing.pastDeadline && (
              <div style={{ fontSize: 11, fontWeight: 600, color: pacing.behindPace ? '#C44E48' : '#6B6E6B' }}>
                {formatHmShort(pacing.remainingSeconds)} left · {Math.floor(pacing.freeMinutesUntil10Pm / 60)}h{' '}
                {pacing.freeMinutesUntil10Pm % 60}m free before 10:00 PM
              </div>
            )}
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

          <CustomTimePicker
            value={startTime}
            ariaLabel="Morning start time"
            onChange={(val) => {
              setStartTime(val);
              if (error) setError(null);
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

        {/* Busy / Unavailable time blocks */}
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
            <span style={{ fontSize: 12.5, fontWeight: 700, color: '#575B54' }}>
              Busy times (can't study)
            </span>
            <span style={{ fontSize: 10.5, fontWeight: 700, color: '#7A7D77' }}>
              {busyBlocks.length} added
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 38, fontSize: 11, fontWeight: 700, color: '#6B6E6B', flexShrink: 0 }}>From</span>
              <CustomTimePicker
                compact
                ariaLabel="Busy start time"
                value={busyStart}
                onChange={(val) => {
                  setBusyStart(val);
                  setBusyErr(null);
                }}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 38, fontSize: 11, fontWeight: 700, color: '#6B6E6B', flexShrink: 0 }}>To</span>
              <CustomTimePicker
                compact
                ariaLabel="Busy end time"
                value={busyEnd}
                onChange={(val) => {
                  setBusyEnd(val);
                  setBusyErr(null);
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 7 }}>
            <input
              type="text"
              value={busyLabel}
              onChange={(e) => setBusyLabel(e.target.value)}
              placeholder="Label (e.g. Class, Dinner)"
              style={{
                flex: 1,
                minWidth: 0,
                border: '1px solid rgba(44,48,46,0.1)',
                borderRadius: 999,
                padding: '7px 12px',
                fontSize: 12,
                fontWeight: 600,
                background: '#F8F7F2',
                color: '#1E211F',
                outline: 'none',
              }}
            />
            <button
              type="button"
              onClick={handleAddBusy}
              style={{
                border: 'none',
                borderRadius: 999,
                padding: '7px 13px',
                fontSize: 12,
                fontWeight: 800,
                background: 'rgba(245,170,8,0.2)',
                color: '#9C6D00',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <Plus size={14} /> Add
            </button>
          </div>

          {busyErr && (
            <div style={{ fontSize: 11, fontWeight: 700, color: '#C44E48', paddingLeft: 4 }}>
              {busyErr}
            </div>
          )}

          {busyBlocks.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {busyBlocks.map((b) => (
                <div
                  key={b.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    background: '#F7F6F1',
                    borderRadius: 12,
                    padding: '6px 10px',
                    fontSize: 12,
                    fontWeight: 700,
                    color: '#1E211F',
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {formatTime12h(b.start)} – {formatTime12h(b.end)}
                    {b.label ? ` · ${b.label}` : ''}
                  </span>
                  <button
                    type="button"
                    aria-label="Remove busy time"
                    onClick={() => setBusyBlocks((prev) => prev.filter((item) => item.id !== b.id))}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: '#8D928C',
                      display: 'flex',
                      alignItems: 'center',
                      cursor: 'pointer',
                      padding: 2,
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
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
            {asPage ? 'Save & Enter Lobby' : 'Save Plan'}
          </button>
        </div>
      </form>
    </div>
  );
}
