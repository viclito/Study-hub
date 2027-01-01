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

interface DesktopBridge {
  isDesktop?: boolean;
  showNotification: (opts: {
    title: string;
    body: string;
    silent?: boolean;
    urgency?: 'normal' | 'critical' | 'low';
  }) => Promise<boolean>;
  setTrayTooltip: (text: string) => void;
  focusWindow: () => void;
  setSessionRunning: (running: boolean) => void;
  scheduleMorningAlarm: (opts: {
    hour: number;
    minute: number;
    goalHours: number;
    mode: 'alarm' | 'notification';
    soundId: CheckInSoundId;
    enabled: boolean;
  }) => void;
  cancelMorningAlarm: () => void;
  snoozeMorning1h?: () => void;
  skipMorningToday?: () => void;
  startMorningNow?: () => void;
  syncEveningGoal: (opts: {
    goalHours: number;
    focusSeconds: number;
    busyBlocksJson?: string;
    enabled: boolean;
  }) => void;
  onAlarmTrigger?: (
    cb: (payload: {
      kind?: string;
      title?: string;
      body?: string;
      mode: string;
      soundId: CheckInSoundId;
      durationMs?: number;
    }) => void,
  ) => () => void;
  onStopAlarm?: (cb: () => void) => () => void;
}

function getDesktopBridge(): DesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const b = (window as unknown as { bervicDesktop?: DesktopBridge }).bervicDesktop;
  return b?.isDesktop ? b : null;
}

export function isDesktopApp(): boolean {
  return getDesktopBridge() !== null;
}

let activeWebAudio: HTMLAudioElement | null = null;
let activeWebStopTimer: number | null = null;

export function playWavAlert(soundId: CheckInSoundId, loop: boolean, durationMs?: number): boolean {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return false;
  stopWavAlert();
  try {
    const audio = new Audio(`/sounds/${soundId}.wav`);
    audio.loop = loop;
    audio.volume = loop ? 1.0 : 0.85;
    activeWebAudio = audio;
    audio.onended = () => {
      if (!loop) stopWavAlert();
    };
    audio.play().catch(() => {});
    const maxMs = durationMs ?? (loop ? 60000 : 5000);
    activeWebStopTimer = window.setTimeout(() => stopWavAlert(), maxMs);
    return true;
  } catch {
    return false;
  }
}

export function stopWavAlert(): void {
  if (activeWebStopTimer !== null) {
    window.clearTimeout(activeWebStopTimer);
    activeWebStopTimer = null;
  }
  if (activeWebAudio) {
    try {
      activeWebAudio.pause();
      activeWebAudio.currentTime = 0;
    } catch {
      // Ignore
    }
    activeWebAudio = null;
  }
}

interface StudyTimerNotificationNative {
  start(options: {
    title: string;
    text: string;
    elapsedSeconds: number;
    startWhenMs?: number;
  }): Promise<{ shown?: boolean; reason?: string }>;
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
  showSocialAlert(options: {
    title: string;
    body: string;
    urgent?: boolean;
    isCall?: boolean;
  }): Promise<void>;
  cancelSocialCall(): Promise<void>;
  consumeBackgroundCheckInState(): Promise<{
    lastConfirmedAt?: number;
    markedAwayAt?: number;
    needsPromptAt?: number;
    markedAwayZone?: string;
  }>;
}

const nativeTimer = registerPlugin<StudyTimerNotificationNative>('StudyTimerNotification');

let timerNotifBlockedWarned = false;

export function showStudyTimerNotification(
  title: string,
  text: string,
  elapsedSeconds: number,
  onBlocked?: (reason: string) => void,
  startWhenMs?: number,
): void {
  const desktop = getDesktopBridge();
  if (desktop) {
    desktop.setSessionRunning(true);
    desktop.setTrayTooltip(`${title} · ${text}`);
    return;
  }
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer
    .start({
      title,
      text,
      elapsedSeconds: Math.max(0, Math.floor(elapsedSeconds)),
      ...(typeof startWhenMs === 'number' && startWhenMs > 0 ? { startWhenMs } : {}),
    })
    .then((res) => {
      if (res?.shown === false && !timerNotifBlockedWarned) {
        timerNotifBlockedWarned = true;
        onBlocked?.(res.reason || 'notifications_disabled');
      } else if (res?.shown) {
        timerNotifBlockedWarned = false;
      }
    })
    .catch(() => {});
}

export function clearStudyTimerNotification(): void {
  const desktop = getDesktopBridge();
  if (desktop) {
    desktop.setSessionRunning(false);
    desktop.setTrayTooltip('bervic Study Center');
    return;
  }
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer.stop().catch(() => {});
}

export function updateDesktopTrayTimer(tooltip: string, running: boolean): void {
  const desktop = getDesktopBridge();
  if (!desktop) return;
  desktop.setSessionRunning(running);
  desktop.setTrayTooltip(tooltip);
}

export function subscribeDesktopAlarms(
  onMorningAlarm?: (payload: { title: string; body: string }) => void,
): () => void {
  const desktop = getDesktopBridge();
  if (!desktop) return () => {};
  const off1 = desktop.onAlarmTrigger?.((payload) => {
    if (payload.mode === 'alarm') {
      playWavAlert(payload.soundId || 'focus_pulse', true, payload.durationMs ?? 60000);
    }
    if (payload.kind === 'morning' && onMorningAlarm) {
      onMorningAlarm({
        title: payload.title || 'Time to start studying!',
        body: payload.body || 'Start now or skip 1 hour to ring again.',
      });
    }
  });
  const off2 = desktop.onStopAlarm?.(() => {
    stopWavAlert();
  });
  return () => {
    off1?.();
    off2?.();
  };
}

export function snoozeMorningStudyAlarm1h(): void {
  stopWavAlert();
  getDesktopBridge()?.snoozeMorning1h?.();
}

export function skipMorningStudyAlarmToday(): void {
  stopWavAlert();
  getDesktopBridge()?.skipMorningToday?.();
}

export function startMorningStudyAlarmNow(): void {
  stopWavAlert();
  getDesktopBridge()?.startMorningNow?.();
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
  const desktop = getDesktopBridge();
  if (desktop) {
    desktop.scheduleMorningAlarm(options);
    return;
  }
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer.scheduleMorningAlarm(options).catch(() => {});
}

export function cancelMorningStudyAlarm(): void {
  const desktop = getDesktopBridge();
  if (desktop) {
    desktop.cancelMorningAlarm();
    return;
  }
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer.cancelMorningAlarm().catch(() => {});
}

export function syncEveningGoalReminder(options: {
  goalHours: number;
  focusSeconds: number;
  busyBlocksJson?: string;
  enabled: boolean;
}): void {
  const desktop = getDesktopBridge();
  if (desktop) {
    desktop.syncEveningGoal(options);
    return;
  }
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer.syncEveningGoal(options).catch(() => {});
}

export function previewNativeSound(alertMode: CheckInAlertMode, soundId: CheckInSoundId): boolean {
  if (Capacitor.isNativePlatform()) {
    nativeTimer.previewSound({ alertMode, soundId }).catch(() => {});
    return true;
  }
  return playWavAlert(soundId, false, 4000);
}

export function startNativeAlarmAlert(alertMode: CheckInAlertMode, soundId: CheckInSoundId): boolean {
  if (Capacitor.isNativePlatform()) {
    nativeTimer.playAlarmAlert({ alertMode, soundId }).catch(() => {});
    return true;
  }
  if (alertMode === 'silent' || alertMode === 'vibrate') {
    if (alertMode === 'vibrate' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([260, 120, 260]);
    }
    return true;
  }
  const isAlarm = alertMode === 'alarm';
  return playWavAlert(soundId, isAlarm, isAlarm ? 60000 : 4000);
}

export function stopNativeAlarmSound(): void {
  stopWavAlert();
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
  if (Capacitor.isNativePlatform() || isDesktopApp()) return;
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
}

export function showWebCheckInNotification(zoneLabel: string, onClick?: () => void): void {
  const desktop = getDesktopBridge();
  if (desktop) {
    desktop
      .showNotification({
        title: `Still in ${zoneLabel}?`,
        body: 'Click to confirm and keep your study timer running.',
        silent: true, // WAV alarm handles audio cleanly without double-beeping
        urgency: 'critical',
      })
      .catch(() => {});
    return;
  }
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

export function showLobbyAlertNotification(
  title: string,
  body: string,
  urgent = false,
  onClick?: () => void,
  isCall = false,
): void {
  if (!isCall) {
    playWavAlert(urgent ? 'classic_bell' : 'gentle_chime', false, urgent ? 4500 : 2500);
  }
  const desktop = getDesktopBridge();
  if (desktop) {
    desktop
      .showNotification({
        title,
        body,
        silent: true,
        urgency: urgent || isCall ? 'critical' : 'normal',
      })
      .catch(() => {});
    return;
  }
  if (Capacitor.isNativePlatform()) {
    nativeTimer
      .showSocialAlert({ title, body, urgent, isCall })
      .catch(() => {});
    return;
  }
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  try {
    const n = new Notification(title, {
      body,
      tag: isCall ? 'bervic-incoming-call' : urgent ? 'bervic-lecturer-call' : 'bervic-social-alert',
      requireInteraction: urgent || isCall,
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

export function cancelIncomingCallNotification(): void {
  if (!Capacitor.isNativePlatform()) return;
  nativeTimer.cancelSocialCall().catch(() => {});
}
