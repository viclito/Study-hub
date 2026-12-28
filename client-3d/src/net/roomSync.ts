import type { Client } from '@stomp/stompjs';
import { DoubtTicket, RoomGroupSession, RoomJoinRequest } from '../world/types';

const API_BASE = import.meta.env.VITE_API_BASE ?? '';

export interface RoomGroupMemberDto {
  id: string;
  groupId: string;
  userId: string;
  displayName: string;
  role: string;
  state: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface RoomGroupMessageDto {
  id: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface RoomGroupViewDto {
  id: string;
  roomKind: 'MEETING' | 'CO_STUDY';
  title: string;
  hostId: string;
  hostName: string;
  areaId: string;
  hallId: string;
  inviteCode?: string | null;
  officialRoom: boolean;
  muteAll: boolean;
  allowedSpeakers: string[];
  sharedWith: string[];
  maxMembers: number;
  approvedCount: number;
  pendingCount: number;
  status: string;
  members: RoomGroupMemberDto[];
  messages: RoomGroupMessageDto[];
}

export interface DoubtMessageViewDto {
  id: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface DoubtTicketViewDto {
  id: string;
  authorId: string;
  authorName: string;
  helperId?: string | null;
  boothId: string;
  subject: string;
  title: string;
  description: string;
  status: 'WAITING' | 'CLAIMED' | 'RESOLVED';
  createdAt: string;
  messages: DoubtMessageViewDto[];
}

export interface WhiteboardStrokeDto {
  id?: string;
  roomKey: string;
  authorId?: string;
  seqNum?: number;
  strokePayload: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    color: string;
    width: number;
  };
}

async function readRoomError(res: Response, fallback: string): Promise<string> {
  try {
    const raw = await res.text();
    if (!raw) return `${fallback} (${res.status})`;
    try {
      const parsed = JSON.parse(raw) as { message?: string; error?: string };
      return parsed.message || parsed.error || fallback;
    } catch {
      return raw.slice(0, 140);
    }
  } catch {
    return `${fallback} (${res.status})`;
  }
}

export function mapRoomDtoToSession(
  dto: RoomGroupViewDto,
  myUserId: string,
  myDisplayName: string,
): RoomGroupSession {
  const myMember = dto.members.find((m) => m.userId === myUserId);
  const isHost = dto.hostId === myUserId;
  let myStatus: RoomGroupSession['myStatus'] = 'NONE';
  if (isHost) myStatus = 'HOST';
  else if (myMember) myStatus = myMember.state;

  const approvedMembers = dto.members
    .filter((m) => m.state === 'APPROVED')
    .map((m) => m.displayName || 'Learner');

  const pendingRequests: RoomJoinRequest[] = dto.members
    .filter((m) => m.state === 'PENDING')
    .map((m) => ({
      userId: m.userId,
      name: m.userId === myUserId ? `${myDisplayName} (you)` : m.displayName || 'Learner',
      state: m.state,
    }));

  return {
    id: dto.id,
    kind: dto.roomKind,
    title: dto.title,
    inviteCode: dto.inviteCode ?? undefined,
    sharedWith: dto.sharedWith ?? [],
    hostName: dto.hostName || 'Host',
    isMyGroup: isHost,
    areaId: dto.areaId,
    maxMembers: dto.maxMembers,
    approvedMembers,
    pendingRequests,
    myStatus,
    official: dto.officialRoom,
    muteAll: dto.muteAll,
    allowedSpeakers: dto.allowedSpeakers ?? [],
    messages: (dto.messages ?? []).map((m) => ({
      id: m.id,
      sender: m.senderId === myUserId ? 'me' : m.senderName || 'Peer',
      text: m.senderId === myUserId ? m.body : `${m.senderName}: ${m.body}`,
    })),
  };
}

export function mapDoubtDtoToTicket(dto: DoubtTicketViewDto, myUserId: string): DoubtTicket {
  return {
    id: dto.id,
    boothId: dto.boothId,
    subject: dto.subject,
    title: dto.title,
    description: dto.description,
    status: dto.status,
    messages: (dto.messages ?? []).map((m) => ({
      id: m.id,
      sender: m.senderId === myUserId ? 'me' : 'peer',
      text: m.senderId === myUserId ? m.body : `${m.senderName}: ${m.body}`,
    })),
  };
}

export async function fetchRoomGroupsApi(
  token: string,
  hallId?: string,
): Promise<RoomGroupViewDto[]> {
  const qs = hallId ? `?hallId=${encodeURIComponent(hallId)}` : '';
  const res = await fetch(`${API_BASE}/api/rooms${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await readRoomError(res, 'Failed to fetch rooms'));
  return res.json();
}

export async function createRoomGroupApi(
  token: string,
  payload: {
    kind: 'MEETING' | 'CO_STUDY';
    title: string;
    areaId: string;
    maxMembers: number;
    hallId: string;
    officialRoom?: boolean;
  },
): Promise<RoomGroupViewDto> {
  const res = await fetch(`${API_BASE}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await readRoomError(res, 'Failed to create room'));
  return res.json();
}

export async function joinRoomByCodeApi(
  token: string,
  codeOrTitle: string,
  hallId?: string,
): Promise<RoomGroupViewDto> {
  const res = await fetch(`${API_BASE}/api/rooms/join-by-code`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ codeOrTitle, hallId }),
  });
  if (!res.ok) throw new Error(await readRoomError(res, 'No active invite code matched'));
  return res.json();
}

export async function requestJoinRoomApi(
  token: string,
  groupId: string,
): Promise<RoomGroupViewDto> {
  const res = await fetch(`${API_BASE}/api/rooms/${encodeURIComponent(groupId)}/request`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await readRoomError(res, 'Failed to request join'));
  return res.json();
}

export async function shareRoomInviteApi(
  token: string,
  groupId: string,
  recipientName: string,
): Promise<RoomGroupViewDto> {
  const res = await fetch(`${API_BASE}/api/rooms/${encodeURIComponent(groupId)}/share`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ recipientName }),
  });
  if (!res.ok) throw new Error(await readRoomError(res, 'Failed to share invite'));
  return res.json();
}

export async function decideRoomRequestApi(
  token: string,
  groupId: string,
  targetUserId: string,
  approve: boolean,
  extendIfFull: boolean,
): Promise<RoomGroupViewDto> {
  const res = await fetch(
    `${API_BASE}/api/rooms/${encodeURIComponent(groupId)}/requests/${encodeURIComponent(targetUserId)}/decide`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ approve, extendIfFull }),
    },
  );
  if (!res.ok) throw new Error(await readRoomError(res, 'Failed to decide request'));
  return res.json();
}

export async function extendRoomCapacityApi(
  token: string,
  groupId: string,
  maxMembers: number,
): Promise<RoomGroupViewDto> {
  const res = await fetch(`${API_BASE}/api/rooms/${encodeURIComponent(groupId)}/capacity`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ maxMembers }),
  });
  if (!res.ok) throw new Error(await readRoomError(res, 'Failed to update capacity'));
  return res.json();
}

export async function updateRoomVoiceApi(
  token: string,
  groupId: string,
  payload: { muteAll?: boolean; toggleSpeakerName?: string },
): Promise<RoomGroupViewDto> {
  const res = await fetch(`${API_BASE}/api/rooms/${encodeURIComponent(groupId)}/voice`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await readRoomError(res, 'Failed to update voice controls'));
  return res.json();
}

export async function postRoomMessageApi(
  token: string,
  groupId: string,
  body: string,
): Promise<RoomGroupViewDto> {
  const res = await fetch(`${API_BASE}/api/rooms/${encodeURIComponent(groupId)}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ body }),
  });
  if (!res.ok) throw new Error(await readRoomError(res, 'Failed to send message'));
  return res.json();
}

export async function leaveRoomGroupApi(
  token: string,
  groupId: string,
): Promise<RoomGroupViewDto> {
  const res = await fetch(`${API_BASE}/api/rooms/${encodeURIComponent(groupId)}/leave`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await readRoomError(res, 'Failed to leave room'));
  return res.json();
}

export function subscribeRoomUpdates(
  client: Client | null,
  onRoomUpdate: (dto: RoomGroupViewDto) => void,
): () => void {
  if (!client || !client.connected) return () => {};
  const subMeeting = client.subscribe('/topic/rooms.MEETING', (frame) => {
    try {
      onRoomUpdate(JSON.parse(frame.body) as RoomGroupViewDto);
    } catch {
      // Ignore malformed payload
    }
  });
  const subCoStudy = client.subscribe('/topic/rooms.CO_STUDY', (frame) => {
    try {
      onRoomUpdate(JSON.parse(frame.body) as RoomGroupViewDto);
    } catch {
      // Ignore malformed payload
    }
  });
  return () => {
    try {
      subMeeting.unsubscribe();
      subCoStudy.unsubscribe();
    } catch {
      // Ignore closed socket
    }
  };
}

export async function fetchOpenDoubtsApi(token: string): Promise<DoubtTicketViewDto[]> {
  const res = await fetch(`${API_BASE}/api/doubts`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await readRoomError(res, 'Failed to fetch doubts'));
  return res.json();
}

export async function createDoubtApi(
  token: string,
  payload: { boothId: string; subject: string; title: string; description: string },
): Promise<DoubtTicketViewDto> {
  const res = await fetch(`${API_BASE}/api/doubts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await readRoomError(res, 'Failed to create doubt'));
  return res.json();
}

export async function postDoubtMessageApi(
  token: string,
  ticketId: string,
  body: string,
): Promise<DoubtTicketViewDto> {
  const res = await fetch(`${API_BASE}/api/doubts/${encodeURIComponent(ticketId)}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ body }),
  });
  if (!res.ok) throw new Error(await readRoomError(res, 'Failed to post doubt message'));
  return res.json();
}

export async function resolveDoubtApi(
  token: string,
  ticketId: string,
): Promise<DoubtTicketViewDto> {
  const res = await fetch(`${API_BASE}/api/doubts/${encodeURIComponent(ticketId)}/resolve`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await readRoomError(res, 'Failed to resolve doubt'));
  return res.json();
}

export function subscribeDoubtUpdates(
  client: Client | null,
  onTicketUpdate: (dto: DoubtTicketViewDto) => void,
): () => void {
  if (!client || !client.connected) return () => {};
  const sub = client.subscribe('/topic/doubts', (frame) => {
    try {
      onTicketUpdate(JSON.parse(frame.body) as DoubtTicketViewDto);
    } catch {
      // Ignore malformed payload
    }
  });
  return () => {
    try {
      sub.unsubscribe();
    } catch {
      // Ignore closed socket
    }
  };
}

export async function fetchWhiteboardStrokesApi(
  token: string,
  roomKey: string,
): Promise<WhiteboardStrokeDto[]> {
  const res = await fetch(`${API_BASE}/api/doubts/whiteboard/${encodeURIComponent(roomKey)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];
  return res.json();
}

export async function clearWhiteboardApi(token: string, roomKey: string): Promise<void> {
  await fetch(`${API_BASE}/api/doubts/whiteboard/${encodeURIComponent(roomKey)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => {});
}

export function publishWhiteboardStroke(
  client: Client | null,
  roomKey: string,
  strokePayload: WhiteboardStrokeDto['strokePayload'],
): void {
  if (!client || !client.connected || !roomKey) return;
  client.publish({
    destination: `/app/whiteboard.${roomKey}`,
    body: JSON.stringify(strokePayload),
  });
}

export function subscribeWhiteboardStrokes(
  client: Client | null,
  roomKey: string,
  onEvent: (event: WhiteboardStrokeDto | { clear: true }) => void,
): () => void {
  if (!client || !client.connected || !roomKey) return () => {};
  const sub = client.subscribe(`/topic/whiteboard.${roomKey}`, (frame) => {
    try {
      onEvent(JSON.parse(frame.body) as WhiteboardStrokeDto | { clear: true });
    } catch {
      // Ignore malformed payload
    }
  });
  return () => {
    try {
      sub.unsubscribe();
    } catch {
      // Ignore closed socket
    }
  };
}
