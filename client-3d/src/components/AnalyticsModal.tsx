import { useMemo, useState } from 'react';
import { Award, Flame, Pencil, Plus, Trash2, TrendingDown, X } from 'lucide-react';
import { getLocalDateIso } from '../world/dateUtils';
import { formatHms, ZONE_META, ZoneType } from '../world/types';
import { BusyBlock, computeSmartPacing, formatTime12h } from './DailyPlanModal';
import { ExamResultRecord } from './ExamResultModal';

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
    const today = getLocalDateIso();
    const list = loadDailyHistory().filter((r) => r.date !== today);
    list.push({ date: today, focusSeconds, breakSeconds });
    list.sort((a, b) => a.date.localeCompare(b.date));
    const trimmed = list.slice(-90);
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export function replaceDailyHistory(records: DailyStudyRecord[]): void {
  try {
    const trimmed = [...records]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-90);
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
  const today = getLocalDateIso();
  if (isoDate === today) return 'Today';
  const y = getLocalDateIso(new Date(Date.now() - 86400000));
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
  goalHours?: number;
  busyBlocks?: BusyBlock[];
  examResults: ExamResultRecord[];
  onAddExam: () => void;
  onEditExam?: (exam: ExamResultRecord) => void;
  onDeleteExam: (id: string) => void;
  onClose: () => void;
}

export function AnalyticsModal({
  focusSeconds,
  breakSeconds,
  zoneSeconds,
  helperPoints,
  goalHours = 0,
  busyBlocks = [],
  examResults,
  onAddExam,
  onEditExam,
  onDeleteExam,
  onClose,
}: AnalyticsModalProps) {
  const [tab, setTab] = useState<'study' | 'exams'>('study');
  const maxZoneVal = Math.max(1, ...Object.values(zoneSeconds));
  const todayIso = getLocalDateIso();

  const examStats = useMemo(() => {
    if (examResults.length === 0) {
      return { count: 0, avgPct: 0, bestPct: 0 };
    }
    const pcts = examResults.map((e) => (e.totalMarks > 0 ? Math.round((e.marksObtained / e.totalMarks) * 100) : 0));
    const avgPct = Math.round(pcts.reduce((s, v) => s + v, 0) / pcts.length);
    const bestPct = Math.max(...pcts);
    return { count: examResults.length, avgPct, bestPct };
  }, [examResults]);

  const subjectAverages = useMemo(() => {
    const map = new Map<string, { label: string; sumGot: number; sumMax: number; count: number }>();
    for (const exam of examResults) {
      for (const s of exam.subjects ?? []) {
        if (!s || typeof s.subject !== 'string') continue;
        const key = s.subject.trim().toLowerCase();
        if (!key || !Number.isFinite(s.totalMarks) || s.totalMarks <= 0) continue;
        const cur = map.get(key) ?? { label: s.subject.trim(), sumGot: 0, sumMax: 0, count: 0 };
        cur.sumGot += s.marksObtained;
        cur.sumMax += s.totalMarks;
        cur.count += 1;
        map.set(key, cur);
      }
    }
    return Array.from(map.values())
      .map((v) => ({
        subject: v.label,
        avgPct: v.sumMax > 0 ? Math.round((v.sumGot / v.sumMax) * 100) : 0,
        sumGot: Math.round(v.sumGot * 100) / 100,
        sumMax: Math.round(v.sumMax * 100) / 100,
        count: v.count,
      }))
      .sort((a, b) => a.avgPct - b.avgPct);
  }, [examResults]);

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
        background: 'rgba(30, 33, 31, 0.38)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 55,
        padding: 14,
      }}
    >
      <div
        style={{
          width: 'min(580px, 100%)',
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
          boxShadow: '0 20px 50px rgba(30, 33, 31, 0.18)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: '#1E211F', letterSpacing: '-0.02em' }}>Stats</h2>
          <button
            onClick={onClose}
            style={{
              marginLeft: 'auto',
              border: '1px solid rgba(44, 48, 46, 0.08)',
              background: '#fff',
              borderRadius: 999,
              width: 34,
              height: 34,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 8px rgba(44,48,46,0.05)',
            }}
          >
            <X size={17} color="#1E211F" />
          </button>
        </div>

        {/* Clean 2-tab pill switcher */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 4,
            background: 'rgba(255,255,255,0.75)',
            border: '1px solid rgba(44,48,46,0.07)',
            borderRadius: 999,
            padding: 4,
          }}
        >
          {([
            { id: 'study', label: 'Study' },
            { id: 'exams', label: examResults.length > 0 ? `Exams (${examResults.length})` : 'Exams' },
          ] as const).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                style={{
                  border: 'none',
                  borderRadius: 999,
                  padding: '8px 12px',
                  fontSize: 13,
                  fontWeight: 700,
                  background: active
                    ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                    : 'transparent',
                  color: active ? '#1E211F' : '#575B54',
                  boxShadow: active ? '0 3px 10px rgba(245,170,8,0.24)' : 'none',
                  cursor: 'pointer',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {tab === 'exams' ? (
          <>
            {/* Exam summary pills */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
              {[
                { label: 'Written', val: `${examStats.count}`, dot: '#3B6E8C' },
                { label: 'Average', val: examStats.count > 0 ? `${examStats.avgPct}%` : '—', dot: '#F5AA08' },
                { label: 'Best', val: examStats.count > 0 ? `${examStats.bestPct}%` : '—', dot: '#5D8A66' },
              ].map((m) => (
                <div
                  key={m.label}
                  style={{
                    background: '#fff',
                    border: '1px solid rgba(44, 48, 46, 0.06)',
                    borderRadius: 18,
                    padding: '11px 12px',
                    boxShadow: '0 4px 12px rgba(44,48,46,0.04)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--ink-muted)' }}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: m.dot, flexShrink: 0 }} />
                    <span>{m.label}</span>
                  </div>
                  <div className="mono-timer" style={{ fontSize: 17, marginTop: 4 }}>
                    {m.val}
                  </div>
                </div>
              ))}
            </div>

            <button
              onClick={onAddExam}
              style={{
                border: 'none',
                borderRadius: 999,
                padding: '10px 16px',
                fontSize: 13,
                fontWeight: 800,
                background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
                color: '#1E211F',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                boxShadow: '0 5px 14px rgba(245,170,8,0.24)',
                cursor: 'pointer',
              }}
            >
              <Plus size={15} /> Log Exam Score
            </button>

            {subjectAverages.length > 0 && (
              <div
                style={{
                  background: '#fff',
                  border: '1px solid rgba(44, 48, 46, 0.06)',
                  borderRadius: 18,
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  boxShadow: '0 4px 12px rgba(44,48,46,0.04)',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700, color: '#1E211F' }}>
                  Subject-wise Performance
                </div>
                {subjectAverages.map((sa) => {
                  const barColor = sa.avgPct >= 75 ? '#5D8A66' : sa.avgPct >= 50 ? '#E0A81E' : '#C44E48';
                  return (
                    <div key={sa.subject}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 3, gap: 6 }}>
                        <span style={{ fontWeight: 700, color: '#1E211F' }}>
                          {sa.subject}
                          <span style={{ fontWeight: 600, color: '#7A7D77', marginLeft: 5 }}>
                            ({sa.count} exam{sa.count === 1 ? '' : 's'})
                          </span>
                        </span>
                        <span className="mono-timer" style={{ fontWeight: 700, color: barColor }}>
                          {sa.sumGot}/{sa.sumMax} · {sa.avgPct}%
                        </span>
                      </div>
                      <div style={{ height: 7, background: '#F2EFE6', borderRadius: 6, overflow: 'hidden' }}>
                        <div
                          style={{
                            height: '100%',
                            width: `${Math.min(100, Math.max(4, sa.avgPct))}%`,
                            background: barColor,
                            borderRadius: 6,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div
              style={{
                background: '#fff',
                border: '1px solid rgba(44, 48, 46, 0.06)',
                borderRadius: 18,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                boxShadow: '0 4px 12px rgba(44,48,46,0.04)',
              }}
            >
              {examResults.length === 0 ? (
                <div
                  style={{
                    padding: '22px 12px',
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 8,
                    color: '#6B6E6B',
                  }}
                >
                  <Award size={26} color="#D49A14" />
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: '#1E211F' }}>
                    No exams logged yet
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>
                    Scores appear after you exit Exam Hall.
                  </div>
                </div>
              ) : (
                examResults.map((exam) => {
                  const pct =
                    exam.totalMarks > 0
                      ? Math.round((exam.marksObtained / exam.totalMarks) * 100)
                      : 0;
                  const tone =
                    pct >= 75
                      ? { color: '#4E7C57', bg: 'rgba(93,138,102,0.14)' }
                      : pct >= 50
                        ? { color: '#9C6D00', bg: 'rgba(245,170,8,0.18)' }
                        : { color: '#C44E48', bg: 'rgba(196,78,72,0.12)' };
                  return (
                    <div
                      key={exam.id}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                        padding: '10px 10px',
                        borderRadius: 14,
                        background: '#F8F7F2',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 13.5,
                              fontWeight: 800,
                              color: '#1E211F',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {exam.examName}
                          </div>
                          <div style={{ fontSize: 11, fontWeight: 600, color: '#6B6E6B', marginTop: 2 }}>
                            {formatDayLabel(exam.date)}
                            {exam.durationSeconds > 0 ? ` · ${formatShortDuration(exam.durationSeconds)}` : ''}
                          </div>
                        </div>

                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div className="mono-timer" style={{ fontSize: 13, color: '#1E211F' }}>
                            {exam.marksObtained}/{exam.totalMarks}
                          </div>
                          <span
                            style={{
                              display: 'inline-block',
                              marginTop: 2,
                              fontSize: 10.5,
                              fontWeight: 800,
                              color: tone.color,
                              background: tone.bg,
                              padding: '1px 7px',
                              borderRadius: 999,
                            }}
                          >
                            {pct}%
                          </span>
                        </div>

                        {onEditExam && (
                          <button
                            onClick={() => onEditExam(exam)}
                            aria-label={`Edit ${exam.examName}`}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: '#6B7278',
                              padding: 4,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              flexShrink: 0,
                            }}
                          >
                            <Pencil size={14} />
                          </button>
                        )}
                        <button
                          onClick={() => onDeleteExam(exam.id)}
                          aria-label={`Delete ${exam.examName}`}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: '#9BA09A',
                            padding: 4,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      {exam.subjects && exam.subjects.length > 0 && (
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          {exam.subjects.map((sub, si) => {
                            const subPct = sub.totalMarks > 0 ? Math.round((sub.marksObtained / sub.totalMarks) * 100) : 0;
                            const subColor = subPct >= 75 ? '#4E7C57' : subPct >= 50 ? '#9C6D00' : '#C44E48';
                            return (
                              <span
                                key={`${exam.id}-${sub.subject}-${si}`}
                                style={{
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: 999,
                                  background: '#fff',
                                  border: '1px solid rgba(44,48,46,0.08)',
                                  color: '#2C302E',
                                }}
                              >
                                {sub.subject}: <span className="mono-timer" style={{ color: subColor }}>{sub.marksObtained}/{sub.totalMarks}</span>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : (
          <>
        {/* Today summary */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {[
            { label: 'Focus', val: formatHms(focusSeconds), dot: '#F5AA08' },
            { label: 'Breaks', val: formatHms(breakSeconds), dot: '#D98245' },
            { label: 'Points', val: `${helperPoints}`, dot: '#5D8A66' },
          ].map((m) => (
            <div
              key={m.label}
              style={{
                background: '#fff',
                border: '1px solid rgba(44, 48, 46, 0.06)',
                borderRadius: 18,
                padding: '11px 12px',
                boxShadow: '0 4px 12px rgba(44,48,46,0.04)',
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

        {/* Daily Goal Progress */}
        {goalHours > 0 && (() => {
          const goalSec = goalHours * 3600;
          const pct = Math.min(100, Math.round((focusSeconds / goalSec) * 100));
          return (
            <div
              style={{
                background: '#fff',
                border: '1px solid rgba(44, 48, 46, 0.06)',
                borderRadius: 16,
                padding: '10px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                boxShadow: '0 4px 12px rgba(44,48,46,0.04)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#4E7C57' }}>
                  Daily Goal · {pct}%
                </span>
                <span className="mono-timer" style={{ fontSize: 11.5, color: '#1E211F' }}>
                  {formatHms(focusSeconds)} / {goalHours}h
                </span>
              </div>
              <div style={{ height: 7, borderRadius: 999, background: 'rgba(44,48,46,0.08)', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${Math.max(focusSeconds > 0 ? 3 : 0, pct)}%`,
                    borderRadius: 999,
                    background: pct >= 100 ? '#5D8A66' : 'linear-gradient(90deg, #FFC424 0%, #F5AA08 100%)',
                  }}
                />
              </div>
              <div style={{ fontSize: 11, fontWeight: 600, color: pct >= 100 ? '#4E7C57' : '#6B6E6B' }}>
                {(() => {
                  const pacing = computeSmartPacing(goalHours, focusSeconds, busyBlocks);
                  if (pacing.completed) return 'Goal completed today!';
                  if (pacing.pastDeadline) return `${formatShortDuration(pacing.remainingSeconds)} remaining`;
                  const freeH = Math.floor(pacing.freeMinutesUntil10Pm / 60);
                  const freeM = pacing.freeMinutesUntil10Pm % 60;
                  if (pacing.behindPace) {
                    return `${formatShortDuration(pacing.remainingSeconds)} left · behind 10 PM pace (${freeH}h ${freeM}m free)`;
                  }
                  return `${formatShortDuration(pacing.remainingSeconds)} left · resume by ${formatTime12h(pacing.latestStartHhmm)} for 10 PM`;
                })()}
              </div>
            </div>
          );
        })()}

        {/* Productivity Highlights */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
          <div
            style={{
              background: '#fff',
              border: '1px solid rgba(93, 138, 102, 0.28)',
              borderRadius: 18,
              padding: 12,
              boxShadow: '0 4px 12px rgba(44,48,46,0.04)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, color: '#4E7C57' }}>
              <Flame size={14} /> Best Day
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4, color: '#1E211F' }}>
              {bestDay.focusSeconds > 0 ? formatDayLabel(bestDay.date) : 'No sessions yet'}
            </div>
            <div className="mono-timer" style={{ fontSize: 12, color: '#73766E', marginTop: 2 }}>
              {bestDay.focusSeconds > 0 ? formatHms(bestDay.focusSeconds) : '—'}
            </div>
          </div>

          <div
            style={{
              background: '#fff',
              border: '1px solid rgba(245, 170, 8, 0.35)',
              borderRadius: 18,
              padding: 12,
              boxShadow: '0 4px 12px rgba(44,48,46,0.04)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, color: '#C48A06' }}>
              <TrendingDown size={14} /> Lowest Day
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4, color: '#1E211F' }}>
              {lackingDay.date !== bestDay.date || lackingDay.focusSeconds === 0
                ? formatDayLabel(lackingDay.date)
                : 'Only 1 day'}
            </div>
            <div className="mono-timer" style={{ fontSize: 12, color: '#73766E', marginTop: 2 }}>
              {lackingDay.focusSeconds > 0 ? formatHms(lackingDay.focusSeconds) : '0s'}
            </div>
          </div>
        </div>

        {/* Last 7 Days Bar Chart */}
        <div
          style={{
            background: '#fff',
            border: '1px solid rgba(44, 48, 46, 0.06)',
            borderRadius: 18,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            boxShadow: '0 4px 12px rgba(44,48,46,0.04)',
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
            background: '#fff',
            border: '1px solid rgba(44, 48, 46, 0.06)',
            borderRadius: 18,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            boxShadow: '0 4px 12px rgba(44,48,46,0.04)',
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 2 }}>Daily Log</div>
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
            background: '#fff',
            border: '1px solid rgba(44, 48, 46, 0.06)',
            borderRadius: 18,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            boxShadow: '0 4px 12px rgba(44,48,46,0.04)',
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700 }}>By Room</div>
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
          </>
        )}
      </div>
    </div>
  );
}
