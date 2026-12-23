import { Capacitor, registerPlugin } from '@capacitor/core';

export type CheckInAlertMode = 'alarm' | 'sound' | 'vibrate' | 'silent';

interface StudyTimerNotificationNative {
  start(options: { title: string; text: string; elapsedSeconds: number }): Promise<{ shown?: boolean }>;
  stop(): Promise<void>;
  scheduleCheckIn(options: {
    delaySeconds: number;
    intervalSeconds: number;
    zoneLabel: string;
    alertMode: CheckInAlertMode;
  }): Promise<{ scheduled?: boolean }>;
  cancelCheckIn(): Promise<void>;
  consumeBackgroundCheckInState(): Promise<{
    lastConfirmedAt?: number;
    markedAwayAt?: number;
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
): void {
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer
    .scheduleCheckIn({
      delaySeconds: Math.max(0, Math.floor(delaySeconds)),
      intervalSeconds: Math.max(0, Math.floor(intervalSeconds)),
      zoneLabel,
      alertMode,
    })
    .catch(() => {});
}

export function cancelCheckInAlarm(): void {
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer.cancelCheckIn().catch(() => {});
}

export async function consumeBackgroundCheckInState(): Promise<{
  lastConfirmedAt: number;
  markedAwayAt: number;
  markedAwayZone: string;
} | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await nativeTimer.consumeBackgroundCheckInState();
    return {
      lastConfirmedAt: Number(res.lastConfirmedAt) || 0,
      markedAwayAt: Number(res.markedAwayAt) || 0,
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
