import { useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Lock,
  LogOut,
  MailCheck,
  Plus,
  Send,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CAMPUS_LEARNERS, RoomGroupSession } from '../world/types';

interface RoomAccessModalProps {
  kind: 'MEETING' | 'CO_STUDY';
  currentUserName: string;
  sessions: RoomGroupSession[];
  activeMeetingId?: string | null;
  onCreate: (kind: 'MEETING' | 'CO_STUDY', title: string, maxMembers: number, areaId: string) => void;
  onRequestJoin: (groupId: string) => void;
  onRequestJoinByCode: (codeOrTitle: string) => boolean;
  onShareInviteCode: (groupId: string, recipientName: string) => void;
  onDecideRequest: (groupId: string, userId: string, approve: boolean, extendIfFull: boolean) => void;
  onExtendCapacity: (groupId: string, newMax: number) => void;
  onLeaveMeeting?: () => void;
  onEnterApprovedRoom: (session: RoomGroupSession) => void;
  onClose: () => void;
}

export function RoomAccessModal({
  kind,
  currentUserName,
  sessions,
  activeMeetingId,
  onCreate,
  onRequestJoin,
  onRequestJoinByCode,
  onShareInviteCode,
  onDecideRequest,
  onExtendCapacity,
  onLeaveMeeting,
  onEnterApprovedRoom,
  onClose,
}: RoomAccessModalProps) {
  const isMeeting = kind === 'MEETING';
  const [tab, setTab] = useState<'choice' | 'create' | 'join'>('choice');
  const [title, setTitle] = useState(
    isMeeting ? 'Committee Sync' : 'DSA Evening Co-Study',
  );
  const [capacity, setCapacity] = useState(isMeeting ? 6 : 3);
  const [areaId, setAreaId] = useState(
    isMeeting ? 'meeting-main' : 'costudy-table-1',
  );
  const [extendAmount, setExtendAmount] = useState(1);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinFeedback, setJoinFeedback] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [shareOpenId, setShareOpenId] = useState<string | null>(null);
  const [shareFilter, setShareFilter] = useState('');

  const filtered = sessions.filter((s) => s.kind === kind);
  // Strict privacy for Group Meetings: outsiders CANNOT see other meetings, counts, or attendees!
  const myMeetings = filtered.filter(
    (s) => s.myStatus === 'HOST' || s.myStatus === 'APPROVED' || s.myStatus === 'PENDING',
  );
  // Only meetings where the host explicitly shared the invite code with THIS user in-app
  const invitedToMe = filtered.filter(
    (s) =>
      s.myStatus === 'NONE' &&
      (s.sharedWith ?? []).some(
        (name) => name.trim().toLowerCase() === currentUserName.trim().toLowerCase(),
      ),
  );
  const visibleSessions = isMeeting ? myMeetings : filtered;

  const copyCode = async (id: string, code: string) => {
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(code);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const el = document.createElement('textarea');
        el.value = code;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      } catch {
        // Ignore clipboard permission errors in sandboxed views
      }
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(44, 48, 46, 0.36)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 55,
        padding: 18,
      }}
    >
      <div
        style={{
          width: 'min(780px, 100%)',
          maxHeight: 'min(670px, 92vh)',
          background: 'var(--paper)',
          border: '1.5px solid var(--border)',
          borderRadius: 18,
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {isMeeting ? (
            <Lock size={20} color="var(--slate)" />
          ) : (
            <Users size={20} color="var(--sage)" />
          )}
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 700 }}>
              {isMeeting ? 'Private Group Meeting Rooms' : 'Co-Study Group Booths'}
            </h2>
            <p style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              {isMeeting
                ? 'Join only by invite code. Hosts see their seated attendee list and share the code directly in-app.'
                : 'Every group spawns the exact number of 3D chairs and member seats matching its planned size.'}
            </p>
          </div>
          {isMeeting && activeMeetingId && onLeaveMeeting && (
            <button
              onClick={onLeaveMeeting}
              style={{
                marginLeft: 'auto',
                border: '1px solid var(--border)',
                background: 'var(--card-elevated)',
                color: 'var(--danger)',
                borderRadius: 9,
                padding: '5px 10px',
                fontSize: 11.5,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <LogOut size={13} /> Leave
            </button>
          )}
          <button
            onClick={onClose}
            style={{
              marginLeft: isMeeting && activeMeetingId && onLeaveMeeting ? 6 : 'auto',
              border: '1px solid var(--border)',
              background: 'var(--card-elevated)',
              borderRadius: 10,
              padding: 6,
              display: 'flex',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Mode Selector (NO total meeting count leaked to outsiders!) */}
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={() => setTab('create')}
            style={{
              flex: 1,
              padding: '10px 14px',
              borderRadius: 12,
              border: `1.5px solid ${tab === 'create' ? 'var(--slate)' : 'var(--border)'}`,
              background: tab === 'create' ? 'rgba(59,110,140,0.12)' : 'var(--card-elevated)',
              color: 'var(--ink)',
              fontWeight: 700,
              fontSize: 13.5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <Plus size={16} />
            {isMeeting ? 'Create Private Meeting' : 'Start Co-Study Group'}
          </button>
          <button
            onClick={() => setTab('join')}
            style={{
              flex: 1,
              padding: '10px 14px',
              borderRadius: 12,
              border: `1.5px solid ${tab === 'join' ? 'var(--sage)' : 'var(--border)'}`,
              background: tab === 'join' ? 'rgba(93,138,102,0.12)' : 'var(--card-elevated)',
              color: 'var(--ink)',
              fontWeight: 700,
              fontSize: 13.5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            {isMeeting ? <KeyRound size={16} /> : <UserPlus size={16} />}
            {isMeeting
              ? `Join by Invite Code${invitedToMe.length > 0 ? ` (${invitedToMe.length})` : ''}`
              : `Active Groups (${filtered.length})`}
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {tab === 'choice' && (
            <div
              style={{
                background: 'var(--card)',
                border: '1.5px solid var(--border)',
                borderRadius: 14,
                padding: 16,
                fontSize: 13,
                color: 'var(--ink)',
                lineHeight: 1.5,
              }}
            >
              {isMeeting ? (
                <>
                  <strong>Before entering the door:</strong> Choose{' '}
                  <strong>Create Private Meeting</strong> to host a new committee with your own
                  invite code (and share it in-app only with the people you pick), or{' '}
                  <strong>Join by Invite Code</strong> if a host sent you a code. Outsiders only
                  see the frosted outline — never counts or attendees.
                </>
              ) : (
                <>
                  <strong>1:1 dynamic chairs &amp; avatars:</strong> When you set a Co-Study group size (e.g., <strong>3</strong> or <strong>5</strong>), the 3D hall automatically places that exact number of Sculta chairs around the table and seats approved learners in them. Extend the seat count anytime!
                </>
              )}
            </div>
          )}

          {/* Private Invite Code Request Form + Personal In-App Invite Inbox */}
          {isMeeting && tab === 'join' && (
            <>
              {invitedToMe.length > 0 && (
                <div
                  style={{
                    background: 'rgba(122,79,125,0.09)',
                    border: '1.5px solid rgba(122,79,125,0.35)',
                    borderRadius: 14,
                    padding: 14,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#7a4f7d',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <MailCheck size={15} /> Invites Shared With You ({invitedToMe.length})
                  </div>
                  {invitedToMe.map((inv) => (
                    <div
                      key={inv.id}
                      style={{
                        background: '#fff',
                        border: '1px solid var(--border)',
                        borderRadius: 10,
                        padding: '8px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 700 }}>{inv.title}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                          From {inv.hostName} · Code:{' '}
                          <strong className="mono-timer">{inv.inviteCode}</strong>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          if (inv.inviteCode) onRequestJoinByCode(inv.inviteCode);
                        }}
                        style={{
                          border: 'none',
                          background: '#7a4f7d',
                          color: '#fff',
                          borderRadius: 8,
                          padding: '6px 12px',
                          fontSize: 12,
                          fontWeight: 700,
                        }}
                      >
                        Request with Code
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!joinCodeInput.trim()) return;
                  const matched = onRequestJoinByCode(joinCodeInput.trim());
                  setJoinFeedback(
                    matched
                      ? 'Join request sent privately to the meeting host. You will gain access once accepted.'
                      : 'No active invite code matched. Ask the host to share their code with you inside the app.',
                  );
                  setJoinCodeInput('');
                }}
                style={{
                  background: 'var(--card)',
                  border: '1.5px solid var(--border)',
                  borderRadius: 14,
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <label style={{ fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <KeyRound size={14} color="var(--slate)" /> Enter Private Meeting Invite Code
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    placeholder="Enter code shared by host (e.g. MTG-402)"
                    style={{
                      flex: 1,
                      border: '1.5px solid var(--border)',
                      borderRadius: 9,
                      padding: '8px 11px',
                      background: 'var(--card-elevated)',
                      fontSize: 13,
                    }}
                  />
                  <button
                    type="submit"
                    style={{
                      border: 'none',
                      background: 'var(--terracotta)',
                      color: '#fff',
                      borderRadius: 9,
                      padding: '8px 14px',
                      fontWeight: 700,
                      fontSize: 12.5,
                    }}
                  >
                    Request Entry
                  </button>
                </div>
                {joinFeedback && (
                  <div style={{ fontSize: 11.5, color: 'var(--slate)', fontWeight: 600 }}>
                    {joinFeedback}
                  </div>
                )}
                <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  For privacy, meeting counts and attendee lists stay completely hidden from non-members.
                </div>
              </form>
            </>
          )}

          {tab === 'create' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!title.trim()) return;
                onCreate(kind, title.trim(), Math.max(2, Math.min(12, capacity)), areaId);
                setTab('join');
              }}
              style={{
                background: 'var(--card)',
                border: '1.5px solid var(--border)',
                borderRadius: 14,
                padding: 16,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  {isMeeting ? 'Private Meeting Title' : 'Co-Study Group Name'}
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  style={{
                    width: '100%',
                    border: '1.5px solid var(--border)',
                    borderRadius: 10,
                    padding: '9px 12px',
                    background: 'var(--card-elevated)',
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 160 }}>
                  <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                    {isMeeting ? 'Max Committee Members' : 'Exact Chairs & People (Group Size)'}
                  </label>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {[2, 3, 4, 6].map((n) => (
                      <button
                        type="button"
                        key={n}
                        onClick={() => setCapacity(n)}
                        style={{
                          padding: '7px 12px',
                          borderRadius: 9,
                          border: `1.5px solid ${capacity === n ? 'var(--slate)' : 'var(--border)'}`,
                          background: capacity === n ? 'var(--slate)' : 'var(--card-elevated)',
                          color: capacity === n ? '#fff' : 'var(--ink)',
                          fontWeight: 700,
                        }}
                      >
                        {n}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={2}
                      max={12}
                      value={capacity}
                      onChange={(e) => setCapacity(Math.max(2, Math.min(12, Number(e.target.value) || 2)))}
                      style={{
                        width: 64,
                        border: '1.5px solid var(--border)',
                        borderRadius: 9,
                        padding: '7px 8px',
                        background: 'var(--card-elevated)',
                        textAlign: 'center',
                      }}
                    />
                  </div>
                </div>

                {!isMeeting && (
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                      Booth / Table
                    </label>
                    <select
                      value={areaId}
                      onChange={(e) => setAreaId(e.target.value)}
                      style={{
                        border: '1.5px solid var(--border)',
                        borderRadius: 9,
                        padding: '8px 10px',
                        background: 'var(--card-elevated)',
                      }}
                    >
                      <option value="costudy-table-1">Round Table 1 (dynamic ring)</option>
                      <option value="costudy-table-2">Round Table 2 (dynamic ring)</option>
                      <option value="costudy-booth-1">Diner Booth 1 (+extra chairs)</option>
                      <option value="costudy-booth-2">Diner Booth 2 (+extra chairs)</option>
                    </select>
                  </div>
                )}
              </div>

              <button
                type="submit"
                style={{
                  alignSelf: 'flex-end',
                  background: isMeeting ? 'var(--slate)' : 'var(--sage)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 10,
                  padding: '10px 18px',
                  fontWeight: 700,
                }}
              >
                {isMeeting ? 'Create & Generate Invite Code' : `Place ${capacity} Chairs & Start Group`}
              </button>
            </form>
          )}

          {(tab === 'join' || (tab === 'choice' && visibleSessions.length > 0)) &&
            visibleSessions.map((g) => {
              const pending = g.pendingRequests.filter((r) => r.state === 'PENDING');
              const isFull = g.approvedMembers.length >= g.maxMembers;
              const canEnter = g.myStatus === 'HOST' || g.myStatus === 'APPROVED';
              const shareOpen = shareOpenId === g.id;
              const sharedSet = new Set((g.sharedWith ?? []).map((n) => n.toLowerCase()));
              const approvedSet = new Set(g.approvedMembers.map((n) => n.toLowerCase()));
              const shareCandidates = CAMPUS_LEARNERS.filter(
                (name) =>
                  !approvedSet.has(name.toLowerCase()) &&
                  name.toLowerCase().includes(shareFilter.trim().toLowerCase()),
              );

              return (
                <div
                  key={g.id}
                  style={{
                    background: 'var(--card-elevated)',
                    border: '1.5px solid var(--border)',
                    borderRadius: 14,
                    padding: 14,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 180 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 15, fontWeight: 700 }}>{g.title}</span>
                        {g.official && (
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 800,
                              padding: '2px 7px',
                              borderRadius: 7,
                              background: 'rgba(122,79,125,0.16)',
                              color: '#7a4f7d',
                            }}
                          >
                            STAFF
                          </span>
                        )}
                        {g.myStatus === 'HOST' && (
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 800,
                              padding: '2px 7px',
                              borderRadius: 7,
                              background: 'rgba(59,110,140,0.14)',
                              color: 'var(--slate)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                            }}
                          >
                            <ShieldCheck size={11} /> HOST
                          </span>
                        )}
                        {isMeeting && canEnter && g.inviteCode && (
                          <button
                            onClick={() => copyCode(g.id, g.inviteCode!)}
                            title="Copy private invite code"
                            className="mono-timer"
                            style={{
                              border: '1px solid var(--border)',
                              fontSize: 10.5,
                              padding: '2px 7px',
                              borderRadius: 6,
                              background: copiedId === g.id ? 'rgba(93,138,102,0.16)' : 'rgba(44,48,46,0.06)',
                              color: copiedId === g.id ? 'var(--sage)' : 'var(--ink)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            {copiedId === g.id ? <Check size={11} /> : <Copy size={11} />}
                            {copiedId === g.id ? `Copied ${g.inviteCode}` : `Code: ${g.inviteCode}`}
                          </button>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {isMeeting && !canEnter ? (
                          <span>Private meeting · awaiting host approval (headcount hidden)</span>
                        ) : (
                          <>
                            Host: {g.hostName} · {g.areaId} ·{' '}
                            <strong className="mono-timer">
                              {g.approvedMembers.length}/{g.maxMembers}
                            </strong>{' '}
                            {isMeeting
                              ? isFull
                                ? '(Full)'
                                : 'people seated'
                              : isFull
                                ? 'chairs filled'
                                : 'chairs placed'}
                          </>
                        )}
                      </div>
                    </div>

                    {canEnter ? (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {isMeeting && g.myStatus === 'HOST' && (
                          <button
                            onClick={() => setShareOpenId(shareOpen ? null : g.id)}
                            style={{
                              background: shareOpen ? '#7a4f7d' : 'rgba(122,79,125,0.14)',
                              color: shareOpen ? '#fff' : '#7a4f7d',
                              border: '1px solid rgba(122,79,125,0.35)',
                              borderRadius: 10,
                              padding: '8px 12px',
                              fontWeight: 700,
                              fontSize: 12.5,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 5,
                            }}
                          >
                            <Send size={13} /> Share Code
                          </button>
                        )}
                        <button
                          onClick={() => onEnterApprovedRoom(g)}
                          style={{
                            background: 'var(--sage)',
                            color: '#fff',
                            border: 'none',
                            borderRadius: 10,
                            padding: '8px 14px',
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                          }}
                        >
                          <UserCheck size={15} /> Enter Room
                        </button>
                      </div>
                    ) : g.myStatus === 'PENDING' ? (
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: 'var(--terracotta)',
                          background: 'rgba(217,130,69,0.14)',
                          padding: '7px 12px',
                          borderRadius: 10,
                        }}
                      >
                        Waiting for host approval
                      </span>
                    ) : (
                      <button
                        onClick={() => onRequestJoin(g.id)}
                        style={{
                          background: 'var(--terracotta)',
                          color: '#fff',
                          border: 'none',
                          borderRadius: 10,
                          padding: '8px 14px',
                          fontWeight: 700,
                        }}
                      >
                        {isFull && !isMeeting ? 'Request Extra Chair' : 'Request to Join'}
                      </button>
                    )}
                  </div>

                  {/* Seated / Approved Attendee Roster (visible ONLY to approved members / host!) */}
                  {canEnter && (
                    <div
                      style={{
                        background: 'var(--card)',
                        borderRadius: 10,
                        padding: '8px 10px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink-muted)' }}>
                        Currently Seated in This {isMeeting ? 'Meeting' : 'Group'} ({g.approvedMembers.length}/{g.maxMembers})
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {g.approvedMembers.map((member, i) => (
                          <span
                            key={`${member}-${i}`}
                            style={{
                              fontSize: 12,
                              fontWeight: 600,
                              padding: '3px 9px',
                              borderRadius: 999,
                              background: '#fff',
                              border: '1px solid var(--border)',
                              color: 'var(--ink)',
                            }}
                          >
                            {member}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* In-App Private Invite Code Sharing Picker (Host Only!) */}
                  {isMeeting && g.myStatus === 'HOST' && shareOpen && (
                    <div
                      style={{
                        background: 'rgba(122,79,125,0.06)',
                        border: '1.5px solid rgba(122,79,125,0.28)',
                        borderRadius: 12,
                        padding: 12,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: '#7a4f7d' }}>
                          Share Code <span className="mono-timer">{g.inviteCode}</span> In-App
                        </span>
                        <input
                          value={shareFilter}
                          onChange={(e) => setShareFilter(e.target.value)}
                          placeholder="Filter people..."
                          style={{
                            border: '1px solid var(--border)',
                            borderRadius: 8,
                            padding: '4px 8px',
                            background: '#fff',
                            fontSize: 11.5,
                            width: 150,
                          }}
                        />
                      </div>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
                          gap: 6,
                        }}
                      >
                        {shareCandidates.map((person) => {
                          const sent = sharedSet.has(person.toLowerCase());
                          return (
                            <div
                              key={person}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 6,
                                background: '#fff',
                                border: `1px solid ${sent ? 'rgba(93,138,102,0.5)' : 'var(--border)'}`,
                                borderRadius: 8,
                                padding: '5px 8px',
                                fontSize: 12,
                              }}
                            >
                              <span style={{ fontWeight: 600 }}>{person}</span>
                              <button
                                disabled={sent}
                                onClick={() => onShareInviteCode(g.id, person)}
                                style={{
                                  border: 'none',
                                  borderRadius: 6,
                                  padding: '3px 7px',
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  background: sent ? 'rgba(93,138,102,0.16)' : '#7a4f7d',
                                  color: sent ? 'var(--sage)' : '#fff',
                                }}
                              >
                                {sent ? 'Sent ✓' : 'Send'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                      {(g.sharedWith?.length ?? 0) > 0 && (
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          Code shared in-app with: <strong>{g.sharedWith!.join(', ')}</strong>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Co-Study Dynamic Chair & Avatar Capacity Extender (Host) */}
                  {!isMeeting && g.myStatus === 'HOST' && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        background: 'var(--card)',
                        borderRadius: 10,
                        padding: '8px 10px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span style={{ fontSize: 12, fontWeight: 700 }}>Add chairs / extend by:</span>
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={extendAmount}
                        onChange={(e) => setExtendAmount(Math.max(1, Number(e.target.value) || 1))}
                        style={{
                          width: 54,
                          border: '1.5px solid var(--border)',
                          borderRadius: 8,
                          padding: '4px 6px',
                          background: 'var(--card-elevated)',
                          textAlign: 'center',
                        }}
                      />
                      <button
                        onClick={() => onExtendCapacity(g.id, g.maxMembers + extendAmount)}
                        style={{
                          border: 'none',
                          background: 'var(--slate)',
                          color: '#fff',
                          borderRadius: 8,
                          padding: '6px 12px',
                          fontWeight: 700,
                          fontSize: 12,
                        }}
                      >
                        +{extendAmount} Chair{extendAmount > 1 ? 's' : ''}
                      </button>
                      <button
                        onClick={() => onExtendCapacity(g.id, g.maxMembers + 2)}
                        style={{
                          border: '1px solid var(--border)',
                          background: 'var(--card-elevated)',
                          color: 'var(--ink)',
                          borderRadius: 8,
                          padding: '5px 10px',
                          fontWeight: 600,
                          fontSize: 12,
                        }}
                      >
                        +2 Quick
                      </button>
                    </div>
                  )}

                  {/* Host Approval Queue for Join Requests / Extra Learners */}
                  {canEnter && g.myStatus === 'HOST' && pending.length > 0 && (
                    <div
                      style={{
                        background: 'rgba(217,130,69,0.08)',
                        border: '1px solid rgba(217,130,69,0.35)',
                        borderRadius: 10,
                        padding: '8px 10px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--terracotta)' }}>
                        Pending Join Requests ({pending.length})
                      </div>
                      {pending.map((req) => (
                        <div
                          key={req.userId}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            fontSize: 13,
                          }}
                        >
                          <span style={{ flex: 1, fontWeight: 600 }}>{req.name}</span>
                          <button
                            onClick={() =>
                              onDecideRequest(g.id, req.userId, true, !isMeeting)
                            }
                            style={{
                              border: 'none',
                              background: 'var(--sage)',
                              color: '#fff',
                              borderRadius: 8,
                              padding: '5px 10px',
                              fontWeight: 700,
                              fontSize: 12,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <Check size={13} />
                            {isFull && !isMeeting ? 'Allow (+1 Chair)' : 'Accept'}
                          </button>
                          <button
                            onClick={() =>
                              onDecideRequest(g.id, req.userId, false, false)
                            }
                            style={{
                              border: '1px solid var(--border)',
                              background: 'var(--card-elevated)',
                              color: 'var(--danger)',
                              borderRadius: 8,
                              padding: '5px 10px',
                              fontWeight: 700,
                              fontSize: 12,
                            }}
                          >
                            Decline
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
