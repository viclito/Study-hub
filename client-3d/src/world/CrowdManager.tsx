import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Avatar3D } from './Avatar3D';
import { SEATS } from './layout';
import { AvatarConfig, DEFAULT_AVATAR } from './types';

export const MAX_LOBBY_CAPACITY = 50;

const SKIN_PALETTE = ['#F0CBB4', '#F7DEC9', '#D9A782', '#B57B54', '#7D5137'];
const HAIR_PALETTE = ['#4A352A', '#1E1A18', '#6F4A2D', '#B07D42', '#8B3B2E', '#404E5F'];
const JACKET_UPPER_PALETTE = ['#4B8E99', '#3B6E8C', '#C96F4B', '#5D8A66', '#D4A847', '#A44D4D', '#4A4F55'];
const JACKET_LOWER_PALETTE = ['#3B4347', '#262B2E', '#4E433C', '#2E3B35', '#3A3E4F'];
const PANTS_PALETTE = ['#46484A', '#2B2E31', '#545B63', '#5E5346', '#3A4A43'];
const SHOE_PALETTE = ['#4B8E99', '#3B6E8C', '#D98245', '#5D8A66', '#C44E48', '#2C302E'];

export function makeLearnerConfig(i: number, displayName?: string): AvatarConfig {
  return {
    ...DEFAULT_AVATAR,
    displayName: displayName ?? `Learner ${i + 1}`,
    skinTone: SKIN_PALETTE[i % SKIN_PALETTE.length],
    hairColor: HAIR_PALETTE[(i * 3) % HAIR_PALETTE.length],
    outfitColor: JACKET_UPPER_PALETTE[(i * 5) % JACKET_UPPER_PALETTE.length],
    jacketLowerColor: JACKET_LOWER_PALETTE[(i * 2) % JACKET_LOWER_PALETTE.length],
    pantsColor: PANTS_PALETTE[(i * 7) % PANTS_PALETTE.length],
    shoeAccentColor: SHOE_PALETTE[(i * 11) % SHOE_PALETTE.length],
  };
}

interface WalkerDef {
  id: string;
  config: AvatarConfig;
  start: [number, number];
  end: [number, number];
  speed: number;
  phaseOffset: number;
}

const WALKER_ROUTES: Array<{ start: [number, number]; end: [number, number]; speed: number }> = [
  // Stop at Z = -9.2 so central boulevard walkers stay cleanly south of the Lecturer Room glass wall (Z = -10.5)
  { start: [-1.8, -9.2], end: [-1.8, 12.0], speed: 1.5 },
  { start: [1.8, 12.0], end: [1.8, -9.2], speed: 1.35 },
  { start: [7.5, -4.6], end: [19.5, -4.6], speed: 1.25 },
  { start: [-20.5, 4.1], end: [-7.0, 4.1], speed: 1.3 },
  { start: [7.5, 3.8], end: [19.0, 3.8], speed: 1.2 },
];

function RemoteWalker({ def }: { def: WalkerDef }) {
  const ref = useRef<THREE.Group>(null);
  const tRef = useRef(def.phaseOffset);
  const dirRef = useRef(1);

  useFrame((_, rawDt) => {
    if (!ref.current) return;
    const dt = Math.min(rawDt, 0.05);
    const len = Math.hypot(def.end[0] - def.start[0], def.end[1] - def.start[1]);
    tRef.current += (dirRef.current * def.speed * dt) / Math.max(len, 1);
    if (tRef.current >= 1) {
      tRef.current = 1;
      dirRef.current = -1;
    } else if (tRef.current <= 0) {
      tRef.current = 0;
      dirRef.current = 1;
    }
    const x = THREE.MathUtils.lerp(def.start[0], def.end[0], tRef.current);
    const z = THREE.MathUtils.lerp(def.start[1], def.end[1], tRef.current);
    const dx = (def.end[0] - def.start[0]) * dirRef.current;
    const dz = (def.end[1] - def.start[1]) * dirRef.current;
    ref.current.position.set(x, 0, z);
    ref.current.rotation.y = Math.atan2(dx, dz);
  });

  return (
    <group ref={ref} position={[def.start[0], 0, def.start[1]]}>
      <Avatar3D
        config={def.config}
        moving
        isRemote
        castShadow={false}
        phaseOffset={def.phaseOffset}
      />
    </group>
  );
}

interface CrowdManagerProps {
  /** Number of remote peer learners to render (0 = solo, 49 = full 50/50 lobby!) */
  peerCount: number;
}

export function getCrowdSeatedSeatIds(peerCount: number): Set<string> {
  const clampedPeers = Math.max(0, Math.min(MAX_LOBBY_CAPACITY - 1, peerCount));
  if (clampedPeers === 0) return new Set();
  const walkerCount = clampedPeers >= 10 ? Math.min(WALKER_ROUTES.length, Math.floor(clampedPeers / 8)) : 0;
  const availableSeats = SEATS.filter(
    (seat) => seat.zone !== 'MEETING_ROOM' && seat.zone !== 'CO_STUDY' && seat.zone !== 'REST_ROOM',
  );
  const actualSeatedCount = Math.min(availableSeats.length, Math.max(0, clampedPeers - walkerCount));
  return new Set(availableSeats.slice(0, actualSeatedCount).map((s) => s.seatId));
}

/**
 * Renders up to 49 remote learners (+1 local player = 50/50 lobby capacity) using
 * distance-throttled skeletal animation, shared static PBR materials, and cheap
 * contact-shadow discs so all 50 learners render smoothly in one StudyHub hall.
 */
export function CrowdManager({ peerCount }: CrowdManagerProps) {
  const clampedPeers = Math.max(0, Math.min(MAX_LOBBY_CAPACITY - 1, peerCount));

  const { walkers, seatedPeers } = useMemo(() => {
    // Up to 5 strolling hallway learners when lobby is busy
    const walkerCount = clampedPeers >= 10 ? Math.min(WALKER_ROUTES.length, Math.floor(clampedPeers / 8)) : 0;
    // Never populate static peers in private MEETING_ROOM, dynamic CO_STUDY, or serene REST_ROOM
    const availableSeats = SEATS.filter(
      (seat) => seat.zone !== 'MEETING_ROOM' && seat.zone !== 'CO_STUDY' && seat.zone !== 'REST_ROOM',
    );
    const actualSeatedCount = Math.min(availableSeats.length, Math.max(0, clampedPeers - walkerCount));

    const w: WalkerDef[] = WALKER_ROUTES.slice(0, walkerCount).map((r, idx) => ({
      id: `walker-${idx}`,
      config: makeLearnerConfig(idx),
      start: r.start,
      end: r.end,
      speed: r.speed,
      phaseOffset: (idx * 0.23) % 1,
    }));

    const s = availableSeats.slice(0, actualSeatedCount).map((seat, idx) => ({
      seat,
      config: makeLearnerConfig(idx + walkerCount),
      phaseOffset: ((idx * 0.37) % 1),
    }));

    return { walkers: w, seatedPeers: s };
  }, [clampedPeers]);

  if (clampedPeers === 0) return null;

  return (
    <group name="lobby-crowd-50">
      {walkers.map((def) => (
        <RemoteWalker key={def.id} def={def} />
      ))}
      {seatedPeers.map(({ seat, config, phaseOffset }) => (
        <group
          key={seat.seatId}
          position={[seat.position[0], seat.position[1], seat.position[2]]}
          rotation={[0, seat.yaw, 0]}
        >
          <Avatar3D
            config={config}
            seated
            isRemote
            castShadow={false}
            phaseOffset={phaseOffset}
          />
        </group>
      ))}
    </group>
  );
}

/** Lightweight FPS sampler reporting once per second without per-frame React renders. */
export function FpsReporter({ onFps }: { onFps: (fps: number) => void }) {
  const frames = useRef(0);
  const elapsed = useRef(0);

  useFrame((_, rawDt) => {
    frames.current += 1;
    elapsed.current += rawDt;
    if (elapsed.current >= 1.0) {
      onFps(Math.round(frames.current / elapsed.current));
      frames.current = 0;
      elapsed.current = 0;
    }
  });

  return null;
}
