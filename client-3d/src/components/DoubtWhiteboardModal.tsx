import type { Client } from '@stomp/stompjs';
import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eraser,
  LogOut,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Pen,
  Send,
  Trash2,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import {
  clearWhiteboardApi,
  fetchWhiteboardStrokesApi,
  publishWhiteboardStroke,
  subscribeWhiteboardStrokes,
} from '../net/roomSync';
import { RtcRemotePeer, StompWebRtcRoom } from '../net/webrtcRoom';
import { DoubtTicket, RoomGroupSession } from '../world/types';

interface DoubtWhiteboardModalProps {
  mode: 'doubt' | 'meeting';
  activeMeeting?: RoomGroupSession | null;
  currentUserName?: string;
  myUserId?: string;
  accessToken?: string;
  stompClient?: Client | null;
  stompStatus?: 'offline' | 'connecting' | 'live';
  isLobbyLecturer?: boolean;
  tickets: DoubtTicket[];
  onCreateTicket: (
    boothId: string,
    subject: string,
    title: string,
    desc: string,
  ) => Promise<DoubtTicket> | DoubtTicket;
  onSendMessage: (ticketId: string, text: string) => void;
  onSendMeetingMessage?: (meetingId: string, text: string) => void;
  onToggleMuteAll?: (meetingId: string, muteAll: boolean) => void;
  onToggleAllowSpeaker?: (meetingId: string, memberName: string) => void;
  onLeaveMeeting?: () => void;
  onResolveTicket: (ticketId: string) => void;
  onClose: () => void;
}

const SWATCHES = ['#2c302e', '#3b6e8c', '#d98245', '#5d8a66'];

function drawStrokeSegment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function paintGridBg(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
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
}

function WhiteboardPad({
  roomKey,
  accessToken,
  stompClient,
  stompStatus,
}: {
  roomKey: string | null;
  accessToken?: string;
  stompClient?: Client | null;
  stompStatus?: 'offline' | 'connecting' | 'live';
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const lastPos = useRef<{ x: number; y: number } | null>(null);
  const [color, setColor] = useState(SWATCHES[0]);
  const [eraser, setEraser] = useState(false);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = canvas.offsetWidth || 480;
    canvas.height = canvas.offsetHeight || 280;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    paintGridBg(canvas, ctx);

    if (!roomKey) return;
    let cancelled = false;
    if (accessToken) {
      fetchWhiteboardStrokesApi(accessToken, roomKey)
        .then((strokes) => {
          if (cancelled) return;
          const c = canvasRef.current;
          const cx = c?.getContext('2d');
          if (!c || !cx) return;
          for (const s of strokes) {
            const p = s.strokePayload;
            if (p && typeof p.x1 === 'number' && typeof p.y1 === 'number' && typeof p.x2 === 'number' && typeof p.y2 === 'number') {
              drawStrokeSegment(cx, p.x1, p.y1, p.x2, p.y2, p.color || '#2c302e', p.width || 3);
            }
          }
        })
        .catch(() => {});
    }

    const unsub = subscribeWhiteboardStrokes(stompClient ?? null, roomKey, (ev) => {
      const c = canvasRef.current;
      const cx = c?.getContext('2d');
      if (!c || !cx) return;
      if ('clear' in ev && ev.clear) {
        paintGridBg(c, cx);
        return;
      }
      if ('strokePayload' in ev && ev.strokePayload) {
        const p = ev.strokePayload;
        if (typeof p.x1 === 'number' && typeof p.y1 === 'number' && typeof p.x2 === 'number' && typeof p.y2 === 'number') {
          drawStrokeSegment(cx, p.x1, p.y1, p.x2, p.y2, p.color || '#2c302e', p.width || 3);
        }
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [roomKey, accessToken, stompClient, stompStatus]);

  const clearPad = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    paintGridBg(canvas, ctx);
    if (roomKey && accessToken) {
      void clearWhiteboardApi(accessToken, roomKey);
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
          const p = getPos(e);
          lastPos.current = p;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = canvasRef.current?.getContext('2d');
          if (!ctx) return;
          const p = getPos(e);
          const prev = lastPos.current ?? p;
          const strokeColor = eraser ? '#fffcf7' : color;
          const strokeWidth = eraser ? 16 : 3;
          drawStrokeSegment(ctx, prev.x, prev.y, p.x, p.y, strokeColor, strokeWidth);
          if (roomKey) {
            publishWhiteboardStroke(stompClient ?? null, roomKey, {
              x1: Math.round(prev.x),
              y1: Math.round(prev.y),
              x2: Math.round(p.x),
              y2: Math.round(p.y),
              color: strokeColor,
              width: strokeWidth,
            });
          }
          lastPos.current = p;
        }}
        onPointerUp={() => {
          drawing.current = false;
          lastPos.current = null;
        }}
        onPointerCancel={() => {
          drawing.current = false;
          lastPos.current = null;
        }}
        onPointerLeave={() => {
          drawing.current = false;
          lastPos.current = null;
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

/** Real cross-device WebRTC media controls (Mic, Camera, Screen Share) with STOMP signaling. */
function useRoomMedia(opts: {
  roomKey: string | null;
  stompClient?: Client | null;
  stompStatus?: 'offline' | 'connecting' | 'live';
  myUserId?: string;
  myDisplayName: string;
}) {
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [remotePeers, setRemotePeers] = useState<RtcRemotePeer[]>([]);

  const micStreamRef = useRef<MediaStream | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const rtcRef = useRef<StompWebRtcRoom | null>(null);
  const epochRef = useRef(0);
  const mountedRef = useRef(true);

  const stopStream = (ref: React.MutableRefObject<MediaStream | null>) => {
    ref.current?.getTracks().forEach((t) => t.stop());
    ref.current = null;
  };

  const syncRtcFromRefs = () => {
    rtcRef.current?.setLocalTracks({
      micTrack: micStreamRef.current?.getAudioTracks()[0] ?? null,
      camTrack: camStreamRef.current?.getVideoTracks()[0] ?? null,
      screenTrack: screenStreamRef.current?.getVideoTracks()[0] ?? null,
      micOn: Boolean(micStreamRef.current),
      camOn: Boolean(camStreamRef.current),
      screenOn: Boolean(screenStreamRef.current),
    });
  };

  // Stop local tracks whenever switching rooms so camera/mic never leak silently into a new room
  useEffect(() => {
    epochRef.current += 1;
    stopStream(micStreamRef);
    stopStream(camStreamRef);
    stopStream(screenStreamRef);
    setMicOn(false);
    setCamOn(false);
    setScreenOn(false);
    setMediaError(null);
  }, [opts.roomKey]);

  useEffect(() => {
    if (!opts.roomKey || !opts.stompClient || !opts.stompClient.connected || opts.stompStatus === 'offline' || !opts.myUserId) {
      setRemotePeers([]);
      return;
    }
    const room = new StompWebRtcRoom({
      stomp: opts.stompClient,
      roomKey: opts.roomKey,
      myUserId: opts.myUserId,
      myDisplayName: opts.myDisplayName,
      onPeersChange: setRemotePeers,
    });
    rtcRef.current = room;
    room.start();
    syncRtcFromRefs();
    return () => {
      rtcRef.current = null;
      room.dispose();
    };
  }, [opts.roomKey, opts.stompClient, opts.stompStatus, opts.myUserId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      epochRef.current += 1;
      stopStream(micStreamRef);
      stopStream(camStreamRef);
      stopStream(screenStreamRef);
    };
  }, []);

  const toggleMic = async () => {
    setMediaError(null);
    if (micStreamRef.current) {
      stopStream(micStreamRef);
      setMicOn(false);
      syncRtcFromRefs();
      return;
    }
    const myEpoch = epochRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current || epochRef.current !== myEpoch) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      micStreamRef.current = stream;
      setMicOn(true);
      syncRtcFromRefs();
    } catch {
      if (mountedRef.current) {
        setMediaError('Microphone access was blocked or no mic was detected.');
      }
    }
  };

  const toggleCam = async () => {
    setMediaError(null);
    if (camStreamRef.current) {
      stopStream(camStreamRef);
      setCamOn(false);
      syncRtcFromRefs();
      return;
    }
    const myEpoch = epochRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (!mountedRef.current || epochRef.current !== myEpoch) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      camStreamRef.current = stream;
      setCamOn(true);
      syncRtcFromRefs();
    } catch {
      if (mountedRef.current) {
        setMediaError('Camera access was blocked or no camera was detected.');
      }
    }
  };

  const toggleScreen = async () => {
    setMediaError(null);
    if (screenStreamRef.current) {
      stopStream(screenStreamRef);
      setScreenOn(false);
      syncRtcFromRefs();
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      setMediaError(
        'Phone screen sharing isn’t supported inside the Android app yet — you can view others’ shared screens here, or tap Camera to show your notes.',
      );
      return;
    }
    const myEpoch = epochRef.current;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      if (!mountedRef.current || epochRef.current !== myEpoch) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (!mountedRef.current || epochRef.current !== myEpoch) return;
        stopStream(screenStreamRef);
        setScreenOn(false);
        syncRtcFromRefs();
      });
      screenStreamRef.current = stream;
      setScreenOn(true);
      syncRtcFromRefs();
    } catch {
      if (mountedRef.current) {
        setMediaError('Screen share was cancelled or blocked by the browser.');
      }
    }
  };

  const forceMuteMic = () => {
    stopStream(micStreamRef);
    setMicOn(false);
    syncRtcFromRefs();
  };

  return {
    micOn,
    camOn,
    screenOn,
    mediaError,
    remotePeers,
    camStreamRef,
    screenStreamRef,
    toggleMic,
    toggleCam,
    toggleScreen,
    forceMuteMic,
  };
}

function RemoteAudioSink({ stream }: { stream: MediaStream | null }) {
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

function StreamVideo({
  stream,
  muted,
  mirror,
  style,
  onExpand,
  expandLabel,
}: {
  stream: MediaStream | null;
  muted?: boolean;
  mirror?: boolean;
  style?: React.CSSProperties;
  onExpand?: () => void;
  expandLabel?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    if (stream) {
      void el.play().catch(() => {});
    }
  }, [stream]);
  return (
    <div
      onClick={onExpand}
      role={onExpand ? 'button' : undefined}
      tabIndex={onExpand ? 0 : undefined}
      aria-label={onExpand ? `Expand ${expandLabel ?? 'video'} to full screen` : undefined}
      onKeyDown={
        onExpand
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onExpand();
              }
            }
          : undefined
      }
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        cursor: onExpand ? 'zoom-in' : undefined,
        background: '#1e2428',
        borderRadius: 10,
        overflow: 'hidden',
      }}
    >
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
          display: 'block',
          ...style,
        }}
      />
      {onExpand && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExpand();
          }}
          title="Full screen"
          aria-label={`Full screen ${expandLabel ?? 'video'}`}
          style={{
            position: 'absolute',
            top: 6,
            right: 6,
            border: '1px solid rgba(255,255,255,0.28)',
            background: 'rgba(18, 22, 26, 0.68)',
            color: '#fff',
            borderRadius: 8,
            padding: '5px 7px',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontSize: 10.5,
            fontWeight: 700,
            cursor: 'pointer',
            zIndex: 2,
          }}
        >
          <Maximize2 size={13} />
        </button>
      )}
    </div>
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
  myUserId,
  accessToken,
  stompClient,
  stompStatus,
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

  const active = tickets.find((t) => t.id === activeId) ?? null;
  const boardRoomKey =
    mode === 'meeting' && activeMeeting
      ? `${activeMeeting.kind === 'CO_STUDY' ? 'costudy' : 'meeting'}-${activeMeeting.id}`
      : active
        ? `doubt-${active.id}`
        : null;

  const media = useRoomMedia({
    roomKey: boardRoomKey,
    stompClient,
    stompStatus,
    myUserId,
    myDisplayName: currentUserName,
  });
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

  const remoteScreenPeer = media.remotePeers.find((rp) => rp.screenOn && rp.videoStream) ?? null;
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  useEffect(() => {
    if (media.screenOn || remoteScreenPeer) setStageTab('screen');
    else setStageTab('board');
  }, [media.screenOn, remoteScreenPeer?.userId]);

  const expandedMedia = (() => {
    if (!expandedKey) return null;
    if (expandedKey === 'local-screen' && media.screenOn) {
      return {
        stream: media.screenStreamRef.current,
        label: 'Your Screen',
        mirror: false,
      };
    }
    if (expandedKey === 'local-cam' && media.camOn) {
      return {
        stream: media.camStreamRef.current,
        label: 'Your Camera',
        mirror: true,
      };
    }
    if (expandedKey.startsWith('remote-screen-')) {
      const uid = expandedKey.slice('remote-screen-'.length);
      const rp = media.remotePeers.find((p) => p.userId === uid && p.screenOn && p.videoStream);
      if (rp) {
        return {
          stream: rp.videoStream,
          label: `${rp.displayName}'s Screen`,
          mirror: false,
        };
      }
    }
    if (expandedKey.startsWith('remote-cam-')) {
      const uid = expandedKey.slice('remote-cam-'.length);
      const rp = media.remotePeers.find((p) => p.userId === uid && p.videoStream);
      if (rp) {
        return {
          stream: rp.videoStream,
          label: `${rp.displayName}'s Camera`,
          mirror: false,
        };
      }
    }
    return null;
  })();

  useEffect(() => {
    if (!expandedMedia) {
      if (expandedKey) setExpandedKey(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedKey(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expandedMedia, expandedKey]);

  const renderFullscreenOverlay = () => {
    if (!expandedMedia) return null;
    return (
      <div
        role="dialog"
        aria-label={expandedMedia.label}
        onClick={() => setExpandedKey(null)}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 140,
          background: '#0D1114',
          display: 'flex',
          flexDirection: 'column',
          paddingTop: 'env(safe-area-inset-top, 0px)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '10px 14px',
            background: 'rgba(13, 17, 20, 0.94)',
            borderBottom: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          <span style={{ color: '#fff', fontSize: 13.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {expandedMedia.label}
          </span>
          <button
            type="button"
            onClick={() => setExpandedKey(null)}
            style={{
              border: '1px solid rgba(255,255,255,0.28)',
              background: 'rgba(255,255,255,0.14)',
              color: '#fff',
              borderRadius: 999,
              padding: '6px 12px',
              fontSize: 12,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <Minimize2 size={14} /> Exit Full Screen
          </button>
        </div>
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ flex: 1, minHeight: 0, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <StreamVideo
            stream={expandedMedia.stream}
            muted
            mirror={expandedMedia.mirror}
            style={{ borderRadius: 0, background: '#0D1114', objectFit: 'contain' }}
          />
        </div>
      </div>
    );
  };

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

        {/* Live Remote Peer Audio Playback */}
        {media.remotePeers.map((rp) => (
          <RemoteAudioSink key={rp.userId} stream={rp.audioStream} />
        ))}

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
              {(media.screenOn || remoteScreenPeer) && (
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
                    {media.screenOn ? 'Your Screen' : `${remoteScreenPeer?.displayName}'s Screen`}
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
              {(media.screenOn || remoteScreenPeer) && stageTab === 'screen' ? (
                <div style={{ flex: 1, minHeight: 240, borderRadius: 16, overflow: 'hidden', border: '1.5px solid var(--terracotta)' }}>
                  <StreamVideo
                    stream={media.screenOn ? media.screenStreamRef.current : remoteScreenPeer?.videoStream ?? null}
                    muted
                    expandLabel={media.screenOn ? 'Your Screen' : `${remoteScreenPeer?.displayName}'s Screen`}
                    onExpand={() =>
                      setExpandedKey(
                        media.screenOn ? 'local-screen' : `remote-screen-${remoteScreenPeer?.userId}`,
                      )
                    }
                  />
                </div>
              ) : (
                <div style={{ flex: 1, minHeight: 240 }}>
                  <WhiteboardPad roomKey={boardRoomKey} accessToken={accessToken} stompClient={stompClient} stompStatus={stompStatus} />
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
                  <StreamVideo
                    stream={media.camStreamRef.current}
                    muted
                    mirror
                    expandLabel="Your Camera"
                    onExpand={() => setExpandedKey('local-cam')}
                  />
                </div>
              )}
              {media.remotePeers.filter((rp) => rp.videoStream).map((rp) => (
                <div key={rp.userId} style={{ height: 128, borderRadius: 12, overflow: 'hidden', flexShrink: 0, position: 'relative' }}>
                  <StreamVideo
                    stream={rp.videoStream}
                    muted
                    expandLabel={rp.screenOn ? `${rp.displayName}'s Screen` : `${rp.displayName}'s Camera`}
                    onExpand={() =>
                      setExpandedKey(
                        rp.screenOn ? `remote-screen-${rp.userId}` : `remote-cam-${rp.userId}`,
                      )
                    }
                  />
                  <span style={{ position: 'absolute', bottom: 6, left: 8, background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 6, pointerEvents: 'none' }}>
                    {rp.displayName}
                  </span>
                </div>
              ))}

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
              {(media.screenOn || remoteScreenPeer) && (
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
                    {media.screenOn ? 'Your Screen' : `${remoteScreenPeer?.displayName}'s Screen`}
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
              {(media.screenOn || remoteScreenPeer) && stageTab === 'screen' ? (
                <div style={{ flex: 1, minHeight: 260, borderRadius: 12, overflow: 'hidden', border: '1.5px solid var(--terracotta)' }}>
                  <StreamVideo
                    stream={media.screenOn ? media.screenStreamRef.current : remoteScreenPeer?.videoStream ?? null}
                    muted
                    expandLabel={media.screenOn ? 'Your Screen' : `${remoteScreenPeer?.displayName}'s Screen`}
                    onExpand={() =>
                      setExpandedKey(
                        media.screenOn ? 'local-screen' : `remote-screen-${remoteScreenPeer?.userId}`,
                      )
                    }
                  />
                </div>
              ) : (
                <WhiteboardPad roomKey={boardRoomKey} accessToken={accessToken} stompClient={stompClient} stompStatus={stompStatus} />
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
                  <StreamVideo
                    stream={media.camStreamRef.current}
                    muted
                    mirror
                    expandLabel="Your Camera"
                    onExpand={() => setExpandedKey('local-cam')}
                  />
                </div>
              )}
              {media.remotePeers.filter((rp) => rp.videoStream).map((rp) => (
                <div key={rp.userId} style={{ height: 118, borderRadius: 10, overflow: 'hidden', flexShrink: 0, position: 'relative' }}>
                  <StreamVideo
                    stream={rp.videoStream}
                    muted
                    expandLabel={rp.screenOn ? `${rp.displayName}'s Screen` : `${rp.displayName}'s Camera`}
                    onExpand={() =>
                      setExpandedKey(
                        rp.screenOn ? `remote-screen-${rp.userId}` : `remote-cam-${rp.userId}`,
                      )
                    }
                  />
                  <span style={{ position: 'absolute', bottom: 6, left: 8, background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 6, pointerEvents: 'none' }}>
                    {rp.displayName}
                  </span>
                </div>
              ))}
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
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!title.trim()) return;
                  const created = await onCreateTicket(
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
      {renderFullscreenOverlay()}
    </div>
  );
}
