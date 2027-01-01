import { BusyBlock, DailyStudyPlan, MorningWakeMode } from '../components/DailyPlanModal';
import { CheckInAlertMode, CheckInSoundId } from './timerNotification';

const API_BASE = import.meta.env.VITE_API_BASE ?? '';

export interface CloudUserPreferences {
  checkInMinutes?: number;
  checkInAlertMode?: CheckInAlertMode;
  checkInSoundId?: CheckInSoundId;
  planDate?: string | null;
  planStartTime?: string;
  planGoalHours?: number;
  planWakeMode?: MorningWakeMode;
  planBusyBlocksJson?: string;
  planSkipped?: boolean;
}

export async function fetchCloudPreferences(
  accessToken: string,
): Promise<CloudUserPreferences> {
  const res = await fetch(`${API_BASE}/api/preferences`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Failed to fetch preferences (${res.status})`);
  return (await res.json()) as CloudUserPreferences;
}

export interface PlanHistoryEntry {
  planDate: string;
  planStartTime: string;
  planGoalHours: number;
  planWakeMode: MorningWakeMode;
  planBusyBlocksJson: string;
  planSkipped: boolean;
}

export async function fetchPlanHistory(
  accessToken: string,
): Promise<PlanHistoryEntry[]> {
  const res = await fetch(`${API_BASE}/api/preferences/history`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Failed to fetch plan history (${res.status})`);
  return (await res.json()) as PlanHistoryEntry[];
}

export async function saveCloudPreferences(
  accessToken: string,
  payload: CloudUserPreferences,
): Promise<void> {
  const res = await fetch(`${API_BASE}/api/preferences`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Failed to save preferences (${res.status})`);
}

export function planToCloudPayload(plan: DailyStudyPlan | null): Partial<CloudUserPreferences> {
  if (!plan) return {};
  return {
    planDate: plan.date,
    planStartTime: plan.startTime,
    planGoalHours: plan.goalHours,
    planWakeMode: plan.wakeMode ?? 'alarm',
    planBusyBlocksJson: JSON.stringify(plan.busyBlocks ?? []),
    planSkipped: Boolean(plan.skipped),
  };
}

export function cloudPayloadToPlan(prefs: CloudUserPreferences): DailyStudyPlan | null {
  if (!prefs.planDate || !prefs.planStartTime || typeof prefs.planGoalHours !== 'number') return null;
  let busyBlocks: BusyBlock[] = [];
  if (prefs.planBusyBlocksJson) {
    try {
      const parsed = JSON.parse(prefs.planBusyBlocksJson) as unknown[];
      if (Array.isArray(parsed)) {
        busyBlocks = parsed.filter(
          (b): b is BusyBlock =>
            Boolean(b) &&
            typeof b === 'object' &&
            typeof (b as BusyBlock).start === 'string' &&
            typeof (b as BusyBlock).end === 'string',
        );
      }
    } catch {
      busyBlocks = [];
    }
  }
  return {
    date: prefs.planDate,
    startTime: prefs.planStartTime,
    goalHours: prefs.planGoalHours,
    wakeMode: prefs.planWakeMode ?? 'alarm',
    busyBlocks,
    skipped: Boolean(prefs.planSkipped),
  };
}
