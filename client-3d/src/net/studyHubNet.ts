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
  hallId?: string | null;
  lastSeenMs: number;
}

export interface LobbyAlertEvent {
  id: string;
  hallId: string;
  type: 'ANNOUNCEMENT' | 'CALL_STUDENT' | 'SPEAK_REQUEST' | 'SPEAK_ACCEPTED' | 'SPEAK_DECLINED';
  senderId: string;
  senderName: string;
  targetUserId?: string | null;
  targetName?: string | null;
  message: string;
  timestamp: number;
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
  isPrivate?: boolean;
  inviteCode?: string | null;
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
  hallId?: string;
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

function isJwtExpired(token: string): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(b64)) as { exp?: number };
    return typeof json.exp === 'number' && json.exp * 1000 <= Date.now() + 5000;
  } catch {
    return false;
  }
}

export function loadSavedAuthSession(): AuthSession | null {
  try {
    const raw =
      window.localStorage.getItem(AUTH_STORAGE_KEY) ??
      window.sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.accessToken || !parsed?.user?.id) return null;
    if (isJwtExpired(parsed.accessToken)) {
      clearAuthSession();
      return null;
    }
    return parsed;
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
  role: UserRole = 'STUDENT',
  lecturerCode?: string,
): Promise<AuthSession> {
  const res = await fetch(`${API_BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username,
      email,
      password,
      displayName: username,
      role,
      lecturerCode: lecturerCode?.trim() || undefined,
    }),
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
  role: UserRole = 'STUDENT',
  lecturerCode?: string,
): Promise<AuthSession> {
  const res = await fetch(`${API_BASE}/api/auth/google/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idToken,
      role,
      lecturerCode: lecturerCode?.trim() || undefined,
    }),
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

export async function deleteMyAccountApi(token: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/auth/me`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Could not delete account'));
  }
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
  payload: {
    name: string;
    subjectTag: string;
    assignedStudents: number;
    maxCapacity: number;
    isPrivate?: boolean;
  },
): Promise<HallSettings> {
  const res = await fetch(`${API_BASE}/api/halls`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, `Create hall failed (${res.status})`));
  return dtoToHallSettings(await res.json());
}

export async function joinHallByInviteApi(
  token: string,
  inviteCode: string,
): Promise<HallSettings> {
  const res = await fetch(`${API_BASE}/api/halls/join-by-invite`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ inviteCode }),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, 'Invite code not found'));
  return dtoToHallSettings(await res.json());
}

export function buildPublicInviteLink(code: string): string {
  return `https://studyhub-backend-2qj8.onrender.com/join/${encodeURIComponent(code.trim().toUpperCase())}`;
}

export function extractInviteCodeFromInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const joinMatch = trimmed.match(/\/join\/([A-Za-z0-9_-]+)/i);
  if (joinMatch) return joinMatch[1].toUpperCase();
  const paramMatch = trimmed.match(/[?&]lobby=([A-Za-z0-9_-]+)/i);
  if (paramMatch) return paramMatch[1].toUpperCase();
  return trimmed.toUpperCase();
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
      isPrivate: patch.isPrivate,
    }),
  });
  if (!res.ok) throw new Error(`Update hall failed (${res.status})`);
  return dtoToHallSettings(await res.json());
}

export async function archiveHallApi(token: string, id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/halls/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Archive hall failed (${res.status})`);
}

export interface LobbyMemberDto {
  userId: string;
  displayName: string;
  email: string;
  lastZone: string;
  batchGroup: string;
  firstJoinedAt: number;
  lastSeenAt: number;
}

export interface LobbyInvitationDto {
  id: string;
  hallId: string;
  hallName: string;
  subjectTag: string;
  lecturerId: string;
  lecturerName: string;
  batchGroup: string;
  message: string;
  status: string;
  createdAt: number;
}

export async function updateMemberBatchGroupApi(
  token: string,
  hallId: string,
  studentId: string,
  batchGroup: string,
): Promise<LobbyMemberDto> {
  const res = await fetch(`${API_BASE}/api/halls/${hallId}/members/${studentId}/group`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ batchGroup }),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, 'Could not update batch group'));
  return res.json();
}

export async function sendLobbyInvitationsApi(
  token: string,
  hallId: string,
  payload: { studentId?: string; batchGroup?: string; message?: string },
): Promise<{ sentCount: number }> {
  const res = await fetch(`${API_BASE}/api/halls/${hallId}/invitations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, 'Could not send invite'));
  return res.json();
}

export async function fetchMyLobbyInvitationsApi(token: string): Promise<LobbyInvitationDto[]> {
  const res = await fetch(`${API_BASE}/api/halls/invitations/mine`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];
  return res.json();
}

export async function respondLobbyInvitationApi(
  token: string,
  invitationId: string,
  accept: boolean,
): Promise<HallSettings> {
  const res = await fetch(`${API_BASE}/api/halls/invitations/${invitationId}/respond`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ accept }),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res, 'Could not respond to invite'));
  return dtoToHallSettings(await res.json());
}

export async function recordLobbyJoinApi(
  token: string,
  hallId: string,
  zone: string,
): Promise<void> {
  if (!token || !/^[0-9a-f-]{36}$/i.test(hallId)) return;
  try {
    await fetch(`${API_BASE}/api/halls/${hallId}/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ zone }),
    });
  } catch {
    // Best-effort roster tracking
  }
}

export async function fetchLobbyMembersApi(
  token: string,
  hallId: string,
): Promise<LobbyMemberDto[]> {
  if (!token || !/^[0-9a-f-]{36}$/i.test(hallId)) return [];
  const res = await fetch(`${API_BASE}/api/halls/${hallId}/members`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];
  return res.json();
}

export async function updateMyRoleApi(
  token: string,
  role: UserRole,
  lecturerCode?: string,
): Promise<AuthSession> {
  const res = await fetch(`${API_BASE}/api/auth/me/role`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      role,
      lecturerCode: lecturerCode?.trim() || undefined,
    }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Could not update role'));
  }
  const session: AuthSession = await res.json();
  const useLocal = Boolean(window.localStorage.getItem(AUTH_STORAGE_KEY));
  saveAuthSession(session, useLocal);
  return session;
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
    isPrivate: Boolean(dto.isPrivate),
    inviteCode: dto.inviteCode ?? undefined,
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
            hallId: typeof data.hallId === 'string' ? data.hallId : null,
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
    onDisconnect: () => handlers.onStatus('offline'),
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

export function subscribeLobbyAlerts(
  client: Client | null,
  hallId: string,
  onAlert: (event: LobbyAlertEvent) => void,
): () => void {
  if (!client || !client.connected || !hallId) return () => {};
  const sub = client.subscribe(`/topic/lobby.${hallId}.alerts`, (frame) => {
    try {
      const data = JSON.parse(frame.body) as LobbyAlertEvent;
      if (data && data.id && data.type) {
        onAlert(data);
      }
    } catch {
      // Ignore malformed alert payload
    }
  });
  return () => {
    try {
      sub.unsubscribe();
    } catch {
      // Ignore unsubscribe errors on closed socket
    }
  };
}

export function publishLobbyNotify(
  client: Client | null,
  hallId: string,
  senderName: string,
  message: string,
): boolean {
  if (!client || !client.connected || !hallId || !message.trim()) return false;
  client.publish({
    destination: `/app/lobby.${hallId}.notify`,
    body: JSON.stringify({ senderName, message: message.trim() }),
  });
  return true;
}

export function publishLobbyCallStudent(
  client: Client | null,
  hallId: string,
  payload: {
    senderName: string;
    targetUserId?: string;
    targetName: string;
    message?: string;
  },
): boolean {
  if (!client || !client.connected || !hallId) return false;
  client.publish({
    destination: `/app/lobby.${hallId}.call`,
    body: JSON.stringify({
      senderName: payload.senderName,
      targetUserId: payload.targetUserId,
      targetName: payload.targetName,
      message: payload.message?.trim() || 'Please come to the lobby and speak.',
    }),
  });
  return true;
}

export function publishLobbySpeakRequest(
  client: Client | null,
  hallId: string,
  payload: {
    senderName: string;
    targetUserId?: string;
    message?: string;
  },
): boolean {
  if (!client || !client.connected || !hallId) return false;
  client.publish({
    destination: `/app/lobby.${hallId}.speak-request`,
    body: JSON.stringify({
      senderName: payload.senderName,
      targetUserId: payload.targetUserId,
      message: payload.message?.trim() || 'Would like to speak with you in the Lecturer Room.',
    }),
  });
  return true;
}

export function publishLobbySpeakRespond(
  client: Client | null,
  hallId: string,
  payload: {
    senderName: string;
    targetUserId: string;
    targetName?: string;
    accepted: boolean;
  },
): boolean {
  if (!client || !client.connected || !hallId || !payload.targetUserId) return false;
  client.publish({
    destination: `/app/lobby.${hallId}.speak-respond`,
    body: JSON.stringify({
      senderName: payload.senderName,
      targetUserId: payload.targetUserId,
      targetName: payload.targetName,
      accepted: payload.accepted,
    }),
  });
  return true;
}
