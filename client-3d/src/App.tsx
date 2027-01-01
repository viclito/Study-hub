import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Building2,
  CalendarClock,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Gamepad2,
  GraduationCap,
  HelpCircle,
  LayoutGrid,
  LogOut,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Shield,
  Trash2,
  User,
  UserCog,
  UserPlus,
  Users,
  Volume2,
} from 'lucide-react';
import {
  AnalyticsModal,
  loadDailyHistory,
  replaceDailyHistory,
  saveTodayToHistory,
} from './components/AnalyticsModal';
import { AvatarCustomizerModal } from './components/AvatarCustomizerModal';
import {
  AwayPausedModal,
  CHECK_IN_RESPONSE_SECONDS,
  CheckInPromptModal,
  CheckInSettingsModal,
  DEFAULT_ALERT_MODE,
  DEFAULT_CHECK_IN_MINUTES,
  DEFAULT_SOUND_ID,
  isCheckInEligibleZone,
  startCheckInAlert,
} from './components/CheckInModal';
import {
  DailyPlanModal,
  DailyStudyPlan,
  formatTime12h,
  loadDailyPlan,
  saveDailyPlan,
} from './components/DailyPlanModal';
import { DoubtWhiteboardModal } from './components/DoubtWhiteboardModal';
import {
  deleteExamResult,
  ExamResultModal,
  ExamResultRecord,
  loadExamResults,
  replaceExamResults,
  saveExamResult,
} from './components/ExamResultModal';
import { LecturerControlModal } from './components/LecturerControlModal';
import { FriendsModal } from './components/FriendsModal';
import { IncomingCallModal, OutgoingCallCard } from './components/IncomingCallModal';
import { LobbyBrowserModal } from './components/LobbyBrowserModal';
import { LobbyHubScreen, SignInScreen } from './components/OnboardingFlow';
import { RoomAccessModal } from './components/RoomAccessModal';
import { VirtualJoystick } from './components/VirtualJoystick';
import {
  archiveHallApi,
  AuthSession,
  clearAuthSession,
  connectStudyHubStomp,
  createHallApi,
  deleteMyAccountApi,
  dtoToHallSettings,
  extractInviteCodeFromInput,
  fetchActiveHalls,
  fetchMyLobbyInvitationsApi,
  joinHallByInviteApi,
  LivePeerState,
  loadSavedAuthSession,
  LobbyAlertEvent,
  LobbyInvitationDto,
  loginGuestSession,
  loginWithGoogleIdToken,
  loginWithPassword,
  publishAvatarMove,
  publishLobbyCallStudent,
  publishLobbyNotify,
  publishLobbySpeakRequest,
  publishLobbySpeakRespond,
  recordLobbyJoinApi,
  registerWithPassword,
  respondLobbyInvitationApi,
  saveAvatarApi,
  subscribeLobbyAlerts,
  updateHallApi,
  updateMyRoleApi,
} from './net/studyHubNet';
import {
  createDoubtApi,
  createRoomGroupApi,
  decideRoomRequestApi,
  extendRoomCapacityApi,
  fetchOpenDoubtsApi,
  fetchRoomGroupsApi,
  joinRoomByCodeApi,
  leaveRoomGroupApi,
  mapDoubtDtoToTicket,
  mapRoomDtoToSession,
  postDoubtMessageApi,
  postRoomMessageApi,
  requestJoinRoomApi,
  resolveDoubtApi,
  shareRoomInviteApi,
  subscribeDoubtUpdates,
  subscribeRoomUpdates,
  updateRoomVoiceApi,
} from './net/roomSync';
import { RtcRemotePeer, StompWebRtcRoom } from './net/webrtcRoom';
import { signInWithGoogleNative, signOutGoogleNative } from './net/googleAuth';
import {
  cloudPayloadToPlan,
  fetchCloudPreferences,
  planToCloudPayload,
  saveCloudPreferences,
} from './net/prefsSync';
import { registerDevicePushToken, unregisterDevicePushToken } from './net/pushSync';
import {
  deleteExamResultApi,
  fetchCloudStats,
  mergeDailyHistory,
  pushDailyStats,
  pushExamResult,
} from './net/statsSync';
import {
  DirectMessageItem,
  fetchUnreadSummaryApi,
  FriendCallResponseEvent,
  FriendCallRingEvent,
  FriendItem,
  publishFriendCall,
  publishFriendCallRespond,
  subscribeUserSocial,
} from './net/socialNet';
import {
  cancelCheckInAlarm,
  cancelIncomingCallNotification,
  cancelMorningStudyAlarm,
  CheckInAlertMode,
  CheckInSoundId,
  clearStudyTimerNotification,
  consumeBackgroundCheckInState,
  requestWebNotificationPermission,
  scheduleCheckInAlarm,
  scheduleMorningStudyAlarm,
  showLobbyAlertNotification,
  showStudyTimerNotification,
  showWebCheckInNotification,
  skipMorningStudyAlarmToday,
  snoozeMorningStudyAlarm1h,
  startMorningStudyAlarmNow,
  startNativeAlarmAlert,
  stopNativeAlarmSound,
  subscribeDesktopAlarms,
  syncEveningGoalReminder,
  updateDesktopTrayTimer,
} from './net/timerNotification';
import { getCrowdSeatedSeatIds, MAX_LOBBY_CAPACITY } from './world/CrowdManager';
import { getLocalDateIso } from './world/dateUtils';
import { CO_STUDY_AREAS, computeCoStudyChairs, computeRestRoomBeds, createOverflowSeatForZone, OverflowSeatDef, SEATS } from './world/layout';
import type { Client } from '@stomp/stompjs';
import { StudyHubScene, WalkGoalTarget } from './world/StudyHubScene';
import {
  AvatarConfig,
  DEFAULT_AVATAR,
  DoubtTicket,
  formatHms,
  HallSettings,
  RoomGroupSession,
  SeatSpot,
  UserRole,
  ZONE_META,
  ZoneType,
} from './world/types';

const ROOM_ORDER: ZoneType[] = [
  'EXAM_HALL',
  'STUDY_CENTER',
  'DOUBT_CENTER',
  'CO_STUDY',
  'MEETING_ROOM',
  'LOUNGE',
  'REST_ROOM',
  'LECTURER_ROOM',
];

const INITIAL_HALLS: HallSettings[] = [
  {
    id: 'hall-banking',
    name: 'Banking',
    subjectTag: 'Banking',
    createdBy: 'bervic Study Center',
    assignedStudents: 0,
    maxCapacity: 30,
    examMode: false,
    announcement: '',
    allowStudentGroups: true,
    voiceEnabled: true,
  },
  {
    id: 'hall-ssc',
    name: 'SSC',
    subjectTag: 'SSC',
    createdBy: 'bervic Study Center',
    assignedStudents: 0,
    maxCapacity: 30,
    examMode: false,
    announcement: '',
    allowStudentGroups: true,
    voiceEnabled: true,
  },
  {
    id: 'hall-railways',
    name: 'Railways',
    subjectTag: 'Railways',
    createdBy: 'bervic Study Center',
    assignedStudents: 0,
    maxCapacity: 30,
    examMode: false,
    announcement: '',
    allowStudentGroups: true,
    voiceEnabled: true,
  },
  {
    id: 'hall-tnpsc',
    name: 'TNPSC',
    subjectTag: 'TNPSC',
    createdBy: 'bervic Study Center',
    assignedStudents: 0,
    maxCapacity: 30,
    examMode: false,
    announcement: '',
    allowStudentGroups: true,
    voiceEnabled: true,
  },
  {
    id: 'hall-upsc',
    name: 'UPSC',
    subjectTag: 'UPSC',
    createdBy: 'bervic Study Center',
    assignedStudents: 0,
    maxCapacity: 30,
    examMode: false,
    announcement: '',
    allowStudentGroups: true,
    voiceEnabled: true,
  },
];

const INITIAL_ROOM_GROUPS: RoomGroupSession[] = [];
const ENTERED_LOBBY_STORAGE_KEY = 'studyhub_entered_lobby_v1';
const STATS_OWNER_STORAGE_KEY = 'studyhub_stats_owner_v1';
const EMPTY_ZONES: Record<ZoneType, number> = {
  LOBBY: 0,
  EXAM_HALL: 0,
  STUDY_CENTER: 0,
  DOUBT_CENTER: 0,
  CO_STUDY: 0,
  MEETING_ROOM: 0,
  LOUNGE: 0,
  REST_ROOM: 0,
  LECTURER_ROOM: 0,
};
const CHECK_IN_INTERVAL_STORAGE_KEY = 'studyhub_checkin_interval_v1';
const CHECK_IN_ALERT_MODE_STORAGE_KEY = 'studyhub_checkin_alert_mode_v1';
const CHECK_IN_SOUND_STORAGE_KEY = 'studyhub_checkin_sound_v1';
const ALLOWED_CHECK_IN_MINUTES = new Set([0, 1, 5, 10, 15, 30, 60]);
const ALLOWED_ALERT_MODES = new Set<CheckInAlertMode>(['alarm', 'sound', 'vibrate', 'silent']);
const ALLOWED_SOUND_IDS = new Set<CheckInSoundId>([
  'gentle_chime',
  'classic_bell',
  'morning_marimba',
  'focus_pulse',
]);

function AmbientAudioSink({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
      if (stream) {
        void ref.current.play().catch(() => {});
      }
    }
  }, [stream]);
  if (!stream) return null;
  return <audio ref={ref} autoPlay playsInline style={{ display: 'none' }} />;
}

const MAX_BG_CATCHUP_SECONDS = 12 * 3600;
const BG_EXCLUDED_ZONES = new Set<ZoneType>(['REST_ROOM', 'LOUNGE', 'LOBBY', 'LECTURER_ROOM']);

function canRunTimerInBackground(
  zone: ZoneType,
  isSessionActive: boolean,
  activeMeetingId: string | null,
): boolean {
  if (BG_EXCLUDED_ZONES.has(zone)) return false;
  const inMeeting = zone === 'MEETING_ROOM' && activeMeetingId !== null;
  return ZONE_META[zone].isFocus && (isSessionActive || inMeeting);
}

interface SavedDailyTimer {
  date?: string;
  focusSeconds?: number;
  breakSeconds?: number;
  zoneSeconds?: Partial<Record<ZoneType, number>>;
  activeZone?: ZoneType;
  activeMeetingId?: string | null;
  isSessionActive?: boolean;
  bgStartedAt?: number | null;
  bgZone?: ZoneType | null;
}

function loadInitialDailyTimer(): {
  focusSeconds: number;
  breakSeconds: number;
  zoneSeconds: Record<ZoneType, number>;
  caughtUpSeconds: number;
} {
  const empty: Record<ZoneType, number> = {
    LOBBY: 0,
    EXAM_HALL: 0,
    STUDY_CENTER: 0,
    DOUBT_CENTER: 0,
    CO_STUDY: 0,
    MEETING_ROOM: 0,
    LOUNGE: 0,
    REST_ROOM: 0,
    LECTURER_ROOM: 0,
  };
  try {
    const today = getLocalDateIso();
    const raw = window.localStorage.getItem('studyhub_daily_timer_v1');
    if (!raw) {
      return { focusSeconds: 0, breakSeconds: 0, zoneSeconds: empty, caughtUpSeconds: 0 };
    }
    const saved = JSON.parse(raw) as SavedDailyTimer;
    if (saved.date !== today) {
      return { focusSeconds: 0, breakSeconds: 0, zoneSeconds: empty, caughtUpSeconds: 0 };
    }
    let focus = Number(saved.focusSeconds) || 0;
    const brk = Number(saved.breakSeconds) || 0;
    const zones: Record<ZoneType, number> = { ...empty, ...(saved.zoneSeconds ?? {}) };
    let caughtUpSeconds = 0;

    // Catch up elapsed study time if Android/OS closed the WebView while studying in background
    if (
      typeof saved.bgStartedAt === 'number' &&
      saved.bgStartedAt > 0 &&
      saved.bgZone &&
      canRunTimerInBackground(saved.bgZone, true, saved.activeMeetingId ?? null)
    ) {
      const rawElapsed = Math.round((Date.now() - saved.bgStartedAt) / 1000);
      if (rawElapsed > 0) {
        caughtUpSeconds = Math.min(MAX_BG_CATCHUP_SECONDS, rawElapsed);
        focus += caughtUpSeconds;
        zones[saved.bgZone] = (zones[saved.bgZone] ?? 0) + caughtUpSeconds;
      }
    }
    return { focusSeconds: focus, breakSeconds: brk, zoneSeconds: zones, caughtUpSeconds };
  } catch {
    return { focusSeconds: 0, breakSeconds: 0, zoneSeconds: empty, caughtUpSeconds: 0 };
  }
}

export default function App() {
  const initialTimerRef = useRef<ReturnType<typeof loadInitialDailyTimer> | null>(null);
  if (initialTimerRef.current === null) {
    initialTimerRef.current = loadInitialDailyTimer();
  }
  const bgTrackingRef = useRef<{ startedAt: number; date: string; zone: ZoneType } | null>(null);
  const joystickRef = useRef({ x: 0, y: 0 });
  const [zone, setZone] = useState<ZoneType>('LOBBY');
  const [nearSeat, setNearSeat] = useState<SeatSpot | null>(null);
  const [seatedSpot, setSeatedSpot] = useState<SeatSpot | null>(null);
  const [overflowSeats, setOverflowSeats] = useState<OverflowSeatDef[]>([]);
  const [idleInRoomSeconds, setIdleInRoomSeconds] = useState(0);
  const [seatNotice, setSeatNotice] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setSeatNotice(msg);
    window.setTimeout(() => {
      setSeatNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);
  const [walkGoal, setWalkGoal] = useState<WalkGoalTarget | null>(null);

  const [isSessionActive, setIsSessionActive] = useState(false);
  const [isAppVisible, setIsAppVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden',
  );
  const [focusSeconds, setFocusSeconds] = useState(() => initialTimerRef.current?.focusSeconds ?? 0);
  const [breakSeconds, setBreakSeconds] = useState(() => initialTimerRef.current?.breakSeconds ?? 0);
  const [zoneSeconds, setZoneSeconds] = useState<Record<ZoneType, number>>(
    () => initialTimerRef.current?.zoneSeconds ?? { ...EMPTY_ZONES },
  );

  const [showJoystick, setShowJoystick] = useState(true);
  const [role, setRole] = useState<UserRole>(() => loadSavedAuthSession()?.user.role ?? 'STUDENT');
  const [halls, setHalls] = useState<HallSettings[]>(() => {
    try {
      const raw = window.localStorage.getItem('studyhub_lobbies_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as HallSettings[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Ensure all 5 default public lobbies exist alongside any custom user lobbies
          const existingIds = new Set(parsed.map((h) => h.id));
          const existingNames = new Set(parsed.map((h) => h.name.trim().toLowerCase()));
          const missing = INITIAL_HALLS.filter(
            (def) => !existingIds.has(def.id) && !existingNames.has(def.name.trim().toLowerCase()),
          );
          return [...parsed, ...missing];
        }
      }
    } catch {
      // Fallback to initial lobbies
    }
    return INITIAL_HALLS;
  });
  const [activeHallId, setActiveHallId] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem('studyhub_active_lobby_v1');
      if (saved) return saved;
    } catch {
      // Ignore
    }
    return INITIAL_HALLS[0].id;
  });
  const [unlockedInviteCodes, setUnlockedInviteCodes] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('studyhub_unlocked_lobbies_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore
    }
    return [];
  });
  const activeHall = halls.find((h) => h.id === activeHallId) ?? halls[0] ?? INITIAL_HALLS[0];

  useEffect(() => {
    try {
      window.localStorage.setItem('studyhub_lobbies_v1', JSON.stringify(halls));
    } catch {
      // Ignore
    }
  }, [halls]);

  useEffect(() => {
    activeHallIdRef.current = activeHallId;
    try {
      window.localStorage.setItem('studyhub_active_lobby_v1', activeHallId);
    } catch {
      // Ignore
    }
  }, [activeHallId]);

  useEffect(() => {
    try {
      window.localStorage.setItem('studyhub_unlocked_lobbies_v1', JSON.stringify(unlockedInviteCodes));
    } catch {
      // Ignore
    }
  }, [unlockedInviteCodes]);
  const [crowdPeers, setCrowdPeers] = useState(0); // Real multiplayer only (no fake system avatars)
  const [avatarConfig, setAvatarConfig] = useState<AvatarConfig>(() => {
    try {
      const saved = window.localStorage.getItem('studyhub_avatar_v3');
      if (saved) {
        return { ...DEFAULT_AVATAR, ...JSON.parse(saved) };
      }
    } catch {
      // Ignore invalid saved avatar payload
    }
    return DEFAULT_AVATAR;
  });
  const [modal, setModal] = useState<
    'doubt' | 'meeting-board' | 'costudy-board' | 'meeting-access' | 'costudy-access' | 'stats' | 'avatar' | 'lecturer' | 'lobbies' | 'checkin' | 'plan' | 'friends' | null
  >(null);
  const [socialUnreadMessages, setSocialUnreadMessages] = useState(0);
  const [socialPendingRequests, setSocialPendingRequests] = useState(0);
  const [socialRefreshTick, setSocialRefreshTick] = useState(0);
  const [latestIncomingMsg, setLatestIncomingMsg] = useState<DirectMessageItem | null>(null);
  const [incomingCall, setIncomingCall] = useState<FriendCallRingEvent | null>(null);
  const [morningAlarmPrompt, setMorningAlarmPrompt] = useState<{ title: string; body: string } | null>(null);
  const [outgoingCall, setOutgoingCall] = useState<{ callId: string; targetUserId: string; friendName: string } | null>(null);
  const outgoingCallTimeoutRef = useRef<number | null>(null);
  const incomingCallTimeoutRef = useRef<number | null>(null);
  const incomingCallRef = useRef<FriendCallRingEvent | null>(null);
  const outgoingCallRef = useRef<{ callId: string; targetUserId: string; friendName: string } | null>(null);
  const todayDateRef = useRef<string>(getLocalDateIso());
  useEffect(() => {
    incomingCallRef.current = incomingCall;
  }, [incomingCall]);
  useEffect(() => {
    outgoingCallRef.current = outgoingCall;
  }, [outgoingCall]);
  const modalRef = useRef(modal);
  useEffect(() => {
    modalRef.current = modal;
  }, [modal]);
  const [navMenu, setNavMenu] = useState<'rooms' | 'tools' | 'profile' | null>(null);
  const [checkInMinutes, setCheckInMinutes] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem(CHECK_IN_INTERVAL_STORAGE_KEY);
      if (raw !== null) {
        const parsed = Number(raw);
        if (ALLOWED_CHECK_IN_MINUTES.has(parsed)) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_CHECK_IN_MINUTES;
  });
  const [checkInAlertMode, setCheckInAlertMode] = useState<CheckInAlertMode>(() => {
    try {
      const raw = window.localStorage.getItem(CHECK_IN_ALERT_MODE_STORAGE_KEY) as CheckInAlertMode | null;
      if (raw && ALLOWED_ALERT_MODES.has(raw)) return raw;
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_ALERT_MODE;
  });
  const [checkInSoundId, setCheckInSoundId] = useState<CheckInSoundId>(() => {
    try {
      const raw = window.localStorage.getItem(CHECK_IN_SOUND_STORAGE_KEY) as CheckInSoundId | null;
      if (raw && ALLOWED_SOUND_IDS.has(raw)) return raw;
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_SOUND_ID;
  });
  const [checkInPromptOpen, setCheckInPromptOpen] = useState(false);
  const [checkInSecondsLeft, setCheckInSecondsLeft] = useState(DEFAULT_CHECK_IN_MINUTES * 60);
  const [checkInRespondSeconds, setCheckInRespondSeconds] = useState(CHECK_IN_RESPONSE_SECONDS);
  const [awayPausedZone, setAwayPausedZone] = useState<ZoneType | null>(null);
  const [examResults, setExamResults] = useState<ExamResultRecord[]>(() => loadExamResults());
  const [examPromptDuration, setExamPromptDuration] = useState<number | null>(null);
  const [editingExam, setEditingExam] = useState<ExamResultRecord | null>(null);
  const [dailyPlan, setDailyPlan] = useState<DailyStudyPlan | null>(() => loadDailyPlan());
  const [planDoneToday, setPlanDoneToday] = useState<boolean>(() => Boolean(loadDailyPlan()));
  const [prefsHydrated, setPrefsHydrated] = useState<boolean>(() => {
    const saved = loadSavedAuthSession();
    return !saved || saved.user.email.endsWith('@studyhub.local');
  });
  const prevZoneRef = useRef<ZoneType>(zone);
  const examSeatedAtRef = useRef<number | null>(null);
  const examSeatedSecondsRef = useRef<number>(0);
  const checkInDueAtRef = useRef<number>(Date.now() + DEFAULT_CHECK_IN_MINUTES * 60 * 1000);
  const checkInResponseDueAtRef = useRef<number>(Date.now() + CHECK_IN_RESPONSE_SECONDS * 1000);
  const checkInMinutesRef = useRef(checkInMinutes);
  const checkInAlertModeRef = useRef<CheckInAlertMode>(checkInAlertMode);
  const checkInSoundIdRef = useRef<CheckInSoundId>(checkInSoundId);
  const activeMeetingIdRef = useRef<string | null>(null);
  const checkInPromptOpenRef = useRef(false);
  const awayPausedZoneRef = useRef<ZoneType | null>(null);

  useEffect(() => {
    checkInMinutesRef.current = checkInMinutes;
    try {
      window.localStorage.setItem(CHECK_IN_INTERVAL_STORAGE_KEY, String(checkInMinutes));
    } catch {
      // Ignore storage quota errors
    }
  }, [checkInMinutes]);

  useEffect(() => {
    checkInAlertModeRef.current = checkInAlertMode;
    try {
      window.localStorage.setItem(CHECK_IN_ALERT_MODE_STORAGE_KEY, checkInAlertMode);
    } catch {
      // Ignore storage quota errors
    }
  }, [checkInAlertMode]);

  useEffect(() => {
    checkInSoundIdRef.current = checkInSoundId;
    try {
      window.localStorage.setItem(CHECK_IN_SOUND_STORAGE_KEY, checkInSoundId);
    } catch {
      // Ignore storage quota errors
    }
  }, [checkInSoundId]);

  useEffect(() => {
    checkInPromptOpenRef.current = checkInPromptOpen;
  }, [checkInPromptOpen]);

  useEffect(() => {
    awayPausedZoneRef.current = awayPausedZone;
  }, [awayPausedZone]);

  useEffect(() => {
    try {
      window.localStorage.setItem('studyhub_avatar_v3', JSON.stringify(avatarConfig));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [avatarConfig]);
  const [helperPoints, setHelperPoints] = useState(0);
  const [backendUp, setBackendUp] = useState<boolean | null>(null);
  const [stompStatus, setStompStatus] = useState<'connecting' | 'live' | 'offline'>('offline');
  const [authSession, setAuthSession] = useState<AuthSession | null>(() => loadSavedAuthSession());
  const [enteredLobby, setEnteredLobby] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(ENTERED_LOBBY_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      if (enteredLobby) {
        window.localStorage.setItem(ENTERED_LOBBY_STORAGE_KEY, '1');
      } else {
        window.localStorage.removeItem(ENTERED_LOBBY_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [enteredLobby]);
  const [livePeers, setLivePeers] = useState<LivePeerState[]>([]);
  const [activeLobbyAlert, setActiveLobbyAlert] = useState<LobbyAlertEvent | null>(null);
  const [invitedToLecturerRoom, setInvitedToLecturerRoom] = useState(false);
  const [showLecturerPrompt, setShowLecturerPrompt] = useState(false);
  const [lecturerPromptNote, setLecturerPromptNote] = useState('');
  const [speakRequestPending, setSpeakRequestPending] = useState(false);
  const [pendingLobbyInvites, setPendingLobbyInvites] = useState<LobbyInvitationDto[]>([]);
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [deleteAccountBusy, setDeleteAccountBusy] = useState(false);
  const occupiedSeatIdsRef = useRef<Set<string>>(new Set());
  const activeHallIdRef = useRef<string>(activeHallId);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const stompClientRef = useRef<Client | null>(null);
  const livePeersMapRef = useRef<Map<string, LivePeerState>>(new Map());
  const avatarConfigRef = useRef<AvatarConfig>(avatarConfig);
  const [tickets, setTickets] = useState<DoubtTicket[]>([]);
  const [roomGroups, setRoomGroups] = useState<RoomGroupSession[]>(INITIAL_ROOM_GROUPS);
  const [activeMeetingId, setActiveMeetingId] = useState<string | null>(null);
  const [dismissedJoinReqKeys, setDismissedJoinReqKeys] = useState<Set<string>>(() => new Set());
  const [decidingJoinReqKey, setDecidingJoinReqKey] = useState<string | null>(null);
  const seenJoinReqKeysRef = useRef<Set<string>>(new Set());
  const [activeFriendCallRoom, setActiveFriendCallRoom] = useState<{
    callId?: string;
    targetUserId?: string;
    roomKey: string;
    label: string;
  } | null>(null);
  const activeFriendCallRoomRef = useRef(activeFriendCallRoom);
  useEffect(() => {
    activeFriendCallRoomRef.current = activeFriendCallRoom;
  }, [activeFriendCallRoom]);
  const [ambientMicOn, setAmbientMicOn] = useState(false);
  const [ambientVoicePeers, setAmbientVoicePeers] = useState<RtcRemotePeer[]>([]);
  const [ambientVoiceError, setAmbientVoiceError] = useState<string | null>(null);
  const ambientMicStreamRef = useRef<MediaStream | null>(null);
  const ambientRtcRef = useRef<StompWebRtcRoom | null>(null);
  const authSessionRef = useRef<AuthSession | null>(authSession);
  useEffect(() => {
    authSessionRef.current = authSession;
  }, [authSession]);
  const enteredLobbyRef = useRef(enteredLobby);
  enteredLobbyRef.current = enteredLobby;

  const lobbyLivePeers = useMemo(
    () => livePeers.filter((p) => !p.hallId || p.hallId === activeHall.id),
    [livePeers, activeHall.id],
  );
  const lastMoveRef = useRef<{
    x: number;
    z: number;
    yaw: number;
    zone: ZoneType;
    seatId: string | null;
    state: 'IDLE' | 'WALK' | 'SIT';
  } | null>(null);

  useEffect(() => {
    activeMeetingIdRef.current = activeMeetingId;
  }, [activeMeetingId]);

  useEffect(() => {
    avatarConfigRef.current = avatarConfig;
    if (authSession?.accessToken) {
      const t = window.setTimeout(() => {
        saveAvatarApi(authSession.accessToken, avatarConfig).catch(() => {});
      }, 400);
      return () => window.clearTimeout(t);
    }
  }, [avatarConfig, authSession?.accessToken]);

  const connectWithSession = useCallback(
    async (session: AuthSession, isCancelled: () => boolean): Promise<Client | null> => {
      setAuthSession(session);
      setRole(session.user.role ?? 'STUDENT');
      setBackendUp(true);
      setAuthError(null);
      if (session.user.email.endsWith('@studyhub.local')) {
        setPrefsHydrated(true);
      } else {
        setPrefsHydrated(false);
      }
      if (session.user.displayName && !session.user.email.endsWith('@studyhub.local')) {
        setAvatarConfig((prev) =>
          prev.displayName === session.user.displayName
            ? prev
            : { ...prev, displayName: session.user.displayName },
        );
      }

      try {
        const remoteHalls = await fetchActiveHalls(session.accessToken);
        if (!isCancelled() && remoteHalls.length > 0) {
          const isStaffSession = session.user.role === 'STAFF';
          const sessionName = (session.user.displayName || '').trim().toLowerCase();
          const ownedRemote = remoteHalls.find((h) => {
            const isUuidCreator = /^[0-9a-f-]{36}$/i.test(h.createdBy);
            if (isUuidCreator) return Boolean(session.user.id && h.createdBy === session.user.id);
            return Boolean(
              (session.user.id && h.createdBy === session.user.id) ||
                (sessionName && h.createdBy.trim().toLowerCase() === sessionName),
            );
          });
          setHalls((prev) => {
            const remoteIds = new Set(remoteHalls.map((h) => h.id));
            const remoteNames = new Set(remoteHalls.map((h) => h.name.trim().toLowerCase()));
            const localCustom = prev.filter((h) => !remoteIds.has(h.id) && h.id.startsWith('lobby-'));
            const defaultPublic = INITIAL_HALLS.filter(
              (def) => !remoteIds.has(def.id) && !remoteNames.has(def.name.trim().toLowerCase()),
            );
            return [...localCustom, ...remoteHalls, ...defaultPublic];
          });
          setActiveHallId((prevId) => {
            if (isStaffSession) {
              if (ownedRemote) return ownedRemote.id;
              if (prevId && prevId.startsWith('lobby-')) return prevId;
              return prevId;
            }
            if (prevId && remoteHalls.some((h) => h.id === prevId)) return prevId;
            if (prevId && (prevId.startsWith('lobby-') || INITIAL_HALLS.some((d) => d.id === prevId))) {
              return prevId;
            }
            return remoteHalls[0].id;
          });
        }
      } catch {
        // Keep initial local classrooms if DB has none yet
      }

      // Sync daily study stats & exam scores from the user's cloud account (persists across APK reinstalls & devices!)
      if (!isCancelled() && !session.user.email.endsWith('@studyhub.local')) {
        try {
          const cloud = await fetchCloudStats(session.accessToken);
          if (!isCancelled()) {
            const today = getLocalDateIso();
            const prevOwner = window.localStorage.getItem(STATS_OWNER_STORAGE_KEY);
            const sameOwner = prevOwner === session.user.id;
            const cloudToday = cloud.daily.find((d) => d.date === today);

            if (sameOwner) {
              const mergedDaily = mergeDailyHistory(loadDailyHistory(), cloud.daily);
              replaceDailyHistory(mergedDaily);
              const snap = timerSnapshotRef.current;
              const nextFocus = Math.max(snap.focusSeconds, cloudToday?.focusSeconds ?? 0);
              const nextBreak = Math.max(snap.breakSeconds, cloudToday?.breakSeconds ?? 0);
              const nextZones: Record<ZoneType, number> = { ...snap.zoneSeconds };
              if (cloudToday?.zoneSeconds) {
                (Object.keys(EMPTY_ZONES) as ZoneType[]).forEach((z) => {
                  nextZones[z] = Math.max(nextZones[z] ?? 0, cloudToday.zoneSeconds?.[z] ?? 0);
                });
              }
              setFocusSeconds(nextFocus);
              setBreakSeconds(nextBreak);
              setZoneSeconds(nextZones);

              // Merge exam results by id & push any offline-only local exams to cloud
              const localExams = loadExamResults();
              const cloudIds = new Set(cloud.exams.map((e) => e.id));
              const mergedExams = [...cloud.exams, ...localExams.filter((e) => !cloudIds.has(e.id))].sort(
                (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
              );
              replaceExamResults(mergedExams);
              setExamResults(mergedExams);
              localExams
                .filter((e) => !cloudIds.has(e.id))
                .forEach((e) => pushExamResult(session.accessToken, e).catch(() => {}));

              if (
                nextFocus > (cloudToday?.focusSeconds ?? 0) ||
                nextBreak > (cloudToday?.breakSeconds ?? 0)
              ) {
                pushDailyStats(session.accessToken, {
                  date: today,
                  focusSeconds: nextFocus,
                  breakSeconds: nextBreak,
                  zoneSeconds: nextZones,
                }).catch(() => {});
              }
            } else {
              // Fresh APK install or switched account -> load strictly this account's cloud stats!
              const nextDaily = cloud.daily.map((d) => ({
                date: d.date,
                focusSeconds: d.focusSeconds || 0,
                breakSeconds: d.breakSeconds || 0,
              }));
              replaceDailyHistory(nextDaily);
              const nextFocus = cloudToday?.focusSeconds ?? 0;
              const nextBreak = cloudToday?.breakSeconds ?? 0;
              const nextZones: Record<ZoneType, number> = {
                ...EMPTY_ZONES,
                ...(cloudToday?.zoneSeconds ?? {}),
              };
              setFocusSeconds(nextFocus);
              setBreakSeconds(nextBreak);
              setZoneSeconds(nextZones);
              replaceExamResults(cloud.exams);
              setExamResults(cloud.exams);
              window.localStorage.setItem(STATS_OWNER_STORAGE_KEY, session.user.id);
            }
          }
        } catch {
          // Offline or backend upgrading — keep local cache intact
        }

        // Sync alarm preferences & daily study plan from PostgreSQL (survives uninstall & device switch!)
        try {
          const prefs = await fetchCloudPreferences(session.accessToken);
          if (!isCancelled()) {
            if (typeof prefs.checkInMinutes === 'number' && ALLOWED_CHECK_IN_MINUTES.has(prefs.checkInMinutes)) {
              setCheckInMinutes(prefs.checkInMinutes);
            }
            if (prefs.checkInAlertMode && ALLOWED_ALERT_MODES.has(prefs.checkInAlertMode)) {
              setCheckInAlertMode(prefs.checkInAlertMode);
            }
            if (prefs.checkInSoundId && ALLOWED_SOUND_IDS.has(prefs.checkInSoundId)) {
              setCheckInSoundId(prefs.checkInSoundId);
            }
            const cloudPlan = cloudPayloadToPlan(prefs);
            if (cloudPlan) {
              try {
                window.localStorage.setItem('studyhub_daily_plan_v1', JSON.stringify(cloudPlan));
              } catch {
                // Ignore storage errors
              }
              setDailyPlan(cloudPlan);
              setPlanDoneToday(true);
            }
          }
        } catch {
          // Keep local alarm & plan settings if offline
        } finally {
          if (!isCancelled()) setPrefsHydrated(true);
        }
      }

      if (isCancelled()) return null;
      const client = connectStudyHubStomp(session.accessToken, session.user.id, {
        onStatus: (status) => {
          if (!isCancelled()) setStompStatus(status);
        },
        onPeerMove: (peer) => {
          if (isCancelled()) return;
          livePeersMapRef.current.set(peer.userId, peer);
          setLivePeers(Array.from(livePeersMapRef.current.values()));
        },
        onHallEvent: (dto) => {
          if (isCancelled()) return;
          setHalls((prev) => {
            if (dto.status === 'ARCHIVED') {
              return prev.filter((h) => h.id !== dto.id);
            }
            const mapped = dtoToHallSettings(dto);
            const idx = prev.findIndex((h) => h.id === mapped.id);
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = {
                ...mapped,
                inviteCode: mapped.inviteCode ?? prev[idx].inviteCode,
              };
              return copy;
            }
            return [...prev, mapped];
          });
        },
      });
      stompClientRef.current = client;
      return client;
    },
    [],
  );

  const isHallOwnedByMe = useCallback(
    (h: HallSettings | undefined) => {
      if (!h) return false;
      const uid = authSession?.user.id ?? '';
      if (/^[0-9a-f-]{36}$/i.test(h.id) || /^[0-9a-f-]{36}$/i.test(h.createdBy)) {
        return Boolean(uid && h.createdBy === uid);
      }
      const uname = (avatarConfig.displayName || authSession?.user.displayName || '').trim().toLowerCase();
      return Boolean(
        (uid && h.createdBy === uid) ||
          (uname && h.createdBy.trim().toLowerCase() === uname),
      );
    },
    [authSession?.user.id, authSession?.user.displayName, avatarConfig.displayName],
  );

  // Auto-open shared private lobby when visiting ?lobby=INVITE_CODE or /join/INVITE_CODE
  useEffect(() => {
    try {
      const pathMatch = window.location.pathname.match(/\/join\/([A-Za-z0-9_-]+)/i);
      const params = new URLSearchParams(window.location.search);
      const rawCode = pathMatch?.[1] ?? params.get('lobby') ?? params.get('invite');
      if (!rawCode) return;
      const upper = extractInviteCodeFromInput(rawCode);
      if (!upper) return;
      setUnlockedInviteCodes((prev) => (prev.includes(upper) ? prev : [...prev, upper]));
      const match = halls.find((h) => h.inviteCode?.toUpperCase() === upper);
      if (match) {
        setActiveHallId(match.id);
      } else if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local') && role !== 'STAFF') {
        joinHallByInviteApi(authSession.accessToken, upper)
          .then((joined) => {
            setHalls((prev) => (prev.some((h) => h.id === joined.id) ? prev : [joined, ...prev]));
            setActiveHallId(joined.id);
            setEnteredLobby(true);
            showToast(`Joined ${joined.name}!`);
          })
          .catch(() => {});
      }
    } catch {
      // Ignore
    }
  }, [halls, authSession?.accessToken, authSession?.user.email, role, showToast]);

  const isActiveHallLecturer = role === 'STAFF' && isHallOwnedByMe(activeHall);

  const lecturerInRoomPeer = useMemo(() => {
    if (isActiveHallLecturer) return null;
    const ownerId = (activeHall.createdBy ?? '').trim();
    const ownerLower = ownerId.toLowerCase();
    return (
      lobbyLivePeers.find((p) => {
        if (p.zone !== 'LECTURER_ROOM') return false;
        const isOwnerMatch =
          Boolean(ownerId) &&
          (p.userId === ownerId || p.displayName.trim().toLowerCase() === ownerLower);
        const isAtLecturerDesk = p.seatId === 'lecturer-desk-1';
        return isOwnerMatch || isAtLecturerDesk;
      }) ?? null
    );
  }, [isActiveHallLecturer, activeHall.createdBy, lobbyLivePeers]);

  const enterLecturerRoomAndSit = useCallback(
    (toastMessage?: string) => {
      setSeatedSpot(null);
      setInvitedToLecturerRoom(true);
      setShowLecturerPrompt(false);
      setSpeakRequestPending(false);
      const guestChairs = SEATS.filter(
        (s) => s.zone === 'LECTURER_ROOM' && s.seatId.startsWith('lecturer-guest-'),
      );
      const openGuest =
        guestChairs.find((s) => !occupiedSeatIdsRef.current.has(s.seatId)) ?? guestChairs[0];
      if (openGuest) {
        setWalkGoal({
          x: openGuest.position[0],
          z: openGuest.position[2],
          token: Date.now(),
          autoSitSeat: openGuest,
        });
        showToast(
          toastMessage ?? 'Walking to Lecturer Room — taking your seat opposite the lecturer!',
        );
      } else {
        const [x, zp] = ZONE_META.LECTURER_ROOM.spawn;
        setWalkGoal({ x, z: zp, token: Date.now() });
        showToast(toastMessage ?? 'Walking to Lecturer Room — ready to speak!');
      }
    },
    [showToast],
  );

  // Strict guard: a Lecturer inside a lobby they didn't create gets returned to Lobby Hub
  useEffect(() => {
    if (enteredLobby && authSession && role === 'STAFF' && activeHall && !isHallOwnedByMe(activeHall)) {
      const myLobby = halls.find((h) => isHallOwnedByMe(h));
      if (myLobby) {
        setActiveHallId(myLobby.id);
      } else {
        setEnteredLobby(false);
      }
    }
  }, [enteredLobby, authSession, role, activeHall, halls, isHallOwnedByMe]);

  // Sync open Co-Study groups, Private Meetings, and Doubt Tickets from backend + STOMP in real time
  useEffect(() => {
    if (!authSession?.accessToken || authSession.user.email.endsWith('@studyhub.local')) return;
    let cancelled = false;
    const myId = authSession.user.id;
    const myName = avatarConfigRef.current.displayName || authSession.user.displayName || 'Study Learner';

    fetchRoomGroupsApi(authSession.accessToken, activeHall.id)
      .then((dtos) => {
        if (cancelled) return;
        setRoomGroups(
          dtos
            .filter((d) => d.status === 'OPEN')
            .map((d) => mapRoomDtoToSession(d, myId, myName)),
        );
      })
      .catch(() => {});

    fetchOpenDoubtsApi(authSession.accessToken)
      .then((dtos) => {
        if (cancelled) return;
        setTickets(dtos.map((d) => mapDoubtDtoToTicket(d, myId)));
      })
      .catch(() => {});

    if (stompStatus !== 'live' || !stompClientRef.current) {
      return () => {
        cancelled = true;
      };
    }

    const unsubRooms = subscribeRoomUpdates(stompClientRef.current, (dto) => {
      if (cancelled) return;
      const curSession = authSessionRef.current;
      const uid = curSession?.user.id ?? myId;
      const uname = avatarConfigRef.current.displayName || curSession?.user.displayName || myName;
      if (dto.status !== 'OPEN') {
        setRoomGroups((prev) => prev.filter((g) => g.id !== dto.id));
        if (activeMeetingIdRef.current === dto.id) {
          setActiveMeetingId(null);
        }
        return;
      }
      const mapped = mapRoomDtoToSession(dto, uid, uname);
      const belongsToHall =
        !dto.hallId ||
        dto.hallId === 'global' ||
        dto.hallId === activeHallIdRef.current ||
        mapped.myStatus !== 'NONE' ||
        (mapped.sharedWith ?? []).some((n) => n.trim().toLowerCase() === uname.trim().toLowerCase());
      if (!belongsToHall) return;
      setRoomGroups((prev) => {
        const idx = prev.findIndex((g) => g.id === mapped.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = mapped;
          return copy;
        }
        return [mapped, ...prev];
      });
    });

    const unsubDoubts = subscribeDoubtUpdates(stompClientRef.current, (dto) => {
      if (cancelled) return;
      const uid = authSessionRef.current?.user.id ?? myId;
      if (dto.status === 'RESOLVED') {
        setTickets((prev) => prev.filter((t) => t.id !== dto.id));
        return;
      }
      const mapped = mapDoubtDtoToTicket(dto, uid);
      setTickets((prev) => {
        const idx = prev.findIndex((t) => t.id === mapped.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = mapped;
          return copy;
        }
        return [...prev, mapped];
      });
    });

    return () => {
      cancelled = true;
      unsubRooms();
      unsubDoubts();
    };
  }, [authSession?.accessToken, authSession?.user.id, authSession?.user.email, authSession?.user.displayName, activeHall.id, stompStatus]);

  // Ambient cross-device WebRTC audio channel for Co-Study groups, Lecturer Room, and Friend Calls
  const myCoStudyGroup = useMemo(
    () =>
      roomGroups.find(
        (g) => g.kind === 'CO_STUDY' && (g.myStatus === 'HOST' || g.myStatus === 'APPROVED'),
      ) ?? null,
    [roomGroups],
  );

  const modalOwnsRtc = modal === 'meeting-board' || modal === 'costudy-board' || modal === 'doubt';
  const ambientVoiceContext = useMemo<{ roomKey: string; label: string } | null>(() => {
    if (!enteredLobby || stompStatus !== 'live' || !authSession?.user.id || modalOwnsRtc) {
      return null;
    }
    if (activeFriendCallRoom) {
      return activeFriendCallRoom;
    }
    if (
      zone === 'LECTURER_ROOM' &&
      (isActiveHallLecturer || invitedToLecturerRoom) &&
      activeHall.voiceEnabled
    ) {
      return {
        roomKey: `lecturer-${activeHall.id}`,
        label: isActiveHallLecturer ? 'Lecturer Room Mic' : 'Speaking with Lecturer',
      };
    }
    if (
      myCoStudyGroup &&
      activeHall.voiceEnabled &&
      !activeHall.examMode
    ) {
      return {
        roomKey: `costudy-${myCoStudyGroup.id}`,
        label: `Co-Study · ${myCoStudyGroup.title}`,
      };
    }
    return null;
  }, [
    enteredLobby,
    stompStatus,
    authSession?.user.id,
    modalOwnsRtc,
    activeFriendCallRoom,
    zone,
    isActiveHallLecturer,
    invitedToLecturerRoom,
    activeHall.voiceEnabled,
    activeHall.id,
    activeHall.examMode,
    myCoStudyGroup,
  ]);

  useEffect(() => {
    const key = ambientVoiceContext?.roomKey;
    if (!key || !stompClientRef.current || !stompClientRef.current.connected || !authSession?.user.id) {
      ambientRtcRef.current?.dispose();
      ambientRtcRef.current = null;
      setAmbientVoicePeers([]);
      if (ambientMicStreamRef.current) {
        ambientMicStreamRef.current.getTracks().forEach((t) => t.stop());
        ambientMicStreamRef.current = null;
        setAmbientMicOn(false);
      }
      return;
    }
    const myName = avatarConfigRef.current.displayName || authSession.user.displayName || 'Learner';
    const room = new StompWebRtcRoom({
      stomp: stompClientRef.current,
      roomKey: key,
      myUserId: authSession.user.id,
      myDisplayName: myName,
      onPeersChange: setAmbientVoicePeers,
    });
    ambientRtcRef.current = room;
    room.start();
    room.setLocalTracks({
      micTrack: ambientMicStreamRef.current?.getAudioTracks()[0] ?? null,
      micOn: Boolean(ambientMicStreamRef.current),
    });
    return () => {
      ambientRtcRef.current = null;
      room.dispose();
    };
  }, [ambientVoiceContext?.roomKey, stompStatus, authSession?.user.id, authSession?.user.displayName, modalOwnsRtc]);

  const toggleAmbientMic = useCallback(async () => {
    setAmbientVoiceError(null);
    if (ambientMicOn) {
      ambientMicStreamRef.current?.getTracks().forEach((t) => t.stop());
      ambientMicStreamRef.current = null;
      setAmbientMicOn(false);
      ambientRtcRef.current?.setLocalTracks({ micTrack: null, micOn: false });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      ambientMicStreamRef.current = stream;
      setAmbientMicOn(true);
      ambientRtcRef.current?.setLocalTracks({
        micTrack: stream.getAudioTracks()[0] ?? null,
        micOn: true,
      });
    } catch {
      setAmbientVoiceError('Microphone access was blocked or unavailable.');
    }
  }, [ambientMicOn]);

  // Subscribe to real-time lobby alerts & lecturer pinpoint call-to-speak notifications
  useEffect(() => {
    if (stompStatus !== 'live' || !stompClientRef.current || !activeHall.id) return;
    return subscribeLobbyAlerts(stompClientRef.current, activeHall.id, (event) => {
      const myId = authSession?.user.id ?? '';
      const myName = (avatarConfigRef.current.displayName || authSession?.user.displayName || '').trim().toLowerCase();
      if (event.senderId === myId) return;

      if (event.type === 'ANNOUNCEMENT') {
        setActiveLobbyAlert(event);
        showLobbyAlertNotification(
          `${activeHall.name} · ${event.senderName}`,
          event.message,
          false,
        );
        return;
      }

      if (event.type === 'CALL_STUDENT') {
        const targetIdMatch = Boolean(event.targetUserId && event.targetUserId === myId);
        const targetNameMatch = Boolean(
          !event.targetUserId &&
            myName &&
            myName !== 'study learner' &&
            event.targetName &&
            event.targetName.trim().toLowerCase() === myName,
        );
        if (targetIdMatch || targetNameMatch) {
          setActiveLobbyAlert(event);
          showLobbyAlertNotification(
            `Lecturer ${event.senderName} is calling you`,
            event.message,
            true,
          );
        }
        return;
      }

      if (event.type === 'SPEAK_REQUEST') {
        const targetIdMatch = Boolean(event.targetUserId && event.targetUserId === myId);
        if (isActiveHallLecturer || targetIdMatch) {
          setActiveLobbyAlert(event);
          showLobbyAlertNotification(
            `${event.senderName} wants to speak`,
            event.message,
            true,
          );
        }
        return;
      }

      if (event.type === 'SPEAK_ACCEPTED') {
        if (event.targetUserId && event.targetUserId === myId) {
          setActiveLobbyAlert(null);
          showLobbyAlertNotification(
            `Lecturer ${event.senderName} accepted your request`,
            event.message,
            true,
          );
          enterLecturerRoomAndSit(
            `Lecturer ${event.senderName} accepted — taking your seat opposite the lecturer!`,
          );
        }
        return;
      }

      if (event.type === 'SPEAK_DECLINED') {
        if (event.targetUserId && event.targetUserId === myId) {
          setSpeakRequestPending(false);
          setActiveLobbyAlert(event);
          showLobbyAlertNotification(
            `Lecturer ${event.senderName} is busy right now`,
            event.message,
            false,
          );
        }
      }
    });
  }, [
    stompStatus,
    activeHall.id,
    activeHall.name,
    authSession?.user.id,
    authSession?.user.displayName,
    isActiveHallLecturer,
    enterLecturerRoomAndSit,
  ]);

  // Record student membership in PostgreSQL whenever they enter or switch room inside a backend lobby
  useEffect(() => {
    if (!enteredLobby || !authSession?.accessToken || authSession.user.email.endsWith('@studyhub.local')) return;
    if (!activeHall.id || !/^[0-9a-f-]{36}$/i.test(activeHall.id)) return;
    recordLobbyJoinApi(authSession.accessToken, activeHall.id, zone);
  }, [enteredLobby, authSession?.accessToken, authSession?.user.email, activeHall.id, zone]);

  // Fetch initial friend request & unread DM counts + pending lecturer lobby invites + register Android FCM push token
  useEffect(() => {
    if (!authSession?.accessToken || authSession.user.email.endsWith('@studyhub.local')) return;
    registerDevicePushToken(authSession.accessToken).catch(() => {});
    fetchUnreadSummaryApi(authSession.accessToken)
      .then((s) => {
        setSocialUnreadMessages(s.unreadMessages || 0);
        setSocialPendingRequests(s.pendingRequests || 0);
      })
      .catch(() => {});
    fetchMyLobbyInvitationsApi(authSession.accessToken)
      .then((list) => setPendingLobbyInvites(list))
      .catch(() => {});
  }, [authSession?.accessToken, authSession?.user.email, socialRefreshTick]);

  // Subscribe to private user STOMP channel for friend requests, DMs & ringing calls
  useEffect(() => {
    if (stompStatus !== 'live' || !stompClientRef.current || !authSession?.user.id) return;
    if (authSession.user.email.endsWith('@studyhub.local')) return;
    const myId = authSession.user.id;
    return subscribeUserSocial(stompClientRef.current, myId, (event) => {
      if (event.type === 'FRIEND_REQUEST') {
        setSocialRefreshTick((t) => t + 1);
        setSocialPendingRequests((c) => c + 1);
        const req = event.payload as { senderName?: string };
        showToast(`${req?.senderName || 'Someone'} sent you a friend request!`);
        showLobbyAlertNotification('New Friend Request', `${req?.senderName || 'A learner'} wants to connect.`, false);
        return;
      }
      if (event.type === 'FRIEND_UPDATED') {
        setSocialRefreshTick((t) => t + 1);
        return;
      }
      if (event.type === 'LOBBY_INVITE') {
        const inv = event.payload as LobbyInvitationDto;
        if (inv && inv.id) {
          setPendingLobbyInvites((prev) =>
            prev.some((x) => x.id === inv.id) ? prev : [inv, ...prev],
          );
          showToast(`${inv.lecturerName} is inviting you to ${inv.hallName}!`);
          showLobbyAlertNotification(
            `${inv.lecturerName} invited you`,
            `Join ${inv.hallName}${inv.message ? ` · ${inv.message}` : ''}`,
            true,
          );
        }
        return;
      }
      if (event.type === 'DIRECT_MESSAGE') {
        const msg = event.payload as DirectMessageItem;
        setLatestIncomingMsg(msg);
        setSocialRefreshTick((t) => t + 1);
        if (msg.senderId !== myId && modalRef.current !== 'friends') {
          setSocialUnreadMessages((c) => c + 1);
          showToast('New message from a friend');
          showLobbyAlertNotification('New Message', msg.body.slice(0, 80), false);
        }
        return;
      }
      if (event.type === 'CALL_RING') {
        const call = event.payload as FriendCallRingEvent;
        if (!call || call.callerId === myId) return;
        const myName = avatarConfigRef.current.displayName || authSessionRef.current?.user.displayName || 'Friend';
        // Busy check: don't clobber an active call or another ringing call
        if (
          activeFriendCallRoomRef.current ||
          outgoingCallRef.current ||
          (incomingCallRef.current && incomingCallRef.current.callId !== call.callId)
        ) {
          publishFriendCallRespond(stompClientRef.current, {
            callId: call.callId,
            targetUserId: call.callerId,
            responderName: myName,
            status: 'DECLINED',
          });
          return;
        }
        incomingCallRef.current = call;
        setIncomingCall(call);
        startNativeAlarmAlert('alarm', 'classic_bell');
        showLobbyAlertNotification(
          `${call.callerName} is calling you!`,
          call.lobbyName ? `Tap to join ${call.lobbyName}` : call.message,
          true,
          undefined,
          true,
        );
        if (incomingCallTimeoutRef.current) window.clearTimeout(incomingCallTimeoutRef.current);
        incomingCallTimeoutRef.current = window.setTimeout(() => {
          incomingCallTimeoutRef.current = null;
          if (incomingCallRef.current?.callId === call.callId) {
            incomingCallRef.current = null;
            stopNativeAlarmSound();
            cancelIncomingCallNotification();
            publishFriendCallRespond(stompClientRef.current, {
              callId: call.callId,
              targetUserId: call.callerId,
              responderName: avatarConfigRef.current.displayName || authSessionRef.current?.user.displayName || 'Friend',
              status: 'MISSED',
            });
            setIncomingCall(null);
          }
        }, 45000);
        return;
      }
      if (event.type === 'CALL_RESPONSE') {
        const resp = event.payload as FriendCallResponseEvent;
        if (resp.status === 'CANCELLED' || resp.status === 'DECLINED' || resp.status === 'MISSED') {
          if (incomingCallRef.current?.callId === resp.callId) {
            incomingCallRef.current = null;
            if (incomingCallTimeoutRef.current) {
              window.clearTimeout(incomingCallTimeoutRef.current);
              incomingCallTimeoutRef.current = null;
            }
            stopNativeAlarmSound();
            cancelIncomingCallNotification();
            setIncomingCall(null);
          }
        }
        if (resp.status === 'CANCELLED') {
          if (activeFriendCallRoomRef.current?.callId === resp.callId) {
            activeFriendCallRoomRef.current = null;
            ambientMicStreamRef.current?.getTracks().forEach((t) => t.stop());
            ambientMicStreamRef.current = null;
            setAmbientMicOn(false);
            showToast(`${resp.responderName} ended the call.`);
            setActiveFriendCallRoom(null);
          }
          return;
        }
        if (outgoingCallRef.current?.callId !== resp.callId) {
          return;
        }
        outgoingCallRef.current = null;
        if (outgoingCallTimeoutRef.current) {
          window.clearTimeout(outgoingCallTimeoutRef.current);
          outgoingCallTimeoutRef.current = null;
        }
        setOutgoingCall(null);
        if (resp.status === 'ACCEPTED') {
          if (
            modalRef.current === 'meeting-board' ||
            modalRef.current === 'costudy-board' ||
            modalRef.current === 'doubt'
          ) {
            setModal(null);
          }
          const nextRoom = {
            callId: resp.callId,
            targetUserId: resp.responderId,
            roomKey: `call-${resp.callId}`,
            label: `Voice Call · ${resp.responderName}`,
          };
          activeFriendCallRoomRef.current = nextRoom;
          setActiveFriendCallRoom(nextRoom);
          showToast(`${resp.responderName} answered — tap Speak to turn on your mic!`);
        } else if (resp.status === 'DECLINED') {
          showToast(`${resp.responderName} declined the call.`);
        } else if (resp.status === 'MISSED') {
          showToast(`${resp.responderName} didn't answer.`);
        }
      }
    });
  }, [stompStatus, authSession?.user.id, authSession?.user.email, showToast]);

  const handleCallFriend = useCallback(
    (friend: FriendItem) => {
      if (!authSession || authSession.user.email.endsWith('@studyhub.local')) {
        showToast('Sign in to call friends.');
        return;
      }
      if (activeFriendCallRoomRef.current) {
        showToast('End your current call first.');
        return;
      }
      if (outgoingCallRef.current) {
        showToast('A call is already ringing.');
        return;
      }
      const callId = `call-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const myName = avatarConfigRef.current.displayName || authSession.user.displayName || 'Friend';
      const sent = publishFriendCall(stompClientRef.current, {
        callId,
        targetUserId: friend.userId,
        callerName: myName,
        lobbyId: activeHall.id,
        lobbyName: activeHall.name,
        message: `Come join me in ${activeHall.name}!`,
      });
      if (!sent) {
        showToast('Connect online to ring your friend.');
        return;
      }
      const nextOut = { callId, targetUserId: friend.userId, friendName: friend.displayName };
      outgoingCallRef.current = nextOut;
      setOutgoingCall(nextOut);
      setModal(null);
      if (outgoingCallTimeoutRef.current) window.clearTimeout(outgoingCallTimeoutRef.current);
      outgoingCallTimeoutRef.current = window.setTimeout(() => {
        outgoingCallTimeoutRef.current = null;
        if (outgoingCallRef.current?.callId === callId) {
          outgoingCallRef.current = null;
          publishFriendCallRespond(stompClientRef.current, {
            callId,
            targetUserId: friend.userId,
            responderName: avatarConfigRef.current.displayName || authSession.user.displayName || 'Caller',
            status: 'CANCELLED',
          });
          setOutgoingCall(null);
          showToast(`${friend.displayName} didn't answer.`);
        }
      }, 45000);
    },
    [authSession, activeHall.id, activeHall.name, showToast],
  );

  const handleCancelOutgoingCall = useCallback(() => {
    const out = outgoingCallRef.current ?? outgoingCall;
    if (!out) return;
    outgoingCallRef.current = null;
    publishFriendCallRespond(stompClientRef.current, {
      callId: out.callId,
      targetUserId: out.targetUserId,
      responderName: avatarConfigRef.current.displayName || authSession?.user.displayName || 'Caller',
      status: 'CANCELLED',
    });
    if (outgoingCallTimeoutRef.current) {
      window.clearTimeout(outgoingCallTimeoutRef.current);
      outgoingCallTimeoutRef.current = null;
    }
    setOutgoingCall(null);
  }, [outgoingCall, authSession?.user.displayName]);

  const handleAnswerIncomingCall = useCallback(() => {
    const inc = incomingCallRef.current ?? incomingCall;
    if (!inc) return;
    stopNativeAlarmSound();
    cancelIncomingCallNotification();
    if (incomingCallTimeoutRef.current) {
      window.clearTimeout(incomingCallTimeoutRef.current);
      incomingCallTimeoutRef.current = null;
    }
    incomingCallRef.current = null;
    const sent = publishFriendCallRespond(stompClientRef.current, {
      callId: inc.callId,
      targetUserId: inc.callerId,
      responderName: avatarConfigRef.current.displayName || authSession?.user.displayName || 'Friend',
      status: 'ACCEPTED',
    });
    setIncomingCall(null);
    if (!sent) {
      showToast('Offline — could not answer call. Please reconnect.');
      return;
    }
    if (
      modalRef.current === 'meeting-board' ||
      modalRef.current === 'costudy-board' ||
      modalRef.current === 'doubt'
    ) {
      setModal(null);
    }
    const lobbyId = inc.lobbyId;
    const callerId = inc.callerId;
    const callerName = inc.callerName;
    const callId = inc.callId;
    const nextRoom = {
      callId,
      targetUserId: callerId,
      roomKey: `call-${callId}`,
      label: `Voice Call · ${callerName}`,
    };
    activeFriendCallRoomRef.current = nextRoom;
    setActiveFriendCallRoom(nextRoom);
    if (lobbyId && role !== 'STAFF') {
      const targetHall = halls.find((h) => h.id === lobbyId);
      if (targetHall) {
        setActiveHallId(targetHall.id);
        setEnteredLobby(true);
      }
    }
    setEnteredLobby(true);
    const [x, zp] = ZONE_META.LOBBY.spawn;
    setWalkGoal({ x, z: zp, token: Date.now() });
    showToast(`Joined ${callerName}!`);
  }, [incomingCall, authSession?.user.displayName, halls, role, showToast]);

  const handleDeclineIncomingCall = useCallback(() => {
    const inc = incomingCallRef.current ?? incomingCall;
    if (!inc) return;
    incomingCallRef.current = null;
    stopNativeAlarmSound();
    cancelIncomingCallNotification();
    if (incomingCallTimeoutRef.current) {
      window.clearTimeout(incomingCallTimeoutRef.current);
      incomingCallTimeoutRef.current = null;
    }
    publishFriendCallRespond(stompClientRef.current, {
      callId: inc.callId,
      targetUserId: inc.callerId,
      responderName: avatarConfigRef.current.displayName || authSession?.user.displayName || 'Friend',
      status: 'DECLINED',
    });
    setIncomingCall(null);
  }, [incomingCall, authSession?.user.displayName]);

  const handleCreateLobby = useCallback(
    async (payload: {
      name: string;
      subjectTag: string;
      maxCapacity: number;
      isPrivate: boolean;
      createAsRole: UserRole;
      lecturerCode?: string;
    }): Promise<{ ok: boolean; lobby?: HallSettings; error?: string }> => {
      const wantLecturer = payload.createAsRole === 'STAFF';
      let currentSession = authSession;

      // Enforce 1 lobby max per lecturer
      if (wantLecturer && halls.some((h) => isHallOwnedByMe(h))) {
        return { ok: false, error: 'Lecturers can only create and manage 1 lobby.' };
      }

      // Upgrade role in backend ONLY when user selects Lecturer during lobby creation
      if (wantLecturer && currentSession?.accessToken && role !== 'STAFF') {
        if (!currentSession.user.email.endsWith('@studyhub.local')) {
          try {
            const upgraded = await updateMyRoleApi(
              currentSession.accessToken,
              'STAFF',
              payload.lecturerCode,
            );
            currentSession = upgraded;
            setAuthSession(upgraded);
            setRole('STAFF');
          } catch (err) {
            return {
              ok: false,
              error: err instanceof Error ? err.message : 'Lecturer verification failed.',
            };
          }
        } else {
          setRole('STAFF');
        }
      }

      const cap = Math.max(2, Math.min(MAX_LOBBY_CAPACITY, payload.maxCapacity));
      const code = payload.isPrivate
        ? `LBY-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
        : undefined;

      // When creating a Lecturer lobby (public OR private!) on a real backend account, persist to PostgreSQL
      if (
        wantLecturer &&
        currentSession?.accessToken &&
        !currentSession.user.email.endsWith('@studyhub.local')
      ) {
        try {
          const createdRemote = await createHallApi(currentSession.accessToken, {
            name: payload.name,
            subjectTag: payload.subjectTag,
            assignedStudents: 1,
            maxCapacity: Math.max(5, cap),
            isPrivate: payload.isPrivate,
          });
          setHalls((prev) =>
            prev.some((h) => h.id === createdRemote.id) ? prev : [createdRemote, ...prev],
          );
          if (createdRemote.inviteCode) {
            const up = createdRemote.inviteCode.toUpperCase();
            setUnlockedInviteCodes((prev) => (prev.includes(up) ? prev : [...prev, up]));
          }
          setActiveHallId(createdRemote.id);
          return { ok: true, lobby: createdRemote };
        } catch (err) {
          if (payload.isPrivate) {
            return {
              ok: false,
              error: err instanceof Error ? err.message : 'Could not create private lobby on server.',
            };
          }
          // Fall back to local lobby creation only for offline public tests
        }
      }

      const newLobby: HallSettings = {
        id: `lobby-${Date.now()}`,
        name: payload.name,
        subjectTag: payload.subjectTag,
        createdBy:
          currentSession?.user.id || avatarConfigRef.current.displayName || 'Study Learner',
        assignedStudents: 1,
        maxCapacity: cap,
        examMode: false,
        announcement: '',
        allowStudentGroups: true,
        voiceEnabled: true,
        isPrivate: payload.isPrivate,
        inviteCode: code,
      };
      setHalls((prev) => [newLobby, ...prev]);
      if (code) {
        setUnlockedInviteCodes((prev) => (prev.includes(code) ? prev : [...prev, code]));
      }
      setActiveHallId(newLobby.id);
      return { ok: true, lobby: newLobby };
    },
    [authSession, halls, isHallOwnedByMe, role],
  );

  const handleJoinLobbyByInvite = useCallback(
    async (rawCode: string): Promise<{ ok: boolean; error?: string }> => {
      if (role === 'STAFF') {
        return { ok: false, error: 'Lecturers can only enter the lobby they created.' };
      }
      const upper = extractInviteCodeFromInput(rawCode);
      if (!upper) {
        return { ok: false, error: 'Enter a valid invite code or paste an invite link.' };
      }
      // First try real PostgreSQL backend (auto-adds student to lecturer's permanent roster!)
      if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
        try {
          const joined = await joinHallByInviteApi(authSession.accessToken, upper);
          setHalls((prev) => {
            const exists = prev.some((h) => h.id === joined.id);
            return exists
              ? prev.map((h) => (h.id === joined.id ? { ...h, ...joined } : h))
              : [joined, ...prev];
          });
          setUnlockedInviteCodes((prev) => (prev.includes(upper) ? prev : [...prev, upper]));
          setActiveHallId(joined.id);
          return { ok: true };
        } catch (err) {
          // Fall through to local match only if it exists locally
          const localMatch = halls.find((h) => h.inviteCode?.toUpperCase() === upper);
          if (!localMatch) {
            return {
              ok: false,
              error: err instanceof Error ? err.message : `No lobby found for code "${upper}".`,
            };
          }
        }
      }
      const match = halls.find((h) => h.inviteCode?.toUpperCase() === upper);
      if (!match) {
        return { ok: false, error: `No lobby found for code "${upper}".` };
      }
      setUnlockedInviteCodes((prev) => (prev.includes(upper) ? prev : [...prev, upper]));
      setActiveHallId(match.id);
      return { ok: true };
    },
    [authSession?.accessToken, authSession?.user.email, halls, role],
  );

  const resetLiveCallState = useCallback(() => {
    if (incomingCallTimeoutRef.current) {
      window.clearTimeout(incomingCallTimeoutRef.current);
      incomingCallTimeoutRef.current = null;
    }
    if (outgoingCallTimeoutRef.current) {
      window.clearTimeout(outgoingCallTimeoutRef.current);
      outgoingCallTimeoutRef.current = null;
    }
    incomingCallRef.current = null;
    outgoingCallRef.current = null;
    activeFriendCallRoomRef.current = null;
    cancelIncomingCallNotification();
    stopNativeAlarmSound();
    ambientMicStreamRef.current?.getTracks().forEach((t) => t.stop());
    ambientMicStreamRef.current = null;
    ambientRtcRef.current?.dispose();
    ambientRtcRef.current = null;
    setAmbientMicOn(false);
    setAmbientVoicePeers([]);
    setActiveFriendCallRoom(null);
    setIncomingCall(null);
    setOutgoingCall(null);
  }, []);

  const handleGoogleSignOut = useCallback(async (opts?: { skipRemote?: boolean }) => {
    const snap = timerSnapshotRef.current;
    if (
      !opts?.skipRemote &&
      authSession?.accessToken &&
      !authSession.user.email.endsWith('@studyhub.local')
    ) {
      unregisterDevicePushToken(authSession.accessToken).catch(() => {});
      try {
        await pushDailyStats(authSession.accessToken, {
          date: getLocalDateIso(),
          focusSeconds: snap.focusSeconds,
          breakSeconds: snap.breakSeconds,
          zoneSeconds: snap.zoneSeconds,
        });
      } catch {
        // Proceed with sign-out even if offline
      }
    }
    bgTrackingRef.current = null;
    clearStudyTimerNotification();
    cancelMorningStudyAlarm();
    cancelCheckInAlarm();
    resetLiveCallState();
    stompClientRef.current?.deactivate();
    stompClientRef.current = null;
    clearAuthSession();
    await signOutGoogleNative();
    setAuthSession(null);
    setRole('STUDENT');
    setEnteredLobby(false);
    setModal(null);
    setNavMenu(null);
    setMorningAlarmPrompt(null);
    setActiveLobbyAlert(null);
    setPendingLobbyInvites([]);
    setInvitedToLecturerRoom(false);
    setShowLecturerPrompt(false);
    setSpeakRequestPending(false);
    setCheckInPromptOpen(false);
    setAwayPausedZone(null);
    setEditingExam(null);
    setExamPromptDuration(null);
    setOverflowSeats([]);
    setFocusSeconds(0);
    setBreakSeconds(0);
    setZoneSeconds({ ...EMPTY_ZONES });
    todayDateRef.current = getLocalDateIso();
    setExamResults([]);
    setDailyPlan(null);
    setPlanDoneToday(false);
    setPrefsHydrated(true);
    setCheckInMinutes(DEFAULT_CHECK_IN_MINUTES);
    setCheckInAlertMode(DEFAULT_ALERT_MODE);
    setCheckInSoundId(DEFAULT_SOUND_ID);
    setAvatarConfig(DEFAULT_AVATAR);
    setUnlockedInviteCodes([]);
    setActiveHallId(INITIAL_HALLS[0].id);
    setIsSessionActive(false);
    setSeatedSpot(null);
    try {
      window.localStorage.removeItem(ENTERED_LOBBY_STORAGE_KEY);
      window.localStorage.removeItem('studyhub_daily_timer_v1');
      window.localStorage.removeItem('studyhub_daily_history_v1');
      window.localStorage.removeItem('studyhub_exam_results_v1');
      window.localStorage.removeItem('studyhub_daily_plan_v1');
      window.localStorage.removeItem(STATS_OWNER_STORAGE_KEY);
      window.localStorage.removeItem('studyhub_avatar_v3');
      window.localStorage.removeItem('studyhub_last_pose_v1');
      window.localStorage.removeItem('studyhub_unlocked_lobbies_v1');
      window.localStorage.removeItem('studyhub_active_lobby_v1');
      window.localStorage.removeItem(CHECK_IN_INTERVAL_STORAGE_KEY);
      window.localStorage.removeItem(CHECK_IN_ALERT_MODE_STORAGE_KEY);
      window.localStorage.removeItem(CHECK_IN_SOUND_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setLivePeers([]);
    livePeersMapRef.current.clear();
    setRoomGroups([]);
    setTickets([]);
    setActiveMeetingId(null);
    setDismissedJoinReqKeys(new Set());
    seenJoinReqKeysRef.current.clear();
    setStompStatus('offline');
    setSocialUnreadMessages(0);
    setSocialPendingRequests(0);
    setLatestIncomingMsg(null);
    setAuthError(null);
  }, [authSession, resetLiveCallState]);

  const handleGoogleSignIn = useCallback(
    async (rememberMe = true) => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        const idToken = await signInWithGoogleNative();
        const session = await loginWithGoogleIdToken(idToken, rememberMe);
        resetLiveCallState();
        stompClientRef.current?.deactivate();
        await connectWithSession(session, () => false);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
        setAuthError(msg);
      } finally {
        setAuthBusy(false);
      }
    },
    [connectWithSession, resetLiveCallState],
  );

  const handlePasswordLogin = useCallback(
    async (identifier: string, password: string, rememberMe: boolean) => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        const session = await loginWithPassword(identifier, password, rememberMe);
        resetLiveCallState();
        stompClientRef.current?.deactivate();
        await connectWithSession(session, () => false);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Log in failed.');
      } finally {
        setAuthBusy(false);
      }
    },
    [connectWithSession, resetLiveCallState],
  );

  const handlePasswordRegister = useCallback(
    async (
      username: string,
      email: string,
      password: string,
      rememberMe: boolean,
    ) => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        const session = await registerWithPassword(
          username,
          email,
          password,
          rememberMe,
        );
        resetLiveCallState();
        stompClientRef.current?.deactivate();
        await connectWithSession(session, () => false);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Sign up failed.');
      } finally {
        setAuthBusy(false);
      }
    },
    [connectWithSession, resetLiveCallState],
  );

  // Connect saved Google session or local dev guest session + STOMP WebSocket broker
  useEffect(() => {
    let cancelled = false;
    let client: Client | null = null;

    const saved = loadSavedAuthSession();
    const sessionPromise = saved
      ? Promise.resolve(saved)
      : loginGuestSession(avatarConfigRef.current.displayName || 'Study Learner', role);

    sessionPromise
      .then(async (session) => {
        if (cancelled) return;
        client = await connectWithSession(session, () => cancelled);
      })
      .catch(() => {
        if (!cancelled) {
          setBackendUp(false);
          setStompStatus('offline');
        }
      });

    // Periodically prune peers that stopped sending heartbeats (> 9s)
    const pruneId = window.setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [id, p] of livePeersMapRef.current.entries()) {
        if (now - p.lastSeenMs > 9000) {
          livePeersMapRef.current.delete(id);
          changed = true;
        }
      }
      if (changed) setLivePeers(Array.from(livePeersMapRef.current.values()));
    }, 3000);

    return () => {
      cancelled = true;
      window.clearInterval(pruneId);
      stompClientRef.current = null;
      client?.deactivate();
    };
  }, []);

  const handlePlayerMove = useCallback(
    (move: {
      x: number;
      z: number;
      yaw: number;
      zone: ZoneType;
      seatId: string | null;
      state: 'IDLE' | 'WALK' | 'SIT';
    }) => {
      lastMoveRef.current = move;
      publishAvatarMove(stompClientRef.current, {
        displayName: avatarConfigRef.current.displayName || 'Study Learner',
        x: move.x,
        y: move.z,
        yaw: move.yaw,
        zone: move.zone,
        seatId: move.seatId,
        state: move.state,
        avatarConfig: avatarConfigRef.current,
        hallId: activeHallIdRef.current,
      });
    },
    [],
  );

  // 4-second presence heartbeat while visible so stationary avatars stay visible without draining battery in background
  useEffect(() => {
    if (!enteredLobby || stompStatus !== 'live' || !isAppVisible) return;
    const id = window.setInterval(() => {
      const m = lastMoveRef.current ?? {
        x: 0,
        z: 10.5,
        yaw: 0,
        zone,
        seatId: seatedSpot?.seatId ?? null,
        state: seatedSpot ? ('SIT' as const) : ('IDLE' as const),
      };
      publishAvatarMove(stompClientRef.current, {
        displayName: avatarConfigRef.current.displayName || 'Study Learner',
        x: m.x,
        y: m.z,
        yaw: m.yaw,
        zone: m.zone,
        seatId: m.seatId,
        state: m.state,
        avatarConfig: avatarConfigRef.current,
        hallId: activeHallIdRef.current,
      });
    }, 4000);
    return () => window.clearInterval(id);
  }, [enteredLobby, stompStatus, zone, seatedSpot]);

  // Persist daily study/break timer & track exact wall-clock background study time (zero background CPU / wake lock!)
  const timerSnapshotRef = useRef({ focusSeconds, breakSeconds, zoneSeconds, zone, isSessionActive });
  useEffect(() => {
    timerSnapshotRef.current = { focusSeconds, breakSeconds, zoneSeconds, zone, isSessionActive };
    try {
      const bg = bgTrackingRef.current;
      window.localStorage.setItem(
        'studyhub_daily_timer_v1',
        JSON.stringify({
          date: getLocalDateIso(),
          focusSeconds,
          breakSeconds,
          zoneSeconds,
          activeZone: zone,
          activeMeetingId: activeMeetingIdRef.current,
          isSessionActive,
          lastSavedAt: Date.now(),
          bgStartedAt: bg?.startedAt ?? null,
          bgZone: bg?.zone ?? null,
        }),
      );
      saveTodayToHistory(focusSeconds, breakSeconds);
    } catch {
      // Ignore storage quota errors
    }
  }, [focusSeconds, breakSeconds, zoneSeconds, zone, isSessionActive]);

  // Periodically sync today's study/break/room stats to the user's cloud account (every 15s while studying)
  useEffect(() => {
    if (!authSession?.accessToken || authSession.user.email.endsWith('@studyhub.local')) return;
    if (focusSeconds === 0 && breakSeconds === 0) return;
    const t = window.setTimeout(() => {
      const s = timerSnapshotRef.current;
      pushDailyStats(authSession.accessToken, {
        date: getLocalDateIso(),
        focusSeconds: s.focusSeconds,
        breakSeconds: s.breakSeconds,
        zoneSeconds: s.zoneSeconds,
      }).catch(() => {});
    }, 15000);
    return () => window.clearTimeout(t);
  }, [authSession?.accessToken, authSession?.user.email, Math.floor(focusSeconds / 15), Math.floor(breakSeconds / 15)]);

  useEffect(() => {
    const enterBackground = () => {
      if (bgTrackingRef.current) return;
      const hiddenAt = Date.now();
      const s = timerSnapshotRef.current;
      const today = getLocalDateIso();
      const keepRunning =
        enteredLobbyRef.current &&
        authSessionRef.current !== null &&
        canRunTimerInBackground(s.zone, s.isSessionActive, activeMeetingIdRef.current);

      setIsAppVisible(false);
      bgTrackingRef.current = keepRunning ? { startedAt: hiddenAt, date: today, zone: s.zone } : null;

      try {
        window.localStorage.setItem(
          'studyhub_daily_timer_v1',
          JSON.stringify({
            date: today,
            focusSeconds: s.focusSeconds,
            breakSeconds: s.breakSeconds,
            zoneSeconds: s.zoneSeconds,
            activeZone: s.zone,
            activeMeetingId: activeMeetingIdRef.current,
            isSessionActive: keepRunning,
            lastSavedAt: hiddenAt,
            bgStartedAt: keepRunning ? hiddenAt : null,
            bgZone: keepRunning ? s.zone : null,
          }),
        );
      } catch {
        // Ignore storage errors
      }
      const curSession = authSessionRef.current;
      if (
        curSession?.accessToken &&
        !curSession.user.email.endsWith('@studyhub.local') &&
        (s.focusSeconds > 0 || s.breakSeconds > 0)
      ) {
        pushDailyStats(curSession.accessToken, {
          date: today,
          focusSeconds: s.focusSeconds,
          breakSeconds: s.breakSeconds,
          zoneSeconds: s.zoneSeconds,
        }).catch(() => {});
      }
      // Pause foreground check-in alarms while studying in another app to save battery & avoid false AFK kicks
      cancelCheckInAlarm();
      stopNativeAlarmSound();
      if (!keepRunning) {
        clearStudyTimerNotification();
      } else {
        const inMeeting = s.zone === 'MEETING_ROOM' && activeMeetingIdRef.current !== null;
        const title = inMeeting
          ? 'bervic Study Center · Meeting'
          : `bervic Study Center · ${ZONE_META[s.zone].shortLabel}`;
        const elapsedSec = inMeeting
          ? s.zoneSeconds.MEETING_ROOM || s.focusSeconds
          : s.focusSeconds;
        showStudyTimerNotification(
          title,
          'Timer running in background · 3D paused',
          elapsedSec,
          () => showToast('Enable notifications in App Info to show the live timer bar.'),
          hiddenAt - elapsedSec * 1000,
        );
      }
    };

    const resumeForeground = () => {
      const bg = bgTrackingRef.current;
      bgTrackingRef.current = null;
      setIsAppVisible(true);
      const now = Date.now();
      const nowDate = getLocalDateIso();
      const s = timerSnapshotRef.current;

      let nextFocus = s.focusSeconds;
      let nextBreak = s.breakSeconds;
      let nextZones = s.zoneSeconds;

      if (nowDate !== todayDateRef.current) {
        todayDateRef.current = nowDate;
        nextFocus = 0;
        nextBreak = 0;
        nextZones = { ...EMPTY_ZONES };
        setFocusSeconds(0);
        setBreakSeconds(0);
        setZoneSeconds(nextZones);
        const nextPlan = loadDailyPlan();
        setDailyPlan(nextPlan);
        setPlanDoneToday(Boolean(nextPlan));
      } else if (bg && bg.date === nowDate && canRunTimerInBackground(bg.zone, true, activeMeetingIdRef.current)) {
        const rawElapsed = Math.round((now - bg.startedAt) / 1000);
        const elapsed = Math.min(MAX_BG_CATCHUP_SECONDS, Math.max(0, rawElapsed));
        if (elapsed > 0) {
          nextFocus = s.focusSeconds + elapsed;
          nextZones = { ...s.zoneSeconds, [bg.zone]: (s.zoneSeconds[bg.zone] ?? 0) + elapsed };
          setFocusSeconds(nextFocus);
          setZoneSeconds(nextZones);
          saveTodayToHistory(nextFocus, nextBreak);
          const curSession = authSessionRef.current;
          if (curSession?.accessToken && !curSession.user.email.endsWith('@studyhub.local')) {
            pushDailyStats(curSession.accessToken, {
              date: nowDate,
              focusSeconds: nextFocus,
              breakSeconds: nextBreak,
              zoneSeconds: nextZones,
            }).catch(() => {});
          }
        }
      }

      try {
        window.localStorage.setItem(
          'studyhub_daily_timer_v1',
          JSON.stringify({
            date: nowDate,
            focusSeconds: nextFocus,
            breakSeconds: nextBreak,
            zoneSeconds: nextZones,
            activeZone: s.zone,
            activeMeetingId: activeMeetingIdRef.current,
            isSessionActive: s.isSessionActive,
            lastSavedAt: now,
            bgStartedAt: null,
            bgZone: null,
          }),
        );
      } catch {
        // Ignore storage errors
      }

      cancelCheckInAlarm();
      if (bg && checkInMinutesRef.current > 0) {
        checkInDueAtRef.current = now + checkInMinutesRef.current * 60 * 1000;
        setCheckInSecondsLeft(checkInMinutesRef.current * 60);
      }
      consumeBackgroundCheckInState().then((bgState) => {
        if (bgState && bg && bgState.markedAwayAt > bg.startedAt) {
          setIsSessionActive(false);
          setSeatedSpot(null);
          setCheckInPromptOpen(false);
          const [lx, lz] = ZONE_META.LOBBY.spawn;
          setWalkGoal({ x: lx, z: lz, token: Date.now() });
          setAwayPausedZone(s.zone);
        }
      });
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        enterBackground();
      } else if (document.visibilityState === 'visible') {
        resumeForeground();
      }
    };
    const onPageHide = () => enterBackground();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  // Automatically pause timer in non-tracking zones (center Lobby, Rest Room, Lecturer Room) or when unseated
  useEffect(() => {
    const canTrackZone = ZONE_META[zone].isFocus || ZONE_META[zone].isBreak || activeMeetingId !== null;
    if (!canTrackZone || (!seatedSpot && activeMeetingId === null)) {
      setIsSessionActive(false);
    }
  }, [zone, seatedSpot, activeMeetingId]);

  useEffect(() => {
    if (!isSessionActive || !isAppVisible) return;
    if (!ZONE_META[zone].isFocus && !ZONE_META[zone].isBreak) return;
    const id = window.setInterval(() => {
      const nowDate = getLocalDateIso();
      if (nowDate !== todayDateRef.current) {
        todayDateRef.current = nowDate;
        setFocusSeconds(0);
        setBreakSeconds(0);
        setZoneSeconds({ ...EMPTY_ZONES });
        const nextPlan = loadDailyPlan();
        setDailyPlan(nextPlan);
        setPlanDoneToday(Boolean(nextPlan));
        return;
      }
      if (ZONE_META[zone].isFocus) {
        setFocusSeconds((s) => s + 1);
      } else if (ZONE_META[zone].isBreak) {
        setBreakSeconds((s) => s + 1);
      }
      setZoneSeconds((prev) => ({ ...prev, [zone]: (prev[zone] ?? 0) + 1 }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isSessionActive, isAppVisible, zone]);

  // Native Android live chronometer notification in the status/notification bar (runs inside SystemUI with ~0% app battery!)
  useEffect(() => {
    const inMeeting = activeMeetingId !== null && zone === 'MEETING_ROOM';
    const bgAllowed = canRunTimerInBackground(zone, isSessionActive, activeMeetingId);
    const canTrack = ZONE_META[zone].isFocus || ZONE_META[zone].isBreak || inMeeting;
    const active =
      enteredLobby &&
      authSession !== null &&
      canTrack &&
      (isAppVisible ? isSessionActive || inMeeting : bgAllowed);
    if (!active) {
      clearStudyTimerNotification();
      return;
    }
    const s = timerSnapshotRef.current;
    const isBreak = !inMeeting && zone === 'LOUNGE';
    const title = inMeeting
      ? 'bervic Study Center · Meeting'
      : `bervic Study Center · ${ZONE_META[zone].shortLabel}`;
    const text = !isAppVisible
      ? 'Timer running in background · 3D paused'
      : inMeeting
        ? 'Meeting timer running'
        : isBreak
          ? 'Break timer running'
          : 'Focus timer running';
    const elapsedSec = inMeeting
      ? s.zoneSeconds.MEETING_ROOM || s.focusSeconds
      : isBreak
        ? s.breakSeconds
        : s.focusSeconds;
    const anchorMs = !isAppVisible && bgTrackingRef.current ? bgTrackingRef.current.startedAt : Date.now();
    showStudyTimerNotification(
      title,
      text,
      elapsedSec,
      () => showToast('Enable notifications in App Info to show the live timer bar.'),
      anchorMs - elapsedSec * 1000,
    );
  }, [enteredLobby, authSession?.user.id, isAppVisible, isSessionActive, zone, activeMeetingId, showToast]);

  // Mirror running timer in the desktop browser tab title & Electron system tray tooltip
  useEffect(() => {
    const inMeeting = activeMeetingId !== null && zone === 'MEETING_ROOM';
    const bgAllowed = canRunTimerInBackground(zone, isSessionActive, activeMeetingId);
    const canTrack = ZONE_META[zone].isFocus || ZONE_META[zone].isBreak || inMeeting;
    const active =
      enteredLobby &&
      authSession !== null &&
      canTrack &&
      (isAppVisible ? isSessionActive || inMeeting : bgAllowed);
    if (!active) {
      const pausedTitle =
        zone === 'REST_ROOM'
          ? 'Paused (Rest Room) · bervic Study Center'
          : !isAppVisible
            ? zone === 'LOUNGE'
              ? 'Paused (Lounge) · bervic Study Center'
              : 'Paused (Minimized) · bervic Study Center'
            : 'bervic Study Center';
      document.title = pausedTitle;
      updateDesktopTrayTimer(pausedTitle, false);
      return;
    }
    const isBreak = !inMeeting && zone === 'LOUNGE';
    const label = inMeeting ? 'Meeting' : ZONE_META[zone].shortLabel;
    if (!isAppVisible) {
      const bgText = `Running in background · ${label} · bervic Study Center`;
      document.title = bgText;
      updateDesktopTrayTimer(bgText, true);
      return;
    }
    const sec = inMeeting
      ? zoneSeconds.MEETING_ROOM || focusSeconds
      : isBreak
        ? breakSeconds
        : focusSeconds;
    const text = `${formatHms(sec)} · ${label} · bervic Study Center`;
    document.title = text;
    updateDesktopTrayTimer(text, true);
  }, [enteredLobby, authSession?.user.id, isAppVisible, isSessionActive, activeMeetingId, zone, focusSeconds, breakSeconds, zoneSeconds.MEETING_ROOM]);

  // Listen for desktop Electron main-process alarm triggers (60s looping WAV + Start / Skip 1 hr / Skip today card)
  useEffect(
    () =>
      subscribeDesktopAlarms((payload) => {
        setMorningAlarmPrompt(payload);
      }),
    [],
  );

  // Configurable AFK / Presence Check-In (NEVER interrupts Exam Hall, Rest Room, or Meetings)
  const isCheckInTracking =
    enteredLobby &&
    authSession !== null &&
    isAppVisible &&
    isSessionActive &&
    isCheckInEligibleZone(zone, activeMeetingId) &&
    checkInMinutes > 0 &&
    !awayPausedZone;

  useEffect(() => {
    if (!isCheckInTracking) {
      setCheckInPromptOpen(false);
      setCheckInSecondsLeft(checkInMinutes * 60);
      stopNativeAlarmSound();
      cancelCheckInAlarm();
      return;
    }
    checkInDueAtRef.current = Date.now() + checkInMinutes * 60 * 1000;
    setCheckInSecondsLeft(checkInMinutes * 60);
    setCheckInPromptOpen(false);
    cancelCheckInAlarm();
  }, [isCheckInTracking, checkInMinutes, zone]);

  useEffect(() => {
    if (!isCheckInTracking || checkInPromptOpen) return;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((checkInDueAtRef.current - Date.now()) / 1000));
      setCheckInSecondsLeft(left);
      if (left <= 0) {
        checkInResponseDueAtRef.current = Date.now() + CHECK_IN_RESPONSE_SECONDS * 1000;
        setCheckInRespondSeconds(CHECK_IN_RESPONSE_SECONDS);
        setCheckInPromptOpen(true);
        startCheckInAlert(checkInAlertModeRef.current, checkInSoundIdRef.current);
        showWebCheckInNotification(ZONE_META[zone].shortLabel, () => {
          setCheckInPromptOpen(false);
          stopNativeAlarmSound();
          checkInDueAtRef.current = Date.now() + checkInMinutesRef.current * 60 * 1000;
          setCheckInSecondsLeft(checkInMinutesRef.current * 60);
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [isCheckInTracking, checkInPromptOpen, zone]);

  const handleConfirmCheckIn = useCallback(() => {
    setCheckInPromptOpen(false);
    stopNativeAlarmSound();
    cancelCheckInAlarm();
    checkInDueAtRef.current = Date.now() + checkInMinutesRef.current * 60 * 1000;
    setCheckInSecondsLeft(checkInMinutesRef.current * 60);
  }, []);

  const handleStepAway = useCallback(
    (autoTriggered: boolean) => {
      const prevZone = zone;
      setCheckInPromptOpen(false);
      stopNativeAlarmSound();
      cancelCheckInAlarm();
      setIsSessionActive(false);
      setSeatedSpot(null);
      setIdleInRoomSeconds(0);
      const [x, zp] = ZONE_META.LOBBY.spawn;
      setWalkGoal({ x, z: zp, token: Date.now() });
      if (autoTriggered) {
        setAwayPausedZone(prevZone);
      } else {
        setSeatNotice('Session paused — stepped away');
        window.setTimeout(() => {
          setSeatNotice((prev) => (prev === 'Session paused — stepped away' ? null : prev));
        }, 3200);
      }
    },
    [zone],
  );

  useEffect(() => {
    if (!checkInPromptOpen || !isCheckInTracking) return;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((checkInResponseDueAtRef.current - Date.now()) / 1000));
      setCheckInRespondSeconds(left);
      if (left <= 0) {
        handleStepAway(true);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [checkInPromptOpen, isCheckInTracking, handleStepAway]);

  const handleSelectCheckInMinutes = useCallback((minutes: number) => {
    setCheckInMinutes(minutes);
    checkInDueAtRef.current = Date.now() + minutes * 60 * 1000;
    setCheckInSecondsLeft(minutes * 60);
    if (minutes <= 0) {
      setCheckInPromptOpen(false);
      stopNativeAlarmSound();
      cancelCheckInAlarm();
    } else {
      requestWebNotificationPermission();
    }
    if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
      saveCloudPreferences(authSession.accessToken, { checkInMinutes: minutes }).catch(() => {});
    }
  }, [authSession?.accessToken, authSession?.user.email]);

  const handleSelectCheckInAlertMode = useCallback((mode: CheckInAlertMode) => {
    setCheckInAlertMode(mode);
    if (mode !== 'silent') {
      requestWebNotificationPermission();
    }
    if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
      saveCloudPreferences(authSession.accessToken, { checkInAlertMode: mode }).catch(() => {});
    }
  }, [authSession?.accessToken, authSession?.user.email]);

  const handleSelectCheckInSound = useCallback((sound: CheckInSoundId) => {
    setCheckInSoundId(sound);
    if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
      saveCloudPreferences(authSession.accessToken, { checkInSoundId: sound }).catch(() => {});
    }
  }, [authSession?.accessToken, authSession?.user.email]);

  // Unified single source of truth for exclusive seat occupancy across crowd bots
  // and live STOMP peers actually seated in chairs.
  const occupiedSeatIds = useMemo(() => {
    const set = getCrowdSeatedSeatIds(crowdPeers);
    for (const p of lobbyLivePeers) {
      if (p.state === 'SIT' && p.seatId) set.add(p.seatId);
    }
    return set;
  }, [crowdPeers, lobbyLivePeers]);

  useEffect(() => {
    occupiedSeatIdsRef.current = occupiedSeatIds;
  }, [occupiedSeatIds]);

  const sitAt = useCallback((seat: SeatSpot) => {
    // Exclusive seating guard: never allow two learners to share one occupied seat!
    if (occupiedSeatIds.has(seat.seatId) && seatedSpot?.seatId !== seat.seatId) {
      showToast(`Seat ${seat.seatId} is already occupied — finding another open seat.`);
      return;
    }
    setIdleInRoomSeconds(0);
    setSeatedSpot(seat);
    setZone(seat.zone);
    if (seat.zone === 'REST_ROOM') {
      setIsSessionActive(false);
      showToast('Resting in Rest Room — timer paused completely');
    } else if (seat.zone === 'LECTURER_ROOM') {
      const isGuestChair = seat.seatId.startsWith('lecturer-guest-');
      if (isGuestChair && (invitedToLecturerRoom || isActiveHallLecturer)) {
        setIsSessionActive(false);
        showToast(
          isActiveHallLecturer
            ? 'Seated in visitor chair'
            : 'Joined Lecturer Room — ready to speak!',
        );
        return;
      }
      if (!isActiveHallLecturer) {
        setSeatedSpot(null);
        setIsSessionActive(false);
        showToast('Lecturers only — only this lobby’s lecturer can sit in the lecturer chair.');
        return;
      }
      setIsSessionActive(false);
      setModal('lecturer');
    } else {
      setIsSessionActive(ZONE_META[seat.zone].isFocus || ZONE_META[seat.zone].isBreak);
    }
    if (seat.zone === 'DOUBT_CENTER') setModal('doubt');
    if (seat.zone === 'MEETING_ROOM') {
      // Lobby lecturer or already-admitted member enters collaboration stage / full meeting directory
      setModal(activeMeetingId ? 'meeting-board' : 'meeting-access');
    }
    if (seat.zone === 'CO_STUDY' && !myCoStudyGroup) setModal('costudy-access');
  }, [activeMeetingId, occupiedSeatIds, seatedSpot?.seatId, showToast, isActiveHallLecturer, invitedToLecturerRoom, myCoStudyGroup]);

  // Finds the first open seat in a zone — or dynamically spawns an N+1th overflow seat if full!
  const findOrCreateSeatInZone = useCallback((z: ZoneType): SeatSpot => {
    const coStudyCandidates: SeatSpot[] = [];
    if (z === 'CO_STUDY') {
      for (const areaId of Object.keys(CO_STUDY_AREAS)) {
        const group = roomGroups.find((g) => g.kind === 'CO_STUDY' && g.areaId === areaId);
        const totalChairs = group ? group.maxMembers : CO_STUDY_AREAS[areaId].kind === 'table' ? 2 : 2;
        for (const ch of computeCoStudyChairs(areaId, totalChairs)) {
          coStudyCandidates.push({ seatId: ch.id, zone: 'CO_STUDY', position: ch.position, yaw: ch.yaw });
        }
      }
    }
    if (z === 'REST_ROOM') {
      const restPeerCount = lobbyLivePeers.filter(
        (p) => p.zone === 'REST_ROOM' || p.seatId?.startsWith('rest-lounger-'),
      ).length;
      const bedSpots = computeRestRoomBeds(restPeerCount + (seatedSpot?.zone === 'REST_ROOM' ? 1 : 0)).map(
        (b) => b.seat,
      );
      const freeBed = bedSpots.find((s) => !occupiedSeatIds.has(s.seatId) || seatedSpot?.seatId === s.seatId);
      if (freeBed) return freeBed;
      const extraBed = computeRestRoomBeds(bedSpots.length);
      return extraBed[extraBed.length - 1].seat;
    }
    const baseSeats = z === 'CO_STUDY' ? coStudyCandidates : SEATS.filter((s) => s.zone === z);
    const existingOverflow = overflowSeats.filter((o) => o.seat.zone === z).map((o) => o.seat);
    const candidates = [...baseSeats, ...existingOverflow];
    const free = candidates.find((s) => !occupiedSeatIds.has(s.seatId) || seatedSpot?.seatId === s.seatId);
    if (free) return free;

    // Room is completely filled -> dynamically create the N+1th seat right inside the room!
    const created = createOverflowSeatForZone(z, existingOverflow.length, candidates.length + 1);
    setOverflowSeats((prev) => [...prev, created]);
    showToast(`${ZONE_META[z].shortLabel} was full — added seat ${created.seat.seatId}!`);
    return created.seat;
  }, [roomGroups, overflowSeats, occupiedSeatIds, seatedSpot?.seatId, seatedSpot?.zone, lobbyLivePeers, showToast]);

  // Reset idle auto-seat timer whenever player manually moves or changes room
  const handleActivity = useCallback(() => {
    setIdleInRoomSeconds((prev) => (prev === 0 ? prev : 0));
  }, []);

  useEffect(() => {
    setIdleInRoomSeconds(0);
  }, [zone, seatedSpot]);

  // Ensure native Android morning wake-up alarm stays synced with saved plan
  useEffect(() => {
    const plan = dailyPlan ?? loadDailyPlan();
    if (!plan) return;
    const mode = plan.wakeMode ?? 'alarm';
    if (mode === 'off') {
      cancelMorningStudyAlarm();
      return;
    }
    const [hStr, mStr] = plan.startTime.split(':');
    const parsedH = Number(hStr);
    const parsedM = Number(mStr);
    const hour = Number.isInteger(parsedH) && parsedH >= 0 && parsedH <= 23 ? parsedH : 6;
    const minute = Number.isInteger(parsedM) && parsedM >= 0 && parsedM <= 59 ? parsedM : 0;
    scheduleMorningStudyAlarm({
      hour,
      minute,
      goalHours: plan.goalHours,
      mode,
      soundId: checkInSoundId,
      enabled: true,
    });
  }, [dailyPlan, checkInSoundId]);

  // Sync dynamic 10 PM pacing reminder (skipping busy blocks) whenever plan or focus progress updates
  useEffect(() => {
    const plan = dailyPlan ?? loadDailyPlan();
    if (!plan || plan.goalHours <= 0 || plan.wakeMode === 'off') {
      syncEveningGoalReminder({ goalHours: 0, focusSeconds: 0, busyBlocksJson: '[]', enabled: false });
      return;
    }
    syncEveningGoalReminder({
      goalHours: plan.goalHours,
      focusSeconds: timerSnapshotRef.current.focusSeconds,
      busyBlocksJson: JSON.stringify(plan.busyBlocks ?? []),
      enabled: true,
    });
  }, [dailyPlan, Math.floor(focusSeconds / 60)]);

  // Track exact time seated inside Exam Hall (accumulates across stand-up / re-sit in same visit)
  useEffect(() => {
    if (!enteredLobby || !authSession) {
      examSeatedAtRef.current = null;
      examSeatedSecondsRef.current = 0;
      return;
    }
    const isSeatedInExam = seatedSpot?.zone === 'EXAM_HALL';
    if (isSeatedInExam && examSeatedAtRef.current === null) {
      examSeatedAtRef.current = Date.now();
    } else if (!isSeatedInExam && examSeatedAtRef.current !== null) {
      examSeatedSecondsRef.current += Math.max(
        0,
        Math.round((Date.now() - examSeatedAtRef.current) / 1000),
      );
      examSeatedAtRef.current = null;
    }
  }, [seatedSpot, enteredLobby, authSession]);

  // Prompt user to log exam name, marks & editable seated time whenever exiting Exam Hall
  useEffect(() => {
    const prev = prevZoneRef.current;
    prevZoneRef.current = zone;
    if (!enteredLobby || !authSession) {
      examSeatedAtRef.current = null;
      examSeatedSecondsRef.current = 0;
      return;
    }
    if (prev === 'LECTURER_ROOM' && zone !== 'LECTURER_ROOM' && invitedToLecturerRoom) {
      setInvitedToLecturerRoom(false);
    }
    if (prev === 'EXAM_HALL' && zone !== 'EXAM_HALL') {
      if (examSeatedAtRef.current !== null) {
        examSeatedSecondsRef.current += Math.max(
          0,
          Math.round((Date.now() - examSeatedAtRef.current) / 1000),
        );
        examSeatedAtRef.current = null;
      }
      const totalSeatedSec = examSeatedSecondsRef.current;
      examSeatedSecondsRef.current = 0;
      setExamPromptDuration(totalSeatedSec);
    }
  }, [zone, enteredLobby, authSession]);

  // Auto-sit after standing idle for 30 seconds inside a study/break room entered manually!
  useEffect(() => {
    const autoSitEligible =
      !seatedSpot &&
      zone !== 'LOBBY' &&
      zone !== 'LECTURER_ROOM' &&
      (zone !== 'MEETING_ROOM' || activeMeetingId !== null);
    if (!autoSitEligible) return;

    const timerId = window.setInterval(() => {
      setIdleInRoomSeconds((prev) => {
        if (prev + 1 >= 10) {
          const targetSeat = findOrCreateSeatInZone(zone);
          setWalkGoal({
            x: targetSeat.position[0],
            z: targetSeat.position[2],
            token: Date.now(),
            autoSitSeat: targetSeat,
          });
          showToast(`Auto-seating in ${targetSeat.seatId}.`);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [seatedSpot, zone, activeMeetingId, findOrCreateSeatInZone, showToast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.code === 'KeyE' &&
        nearSeat &&
        !seatedSpot &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        if (occupiedSeatIds.has(nearSeat.seatId)) {
          showToast(`Chair ${nearSeat.seatId} is occupied — choose an open seat.`);
          return;
        }
        sitAt(nearSeat);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nearSeat, seatedSpot, sitAt, occupiedSeatIds, showToast]);

  const walkToZone = (z: ZoneType) => {
    setSeatedSpot(null);
    setIsSessionActive(false);
    setIdleInRoomSeconds(0);
    if (z === 'LECTURER_ROOM' && !isActiveHallLecturer) {
      showToast('Lecturers only — only this lobby’s lecturer can access this room.');
      return;
    }
    if (z === 'MEETING_ROOM') {
      if (!activeMeetingId && !isActiveHallLecturer) {
        // Outsiders stop right outside the private Meeting Room doorway before prompting Create / Join by Code!
        setWalkGoal({ x: -2.6, z: 11.2, token: Date.now() });
        setModal('meeting-access');
      } else {
        const seat = findOrCreateSeatInZone('MEETING_ROOM');
        setWalkGoal({ x: seat.position[0], z: seat.position[2], token: Date.now(), autoSitSeat: seat });
      }
      return;
    }
    if (z === 'LOBBY') {
      const [x, zp] = ZONE_META.LOBBY.spawn;
      setWalkGoal({ x, z: zp, token: Date.now() });
      return;
    }
    // Selecting ANY room walks straight through the doorway and directly into an open seat (or spawns N+1th seat if full!)
    const targetSeat = findOrCreateSeatInZone(z);
    setWalkGoal({
      x: targetSeat.position[0],
      z: targetSeat.position[2],
      token: Date.now(),
      autoSitSeat: targetSeat,
    });
  };

  const upsertMappedGroup = useCallback((mapped: RoomGroupSession) => {
    setRoomGroups((prev) => {
      const idx = prev.findIndex((g) => g.id === mapped.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = mapped;
        return copy;
      }
      return [mapped, ...prev];
    });
  }, []);

  const handleCreateGroup = async (
    kind: 'MEETING' | 'CO_STUDY',
    title: string,
    maxMembers: number,
    areaId: string,
  ) => {
    if (role !== 'STAFF' && !activeHall.allowStudentGroups) {
      showToast('A Lecturer / Staff member has temporarily paused new student-created groups.');
      return;
    }
    const myName = avatarConfig.displayName || authSession?.user.displayName || 'Study Learner';
    if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
      try {
        const dto = await createRoomGroupApi(authSession.accessToken, {
          kind,
          title,
          areaId,
          maxMembers,
          hallId: activeHall.id,
          officialRoom: role === 'STAFF',
        });
        const mapped = mapRoomDtoToSession(dto, authSession.user.id, myName);
        upsertMappedGroup(mapped);
        if (kind === 'MEETING') {
          setActiveMeetingId(mapped.id);
          const [x, zp] = ZONE_META.MEETING_ROOM.spawn;
          setWalkGoal({ x, z: zp, token: Date.now() });
        }
        return;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not create room on server.');
        return;
      }
    }
    const code = kind === 'MEETING' ? `MTG-${Math.floor(100 + Math.random() * 899)}` : undefined;
    const created: RoomGroupSession = {
      id: `${kind.toLowerCase()}-${Date.now()}`,
      kind,
      title,
      inviteCode: code,
      sharedWith: [],
      hostName: myName,
      isMyGroup: true,
      areaId,
      maxMembers,
      approvedMembers: [myName],
      pendingRequests: [],
      myStatus: 'HOST',
      official: role === 'STAFF',
    };
    setRoomGroups((prev) => [created, ...prev]);
    if (kind === 'MEETING') {
      setActiveMeetingId(created.id);
      const [x, zp] = ZONE_META.MEETING_ROOM.spawn;
      setWalkGoal({ x, z: zp, token: Date.now() });
    }
  };

  const handleSendLobbyAlert = useCallback(
    (hallId: string, message: string) => {
      const senderName = avatarConfigRef.current.displayName || authSession?.user.displayName || 'Lecturer';
      const sent = publishLobbyNotify(stompClientRef.current, hallId, senderName, message);
      if (sent) {
        showToast('Notification sent to students in your lobby');
      } else {
        showToast('Connect online to broadcast live notifications');
      }
    },
    [authSession?.user.displayName, showToast],
  );

  const handleCallStudentToSpeak = useCallback(
    (hallId: string, peer: LivePeerState, message?: string) => {
      const senderName = avatarConfigRef.current.displayName || authSession?.user.displayName || 'Lecturer';
      const sent = publishLobbyCallStudent(stompClientRef.current, hallId, {
        senderName,
        targetUserId: peer.userId,
        targetName: peer.displayName,
        message,
      });
      if (sent) {
        showToast(`Called ${peer.displayName} to the lobby to speak`);
      } else {
        showToast('Connect online to call students');
      }
    },
    [authSession?.user.displayName, showToast],
  );

  const handleCreateHall = (
    name: string,
    subjectTag: string,
    assignedStudents: number,
    maxCapacity: number,
  ) => {
    if (role !== 'STAFF') return;
    if (halls.some((h) => isHallOwnedByMe(h))) {
      showToast('Each lecturer can only create and manage 1 lobby.');
      return;
    }
    const cap = Math.max(5, Math.min(50, maxCapacity));
    const assigned = Math.max(0, Math.min(cap, assignedStudents));
    if (authSession?.accessToken) {
      createHallApi(authSession.accessToken, {
        name,
        subjectTag,
        assignedStudents: assigned,
        maxCapacity: cap,
      })
        .then((created) => {
          setHalls((prev) => (prev.some((h) => h.id === created.id) ? prev : [...prev, created]));
          setActiveHallId(created.id);
        })
        .catch(() => {});
      return;
    }
    const created: HallSettings = {
      id: `hall-${Date.now()}`,
      name,
      subjectTag,
      createdBy: authSession?.user.id || avatarConfig.displayName || 'Faculty Staff',
      assignedStudents: assigned,
      maxCapacity: cap,
      examMode: false,
      announcement: '',
      allowStudentGroups: true,
      voiceEnabled: true,
    };
    setHalls((prev) => [...prev, created]);
    setActiveHallId(created.id);
  };

  const handleArchiveHall = (id: string) => {
    if (role !== 'STAFF') return;
    const target = halls.find((h) => h.id === id);
    if (!target || !isHallOwnedByMe(target)) {
      showToast('You can only delete the lobby you created.');
      return;
    }
    if (authSession?.accessToken && /^[0-9a-f-]{36}$/i.test(id)) {
      archiveHallApi(authSession.accessToken, id).catch(() => {});
    }
    setHalls((prev) => {
      const next = prev.filter((h) => h.id !== id);
      if (activeHallId === id && next.length > 0) setActiveHallId(next[0].id);
      return next;
    });
  };

  const handleUpdateHall = (id: string, patch: Partial<HallSettings>) => {
    const target = halls.find((h) => h.id === id);
    if (role !== 'STAFF' || !target || !isHallOwnedByMe(target)) {
      showToast('You can only edit the lobby you created.');
      return;
    }
    setHalls((prev) => prev.map((h) => (h.id === id ? { ...h, ...patch } : h)));
    if (authSession?.accessToken && /^[0-9a-f-]{36}$/i.test(id)) {
      updateHallApi(authSession.accessToken, id, patch).catch(() => {});
    }
  };

  const handleCreateOfficialRoom = async (
    kind: 'MEETING' | 'CO_STUDY',
    title: string,
    maxMembers: number,
  ) => {
    const myName = avatarConfig.displayName || authSession?.user.displayName || 'Lecturer';
    if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
      try {
        const dto = await createRoomGroupApi(authSession.accessToken, {
          kind,
          title,
          areaId: kind === 'MEETING' ? 'meeting-main' : 'costudy-booth-1',
          maxMembers,
          hallId: activeHall.id,
          officialRoom: true,
        });
        upsertMappedGroup(mapRoomDtoToSession(dto, authSession.user.id, myName));
        return;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not create official room.');
        return;
      }
    }
    const created: RoomGroupSession = {
      id: `staff-${Date.now()}`,
      kind,
      title,
      hostName: `${myName} (Staff)`,
      isMyGroup: true,
      areaId: kind === 'MEETING' ? 'meeting-main' : 'costudy-booth-1',
      maxMembers,
      approvedMembers: [`${myName} (Staff)`],
      pendingRequests: [],
      myStatus: 'HOST',
      official: true,
    };
    setRoomGroups((prev) => [created, ...prev]);
  };

  const handleShareInviteCode = async (groupId: string, recipientName: string) => {
    const myName = avatarConfig.displayName || authSession?.user.displayName || 'Host';
    if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
      try {
        const dto = await shareRoomInviteApi(authSession.accessToken, groupId, recipientName);
        upsertMappedGroup(mapRoomDtoToSession(dto, authSession.user.id, myName));
        showToast(`Shared invite with ${recipientName}`);
        return;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not share invite');
        return;
      }
    }
    setRoomGroups((prev) =>
      prev.map((g) => {
        if (g.id !== groupId) return g;
        const existing = g.sharedWith ?? [];
        if (existing.some((n) => n.toLowerCase() === recipientName.toLowerCase())) {
          return g;
        }
        return { ...g, sharedWith: [...existing, recipientName] };
      }),
    );
  };

  const handleRequestJoinByCode = async (
    codeOrTitle: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const myName = avatarConfig.displayName || authSession?.user.displayName || 'Study Learner';
    if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
      try {
        const dto = await joinRoomByCodeApi(authSession.accessToken, codeOrTitle, activeHall.id);
        upsertMappedGroup(mapRoomDtoToSession(dto, authSession.user.id, myName));
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'No active invite code matched. Ask the host to share their code with you inside the app.',
        };
      }
    }
    const q = codeOrTitle.trim().toLowerCase();
    const target = roomGroups.find(
      (g) => g.kind === 'MEETING' && Boolean(g.inviteCode && g.inviteCode.toLowerCase() === q),
    );
    if (!target) {
      return {
        ok: false,
        error: 'No active invite code matched. Ask the host to share their code with you inside the app.',
      };
    }
    await handleRequestJoin(target.id);
    return { ok: true };
  };

  const handleRequestJoin = async (groupId: string) => {
    const myName = avatarConfig.displayName || authSession?.user.displayName || 'Study Learner';
    if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
      try {
        const dto = await requestJoinRoomApi(authSession.accessToken, groupId);
        upsertMappedGroup(mapRoomDtoToSession(dto, authSession.user.id, myName));
        showToast('Join request sent to host');
        return;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to request join');
        return;
      }
    }
    setRoomGroups((prev) =>
      prev.map((g) => {
        if (g.id !== groupId || g.myStatus === 'PENDING' || g.myStatus === 'APPROVED') {
          return g;
        }
        return {
          ...g,
          myStatus: 'PENDING',
          pendingRequests: [
            ...g.pendingRequests.filter((r) => r.userId !== 'me'),
            { userId: 'me', name: `${myName} (you)`, state: 'PENDING' },
          ],
        };
      }),
    );
  };

  const handleDecideRequest = async (
    groupId: string,
    userId: string,
    approve: boolean,
    extendIfFull: boolean,
  ) => {
    const myName = avatarConfig.displayName || authSession?.user.displayName || 'Study Learner';
    if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
      try {
        const dto = await decideRoomRequestApi(
          authSession.accessToken,
          groupId,
          userId,
          approve,
          extendIfFull,
        );
        upsertMappedGroup(mapRoomDtoToSession(dto, authSession.user.id, myName));
        return;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not update request');
        return;
      }
    }
    setRoomGroups((prev) =>
      prev.map((g) => {
        if (g.id !== groupId) return g;
        const req = g.pendingRequests.find((r) => r.userId === userId);
        const remaining = g.pendingRequests.filter((r) => r.userId !== userId);
        if (!approve || !req) {
          return {
            ...g,
            pendingRequests: remaining,
            myStatus: userId === 'me' ? 'REJECTED' : g.myStatus,
          };
        }
        const nextMax =
          extendIfFull && g.approvedMembers.length >= g.maxMembers
            ? g.approvedMembers.length + 1
            : g.maxMembers;
        return {
          ...g,
          maxMembers: nextMax,
          approvedMembers: [...g.approvedMembers, req.name],
          pendingRequests: remaining,
          myStatus: userId === 'me' ? 'APPROVED' : g.myStatus,
        };
      }),
    );
  };

  const handleExtendCapacity = async (groupId: string, newMax: number) => {
    const myName = avatarConfig.displayName || authSession?.user.displayName || 'Study Learner';
    if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
      try {
        const dto = await extendRoomCapacityApi(authSession.accessToken, groupId, newMax);
        upsertMappedGroup(mapRoomDtoToSession(dto, authSession.user.id, myName));
        return;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not update chair capacity');
        return;
      }
    }
    setRoomGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? { ...g, maxMembers: Math.max(g.approvedMembers.length, Math.min(30, newMax)) }
          : g,
      ),
    );
  };

  const waitingBoothIds = useMemo(
    () => new Set(tickets.filter((t) => t.status === 'WAITING').map((t) => t.boothId)),
    [tickets],
  );
  const handleJoystickChange = useCallback((dx: number, dy: number) => {
    joystickRef.current.x = dx;
    joystickRef.current.y = dy;
  }, []);
  const handleApproachLecturerDoor = useCallback(() => {
    if (isActiveHallLecturer || invitedToLecturerRoom) return;
    if (speakRequestPending) {
      showToast('Waiting for lecturer to accept your request...');
      return;
    }
    setShowLecturerPrompt(true);
  }, [isActiveHallLecturer, invitedToLecturerRoom, speakRequestPending, showToast]);
  const handleLecturerDenied = useCallback(() => {
    showToast('Lecturers only — only this lobby’s lecturer can enter.');
  }, [showToast]);
  const handleApproachMeetingDoor = useCallback(() => {
    setModal('meeting-access');
  }, []);
  const handleStandUp = useCallback(() => {
    setSeatedSpot(null);
    setIsSessionActive(false);
  }, []);
  const meta = ZONE_META[zone];
  const pendingCoStudyCount = roomGroups
    .filter((g) => g.kind === 'CO_STUDY' && g.myStatus === 'HOST')
    .reduce((sum, g) => sum + g.pendingRequests.filter((r) => r.state === 'PENDING').length, 0);

  const renderMorningAlarmPrompt = () => {
    if (!morningAlarmPrompt) return null;
    return (
      <div
        style={{
          position: 'fixed',
          top: 16,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 105,
          width: 'min(380px, 92vw)',
          background: 'linear-gradient(180deg, #FFFDF7 0%, #F7F1E2 100%)',
          border: '1.5px solid rgba(245, 170, 8, 0.65)',
          borderRadius: 20,
          padding: 16,
          boxShadow: '0 16px 40px rgba(30, 33, 31, 0.22)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              background: 'rgba(245,170,8,0.18)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Clock size={18} color="#9C6D00" />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#1E211F' }}>
              {morningAlarmPrompt.title}
            </div>
            <div style={{ fontSize: 11.5, color: '#5F635D', fontWeight: 600 }}>
              {morningAlarmPrompt.body}
            </div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 7 }}>
          <button
            onClick={() => {
              startMorningStudyAlarmNow();
              setMorningAlarmPrompt(null);
            }}
            style={{
              border: 'none',
              borderRadius: 999,
              padding: '8px 10px',
              fontSize: 12,
              fontWeight: 800,
              background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
              color: '#1E211F',
              cursor: 'pointer',
            }}
          >
            Start now
          </button>
          <button
            onClick={() => {
              snoozeMorningStudyAlarm1h();
              setMorningAlarmPrompt(null);
              showToast('Alarm snoozed — will ring again in 1 hour');
            }}
            style={{
              border: '1px solid rgba(59,110,140,0.35)',
              borderRadius: 999,
              padding: '8px 10px',
              fontSize: 12,
              fontWeight: 700,
              background: 'rgba(59,110,140,0.1)',
              color: 'var(--slate)',
              cursor: 'pointer',
            }}
          >
            Skip 1 hr
          </button>
          <button
            onClick={() => {
              skipMorningStudyAlarmToday();
              setMorningAlarmPrompt(null);
              showToast('Morning alarm skipped for today');
            }}
            style={{
              border: '1px solid rgba(44,48,46,0.14)',
              borderRadius: 999,
              padding: '8px 10px',
              fontSize: 12,
              fontWeight: 700,
              background: '#fff',
              color: '#575B54',
              cursor: 'pointer',
            }}
          >
            Skip today
          </button>
        </div>
      </div>
    );
  };

  const hostPendingJoinItems = useMemo(() => {
    const out: Array<{ group: RoomGroupSession; req: RoomGroupSession['pendingRequests'][number]; key: string }> = [];
    for (const g of roomGroups) {
      if (g.myStatus !== 'HOST') continue;
      for (const r of g.pendingRequests) {
        if (r.state === 'PENDING') {
          out.push({ group: g, req: r, key: `${g.id}:${r.userId}` });
        }
      }
    }
    return out;
  }, [roomGroups]);

  useEffect(() => {
    const currentKeys = new Set(hostPendingJoinItems.map((x) => x.key));
    for (const item of hostPendingJoinItems) {
      if (!seenJoinReqKeysRef.current.has(item.key)) {
        seenJoinReqKeysRef.current.add(item.key);
        const kindLabel = item.group.kind === 'CO_STUDY' ? 'Co-Study' : 'Meeting';
        showLobbyAlertNotification(
          `${item.req.name} wants to join`,
          `${kindLabel} · ${item.group.title}`,
          false,
        );
      }
    }
    for (const k of Array.from(seenJoinReqKeysRef.current)) {
      if (!currentKeys.has(k)) {
        seenJoinReqKeysRef.current.delete(k);
      }
    }
  }, [hostPendingJoinItems]);

  const activeHostJoinPrompt = useMemo(() => {
    if (!enteredLobby) return null;
    for (const item of hostPendingJoinItems) {
      if (dismissedJoinReqKeys.has(item.key)) continue;
      if (modal === 'costudy-access' && item.group.kind === 'CO_STUDY') continue;
      if (modal === 'meeting-access' && item.group.kind === 'MEETING') continue;
      return item;
    }
    return null;
  }, [enteredLobby, hostPendingJoinItems, dismissedJoinReqKeys, modal]);

  const renderHostJoinRequestPrompt = () => {
    if (!activeHostJoinPrompt) return null;
    const { group, req, key } = activeHostJoinPrompt;
    const isFull = group.approvedMembers.length >= group.maxMembers;
    const kindLabel = group.kind === 'CO_STUDY' ? 'Co-Study' : 'Private Meeting';
    const busy = decidingJoinReqKey === key;
    const remainingCount = hostPendingJoinItems.filter((x) => !dismissedJoinReqKeys.has(x.key)).length;
    return (
      <div
        role="dialog"
        aria-label="Join request"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 130,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            pointerEvents: 'auto',
            width: 'min(360px, 92vw)',
            background: 'linear-gradient(180deg, #FFFDF7 0%, #F7F1E2 100%)',
            border: '2px solid #F5AA08',
            borderRadius: 22,
            padding: '16px 16px 14px',
            boxShadow: '0 20px 52px rgba(30, 33, 31, 0.34)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                background: 'rgba(245, 170, 8, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Users size={19} color="#9C6D00" />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14.5, fontWeight: 800, color: '#1E211F', lineHeight: 1.25 }}>
                {req.name} wants to join
              </div>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#5A5D57', marginTop: 2 }}>
                {kindLabel} · {group.title} ({group.approvedMembers.length}/{group.maxMembers})
                {remainingCount > 1 ? ` · +${remainingCount - 1} waiting` : ''}
              </div>
              {isFull && (
                <div style={{ fontSize: 11, fontWeight: 700, color: '#B5403B', marginTop: 3 }}>
                  Room is full — accepting adds 1 extra chair automatically.
                </div>
              )}
            </div>
            <button
              onClick={() =>
                setDismissedJoinReqKeys((prev) => {
                  const next = new Set(prev);
                  next.add(key);
                  return next;
                })
              }
              aria-label="Hide for now"
              style={{
                border: 'none',
                background: 'rgba(44,48,46,0.08)',
                color: '#3F4441',
                borderRadius: '50%',
                width: 26,
                height: 26,
                fontSize: 15,
                fontWeight: 700,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              ×
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              disabled={busy}
              onClick={async () => {
                setDecidingJoinReqKey(key);
                try {
                  await handleDecideRequest(group.id, req.userId, false, false);
                  showToast(`Declined ${req.name}`);
                } finally {
                  setDecidingJoinReqKey((cur) => (cur === key ? null : cur));
                }
              }}
              style={{
                flex: 1,
                border: '1px solid rgba(44,48,46,0.14)',
                borderRadius: 999,
                padding: '10px 12px',
                fontSize: 13,
                fontWeight: 800,
                background: '#FFFFFF',
                color: '#3F4441',
                cursor: busy ? 'wait' : 'pointer',
                opacity: busy ? 0.65 : 1,
              }}
            >
              Decline
            </button>
            <button
              disabled={busy}
              onClick={async () => {
                setDecidingJoinReqKey(key);
                try {
                  await handleDecideRequest(group.id, req.userId, true, true);
                  showToast(
                    isFull
                      ? `Accepted ${req.name} & added 1 chair!`
                      : `Accepted ${req.name} into ${group.title}!`,
                  );
                } finally {
                  setDecidingJoinReqKey((cur) => (cur === key ? null : cur));
                }
              }}
              style={{
                flex: 1.4,
                border: 'none',
                borderRadius: 999,
                padding: '10px 14px',
                fontSize: 13,
                fontWeight: 800,
                background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
                color: '#1E211F',
                cursor: busy ? 'wait' : 'pointer',
                opacity: busy ? 0.65 : 1,
                boxShadow: '0 4px 12px rgba(245, 170, 8, 0.28)',
              }}
            >
              {busy ? 'Saving...' : isFull ? 'Accept & Add Chair' : 'Accept'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderCallOverlays = () => (
    <>
      {outgoingCall && (
        <OutgoingCallCard
          friendName={outgoingCall.friendName}
          onCancel={handleCancelOutgoingCall}
        />
      )}
      {incomingCall && (
        <IncomingCallModal
          call={incomingCall}
          onAccept={handleAnswerIncomingCall}
          onDecline={handleDeclineIncomingCall}
        />
      )}
      {renderHostJoinRequestPrompt()}
      {renderMorningAlarmPrompt()}
    </>
  );

  if (!authSession) {
    return (
      <>
        <SignInScreen
          busy={authBusy}
          error={authError}
          onGoogleSignIn={handleGoogleSignIn}
          onPasswordLogin={handlePasswordLogin}
          onPasswordRegister={handlePasswordRegister}
          onClearError={() => setAuthError(null)}
        />
        {renderCallOverlays()}
      </>
    );
  }

  const renderLobbyInviteBanner = () => {
    const inv = pendingLobbyInvites[0];
    if (!inv || role === 'STAFF') return null;
    return (
      <div
        style={{
          position: 'fixed',
          top: 'calc(14px + env(safe-area-inset-top, 0px))',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 120,
          width: 'min(420px, 92vw)',
          background: 'radial-gradient(120% 100% at 0% 0%, #fff3cc 0%, #ffffff 70%)',
          border: '2px solid #F5AA08',
          borderRadius: 22,
          padding: '13px 14px',
          boxShadow: '0 16px 40px rgba(30, 33, 31, 0.24)',
          display: 'flex',
          flexDirection: 'column',
          gap: 9,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              background: 'rgba(245, 170, 8, 0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <GraduationCap size={19} color="#B87C00" />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 800, color: '#1E211F' }}>
              {inv.lecturerName} is inviting you to {inv.hallName}
            </div>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#5A5D57', marginTop: 2 }}>
              {inv.batchGroup && inv.batchGroup !== 'General' ? `${inv.batchGroup} batch · ` : ''}
              {inv.message || 'Tap Join Lobby to enter right now.'}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={async () => {
              setPendingLobbyInvites((prev) => prev.filter((x) => x.id !== inv.id));
              if (authSession?.accessToken) {
                respondLobbyInvitationApi(authSession.accessToken, inv.id, false).catch(() => {});
              }
            }}
            style={{
              flex: 1,
              border: '1px solid rgba(44,48,46,0.14)',
              borderRadius: 999,
              padding: '9px 12px',
              fontSize: 12.5,
              fontWeight: 800,
              background: '#ffffff',
              color: '#3F4441',
              cursor: 'pointer',
            }}
          >
            Not now
          </button>
          <button
            onClick={async () => {
              setPendingLobbyInvites((prev) => prev.filter((x) => x.id !== inv.id));
              if (!authSession?.accessToken) return;
              try {
                const hall = await respondLobbyInvitationApi(authSession.accessToken, inv.id, true);
                setHalls((prev) =>
                  prev.some((h) => h.id === hall.id)
                    ? prev.map((h) => (h.id === hall.id ? { ...h, ...hall } : h))
                    : [hall, ...prev],
                );
                setActiveHallId(hall.id);
                setEnteredLobby(true);
                showToast(`Joined ${hall.name}!`);
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Could not join lobby');
              }
            }}
            style={{
              flex: 1.4,
              border: 'none',
              borderRadius: 999,
              padding: '9px 14px',
              fontSize: 12.5,
              fontWeight: 800,
              background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
              color: '#1E211F',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(245, 170, 8, 0.28)',
            }}
          >
            Join Lobby
          </button>
        </div>
      </div>
    );
  };

  if (!enteredLobby) {
    return (
      <>
        <LobbyHubScreen
          userId={authSession.user.id}
          userName={avatarConfig.displayName || authSession.user.displayName || 'Learner'}
          userRole={role}
          halls={halls}
          unlockedInviteCodes={unlockedInviteCodes}
          onEnterLobby={(hallId) => {
            const target = halls.find((h) => h.id === hallId);
            if (role === 'STAFF' && target && !isHallOwnedByMe(target)) {
              showToast('Lecturers can only enter the lobby they created.');
              return;
            }
            setActiveHallId(hallId);
            setEnteredLobby(true);
          }}
          onCreateLobby={handleCreateLobby}
          onJoinByInvite={async (code) => {
            const res = await handleJoinLobbyByInvite(code);
            if (res.ok) setEnteredLobby(true);
            return res;
          }}
          onSignOut={() => void handleGoogleSignOut()}
        />
        {renderLobbyInviteBanner()}
        {renderCallOverlays()}
      </>
    );
  }

  // Step 3: Sign-In -> Lobby Hub -> Daily Study Plan page (first time only; restored from cloud across reinstalls)
  if (!planDoneToday) {
    if (!prefsHydrated) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#faf6f0',
            color: '#2b241d',
            fontFamily: 'inherit',
          }}
        >
          <div className="hud-pill" style={{ padding: '14px 22px', fontSize: 14 }}>
            Syncing your saved study plan…
          </div>
        </div>
      );
    }
    return (
      <>
        <DailyPlanModal
          asPage
          existingPlan={dailyPlan}
          focusSeconds={focusSeconds}
          onSave={(saved) => {
            setDailyPlan(saved);
            setPlanDoneToday(true);
            if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
              saveCloudPreferences(authSession.accessToken, planToCloudPayload(saved)).catch(() => {});
            }
            const wakeText =
              saved.wakeMode === 'off'
                ? 'Morning alarm off'
                : saved.wakeMode === 'notification'
                  ? `Popup at ${formatTime12h(saved.startTime)}`
                  : `Alarm at ${formatTime12h(saved.startTime)}`;
            showToast(`Saved: ${saved.goalHours}h goal · ${wakeText}`);
          }}
          onSkip={() => {
            const last = dailyPlan ?? loadDailyPlan();
            const saved = saveDailyPlan({
              startTime: last?.startTime ?? '06:00',
              goalHours: last?.goalHours ?? 6,
              wakeMode: last?.wakeMode ?? 'alarm',
              busyBlocks: last?.busyBlocks ?? [],
              skipped: true,
            });
            setDailyPlan(saved);
            setPlanDoneToday(true);
            if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
              saveCloudPreferences(authSession.accessToken, planToCloudPayload(saved)).catch(() => {});
            }
          }}
        />
        {renderLobbyInviteBanner()}
        {renderCallOverlays()}
      </>
    );
  }

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh' }}>
      <StudyHubScene
        avatarConfig={avatarConfig}
        joystickRef={joystickRef}
        walkGoal={walkGoal}
        seatedSpot={seatedSpot}
        waitingBoothIds={waitingBoothIds}
        roomGroups={roomGroups}
        activeMeetingId={activeMeetingId}
        overflowSeats={overflowSeats}
        occupiedSeatIds={occupiedSeatIds}
        livePeers={lobbyLivePeers}
        userRole={role}
        isLobbyLecturer={isActiveHallLecturer}
        allowLecturerRoomVisit={invitedToLecturerRoom}
        isLecturerPresentInRoom={Boolean(lecturerInRoomPeer)}
        onApproachLecturerDoor={handleApproachLecturerDoor}
        onLecturerDenied={handleLecturerDenied}
        onPlayerMove={handlePlayerMove}
        onAutoSitArrive={sitAt}
        onActivity={handleActivity}
        onApproachMeetingDoor={handleApproachMeetingDoor}
        onZoneChange={setZone}
        onNearSeatChange={setNearSeat}
        onStandUp={handleStandUp}
        peerCount={crowdPeers}
        isAppVisible={isAppVisible}
      />

      {/* Top Diegetic HUD Pills */}
      <div
        style={{
          position: 'fixed',
          top: 'calc(10px + env(safe-area-inset-top, 0px))',
          left: 12,
          right: 12,
          zIndex: 20,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 10,
          pointerEvents: 'none',
        }}
      >
        <div
          className="hud-pill"
          style={{
            padding: '6px 11px',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            pointerEvents: 'auto',
            maxWidth: 'min(360px, 68vw)',
          }}
        >
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: '50%',
              background: meta.color,
              flexShrink: 0,
            }}
          />
          <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink)', whiteSpace: 'nowrap' }}>
            {meta.shortLabel}
          </span>
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              padding: '1px 6px',
              borderRadius: 6,
              background: 'rgba(122,79,125,0.14)',
              color: '#7a4f7d',
              whiteSpace: 'nowrap',
            }}
          >
            {activeHall.name}
          </span>
          {activeHall.examMode && (
            <span
              style={{
                fontSize: 9.5,
                fontWeight: 800,
                color: '#c44e48',
                whiteSpace: 'nowrap',
              }}
            >
              SILENT
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
          <button
            onClick={() => {
              setNavMenu(null);
              setModal('checkin');
            }}
            title={
              zone === 'REST_ROOM'
                ? 'Rest Room — timer completely paused'
                : !isSessionActive
                  ? 'Timer paused — sit in a study room or Lounge to track time'
                  : 'Presence check-in timer'
            }
            className="hud-pill"
            style={{
              padding: '5px 10px',
              display: 'flex',
              alignItems: 'center',
              pointerEvents: 'auto',
              cursor: 'pointer',
            }}
          >
            <span
              className="mono-timer"
              style={{
                fontSize: 11.5,
                fontWeight: 600,
                color:
                  zone === 'LOUNGE'
                    ? 'var(--terracotta)'
                    : zone === 'REST_ROOM'
                      ? '#566b61'
                      : !isSessionActive
                        ? 'var(--ink-muted)'
                        : 'var(--ink)',
                whiteSpace: 'nowrap',
              }}
            >
              {zone === 'REST_ROOM'
                ? `Rest · Paused`
                : zone === 'LOUNGE'
                  ? isSessionActive
                    ? `Break ${formatHms(breakSeconds)}`
                    : `Break · Paused`
                  : isSessionActive
                    ? formatHms(focusSeconds)
                    : `${formatHms(focusSeconds)} · Paused`}
            </span>
          </button>

          <button
            onClick={() => {
              setNavMenu(null);
              setModal('friends');
            }}
            title="Friends, messages & calls"
            aria-label="Friends"
            className="hud-pill"
            style={{
              position: 'relative',
              width: 38,
              height: 38,
              padding: 0,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'auto',
              cursor: 'pointer',
              background:
                modal === 'friends'
                  ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                  : undefined,
              border:
                socialUnreadMessages + socialPendingRequests > 0
                  ? '1.5px solid #4E9A57'
                  : undefined,
              boxShadow:
                socialUnreadMessages + socialPendingRequests > 0
                  ? '0 0 0 3px rgba(78, 154, 87, 0.22)'
                  : undefined,
            }}
          >
            <Users size={17} color="#1E211F" />
            {socialUnreadMessages + socialPendingRequests > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: -2,
                  right: -2,
                  minWidth: 14,
                  height: 14,
                  padding: '0 3px',
                  borderRadius: 999,
                  background: '#4E9A57',
                  border: '2px solid #fff',
                  color: '#fff',
                  fontSize: 9,
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 2px 6px rgba(78, 154, 87, 0.45)',
                }}
              >
                {socialUnreadMessages + socialPendingRequests}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Live Staff / Lecturer Announcement Banner */}
      {(activeHall.announcement || activeHall.examMode) && (
        <div
          style={{
            position: 'fixed',
            top: 90,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 20,
            background: activeHall.examMode ? 'rgba(196,78,72,0.92)' : 'rgba(122,79,125,0.92)',
            color: '#fff',
            borderRadius: 10,
            padding: '5px 14px',
            fontSize: 12,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            maxWidth: '90vw',
          }}
        >
          <GraduationCap size={14} />
          <span>
            {activeHall.name}
            {activeHall.examMode ? ' · Strict Exam Silence Active' : ''}
            {activeHall.announcement ? ` · ${activeHall.announcement}` : ''}
          </span>
        </div>
      )}

      {/* Bottom-left analog movement joystick */}
      {showJoystick && (
        <div
          style={{
            position: 'fixed',
            left: 14,
            bottom: 'calc(68px + env(safe-area-inset-bottom, 0px))',
            zIndex: 20,
          }}
        >
          <VirtualJoystick onChange={handleJoystickChange} />
        </div>
      )}

      {/* Subtle hint hidden on mobile or when sitting prompt / bottom popover is open */}
      {!nearSeat && !seatedSpot && !navMenu && (
        <div
          className="desktop-hint-pill"
          style={{
            position: 'fixed',
            right: 18,
            bottom: 72,
            zIndex: 20,
            fontSize: 11,
            fontWeight: 600,
            color: 'var(--ink-muted)',
            background: 'rgba(255, 252, 247, 0.85)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: '4px 9px',
            pointerEvents: 'none',
          }}
        >
          WASD / Joystick · Click floor · Drag to orbit · Scroll to zoom
        </div>
      )}

      {/* Seat notice toast & subtle 10s auto-seat countdown */}
      {!authError && !checkInPromptOpen && (seatNotice || (!seatedSpot && idleInRoomSeconds >= 2 && zone !== 'LOBBY' && zone !== 'LECTURER_ROOM' && (zone !== 'MEETING_ROOM' || activeMeetingId !== null))) && (
        <div
          style={{
            position: 'fixed',
            top: activeHall.announcement || activeHall.examMode ? 128 : 74,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 25,
            background: seatNotice ? 'rgba(59, 110, 140, 0.94)' : 'rgba(44, 48, 46, 0.86)',
            color: '#fff',
            borderRadius: 10,
            padding: '5px 14px',
            fontSize: 12,
            fontWeight: 700,
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
          }}
        >
          {seatNotice ?? `Auto-seating in an open seat in ${Math.max(1, 10 - idleInRoomSeconds)}s`}
        </div>
      )}

      {/* Bottom Seat Prompt + Responsive Room / Action Bar */}
      <div
        style={{
          position: 'fixed',
          left: 8,
          right: 8,
          bottom: 'calc(10px + env(safe-area-inset-bottom, 0px))',
          zIndex: 20,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 8,
          pointerEvents: 'none',
        }}
      >
        {nearSeat && seatedSpot?.seatId !== nearSeat.seatId && (
          nearSeat.occupied ? (
            <button
              onClick={() => {
                if (nearSeat.zone === 'CO_STUDY') setModal('costudy-access');
              }}
              style={{
                pointerEvents: 'auto',
                background: 'rgba(196, 78, 72, 0.92)',
                color: '#fff',
                border: 'none',
                borderRadius: 12,
                padding: '9px 18px',
                fontWeight: 700,
                fontSize: 13,
              }}
            >
              Seat occupied ({nearSeat.seatId}) · {nearSeat.zone === 'CO_STUDY' ? 'Extend seats in Co-Study' : 'Choose an open seat'}
            </button>
          ) : (
            <button
              onClick={() => sitAt(nearSeat)}
              style={{
                pointerEvents: 'auto',
                background: 'var(--sage)',
                color: '#fff',
                border: 'none',
                borderRadius: 12,
                padding: '9px 18px',
                fontWeight: 700,
                fontSize: 13,
              }}
            >
              Seat available · Sit at {nearSeat.seatId} (E)
            </button>
          )
        )}
        {activeMeetingId && modal !== 'meeting-board' && (
          <button
            onClick={() => {
              setNavMenu(null);
              setModal('meeting-board');
            }}
            style={{
              pointerEvents: 'auto',
              background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
              color: '#1E211F',
              border: 'none',
              borderRadius: 999,
              padding: '8px 18px',
              fontWeight: 700,
              fontSize: 12.5,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: '0 6px 18px rgba(245, 170, 8, 0.30)',
            }}
          >
            <Users size={15} /> Open Meeting Stage
          </button>
        )}
        {ambientVoicePeers.map((rp) => (
          <AmbientAudioSink key={rp.userId} stream={rp.audioStream} />
        ))}
        {(ambientVoiceContext || activeFriendCallRoom) && (
          <div
            className="hud-pill"
            style={{
              pointerEvents: 'auto',
              padding: '6px 10px 6px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              borderRadius: 999,
              border: ambientMicOn ? '1.5px solid #4E7C57' : '1.5px solid rgba(245, 170, 8, 0.5)',
              boxShadow: '0 6px 18px rgba(30,33,31,0.14)',
              flexWrap: 'wrap',
              justifyContent: 'center',
            }}
          >
            <Volume2 size={15} color={ambientMicOn ? '#4E7C57' : '#9C6D00'} />
            <span style={{ fontSize: 12, fontWeight: 700, color: '#1E211F' }}>
              {ambientVoiceContext?.label ?? activeFriendCallRoom?.label}
              {ambientVoicePeers.length > 0 ? ` · ${ambientVoicePeers.length + 1} connected` : ''}
            </span>
            <button
              onClick={toggleAmbientMic}
              style={{
                border: 'none',
                borderRadius: 999,
                padding: '6px 12px',
                fontSize: 12,
                fontWeight: 800,
                background: ambientMicOn
                  ? '#4E7C57'
                  : 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
                color: ambientMicOn ? '#fff' : '#1E211F',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                cursor: 'pointer',
              }}
            >
              {ambientMicOn ? <Mic size={13} /> : <MicOff size={13} />}
              {ambientMicOn ? 'Mic On' : 'Speak'}
            </button>
            {myCoStudyGroup && !activeFriendCallRoom && zone !== 'LECTURER_ROOM' && (
              <>
                <button
                  onClick={() => setModal('costudy-board')}
                  style={{
                    border: '1px solid rgba(217,130,69,0.4)',
                    borderRadius: 999,
                    padding: '6px 10px',
                    fontSize: 11.5,
                    fontWeight: 700,
                    background: 'rgba(217,130,69,0.14)',
                    color: '#9C511F',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    cursor: 'pointer',
                  }}
                >
                  <MonitorUp size={12} /> Share / Board
                </button>
                <button
                  onClick={() => setModal('costudy-access')}
                  style={{
                    border: '1px solid rgba(44,48,46,0.12)',
                    borderRadius: 999,
                    padding: '5px 10px',
                    fontSize: 11.5,
                    fontWeight: 700,
                    background: '#fff',
                    color: '#3F4441',
                    cursor: 'pointer',
                  }}
                >
                  Group{pendingCoStudyCount > 0 ? ` (${pendingCoStudyCount})` : ''}
                </button>
              </>
            )}
            {activeFriendCallRoom && (
              <button
                onClick={() => {
                  if (activeFriendCallRoom.callId && activeFriendCallRoom.targetUserId) {
                    publishFriendCallRespond(stompClientRef.current, {
                      callId: activeFriendCallRoom.callId,
                      targetUserId: activeFriendCallRoom.targetUserId,
                      responderName: avatarConfigRef.current.displayName || authSession?.user.displayName || 'Caller',
                      status: 'CANCELLED',
                    });
                  }
                  setActiveFriendCallRoom(null);
                }}
                style={{
                  border: 'none',
                  borderRadius: 999,
                  padding: '6px 10px',
                  fontSize: 11.5,
                  fontWeight: 700,
                  background: 'rgba(196,78,72,0.14)',
                  color: '#C44E48',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  cursor: 'pointer',
                }}
              >
                <PhoneOff size={12} /> End
              </button>
            )}
            {ambientVoiceError && (
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--danger)' }}>
                {ambientVoiceError}
              </span>
            )}
          </div>
        )}
        {seatedSpot && (
          <button
            onClick={() => {
              setSeatedSpot(null);
              setIsSessionActive(false);
            }}
            style={{
              pointerEvents: 'auto',
              background: 'var(--card-elevated)',
              color: 'var(--ink)',
              border: '1.5px solid var(--border)',
              borderRadius: 12,
              padding: '8px 16px',
              fontWeight: 700,
              fontSize: 13,
            }}
          >
            Stand up
          </button>
        )}

        {/* Click-outside backdrop when any bottom nav popover is open */}
        {navMenu && (
          <div
            onClick={() => setNavMenu(null)}
            style={{
              position: 'fixed',
              inset: 0,
              pointerEvents: 'auto',
              zIndex: -1,
            }}
          />
        )}

        {/* Upward Popover Panel for the active nav group */}
        {navMenu === 'rooms' && (
          <div
            className="hud-pill"
            style={{
              pointerEvents: 'auto',
              padding: 8,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(112px, 1fr))',
              gap: 5,
              width: 'min(420px, 94vw)',
            }}
          >
            {ROOM_ORDER.filter((z) => z !== 'LECTURER_ROOM' || isActiveHallLecturer).map((z) => {
              const active = zone === z;
              return (
                <button
                  key={z}
                  onClick={() => {
                    walkToZone(z);
                    setNavMenu(null);
                  }}
                  style={{
                    border: `1px solid ${active ? ZONE_META[z].color : 'var(--border)'}`,
                    borderRadius: 10,
                    padding: '8px 10px',
                    fontSize: 12,
                    fontWeight: 700,
                    textAlign: 'left',
                    color: active ? ZONE_META[z].color : 'var(--ink)',
                    background: active ? `${ZONE_META[z].color}18` : 'var(--card-elevated)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: ZONE_META[z].color,
                      flexShrink: 0,
                    }}
                  />
                  <span>
                    {ZONE_META[z].shortLabel}
                    {z === 'CO_STUDY' && pendingCoStudyCount > 0 ? ` (${pendingCoStudyCount})` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {navMenu === 'tools' && (
          <div
            className="hud-pill"
            style={{
              pointerEvents: 'auto',
              padding: 8,
              display: 'flex',
              gap: 6,
              flexWrap: 'wrap',
              justifyContent: 'center',
            }}
          >
            <button
              onClick={() => {
                setModal('doubt');
                setNavMenu(null);
              }}
              style={{
                border: '1px solid rgba(217,130,69,0.35)',
                borderRadius: 10,
                padding: '9px 14px',
                fontSize: 12.5,
                fontWeight: 700,
                color: 'var(--terracotta)',
                background: 'rgba(217,130,69,0.12)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <HelpCircle size={15} /> Doubts{waitingBoothIds.size > 0 ? ` (${waitingBoothIds.size})` : ''}
            </button>
            <button
              onClick={() => {
                setModal(activeMeetingId ? 'meeting-board' : 'meeting-access');
                setNavMenu(null);
              }}
              style={{
                border: '1px solid rgba(59,110,140,0.35)',
                borderRadius: 10,
                padding: '9px 14px',
                fontSize: 12.5,
                fontWeight: 700,
                color: 'var(--slate)',
                background: 'rgba(59,110,140,0.12)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Users size={15} /> Meeting
            </button>
            <button
              onClick={() => {
                setModal('stats');
                setNavMenu(null);
              }}
              style={{
                border: '1px solid rgba(93,138,102,0.35)',
                borderRadius: 10,
                padding: '9px 14px',
                fontSize: 12.5,
                fontWeight: 700,
                color: 'var(--sage)',
                background: 'rgba(93,138,102,0.12)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <BarChart3 size={15} /> Stats
            </button>
            <button
              onClick={() => {
                setModal('checkin');
                setNavMenu(null);
              }}
              style={{
                border: '1px solid rgba(245,170,8,0.45)',
                borderRadius: 10,
                padding: '9px 14px',
                fontSize: 12.5,
                fontWeight: 700,
                color: '#9C6D00',
                background: 'rgba(245,170,8,0.14)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Clock size={15} /> Check-in
            </button>
            <button
              onClick={() => {
                setModal('plan');
                setNavMenu(null);
              }}
              style={{
                border: '1px solid rgba(93,138,102,0.4)',
                borderRadius: 10,
                padding: '9px 14px',
                fontSize: 12.5,
                fontWeight: 700,
                color: '#4E7C57',
                background: 'rgba(93,138,102,0.12)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <CalendarClock size={15} /> Plan
            </button>
            <button
              onClick={() => {
                setModal('friends');
                setNavMenu(null);
              }}
              style={{
                border: '1px solid rgba(245,170,8,0.55)',
                borderRadius: 10,
                padding: '9px 14px',
                fontSize: 12.5,
                fontWeight: 700,
                color: '#7D5800',
                background: 'rgba(255,196,36,0.2)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <UserPlus size={15} /> Friends
              {socialUnreadMessages + socialPendingRequests > 0
                ? ` (${socialUnreadMessages + socialPendingRequests})`
                : ''}
            </button>
          </div>
        )}

        {navMenu === 'profile' && (
          <div
            className="hud-pill"
            style={{
              pointerEvents: 'auto',
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              width: 'min(340px, 92vw)',
              background: '#FFFDF7',
            }}
          >
            {/* Standardized Profile Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                paddingBottom: 10,
                borderBottom: '1px solid rgba(44,48,46,0.08)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
                    color: '#1E211F',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: 14.5,
                    flexShrink: 0,
                  }}
                >
                  {(avatarConfig.displayName || authSession?.user.displayName || 'S').trim().charAt(0).toUpperCase()}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 13.5,
                      fontWeight: 800,
                      color: '#1E211F',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {avatarConfig.displayName || authSession?.user.displayName || 'Study Learner'}
                  </div>
                  <div style={{ fontSize: 11, color: '#686D67', fontWeight: 600 }}>
                    {role === 'STAFF' ? 'Lecturer' : 'Student'} · {activeHall.name}
                  </div>
                </div>
              </div>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  padding: '3px 9px',
                  borderRadius: 999,
                  background: `${ZONE_META[zone].color}16`,
                  color: ZONE_META[zone].color,
                  whiteSpace: 'nowrap',
                }}
              >
                {ZONE_META[zone].shortLabel}
              </span>
            </div>

            {/* Uniform 3-Column Quick Actions: Stats, Check-in, Lobbies */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              <button
                onClick={() => {
                  setModal('stats');
                  setNavMenu(null);
                }}
                style={{
                  border: '1px solid rgba(44,48,46,0.08)',
                  borderRadius: 12,
                  padding: '10px 6px',
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: '#1E211F',
                  background: '#F7F5EE',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  cursor: 'pointer',
                }}
              >
                <BarChart3 size={16} color="var(--sage)" />
                <span>Stats</span>
              </button>
              <button
                onClick={() => {
                  setModal('checkin');
                  setNavMenu(null);
                }}
                style={{
                  border: '1px solid rgba(44,48,46,0.08)',
                  borderRadius: 12,
                  padding: '10px 6px',
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: '#1E211F',
                  background: '#F7F5EE',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  cursor: 'pointer',
                }}
              >
                <Clock size={16} color="#C78A00" />
                <span>Check-in</span>
              </button>
              <button
                onClick={() => {
                  setNavMenu(null);
                  setSeatedSpot(null);
                  setActiveMeetingId(null);
    setDismissedJoinReqKeys(new Set());
    seenJoinReqKeysRef.current.clear();
                  setWalkGoal(null);
                  setIdleInRoomSeconds(0);
                  setIsSessionActive(false);
                  setEnteredLobby(false);
                }}
                style={{
                  border: '1px solid rgba(44,48,46,0.08)',
                  borderRadius: 12,
                  padding: '10px 6px',
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: '#1E211F',
                  background: '#F7F5EE',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  cursor: 'pointer',
                }}
              >
                <Building2 size={16} color="var(--slate)" />
                <span>Lobbies</span>
              </button>
            </div>

            {/* Grouped Controls Section */}
            <div
              style={{
                borderRadius: 12,
                border: '1px solid rgba(44,48,46,0.08)',
                background: '#F7F5EE',
                overflow: 'hidden',
              }}
            >
              <button
                onClick={() => {
                  if (showJoystick) joystickRef.current = { x: 0, y: 0 };
                  setShowJoystick((v) => !v);
                }}
                style={{
                  width: '100%',
                  border: 'none',
                  padding: '11px 12px',
                  fontSize: 12.5,
                  fontWeight: 600,
                  background: 'transparent',
                  color: '#1E211F',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  cursor: 'pointer',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <Gamepad2 size={16} color="#575B54" /> On-Screen Joystick
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: showJoystick ? '#9C6D00' : '#747872' }}>
                    {showJoystick ? 'ON' : 'OFF'}
                  </span>
                  <span
                    style={{
                      width: 34,
                      height: 19,
                      borderRadius: 999,
                      background: showJoystick ? '#F5AA08' : '#CFCBC1',
                      position: 'relative',
                      transition: 'background 0.16s ease',
                      display: 'inline-block',
                    }}
                  >
                    <span
                      style={{
                        width: 15,
                        height: 15,
                        borderRadius: '50%',
                        background: '#fff',
                        position: 'absolute',
                        top: 2,
                        left: showJoystick ? 17 : 2,
                        boxShadow: '0 1px 3px rgba(0,0,0,0.22)',
                        transition: 'left 0.16s ease',
                      }}
                    />
                  </span>
                </span>
              </button>
            </div>

            {/* Grouped Account & Legal Section: Privacy, Sign out, Delete */}
            <div
              style={{
                borderRadius: 12,
                border: '1px solid rgba(44,48,46,0.08)',
                background: '#F7F5EE',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              <a
                href="https://studyhub-backend-2qj8.onrender.com/privacy"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setNavMenu(null)}
                style={{
                  padding: '10px 12px',
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: '#1E211F',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  textDecoration: 'none',
                  borderBottom: '1px solid rgba(44,48,46,0.06)',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <Shield size={15} color="#575B54" /> Privacy Policy
                </span>
                <ChevronRight size={15} color="#8D918B" />
              </a>
              {authSession && (
                <button
                  onClick={() => {
                    setNavMenu(null);
                    void handleGoogleSignOut();
                  }}
                  style={{
                    width: '100%',
                    border: 'none',
                    borderBottom: '1px solid rgba(44,48,46,0.06)',
                    background: 'transparent',
                    padding: '10px 12px',
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: '#1E211F',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <LogOut size={15} color="#575B54" /> Sign out
                  </span>
                  <ChevronRight size={15} color="#8D918B" />
                </button>
              )}
              <button
                onClick={() => {
                  setShowDeleteAccountModal(true);
                  setNavMenu(null);
                }}
                style={{
                  width: '100%',
                  border: 'none',
                  background: 'transparent',
                  padding: '10px 12px',
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: '#B5403B',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <Trash2 size={15} color="#B5403B" /> Delete Account
                </span>
                <ChevronRight size={15} color="#C78A86" />
              </button>
            </div>
          </div>
        )}

        {/* Unified bervic Pill Bottom Navigation Bar */}
        <div
          className="mobile-bottom-nav"
          style={{
            pointerEvents: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            padding: '5px 6px',
            background: 'rgba(255, 255, 255, 0.96)',
            borderRadius: 999,
            border: '1px solid rgba(44, 48, 46, 0.08)',
            boxShadow: '0 10px 28px rgba(30, 33, 31, 0.12)',
          }}
        >
          <button
            onClick={() => setNavMenu((m) => (m === 'rooms' ? null : 'rooms'))}
            style={{
              border: 'none',
              borderRadius: 999,
              padding: '8px 14px',
              fontSize: 12.5,
              fontWeight: 700,
              color: navMenu === 'rooms' ? '#1E211F' : '#575B54',
              background:
                navMenu === 'rooms'
                  ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                  : 'transparent',
              boxShadow: navMenu === 'rooms' ? '0 4px 12px rgba(245,170,8,0.24)' : 'none',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              whiteSpace: 'nowrap',
            }}
          >
            <Compass size={15} />
            <span>Rooms{pendingCoStudyCount > 0 ? ` (${pendingCoStudyCount})` : ''}</span>
            <ChevronUp className="nav-chevron" size={13} style={{ opacity: 0.65 }} />
          </button>

          <button
            onClick={() => setNavMenu((m) => (m === 'tools' ? null : 'tools'))}
            style={{
              border: 'none',
              borderRadius: 999,
              padding: '8px 14px',
              fontSize: 12.5,
              fontWeight: 700,
              color: navMenu === 'tools' ? '#1E211F' : '#575B54',
              background:
                navMenu === 'tools'
                  ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                  : 'transparent',
              boxShadow: navMenu === 'tools' ? '0 4px 12px rgba(245,170,8,0.24)' : 'none',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              whiteSpace: 'nowrap',
            }}
          >
            <LayoutGrid size={15} />
            <span>
              Tools
              {waitingBoothIds.size + socialUnreadMessages + socialPendingRequests > 0
                ? ` (${waitingBoothIds.size + socialUnreadMessages + socialPendingRequests})`
                : ''}
            </span>
            <ChevronUp className="nav-chevron" size={13} style={{ opacity: 0.65 }} />
          </button>

          <button
            onClick={() => {
              setNavMenu(null);
              setModal('avatar');
            }}
            style={{
              border: 'none',
              borderRadius: 999,
              padding: '8px 14px',
              fontSize: 12.5,
              fontWeight: 700,
              color: modal === 'avatar' ? '#1E211F' : '#575B54',
              background:
                modal === 'avatar'
                  ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                  : 'transparent',
              boxShadow: modal === 'avatar' ? '0 4px 12px rgba(245,170,8,0.24)' : 'none',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              whiteSpace: 'nowrap',
            }}
          >
            <User size={15} /> Avatar
          </button>

          <button
            onClick={() => setNavMenu((m) => (m === 'profile' ? null : 'profile'))}
            style={{
              border: 'none',
              borderRadius: 999,
              padding: '8px 14px',
              fontSize: 12.5,
              fontWeight: 700,
              color: navMenu === 'profile' ? '#1E211F' : '#575B54',
              background:
                navMenu === 'profile'
                  ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                  : 'transparent',
              boxShadow: navMenu === 'profile' ? '0 4px 12px rgba(245,170,8,0.24)' : 'none',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              whiteSpace: 'nowrap',
            }}
          >
            <UserCog size={15} />
            <span>Profile</span>
            <ChevronUp className="nav-chevron" size={13} style={{ opacity: 0.65 }} />
          </button>
        </div>
      </div>

      {authError && (
        <div
          style={{
            position: 'fixed',
            top: 56,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 70,
            maxWidth: '90vw',
            background: '#fdf2f0',
            border: '1.5px solid var(--danger)',
            color: 'var(--danger)',
            borderRadius: 12,
            padding: '8px 12px',
            fontSize: 12,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            boxShadow: '0 6px 20px rgba(44,48,46,0.12)',
          }}
        >
          <span>{authError}</span>
          <button
            onClick={() => setAuthError(null)}
            style={{
              border: 'none',
              background: 'transparent',
              color: 'var(--danger)',
              fontWeight: 700,
              fontSize: 14,
            }}
          >
            ×
          </button>
        </div>
      )}

      {(modal === 'meeting-access' || modal === 'costudy-access') && (
        <RoomAccessModal
          kind={modal === 'meeting-access' ? 'MEETING' : 'CO_STUDY'}
          currentUserName={avatarConfig.displayName || authSession?.user.displayName || 'Study Learner'}
          isLobbyLecturer={isActiveHallLecturer}
          peerNames={lobbyLivePeers.map((p) => p.displayName)}
          sessions={roomGroups}
          activeMeetingId={activeMeetingId}
          onCreate={handleCreateGroup}
          onRequestJoin={handleRequestJoin}
          onRequestJoinByCode={handleRequestJoinByCode}
          onShareInviteCode={handleShareInviteCode}
          onDecideRequest={handleDecideRequest}
          onExtendCapacity={handleExtendCapacity}
          onLeaveMeeting={() => {
            const leftId = activeMeetingId;
            setActiveMeetingId(null);
    setDismissedJoinReqKeys(new Set());
    seenJoinReqKeysRef.current.clear();
            setWalkGoal({ x: -2.6, z: 11.2, token: Date.now() });
            if (leftId && authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
              leaveRoomGroupApi(authSession.accessToken, leftId).catch(() => {});
            }
          }}
          onEnterApprovedRoom={(session) => {
            if (modal === 'meeting-access') {
              setActiveMeetingId(session.id);
              const [x, zp] = ZONE_META.MEETING_ROOM.spawn;
              setWalkGoal({ x, z: zp, token: Date.now() });
              setModal('meeting-board');
            } else {
              const tableSeats = computeCoStudyChairs(session.areaId, session.maxMembers);
              const free = tableSeats.find((ch) => !occupiedSeatIds.has(ch.id) || seatedSpot?.seatId === ch.id);
              if (free) {
                const seatSpot: SeatSpot = {
                  seatId: free.id,
                  zone: 'CO_STUDY',
                  position: free.position,
                  yaw: free.yaw,
                };
                setWalkGoal({
                  x: free.position[0],
                  z: free.position[2],
                  token: Date.now(),
                  autoSitSeat: seatSpot,
                });
              }
              setModal('costudy-board');
              showToast(`Joined ${session.title} — Mic, Camera & Screen Share ready!`);
            }
          }}
          onClose={() => {
            const wasCoStudy = modal === 'costudy-access';
            setModal(null);
            if (wasCoStudy) {
              const hasActiveGroup = roomGroups.some(
                (g) => g.kind === 'CO_STUDY' && (g.myStatus === 'HOST' || g.myStatus === 'APPROVED'),
              );
              if (!hasActiveGroup && seatedSpot?.zone === 'CO_STUDY') {
                setSeatedSpot(null);
                setIdleInRoomSeconds(0);
                setWalkGoal({ x: 2.4, z: 1.2, token: Date.now() });
                showToast('Exited Co-Study booth');
              }
            }
          }}
        />
      )}

      {(modal === 'doubt' || modal === 'meeting-board' || modal === 'costudy-board') && (
        <DoubtWhiteboardModal
          mode={modal === 'doubt' ? 'doubt' : 'meeting'}
          currentUserName={avatarConfig.displayName || authSession?.user.displayName || 'Study Learner'}
          myUserId={authSession?.user.id}
          accessToken={authSession?.accessToken}
          stompClient={stompClientRef.current}
          stompStatus={stompStatus}
          isLobbyLecturer={isActiveHallLecturer}
          activeMeeting={
            modal === 'costudy-board'
              ? myCoStudyGroup
              : activeMeetingId
                ? roomGroups.find((g) => g.id === activeMeetingId) ?? null
                : null
          }
          tickets={tickets}
          onSendMeetingMessage={(meetingId, text) => {
            const myName = avatarConfig.displayName || authSession?.user.displayName || 'Study Learner';
            if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
              postRoomMessageApi(authSession.accessToken, meetingId, text)
                .then((dto) => upsertMappedGroup(mapRoomDtoToSession(dto, authSession.user.id, myName)))
                .catch(() => {});
              return;
            }
            setRoomGroups((prev) =>
              prev.map((g) =>
                g.id === meetingId
                  ? {
                      ...g,
                      messages: [
                        ...(g.messages ?? []),
                        { id: `mm-${Date.now()}`, sender: 'me', text },
                      ],
                    }
                  : g,
              ),
            );
          }}
          onToggleMuteAll={(meetingId, muteAll) => {
            const myName = avatarConfig.displayName || authSession?.user.displayName || 'Study Learner';
            if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
              updateRoomVoiceApi(authSession.accessToken, meetingId, { muteAll })
                .then((dto) => upsertMappedGroup(mapRoomDtoToSession(dto, authSession.user.id, myName)))
                .catch(() => {});
              showToast(muteAll ? 'All participants muted by host' : 'All participants allowed to speak');
              return;
            }
            setRoomGroups((prev) =>
              prev.map((g) =>
                g.id === meetingId
                  ? {
                      ...g,
                      muteAll,
                      allowedSpeakers: muteAll ? [] : g.approvedMembers,
                    }
                  : g,
              ),
            );
            showToast(muteAll ? 'All participants muted by host' : 'All participants allowed to speak');
          }}
          onToggleAllowSpeaker={(meetingId, memberName) => {
            const myName = avatarConfig.displayName || authSession?.user.displayName || 'Study Learner';
            if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
              updateRoomVoiceApi(authSession.accessToken, meetingId, { toggleSpeakerName: memberName })
                .then((dto) => upsertMappedGroup(mapRoomDtoToSession(dto, authSession.user.id, myName)))
                .catch(() => {});
              return;
            }
            setRoomGroups((prev) =>
              prev.map((g) => {
                if (g.id !== meetingId) return g;
                const cur = g.allowedSpeakers ?? [];
                const exists = cur.some((n) => n.toLowerCase() === memberName.toLowerCase());
                return {
                  ...g,
                  allowedSpeakers: exists
                    ? cur.filter((n) => n.toLowerCase() !== memberName.toLowerCase())
                    : [...cur, memberName],
                };
              }),
            );
          }}
          onLeaveMeeting={() => {
            if (modal === 'costudy-board') {
              const leftId = myCoStudyGroup?.id;
              setModal(null);
              setSeatedSpot(null);
              setWalkGoal({ x: 2.4, z: 1.2, token: Date.now() });
              if (leftId && authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
                leaveRoomGroupApi(authSession.accessToken, leftId).catch(() => {});
              }
              showToast('Left Co-Study group');
              return;
            }
            const leftId = activeMeetingId;
            setActiveMeetingId(null);
    setDismissedJoinReqKeys(new Set());
    seenJoinReqKeysRef.current.clear();
            setModal(null);
            setWalkGoal({ x: -2.6, z: 11.2, token: Date.now() });
            if (leftId && authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
              leaveRoomGroupApi(authSession.accessToken, leftId).catch(() => {});
            }
            showToast('Left meeting');
          }}
          onCreateTicket={async (boothId, subject, title, desc) => {
            if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
              const dto = await createDoubtApi(authSession.accessToken, {
                boothId,
                subject,
                title,
                description: desc,
              });
              const mapped = mapDoubtDtoToTicket(dto, authSession.user.id);
              setTickets((prev) => (prev.some((t) => t.id === mapped.id) ? prev : [...prev, mapped]));
              return mapped;
            }
            const ticket: DoubtTicket = {
              id: `d-${Date.now()}`,
              boothId,
              subject,
              title,
              description: desc,
              status: 'WAITING',
              messages: [],
            };
            setTickets((prev) => [...prev, ticket]);
            return ticket;
          }}
          onSendMessage={(ticketId, text) => {
            if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
              postDoubtMessageApi(authSession.accessToken, ticketId, text)
                .then((dto) => {
                  if (!dto) return;
                  const mapped = mapDoubtDtoToTicket(dto, authSession.user.id);
                  setTickets((prev) => prev.map((t) => (t.id === mapped.id ? mapped : t)));
                })
                .catch(() => {});
              return;
            }
            setTickets((prev) =>
              prev.map((t) =>
                t.id === ticketId
                  ? {
                      ...t,
                      messages: [
                        ...t.messages,
                        { id: `m-${Date.now()}`, sender: 'me', text },
                      ],
                    }
                  : t,
              ),
            );
          }}
          onResolveTicket={(ticketId) => {
            if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
              resolveDoubtApi(authSession.accessToken, ticketId).catch(() => {});
            }
            setTickets((prev) => prev.filter((t) => t.id !== ticketId));
            setHelperPoints((p) => p + 10);
          }}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'stats' && (
        <AnalyticsModal
          focusSeconds={focusSeconds}
          breakSeconds={breakSeconds}
          zoneSeconds={zoneSeconds}
          helperPoints={helperPoints}
          goalHours={dailyPlan?.goalHours ?? loadDailyPlan()?.goalHours ?? 0}
          busyBlocks={dailyPlan?.busyBlocks ?? loadDailyPlan()?.busyBlocks ?? []}
          examResults={examResults}
          onAddExam={() => {
            setModal(null);
            setEditingExam(null);
            setExamPromptDuration(0);
          }}
          onEditExam={(exam) => {
            setModal(null);
            setEditingExam(exam);
            setExamPromptDuration(exam.durationSeconds);
          }}
          onDeleteExam={(id) => {
            setExamResults(deleteExamResult(id));
            if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
              deleteExamResultApi(authSession.accessToken, id).catch(() => {});
            }
          }}
          onClose={() => setModal(null)}
        />
      )}

      {examPromptDuration !== null && (
        <ExamResultModal
          defaultExamHint={activeHall.subjectTag || activeHall.name}
          durationSeconds={examPromptDuration}
          initialRecord={editingExam}
          onSave={(entry, opts) => {
            const { list, saved } = saveExamResult(entry, opts.existing);
            setExamResults(list);
            if (!opts.keepOpen) {
              setExamPromptDuration(null);
              setEditingExam(null);
            }
            if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
              pushExamResult(authSession.accessToken, saved).catch(() => {});
            }
            const pct =
              entry.totalMarks > 0
                ? Math.round((entry.marksObtained / entry.totalMarks) * 100)
                : 0;
            showToast(
              opts.existing
                ? `Updated: ${entry.examName} (${entry.marksObtained}/${entry.totalMarks} · ${pct}%)`
                : `Saved: ${entry.examName} (${entry.marksObtained}/${entry.totalMarks} · ${pct}%)`,
            );
          }}
          onSkip={() => {
            setExamPromptDuration(null);
            setEditingExam(null);
          }}
        />
      )}

      {modal === 'checkin' && (
        <CheckInSettingsModal
          intervalMinutes={checkInMinutes}
          alertMode={checkInAlertMode}
          soundId={checkInSoundId}
          isTracking={isCheckInTracking}
          secondsUntilNext={checkInSecondsLeft}
          onSelectInterval={handleSelectCheckInMinutes}
          onSelectAlertMode={handleSelectCheckInAlertMode}
          onSelectSound={handleSelectCheckInSound}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'plan' && (
        <DailyPlanModal
          existingPlan={dailyPlan}
          focusSeconds={focusSeconds}
          onSave={(saved) => {
            setDailyPlan(saved);
            setModal(null);
            if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
              saveCloudPreferences(authSession.accessToken, planToCloudPayload(saved)).catch(() => {});
            }
            const wakeText =
              saved.wakeMode === 'off'
                ? 'Morning alarm off'
                : saved.wakeMode === 'notification'
                  ? `Popup at ${formatTime12h(saved.startTime)}`
                  : `Alarm at ${formatTime12h(saved.startTime)}`;
            showToast(`Saved: ${saved.goalHours}h goal · ${wakeText}`);
          }}
          onSkip={() => {
            const last = dailyPlan ?? loadDailyPlan();
            const saved = saveDailyPlan({
              startTime: last?.startTime ?? '06:00',
              goalHours: last?.goalHours ?? 6,
              wakeMode: last?.wakeMode ?? 'alarm',
              busyBlocks: last?.busyBlocks ?? [],
              skipped: true,
            });
            setDailyPlan(saved);
            setModal(null);
            if (authSession?.accessToken && !authSession.user.email.endsWith('@studyhub.local')) {
              saveCloudPreferences(authSession.accessToken, planToCloudPayload(saved)).catch(() => {});
            }
          }}
        />
      )}

      {checkInPromptOpen && isCheckInTracking && (
        <CheckInPromptModal
          zone={zone}
          intervalMinutes={checkInMinutes}
          secondsLeft={checkInRespondSeconds}
          onConfirmHere={handleConfirmCheckIn}
          onStepAway={() => handleStepAway(false)}
          onChangeInterval={() => {
            setCheckInPromptOpen(false);
            setModal('checkin');
          }}
        />
      )}

      {awayPausedZone && (
        <AwayPausedModal
          zone={awayPausedZone}
          onResume={() => {
            const z = awayPausedZone;
            setAwayPausedZone(null);
            walkToZone(z);
          }}
          onStayLobby={() => setAwayPausedZone(null)}
        />
      )}

      {modal === 'avatar' && (
        <AvatarCustomizerModal
          config={avatarConfig}
          onChange={setAvatarConfig}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'friends' && authSession && (
        <FriendsModal
          token={authSession.accessToken}
          myUserId={authSession.user.id}
          isGuestAccount={authSession.user.email.endsWith('@studyhub.local')}
          livePeers={livePeers}
          latestIncomingMessage={latestIncomingMsg}
          socialRefreshTick={socialRefreshTick}
          onCallFriend={handleCallFriend}
          onUnreadChanged={(msgCount, reqCount) => {
            setSocialUnreadMessages(msgCount);
            setSocialPendingRequests(reqCount);
          }}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'lobbies' && (
        <LobbyBrowserModal
          halls={halls}
          activeHallId={activeHall.id}
          unlockedInviteCodes={unlockedInviteCodes}
          currentUserId={authSession?.user.id ?? ''}
          currentUserName={avatarConfig.displayName || 'Study Learner'}
          userRole={role}
          onEnterLobby={(hallId) => {
            const target = halls.find((h) => h.id === hallId);
            if (role === 'STAFF' && target && !isHallOwnedByMe(target)) {
              showToast('Lecturers can only enter the lobby they created.');
              return;
            }
            setActiveHallId(hallId);
          }}
          onCreateLobby={handleCreateLobby}
          onJoinByInvite={handleJoinLobbyByInvite}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'lecturer' && isActiveHallLecturer && (
        <LecturerControlModal
          role={role}
          accessToken={authSession?.accessToken ?? ''}
          currentUserId={authSession?.user.id ?? ''}
          currentUserName={avatarConfig.displayName || authSession?.user.displayName || ''}
          halls={halls}
          livePeers={livePeers}
          onSelectHall={(id) => {
            const target = halls.find((h) => h.id === id);
            if (target && !isHallOwnedByMe(target)) {
              showToast('Lecturers can only enter the lobby they created.');
              return;
            }
            setActiveHallId(id);
            setModal(null);
          }}
          onCreateHall={handleCreateHall}
          onArchiveHall={handleArchiveHall}
          onUpdateHall={handleUpdateHall}
          onSendLobbyAlert={handleSendLobbyAlert}
          onCallStudentToSpeak={handleCallStudentToSpeak}
          onEnterPrivateMeeting={(session) => {
            setActiveMeetingId(session.id);
            const [x, zp] = ZONE_META.MEETING_ROOM.spawn;
            setWalkGoal({ x, z: zp, token: Date.now() });
            setModal('meeting-board');
          }}
          onCreateOfficialRoom={handleCreateOfficialRoom}
          sessions={roomGroups}
          onClose={() => setModal(null)}
        />
      )}

      {/* Real-time Lobby Notification, Lecturer Call-to-Speak & Student Speak Request Banner */}
      {activeLobbyAlert && (
        <div
          style={{
            position: 'fixed',
            top: 'calc(60px + env(safe-area-inset-top, 0px))',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 80,
            width: 'min(420px, 92vw)',
            background:
              activeLobbyAlert.type === 'CALL_STUDENT' ||
              activeLobbyAlert.type === 'SPEAK_REQUEST'
                ? 'radial-gradient(120% 100% at 0% 0%, #fff3cc 0%, #ffffff 70%)'
                : '#ffffff',
            border:
              activeLobbyAlert.type === 'CALL_STUDENT' ||
              activeLobbyAlert.type === 'SPEAK_REQUEST'
                ? '2px solid #F5AA08'
                : '1.5px solid rgba(93, 138, 102, 0.45)',
            borderRadius: 20,
            padding: '12px 14px',
            boxShadow: '0 14px 36px rgba(30, 33, 31, 0.22)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 11,
                background:
                  activeLobbyAlert.type === 'CALL_STUDENT' ||
                  activeLobbyAlert.type === 'SPEAK_REQUEST'
                    ? 'rgba(245, 170, 8, 0.2)'
                    : 'rgba(93, 138, 102, 0.14)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <GraduationCap
                size={18}
                color={
                  activeLobbyAlert.type === 'CALL_STUDENT' ||
                  activeLobbyAlert.type === 'SPEAK_REQUEST'
                    ? '#B87C00'
                    : '#4E7C57'
                }
              />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#1E211F' }}>
                {activeLobbyAlert.type === 'CALL_STUDENT'
                  ? `Lecturer ${activeLobbyAlert.senderName} is calling you`
                  : activeLobbyAlert.type === 'SPEAK_REQUEST'
                    ? `${activeLobbyAlert.senderName} wants to speak with you`
                    : activeLobbyAlert.type === 'SPEAK_DECLINED'
                      ? `Lecturer ${activeLobbyAlert.senderName} is busy right now`
                      : `${activeHall.name} · ${activeLobbyAlert.senderName}`}
              </div>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: '#4F524C', marginTop: 2 }}>
                {activeLobbyAlert.message}
              </div>
            </div>
            <button
              onClick={() => setActiveLobbyAlert(null)}
              aria-label="Dismiss alert"
              style={{
                border: 'none',
                background: 'rgba(44,48,46,0.06)',
                color: '#3F4441',
                borderRadius: '50%',
                width: 26,
                height: 26,
                fontSize: 15,
                fontWeight: 700,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              ×
            </button>
          </div>
          {activeLobbyAlert.type === 'CALL_STUDENT' && (
            <button
              onClick={() => {
                setActiveLobbyAlert(null);
                enterLecturerRoomAndSit();
              }}
              style={{
                border: 'none',
                borderRadius: 999,
                padding: '9px 14px',
                fontSize: 13,
                fontWeight: 800,
                background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
                color: '#1E211F',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(245, 170, 8, 0.28)',
              }}
            >
              Go to Lecturer Room & Sit
            </button>
          )}
          {activeLobbyAlert.type === 'SPEAK_REQUEST' && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => {
                  const req = activeLobbyAlert;
                  setActiveLobbyAlert(null);
                  const sent = publishLobbySpeakRespond(stompClientRef.current, activeHall.id, {
                    senderName: avatarConfig.displayName || authSession?.user.displayName || 'Lecturer',
                    targetUserId: req.senderId,
                    targetName: req.senderName,
                    accepted: false,
                  });
                  if (!sent) showToast('Connect online to respond');
                }}
                style={{
                  flex: 1,
                  border: '1px solid rgba(44,48,46,0.14)',
                  borderRadius: 999,
                  padding: '9px 12px',
                  fontSize: 12.5,
                  fontWeight: 800,
                  background: '#F7F6F1',
                  color: '#3F4441',
                  cursor: 'pointer',
                }}
              >
                Decline
              </button>
              <button
                onClick={() => {
                  const req = activeLobbyAlert;
                  setActiveLobbyAlert(null);
                  const sent = publishLobbySpeakRespond(stompClientRef.current, activeHall.id, {
                    senderName: avatarConfig.displayName || authSession?.user.displayName || 'Lecturer',
                    targetUserId: req.senderId,
                    targetName: req.senderName,
                    accepted: true,
                  });
                  if (sent) {
                    showToast(`Let ${req.senderName} into the Lecturer Room!`);
                  } else {
                    showToast('Connect online to respond');
                  }
                }}
                style={{
                  flex: 1.4,
                  border: 'none',
                  borderRadius: 999,
                  padding: '9px 14px',
                  fontSize: 12.5,
                  fontWeight: 800,
                  background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
                  color: '#1E211F',
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(245, 170, 8, 0.28)',
                }}
              >
                Accept & Let In
              </button>
            </div>
          )}
        </div>
      )}

      {/* Waiting pill for student after sending speak request */}
      {speakRequestPending && !activeLobbyAlert && (
        <div
          style={{
            position: 'fixed',
            top: 'calc(60px + env(safe-area-inset-top, 0px))',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 75,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: '#ffffff',
            border: '1.5px solid #F5AA08',
            borderRadius: 999,
            padding: '7px 12px 7px 14px',
            boxShadow: '0 8px 22px rgba(30, 33, 31, 0.16)',
            fontSize: 12.5,
            fontWeight: 700,
            color: '#1E211F',
          }}
        >
          <GraduationCap size={15} color="#B87C00" />
          <span>Waiting for lecturer to accept...</span>
          <button
            onClick={() => setSpeakRequestPending(false)}
            aria-label="Cancel waiting"
            style={{
              border: 'none',
              background: 'rgba(44,48,46,0.08)',
              color: '#3F4441',
              borderRadius: '50%',
              width: 22,
              height: 22,
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              lineHeight: '22px',
              padding: 0,
            }}
          >
            ×
          </button>
        </div>
      )}

      {/* Student doorway prompt when lecturer is inside the Lecturer Room */}
      {showLecturerPrompt && !isActiveHallLecturer && !invitedToLecturerRoom && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 90,
            background: 'rgba(30, 33, 31, 0.28)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              width: 'min(360px, 92vw)',
              background: 'linear-gradient(180deg, #FDFBF5 0%, #F5F2E9 100%)',
              border: '1.5px solid rgba(245, 170, 8, 0.55)',
              borderRadius: 24,
              padding: '20px 18px 18px',
              boxShadow: '0 20px 48px rgba(30, 33, 31, 0.26)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  background: 'rgba(245, 170, 8, 0.18)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <GraduationCap size={21} color="#B87C00" />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#1E211F' }}>
                  Do you want to speak to the lecturer?
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: '#5A5D57', marginTop: 2 }}>
                  {lecturerInRoomPeer
                    ? `${lecturerInRoomPeer.displayName} is inside the Lecturer Room.`
                    : 'Your lobby lecturer is inside the room.'}
                </div>
              </div>
            </div>

            <input
              value={lecturerPromptNote}
              onChange={(e) => setLecturerPromptNote(e.target.value)}
              placeholder="Short note (optional)"
              maxLength={120}
              style={{
                border: '1px solid rgba(44,48,46,0.12)',
                borderRadius: 999,
                padding: '10px 14px',
                fontSize: 13,
                background: '#ffffff',
                color: '#1E211F',
                outline: 'none',
              }}
            />

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => {
                  setShowLecturerPrompt(false);
                  setLecturerPromptNote('');
                }}
                style={{
                  flex: 1,
                  border: '1px solid rgba(44,48,46,0.14)',
                  borderRadius: 999,
                  padding: '10px 14px',
                  fontSize: 13,
                  fontWeight: 800,
                  background: '#ffffff',
                  color: '#3F4441',
                  cursor: 'pointer',
                }}
              >
                No
              </button>
              <button
                onClick={() => {
                  const targetLecturerId = lecturerInRoomPeer?.userId || activeHall.createdBy;
                  const sent = publishLobbySpeakRequest(stompClientRef.current, activeHall.id, {
                    senderName: avatarConfig.displayName || authSession?.user.displayName || 'Student',
                    targetUserId: targetLecturerId,
                    message: lecturerPromptNote.trim() || undefined,
                  });
                  setShowLecturerPrompt(false);
                  setLecturerPromptNote('');
                  if (sent) {
                    setSpeakRequestPending(true);
                    showToast('Request sent to lecturer — waiting for approval...');
                  } else {
                    showToast('Connect online to notify the lecturer');
                  }
                }}
                style={{
                  flex: 1.4,
                  border: 'none',
                  borderRadius: 999,
                  padding: '10px 14px',
                  fontSize: 13,
                  fontWeight: 800,
                  background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
                  color: '#1E211F',
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(245, 170, 8, 0.28)',
                }}
              >
                Yes, Ask to Speak
              </button>
            </div>
          </div>
        </div>
      )}
      {renderLobbyInviteBanner()}
      {renderCallOverlays()}
      {/* In-app Permanent Account Deletion Confirmation Modal (Google Play Requirement) */}
      {showDeleteAccountModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 110,
            background: 'rgba(30, 33, 31, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              width: 'min(360px, 92vw)',
              background: 'linear-gradient(180deg, #FDFBF5 0%, #F5F2E9 100%)',
              border: '1.5px solid rgba(196,78,72,0.35)',
              borderRadius: 24,
              padding: '20px 18px 18px',
              boxShadow: '0 20px 48px rgba(30, 33, 31, 0.26)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  background: 'rgba(196,78,72,0.12)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Trash2 size={20} color="#B5403B" />
              </div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#1E211F' }}>
                  Delete Account?
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: '#5A5D57', marginTop: 2 }}>
                  This permanently deletes your profile, stats, exams, plans, and messages.
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                disabled={deleteAccountBusy}
                onClick={() => setShowDeleteAccountModal(false)}
                style={{
                  flex: 1,
                  border: '1px solid rgba(44,48,46,0.14)',
                  borderRadius: 999,
                  padding: '10px 14px',
                  fontSize: 13,
                  fontWeight: 800,
                  background: '#ffffff',
                  color: '#3F4441',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                disabled={deleteAccountBusy}
                onClick={async () => {
                  setDeleteAccountBusy(true);
                  try {
                    if (
                      authSession?.accessToken &&
                      !authSession.user.email.endsWith('@studyhub.local')
                    ) {
                      await deleteMyAccountApi(authSession.accessToken);
                    }
                    setShowDeleteAccountModal(false);
                    await handleGoogleSignOut({ skipRemote: true });
                    showToast('Your account and data were permanently deleted.');
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Failed to delete account');
                  } finally {
                    setDeleteAccountBusy(false);
                  }
                }}
                style={{
                  flex: 1.3,
                  border: 'none',
                  borderRadius: 999,
                  padding: '10px 14px',
                  fontSize: 13,
                  fontWeight: 800,
                  background: '#C44E48',
                  color: '#ffffff',
                  cursor: deleteAccountBusy ? 'wait' : 'pointer',
                  opacity: deleteAccountBusy ? 0.65 : 1,
                }}
              >
                {deleteAccountBusy ? 'Deleting...' : 'Delete Forever'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
