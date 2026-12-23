import { Client } from '@stomp/stompjs';
import { AvatarConfig, HallSettings, UserRole, ZoneType } from '../world/types';

export interface AuthSession {
  accessToken: string;
  user: {
    id: string;
    email: string;
    displayName: string;
    helperPoints: number;
    role: UserRole;
  };
}

export interface LivePeerState {
  userId: string;
  displayName: string;
  x: number;
  z: number;
  yaw: number;
  zone: ZoneType;
  seatId: string | null;
  state: 'IDLE' | 'WALK' | 'SIT';
  avatarConfig?: Partial<AvatarConfig>;
  lastSeenMs: number;
}

export interface HallDto {
  id: string;
  name: string;
  subjectTag: string;
  createdBy: string;
  assignedStudents: number;
  maxCapacity: number;
  examMode: boolean;
  announcement: string;
  allowStudentGroups: boolean;
  voiceEnabled: boolean;
  status: string;
}

export interface AvatarMoveMsg {
  displayName: string;
  x: number;
  y: number; // backend calls horizontal Z coordinate `y`
  yaw: number;
  zone: ZoneType;
  seatId: string | null;
  state: 'IDLE' | 'WALK' | 'SIT';
  avatarConfig?: Partial<AvatarConfig>;
}

const API_BASE = import.meta.env.VITE_API_BASE ?? '';

function getWsUrl(): string {
  const custom = import.meta.env.VITE_WS_URL;
  if (custom) return custom;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/world`;
}

/** Persistent client key (localStorage on mobile so relaunching keeps identity; sessionStorage fallback). */
export function getTabClientKey(): string {
  const key = 'studyhub_client_key';
  const isNative =
    typeof window !== 'undefined' &&
    Boolean((window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());
  const store = isNative ? window.localStorage : window.sessionStorage;
  let value = store.getItem(key);
  if (!value) {
    value = `${isNative ? 'mob' : 'tab'}-${Math.random().toString(36).slice(2, 10)}`;
    store.setItem(key, value);
  }
  return value;
}

const AUTH_STORAGE_KEY = 'studyhub_auth_session';

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const raw = await res.text();
    if (!raw) return `${fallback} (${res.status})`;
    try {
      const parsed = JSON.parse(raw) as { message?: string; error?: string };
      if (parsed.message) return parsed.message;
      if (parsed.error) return parsed.error;
    } catch {
      // Plain text error body
    }
    return raw.slice(0, 140);
  } catch {
    return `${fallback} (${res.status})`;
  }
}

export function loadSavedAuthSession(): AuthSession | null {
  try {
    const raw =
      window.localStorage.getItem(AUTH_STORAGE_KEY) ??
      window.sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    return parsed?.accessToken && parsed?.user?.id ? parsed : null;
  } catch {
    return null;
  }
}

export function saveAuthSession(session: AuthSession, rememberMe = true): void {
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
    const store = rememberMe ? window.localStorage : window.sessionStorage;
    store.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAuthSession(): void {
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function loginWithPassword(
  identifier: string,
  password: string,
  rememberMe = true,
): Promise<AuthSession> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Sign in failed'));
  }
  const session: AuthSession = await res.json();
  saveAuthSession(session, rememberMe);
  return session;
}

export async function registerWithPassword(
  username: string,
  email: string,
  password: string,
  rememberMe = true,
): Promise<AuthSession> {
  const res = await fetch(`${API_BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, email, password, displayName: username }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Sign up failed'));
  }
  const session: AuthSession = await res.json();
  saveAuthSession(session, rememberMe);
  return session;
}

export async function loginWithGoogleIdToken(
  idToken: string,
  rememberMe = true,
): Promise<AuthSession> {
  const res = await fetch(`${API_BASE}/api/auth/google/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Google login rejected by server'));
  }
  const session: AuthSession = await res.json();
  saveAuthSession(session, rememberMe);
  return session;
}

export async function loginGuestSession(
  displayName: string,
  role: UserRole,
): Promise<AuthSession> {
  const res = await fetch(`${API_BASE}/api/auth/guest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clientKey: getTabClientKey(),
      displayName,
      role,
    }),
  });
  if (!res.ok) {
    throw new Error(`Guest login failed (${res.status})`);
  }
  return res.json();
}

export async function fetchActiveHalls(token: string): Promise<HallSettings[]> {
  const res = await fetch(`${API_BASE}/api/halls/active`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Failed to fetch halls (${res.status})`);
  const dtos: HallDto[] = await res.json();
  return dtos.map(dtoToHallSettings);
}

export async function createHallApi(
  token: string,
  payload: { name: string; subjectTag: string; assignedStudents: number; maxCapacity: number },
): Promise<HallSettings> {
  const res = await fetch(`${API_BASE}/api/halls`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Create hall failed (${res.status})`);
  return dtoToHallSettings(await res.json());
}

export async function updateHallApi(
  token: string,
  id: string,
  patch: Partial<HallSettings>,
): Promise<HallSettings> {
  const res = await fetch(`${API_BASE}/api/halls/${id}/settings`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      name: patch.name,
      subjectTag: patch.subjectTag,
      assignedStudents: patch.assignedStudents,
      maxCapacity: patch.maxCapacity,
      examMode: patch.examMode,
      announcement: patch.announcement,
      allowStudentGroups: patch.allowStudentGroups,
      voiceEnabled: patch.voiceEnabled,
    }),
  });
  if (!res.ok) throw new Error(`Update hall failed (${res.status})`);
  return dtoToHallSettings(await res.json());
}

export async function archiveHallApi(token: string, id: string): Promise<void> {
  await fetch(`${API_BASE}/api/halls/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function saveAvatarApi(token: string, config: AvatarConfig): Promise<void> {
  await fetch(`${API_BASE}/api/auth/me/avatar`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(config),
  });
}

export function dtoToHallSettings(dto: HallDto): HallSettings {
  return {
    id: dto.id,
    name: dto.name,
    subjectTag: dto.subjectTag || 'General',
    createdBy: dto.createdBy || 'Faculty Staff',
    assignedStudents: dto.assignedStudents ?? 0,
    maxCapacity: dto.maxCapacity ?? 50,
    examMode: Boolean(dto.examMode),
    announcement: dto.announcement || '',
    allowStudentGroups: Boolean(dto.allowStudentGroups),
    voiceEnabled: Boolean(dto.voiceEnabled),
  };
}

export interface StompHandlers {
  onStatus: (status: 'connecting' | 'live' | 'offline') => void;
  onPeerMove: (peer: LivePeerState) => void;
  onHallEvent: (dto: HallDto) => void;
}

export function connectStudyHubStomp(
  token: string,
  myUserId: string,
  handlers: StompHandlers,
): Client {
  handlers.onStatus('connecting');
  const client = new Client({
    brokerURL: getWsUrl(),
    connectHeaders: {
      Authorization: `Bearer ${token}`,
    },
    reconnectDelay: 3000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    onConnect: () => {
      handlers.onStatus('live');

      client.subscribe('/topic/world.avatars', (frame) => {
        try {
          const data = JSON.parse(frame.body);
          if (!data || data.userId === myUserId) return;
          handlers.onPeerMove({
            userId: data.userId,
            displayName: data.displayName || 'Learner',
            x: Number(data.x) || 0,
            z: Number(data.y) || 0,
            yaw: Number(data.yaw) || 0,
            zone: (data.zone as ZoneType) || 'LOBBY',
            seatId: data.seatId ?? null,
            state: (data.state as 'IDLE' | 'WALK' | 'SIT') || 'IDLE',
            avatarConfig: data.avatarConfig ?? undefined,
            lastSeenMs: Date.now(),
          });
        } catch {
          // Ignore malformed broadcast payload
        }
      });

      client.subscribe('/topic/halls', (frame) => {
        try {
          const dto: HallDto = JSON.parse(frame.body);
          handlers.onHallEvent(dto);
        } catch {
          // Ignore malformed hall broadcast
        }
      });
    },
    onWebSocketClose: () => handlers.onStatus('offline'),
    onStompError: () => handlers.onStatus('offline'),
  });
  client.activate();

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible' && !client.connected && !client.active) {
      client.activate();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  const originalDeactivate = client.deactivate.bind(client);
  client.deactivate = async () => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    return originalDeactivate();
  };

  return client;
}

export function publishAvatarMove(client: Client | null, msg: AvatarMoveMsg): void {
  if (!client || !client.connected) return;
  client.publish({
    destination: '/app/world.move',
    body: JSON.stringify(msg),
  });
}
