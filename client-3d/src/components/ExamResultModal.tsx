import { useEffect, useMemo, useState } from 'react';
import { Award, Plus, Trash2, X } from 'lucide-react';
import { getLocalDateIso } from '../world/dateUtils';

export interface ExamSubjectScore {
  subject: string;
  marksObtained: number;
  totalMarks: number;
}

export interface ExamResultRecord {
  id: string;
  examName: string;
  marksObtained: number;
  totalMarks: number;
  durationSeconds: number;
  subjects?: ExamSubjectScore[];
  date: string; // YYYY-MM-DD
  createdAt: number;
}

const EXAM_RESULTS_KEY = 'studyhub_exam_results_v1';
const QUICK_SUBJECTS = [
  'English',
  'Maths',
  'Reasoning',
  'General Knowledge',
  'Science',
  'Current Affairs',
];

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

export function saveExamResult(
  entry: Omit<ExamResultRecord, 'id' | 'date' | 'createdAt'>,
  existing?: Pick<ExamResultRecord, 'id' | 'date' | 'createdAt'>,
): { list: ExamResultRecord[]; saved: ExamResultRecord } {
  const record: ExamResultRecord = {
    id: existing?.id ?? `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    examName: entry.examName.trim(),
    marksObtained: entry.marksObtained,
    totalMarks: entry.totalMarks,
    durationSeconds: entry.durationSeconds,
    subjects: entry.subjects && entry.subjects.length > 0 ? entry.subjects : undefined,
    date: existing?.date ?? getLocalDateIso(),
    createdAt: existing?.createdAt ?? Date.now(),
  };
  const current = loadExamResults();
  const next = existing
    ? current.map((r) => (r.id === existing.id ? record : r))
    : [record, ...current].slice(0, 200);
  try {
    window.localStorage.setItem(EXAM_RESULTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return { list: next, saved: record };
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

interface SubjectRowDraft {
  key: string;
  subject: string;
  marks: string;
  total: string;
}

interface ExamResultModalProps {
  defaultExamHint?: string;
  durationSeconds?: number;
  initialRecord?: ExamResultRecord | null;
  onSave: (
    entry: Omit<ExamResultRecord, 'id' | 'date' | 'createdAt'>,
    opts: { keepOpen: boolean; existing?: Pick<ExamResultRecord, 'id' | 'date' | 'createdAt'> },
  ) => void;
  onSkip: () => void;
}

export function ExamResultModal({
  defaultExamHint,
  durationSeconds = 0,
  initialRecord = null,
  onSave,
  onSkip,
}: ExamResultModalProps) {
  const isEditing = Boolean(initialRecord);
  const initialSec = Math.max(0, Math.round(initialRecord?.durationSeconds ?? durationSeconds));

  const [examName, setExamName] = useState(initialRecord?.examName ?? '');
  const [marks, setMarks] = useState(initialRecord ? String(initialRecord.marksObtained) : '');
  const [total, setTotal] = useState(initialRecord ? String(initialRecord.totalMarks) : '100');
  const [hours, setHours] = useState(String(Math.floor(initialSec / 3600)));
  const [minutes, setMinutes] = useState(String(Math.floor((initialSec % 3600) / 60)));
  const [seconds, setSeconds] = useState(String(initialSec % 60));
  const [subjectRows, setSubjectRows] = useState<SubjectRowDraft[]>(() =>
    (initialRecord?.subjects ?? []).map((s, idx) => ({
      key: `sub-${idx}-${s.subject}`,
      subject: s.subject,
      marks: String(s.marksObtained),
      total: String(s.totalMarks),
    })),
  );
  const [savedCount, setSavedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sec = Math.max(0, Math.round(initialRecord?.durationSeconds ?? durationSeconds));
    setExamName(initialRecord?.examName ?? '');
    setMarks(initialRecord ? String(initialRecord.marksObtained) : '');
    setTotal(initialRecord ? String(initialRecord.totalMarks) : '100');
    setHours(String(Math.floor(sec / 3600)));
    setMinutes(String(Math.floor((sec % 3600) / 60)));
    setSeconds(String(sec % 60));
    setSubjectRows(
      (initialRecord?.subjects ?? []).map((s, idx) => ({
        key: `sub-${idx}-${s.subject}`,
        subject: s.subject,
        marks: String(s.marksObtained),
        total: String(s.totalMarks),
      })),
    );
    setError(null);
  }, [initialRecord, durationSeconds]);

  const hasSubjectRows = subjectRows.length > 0;

  const subjectTotals = useMemo(() => {
    if (!hasSubjectRows) return null;
    let sumMarks = 0;
    let sumTotal = 0;
    let validCount = 0;
    for (const row of subjectRows) {
      const m = Number(row.marks);
      const t = Number(row.total);
      if (row.total.trim() !== '' && Number.isFinite(t) && t > 0) {
        sumTotal += t;
        validCount += 1;
        if (row.marks.trim() !== '' && Number.isFinite(m) && m >= 0) {
          sumMarks += m;
        }
      }
    }
    return { sumMarks, sumTotal, validCount };
  }, [subjectRows, hasSubjectRows]);

  const addSubjectRow = (name = '') => {
    setError(null);
    setSubjectRows((prev) => [
      ...prev,
      {
        key: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        subject: name,
        marks: '',
        total: '25',
      },
    ]);
  };

  const resetFormForNextExam = () => {
    setExamName('');
    setMarks('');
    setTotal('100');
    setHours('0');
    setMinutes('0');
    setSeconds('0');
    setSubjectRows([]);
    setError(null);
  };

  const validateAndSubmit = (keepOpen: boolean) => {
    const trimmed = examName.trim();
    if (!trimmed) {
      setError('Enter exam name');
      return;
    }

    const h = Math.max(0, Math.floor(Number(hours) || 0));
    const m = Math.max(0, Math.floor(Number(minutes) || 0));
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    const finalDuration = h * 3600 + m * 60 + s;

    let finalSubjects: ExamSubjectScore[] | undefined;
    let obtained = Number(marks);
    let max = Number(total);

    if (subjectRows.length > 0) {
      const parsed: ExamSubjectScore[] = [];
      for (const row of subjectRows) {
        const subName = row.subject.trim();
        const sm = Number(row.marks);
        const st = Number(row.total);
        if (!subName) {
          setError('Enter a name for every subject row (or remove empty rows)');
          return;
        }
        if (row.marks.trim() === '' || Number.isNaN(sm) || sm < 0) {
          setError(`Enter valid marks for ${subName}`);
          return;
        }
        if (Number.isNaN(st) || st <= 0) {
          setError(`Total marks for ${subName} must be > 0`);
          return;
        }
        if (sm > st) {
          setError(`${subName} marks cannot exceed its total (${st})`);
          return;
        }
        parsed.push({ subject: subName, marksObtained: sm, totalMarks: st });
      }
      finalSubjects = parsed;
      obtained = parsed.reduce((acc, r) => acc + r.marksObtained, 0);
      max = parsed.reduce((acc, r) => acc + r.totalMarks, 0);
    } else {
      if (marks.trim() === '' || !Number.isFinite(obtained) || obtained < 0) {
        setError('Enter valid marks');
        return;
      }
      if (!Number.isFinite(max) || Math.round(max * 100) / 100 <= 0) {
        setError('Total marks must be > 0');
        return;
      }
      if (obtained > max) {
        setError('Marks cannot exceed total');
        return;
      }
    }

    onSave(
      {
        examName: trimmed,
        marksObtained: Math.round(obtained * 100) / 100,
        totalMarks: Math.round(max * 100) / 100,
        durationSeconds: finalDuration,
        subjects: finalSubjects,
      },
      {
        keepOpen,
        existing: initialRecord
          ? { id: initialRecord.id, date: initialRecord.date, createdAt: initialRecord.createdAt }
          : undefined,
      },
    );

    if (keepOpen) {
      setSavedCount((c) => c + 1);
      resetFormForNextExam();
    }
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
        onSubmit={(e) => {
          e.preventDefault();
          validateAndSubmit(false);
        }}
        style={{
          width: 'min(480px, 100%)',
          maxHeight: '90dvh',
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
            <Award size={19} color="#D49A14" />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#1E211F' }}>
              {isEditing ? 'Edit Exam Score' : 'Log Exam Score'}
            </h3>
            {savedCount > 0 && !isEditing && (
              <div style={{ fontSize: 11.5, fontWeight: 700, color: '#4E7C57' }}>
                Saved {savedCount} exam{savedCount === 1 ? '' : 's'} — add next below
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Close"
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
            {!isEditing && (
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
            )}
          </div>

          {/* Subject-wise Breakdown Section */}
          <div
            style={{
              background: '#F8F7F2',
              borderRadius: 14,
              padding: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              border: '1px solid rgba(44,48,46,0.06)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#3F4441' }}>
                Subjects breakdown (optional)
              </span>
              <button
                type="button"
                onClick={() => addSubjectRow('')}
                style={{
                  border: '1px solid rgba(59,110,140,0.32)',
                  background: '#fff',
                  color: 'var(--slate)',
                  borderRadius: 999,
                  padding: '4px 10px',
                  fontSize: 11,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  cursor: 'pointer',
                }}
              >
                <Plus size={12} /> Add Subject
              </button>
            </div>

            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              {QUICK_SUBJECTS.filter(
                (q) => !subjectRows.some((r) => r.subject.trim().toLowerCase() === q.toLowerCase()),
              ).map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => addSubjectRow(subj)}
                  style={{
                    border: '1px solid rgba(44,48,46,0.1)',
                    background: '#fff',
                    color: '#575B54',
                    borderRadius: 999,
                    padding: '3px 9px',
                    fontSize: 10.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  + {subj}
                </button>
              ))}
            </div>

            {subjectRows.map((row) => (
              <div
                key={row.key}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1.6fr 0.8fr 0.8fr auto',
                  gap: 6,
                  alignItems: 'center',
                }}
              >
                <input
                  type="text"
                  value={row.subject}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSubjectRows((prev) =>
                      prev.map((r) => (r.key === row.key ? { ...r, subject: val } : r)),
                    );
                    if (error) setError(null);
                  }}
                  placeholder="Subject"
                  style={{
                    minWidth: 0,
                    border: '1px solid rgba(44,48,46,0.12)',
                    borderRadius: 10,
                    padding: '7px 9px',
                    fontSize: 12,
                    fontWeight: 600,
                    background: '#fff',
                    outline: 'none',
                  }}
                />
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={row.marks}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSubjectRows((prev) =>
                      prev.map((r) => (r.key === row.key ? { ...r, marks: val } : r)),
                    );
                    if (error) setError(null);
                  }}
                  placeholder="Got"
                  style={{
                    minWidth: 0,
                    border: '1px solid rgba(44,48,46,0.12)',
                    borderRadius: 10,
                    padding: '7px 8px',
                    fontSize: 12,
                    fontWeight: 700,
                    background: '#fff',
                    textAlign: 'center',
                    outline: 'none',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                />
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="1"
                  value={row.total}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSubjectRows((prev) =>
                      prev.map((r) => (r.key === row.key ? { ...r, total: val } : r)),
                    );
                    if (error) setError(null);
                  }}
                  placeholder="Max"
                  style={{
                    minWidth: 0,
                    border: '1px solid rgba(44,48,46,0.12)',
                    borderRadius: 10,
                    padding: '7px 8px',
                    fontSize: 12,
                    fontWeight: 700,
                    background: '#fff',
                    textAlign: 'center',
                    outline: 'none',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                />
                <button
                  type="button"
                  onClick={() =>
                    setSubjectRows((prev) => prev.filter((r) => r.key !== row.key))
                  }
                  aria-label="Remove subject"
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#9BA09A',
                    padding: 4,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          {/* Total Marks (auto-summed if subjects exist!) */}
          {hasSubjectRows && subjectTotals ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'rgba(93,138,102,0.12)',
                border: '1px solid rgba(93,138,102,0.3)',
                borderRadius: 12,
                padding: '9px 12px',
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 700, color: '#3F6547' }}>
                Total (sum of {subjectRows.length} subject{subjectRows.length === 1 ? '' : 's'})
              </span>
              <span className="mono-timer" style={{ fontSize: 14, fontWeight: 800, color: '#1E211F' }}>
                {Math.round(subjectTotals.sumMarks * 100) / 100}/{Math.round(subjectTotals.sumTotal * 100) / 100}
                {subjectTotals.sumTotal > 0
                  ? ` (${Math.round((subjectTotals.sumMarks / subjectTotals.sumTotal) * 100)}%)`
                  : ''}
              </span>
            </div>
          ) : (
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
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: '#575B54' }}>
                Time taken
              </label>
              {!isEditing && initialSec > 0 && savedCount === 0 && (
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

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={onSkip}
            style={{
              flex: 1,
              minWidth: 72,
              border: '1px solid rgba(44,48,46,0.1)',
              borderRadius: 999,
              padding: '11px 12px',
              fontSize: 13,
              fontWeight: 700,
              background: '#fff',
              color: '#4D524E',
              cursor: 'pointer',
            }}
          >
            {savedCount > 0 ? 'Done' : isEditing ? 'Cancel' : 'Skip'}
          </button>
          {!isEditing && (
            <button
              type="button"
              onClick={() => validateAndSubmit(true)}
              style={{
                flex: 1.4,
                minWidth: 130,
                border: '1.5px solid rgba(59,110,140,0.35)',
                borderRadius: 999,
                padding: '11px 12px',
                fontSize: 12.5,
                fontWeight: 800,
                background: 'rgba(59,110,140,0.1)',
                color: 'var(--slate)',
                cursor: 'pointer',
              }}
            >
              + Save & Add Another
            </button>
          )}
          <button
            type="submit"
            style={{
              flex: 1.3,
              minWidth: 100,
              border: 'none',
              borderRadius: 999,
              padding: '11px 14px',
              fontSize: 13,
              fontWeight: 800,
              background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
              color: '#1E211F',
              boxShadow: '0 6px 16px rgba(245,170,8,0.26)',
              cursor: 'pointer',
            }}
          >
            {isEditing ? 'Save Changes' : 'Save Score'}
          </button>
        </div>
      </form>
    </div>
  );
}
