import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eraser,
  LogOut,
  Mic,
  MicOff,
  MonitorUp,
  Pen,
  Send,
  Trash2,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { DoubtTicket, RoomGroupSession } from '../world/types';

interface DoubtWhiteboardModalProps {
  mode: 'doubt' | 'meeting';
  activeMeeting?: RoomGroupSession | null;
  currentUserName?: string;
  isLobbyLecturer?: boolean;
  tickets: DoubtTicket[];
  onCreateTicket: (boothId: string, subject: string, title: string, desc: string) => DoubtTicket;
  onSendMessage: (ticketId: string, text: string) => void;
  onSendMeetingMessage?: (meetingId: string, text: string) => void;
  onToggleMuteAll?: (meetingId: string, muteAll: boolean) => void;
  onToggleAllowSpeaker?: (meetingId: string, memberName: string) => void;
  onLeaveMeeting?: () => void;
  onResolveTicket: (ticketId: string) => void;
  onClose: () => void;
}

const SWATCHES = ['#2c302e', '#3b6e8c', '#d98245', '#5d8a66'];

function WhiteboardPad() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [color, setColor] = useState(SWATCHES[0]);
  const [eraser, setEraser] = useState(false);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#fffcf7';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#e5dccb';
    for (let y = 24; y < canvas.height; y += 24) {
      for (let x = 24; x < canvas.width; x += 24) {
        ctx.beginPath();
        ctx.arc(x, y, 1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, []);

  const clearPad = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#fffcf7';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#e5dccb';
    for (let y = 24; y < canvas.height; y += 24) {
      for (let x = 24; x < canvas.width; x += 24) {
        ctx.beginPath();
        ctx.arc(x, y, 1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          background: 'var(--card)',
          border: '1.5px solid var(--border)',
          borderRadius: 10,
          padding: '6px 10px',
        }}
      >
        <button
          onClick={() => setEraser(false)}
          style={{
            border: !eraser ? '1.5px solid var(--slate)' : '1px solid transparent',
            background: !eraser ? 'rgba(59,110,140,0.14)' : 'transparent',
            borderRadius: 8,
            padding: 6,
            color: 'var(--ink)',
            display: 'flex',
          }}
        >
          <Pen size={16} />
        </button>
        <button
          onClick={() => setEraser(true)}
          style={{
            border: eraser ? '1.5px solid var(--slate)' : '1px solid transparent',
            background: eraser ? 'rgba(59,110,140,0.14)' : 'transparent',
            borderRadius: 8,
            padding: 6,
            color: 'var(--ink)',
            display: 'flex',
          }}
        >
          <Eraser size={16} />
        </button>
        <div style={{ width: 1, height: 18, background: 'var(--border)' }} />
        {SWATCHES.map((sw) => (
          <button
            key={sw}
            onClick={() => {
              setColor(sw);
              setEraser(false);
            }}
            style={{
              width: 20,
              height: 20,
              borderRadius: '50%',
              background: sw,
              border:
                color === sw && !eraser
                  ? '2.5px solid var(--ink)'
                  : '1.5px solid var(--border)',
            }}
          />
        ))}
        <button
          onClick={clearPad}
          style={{
            marginLeft: 'auto',
            border: 'none',
            background: 'transparent',
            color: 'var(--danger)',
            padding: 4,
            display: 'flex',
          }}
          title="Clear whiteboard"
        >
          <Trash2 size={16} />
        </button>
      </div>
      <canvas
        ref={canvasRef}
        onPointerDown={(e) => {
          drawing.current = true;
          const ctx = canvasRef.current?.getContext('2d');
          if (!ctx) return;
          const p = getPos(e);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = canvasRef.current?.getContext('2d');
          if (!ctx) return;
          const p = getPos(e);
          ctx.strokeStyle = eraser ? '#fffcf7' : color;
          ctx.lineWidth = eraser ? 16 : 3;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }}
        onPointerUp={() => {
          drawing.current = false;
        }}
        style={{
          flex: 1,
          minHeight: 260,
          width: '100%',
          borderRadius: 12,
          border: '1.5px solid var(--border)',
          background: '#fffcf7',
          touchAction: 'none',
          cursor: 'crosshair',
        }}
      />
    </div>
  );
}

/** Real browser WebRTC media controls (Mic, Camera, Screen Share) with automatic track cleanup. */
function useRoomMedia() {
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const micStreamRef = useRef<MediaStream | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const stopStream = (ref: React.MutableRefObject<MediaStream | null>) => {
    ref.current?.getTracks().forEach((t) => t.stop());
    ref.current = null;
  };

  useEffect(() => {
    return () => {
      stopStream(micStreamRef);
      stopStream(camStreamRef);
      stopStream(screenStreamRef);
    };
  }, []);

  const toggleMic = async () => {
    setMediaError(null);
    if (micOn) {
      stopStream(micStreamRef);
      setMicOn(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      setMicOn(true);
    } catch {
      setMediaError('Microphone access was blocked or no mic was detected.');
    }
  };

  const toggleCam = async () => {
    setMediaError(null);
    if (camOn) {
      stopStream(camStreamRef);
      setCamOn(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      camStreamRef.current = stream;
      setCamOn(true);
    } catch {
      setMediaError('Camera access was blocked or no camera was detected.');
    }
  };

  const toggleScreen = async () => {
    setMediaError(null);
    if (screenOn) {
      stopStream(screenStreamRef);
      setScreenOn(false);
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      setMediaError(
        'Screen sharing is not supported inside the mobile app yet. Use Camera to show your notes instead.',
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        stopStream(screenStreamRef);
        setScreenOn(false);
      });
      screenStreamRef.current = stream;
      setScreenOn(true);
    } catch {
      setMediaError('Screen share was cancelled or blocked by the browser.');
    }
  };

  const forceMuteMic = () => {
    stopStream(micStreamRef);
    setMicOn(false);
  };

  return {
    micOn,
    camOn,
    screenOn,
    mediaError,
    camStreamRef,
    screenStreamRef,
    toggleMic,
    toggleCam,
    toggleScreen,
    forceMuteMic,
  };
}

function StreamVideo({
  stream,
  muted,
  mirror,
  style,
}: {
  stream: MediaStream | null;
  muted?: boolean;
  mirror?: boolean;
  style?: React.CSSProperties;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
    }
  }, [stream]);
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      style={{
        width: '100%',
        height: '100%',
        objectFit: mirror ? 'cover' : 'contain',
        transform: mirror ? 'scaleX(-1)' : undefined,
        background: '#1e2428',
        borderRadius: 10,
        ...style,
      }}
    />
  );
}

function MediaControlsBar({
  micOn,
  camOn,
  screenOn,
  mediaError,
  micDisabled = false,
  micDisabledLabel,
  onToggleMic,
  onToggleCam,
  onToggleScreen,
  hostExtra,
}: {
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
  mediaError: string | null;
  micDisabled?: boolean;
  micDisabledLabel?: string;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onToggleScreen: () => void;
  hostExtra?: React.ReactNode;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 7,
          flexWrap: 'wrap',
          background: '#fff',
          border: '1px solid rgba(44,48,46,0.08)',
          borderRadius: 16,
          padding: '8px 10px',
          boxShadow: '0 4px 12px rgba(44,48,46,0.04)',
        }}
      >
        <button
          onClick={onToggleMic}
          disabled={micDisabled}
          style={{
            border: 'none',
            borderRadius: 999,
            padding: '7px 13px',
            fontWeight: 700,
            fontSize: 12,
            background: micDisabled
              ? 'rgba(196,78,72,0.12)'
              : micOn
                ? 'var(--sage)'
                : '#f3f1ea',
            color: micDisabled ? 'var(--danger)' : micOn ? '#fff' : '#1E211F',
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            opacity: micDisabled ? 0.85 : 1,
            cursor: micDisabled ? 'not-allowed' : 'pointer',
          }}
        >
          {micOn ? <Mic size={14} /> : <MicOff size={14} />}
          {micDisabled ? (micDisabledLabel ?? 'Muted by host') : micOn ? 'Mic On' : 'Mic'}
        </button>
        <button
          onClick={onToggleCam}
          style={{
            border: 'none',
            borderRadius: 999,
            padding: '7px 13px',
            fontWeight: 700,
            fontSize: 12,
            background: camOn ? 'var(--slate)' : '#f3f1ea',
            color: camOn ? '#fff' : '#1E211F',
            display: 'flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          {camOn ? <Video size={14} /> : <VideoOff size={14} />}
          {camOn ? 'Cam On' : 'Camera'}
        </button>
        <button
          onClick={onToggleScreen}
          style={{
            border: 'none',
            borderRadius: 999,
            padding: '7px 13px',
            fontWeight: 700,
            fontSize: 12,
            background: screenOn ? 'var(--terracotta)' : '#f3f1ea',
            color: screenOn ? '#fff' : '#1E211F',
            display: 'flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <MonitorUp size={14} />
          {screenOn ? 'Stop Share' : 'Share'}
        </button>
        {hostExtra && (
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {hostExtra}
          </div>
        )}
      </div>
      {mediaError && (
        <div style={{ fontSize: 11.5, color: 'var(--danger)', fontWeight: 600, paddingLeft: 4 }}>
          {mediaError}
        </div>
      )}
    </div>
  );
}

export function DoubtWhiteboardModal({
  mode,
  activeMeeting,
  currentUserName = 'Study Learner',
  isLobbyLecturer = false,
  tickets,
  onCreateTicket,
  onSendMessage,
  onSendMeetingMessage,
  onToggleMuteAll,
  onToggleAllowSpeaker,
  onLeaveMeeting,
  onResolveTicket,
  onClose,
}: DoubtWhiteboardModalProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showAsk, setShowAsk] = useState(false);
  const [boothId, setBoothId] = useState('doubt-booth-1');
  const [subject, setSubject] = useState('Math');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [chatText, setChatText] = useState('');
  const [stageTab, setStageTab] = useState<'board' | 'screen'>('board');

  const media = useRoomMedia();
  const isMeetingHost = mode === 'meeting' && (activeMeeting?.myStatus === 'HOST' || isLobbyLecturer);
  const muteAllActive = Boolean(activeMeeting?.muteAll);
  const allowedList = activeMeeting?.allowedSpeakers ?? [];
  const amAllowedToSpeak =
    mode !== 'meeting' ||
    !activeMeeting ||
    isMeetingHost ||
    !muteAllActive ||
    allowedList.some((n) => n.toLowerCase() === currentUserName.trim().toLowerCase());

  useEffect(() => {
    if (!amAllowedToSpeak && media.micOn) {
      media.forceMuteMic();
    }
  }, [amAllowedToSpeak, media]);

  useEffect(() => {
    if (media.screenOn) setStageTab('screen');
    else setStageTab('board');
  }, [media.screenOn]);

  const active = tickets.find((t) => t.id === activeId) ?? null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(30, 33, 31, 0.38)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 55,
        padding: 14,
      }}
    >
      <div
        style={{
          width: 'min(920px, 100%)',
          maxHeight: '90dvh',
          background:
            'radial-gradient(115% 65% at 12% 0%, #f1e6b8 0%, rgba(241,230,184,0) 60%), radial-gradient(105% 70% at 92% 4%, #dceadf 0%, rgba(220,234,223,0) 58%), linear-gradient(180deg, #f4f1e6 0%, #eceee8 52%, #e6ebe3 100%)',
          border: '1px solid rgba(44, 48, 46, 0.08)',
          borderRadius: 24,
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          overflow: 'hidden',
          boxShadow: '0 20px 50px rgba(30, 33, 31, 0.18)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 800, color: '#1E211F', letterSpacing: '-0.02em' }}>
              {mode === 'meeting'
                ? activeMeeting
                  ? activeMeeting.title
                  : 'Meeting'
                : active
                  ? active.title
                  : 'Doubts'}
            </h2>
            {mode === 'meeting' && activeMeeting && (
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                <Users size={12} />
                <span>
                  {activeMeeting.approvedMembers.length}/{activeMeeting.maxMembers} seated:{' '}
                  <strong>{activeMeeting.approvedMembers.join(', ')}</strong>
                </span>
                {activeMeeting.inviteCode && (
                  <span className="mono-timer" style={{ padding: '1px 6px', borderRadius: 5, background: 'rgba(44,48,46,0.08)' }}>
                    {activeMeeting.inviteCode}
                  </span>
                )}
              </div>
            )}
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            {mode === 'doubt' && !active && (
              <button
                onClick={() => setShowAsk((v) => !v)}
                style={{
                  background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
                  color: '#1E211F',
                  border: 'none',
                  borderRadius: 999,
                  padding: '8px 16px',
                  fontSize: 13,
                  fontWeight: 700,
                  boxShadow: '0 4px 12px rgba(245,170,8,0.22)',
                }}
              >
                {showAsk ? 'Cancel' : 'Ask Doubt'}
              </button>
            )}
            {mode === 'doubt' && active && (
              <button
                onClick={() => {
                  onResolveTicket(active.id);
                  setActiveId(null);
                }}
                style={{
                  background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
                  color: '#1E211F',
                  border: 'none',
                  borderRadius: 999,
                  padding: '8px 14px',
                  fontSize: 12.5,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <CheckCircle2 size={15} /> Solved
              </button>
            )}
            {mode === 'meeting' && activeMeeting && onLeaveMeeting && (
              <button
                onClick={onLeaveMeeting}
                style={{
                  border: '1px solid rgba(196,78,72,0.28)',
                  background: '#fff',
                  color: 'var(--danger)',
                  borderRadius: 999,
                  padding: '6px 12px',
                  fontSize: 12,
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
              title={mode === 'meeting' ? 'Minimize to 3D room' : 'Close'}
              style={{
                border: '1px solid rgba(44, 48, 46, 0.08)',
                background: '#fff',
                borderRadius: 999,
                width: 34,
                height: 34,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 2px 8px rgba(44,48,46,0.05)',
              }}
            >
              <X size={17} color="#1E211F" />
            </button>
          </div>
        </div>

        {/* Live Voice / Camera / Screen-Share Controls in BOTH Meetings & Discussions */}
        {(mode === 'meeting' || active !== null) && (
          <MediaControlsBar
            micOn={media.micOn}
            camOn={media.camOn}
            screenOn={media.screenOn}
            mediaError={media.mediaError}
            micDisabled={!amAllowedToSpeak}
            micDisabledLabel="Muted by host"
            onToggleMic={media.toggleMic}
            onToggleCam={media.toggleCam}
            onToggleScreen={media.toggleScreen}
            hostExtra={
              isMeetingHost && activeMeeting && onToggleMuteAll ? (
                <button
                  onClick={() => onToggleMuteAll(activeMeeting.id, !muteAllActive)}
                  style={{
                    border: 'none',
                    borderRadius: 999,
                    padding: '7px 13px',
                    fontWeight: 700,
                    fontSize: 12,
                    background: muteAllActive
                      ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)'
                      : 'rgba(196,78,72,0.12)',
                    color: muteAllActive ? '#1E211F' : 'var(--danger)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  {muteAllActive ? <Mic size={14} /> : <MicOff size={14} />}
                  {muteAllActive ? 'Allow All' : 'Mute All'}
                </button>
              ) : undefined
            }
          />
        )}

        {mode === 'meeting' ? (
          <div
            style={{
              flex: 1,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: 12,
              minHeight: 320,
              overflow: 'auto',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minHeight: 260 }}>
              {media.screenOn && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    onClick={() => setStageTab('screen')}
                    style={{
                      border: `1px solid ${stageTab === 'screen' ? 'var(--terracotta)' : 'var(--border)'}`,
                      background: stageTab === 'screen' ? 'rgba(217,130,69,0.16)' : '#fff',
                      borderRadius: 999,
                      padding: '4px 12px',
                      fontSize: 11.5,
                      fontWeight: 700,
                    }}
                  >
                    Shared Screen
                  </button>
                  <button
                    onClick={() => setStageTab('board')}
                    style={{
                      border: `1px solid ${stageTab === 'board' ? 'var(--slate)' : 'var(--border)'}`,
                      background: stageTab === 'board' ? 'rgba(59,110,140,0.14)' : '#fff',
                      borderRadius: 999,
                      padding: '4px 12px',
                      fontSize: 11.5,
                      fontWeight: 700,
                    }}
                  >
                    Whiteboard
                  </button>
                </div>
              )}
              {media.screenOn && stageTab === 'screen' ? (
                <div style={{ flex: 1, minHeight: 240, borderRadius: 16, overflow: 'hidden', border: '1.5px solid var(--terracotta)' }}>
                  <StreamVideo stream={media.screenStreamRef.current} muted />
                </div>
              ) : (
                <div style={{ flex: 1, minHeight: 240 }}>
                  <WhiteboardPad />
                </div>
              )}
            </div>

            {/* Right Panel: Camera, Host Mic Permissions & Meeting Chat */}
            <div
              style={{
                background: '#fff',
                border: '1px solid rgba(44,48,46,0.08)',
                borderRadius: 18,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                minHeight: 260,
                maxHeight: '60dvh',
                overflow: 'hidden',
              }}
            >
              {media.camOn && (
                <div style={{ height: 128, borderRadius: 12, overflow: 'hidden', flexShrink: 0 }}>
                  <StreamVideo stream={media.camStreamRef.current} muted mirror />
                </div>
              )}

              {/* Participants & Host Speaker Controls */}
              {activeMeeting && (
                <div
                  style={{
                    background: '#faf9f5',
                    borderRadius: 12,
                    padding: '8px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                    maxHeight: 130,
                    overflowY: 'auto',
                    flexShrink: 0,
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#73766E' }}>
                    Participants ({activeMeeting.approvedMembers.length}/{activeMeeting.maxMembers})
                  </div>
                  {activeMeeting.approvedMembers.map((member, idx) => {
                    const isMemberHost = member.toLowerCase() === activeMeeting.hostName.toLowerCase();
                    const canSpeak =
                      isMemberHost ||
                      !muteAllActive ||
                      allowedList.some((n) => n.toLowerCase() === member.toLowerCase());
                    return (
                      <div
                        key={`${member}-${idx}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          fontSize: 12,
                          gap: 6,
                        }}
                      >
                        <span style={{ fontWeight: isMemberHost ? 700 : 500, color: '#1E211F' }}>
                          {member}
                          {isMemberHost ? ' (Host)' : ''}
                        </span>
                        {isMeetingHost && !isMemberHost && onToggleAllowSpeaker ? (
                          <button
                            onClick={() => onToggleAllowSpeaker(activeMeeting.id, member)}
                            style={{
                              border: 'none',
                              borderRadius: 999,
                              padding: '3px 9px',
                              fontSize: 10.5,
                              fontWeight: 700,
                              background: canSpeak ? 'rgba(93,138,102,0.16)' : 'rgba(196,78,72,0.14)',
                              color: canSpeak ? '#4E7C57' : 'var(--danger)',
                            }}
                          >
                            {canSpeak ? 'Can Speak' : 'Allow Mic'}
                          </button>
                        ) : (
                          <span style={{ fontSize: 10.5, fontWeight: 600, color: canSpeak ? '#4E7C57' : 'var(--danger)' }}>
                            {canSpeak ? 'Mic ok' : 'Muted'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Meeting Chat */}
              <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, minHeight: 80 }}>
                {(activeMeeting?.messages ?? []).length === 0 ? (
                  <div style={{ fontSize: 11.5, color: '#8A8D84', textAlign: 'center', marginTop: 12 }}>
                    No messages yet.
                  </div>
                ) : (
                  (activeMeeting?.messages ?? []).map((m) => (
                    <div
                      key={m.id}
                      style={{
                        alignSelf: m.sender === 'me' ? 'flex-end' : 'flex-start',
                        background: m.sender === 'me' ? 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)' : '#f3f1ea',
                        color: '#1E211F',
                        borderRadius: 12,
                        padding: '6px 10px',
                        fontSize: 12.5,
                        maxWidth: '88%',
                      }}
                    >
                      {m.text}
                    </div>
                  ))
                )}
              </div>

              {activeMeeting && onSendMeetingMessage && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!chatText.trim()) return;
                    onSendMeetingMessage(activeMeeting.id, chatText.trim());
                    setChatText('');
                  }}
                  style={{ display: 'flex', gap: 6 }}
                >
                  <input
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Message meeting..."
                    style={{
                      flex: 1,
                      border: '1px solid rgba(44,48,46,0.1)',
                      borderRadius: 999,
                      padding: '8px 12px',
                      background: '#faf9f5',
                      fontSize: 12.5,
                      outline: 'none',
                    }}
                  />
                  <button
                    type="submit"
                    style={{
                      border: 'none',
                      background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
                      color: '#1E211F',
                      borderRadius: 999,
                      width: 36,
                      height: 36,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Send size={15} />
                  </button>
                </form>
              )}
            </div>
          </div>
        ) : active ? (
          <div
            style={{
              flex: 1,
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1.5fr) minmax(240px, 1fr)',
              gap: 14,
              minHeight: 340,
              overflow: 'hidden',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
              {media.screenOn && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    onClick={() => setStageTab('screen')}
                    style={{
                      border: `1px solid ${stageTab === 'screen' ? 'var(--terracotta)' : 'var(--border)'}`,
                      background: stageTab === 'screen' ? 'rgba(217,130,69,0.16)' : '#fff',
                      borderRadius: 8,
                      padding: '4px 10px',
                      fontSize: 11.5,
                      fontWeight: 700,
                    }}
                  >
                    Shared Screen
                  </button>
                  <button
                    onClick={() => setStageTab('board')}
                    style={{
                      border: `1px solid ${stageTab === 'board' ? 'var(--slate)' : 'var(--border)'}`,
                      background: stageTab === 'board' ? 'rgba(59,110,140,0.14)' : '#fff',
                      borderRadius: 8,
                      padding: '4px 10px',
                      fontSize: 11.5,
                      fontWeight: 700,
                    }}
                  >
                    Whiteboard
                  </button>
                </div>
              )}
              {media.screenOn && stageTab === 'screen' ? (
                <div style={{ flex: 1, minHeight: 260, borderRadius: 12, overflow: 'hidden', border: '1.5px solid var(--terracotta)' }}>
                  <StreamVideo stream={media.screenStreamRef.current} muted />
                </div>
              ) : (
                <WhiteboardPad />
              )}
            </div>
            <div
              style={{
                background: 'var(--card)',
                border: '1.5px solid var(--border)',
                borderRadius: 12,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                overflow: 'hidden',
              }}
            >
              {media.camOn && (
                <div style={{ height: 118, borderRadius: 10, overflow: 'hidden', flexShrink: 0 }}>
                  <StreamVideo stream={media.camStreamRef.current} muted mirror />
                </div>
              )}
              <div
                style={{
                  background: 'var(--card-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: 10,
                  fontSize: 13,
                }}
              >
                {active.description}
              </div>
              <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {active.messages.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: m.sender === 'me' ? 'flex-end' : 'flex-start',
                      background: m.sender === 'me' ? 'var(--slate)' : 'var(--card-elevated)',
                      color: m.sender === 'me' ? '#fff' : 'var(--ink)',
                      border: `1px solid ${m.sender === 'me' ? 'var(--slate)' : 'var(--border)'}`,
                      borderRadius: 10,
                      padding: '6px 10px',
                      fontSize: 13,
                      maxWidth: '88%',
                    }}
                  >
                    {m.text}
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatText.trim()) return;
                  onSendMessage(active.id, chatText.trim());
                  setChatText('');
                }}
                style={{ display: 'flex', gap: 6 }}
              >
                <input
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Write a step or reply..."
                  style={{
                    flex: 1,
                    border: '1.5px solid var(--border)',
                    borderRadius: 10,
                    padding: '8px 10px',
                    background: 'var(--card-elevated)',
                  }}
                />
                <button
                  type="submit"
                  style={{
                    border: 'none',
                    background: 'var(--slate)',
                    color: '#fff',
                    borderRadius: 10,
                    padding: '0 12px',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <Send size={16} />
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {showAsk && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!title.trim()) return;
                  const created = onCreateTicket(
                    boothId,
                    subject.trim() || 'General',
                    title.trim(),
                    desc.trim() || title.trim(),
                  );
                  setActiveId(created.id);
                  setShowAsk(false);
                  setTitle('');
                  setDesc('');
                }}
                style={{
                  background: '#fff',
                  border: '1px solid rgba(44, 48, 46, 0.06)',
                  borderRadius: 20,
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  boxShadow: '0 4px 14px rgba(44,48,46,0.04)',
                }}
              >
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Subject"
                    style={{
                      flex: 1,
                      border: '1px solid rgba(44,48,46,0.08)',
                      borderRadius: 999,
                      padding: '10px 14px',
                      background: '#faf9f5',
                      outline: 'none',
                      fontSize: 13,
                    }}
                  />
                  <select
                    value={boothId}
                    onChange={(e) => setBoothId(e.target.value)}
                    style={{
                      border: '1px solid rgba(44,48,46,0.08)',
                      borderRadius: 999,
                      padding: '0 14px',
                      background: '#faf9f5',
                      fontWeight: 600,
                      outline: 'none',
                    }}
                  >
                    <option value="doubt-booth-1">Booth 1</option>
                    <option value="doubt-booth-2">Booth 2</option>
                    <option value="doubt-booth-3">Booth 3</option>
                  </select>
                </div>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Title"
                  style={{
                    border: '1px solid rgba(44,48,46,0.08)',
                    borderRadius: 999,
                    padding: '10px 14px',
                    background: '#faf9f5',
                    outline: 'none',
                    fontSize: 13,
                  }}
                />
                <textarea
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  rows={2}
                  placeholder="Write your doubt..."
                  style={{
                    border: '1px solid rgba(44,48,46,0.08)',
                    borderRadius: 16,
                    padding: '10px 14px',
                    background: '#faf9f5',
                    outline: 'none',
                    fontSize: 13,
                    resize: 'none',
                  }}
                />
                <button
                  type="submit"
                  style={{
                    width: '100%',
                    background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
                    color: '#1E211F',
                    border: 'none',
                    borderRadius: 999,
                    height: 44,
                    fontWeight: 700,
                    fontSize: 13.5,
                    boxShadow: '0 6px 16px rgba(245,170,8,0.22)',
                  }}
                >
                  Post Doubt
                </button>
              </form>
            )}
            {tickets.length === 0 ? (
              <div style={{ padding: 32, textAlign: 'center', color: '#73766E', fontSize: 13 }}>
                No doubts yet. Tap <strong>Ask Doubt</strong> to start.
              </div>
            ) : (
              tickets.map((t) => (
                <div
                  key={t.id}
                  style={{
                    background: 'var(--card-elevated)',
                    border: '1.5px solid var(--border)',
                    borderRadius: 12,
                    padding: 12,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--terracotta)' }}>
                      {t.subject} · {t.boothId} · {t.status}
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 700 }}>{t.title}</div>
                  </div>
                  <button
                    onClick={() => setActiveId(t.id)}
                    style={{
                      background: 'var(--sage)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: 10,
                      padding: '8px 14px',
                      fontWeight: 700,
                    }}
                  >
                    Open Booth
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
