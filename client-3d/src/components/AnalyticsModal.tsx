import { useMemo } from 'react';
import { Flame, TrendingDown, X } from 'lucide-react';
import { formatHms, ZONE_META, ZoneType } from '../world/types';

export interface DailyStudyRecord {
  date: string; // YYYY-MM-DD
  focusSeconds: number;
  breakSeconds: number;
}

const HISTORY_KEY = 'studyhub_daily_history_v1';

export function loadDailyHistory(): DailyStudyRecord[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DailyStudyRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTodayToHistory(focusSeconds: number, breakSeconds: number): void {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const list = loadDailyHistory().filter((r) => r.date !== today);
    list.push({ date: today, focusSeconds, breakSeconds });
    list.sort((a, b) => a.date.localeCompare(b.date));
    const trimmed = list.slice(-30);
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

function formatShortDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}

function formatDayLabel(isoDate: string): string {
  const today = new Date().toISOString().slice(0, 10);
  if (isoDate === today) return 'Today';
  const y = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (isoDate === y) return 'Yesterday';
  const d = new Date(`${isoDate}T00:00:00`);
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatWeekdayShort(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  return d.toLocaleDateString(undefined, { weekday: 'short' });
}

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
  const maxZoneVal = Math.max(1, ...Object.values(zoneSeconds));
  const todayIso = new Date().toISOString().slice(0, 10);

  const { last7Days, bestDay, lackingDay, maxDayFocus, avgFocus } = useMemo(() => {
    const history = loadDailyHistory();
    const byDate = new Map<string, DailyStudyRecord>();
    for (const r of history) byDate.set(r.date, r);
    // Always reflect live today values
    byDate.set(todayIso, { date: todayIso, focusSeconds, breakSeconds });

    const days: DailyStudyRecord[] = [];
    for (let i = 6; i >= 0; i--) {
      const iso = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      days.push(byDate.get(iso) ?? { date: iso, focusSeconds: 0, breakSeconds: 0 });
    }

    const activeDays = days.filter((d) => d.focusSeconds > 0 || d.breakSeconds > 0);
    const pool = activeDays.length > 0 ? activeDays : days;
    let best = pool[0];
    let lacking = pool[0];
    for (const d of pool) {
      if (d.focusSeconds > best.focusSeconds) best = d;
      if (d.focusSeconds < lacking.focusSeconds) lacking = d;
    }
    const maxF = Math.max(1, ...days.map((d) => d.focusSeconds));
    const avg =
      activeDays.length > 0
        ? Math.round(activeDays.reduce((sum, d) => sum + d.focusSeconds, 0) / activeDays.length)
        : 0;

    return { last7Days: days, bestDay: best, lackingDay: lacking, maxDayFocus: maxF, avgFocus: avg };
  }, [focusSeconds, breakSeconds, todayIso]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(44, 48, 46, 0.36)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 55,
        padding:
          'calc(10px + env(safe-area-inset-top, 0px)) 10px calc(10px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <div
        style={{
          width: 'min(660px, 100%)',
          maxHeight: '90dvh',
          overflowY: 'auto',
          background: 'var(--paper)',
          border: '1.5px solid var(--border)',
          borderRadius: 18,
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div>
            <h2 style={{ fontSize: 17, fontWeight: 700 }}>Study Stats & Daily Progress</h2>
            <p style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
              Daily focus history, peak days, and where to improve
            </p>
          </div>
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

        {/* Today summary */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {[
            { label: "Today's Focus", val: formatHms(focusSeconds), dot: 'var(--slate)' },
            { label: "Today's Breaks", val: formatHms(breakSeconds), dot: 'var(--terracotta)' },
            { label: 'Helper Karma', val: `${helperPoints} pts`, dot: 'var(--sage)' },
          ].map((m) => (
            <div
              key={m.label}
              style={{
                background: 'var(--card-elevated)',
                border: '1.5px solid var(--border)',
                borderRadius: 12,
                padding: '10px 10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--ink-muted)' }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: m.dot, flexShrink: 0 }} />
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.label}</span>
              </div>
              <div className="mono-timer" style={{ fontSize: 16, marginTop: 4 }}>
                {m.val}
              </div>
            </div>
          ))}
        </div>

        {/* Productivity Highlights */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
          <div
            style={{
              background: 'rgba(93, 138, 102, 0.12)',
              border: '1.5px solid rgba(93, 138, 102, 0.4)',
              borderRadius: 12,
              padding: 11,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, color: 'var(--sage)' }}>
              <Flame size={14} /> Most Productive Day
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4 }}>
              {bestDay.focusSeconds > 0 ? formatDayLabel(bestDay.date) : 'No sessions yet'}
            </div>
            <div className="mono-timer" style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
              {bestDay.focusSeconds > 0 ? `${formatHms(bestDay.focusSeconds)} focused` : 'Start studying to track'}
            </div>
          </div>

          <div
            style={{
              background: 'rgba(217, 130, 69, 0.12)',
              border: '1.5px solid rgba(217, 130, 69, 0.4)',
              borderRadius: 12,
              padding: 11,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, color: 'var(--terracotta)' }}>
              <TrendingDown size={14} /> Lacking / Lowest Day
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4 }}>
              {lackingDay.date !== bestDay.date || lackingDay.focusSeconds === 0
                ? formatDayLabel(lackingDay.date)
                : 'Only 1 active day'}
            </div>
            <div className="mono-timer" style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
              {lackingDay.focusSeconds > 0 ? `${formatHms(lackingDay.focusSeconds)} focused` : '0s focused so far'}
            </div>
          </div>
        </div>

        {/* Last 7 Days Bar Chart */}
        <div
          style={{
            background: 'var(--card-elevated)',
            border: '1.5px solid var(--border)',
            borderRadius: 12,
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 700 }}>Last 7 Days Focus</span>
            <span style={{ fontSize: 11, color: 'var(--ink-muted)', fontWeight: 600 }}>
              Avg: {formatShortDuration(avgFocus)}/day
            </span>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
              gap: 6,
              alignItems: 'end',
              height: 96,
              paddingTop: 14,
            }}
          >
            {last7Days.map((day) => {
              const pct = day.focusSeconds > 0 ? Math.max(10, (day.focusSeconds / maxDayFocus) * 100) : 4;
              const isToday = day.date === todayIso;
              const isBest = day.focusSeconds > 0 && day.date === bestDay.date;
              const barColor = isBest ? 'var(--sage)' : isToday ? 'var(--slate)' : '#c7baa7';
              return (
                <div
                  key={day.date}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                    height: '100%',
                    justifyContent: 'flex-end',
                  }}
                >
                  <span style={{ fontSize: 9.5, fontWeight: 700, color: 'var(--ink-muted)' }}>
                    {day.focusSeconds > 0 ? formatShortDuration(day.focusSeconds) : '—'}
                  </span>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 32,
                      height: `${pct}%`,
                      background: barColor,
                      borderRadius: '6px 6px 3px 3px',
                    }}
                  />
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: isToday ? 800 : 600,
                      color: isToday ? 'var(--ink)' : 'var(--ink-muted)',
                    }}
                  >
                    {isToday ? 'Today' : formatWeekdayShort(day.date)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Daily Breakdown Table */}
        <div
          style={{
            background: 'var(--card-elevated)',
            border: '1.5px solid var(--border)',
            borderRadius: 12,
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 2 }}>Day-by-Day Breakdown</div>
          {[...last7Days].reverse().map((day) => {
            const status =
              day.focusSeconds === 0
                ? { label: 'Missed', color: 'var(--danger)', bg: 'rgba(196,78,72,0.12)' }
                : day.date === bestDay.date
                  ? { label: 'Peak', color: 'var(--sage)', bg: 'rgba(93,138,102,0.15)' }
                  : avgFocus > 0 && day.focusSeconds < avgFocus * 0.7
                    ? { label: 'Low', color: 'var(--terracotta)', bg: 'rgba(217,130,69,0.14)' }
                    : { label: 'Steady', color: 'var(--slate)', bg: 'rgba(59,110,140,0.12)' };
            return (
              <div
                key={day.date}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 8px',
                  borderRadius: 8,
                  background: day.date === todayIso ? 'rgba(59,110,140,0.06)' : 'transparent',
                  fontSize: 12,
                  gap: 8,
                }}
              >
                <span style={{ fontWeight: day.date === todayIso ? 700 : 600, minWidth: 88 }}>
                  {formatDayLabel(day.date)}
                </span>
                <span className="mono-timer" style={{ fontSize: 11.5, color: 'var(--ink)' }}>
                  {formatHms(day.focusSeconds)}
                </span>
                <span className="mono-timer" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  +{formatShortDuration(day.breakSeconds)} brk
                </span>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    color: status.color,
                    background: status.bg,
                    padding: '2px 7px',
                    borderRadius: 99,
                    minWidth: 46,
                    textAlign: 'center',
                  }}
                >
                  {status.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Time by Study Space */}
        <div
          style={{
            background: 'var(--card-elevated)',
            border: '1.5px solid var(--border)',
            borderRadius: 12,
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700 }}>Time by Study Space (Today)</div>
          {(['EXAM_HALL', 'STUDY_CENTER', 'DOUBT_CENTER', 'CO_STUDY', 'MEETING_ROOM', 'LOUNGE'] as ZoneType[]).map(
            (z) => {
              const s = zoneSeconds[z] ?? 0;
              return (
                <div key={z}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 3 }}>
                    <span style={{ fontWeight: 600 }}>{ZONE_META[z].label}</span>
                    <span className="mono-timer">{formatHms(s)}</span>
                  </div>
                  <div style={{ height: 7, background: 'var(--card)', borderRadius: 6, overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.max(s > 0 ? 4 : 0, (s / maxZoneVal) * 100)}%`,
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
