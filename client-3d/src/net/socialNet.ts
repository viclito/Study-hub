import { Client } from '@stomp/stompjs';

export interface UserSearchResult {
  userId: string;
  displayName: string;
  username?: string | null;
  email: string;
  avatarUrl?: string | null;
  relationStatus: 'NONE' | 'FRIEND' | 'PENDING_SENT' | 'PENDING_RECEIVED';
  requestId?: string | null;
}

export interface FriendItem {
  userId: string;
  displayName: string;
  username?: string | null;
  email: string;
  avatarUrl?: string | null;
  lastMessage?: string | null;
  lastMessageAt?: number | null;
  unreadCount: number;
}

export interface FriendRequestItem {
  requestId: string;
  senderId: string;
  senderName: string;
  senderUsername?: string | null;
  receiverId: string;
  receiverName: string;
  receiverUsername?: string | null;
  status: string;
  createdAt: number;
}

export interface RequestsBundle {
  incoming: FriendRequestItem[];
  outgoing: FriendRequestItem[];
}

export interface DirectMessageItem {
  id: string;
  senderId: string;
  receiverId: string;
  body: string;
  createdAt: number;
  readAt?: number | null;
}

export interface UnreadSummary {
  unreadMessages: number;
  pendingRequests: number;
}

export interface FriendCallRingEvent {
  callId: string;
  callerId: string;
  callerName: string;
  lobbyId?: string | null;
  lobbyName?: string | null;
  message: string;
  timestamp: number;
}

export interface FriendCallResponseEvent {
  callId: string;
  responderId: string;
  responderName: string;
  status: 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'MISSED';
  timestamp: number;
}

export interface SocialEventMessage {
  type: 'FRIEND_REQUEST' | 'FRIEND_UPDATED' | 'DIRECT_MESSAGE' | 'CALL_RING' | 'CALL_RESPONSE' | 'LOBBY_INVITE';
  payload: unknown;
  timestamp: number;
}

const API_BASE = import.meta.env.VITE_API_BASE ?? '';

async function readSocialError(res: Response, fallback: string): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return `${fallback} (${res.status})`;
    try {
      const json = JSON.parse(text) as { message?: string; error?: string };
      return json.message || json.error || fallback;
    } catch {
      return text.slice(0, 140);
    }
  } catch {
    return `${fallback} (${res.status})`;
  }
}

export async function searchUsersApi(token: string, query: string): Promise<UserSearchResult[]> {
  const res = await fetch(`${API_BASE}/api/social/search?q=${encodeURIComponent(query)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await readSocialError(res, 'Search failed'));
  return res.json();
}

export async function fetchFriendsApi(token: string): Promise<FriendItem[]> {
  const res = await fetch(`${API_BASE}/api/social/friends`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await readSocialError(res, 'Failed to load friends'));
  return res.json();
}

export async function fetchFriendRequestsApi(token: string): Promise<RequestsBundle> {
  const res = await fetch(`${API_BASE}/api/social/requests`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await readSocialError(res, 'Failed to load requests'));
  return res.json();
}

export async function sendFriendRequestApi(
  token: string,
  targetUserId: string,
): Promise<FriendRequestItem> {
  const res = await fetch(`${API_BASE}/api/social/requests`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ targetUserId }),
  });
  if (!res.ok) throw new Error(await readSocialError(res, 'Could not send request'));
  return res.json();
}

export async function respondFriendRequestApi(
  token: string,
  requestId: string,
  accept: boolean,
): Promise<FriendRequestItem> {
  const res = await fetch(`${API_BASE}/api/social/requests/${requestId}/respond`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ accept }),
  });
  if (!res.ok) throw new Error(await readSocialError(res, 'Could not update request'));
  return res.json();
}

export async function removeFriendApi(token: string, friendId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/social/friends/${friendId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await readSocialError(res, 'Could not remove friend'));
}

export async function fetchDirectMessagesApi(
  token: string,
  friendId: string,
): Promise<DirectMessageItem[]> {
  const res = await fetch(`${API_BASE}/api/social/messages/${friendId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await readSocialError(res, 'Failed to load messages'));
  return res.json();
}

export async function sendDirectMessageApi(
  token: string,
  friendId: string,
  body: string,
): Promise<DirectMessageItem> {
  const res = await fetch(`${API_BASE}/api/social/messages/${friendId}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ body }),
  });
  if (!res.ok) throw new Error(await readSocialError(res, 'Failed to send message'));
  return res.json();
}

export async function fetchUnreadSummaryApi(token: string): Promise<UnreadSummary> {
  const res = await fetch(`${API_BASE}/api/social/unread`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await readSocialError(res, 'Failed to load unread counts'));
  return res.json();
}

export function subscribeUserSocial(
  client: Client | null,
  myUserId: string,
  onEvent: (event: SocialEventMessage) => void,
): () => void {
  if (!client || !client.connected || !myUserId) return () => {};
  const sub = client.subscribe(`/topic/user.${myUserId}.social`, (frame) => {
    try {
      const event = JSON.parse(frame.body) as SocialEventMessage;
      if (event && event.type) onEvent(event);
    } catch {
      // Ignore malformed payload
    }
  });
  return () => {
    try {
      sub.unsubscribe();
    } catch {
      // Ignore closed socket unsubscribe errors
    }
  };
}

export function publishFriendCall(
  client: Client | null,
  payload: {
    callId: string;
    targetUserId: string;
    callerName: string;
    lobbyId?: string;
    lobbyName?: string;
    message?: string;
  },
): boolean {
  if (!client || !client.connected) return false;
  client.publish({
    destination: '/app/social.call',
    body: JSON.stringify(payload),
  });
  return true;
}

export function publishFriendCallRespond(
  client: Client | null,
  payload: {
    callId: string;
    targetUserId: string;
    responderName: string;
    status: 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'MISSED';
  },
): boolean {
  if (!client || !client.connected) return false;
  client.publish({
    destination: '/app/social.call.respond',
    body: JSON.stringify(payload),
  });
  return true;
}
