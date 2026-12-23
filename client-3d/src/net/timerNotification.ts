import { Capacitor, registerPlugin } from '@capacitor/core';

interface StudyTimerNotificationNative {
  start(options: { title: string; text: string; elapsedSeconds: number }): Promise<{ shown?: boolean }>;
  stop(): Promise<void>;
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
