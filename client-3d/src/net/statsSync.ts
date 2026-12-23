import { DailyStudyRecord } from '../components/AnalyticsModal';
import { ExamResultRecord } from '../components/ExamResultModal';
import { ZoneType } from '../world/types';

const API_BASE = import.meta.env.VITE_API_BASE ?? '';

export interface CloudDailyStat {
  date: string;
  focusSeconds: number;
  breakSeconds: number;
  zoneSeconds?: Partial<Record<ZoneType, number>>;
}

export interface CloudStatsResponse {
  daily: CloudDailyStat[];
  exams: ExamResultRecord[];
}

export async function fetchCloudStats(accessToken: string): Promise<CloudStatsResponse> {
  const res = await fetch(`${API_BASE}/api/stats`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Failed to load stats (${res.status})`);
  return (await res.json()) as CloudStatsResponse;
}

export async function pushDailyStats(
  accessToken: string,
  payload: {
    date: string;
    focusSeconds: number;
    breakSeconds: number;
    zoneSeconds: Record<ZoneType, number>;
  },
): Promise<void> {
  const res = await fetch(`${API_BASE}/api/stats/daily`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Failed to save daily stats (${res.status})`);
}

export async function pushExamResult(
  accessToken: string,
  exam: ExamResultRecord,
): Promise<void> {
  const res = await fetch(`${API_BASE}/api/stats/exams`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(exam),
  });
  if (!res.ok) throw new Error(`Failed to save exam result (${res.status})`);
}

export async function deleteExamResultApi(accessToken: string, clientId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/stats/exams/${encodeURIComponent(clientId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Failed to delete exam result (${res.status})`);
  }
}

export function mergeDailyHistory(
  local: DailyStudyRecord[],
  cloud: CloudDailyStat[],
): DailyStudyRecord[] {
  const byDate = new Map<string, DailyStudyRecord>();
  for (const r of local) {
    byDate.set(r.date, {
      date: r.date,
      focusSeconds: r.focusSeconds || 0,
      breakSeconds: r.breakSeconds || 0,
    });
  }
  for (const c of cloud) {
    const prev = byDate.get(c.date);
    byDate.set(c.date, {
      date: c.date,
      focusSeconds: Math.max(prev?.focusSeconds ?? 0, c.focusSeconds || 0),
      breakSeconds: Math.max(prev?.breakSeconds ?? 0, c.breakSeconds || 0),
    });
  }
  return Array.from(byDate.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-90);
}
