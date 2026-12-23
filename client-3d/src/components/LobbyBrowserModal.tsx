import { useState } from 'react';
import { Check, Copy, Globe, GraduationCap, KeyRound, Link2, Lock, Plus, User, Users, X } from 'lucide-react';
import { isLobbyNameTaken, suggestAlternativeLobbyNames } from '../world/lobbyNameHelper';
import { HallSettings, UserRole } from '../world/types';

interface LobbyBrowserModalProps {
  halls: HallSettings[];
  activeHallId: string;
  unlockedInviteCodes: string[];
  currentUserId: string;
  currentUserName: string;
  userRole: UserRole;
  onEnterLobby: (hallId: string) => void;
  onCreateLobby: (payload: {
    name: string;
    subjectTag: string;
    maxCapacity: number;
    isPrivate: boolean;
    createAsRole: UserRole;
    lecturerCode?: string;
  }) => Promise<{ ok: boolean; lobby?: HallSettings; error?: string }>;
  onJoinByInvite: (code: string) => { ok: boolean; error?: string };
  onClose: () => void;
}

function buildInviteLink(code: string): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin.startsWith('http') && !window.location.origin.includes('localhost')
      ? window.location.origin
      : 'https://studyhub-backend-2qj8.onrender.com';
  return `${origin}/?lobby=${encodeURIComponent(code)}`;
}

async function copyTextSafe(text: string): Promise<void> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // Fallback below
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  } catch {
    // Ignore
  }
}

export function LobbyBrowserModal({
  halls,
  activeHallId,
  unlockedInviteCodes,
  currentUserId,
  currentUserName,
  userRole,
  onEnterLobby,
  onCreateLobby,
  onJoinByInvite,
  onClose,
}: LobbyBrowserModalProps) {
  const isLecturer = userRole === 'STAFF';
  const [tab, setTab] = useState<'browse' | 'create' | 'join'>('browse');
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('General');
  const [capacity, setCapacity] = useState(50);
  const [isPrivate, setIsPrivate] = useState(false);
  const [createAsRole, setCreateAsRole] = useState<UserRole>(isLecturer ? 'STAFF' : 'STUDENT');
  const [lecturerCode, setLecturerCode] = useState('');
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [inviteInput, setInviteInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [createdLobby, setCreatedLobby] = useState<HallSettings | null>(null);

  const isOwnedByMe = (h: HallSettings) =>
    Boolean(
      (currentUserId && h.createdBy === currentUserId) ||
        (currentUserName && h.createdBy.trim().toLowerCase() === currentUserName.trim().toLowerCase()),
    );
  const myOwnedLobby = halls.find(isOwnedByMe) ?? null;

  const unlockedSet = new Set(unlockedInviteCodes.map((c) => c.toUpperCase()));
  // Strict access rule: a Lecturer can ONLY see and access the single lobby they created!
  const visibleLobbies = isLecturer
    ? myOwnedLobby
      ? [myOwnedLobby]
      : []
    : halls.filter((h) => {
        if (!h.isPrivate) return true;
        if (h.id === activeHallId) return true;
        if (isOwnedByMe(h)) return true;
        if (h.inviteCode && unlockedSet.has(h.inviteCode.toUpperCase())) return true;
        return false;
      });

  const handleCopy = async (key: string, text: string) => {
    await copyTextSafe(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  const nameTaken = isLobbyNameTaken(name, halls);
  const nameSuggestions = nameTaken ? suggestAlternativeLobbyNames(name, halls) : [];
  const lecturerLimitHit = (isLecturer || createAsRole === 'STAFF') && myOwnedLobby !== null;

  const handleCreate = async () => {
    setCreateError(null);
    const trimmed = name.trim();
    if (!trimmed || isLobbyNameTaken(trimmed, halls) || lecturerLimitHit) return;
    setCreateBusy(true);
    try {
      const res = await onCreateLobby({
        name: trimmed,
        subjectTag: subject.trim() || 'General',
        maxCapacity: Math.max(2, Math.min(50, capacity)),
        isPrivate,
        createAsRole,
        lecturerCode: lecturerCode.trim() || undefined,
      });
      if (!res.ok || !res.lobby) {
        setCreateError(res.error ?? 'Could not create lobby.');
        return;
      }
      setCreatedLobby(res.lobby);
      setName('');
    } finally {
      setCreateBusy(false);
    }
  };

  const handleJoin = () => {
    setJoinError(null);
    let raw = inviteInput.trim();
    const match = raw.match(/[?&]lobby=([A-Za-z0-9_-]+)/i);
    if (match) raw = match[1];
    if (!raw) {
      setJoinError('Enter an invite code or paste an invite link.');
      return;
    }
    const res = onJoinByInvite(raw);
    if (!res.ok) {
      setJoinError(res.error ?? 'Lobby invite code not found.');
      return;
    }
    onClose();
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
        padding: 12,
      }}
    >
      <div
        style={{
          width: 'min(580px, 100%)',
          maxHeight: '88dvh',
          overflowY: 'auto',
          background: 'var(--paper)',
          border: '1.5px solid var(--border)',
          borderRadius: 18,
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div>
            <h2 style={{ fontSize: 17, fontWeight: 700 }}>Study Lobbies</h2>
            <p style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
              Join a public lobby, create a private one, or enter with an invite link
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              marginLeft: 'auto',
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

        {/* Mode Switch Tabs */}
        <div style={{ display: 'grid', gridTemplateColumns: isLecturer ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)', gap: 6 }}>
          {(isLecturer
            ? ([
                { id: 'browse', label: 'My Lobby', icon: GraduationCap },
                { id: 'create', label: 'Create', icon: Plus },
              ] as const)
            : ([
                { id: 'browse', label: 'Lobbies', icon: Users },
                { id: 'create', label: 'Create', icon: Plus },
                { id: 'join', label: 'Join Code', icon: KeyRound },
              ] as const)
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setTab(t.id);
                  setCreatedLobby(null);
                  setJoinError(null);
                }}
                style={{
                  border: active ? '1.5px solid var(--slate)' : '1.5px solid var(--border)',
                  background: active ? 'var(--slate)' : 'var(--card-elevated)',
                  color: active ? '#fff' : 'var(--ink)',
                  borderRadius: 10,
                  padding: '8px 6px',
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                <Icon size={14} /> {t.label}
              </button>
            );
          })}
        </div>

        {tab === 'browse' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {visibleLobbies.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', padding: 12, textAlign: 'center' }}>
                No lobbies yet. Create one!
              </div>
            ) : (
              visibleLobbies.map((lobby) => {
                const isCurrent = lobby.id === activeHallId;
                const link = lobby.inviteCode ? buildInviteLink(lobby.inviteCode) : null;
                return (
                  <div
                    key={lobby.id}
                    style={{
                      background: 'var(--card-elevated)',
                      border: isCurrent ? '2px solid var(--sage)' : '1.5px solid var(--border)',
                      borderRadius: 12,
                      padding: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 14, fontWeight: 700 }}>{lobby.name}</span>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              padding: '2px 7px',
                              borderRadius: 99,
                              background: lobby.isPrivate ? 'rgba(217,130,69,0.16)' : 'rgba(93,138,102,0.16)',
                              color: lobby.isPrivate ? 'var(--terracotta)' : 'var(--sage)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                            }}
                          >
                            {lobby.isPrivate ? <Lock size={10} /> : <Globe size={10} />}
                            {lobby.isPrivate ? 'Private' : 'Public'}
                          </span>
                          {isCurrent && (
                            <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--sage)' }}>• Current</span>
                          )}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                          {lobby.subjectTag} · Max {lobby.maxCapacity} learners
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          onEnterLobby(lobby.id);
                          onClose();
                        }}
                        disabled={isCurrent}
                        style={{
                          border: 'none',
                          borderRadius: 10,
                          padding: '8px 14px',
                          fontSize: 12,
                          fontWeight: 700,
                          background: isCurrent ? 'rgba(44,48,46,0.1)' : 'var(--slate)',
                          color: isCurrent ? 'var(--ink-muted)' : '#fff',
                        }}
                      >
                        {isCurrent ? 'Joined' : 'Enter'}
                      </button>
                    </div>

                    {lobby.isPrivate && lobby.inviteCode && link && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          background: 'var(--card)',
                          borderRadius: 8,
                          padding: '6px 8px',
                          fontSize: 11.5,
                          flexWrap: 'wrap',
                        }}
                      >
                        <span className="mono-timer" style={{ fontWeight: 700, color: 'var(--ink)' }}>
                          {lobby.inviteCode}
                        </span>
                        <button
                          onClick={() => handleCopy(`code-${lobby.id}`, lobby.inviteCode!)}
                          style={{
                            marginLeft: 'auto',
                            border: '1px solid var(--border)',
                            background: 'var(--card-elevated)',
                            borderRadius: 7,
                            padding: '4px 8px',
                            fontSize: 11,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          {copiedKey === `code-${lobby.id}` ? <Check size={12} /> : <Copy size={12} />}
                          {copiedKey === `code-${lobby.id}` ? 'Copied' : 'Code'}
                        </button>
                        <button
                          onClick={() => handleCopy(`link-${lobby.id}`, link)}
                          style={{
                            border: 'none',
                            background: 'var(--terracotta)',
                            color: '#fff',
                            borderRadius: 7,
                            padding: '4px 8px',
                            fontSize: 11,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          {copiedKey === `link-${lobby.id}` ? <Check size={12} /> : <Link2 size={12} />}
                          {copiedKey === `link-${lobby.id}` ? 'Link Copied' : 'Invite Link'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'create' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Creating as</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {([
                  { id: 'STUDENT', label: 'Student', Icon: User },
                  { id: 'STAFF', label: 'Lecturer', Icon: GraduationCap },
                ] as const).map(({ id, label, Icon }) => {
                  const active = createAsRole === id;
                  const disabled = isLecturer && id === 'STUDENT';
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setCreateAsRole(id);
                        setCreateError(null);
                      }}
                      style={{
                        border: active ? '2px solid var(--terracotta)' : '1.5px solid var(--border)',
                        background: active ? 'rgba(217,130,69,0.14)' : 'var(--card-elevated)',
                        color: 'var(--ink)',
                        borderRadius: 10,
                        padding: '9px 10px',
                        fontSize: 12,
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        opacity: disabled ? 0.45 : 1,
                        cursor: disabled ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <Icon size={14} /> {label}
                    </button>
                  );
                })}
              </div>
              {createAsRole === 'STAFF' && !isLecturer && (
                <input
                  value={lecturerCode}
                  onChange={(e) => setLecturerCode(e.target.value)}
                  placeholder="Lecturer code (if required)"
                  style={{
                    width: '100%',
                    marginTop: 7,
                    padding: '9px 11px',
                    borderRadius: 10,
                    border: '1.5px solid var(--border)',
                    background: 'var(--card-elevated)',
                    fontSize: 13,
                  }}
                />
              )}
              {lecturerLimitHit && myOwnedLobby && (
                <div style={{ marginTop: 7, fontSize: 11.5, fontWeight: 700, color: '#7D5800' }}>
                  You already created "{myOwnedLobby.name}". Lecturers can only manage 1 lobby.
                </div>
              )}
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Lobby Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Night Owls Maths Squad"
                style={{
                  width: '100%',
                  padding: '9px 11px',
                  borderRadius: 10,
                  border: nameTaken ? '1.5px solid #F5AA08' : '1.5px solid var(--border)',
                  background: 'var(--card-elevated)',
                  fontSize: 13,
                }}
              />
              {nameTaken && (
                <div
                  style={{
                    marginTop: 7,
                    background: 'rgba(255, 244, 214, 0.96)',
                    border: '1px solid rgba(245, 170, 8, 0.55)',
                    borderRadius: 12,
                    padding: '8px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#7D5800' }}>
                    "{name.trim()}" already exists. Pick a name or type a new one:
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                    {nameSuggestions.map((alt) => (
                      <button
                        key={alt}
                        type="button"
                        onClick={() => setName(alt)}
                        style={{
                          border: '1px solid rgba(245,170,8,0.6)',
                          background: '#fff',
                          color: '#1E211F',
                          borderRadius: 999,
                          padding: '4px 10px',
                          fontSize: 11.5,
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
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 8 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Subject / Topic</label>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="General"
                  style={{
                    width: '100%',
                    padding: '9px 11px',
                    borderRadius: 10,
                    border: '1.5px solid var(--border)',
                    background: 'var(--card-elevated)',
                    fontSize: 13,
                  }}
                />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Max Seats</label>
                <input
                  type="number"
                  min={2}
                  max={50}
                  value={capacity}
                  onChange={(e) => setCapacity(Math.max(2, Math.min(50, Number(e.target.value) || 50)))}
                  style={{
                    width: '100%',
                    padding: '9px 11px',
                    borderRadius: 10,
                    border: '1.5px solid var(--border)',
                    background: 'var(--card-elevated)',
                    fontSize: 13,
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                onClick={() => setIsPrivate(false)}
                style={{
                  border: !isPrivate ? '2px solid var(--sage)' : '1.5px solid var(--border)',
                  background: !isPrivate ? 'rgba(93,138,102,0.14)' : 'var(--card-elevated)',
                  color: 'var(--ink)',
                  borderRadius: 10,
                  padding: '9px 10px',
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <Globe size={14} /> Public Lobby
              </button>
              <button
                onClick={() => setIsPrivate(true)}
                style={{
                  border: isPrivate ? '2px solid var(--terracotta)' : '1.5px solid var(--border)',
                  background: isPrivate ? 'rgba(217,130,69,0.14)' : 'var(--card-elevated)',
                  color: 'var(--ink)',
                  borderRadius: 10,
                  padding: '9px 10px',
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <Lock size={14} /> Private (Invite Only)
              </button>
            </div>

            {createError && (
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--danger)' }}>{createError}</div>
            )}

            <button
              onClick={handleCreate}
              disabled={!name.trim() || nameTaken || lecturerLimitHit || createBusy}
              style={{
                border: 'none',
                borderRadius: 10,
                padding: '10px 14px',
                fontSize: 13,
                fontWeight: 700,
                background:
                  name.trim() && !nameTaken && !lecturerLimitHit && !createBusy
                    ? 'var(--slate)'
                    : 'rgba(44,48,46,0.2)',
                color: '#fff',
              }}
            >
              {createBusy ? 'Creating...' : 'Create & Enter Lobby'}
            </button>

            {createdLobby && createdLobby.isPrivate && createdLobby.inviteCode && (
              <div
                style={{
                  background: 'rgba(93,138,102,0.12)',
                  border: '1.5px solid rgba(93,138,102,0.4)',
                  borderRadius: 12,
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--sage)' }}>
                  Private Lobby Created! Share this invite:
                </div>
                <div className="mono-timer" style={{ fontSize: 15 }}>
                  Code: {createdLobby.inviteCode}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    onClick={() => handleCopy('created-link', buildInviteLink(createdLobby.inviteCode!))}
                    style={{
                      border: 'none',
                      borderRadius: 8,
                      padding: '6px 10px',
                      fontSize: 11.5,
                      fontWeight: 700,
                      background: 'var(--sage)',
                      color: '#fff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Link2 size={13} />
                    {copiedKey === 'created-link' ? 'Invite Link Copied!' : 'Copy Invite Link'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'join' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={{ fontSize: 12, fontWeight: 700 }}>Invite Code or Link</label>
            <input
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value)}
              placeholder="e.g., LBY-7K4M2 or paste invite link"
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 10,
                border: '1.5px solid var(--border)',
                background: 'var(--card-elevated)',
                fontSize: 13,
              }}
            />
            {joinError && (
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--danger)' }}>{joinError}</div>
            )}
            <button
              onClick={handleJoin}
              style={{
                border: 'none',
                borderRadius: 10,
                padding: '10px 14px',
                fontSize: 13,
                fontWeight: 700,
                background: 'var(--sage)',
                color: '#fff',
              }}
            >
              Join Private Lobby
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
