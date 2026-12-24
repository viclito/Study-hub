import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Flag,
  MessageCircle,
  PhoneCall,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { LivePeerState } from '../net/studyHubNet';
import {
  DirectMessageItem,
  fetchDirectMessagesApi,
  fetchFriendRequestsApi,
  fetchFriendsApi,
  FriendItem,
  FriendRequestItem,
  removeFriendApi,
  respondFriendRequestApi,
  searchUsersApi,
  sendDirectMessageApi,
  sendFriendRequestApi,
  UserSearchResult,
} from '../net/socialNet';
import { ZONE_META } from '../world/types';

interface FriendsModalProps {
  token: string;
  myUserId: string;
  isGuestAccount: boolean;
  livePeers: LivePeerState[];
  initialTab?: 'friends' | 'chat' | 'requests' | 'add';
  initialChatFriendId?: string | null;
  latestIncomingMessage?: DirectMessageItem | null;
  socialRefreshTick: number;
  onCallFriend: (friend: FriendItem) => void;
  onUnreadChanged: (unreadMessages: number, pendingRequests: number) => void;
  onClose: () => void;
}

const WARM_BG =
  'radial-gradient(115% 65% at 12% 0%, #f1e6b8 0%, rgba(241,230,184,0) 60%), radial-gradient(105% 70% at 92% 4%, #dceadf 0%, rgba(220,234,223,0) 58%), linear-gradient(180deg, #f4f1e6 0%, #eceee8 52%, #e6ebe3 100%)';

const AMBER_BTN: React.CSSProperties = {
  border: 'none',
  borderRadius: 999,
  padding: '8px 14px',
  fontSize: 12,
  fontWeight: 800,
  background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
  color: '#1E211F',
  boxShadow: '0 4px 12px rgba(245,170,8,0.22)',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 5,
  cursor: 'pointer',
};

const PILL_INPUT: React.CSSProperties = {
  width: '100%',
  border: '1.5px solid rgba(44,48,46,0.09)',
  borderRadius: 999,
  padding: '10px 14px',
  fontSize: 13,
  fontWeight: 600,
  background: '#F8F7F2',
  color: '#1E211F',
  outline: 'none',
};

function formatClock(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function FriendsModal({
  token,
  myUserId,
  isGuestAccount,
  livePeers,
  initialTab = 'friends',
  initialChatFriendId = null,
  latestIncomingMessage,
  socialRefreshTick,
  onCallFriend,
  onUnreadChanged,
  onClose,
}: FriendsModalProps) {
  const [tab, setTab] = useState<'friends' | 'chat' | 'requests' | 'add'>(initialTab);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [incoming, setIncoming] = useState<FriendRequestItem[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequestItem[]>([]);
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(initialChatFriendId);
  const [messages, setMessages] = useState<DirectMessageItem[]>([]);
  const [draftMsg, setDraftMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const onlineMap = new Map(livePeers.map((p) => [p.userId, p]));
  const selectedFriend = friends.find((f) => f.userId === selectedFriendId) ?? null;

  const refreshLists = async () => {
    if (isGuestAccount || !token) return;
    setLoading(true);
    setError(null);
    try {
      const [fr, req] = await Promise.all([
        fetchFriendsApi(token),
        fetchFriendRequestsApi(token),
      ]);
      setFriends(fr);
      setIncoming(req.incoming);
      setOutgoing(req.outgoing);
      const totalUnread = fr.reduce((sum, f) => sum + (f.unreadCount || 0), 0);
      onUnreadChanged(totalUnread, req.incoming.length);
      if (!selectedFriendId && fr.length > 0 && tab === 'chat') {
        setSelectedFriendId(fr[0].userId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load friends.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshLists();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socialRefreshTick, isGuestAccount, token]);

  useEffect(() => {
    if (isGuestAccount || !token || !selectedFriendId || tab !== 'chat') return;
    let active = true;
    fetchDirectMessagesApi(token, selectedFriendId)
      .then((list) => {
        if (!active) return;
        setMessages(list);
        setFriends((prev) => {
          const next = prev.map((f) =>
            f.userId === selectedFriendId ? { ...f, unreadCount: 0 } : f,
          );
          const totalUnread = next.reduce((sum, f) => sum + (f.unreadCount || 0), 0);
          onUnreadChanged(totalUnread, incoming.length);
          return next;
        });
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load chat.');
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFriendId, tab, token, isGuestAccount]);

  useEffect(() => {
    if (!latestIncomingMessage || tab !== 'chat' || !selectedFriendId) return;
    const belongs =
      (latestIncomingMessage.senderId === selectedFriendId &&
        latestIncomingMessage.receiverId === myUserId) ||
      (latestIncomingMessage.senderId === myUserId &&
        latestIncomingMessage.receiverId === selectedFriendId);
    if (!belongs) return;
    setMessages((prev) =>
      prev.some((m) => m.id === latestIncomingMessage.id)
        ? prev
        : [...prev, latestIncomingMessage],
    );
  }, [latestIncomingMessage, tab, selectedFriendId, myUserId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, tab]);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) {
      setError('Type at least 2 characters to search.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const list = await searchUsersApi(token, q);
      setSearchResults(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendRequest = async (targetUserId: string) => {
    setError(null);
    try {
      await sendFriendRequestApi(token, targetUserId);
      setSearchResults((prev) =>
        prev.map((u) =>
          u.userId === targetUserId ? { ...u, relationStatus: 'PENDING_SENT' } : u,
        ),
      );
      await refreshLists();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send request.');
    }
  };

  const handleRespond = async (requestId: string, accept: boolean) => {
    setError(null);
    try {
      await respondFriendRequestApi(token, requestId, accept);
      await refreshLists();
      if (searchQuery.trim().length >= 2) {
        const list = await searchUsersApi(token, searchQuery.trim());
        setSearchResults(list);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not respond.');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFriendId || !draftMsg.trim() || sending) return;
    const text = draftMsg.trim();
    setDraftMsg('');
    setSending(true);
    setError(null);
    try {
      const saved = await sendDirectMessageApi(token, selectedFriendId, text);
      setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
      setFriends((prev) =>
        prev.map((f) =>
          f.userId === selectedFriendId
            ? { ...f, lastMessage: saved.body, lastMessageAt: saved.createdAt }
            : f,
        ),
      );
    } catch (err) {
      setDraftMsg(text);
      setError(err instanceof Error ? err.message : 'Message failed.');
    } finally {
      setSending(false);
    }
  };

  const handleRemoveFriend = async (friendId: string) => {
    try {
      await removeFriendApi(token, friendId);
      if (selectedFriendId === friendId) {
        setSelectedFriendId(null);
        setMessages([]);
      }
      await refreshLists();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove friend.');
    }
  };

  const openChatWith = (friendId: string) => {
    setSelectedFriendId(friendId);
    setTab('chat');
  };

  const totalUnread = friends.reduce((s, f) => s + (f.unreadCount || 0), 0);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(30, 33, 31, 0.42)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 62,
        padding: 14,
      }}
    >
      <div
        style={{
          width: 'min(520px, 100%)',
          maxHeight: '88dvh',
          background: WARM_BG,
          border: '1px solid rgba(44, 48, 46, 0.08)',
          borderRadius: 24,
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          overflow: 'hidden',
          boxShadow: '0 20px 50px rgba(30, 33, 31, 0.2)',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 8px rgba(44,48,46,0.06)',
              flexShrink: 0,
            }}
          >
            <Users size={18} color="#4E7C57" />
          </div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#1E211F', flex: 1 }}>
            Friends
          </h2>
          <button
            onClick={onClose}
            aria-label="Close friends"
            style={{
              width: 32,
              height: 32,
              borderRadius: '50%',
              border: 'none',
              background: 'rgba(255,255,255,0.9)',
              color: '#3F4441',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Pill Tabs */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: 4,
            background: 'rgba(255,255,255,0.72)',
            padding: 4,
            borderRadius: 999,
            border: '1px solid rgba(44,48,46,0.06)',
          }}
        >
          {([
            { id: 'friends', label: `Friends` },
            { id: 'chat', label: totalUnread > 0 ? `Chat (${totalUnread})` : 'Chat' },
            { id: 'requests', label: incoming.length > 0 ? `Req (${incoming.length})` : 'Requests' },
            { id: 'add', label: 'Add' },
          ] as const).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setTab(t.id);
                  setError(null);
                  if (t.id === 'chat' && !selectedFriendId && friends.length > 0) {
                    setSelectedFriendId(friends[0].userId);
                  }
                }}
                style={{
                  border: 'none',
                  borderRadius: 999,
                  padding: '8px 4px',
                  fontSize: 11.5,
                  fontWeight: 700,
                  background: active
                    ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                    : 'transparent',
                  color: active ? '#1E211F' : '#6B6E6B',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {isGuestAccount ? (
          <div
            style={{
              background: '#fff',
              borderRadius: 18,
              padding: '26px 18px',
              textAlign: 'center',
              fontSize: 13,
              fontWeight: 600,
              color: '#575B54',
            }}
          >
            Sign in with Google or an email account to add friends, send messages, and call study buddies.
          </div>
        ) : (
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, minHeight: 260 }}>
            {error && (
              <div
                style={{
                  background: 'rgba(253,242,240,0.96)',
                  border: '1px solid rgba(196,78,72,0.45)',
                  color: '#C44E48',
                  borderRadius: 14,
                  padding: '8px 12px',
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                {error}
              </div>
            )}

            {/* FRIENDS LIST */}
            {tab === 'friends' && (
              <>
                {friends.length === 0 ? (
                  <div
                    style={{
                      background: '#fff',
                      borderRadius: 18,
                      padding: '26px 16px',
                      textAlign: 'center',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#1E211F' }}>
                      No friends yet
                    </div>
                    <div style={{ fontSize: 12, color: '#73766E' }}>
                      Add your study buddies to call them in when you arrive early and chat anytime.
                    </div>
                    <button onClick={() => setTab('add')} style={AMBER_BTN}>
                      <UserPlus size={14} /> Add Friends
                    </button>
                  </div>
                ) : (
                  friends.map((f) => {
                    const live = onlineMap.get(f.userId);
                    return (
                      <div
                        key={f.userId}
                        style={{
                          background: '#fff',
                          borderRadius: 18,
                          padding: '12px 14px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          boxShadow: '0 4px 12px rgba(30,33,31,0.04)',
                        }}
                      >
                        <div
                          style={{
                            position: 'relative',
                            width: 40,
                            height: 40,
                            borderRadius: '50%',
                            background: 'rgba(245,170,8,0.16)',
                            color: '#9C6D00',
                            fontWeight: 800,
                            fontSize: 15,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {f.displayName.slice(0, 1).toUpperCase()}
                          <span
                            style={{
                              position: 'absolute',
                              right: 0,
                              bottom: 0,
                              width: 11,
                              height: 11,
                              borderRadius: '50%',
                              border: '2px solid #fff',
                              background: live ? '#4E9A57' : '#B5B8B1',
                            }}
                          />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 800, color: '#1E211F', display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {f.displayName}
                            </span>
                            {f.unreadCount > 0 && (
                              <span
                                style={{
                                  fontSize: 10,
                                  fontWeight: 800,
                                  padding: '1px 6px',
                                  borderRadius: 999,
                                  background: '#F5AA08',
                                  color: '#1E211F',
                                }}
                              >
                                {f.unreadCount}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 11.5, color: '#73766E', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {live
                              ? `Online · ${ZONE_META[live.zone]?.shortLabel ?? live.zone}`
                              : f.lastMessage
                                ? f.lastMessage
                                : 'Offline'}
                          </div>
                        </div>
                        <button
                          onClick={() => openChatWith(f.userId)}
                          title="Message"
                          style={{
                            border: '1px solid rgba(44,48,46,0.1)',
                            background: '#F8F7F2',
                            color: '#1E211F',
                            borderRadius: 999,
                            width: 34,
                            height: 34,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          <MessageCircle size={15} />
                        </button>
                        <button
                          onClick={() => onCallFriend(f)}
                          title="Ring friend to join study"
                          style={{ ...AMBER_BTN, padding: '8px 11px', fontSize: 11.5, flexShrink: 0 }}
                        >
                          <PhoneCall size={13} /> Call
                        </button>
                        <button
                          onClick={async () => {
                            const ok = window.confirm(
                              `Report & block ${f.displayName}? They will be removed from your friends list so they cannot message or call you.`,
                            );
                            if (!ok) return;
                            await handleRemoveFriend(f.userId);
                            const subject = encodeURIComponent(`Report user: ${f.displayName} (${f.userId})`);
                            const body = encodeURIComponent(`Please review user ${f.displayName} (ID: ${f.userId}) in bervic Study Center.`);
                            window.open(`mailto:bersisvinslin@gmail.com?subject=${subject}&body=${body}`, '_blank');
                          }}
                          title="Report & block user"
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: '#A1A49C',
                            display: 'flex',
                            padding: 4,
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          <Flag size={14} />
                        </button>
                        <button
                          onClick={() => handleRemoveFriend(f.userId)}
                          title="Remove & block friend"
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: '#A1A49C',
                            display: 'flex',
                            padding: 4,
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    );
                  })
                )}
              </>
            )}

            {/* DIRECT MESSAGES */}
            {tab === 'chat' && (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 280 }}>
                {friends.length === 0 ? (
                  <div style={{ background: '#fff', borderRadius: 18, padding: 20, textAlign: 'center', fontSize: 12.5, color: '#73766E' }}>
                    Add a friend first to start messaging.
                  </div>
                ) : (
                  <>
                    {/* Friend selector chips */}
                    <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
                      {friends.map((f) => {
                        const active = f.userId === selectedFriendId;
                        return (
                          <button
                            key={f.userId}
                            onClick={() => setSelectedFriendId(f.userId)}
                            style={{
                              border: active ? '1.5px solid #F5AA08' : '1px solid rgba(44,48,46,0.08)',
                              background: active ? '#fff' : 'rgba(255,255,255,0.65)',
                              color: '#1E211F',
                              borderRadius: 999,
                              padding: '6px 12px',
                              fontSize: 12,
                              fontWeight: 700,
                              whiteSpace: 'nowrap',
                              cursor: 'pointer',
                              flexShrink: 0,
                            }}
                          >
                            {f.displayName}
                            {f.unreadCount > 0 ? ` (${f.unreadCount})` : ''}
                          </button>
                        );
                      })}
                    </div>

                    {selectedFriend && (
                      <div
                        style={{
                          flex: 1,
                          background: '#fff',
                          borderRadius: 18,
                          padding: 12,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                          minHeight: 220,
                          maxHeight: '48dvh',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 6, borderBottom: '1px solid rgba(44,48,46,0.06)' }}>
                          <div>
                            <div style={{ fontSize: 13.5, fontWeight: 800, color: '#1E211F' }}>
                              {selectedFriend.displayName}
                            </div>
                            <div style={{ fontSize: 11, color: '#73766E' }}>
                              {onlineMap.has(selectedFriend.userId)
                                ? `Online now`
                                : 'Offline · delivered when they open app'}
                            </div>
                          </div>
                          <button
                            onClick={() => onCallFriend(selectedFriend)}
                            style={{ ...AMBER_BTN, padding: '6px 12px', fontSize: 11.5 }}
                          >
                            <PhoneCall size={13} /> Ring
                          </button>
                        </div>

                        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, paddingRight: 2 }}>
                          {messages.length === 0 ? (
                            <div style={{ fontSize: 12, color: '#8A8D84', textAlign: 'center', marginTop: 28 }}>
                              Say hi to {selectedFriend.displayName}!
                            </div>
                          ) : (
                            messages.map((m) => {
                              const mine = m.senderId === myUserId;
                              return (
                                <div
                                  key={m.id}
                                  style={{
                                    alignSelf: mine ? 'flex-end' : 'flex-start',
                                    background: mine
                                      ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                                      : '#F2F1EC',
                                    color: '#1E211F',
                                    borderRadius: mine ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                                    padding: '8px 12px',
                                    maxWidth: '82%',
                                    fontSize: 13,
                                  }}
                                >
                                  <div>{m.body}</div>
                                  <div style={{ fontSize: 9.5, opacity: 0.65, textAlign: mine ? 'right' : 'left', marginTop: 2 }}>
                                    {formatClock(m.createdAt)}
                                  </div>
                                </div>
                              );
                            })
                          )}
                          <div ref={chatEndRef} />
                        </div>

                        <form onSubmit={handleSendMessage} style={{ display: 'flex', gap: 7 }}>
                          <input
                            value={draftMsg}
                            onChange={(e) => setDraftMsg(e.target.value)}
                            placeholder="Write a message..."
                            style={{ ...PILL_INPUT, flex: 1 }}
                          />
                          <button
                            type="submit"
                            disabled={!draftMsg.trim() || sending}
                            style={{ ...AMBER_BTN, padding: '0 14px', opacity: draftMsg.trim() ? 1 : 0.5 }}
                          >
                            <Send size={14} />
                          </button>
                        </form>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* FRIEND REQUESTS */}
            {tab === 'requests' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#575B54', paddingLeft: 4 }}>
                  Incoming ({incoming.length})
                </div>
                {incoming.length === 0 ? (
                  <div style={{ background: '#fff', borderRadius: 16, padding: 14, fontSize: 12, color: '#73766E', textAlign: 'center' }}>
                    No pending friend requests.
                  </div>
                ) : (
                  incoming.map((r) => (
                    <div
                      key={r.requestId}
                      style={{
                        background: '#fff',
                        borderRadius: 16,
                        padding: '10px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#1E211F' }}>{r.senderName}</div>
                        {r.senderUsername && (
                          <div style={{ fontSize: 11, color: '#73766E' }}>@{r.senderUsername}</div>
                        )}
                      </div>
                      <button onClick={() => handleRespond(r.requestId, true)} style={AMBER_BTN}>
                        <Check size={13} /> Accept
                      </button>
                      <button
                        onClick={() => handleRespond(r.requestId, false)}
                        style={{
                          border: '1px solid rgba(44,48,46,0.12)',
                          background: '#F8F7F2',
                          color: '#575B54',
                          borderRadius: 999,
                          padding: '7px 11px',
                          fontSize: 11.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Decline
                      </button>
                    </div>
                  ))
                )}

                {outgoing.length > 0 && (
                  <>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#575B54', paddingLeft: 4, marginTop: 4 }}>
                      Sent ({outgoing.length})
                    </div>
                    {outgoing.map((r) => (
                      <div
                        key={r.requestId}
                        style={{
                          background: '#fff',
                          borderRadius: 16,
                          padding: '10px 12px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span style={{ fontSize: 13, fontWeight: 700, color: '#1E211F' }}>{r.receiverName}</span>
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#9C6D00' }}>Pending</span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}

            {/* ADD / SEARCH FRIENDS */}
            {tab === 'add' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <form onSubmit={handleSearch} style={{ display: 'flex', gap: 7 }}>
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by name, username, or email"
                    style={{ ...PILL_INPUT, flex: 1 }}
                  />
                  <button type="submit" style={{ ...AMBER_BTN, padding: '0 15px' }}>
                    <Search size={14} />
                  </button>
                </form>

                {loading && (
                  <div style={{ fontSize: 12, color: '#73766E', textAlign: 'center', padding: 8 }}>
                    Searching...
                  </div>
                )}

                {!loading && searchResults.length === 0 && searchQuery.trim().length >= 2 && (
                  <div style={{ background: '#fff', borderRadius: 16, padding: 14, fontSize: 12, color: '#73766E', textAlign: 'center' }}>
                    No matching accounts found.
                  </div>
                )}

                {searchResults.map((u) => (
                  <div
                    key={u.userId}
                    style={{
                      background: '#fff',
                      borderRadius: 16,
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 800, color: '#1E211F' }}>
                        {u.displayName}
                      </div>
                      <div style={{ fontSize: 11, color: '#73766E' }}>
                        {u.username ? `@${u.username} · ` : ''}
                        {u.email}
                      </div>
                    </div>
                    {u.relationStatus === 'FRIEND' ? (
                      <span style={{ fontSize: 11.5, fontWeight: 800, color: '#4E7C57' }}>Friends</span>
                    ) : u.relationStatus === 'PENDING_SENT' ? (
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: '#9C6D00' }}>Requested</span>
                    ) : u.relationStatus === 'PENDING_RECEIVED' && u.requestId ? (
                      <button onClick={() => handleRespond(u.requestId!, true)} style={AMBER_BTN}>
                        Accept
                      </button>
                    ) : (
                      <button onClick={() => handleSendRequest(u.userId)} style={AMBER_BTN}>
                        <UserPlus size={13} /> Add
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
