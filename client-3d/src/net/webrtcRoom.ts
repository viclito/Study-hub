import type { Client, StompSubscription } from '@stomp/stompjs';

export interface RtcRemotePeer {
  userId: string;
  displayName: string;
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
  audioStream: MediaStream | null;
  videoStream: MediaStream | null;
}

interface RtcPresenceMsg {
  type: 'JOIN' | 'LEAVE' | 'MEDIA_STATE';
  roomKey: string;
  userId: string;
  displayName: string;
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
}

interface RtcSignalMsg {
  type: 'OFFER' | 'ANSWER' | 'ICE';
  roomKey: string;
  fromUserId: string;
  fromName: string;
  targetUserId: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
  const turnUrl = (import.meta.env.VITE_TURN_URL ?? '').trim();
  const turnUsername = (import.meta.env.VITE_TURN_USERNAME ?? '').trim();
  const turnCredential = (import.meta.env.VITE_TURN_CREDENTIAL ?? '').trim();
  if (turnUrl) {
    servers.push({
      urls: turnUrl.split(',').map((u: string) => u.trim()).filter(Boolean),
      username: turnUsername || undefined,
      credential: turnCredential || undefined,
    });
  }
  return servers;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: buildIceServers(),
};

interface PeerEntry {
  pc: RTCPeerConnection;
  displayName: string;
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
  audioStream: MediaStream;
  videoStream: MediaStream;
  pendingIce: RTCIceCandidateInit[];
  makingOffer: boolean;
  ignoreOffer: boolean;
  needsNegotiation: boolean;
  signalChain: Promise<void>;
}

/**
 * Peer-to-peer WebRTC mesh over STOMP for live voice/video/screen across
 * Co-Study groups, Private Meetings, Doubt Booths, Lecturer Room, and Friend Calls.
 */
export class StompWebRtcRoom {
  private readonly stomp: Client;
  private readonly roomKey: string;
  private readonly myUserId: string;
  private readonly myDisplayName: string;
  private readonly onPeersChange: (peers: RtcRemotePeer[]) => void;

  private roomSub: StompSubscription | null = null;
  private userSub: StompSubscription | null = null;
  private closed = false;

  private micTrack: MediaStreamTrack | null = null;
  private camTrack: MediaStreamTrack | null = null;
  private screenTrack: MediaStreamTrack | null = null;

  private micOn = false;
  private camOn = false;
  private screenOn = false;

  private readonly peers = new Map<string, PeerEntry>();

  constructor(opts: {
    stomp: Client;
    roomKey: string;
    myUserId: string;
    myDisplayName: string;
    onPeersChange: (peers: RtcRemotePeer[]) => void;
  }) {
    this.stomp = opts.stomp;
    this.roomKey = opts.roomKey;
    this.myUserId = opts.myUserId;
    this.myDisplayName = opts.myDisplayName;
    this.onPeersChange = opts.onPeersChange;
  }

  start(): void {
    if (this.closed || !this.stomp.connected) return;
    this.roomSub = this.stomp.subscribe(`/topic/rtc.room.${this.roomKey}`, (frame) => {
      try {
        const msg = JSON.parse(frame.body) as RtcPresenceMsg;
        this.handlePresence(msg);
      } catch {
        // Ignore malformed presence message
      }
    });
    this.userSub = this.stomp.subscribe(`/topic/user.${this.myUserId}.rtc`, (frame) => {
      try {
        const msg = JSON.parse(frame.body) as RtcSignalMsg;
        if (msg.roomKey === this.roomKey && msg.fromUserId && msg.fromUserId !== this.myUserId) {
          this.enqueueSignal(msg);
        }
      } catch {
        // Ignore malformed signal message
      }
    });
    this.publishPresence('JOIN');
  }

  setLocalTracks(opts: {
    micTrack?: MediaStreamTrack | null;
    camTrack?: MediaStreamTrack | null;
    screenTrack?: MediaStreamTrack | null;
    micOn?: boolean;
    camOn?: boolean;
    screenOn?: boolean;
  }): void {
    const prevMic = this.micTrack;
    const prevCam = this.camTrack;
    const prevScreen = this.screenTrack;

    if (opts.micTrack !== undefined) this.micTrack = opts.micTrack;
    if (opts.camTrack !== undefined) this.camTrack = opts.camTrack;
    if (opts.screenTrack !== undefined) this.screenTrack = opts.screenTrack;
    if (opts.micOn !== undefined) this.micOn = opts.micOn;
    if (opts.camOn !== undefined) this.camOn = opts.camOn;
    if (opts.screenOn !== undefined) this.screenOn = opts.screenOn;

    const tracksChanged =
      prevMic !== this.micTrack || prevCam !== this.camTrack || prevScreen !== this.screenTrack;

    if (tracksChanged) {
      for (const [peerId, entry] of this.peers.entries()) {
        entry.signalChain = entry.signalChain
          .then(async () => {
            if (this.closed || entry.pc.connectionState === 'closed') return;
            await this.syncTracksToPc(entry.pc);
            await this.negotiateWith(peerId, entry, false);
          })
          .catch(() => {});
      }
    }
    this.publishPresence('MEDIA_STATE');
  }

  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    try {
      if (this.stomp.connected) {
        this.publishPresence('LEAVE');
      }
    } catch {
      // Ignore leave error on closed socket
    }
    try {
      this.roomSub?.unsubscribe();
      this.userSub?.unsubscribe();
    } catch {
      // Ignore unsubscribe errors
    }
    this.roomSub = null;
    this.userSub = null;
    for (const entry of this.peers.values()) {
      entry.pc.onicecandidate = null;
      entry.pc.ontrack = null;
      entry.pc.onconnectionstatechange = null;
      entry.pc.oniceconnectionstatechange = null;
      entry.pc.close();
    }
    this.peers.clear();
  }

  private publishPresence(type: 'JOIN' | 'LEAVE' | 'MEDIA_STATE'): void {
    if (!this.stomp.connected) return;
    this.stomp.publish({
      destination: `/app/rtc.room.${this.roomKey}.presence`,
      body: JSON.stringify({
        type,
        displayName: this.myDisplayName,
        micOn: this.micOn,
        camOn: this.camOn,
        screenOn: this.screenOn,
      }),
    });
  }

  private handlePresence(msg: RtcPresenceMsg): void {
    if (this.closed || !msg || !msg.userId || msg.userId === this.myUserId) return;

    if (msg.type === 'LEAVE') {
      const existing = this.peers.get(msg.userId);
      if (existing) {
        existing.pc.onicecandidate = null;
        existing.pc.ontrack = null;
        existing.pc.onconnectionstatechange = null;
        existing.pc.oniceconnectionstatechange = null;
        existing.pc.close();
        this.peers.delete(msg.userId);
        this.emitPeers();
      }
      return;
    }

    const existing = this.peers.get(msg.userId);
    if (!existing) {
      const entry = this.createPeerEntry(msg.userId, msg.displayName, msg.micOn, msg.camOn, msg.screenOn);
      this.peers.set(msg.userId, entry);
      this.emitPeers();

      if (msg.type === 'JOIN') {
        this.publishPresence('MEDIA_STATE');
      }

      // Deterministic offerer avoids glare: lexicographically smaller userId sends initial offer
      if (this.myUserId < msg.userId) {
        entry.signalChain = entry.signalChain
          .then(() => this.negotiateWith(msg.userId, entry, false))
          .catch(() => {});
      }
    } else {
      existing.displayName = msg.displayName || existing.displayName;
      existing.micOn = msg.micOn;
      existing.camOn = msg.camOn;
      existing.screenOn = msg.screenOn;
      // Clear stale video frame when peer turns off both camera and screen share
      if (!msg.camOn && !msg.screenOn && existing.videoStream.getVideoTracks().length > 0) {
        existing.videoStream.getVideoTracks().forEach((t) => existing.videoStream.removeTrack(t));
      }
      this.emitPeers();
      if (msg.type === 'JOIN') {
        this.publishPresence('MEDIA_STATE');
        if (this.myUserId < msg.userId) {
          existing.signalChain = existing.signalChain
            .then(() => this.negotiateWith(msg.userId, existing, false))
            .catch(() => {});
        }
      }
    }
  }

  private createPeerEntry(
    peerId: string,
    displayName: string,
    micOn: boolean,
    camOn: boolean,
    screenOn: boolean,
  ): PeerEntry {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioStream = new MediaStream();
    const videoStream = new MediaStream();

    const entry: PeerEntry = {
      pc,
      displayName: displayName || 'Learner',
      micOn,
      camOn,
      screenOn,
      audioStream,
      videoStream,
      pendingIce: [],
      makingOffer: false,
      ignoreOffer: false,
      needsNegotiation: false,
      signalChain: Promise.resolve(),
    };

    // Pre-add both audio and video sendrecv transceivers so camera/screen share works
    // in either direction (laptop -> mobile, mobile -> laptop) without late-track renegotiation races.
    try {
      pc.addTransceiver('audio', { direction: 'sendrecv' });
    } catch {
      // Fallback handled by syncTracksToPc
    }
    try {
      pc.addTransceiver('video', { direction: 'sendrecv' });
    } catch {
      // Fallback handled by syncTracksToPc
    }
    entry.signalChain = entry.signalChain
      .then(() => this.syncTracksToPc(pc))
      .catch(() => {});

    pc.onicecandidate = (ev) => {
      if (ev.candidate && this.stomp.connected && !this.closed) {
        this.stomp.publish({
          destination: '/app/rtc.signal',
          body: JSON.stringify({
            type: 'ICE',
            roomKey: this.roomKey,
            targetUserId: peerId,
            fromName: this.myDisplayName,
            candidate: ev.candidate.toJSON(),
          }),
        });
      }
    };

    pc.ontrack = (ev) => {
      const track = ev.track;
      if (track.kind === 'audio') {
        audioStream.getAudioTracks().forEach((t) => {
          if (t.id !== track.id) audioStream.removeTrack(t);
        });
        if (!audioStream.getAudioTracks().some((t) => t.id === track.id)) {
          audioStream.addTrack(track);
        }
      } else if (track.kind === 'video') {
        videoStream.getVideoTracks().forEach((t) => {
          if (t.id !== track.id) videoStream.removeTrack(t);
        });
        if (!videoStream.getVideoTracks().some((t) => t.id === track.id)) {
          videoStream.addTrack(track);
        }
      }
      track.onended = () => {
        audioStream.removeTrack(track);
        videoStream.removeTrack(track);
        this.emitPeers();
      };
      this.emitPeers();
    };

    const scheduleIceRestart = () => {
      if (this.closed || this.myUserId >= peerId) return;
      entry.signalChain = entry.signalChain
        .then(() => this.negotiateWith(peerId, entry, true))
        .catch(() => {});
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        scheduleIceRestart();
      }
    };
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed') {
        scheduleIceRestart();
      }
    };

    return entry;
  }

  private async syncTracksToPc(pc: RTCPeerConnection): Promise<void> {
    if (pc.connectionState === 'closed') return;
    const desiredAudio = this.micTrack;
    const desiredVideo = this.screenTrack || this.camTrack;

    const senders = pc.getSenders();
    const transceivers = pc.getTransceivers();

    const audioSender =
      senders.find((s) => s.track?.kind === 'audio') ??
      transceivers.find((t) => t.receiver.track?.kind === 'audio')?.sender;
    if (audioSender) {
      await audioSender.replaceTrack(desiredAudio ?? null).catch(() => {});
    } else if (desiredAudio) {
      pc.addTrack(desiredAudio, new MediaStream([desiredAudio]));
    }

    // Always look up the existing video transceiver so toggling cam/screen off->on never leaks zombie transceivers!
    const videoSender =
      senders.find((s) => s.track?.kind === 'video') ??
      transceivers.find((t) => t.receiver.track?.kind === 'video')?.sender;
    if (videoSender) {
      await videoSender.replaceTrack(desiredVideo ?? null).catch(() => {});
    } else if (desiredVideo) {
      pc.addTrack(desiredVideo, new MediaStream([desiredVideo]));
    }
  }

  private async negotiateWith(
    peerId: string,
    entry: PeerEntry,
    iceRestart: boolean,
  ): Promise<void> {
    if (this.closed || !this.stomp.connected || entry.pc.connectionState === 'closed') return;
    if (entry.makingOffer || entry.pc.signalingState !== 'stable') {
      entry.needsNegotiation = true;
      return;
    }
    try {
      entry.makingOffer = true;
      entry.needsNegotiation = false;
      const offer = await entry.pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
      if (this.closed || entry.pc.signalingState !== 'stable') {
        entry.needsNegotiation = true;
        return;
      }
      await entry.pc.setLocalDescription(offer);
      if (this.stomp.connected) {
        this.stomp.publish({
          destination: '/app/rtc.signal',
          body: JSON.stringify({
            type: 'OFFER',
            roomKey: this.roomKey,
            targetUserId: peerId,
            fromName: this.myDisplayName,
            sdp: entry.pc.localDescription,
          }),
        });
      }
    } catch {
      // Ignore transient negotiation race
    } finally {
      entry.makingOffer = false;
    }
  }

  private enqueueSignal(msg: RtcSignalMsg): void {
    let entry = this.peers.get(msg.fromUserId);
    if (!entry) {
      entry = this.createPeerEntry(msg.fromUserId, msg.fromName, false, false, false);
      this.peers.set(msg.fromUserId, entry);
      this.emitPeers();
    }
    entry.signalChain = entry.signalChain
      .then(() => this.handleSignal(msg, entry!))
      .catch(() => {});
  }

  private async handleSignal(msg: RtcSignalMsg, entry: PeerEntry): Promise<void> {
    if (this.closed || entry.pc.connectionState === 'closed') return;
    const pc = entry.pc;
    const polite = this.myUserId > msg.fromUserId;

    if (msg.type === 'OFFER' && msg.sdp) {
      const offerCollision = entry.makingOffer || pc.signalingState !== 'stable';
      entry.ignoreOffer = !polite && offerCollision;
      if (entry.ignoreOffer) return;

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        entry.ignoreOffer = false;
        await this.syncTracksToPc(pc);
        for (const c of entry.pendingIce.splice(0)) {
          await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (this.stomp.connected) {
          this.stomp.publish({
            destination: '/app/rtc.signal',
            body: JSON.stringify({
              type: 'ANSWER',
              roomKey: this.roomKey,
              targetUserId: msg.fromUserId,
              fromName: this.myDisplayName,
              sdp: pc.localDescription,
            }),
          });
        }
        if (entry.needsNegotiation) {
          await this.syncTracksToPc(pc);
          await this.negotiateWith(msg.fromUserId, entry, false);
        }
      } catch {
        // Ignore stale offer error
      }
      return;
    }

    if (msg.type === 'ANSWER' && msg.sdp) {
      if (pc.signalingState === 'have-local-offer') {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          entry.ignoreOffer = false;
          for (const c of entry.pendingIce.splice(0)) {
            await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
          }
          if (entry.needsNegotiation) {
            await this.syncTracksToPc(pc);
            await this.negotiateWith(msg.fromUserId, entry, false);
          }
        } catch {
          // Ignore stale answer error
        }
      }
      return;
    }

    if (msg.type === 'ICE' && msg.candidate) {
      if (entry.ignoreOffer) return;
      try {
        if (!pc.remoteDescription) {
          entry.pendingIce.push(msg.candidate);
        } else {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
        }
      } catch {
        // Ignore bad ICE candidate
      }
    }
  }

  private emitPeers(): void {
    const list: RtcRemotePeer[] = [];
    for (const [userId, entry] of this.peers.entries()) {
      const aTracks = entry.audioStream.getAudioTracks();
      const vTracks = entry.videoStream.getVideoTracks();
      // Emit fresh MediaStream snapshots so React <audio>/<video> effects always re-run .play()
      const showVideo = vTracks.length > 0 && (entry.camOn || entry.screenOn);
      list.push({
        userId,
        displayName: entry.displayName,
        micOn: entry.micOn,
        camOn: entry.camOn,
        screenOn: entry.screenOn,
        audioStream: aTracks.length > 0 ? new MediaStream(aTracks) : null,
        videoStream: showVideo ? new MediaStream(vTracks) : null,
      });
    }
    this.onPeersChange(list);
  }
}
