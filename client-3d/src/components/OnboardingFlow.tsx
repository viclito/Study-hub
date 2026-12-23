import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Globe,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Plus,
  Users,
} from 'lucide-react';
import { HallSettings } from '../world/types';

function buildInviteLink(code: string): string {
  const origin =
    typeof window !== 'undefined' &&
    window.location.origin.startsWith('http') &&
    !window.location.origin.includes('localhost') &&
    !window.location.origin.includes('127.0.0.1')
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

interface SignInScreenProps {
  busy: boolean;
  error: string | null;
  onGoogleSignIn: () => void;
  onClearError: () => void;
}

export function SignInScreen({ busy, error, onGoogleSignIn, onClearError }: SignInScreenProps) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: 'linear-gradient(160deg, #faf6f0 0%, #efe5d5 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div
        style={{
          width: 'min(400px, 100%)',
          background: 'var(--card-elevated)',
          border: '1.5px solid var(--border)',
          borderRadius: 24,
          padding: '32px 24px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 18,
          boxShadow: '0 16px 40px rgba(44, 48, 46, 0.08)',
        }}
      >
        <div
          style={{
            width: 60,
            height: 60,
            borderRadius: 18,
            background: 'var(--slate)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 26,
            fontWeight: 800,
          }}
        >
          S
        </div>

        <div style={{ textAlign: 'center' }}>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--ink)' }}>StudyHub 3D</h1>
          <p style={{ fontSize: 13.5, color: 'var(--ink-muted)', marginTop: 6 }}>
            Sign in to enter study lobbies and focus together in real time.
          </p>
        </div>

        {error && (
          <div
            style={{
              width: '100%',
              background: '#fdf2f0',
              border: '1.5px solid var(--danger)',
              color: 'var(--danger)',
              borderRadius: 12,
              padding: '10px 12px',
              fontSize: 12,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span>{error}</span>
            <button
              onClick={onClearError}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--danger)',
                fontSize: 16,
                fontWeight: 700,
              }}
            >
              ×
            </button>
          </div>
        )}

        <button
          onClick={onGoogleSignIn}
          disabled={busy}
          style={{
            width: '100%',
            border: '1.5px solid var(--border)',
            background: '#fff',
            color: 'var(--ink)',
            borderRadius: 14,
            padding: '13px 16px',
            fontSize: 14.5,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            opacity: busy ? 0.65 : 1,
            boxShadow: '0 4px 12px rgba(44, 48, 46, 0.06)',
          }}
        >
          <span
            style={{
              width: 22,
              height: 22,
              borderRadius: '50%',
              background: '#4285F4',
              color: '#fff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 13,
              fontWeight: 800,
            }}
          >
            G
          </span>
          {busy ? 'Signing in...' : 'Continue with Google'}
        </button>
      </div>
    </div>
  );
}

interface LobbyHubScreenProps {
  userName: string;
  halls: HallSettings[];
  unlockedInviteCodes: string[];
  onEnterLobby: (hallId: string) => void;
  onCreateLobby: (payload: {
    name: string;
    subjectTag: string;
    maxCapacity: number;
    isPrivate: boolean;
  }) => HallSettings;
  onJoinByInvite: (code: string) => { ok: boolean; error?: string };
  onSignOut: () => void;
}

export function LobbyHubScreen({
  userName,
  halls,
  unlockedInviteCodes,
  onEnterLobby,
  onCreateLobby,
  onJoinByInvite,
  onSignOut,
}: LobbyHubScreenProps) {
  const [tab, setTab] = useState<'browse' | 'create' | 'join'>('browse');
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('General');
  const [capacity, setCapacity] = useState(50);
  const [isPrivate, setIsPrivate] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [createdLobby, setCreatedLobby] = useState<HallSettings | null>(null);

  const unlockedSet = new Set(unlockedInviteCodes.map((c) => c.toUpperCase()));
  const visibleLobbies = halls.filter((h) => {
    if (!h.isPrivate) return true;
    if (h.createdBy === userName) return true;
    if (h.inviteCode && unlockedSet.has(h.inviteCode.toUpperCase())) return true;
    return false;
  });

  const handleCopy = async (key: string, text: string) => {
    await copyTextSafe(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  const handleCreate = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const created = onCreateLobby({
      name: trimmed,
      subjectTag: subject.trim() || 'General',
      maxCapacity: Math.max(2, Math.min(200, capacity)),
      isPrivate,
    });
    if (!created.isPrivate) {
      onEnterLobby(created.id);
      return;
    }
    setCreatedLobby(created);
    setName('');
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
    }
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: 'linear-gradient(160deg, #faf6f0 0%, #efe5d5 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
      }}
    >
      <div
        style={{
          width: 'min(540px, 100%)',
          maxHeight: '92dvh',
          overflowY: 'auto',
          background: 'var(--card-elevated)',
          border: '1.5px solid var(--border)',
          borderRadius: 22,
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          boxShadow: '0 16px 40px rgba(44, 48, 46, 0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ fontSize: 19, fontWeight: 800, color: 'var(--ink)' }}>
              Welcome, {userName}
            </h1>
            <p style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              Choose an existing lobby or create a new one
            </p>
          </div>
          <button
            onClick={onSignOut}
            style={{
              border: '1px solid var(--danger)',
              background: 'rgba(196,78,72,0.08)',
              color: 'var(--danger)',
              borderRadius: 10,
              padding: '6px 10px',
              fontSize: 11.5,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <LogOut size={13} /> Sign out
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
          {([
            { id: 'browse', label: 'Existing', icon: Users },
            { id: 'create', label: 'Create New', icon: Plus },
            { id: 'join', label: 'Invite Code', icon: KeyRound },
          ] as const).map((t) => {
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
                  background: active ? 'var(--slate)' : '#fff',
                  color: active ? '#fff' : 'var(--ink)',
                  borderRadius: 11,
                  padding: '9px 6px',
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
            {visibleLobbies.map((lobby) => (
              <div
                key={lobby.id}
                style={{
                  background: 'var(--paper)',
                  border: '1.5px solid var(--border)',
                  borderRadius: 14,
                  padding: 12,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 14.5, fontWeight: 700 }}>{lobby.name}</span>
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
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                    {lobby.subjectTag} · Max {lobby.maxCapacity} learners
                  </div>
                </div>
                <button
                  onClick={() => onEnterLobby(lobby.id)}
                  style={{
                    border: 'none',
                    borderRadius: 10,
                    padding: '9px 14px',
                    fontSize: 12.5,
                    fontWeight: 700,
                    background: 'var(--sage)',
                    color: '#fff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  Enter <ArrowRight size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        {tab === 'create' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                Lobby Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Banking Evening Batch"
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: '1.5px solid var(--border)',
                  background: '#fff',
                  fontSize: 13.5,
                }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 100px', gap: 8 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  Subject
                </label>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="General"
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1.5px solid var(--border)',
                    background: '#fff',
                    fontSize: 13.5,
                  }}
                />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  Max Seats
                </label>
                <input
                  type="number"
                  min={2}
                  max={200}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value) || 50)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1.5px solid var(--border)',
                    background: '#fff',
                    fontSize: 13.5,
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                onClick={() => setIsPrivate(false)}
                style={{
                  border: !isPrivate ? '2px solid var(--sage)' : '1.5px solid var(--border)',
                  background: !isPrivate ? 'rgba(93,138,102,0.14)' : '#fff',
                  color: 'var(--ink)',
                  borderRadius: 10,
                  padding: '9px 8px',
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                <Globe size={14} /> Public
              </button>
              <button
                onClick={() => setIsPrivate(true)}
                style={{
                  border: isPrivate ? '2px solid var(--terracotta)' : '1.5px solid var(--border)',
                  background: isPrivate ? 'rgba(217,130,69,0.14)' : '#fff',
                  color: 'var(--ink)',
                  borderRadius: 10,
                  padding: '9px 8px',
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                <Lock size={14} /> Private
              </button>
            </div>

            <button
              onClick={handleCreate}
              disabled={!name.trim()}
              style={{
                border: 'none',
                borderRadius: 12,
                padding: '11px 16px',
                fontSize: 13.5,
                fontWeight: 700,
                background: name.trim() ? 'var(--slate)' : 'rgba(44,48,46,0.2)',
                color: '#fff',
              }}
            >
              Create Lobby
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
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--sage)' }}>
                  Private Lobby Ready! Share invite:
                </div>
                <div className="mono-timer" style={{ fontSize: 15 }}>
                  Code: {createdLobby.inviteCode}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    onClick={() => handleCopy('code', createdLobby.inviteCode!)}
                    style={{
                      border: '1px solid var(--border)',
                      background: '#fff',
                      borderRadius: 8,
                      padding: '6px 10px',
                      fontSize: 11.5,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    {copiedKey === 'code' ? <Check size={12} /> : <Copy size={12} />}
                    {copiedKey === 'code' ? 'Copied' : 'Copy Code'}
                  </button>
                  <button
                    onClick={() => handleCopy('link', buildInviteLink(createdLobby.inviteCode!))}
                    style={{
                      border: 'none',
                      background: 'var(--terracotta)',
                      color: '#fff',
                      borderRadius: 8,
                      padding: '6px 10px',
                      fontSize: 11.5,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    {copiedKey === 'link' ? <Check size={12} /> : <Link2 size={12} />}
                    {copiedKey === 'link' ? 'Copied' : 'Copy Link'}
                  </button>
                  <button
                    onClick={() => onEnterLobby(createdLobby.id)}
                    style={{
                      marginLeft: 'auto',
                      border: 'none',
                      background: 'var(--sage)',
                      color: '#fff',
                      borderRadius: 8,
                      padding: '6px 12px',
                      fontSize: 11.5,
                      fontWeight: 700,
                    }}
                  >
                    Enter Lobby →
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
              placeholder="e.g., LBY-7K4M2 or paste link"
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 10,
                border: '1.5px solid var(--border)',
                background: '#fff',
                fontSize: 13.5,
              }}
            />
            {joinError && (
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--danger)' }}>{joinError}</div>
            )}
            <button
              onClick={handleJoin}
              style={{
                border: 'none',
                borderRadius: 12,
                padding: '11px 16px',
                fontSize: 13.5,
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
