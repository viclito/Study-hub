import { FormEvent, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Mail,
  Plus,
  User,
  Users,
} from 'lucide-react';
import { isLobbyNameTaken, suggestAlternativeLobbyNames } from '../world/lobbyNameHelper';
import { HallSettings, UserRole } from '../world/types';

const WARM_SCREEN_BG =
  'radial-gradient(115% 65% at 12% 0%, #f1e6b8 0%, rgba(241,230,184,0) 60%), radial-gradient(105% 70% at 92% 4%, #dceadf 0%, rgba(220,234,223,0) 58%), linear-gradient(180deg, #f4f1e6 0%, #eceee8 52%, #e6ebe3 100%)';

const PILL_INPUT_WRAP: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  background: '#ffffff',
  borderRadius: 999,
  padding: '0 16px',
  height: 48,
  border: '1px solid rgba(44, 48, 46, 0.06)',
  boxShadow: '0 4px 14px rgba(44, 48, 46, 0.04)',
};

const PILL_INPUT_STYLE: React.CSSProperties = {
  flex: 1,
  minWidth: 0,
  border: 'none',
  outline: 'none',
  background: 'transparent',
  fontSize: 13.5,
  color: '#1E211F',
  fontWeight: 500,
};

const AMBER_BUTTON: React.CSSProperties = {
  width: '100%',
  border: 'none',
  background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
  color: '#1E211F',
  borderRadius: 999,
  height: 48,
  padding: '0 20px',
  fontSize: 14.5,
  fontWeight: 700,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  boxShadow: '0 8px 20px rgba(245, 170, 8, 0.24)',
};

function StudyHubLogo({ height = 44 }: { height?: number }) {
  return (
    <img
      src="/bervic-wordmark.png"
      alt="bervic"
      style={{ height, width: 'auto', objectFit: 'contain', display: 'block' }}
    />
  );
}

function GoogleGIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46c-.28 1.5-1.12 2.77-2.39 3.62v3.01h3.87c2.26-2.08 3.56-5.15 3.56-8.84z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.87-3.01c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.28v3.11C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.28V6.61H1.28A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l3.99-3.11z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.28 6.61l3.99 3.11c.95-2.85 3.6-4.97 6.73-4.97z"
      />
    </svg>
  );
}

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
  onGoogleSignIn: (rememberMe: boolean) => void;
  onPasswordLogin: (identifier: string, password: string, rememberMe: boolean) => void;
  onPasswordRegister: (
    username: string,
    email: string,
    password: string,
    rememberMe: boolean,
  ) => void;
  onClearError: () => void;
}

export function SignInScreen({
  busy,
  error,
  onGoogleSignIn,
  onPasswordLogin,
  onPasswordRegister,
  onClearError,
}: SignInScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [username, setUsername] = useState('');
  const [emailOrUser, setEmailOrUser] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);

  const activeError = localError || error;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();

    if (mode === 'login') {
      if (!emailOrUser.trim() || !password) {
        setLocalError('Enter your username or email and password.');
        return;
      }
      onPasswordLogin(emailOrUser.trim(), password, rememberMe);
    } else {
      if (username.trim().length < 3) {
        setLocalError('Username must be at least 3 characters.');
        return;
      }
      if (!emailOrUser.trim().includes('@')) {
        setLocalError('Enter a valid email address.');
        return;
      }
      if (password.length < 6) {
        setLocalError('Password must be at least 6 characters.');
        return;
      }
      onPasswordRegister(
        username.trim(),
        emailOrUser.trim(),
        password,
        rememberMe,
      );
    }
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        overflowY: 'auto',
        overflowX: 'hidden',
        background: WARM_SCREEN_BG,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '28px 24px',
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: 'min(360px, 100%)',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        {/* Logo */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            marginBottom: 4,
          }}
        >
          <StudyHubLogo height={74} />
        </div>

        {/* Heading */}
        <div style={{ textAlign: 'center', marginBottom: 4 }}>
          <h1 style={{ fontSize: 21, fontWeight: 700, color: '#1E211F', letterSpacing: '-0.02em' }}>
            {mode === 'login' ? 'Welcome Back to bervic Study Center' : 'Join bervic Study Center'}
          </h1>
          <p
            style={{
              fontSize: 12.5,
              lineHeight: 1.4,
              color: '#73766E',
              marginTop: 5,
            }}
          >
            {mode === 'login'
              ? 'Enter your username & password to continue'
              : 'Pick a username, email & password to join'}
          </p>
        </div>

        {/* Error banner */}
        {activeError && (
          <div
            style={{
              width: '100%',
              boxSizing: 'border-box',
              background: 'rgba(253, 242, 240, 0.96)',
              border: '1px solid rgba(196, 78, 72, 0.5)',
              color: 'var(--danger)',
              borderRadius: 16,
              padding: '9px 14px',
              fontSize: 12,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span
              style={{
                flex: 1,
                minWidth: 0,
                overflowWrap: 'anywhere',
                wordBreak: 'break-word',
                lineHeight: 1.4,
              }}
            >
              {activeError}
            </span>
            <button
              type="button"
              onClick={() => {
                setLocalError(null);
                onClearError();
              }}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--danger)',
                fontSize: 16,
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              ×
            </button>
          </div>
        )}

        {/* Username (only on Sign up) */}
        {mode === 'signup' && (
          <div>
            <label
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: '#73766E',
                display: 'block',
                marginBottom: 6,
                paddingLeft: 4,
              }}
            >
              Username
            </label>
            <div style={PILL_INPUT_WRAP}>
              <User size={17} color="#2C302E" style={{ opacity: 0.78, flexShrink: 0 }} />
              <input
                type="text"
                autoComplete="username"
                placeholder="Choose a username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                style={PILL_INPUT_STYLE}
              />
            </div>
          </div>
        )}

        {/* Email / Username */}
        <div>
          <label
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: '#73766E',
              display: 'block',
              marginBottom: 6,
              paddingLeft: 4,
            }}
          >
            {mode === 'login' ? 'Email or Username' : 'Email'}
          </label>
          <div style={PILL_INPUT_WRAP}>
            <Mail size={17} color="#2C302E" style={{ opacity: 0.78, flexShrink: 0 }} />
            <input
              type={mode === 'signup' ? 'email' : 'text'}
              autoComplete={mode === 'signup' ? 'email' : 'username'}
              placeholder={mode === 'login' ? 'Email or username' : 'Email address'}
              value={emailOrUser}
              onChange={(e) => setEmailOrUser(e.target.value)}
              style={PILL_INPUT_STYLE}
            />
          </div>
        </div>

        {/* Password */}
        <div>
          <label
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: '#73766E',
              display: 'block',
              marginBottom: 6,
              paddingLeft: 4,
            }}
          >
            Password
          </label>
          <div style={PILL_INPUT_WRAP}>
            <Lock size={17} color="#2C302E" style={{ opacity: 0.78, flexShrink: 0 }} />
            <input
              type={showPw ? 'text' : 'password'}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={PILL_INPUT_STYLE}
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? 'Hide password' : 'Show password'}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#73766E',
                display: 'flex',
                padding: 2,
              }}
            >
              {showPw ? <Eye size={17} /> : <EyeOff size={17} />}
            </button>
          </div>
        </div>

        {/* Remember me */}
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 12.5,
            color: '#4F524C',
            fontWeight: 500,
            paddingLeft: 4,
            cursor: 'pointer',
            alignSelf: 'flex-start',
          }}
        >
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            style={{
              width: 15,
              height: 15,
              accentColor: '#F5AA08',
              borderRadius: 4,
            }}
          />
          Remember me
        </label>

        {/* Primary Golden Pill CTA */}
        <button
          type="submit"
          disabled={busy}
          style={{ ...AMBER_BUTTON, opacity: busy ? 0.65 : 1, marginTop: 2 }}
        >
          {busy
            ? mode === 'login'
              ? 'Logging in...'
              : 'Creating account...'
            : mode === 'login'
              ? 'Log In'
              : 'Sign Up'}
        </button>

        {/* OR Divider */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            margin: '4px 0',
          }}
        >
          <span style={{ flex: 1, height: 1, background: 'rgba(44, 48, 46, 0.12)' }} />
          <span style={{ fontSize: 11.5, fontWeight: 600, color: '#73766E' }}>OR</span>
          <span style={{ flex: 1, height: 1, background: 'rgba(44, 48, 46, 0.12)' }} />
        </div>

        {/* Google Pill Button (Apple intentionally excluded) */}
        <button
          type="button"
          onClick={() => onGoogleSignIn(rememberMe)}
          disabled={busy}
          style={{
            width: '100%',
            border: '1px solid rgba(44, 48, 46, 0.06)',
            background: '#ffffff',
            color: '#1E211F',
            borderRadius: 999,
            height: 46,
            fontSize: 14,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            opacity: busy ? 0.65 : 1,
            boxShadow: '0 4px 14px rgba(44, 48, 46, 0.05)',
          }}
        >
          <GoogleGIcon size={18} />
          Google
        </button>

        {/* Bottom Switch Link */}
        <div
          style={{
            textAlign: 'center',
            fontSize: 12.5,
            color: '#73766E',
            marginTop: 12,
          }}
        >
          {mode === 'login' ? "Haven't any account? " : 'Already have an account? '}
          <button
            type="button"
            onClick={() => {
              setMode((m) => (m === 'login' ? 'signup' : 'login'));
              setLocalError(null);
              onClearError();
            }}
            style={{
              border: 'none',
              background: 'transparent',
              color: '#D49A14',
              fontWeight: 700,
              fontSize: 12.5,
            }}
          >
            {mode === 'login' ? 'Sign up' : 'Log in'}
          </button>
        </div>

        {/* Google Play compliance links */}
        <div
          style={{
            textAlign: 'center',
            fontSize: 11,
            color: '#8C8F87',
            marginTop: 8,
            display: 'flex',
            justifyContent: 'center',
            gap: 10,
          }}
        >
          <a
            href="https://studyhub-backend-2qj8.onrender.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#73766E', textDecoration: 'underline' }}
          >
            Privacy Policy
          </a>
          <span>·</span>
          <a
            href="https://studyhub-backend-2qj8.onrender.com/delete-account"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#73766E', textDecoration: 'underline' }}
          >
            Delete Account
          </a>
        </div>
      </form>
    </div>
  );
}

interface LobbyHubScreenProps {
  userId: string;
  userName: string;
  userRole: UserRole;
  halls: HallSettings[];
  unlockedInviteCodes: string[];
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
  onSignOut: () => void;
}

export function LobbyHubScreen({
  userId,
  userName,
  userRole,
  halls,
  unlockedInviteCodes,
  onEnterLobby,
  onCreateLobby,
  onJoinByInvite,
  onSignOut,
}: LobbyHubScreenProps) {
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
      (userId && h.createdBy === userId) ||
        (userName && h.createdBy.trim().toLowerCase() === userName.trim().toLowerCase()),
    );
  const myOwnedLobby = halls.find(isOwnedByMe) ?? null;

  const unlockedSet = new Set(unlockedInviteCodes.map((c) => c.toUpperCase()));
  // Strict access rule: a Lecturer can ONLY see and enter the single lobby they created!
  const visibleLobbies = isLecturer
    ? myOwnedLobby
      ? [myOwnedLobby]
      : []
    : halls.filter((h) => {
        if (!h.isPrivate) return true;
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
      if (!res.lobby.isPrivate) {
        onEnterLobby(res.lobby.id);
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
    }
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        overflowY: 'auto',
        overflowX: 'hidden',
        background: WARM_SCREEN_BG,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 20px',
      }}
    >
      <div
        style={{
          width: 'min(420px, 100%)',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        {/* Top bar: Brand + Sign out */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <StudyHubLogo height={34} />
          <button
            onClick={onSignOut}
            style={{
              border: '1px solid rgba(44, 48, 46, 0.1)',
              background: '#fff',
              color: '#C44E48',
              borderRadius: 999,
              padding: '6px 12px',
              fontSize: 11.5,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              boxShadow: '0 2px 8px rgba(44,48,46,0.04)',
            }}
          >
            <LogOut size={13} /> Sign out
          </button>
        </div>

        {/* Heading */}
        <div style={{ textAlign: 'center', margin: '2px 0' }}>
          <h1 style={{ fontSize: 21, fontWeight: 700, color: '#1E211F', letterSpacing: '-0.02em' }}>
            Hi, {userName}
          </h1>
          <p style={{ fontSize: 12.5, color: '#73766E', marginTop: 4 }}>
            {isLecturer
              ? 'Manage and enter only your own lecturer lobby'
              : 'Choose an existing lobby or create your own'}
          </p>
        </div>

        {/* Pill Segment Tabs (Lecturers only see My Lobby & Create) */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isLecturer ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)',
            gap: 4,
            background: 'rgba(255, 255, 255, 0.7)',
            padding: 4,
            borderRadius: 999,
            border: '1px solid rgba(44, 48, 46, 0.06)',
          }}
        >
          {(isLecturer
            ? ([
                { id: 'browse', label: 'My Lobby', icon: GraduationCap },
                { id: 'create', label: 'Create', icon: Plus },
              ] as const)
            : ([
                { id: 'browse', label: 'Existing', icon: Users },
                { id: 'create', label: 'Create', icon: Plus },
                { id: 'join', label: 'Invite', icon: KeyRound },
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
                  border: 'none',
                  background: active
                    ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                    : 'transparent',
                  color: active ? '#1E211F' : '#6F726A',
                  borderRadius: 999,
                  padding: '9px 6px',
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  boxShadow: active ? '0 4px 12px rgba(245,170,8,0.22)' : 'none',
                }}
              >
                <Icon size={14} /> {t.label}
              </button>
            );
          })}
        </div>

        {/* Existing Lobbies */}
        {tab === 'browse' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {visibleLobbies.length === 0 && (
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid rgba(44, 48, 46, 0.06)',
                  borderRadius: 22,
                  padding: '22px 18px',
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  alignItems: 'center',
                  boxShadow: '0 4px 14px rgba(44, 48, 46, 0.04)',
                }}
              >
                <div style={{ fontSize: 14.5, fontWeight: 700, color: '#1E211F' }}>
                  {isLecturer ? 'No lobby created yet' : 'No lobbies available'}
                </div>
                <div style={{ fontSize: 12, color: '#73766E' }}>
                  {isLecturer
                    ? 'Lecturers can only access the lobby they create.'
                    : 'Create a lobby to get started.'}
                </div>
                <button
                  type="button"
                  onClick={() => setTab('create')}
                  style={{ ...AMBER_BUTTON, width: 'auto', padding: '0 22px', height: 42 }}
                >
                  <Plus size={15} /> Create My Lobby
                </button>
              </div>
            )}
            {visibleLobbies.map((lobby) => (
              <div
                key={lobby.id}
                style={{
                  background: '#ffffff',
                  border: '1px solid rgba(44, 48, 46, 0.06)',
                  borderRadius: 22,
                  padding: '13px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  boxShadow: '0 4px 14px rgba(44, 48, 46, 0.04)',
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 14,
                    background: lobby.isPrivate
                      ? 'rgba(245, 170, 8, 0.14)'
                      : 'rgba(93, 138, 102, 0.14)',
                    color: lobby.isPrivate ? '#C48A06' : '#4E7C57',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {lobby.isPrivate ? <Lock size={17} /> : <Globe size={17} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: '#1E211F' }}>
                    {lobby.name}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#73766E', marginTop: 1 }}>
                    {lobby.isPrivate ? 'Private' : 'Public'} · {lobby.subjectTag} · Max {lobby.maxCapacity}
                  </div>
                </div>
                <button
                  onClick={() => onEnterLobby(lobby.id)}
                  style={{
                    border: 'none',
                    borderRadius: 999,
                    padding: '9px 16px',
                    fontSize: 12.5,
                    fontWeight: 700,
                    background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
                    color: '#1E211F',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    flexShrink: 0,
                    boxShadow: '0 4px 12px rgba(245,170,8,0.2)',
                  }}
                >
                  Enter <ArrowRight size={13} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Create New Lobby */}
        {tab === 'create' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* Role Checkpoint strictly inside Create Lobby */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: '#73766E',
                  display: 'block',
                  paddingLeft: 4,
                }}
              >
                Creating as
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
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
                        border: active ? '2px solid #F5AA08' : '1px solid rgba(44, 48, 46, 0.08)',
                        background: '#fff',
                        color: '#1E211F',
                        borderRadius: 999,
                        height: 44,
                        fontSize: 12.5,
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        opacity: disabled ? 0.45 : 1,
                        cursor: disabled ? 'not-allowed' : 'pointer',
                        boxShadow: '0 4px 12px rgba(44,48,46,0.04)',
                      }}
                    >
                      <Icon size={15} color={active ? '#D49A14' : '#73766E'} /> {label}
                    </button>
                  );
                })}
              </div>
              {createAsRole === 'STAFF' && (
                <>
                  <div style={{ fontSize: 11, color: '#7D5800', fontWeight: 600, paddingLeft: 6 }}>
                    Lecturers manage only their 1 created lobby, can enter every private meeting inside it, notify students & call anyone to speak.
                  </div>
                  {!isLecturer && (
                    <div style={PILL_INPUT_WRAP}>
                      <KeyRound size={16} color="#2C302E" style={{ opacity: 0.72, flexShrink: 0 }} />
                      <input
                        type="text"
                        placeholder="Lecturer code (if required)"
                        value={lecturerCode}
                        onChange={(e) => setLecturerCode(e.target.value)}
                        style={PILL_INPUT_STYLE}
                      />
                    </div>
                  )}
                </>
              )}
            </div>

            {lecturerLimitHit && myOwnedLobby && (
              <div
                style={{
                  background: 'rgba(255, 244, 214, 0.96)',
                  border: '1.5px solid rgba(245, 170, 8, 0.55)',
                  borderRadius: 18,
                  padding: '12px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#7D5800' }}>
                  You already created "{myOwnedLobby.name}". Lecturers can only access and manage 1 lobby.
                </div>
                <button
                  type="button"
                  onClick={() => onEnterLobby(myOwnedLobby.id)}
                  style={{ ...AMBER_BUTTON, height: 40, fontSize: 13 }}
                >
                  Open {myOwnedLobby.name} <ArrowRight size={14} />
                </button>
              </div>
            )}

            <div>
              <label
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: '#73766E',
                  display: 'block',
                  marginBottom: 6,
                  paddingLeft: 4,
                }}
              >
                Lobby Name
              </label>
              <div style={{ ...PILL_INPUT_WRAP, border: nameTaken ? '1.5px solid #F5AA08' : PILL_INPUT_WRAP.border }}>
                <Users size={16} color="#2C302E" style={{ opacity: 0.72, flexShrink: 0 }} />
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Banking Evening Batch"
                  style={PILL_INPUT_STYLE}
                />
              </div>
              {nameTaken && (
                <div
                  style={{
                    marginTop: 8,
                    background: 'rgba(255, 244, 214, 0.96)',
                    border: '1px solid rgba(245, 170, 8, 0.55)',
                    borderRadius: 16,
                    padding: '9px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 7,
                  }}
                >
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#7D5800' }}>
                    "{name.trim()}" already exists. Pick a name or type a new one:
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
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
                          padding: '5px 11px',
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

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 10 }}>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: '#73766E',
                    display: 'block',
                    marginBottom: 6,
                    paddingLeft: 4,
                  }}
                >
                  Subject
                </label>
                <div style={PILL_INPUT_WRAP}>
                  <input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="General"
                    style={PILL_INPUT_STYLE}
                  />
                </div>
              </div>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: '#73766E',
                    display: 'block',
                    marginBottom: 6,
                    paddingLeft: 4,
                  }}
                >
                  Seats
                </label>
                <div style={PILL_INPUT_WRAP}>
                  <input
                    type="number"
                    min={2}
                    max={50}
                    value={capacity}
                    onChange={(e) => setCapacity(Math.max(2, Math.min(50, Number(e.target.value) || 50)))}
                    style={PILL_INPUT_STYLE}
                  />
                </div>
              </div>
            </div>

            <div style={{ fontSize: 11, color: '#73766E', paddingLeft: 6, marginTop: -4 }}>
              Capped at 50 seats per lobby for smooth 3D performance. Split larger batches into separate lobbies.
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button
                type="button"
                onClick={() => setIsPrivate(false)}
                style={{
                  border: !isPrivate
                    ? '2px solid #F5AA08'
                    : '1px solid rgba(44, 48, 46, 0.08)',
                  background: '#fff',
                  color: '#1E211F',
                  borderRadius: 999,
                  height: 44,
                  fontSize: 12.5,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  boxShadow: '0 4px 12px rgba(44,48,46,0.04)',
                }}
              >
                <Globe size={15} color={!isPrivate ? '#D49A14' : '#73766E'} /> Public
              </button>
              <button
                type="button"
                onClick={() => setIsPrivate(true)}
                style={{
                  border: isPrivate
                    ? '2px solid #F5AA08'
                    : '1px solid rgba(44, 48, 46, 0.08)',
                  background: '#fff',
                  color: '#1E211F',
                  borderRadius: 999,
                  height: 44,
                  fontSize: 12.5,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  boxShadow: '0 4px 12px rgba(44,48,46,0.04)',
                }}
              >
                <Lock size={15} color={isPrivate ? '#D49A14' : '#73766E'} /> Private
              </button>
            </div>

            {createError && (
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: 'var(--danger)',
                  background: 'rgba(253,242,240,0.96)',
                  border: '1px solid rgba(196,78,72,0.45)',
                  borderRadius: 14,
                  padding: '8px 12px',
                }}
              >
                {createError}
              </div>
            )}

            <button
              type="button"
              onClick={handleCreate}
              disabled={!name.trim() || nameTaken || lecturerLimitHit || createBusy}
              style={{
                ...AMBER_BUTTON,
                opacity: name.trim() && !nameTaken && !lecturerLimitHit && !createBusy ? 1 : 0.5,
                marginTop: 2,
              }}
            >
              {createBusy
                ? 'Creating...'
                : createAsRole === 'STAFF'
                  ? 'Create Lecturer Lobby'
                  : 'Create Lobby'}
            </button>

            {createdLobby && createdLobby.isPrivate && createdLobby.inviteCode && (
              <div
                style={{
                  background: '#fff',
                  border: '1.5px solid #F5AA08',
                  borderRadius: 20,
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  boxShadow: '0 6px 18px rgba(245,170,8,0.12)',
                }}
              >
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#B58412' }}>
                  Private Lobby Ready — Share invite
                </div>
                <div className="mono-timer" style={{ fontSize: 15, color: '#1E211F' }}>
                  Code: {createdLobby.inviteCode}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    onClick={() => handleCopy('code', createdLobby.inviteCode!)}
                    style={{
                      border: '1px solid rgba(44,48,46,0.12)',
                      background: '#faf8f2',
                      borderRadius: 999,
                      padding: '6px 12px',
                      fontSize: 11.5,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    {copiedKey === 'code' ? <Check size={12} /> : <Copy size={12} />}
                    {copiedKey === 'code' ? 'Copied' : 'Code'}
                  </button>
                  <button
                    onClick={() => handleCopy('link', buildInviteLink(createdLobby.inviteCode!))}
                    style={{
                      border: '1px solid rgba(44,48,46,0.12)',
                      background: '#faf8f2',
                      borderRadius: 999,
                      padding: '6px 12px',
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
                      background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
                      color: '#1E211F',
                      borderRadius: 999,
                      padding: '6px 14px',
                      fontSize: 11.5,
                      fontWeight: 700,
                    }}
                  >
                    Enter →
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Join via Invite Code */}
        {tab === 'join' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: '#73766E',
                  display: 'block',
                  marginBottom: 6,
                  paddingLeft: 4,
                }}
              >
                Invite Code or Link
              </label>
              <div style={PILL_INPUT_WRAP}>
                <KeyRound size={16} color="#2C302E" style={{ opacity: 0.72, flexShrink: 0 }} />
                <input
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value)}
                  placeholder="LBY-7K4M2 or paste invite link"
                  style={PILL_INPUT_STYLE}
                />
              </div>
            </div>
            {joinError && (
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--danger)', paddingLeft: 6 }}>
                {joinError}
              </div>
            )}
            <button type="button" onClick={handleJoin} style={AMBER_BUTTON}>
              Join Private Lobby
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
