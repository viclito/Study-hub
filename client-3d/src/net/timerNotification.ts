import { Capacitor, registerPlugin } from '@capacitor/core';

export type CheckInAlertMode = 'alarm' | 'sound' | 'vibrate' | 'silent';
export type CheckInSoundId = 'gentle_chime' | 'classic_bell' | 'morning_marimba' | 'focus_pulse';

export const CHECK_IN_SOUNDS: { id: CheckInSoundId; label: string; desc: string }[] = [
  { id: 'focus_pulse', label: 'Urgent Pulse', desc: 'Loud repeating alarm' },
  { id: 'classic_bell', label: 'Classic Bell', desc: 'Bright desk bell' },
  { id: 'morning_marimba', label: 'Warm Marimba', desc: 'Soft rising chime' },
  { id: 'gentle_chime', label: 'Gentle Chime', desc: 'Calm two-note tone' },
];

export interface VolumeStatus {
  alarmPercent: number;
  notificationPercent: number;
  isSilentMode: boolean;
}

interface StudyTimerNotificationNative {
  start(options: { title: string; text: string; elapsedSeconds: number }): Promise<{ shown?: boolean }>;
  stop(): Promise<void>;
  scheduleCheckIn(options: {
    delaySeconds: number;
    intervalSeconds: number;
    zoneLabel: string;
    alertMode: CheckInAlertMode;
    soundId: CheckInSoundId;
  }): Promise<{ scheduled?: boolean }>;
  cancelCheckIn(): Promise<void>;
  scheduleMorningAlarm(options: {
    hour: number;
    minute: number;
    goalHours: number;
    mode: 'alarm' | 'notification';
    soundId: CheckInSoundId;
    enabled: boolean;
  }): Promise<{ scheduled?: boolean }>;
  cancelMorningAlarm(): Promise<void>;
  syncEveningGoal(options: {
    goalHours: number;
    focusSeconds: number;
    busyBlocksJson?: string;
    enabled: boolean;
  }): Promise<void>;
  previewSound(options: { alertMode: CheckInAlertMode; soundId: CheckInSoundId }): Promise<void>;
  playAlarmAlert(options: { alertMode: CheckInAlertMode; soundId: CheckInSoundId }): Promise<void>;
  stopAlarmSound(): Promise<void>;
  getVolumeStatus(): Promise<Partial<VolumeStatus>>;
  openVolumePanel(options: { alertMode: CheckInAlertMode }): Promise<void>;
  consumeBackgroundCheckInState(): Promise<{
    lastConfirmedAt?: number;
    markedAwayAt?: number;
    needsPromptAt?: number;
    markedAwayZone?: string;
  }>;
}

const nativeTimer = registerPlugin<StudyTimerNotificationNative>('StudyTimerNotification');

export function showStudyTimerNotification(title: string, text: string, elapsedSeconds: number): void {
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer
    .start({
      title,
      text,
      elapsedSeconds: Math.max(0, Math.floor(elapsedSeconds)),
    })
    .catch(() => {});
}

export function clearStudyTimerNotification(): void {
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer.stop().catch(() => {});
}

export function scheduleCheckInAlarm(
  delaySeconds: number,
  intervalSeconds: number,
  zoneLabel: string,
  alertMode: CheckInAlertMode,
  soundId: CheckInSoundId,
): void {
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer
    .scheduleCheckIn({
      delaySeconds: Math.max(0, Math.floor(delaySeconds)),
      intervalSeconds: Math.max(0, Math.floor(intervalSeconds)),
      zoneLabel,
      alertMode,
      soundId,
    })
    .catch(() => {});
}

export function cancelCheckInAlarm(): void {
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer.cancelCheckIn().catch(() => {});
}

export function scheduleMorningStudyAlarm(options: {
  hour: number;
  minute: number;
  goalHours: number;
  mode: 'alarm' | 'notification';
  soundId: CheckInSoundId;
  enabled: boolean;
}): void {
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer.scheduleMorningAlarm(options).catch(() => {});
}

export function cancelMorningStudyAlarm(): void {
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer.cancelMorningAlarm().catch(() => {});
}

export function syncEveningGoalReminder(options: {
  goalHours: number;
  focusSeconds: number;
  busyBlocksJson?: string;
  enabled: boolean;
}): void {
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer.syncEveningGoal(options).catch(() => {});
}

export function previewNativeSound(alertMode: CheckInAlertMode, soundId: CheckInSoundId): boolean {
  if (!Capacitor.isNativePlatform()) return false;
  nativeTimer.previewSound({ alertMode, soundId }).catch(() => {});
  return true;
}

export function startNativeAlarmAlert(alertMode: CheckInAlertMode, soundId: CheckInSoundId): boolean {
  if (!Capacitor.isNativePlatform()) return false;
  nativeTimer.playAlarmAlert({ alertMode, soundId }).catch(() => {});
  return true;
}

export function stopNativeAlarmSound(): void {
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer.stopAlarmSound().catch(() => {});
}

export async function getDeviceVolumeStatus(): Promise<VolumeStatus | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await nativeTimer.getVolumeStatus();
    if (res.alarmPercent === undefined) return null;
    return {
      alarmPercent: Number(res.alarmPercent) || 0,
      notificationPercent: Number(res.notificationPercent) || 0,
      isSilentMode: Boolean(res.isSilentMode),
    };
  } catch {
    return null;
  }
}

export function openDeviceVolumePanel(alertMode: CheckInAlertMode): void {
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer.openVolumePanel({ alertMode }).catch(() => {});
}

export async function consumeBackgroundCheckInState(): Promise<{
  lastConfirmedAt: number;
  markedAwayAt: number;
  needsPromptAt: number;
  markedAwayZone: string;
} | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await nativeTimer.consumeBackgroundCheckInState();
    return {
      lastConfirmedAt: Number(res.lastConfirmedAt) || 0,
      markedAwayAt: Number(res.markedAwayAt) || 0,
      needsPromptAt: Number(res.needsPromptAt) || 0,
      markedAwayZone: String(res.markedAwayZone ?? ''),
    };
  } catch {
    return null;
  }
}

export function requestWebNotificationPermission(): void {
  if (Capacitor.isNativePlatform()) return;
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
}

export function showWebCheckInNotification(zoneLabel: string, onClick?: () => void): void {
  if (Capacitor.isNativePlatform()) return;
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  try {
    const n = new Notification(`Still in ${zoneLabel}?`, {
      body: 'Click to confirm and keep your study timer running.',
      tag: 'bervic-checkin',
      requireInteraction: true,
    });
    n.onclick = () => {
      window.focus();
      onClick?.();
      n.close();
    };
  } catch {
    // Ignore blocked notification errors
  }
}
