import { useState } from 'react';
import { Award, X } from 'lucide-react';

export interface ExamResultRecord {
  id: string;
  examName: string;
  marksObtained: number;
  totalMarks: number;
  durationSeconds: number;
  date: string; // YYYY-MM-DD
  createdAt: number;
}

const EXAM_RESULTS_KEY = 'studyhub_exam_results_v1';

export function loadExamResults(): ExamResultRecord[] {
  try {
    const raw = window.localStorage.getItem(EXAM_RESULTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ExamResultRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveExamResult(entry: Omit<ExamResultRecord, 'id' | 'date' | 'createdAt'>): ExamResultRecord[] {
  const record: ExamResultRecord = {
    id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    examName: entry.examName.trim(),
    marksObtained: entry.marksObtained,
    totalMarks: entry.totalMarks,
    durationSeconds: entry.durationSeconds,
    date: new Date().toISOString().slice(0, 10),
    createdAt: Date.now(),
  };
  const next = [record, ...loadExamResults()].slice(0, 200);
  try {
    window.localStorage.setItem(EXAM_RESULTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deleteExamResult(id: string): ExamResultRecord[] {
  const next = loadExamResults().filter((r) => r.id !== id);
  try {
    window.localStorage.setItem(EXAM_RESULTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function replaceExamResults(records: ExamResultRecord[]): void {
  try {
    const sorted = [...records].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    window.localStorage.setItem(EXAM_RESULTS_KEY, JSON.stringify(sorted.slice(0, 200)));
  } catch {
    // Ignore storage quota errors
  }
}

interface ExamResultModalProps {
  defaultExamHint?: string;
  durationSeconds?: number;
  onSave: (entry: Omit<ExamResultRecord, 'id' | 'date' | 'createdAt'>) => void;
  onSkip: () => void;
}

export function ExamResultModal({
  defaultExamHint,
  durationSeconds = 0,
  onSave,
  onSkip,
}: ExamResultModalProps) {
  const initialSec = Math.max(0, Math.round(durationSeconds));
  const [examName, setExamName] = useState('');
  const [marks, setMarks] = useState('');
  const [total, setTotal] = useState('100');
  const [hours, setHours] = useState(String(Math.floor(initialSec / 3600)));
  const [minutes, setMinutes] = useState(String(Math.floor((initialSec % 3600) / 60)));
  const [seconds, setSeconds] = useState(String(initialSec % 60));
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = examName.trim();
    const obtained = Number(marks);
    const max = Number(total);
    const h = Math.max(0, Math.floor(Number(hours) || 0));
    const m = Math.max(0, Math.floor(Number(minutes) || 0));
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    const finalDuration = h * 3600 + m * 60 + s;
    if (!trimmed) {
      setError('Enter exam name');
      return;
    }
    if (marks.trim() === '' || Number.isNaN(obtained) || obtained < 0) {
      setError('Enter valid marks');
      return;
    }
    if (Number.isNaN(max) || max <= 0) {
      setError('Total marks must be > 0');
      return;
    }
    if (obtained > max) {
      setError('Marks cannot exceed total');
      return;
    }
    onSave({
      examName: trimmed,
      marksObtained: obtained,
      totalMarks: max,
      durationSeconds: finalDuration,
    });
  };

  const suggestions = [
    defaultExamHint ? `${defaultExamHint} Mock` : null,
    'Mock Test',
    'Practice Quiz',
  ].filter((v, i, arr): v is string => Boolean(v) && arr.indexOf(v) === i);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(30, 33, 31, 0.44)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 75,
        padding: 14,
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: 'min(420px, 100%)',
          background:
            'radial-gradient(115% 65% at 12% 0%, #f1e6b8 0%, rgba(241,230,184,0) 60%), radial-gradient(105% 70% at 92% 4%, #dceadf 0%, rgba(220,234,223,0) 58%), linear-gradient(180deg, #f4f1e6 0%, #eceee8 52%, #e6ebe3 100%)',
          border: '1px solid rgba(44, 48, 46, 0.08)',
          borderRadius: 24,
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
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
            <Award size={19} color="#D49A14" />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#1E211F' }}>
              Log Exam Score
            </h3>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Skip"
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: '#575B54' }}>
              Which exam?
            </label>
            <input
              type="text"
              value={examName}
              onChange={(e) => {
                setExamName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. SSC Mock 1"
              autoFocus
              style={{
                width: '100%',
                border: '1.5px solid rgba(44,48,46,0.1)',
                borderRadius: 999,
                padding: '10px 14px',
                fontSize: 13.5,
                fontWeight: 600,
                background: '#F8F7F2',
                color: '#1E211F',
                outline: 'none',
              }}
            />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setExamName(s);
                    if (error) setError(null);
                  }}
                  style={{
                    border: '1px solid rgba(44,48,46,0.09)',
                    borderRadius: 999,
                    padding: '4px 10px',
                    fontSize: 11,
                    fontWeight: 700,
                    background: examName === s ? 'rgba(245,170,8,0.18)' : '#F5F4EE',
                    color: examName === s ? '#9C6D00' : '#575B54',
                    cursor: 'pointer',
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: '#575B54' }}>
                Marks obtained
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={marks}
                onChange={(e) => {
                  setMarks(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="0"
                style={{
                  width: '100%',
                  border: '1.5px solid rgba(44,48,46,0.1)',
                  borderRadius: 999,
                  padding: '10px 14px',
                  fontSize: 14,
                  fontWeight: 700,
                  background: '#F8F7F2',
                  color: '#1E211F',
                  outline: 'none',
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: '#575B54' }}>
                Out of
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="1"
                value={total}
                onChange={(e) => {
                  setTotal(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="100"
                style={{
                  width: '100%',
                  border: '1.5px solid rgba(44,48,46,0.1)',
                  borderRadius: 999,
                  padding: '10px 14px',
                  fontSize: 14,
                  fontWeight: 700,
                  background: '#F8F7F2',
                  color: '#1E211F',
                  outline: 'none',
                  fontVariantNumeric: 'tabular-nums',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: '#575B54' }}>
                Time taken
              </label>
              {initialSec > 0 && (
                <span style={{ fontSize: 10.5, fontWeight: 700, color: '#4E7C57' }}>
                  Auto from seat
                </span>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
              {[
                { label: 'hr', value: hours, onChange: setHours, max: 24 },
                { label: 'min', value: minutes, onChange: setMinutes, max: 59 },
                { label: 'sec', value: seconds, onChange: setSeconds, max: 59 },
              ].map((field) => (
                <div
                  key={field.label}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    background: '#F8F7F2',
                    border: '1.5px solid rgba(44,48,46,0.1)',
                    borderRadius: 999,
                    padding: '7px 10px',
                  }}
                >
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max={field.max}
                    value={field.value}
                    onChange={(e) => {
                      field.onChange(e.target.value);
                      if (error) setError(null);
                    }}
                    style={{
                      width: '100%',
                      border: 'none',
                      background: 'transparent',
                      fontSize: 13.5,
                      fontWeight: 700,
                      color: '#1E211F',
                      outline: 'none',
                      textAlign: 'center',
                      fontVariantNumeric: 'tabular-nums',
                      padding: 0,
                    }}
                  />
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#7A7D77', flexShrink: 0 }}>
                    {field.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div style={{ fontSize: 12, fontWeight: 700, color: '#C44E48', paddingLeft: 4 }}>
              {error}
            </div>
          )}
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
            Skip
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
            Save Result
          </button>
        </div>
      </form>
    </div>
  );
}
