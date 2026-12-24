import { useEffect, useState } from 'react';
import {
  Bell,
  Copy,
  Globe,
  GraduationCap,
  Link2,
  Lock,
  Megaphone,
  Mic,
  PhoneCall,
  Plus,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  Users,
  VolumeX,
  X,
} from 'lucide-react';
import {
  buildPublicInviteLink,
  fetchLobbyMembersApi,
  LivePeerState,
  LobbyMemberDto,
  sendLobbyInvitationsApi,
  updateMemberBatchGroupApi,
} from '../net/studyHubNet';
import { isLobbyNameTaken, suggestAlternativeLobbyNames } from '../world/lobbyNameHelper';
import { HallSettings, RoomGroupSession, UserRole, ZONE_META, ZoneType } from '../world/types';

interface LecturerControlModalProps {
  role: UserRole;
  accessToken: string;
  currentUserId: string;
  currentUserName: string;
  halls: HallSettings[];
  livePeers: LivePeerState[];
  onSelectHall: (id: string) => void;
  onCreateHall: (name: string, subjectTag: string, assignedStudents: number, maxCapacity: number) => void;
  onArchiveHall: (id: string) => void;
  onUpdateHall: (id: string, patch: Partial<HallSettings>) => void;
  onSendLobbyAlert: (hallId: string, message: string) => void;
  onCallStudentToSpeak: (hallId: string, peer: LivePeerState, message?: string) => void;
  onEnterPrivateMeeting: (session: RoomGroupSession) => void;
  onCreateOfficialRoom: (kind: 'MEETING' | 'CO_STUDY', title: string, maxMembers: number) => void;
  sessions: RoomGroupSession[];
  onClose: () => void;
}

const WARM_BG =
  'radial-gradient(115% 65% at 12% 0%, #f1e6b8 0%, rgba(241,230,184,0) 60%), radial-gradient(105% 70% at 92% 4%, #dceadf 0%, rgba(220,234,223,0) 58%), linear-gradient(180deg, #f4f1e6 0%, #eceee8 52%, #e6ebe3 100%)';

const CARD_STYLE: React.CSSProperties = {
  background: '#ffffff',
  borderRadius: 18,
  padding: 14,
  border: '1px solid rgba(44, 48, 46, 0.06)',
  boxShadow: '0 4px 14px rgba(30, 33, 31, 0.04)',
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
};

const PILL_INPUT: React.CSSProperties = {
  width: '100%',
  border: '1.5px solid rgba(44, 48, 46, 0.09)',
  borderRadius: 999,
  padding: '10px 14px',
  fontSize: 13,
  fontWeight: 600,
  background: '#F8F7F2',
  color: '#1E211F',
  outline: 'none',
};

const AMBER_BTN: React.CSSProperties = {
  border: 'none',
  borderRadius: 999,
  padding: '11px 16px',
  fontSize: 13.5,
  fontWeight: 800,
  background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
  color: '#1E211F',
  boxShadow: '0 6px 16px rgba(245, 170, 8, 0.25)',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  cursor: 'pointer',
};

export function LecturerControlModal({
  role,
  accessToken,
  currentUserId,
  currentUserName,
  halls,
  livePeers,
  onSelectHall,
  onCreateHall,
  onArchiveHall,
  onUpdateHall,
  onSendLobbyAlert,
  onCallStudentToSpeak,
  onEnterPrivateMeeting,
  onCreateOfficialRoom,
  sessions,
  onClose,
}: LecturerControlModalProps) {
  const isStaff = role === 'STAFF';
  // Strictly scope management to ONLY the single lobby created by this lecturer
  const myHall =
    halls.find(
      (h) =>
        (currentUserId && h.createdBy === currentUserId) ||
        (currentUserName && h.createdBy.trim().toLowerCase() === currentUserName.trim().toLowerCase()),
    ) ?? null;

  const [newHallName, setNewHallName] = useState('');
  const [newHallSubject, setNewHallSubject] = useState('General');
  const [newHallCap, setNewHallCap] = useState(30);
  const [draftAnnouncement, setDraftAnnouncement] = useState(myHall?.announcement ?? '');
  const [liveAlertText, setLiveAlertText] = useState('');
  const [callNote, setCallNote] = useState('');
  const [roster, setRoster] = useState<LobbyMemberDto[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedBatch, setSelectedBatch] = useState<string>('ALL');
  const [customBatch, setCustomBatch] = useState<string>('');
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const PRESET_BATCHES = ['General', 'Banking', 'SSC', 'Railways', 'TNPSC', 'UPSC'];

  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState<'MEETING' | 'CO_STUDY'>('MEETING');
  const [newMax, setNewMax] = useState(20);

  useEffect(() => {
    setDraftAnnouncement(myHall?.announcement ?? '');
  }, [myHall?.id, myHall?.announcement]);

  const loadRoster = () => {
    if (!myHall || !accessToken || !/^[0-9a-f-]{36}$/i.test(myHall.id)) return;
    setRosterLoading(true);
    fetchLobbyMembersApi(accessToken, myHall.id)
      .then((list) => setRoster(list))
      .finally(() => setRosterLoading(false));
  };

  useEffect(() => {
    loadRoster();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myHall?.id, accessToken]);

  const officialRooms = sessions.filter((s) => s.official);
  const privateMeetings = sessions.filter((s) => s.kind === 'MEETING');
  const onlinePeersMap = new Map(
    (myHall
      ? livePeers.filter(
          (p) => p.userId !== currentUserId && (!p.hallId || p.hallId === myHall.id),
        )
      : []
    ).map((p) => [p.userId, p]),
  );

  // Merge live online students + persistent PostgreSQL roster so lecturer sees EVERY student!
  const mergedStudents: Array<{
    userId: string;
    displayName: string;
    email: string;
    zone: string;
    batchGroup: string;
    online: boolean;
    lastSeenAt: number;
    peerObj: LivePeerState;
  }> = [];
  const seenIds = new Set<string>();
  onlinePeersMap.forEach((p) => {
    seenIds.add(p.userId);
    const dbMatch = roster.find((r) => r.userId === p.userId);
    mergedStudents.push({
      userId: p.userId,
      displayName: p.displayName,
      email: dbMatch?.email ?? '',
      zone: p.zone,
      batchGroup: dbMatch?.batchGroup || 'General',
      online: true,
      lastSeenAt: p.lastSeenMs,
      peerObj: p,
    });
  });
  for (const r of roster) {
    if (seenIds.has(r.userId) || r.userId === currentUserId) continue;
    mergedStudents.push({
      userId: r.userId,
      displayName: r.displayName,
      email: r.email,
      zone: r.lastZone || 'LOBBY',
      batchGroup: r.batchGroup || 'General',
      online: false,
      lastSeenAt: r.lastSeenAt,
      peerObj: {
        userId: r.userId,
        displayName: r.displayName,
        x: 0,
        z: 0,
        yaw: 0,
        zone: (r.lastZone as ZoneType) || 'LOBBY',
        seatId: null,
        state: 'IDLE',
        hallId: myHall?.id ?? null,
        lastSeenMs: r.lastSeenAt,
      },
    });
  }
  const availableBatches = Array.from(
    new Set([
      ...PRESET_BATCHES,
      ...mergedStudents.map((s) => s.batchGroup).filter(Boolean),
    ]),
  );
  const batchFiltered =
    selectedBatch === 'ALL'
      ? mergedStudents
      : mergedStudents.filter(
          (s) => (s.batchGroup || 'General').toLowerCase() === selectedBatch.toLowerCase(),
        );
  const q = studentSearch.trim().toLowerCase();
  const filteredStudents = q
    ? batchFiltered.filter(
        (s) =>
          s.displayName.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          s.batchGroup.toLowerCase().includes(q),
      )
    : batchFiltered;
  const onlineCount = mergedStudents.filter((s) => s.online).length;
  const nameTaken = isLobbyNameTaken(newHallName, halls);
  const nameSuggestions = nameTaken ? suggestAlternativeLobbyNames(newHallName, halls) : [];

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
        zIndex: 60,
        padding: 14,
      }}
    >
      <div
        style={{
          width: 'min(480px, 100%)',
          maxHeight: '88dvh',
          overflowY: 'auto',
          background: WARM_BG,
          border: '1px solid rgba(44, 48, 46, 0.08)',
          borderRadius: 24,
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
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
            <GraduationCap size={19} color="#D49A14" />
          </div>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#1E211F', flex: 1 }}>
            Lecturer Room
          </h2>
          <button
            onClick={onClose}
            aria-label="Close lecturer room"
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

        {/* Hard block for Students */}
        {!isStaff ? (
          <div style={{ ...CARD_STYLE, alignItems: 'center', textAlign: 'center', padding: '26px 18px' }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                background: 'rgba(196, 78, 72, 0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Lock size={22} color="#C44E48" />
            </div>
            <div style={{ fontSize: 15, fontWeight: 800, color: '#1E211F' }}>
              Lecturers Only
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: '#6B6E6B' }}>
              Students cannot access the Lecturer Room.
            </div>
            <button onClick={onClose} style={{ ...AMBER_BTN, width: '100%', marginTop: 4 }}>
              Back
            </button>
          </div>
        ) : (
          <>
            {/* My Single Lobby Card (1 lobby max per lecturer) */}
            <div style={CARD_STYLE}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, fontWeight: 800, color: '#1E211F' }}>
                  My Lobby ({myHall ? '1' : '0'}/1)
                </span>
                {myHall && (
                  <span
                    style={{
                      fontSize: 10.5,
                      fontWeight: 700,
                      padding: '3px 9px',
                      borderRadius: 999,
                      background: 'rgba(93,138,102,0.14)',
                      color: '#4E7C57',
                    }}
                  >
                    {myHall.subjectTag} · {myHall.maxCapacity} seats
                  </span>
                )}
              </div>

              {!myHall ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                  <div>
                    <input
                      value={newHallName}
                      onChange={(e) => setNewHallName(e.target.value)}
                      placeholder="Lobby name"
                      style={{
                        ...PILL_INPUT,
                        border: nameTaken ? '1.5px solid #F5AA08' : PILL_INPUT.border,
                      }}
                    />
                    {nameTaken && (
                      <div
                        style={{
                          marginTop: 7,
                          background: 'rgba(255, 244, 214, 0.96)',
                          border: '1px solid rgba(245, 170, 8, 0.5)',
                          borderRadius: 14,
                          padding: '8px 10px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#7D5800' }}>
                          Name taken. Try one:
                        </span>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                          {nameSuggestions.map((alt) => (
                            <button
                              key={alt}
                              type="button"
                              onClick={() => setNewHallName(alt)}
                              style={{
                                border: '1px solid rgba(245,170,8,0.6)',
                                background: '#fff',
                                color: '#1E211F',
                                borderRadius: 999,
                                padding: '4px 10px',
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {alt}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 96px', gap: 8 }}>
                    <input
                      value={newHallSubject}
                      onChange={(e) => setNewHallSubject(e.target.value)}
                      placeholder="Subject"
                      style={PILL_INPUT}
                    />
                    <input
                      type="number"
                      min={2}
                      max={50}
                      value={newHallCap}
                      onChange={(e) =>
                        setNewHallCap(Math.max(2, Math.min(50, Number(e.target.value) || 30)))
                      }
                      aria-label="Max seats"
                      style={{ ...PILL_INPUT, textAlign: 'center' }}
                    />
                  </div>

                  <button
                    disabled={!newHallName.trim() || nameTaken}
                    onClick={() => {
                      const clean = newHallName.trim();
                      if (!clean || nameTaken) return;
                      onCreateHall(clean, newHallSubject.trim() || 'General', 0, newHallCap);
                      setNewHallName('');
                    }}
                    style={{
                      ...AMBER_BTN,
                      opacity: newHallName.trim() && !nameTaken ? 1 : 0.5,
                    }}
                  >
                    <Plus size={15} /> Create My Lobby
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      background: '#F8F7F2',
                      borderRadius: 14,
                      padding: '10px 12px',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 14.5,
                          fontWeight: 800,
                          color: '#1E211F',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {myHall.name}
                      </div>
                      <div style={{ fontSize: 11.5, fontWeight: 600, color: '#6B6E6B' }}>
                        Only you can manage this lobby
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button
                        onClick={() => onSelectHall(myHall.id)}
                        style={{
                          border: 'none',
                          borderRadius: 999,
                          padding: '7px 12px',
                          fontSize: 11.5,
                          fontWeight: 800,
                          background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
                          color: '#1E211F',
                          cursor: 'pointer',
                        }}
                      >
                        Open
                      </button>
                      <button
                        onClick={() => onArchiveHall(myHall.id)}
                        aria-label="Delete my lobby"
                        style={{
                          border: '1px solid rgba(196,78,72,0.35)',
                          borderRadius: 999,
                          width: 32,
                          height: 32,
                          background: 'rgba(196,78,72,0.08)',
                          color: '#C44E48',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Quick Lobby Controls */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 7 }}>
                    <button
                      onClick={() => onUpdateHall(myHall.id, { examMode: !myHall.examMode })}
                      style={{
                        border: myHall.examMode ? '1.5px solid #C44E48' : '1px solid rgba(44,48,46,0.1)',
                        borderRadius: 999,
                        padding: '8px 6px',
                        fontSize: 11.5,
                        fontWeight: 700,
                        background: myHall.examMode ? 'rgba(196,78,72,0.12)' : '#F7F6F1',
                        color: myHall.examMode ? '#C44E48' : '#3F4441',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                        cursor: 'pointer',
                      }}
                    >
                      <VolumeX size={13} /> Silence
                    </button>
                    <button
                      onClick={() => onUpdateHall(myHall.id, { voiceEnabled: !myHall.voiceEnabled })}
                      style={{
                        border: myHall.voiceEnabled ? '1.5px solid #4E7C57' : '1px solid rgba(44,48,46,0.1)',
                        borderRadius: 999,
                        padding: '8px 6px',
                        fontSize: 11.5,
                        fontWeight: 700,
                        background: myHall.voiceEnabled ? 'rgba(93,138,102,0.14)' : '#F7F6F1',
                        color: myHall.voiceEnabled ? '#4E7C57' : '#3F4441',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                        cursor: 'pointer',
                      }}
                    >
                      <Mic size={13} /> Voice
                    </button>
                    <button
                      onClick={() =>
                        onUpdateHall(myHall.id, { allowStudentGroups: !myHall.allowStudentGroups })
                      }
                      style={{
                        border: myHall.allowStudentGroups ? '1.5px solid #F5AA08' : '1px solid rgba(44,48,46,0.1)',
                        borderRadius: 999,
                        padding: '8px 6px',
                        fontSize: 11.5,
                        fontWeight: 700,
                        background: myHall.allowStudentGroups ? 'rgba(245,170,8,0.16)' : '#F7F6F1',
                        color: myHall.allowStudentGroups ? '#9C6D00' : '#3F4441',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                        cursor: 'pointer',
                      }}
                    >
                      <Users size={13} /> Groups
                    </button>
                    <button
                      onClick={() => onUpdateHall(myHall.id, { isPrivate: !myHall.isPrivate })}
                      style={{
                        border: myHall.isPrivate ? '1.5px solid #D98245' : '1px solid rgba(44,48,46,0.1)',
                        borderRadius: 999,
                        padding: '8px 6px',
                        fontSize: 11.5,
                        fontWeight: 700,
                        background: myHall.isPrivate ? 'rgba(217,130,69,0.14)' : '#F7F6F1',
                        color: myHall.isPrivate ? '#B25A1E' : '#3F4441',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                        cursor: 'pointer',
                      }}
                    >
                      {myHall.isPrivate ? <Lock size={13} /> : <Globe size={13} />}
                      {myHall.isPrivate ? 'Private' : 'Public'}
                    </button>
                  </div>

                  {/* Private Lobby Invite Link & Code */}
                  {myHall.isPrivate && myHall.inviteCode && (
                    <div
                      style={{
                        background: '#FFF9E6',
                        border: '1px solid rgba(245,170,8,0.4)',
                        borderRadius: 14,
                        padding: '10px 11px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 7,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 800, color: '#8A5D00', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <Link2 size={13} /> Invite Code: {myHall.inviteCode}
                        </span>
                        <span style={{ fontSize: 10, fontWeight: 700, color: '#73766E' }}>
                          Saved to roster on join
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          onClick={async () => {
                            const url = buildPublicInviteLink(myHall.inviteCode!);
                            try {
                              await navigator.clipboard.writeText(url);
                            } catch {
                              // Ignore clipboard errors
                            }
                            setCopiedInvite(true);
                            window.setTimeout(() => setCopiedInvite(false), 1800);
                          }}
                          style={{
                            flex: 1,
                            border: '1px solid rgba(245,170,8,0.45)',
                            background: '#fff',
                            color: '#1E211F',
                            borderRadius: 999,
                            padding: '7px 10px',
                            fontSize: 11.5,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                            cursor: 'pointer',
                          }}
                        >
                          <Copy size={12} /> {copiedInvite ? 'Link Copied!' : 'Copy Invite Link'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const url = buildPublicInviteLink(myHall.inviteCode!);
                            const text = `Join my private study lobby "${myHall.name}" on bervic Study Center!\nCode: ${myHall.inviteCode}\n${url}`;
                            if (navigator.share) {
                              try {
                                await navigator.share({ title: myHall.name, text, url });
                              } catch {
                                // Cancelled
                              }
                            } else {
                              try {
                                await navigator.clipboard.writeText(text);
                              } catch {
                                // Ignore
                              }
                              setCopiedInvite(true);
                              window.setTimeout(() => setCopiedInvite(false), 1800);
                            }
                          }}
                          style={{ ...AMBER_BTN, padding: '7px 12px', fontSize: 11.5, flexShrink: 0 }}
                        >
                          <Share2 size={12} /> Share
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Announcement */}
                  <div style={{ display: 'flex', gap: 7 }}>
                    <input
                      value={draftAnnouncement}
                      onChange={(e) => setDraftAnnouncement(e.target.value)}
                      placeholder="Announcement for your lobby"
                      style={{ ...PILL_INPUT, flex: 1 }}
                    />
                    <button
                      onClick={() =>
                        onUpdateHall(myHall.id, { announcement: draftAnnouncement.trim() })
                      }
                      style={{
                        ...AMBER_BTN,
                        padding: '9px 14px',
                        fontSize: 12.5,
                        flexShrink: 0,
                      }}
                    >
                      <Bell size={13} /> Post
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Live Lobby Notifications (broadcast to students in this lobby) */}
            {myHall && (
              <div style={CARD_STYLE}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Megaphone size={15} color="#D49A14" />
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#1E211F' }}>
                    Notify Students in {myHall.name}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 7 }}>
                  <input
                    value={liveAlertText}
                    onChange={(e) => setLiveAlertText(e.target.value)}
                    placeholder="Send live popup notification..."
                    style={{ ...PILL_INPUT, flex: 1 }}
                  />
                  <button
                    disabled={!liveAlertText.trim()}
                    onClick={() => {
                      const msg = liveAlertText.trim();
                      if (!msg) return;
                      onSendLobbyAlert(myHall.id, msg);
                      setLiveAlertText('');
                    }}
                    style={{
                      ...AMBER_BTN,
                      padding: '9px 14px',
                      fontSize: 12.5,
                      flexShrink: 0,
                      opacity: liveAlertText.trim() ? 1 : 0.5,
                    }}
                  >
                    <Send size={13} /> Send
                  </button>
                </div>
              </div>
            )}

            {/* Full Student Roster (Online + All Students Who Joined This Lobby) */}
            {myHall && (
              <div style={CARD_STYLE}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#1E211F', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <PhoneCall size={14} color="#D49A14" /> Students ({mergedStudents.length})
                    {onlineCount > 0 && (
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#4E7C57' }}>
                        · {onlineCount} online
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={loadRoster}
                    title="Refresh student list"
                    style={{
                      border: '1px solid rgba(44,48,46,0.1)',
                      background: '#F8F7F2',
                      borderRadius: 999,
                      padding: '4px 9px',
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#3F4441',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      cursor: 'pointer',
                    }}
                  >
                    <RefreshCw size={11} /> Refresh
                  </button>
                </div>

                {/* Batch / Section Filter Chips + One-Tap Batch Invite */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {['ALL', ...availableBatches].map((batch) => {
                    const active = selectedBatch.toLowerCase() === batch.toLowerCase();
                    const count =
                      batch === 'ALL'
                        ? mergedStudents.length
                        : mergedStudents.filter(
                            (s) => s.batchGroup.toLowerCase() === batch.toLowerCase(),
                          ).length;
                    if (batch !== 'ALL' && count === 0 && !PRESET_BATCHES.includes(batch)) return null;
                    return (
                      <button
                        key={batch}
                        type="button"
                        onClick={() => setSelectedBatch(batch)}
                        style={{
                          border: active ? '1.5px solid #F5AA08' : '1px solid rgba(44,48,46,0.1)',
                          background: active ? 'rgba(245,170,8,0.2)' : '#F8F7F2',
                          color: active ? '#8A5D00' : '#4F524C',
                          borderRadius: 999,
                          padding: '4px 10px',
                          fontSize: 10.5,
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        {batch === 'ALL' ? 'All' : batch} ({count})
                      </button>
                    );
                  })}
                </div>

                {batchFiltered.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!accessToken || !/^[0-9a-f-]{36}$/i.test(myHall.id)) return;
                      try {
                        const res = await sendLobbyInvitationsApi(accessToken, myHall.id, {
                          batchGroup: selectedBatch === 'ALL' ? undefined : selectedBatch,
                          message: callNote.trim() || undefined,
                        });
                        setInviteStatus(
                          `Invited ${res.sentCount} student${res.sentCount === 1 ? '' : 's'} — popup sent!`,
                        );
                        window.setTimeout(() => setInviteStatus(null), 2600);
                      } catch (err) {
                        setInviteStatus(err instanceof Error ? err.message : 'Invite failed');
                      }
                    }}
                    style={{ ...AMBER_BTN, padding: '8px 12px', fontSize: 12 }}
                  >
                    <Send size={13} /> Invite{' '}
                    {selectedBatch === 'ALL'
                      ? `All Students (${batchFiltered.length})`
                      : `${selectedBatch} Batch (${batchFiltered.length})`}
                  </button>
                )}

                {inviteStatus && (
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#4E7C57', textAlign: 'center' }}>
                    {inviteStatus}
                  </div>
                )}

                {mergedStudents.length > 3 && (
                  <input
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Filter students by name or batch..."
                    style={PILL_INPUT}
                  />
                )}
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    value={callNote}
                    onChange={(e) => setCallNote(e.target.value)}
                    placeholder="Optional note for invite / call"
                    style={{ ...PILL_INPUT, flex: 1 }}
                  />
                  <input
                    value={customBatch}
                    onChange={(e) => setCustomBatch(e.target.value)}
                    placeholder="+ Batch name"
                    style={{ ...PILL_INPUT, width: 108, flex: 'none' }}
                  />
                </div>
                {rosterLoading && mergedStudents.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#73766E', fontWeight: 600, textAlign: 'center', padding: '8px 4px' }}>
                    Loading students...
                  </div>
                ) : filteredStudents.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#73766E', fontWeight: 600, textAlign: 'center', padding: '8px 4px' }}>
                    {q
                      ? 'No matching students.'
                      : 'Students who join via your invite link are automatically saved here for one-tap invites.'}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
                    {filteredStudents.map((st) => {
                      const rowBatches = customBatch.trim()
                        ? Array.from(new Set([...availableBatches, customBatch.trim()]))
                        : availableBatches;
                      return (
                        <div
                          key={st.userId}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                            background: '#F8F7F2',
                            borderRadius: 14,
                            padding: '8px 10px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                              <span
                                style={{
                                  width: 9,
                                  height: 9,
                                  borderRadius: '50%',
                                  background: st.online ? '#4E9A57' : '#B5B8B1',
                                  flexShrink: 0,
                                }}
                              />
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: 12.5, fontWeight: 800, color: '#1E211F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {st.displayName}
                                </div>
                                <div style={{ fontSize: 10.5, fontWeight: 600, color: '#6B6E6B', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {st.online
                                    ? `Online · ${ZONE_META[st.zone as ZoneType]?.shortLabel ?? st.zone}`
                                    : `Offline · Last: ${ZONE_META[st.zone as ZoneType]?.shortLabel ?? st.zone}`}
                                </div>
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                              <button
                                onClick={async () => {
                                  if (!accessToken || !/^[0-9a-f-]{36}$/i.test(myHall.id)) return;
                                  try {
                                    await sendLobbyInvitationsApi(accessToken, myHall.id, {
                                      studentId: st.userId,
                                      message: callNote.trim() || undefined,
                                    });
                                    setInviteStatus(`Invited ${st.displayName} to ${myHall.name}!`);
                                    window.setTimeout(() => setInviteStatus(null), 2400);
                                  } catch (err) {
                                    setInviteStatus(err instanceof Error ? err.message : 'Invite failed');
                                  }
                                }}
                                title="Send in-app lobby invite (no link needed)"
                                style={{
                                  border: '1px solid rgba(93,138,102,0.4)',
                                  background: 'rgba(93,138,102,0.14)',
                                  color: '#4E7C57',
                                  borderRadius: 999,
                                  padding: '5px 9px',
                                  fontSize: 11,
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3,
                                }}
                              >
                                <Send size={11} /> Invite
                              </button>
                              <button
                                onClick={() => onCallStudentToSpeak(myHall.id, st.peerObj, callNote.trim() || undefined)}
                                style={{
                                  ...AMBER_BTN,
                                  padding: '5px 10px',
                                  fontSize: 11,
                                  flexShrink: 0,
                                }}
                              >
                                <Mic size={11} /> Call
                              </button>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontSize: 10.5, fontWeight: 700, color: '#73766E' }}>Section:</span>
                            <select
                              value={st.batchGroup}
                              onChange={async (e) => {
                                const nextGroup = e.target.value;
                                if (!accessToken || !/^[0-9a-f-]{36}$/i.test(myHall.id)) return;
                                try {
                                  const updated = await updateMemberBatchGroupApi(
                                    accessToken,
                                    myHall.id,
                                    st.userId,
                                    nextGroup,
                                  );
                                  setRoster((prev) =>
                                    prev.map((r) => (r.userId === st.userId ? updated : r)),
                                  );
                                  if (customBatch.trim() && nextGroup === customBatch.trim()) {
                                    setCustomBatch('');
                                  }
                                } catch {
                                  // Ignore
                                }
                              }}
                              style={{
                                border: '1px solid rgba(44,48,46,0.12)',
                                background: '#fff',
                                color: '#1E211F',
                                borderRadius: 999,
                                padding: '2px 8px',
                                fontSize: 11,
                                fontWeight: 700,
                                outline: 'none',
                              }}
                            >
                              {rowBatches.map((b) => (
                                <option key={b} value={b}>
                                  {b}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Private Meetings in My Lobby (Full Lecturer Access) */}
            {myHall && (
              <div style={CARD_STYLE}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#1E211F', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Lock size={14} color="#4E7C57" /> Private Meetings ({privateMeetings.length})
                  </span>
                </div>
                {privateMeetings.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#73766E', fontWeight: 600, textAlign: 'center', padding: '6px 4px' }}>
                    No private meetings running right now.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {privateMeetings.map((m) => (
                      <div
                        key={m.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          background: '#F8F7F2',
                          borderRadius: 14,
                          padding: '8px 10px',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 800, color: '#1E211F' }}>{m.title}</div>
                          <div style={{ fontSize: 11, fontWeight: 600, color: '#6B6E6B' }}>
                            Host: {m.hostName} · {m.approvedMembers.length}/{m.maxMembers}
                          </div>
                        </div>
                        <button
                          onClick={() => onEnterPrivateMeeting(m)}
                          style={{
                            ...AMBER_BTN,
                            padding: '6px 12px',
                            fontSize: 11.5,
                            flexShrink: 0,
                          }}
                        >
                          Enter
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Official Session Launcher */}
            <div style={CARD_STYLE}>
              <span style={{ fontSize: 13, fontWeight: 800, color: '#1E211F' }}>
                Start Official Session
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
                {(['MEETING', 'CO_STUDY'] as const).map((k) => {
                  const active = newKind === k;
                  return (
                    <button
                      key={k}
                      onClick={() => setNewKind(k)}
                      style={{
                        border: active ? '1.5px solid #F5AA08' : '1px solid rgba(44,48,46,0.1)',
                        borderRadius: 999,
                        padding: '8px 10px',
                        fontSize: 12,
                        fontWeight: 700,
                        background: active
                          ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                          : '#F7F6F1',
                        color: active ? '#1E211F' : '#4D524E',
                        cursor: 'pointer',
                      }}
                    >
                      {k === 'MEETING' ? 'Meeting' : 'Co-Study'}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 82px', gap: 7 }}>
                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Session title"
                  style={PILL_INPUT}
                />
                <input
                  type="number"
                  min={2}
                  max={50}
                  value={newMax}
                  onChange={(e) =>
                    setNewMax(Math.max(2, Math.min(50, Number(e.target.value) || 20)))
                  }
                  aria-label="Max seats"
                  style={{ ...PILL_INPUT, textAlign: 'center' }}
                />
              </div>
              <button
                disabled={!newTitle.trim()}
                onClick={() => {
                  const clean = newTitle.trim();
                  if (!clean) return;
                  onCreateOfficialRoom(newKind, clean, newMax);
                  setNewTitle('');
                }}
                style={{ ...AMBER_BTN, opacity: newTitle.trim() ? 1 : 0.5 }}
              >
                <Plus size={15} /> Create Session
              </button>

              {officialRooms.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 2 }}>
                  {officialRooms.map((r) => (
                    <div
                      key={r.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '7px 10px',
                        borderRadius: 12,
                        background: '#F7F6F1',
                        fontSize: 12,
                        fontWeight: 700,
                        color: '#1E211F',
                      }}
                    >
                      <span>{r.title}</span>
                      <span style={{ fontSize: 11, color: '#6B6E6B' }}>
                        {r.approvedMembers.length}/{r.maxMembers}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
