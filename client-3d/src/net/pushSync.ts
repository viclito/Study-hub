import { Capacitor, registerPlugin } from '@capacitor/core';

interface PushTokenPlugin {
  getFcmToken(): Promise<{ token?: string }>;
}

const nativePush = registerPlugin<PushTokenPlugin>('StudyTimerNotification');
const API_BASE = import.meta.env.VITE_API_BASE ?? '';
const LAST_PUSH_TOKEN_KEY = 'bervic_last_fcm_token_v1';

export async function registerDevicePushToken(accessToken: string): Promise<void> {
  if (!Capacitor.isNativePlatform() || !accessToken) return;
  try {
    const res = await nativePush.getFcmToken();
    const token = (res?.token ?? '').trim();
    if (!token) return;
    const resSave = await fetch(`${API_BASE}/api/push/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ token, platform: 'android' }),
    });
    if (resSave.ok) {
      window.localStorage.setItem(LAST_PUSH_TOKEN_KEY, token);
    }
  } catch {
    // Offline or Firebase not configured on this build
  }
}

export async function unregisterDevicePushToken(accessToken: string): Promise<void> {
  if (!Capacitor.isNativePlatform() || !accessToken) return;
  try {
    const token = window.localStorage.getItem(LAST_PUSH_TOKEN_KEY) ?? '';
    if (!token) return;
    await fetch(`${API_BASE}/api/push/token`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ token, platform: 'android' }),
    });
    window.localStorage.removeItem(LAST_PUSH_TOKEN_KEY);
  } catch {
    // Best-effort cleanup on sign-out
  }
}
