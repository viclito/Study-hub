import { memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Html, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { Avatar3D } from './Avatar3D';
import { FpsReporter } from './CrowdManager';
import { GlbModel } from './GlbModel';
import { CO_STUDY_AREAS, computeCoStudyChairs, computeRestRoomBeds, FURNITURE, OverflowSeatDef, ROOM_LABELS, SEATS, WALLS } from './layout';
import { findWalkingPath, resolveWallCollision } from './navigation';
import { LivePeerState } from '../net/studyHubNet';
import {
  createCarpetTexture,
  createHerringboneTexture,
  createOakPlankTexture,
  createStoneTileTexture,
  createStripedRugTexture,
} from './textures';
import {
  AvatarConfig,
  DEFAULT_ANARKALI_AVATAR,
  DEFAULT_MALE_AVATAR,
  DEFAULT_SAREE_AVATAR,
  detectZone,
  RoomGroupSession,
  SeatSpot,
  UserRole,
  ZONE_META,
  ZoneType,
} from './types';

const IS_MOBILE_GPU =
  typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

// Shared geometries & materials for seat rings (avoids dozens of duplicate GPU allocations)
const SEAT_RING_GEO = new THREE.RingGeometry(0.16, 0.22, 18);
SEAT_RING_GEO.rotateX(-Math.PI / 2);
const SEAT_RING_MAT_OPEN = new THREE.MeshBasicMaterial({ color: '#5d8a66', transparent: true, opacity: 0.72 });
const SEAT_RING_MAT_OCCUPIED = new THREE.MeshBasicMaterial({ color: '#c44e48', transparent: true, opacity: 0.72 });
const SEAT_RING_MAT_MINE = new THREE.MeshBasicMaterial({ color: '#3b6e8c', transparent: true, opacity: 0.72 });
const SEAT_RING_MAT_WAITING = new THREE.MeshBasicMaterial({ color: '#d98245', transparent: true, opacity: 0.78 });
const REST_RING_MAT_OPEN = new THREE.MeshBasicMaterial({ color: '#5d8a66', transparent: true, opacity: 0.55 });
const REST_RING_MAT_OCCUPIED = new THREE.MeshBasicMaterial({ color: '#c44e48', transparent: true, opacity: 0.55 });
const REST_RING_MAT_MINE = new THREE.MeshBasicMaterial({ color: '#3b6e8c', transparent: true, opacity: 0.55 });

function getFirstName(name?: string): string {
  const clean = (name ?? '').trim();
  if (!clean) return 'Learner';
  return clean.split(/\s+/)[0];
}

export interface WalkGoalTarget {
  x: number;
  z: number;
  token: number;
  autoSitSeat?: SeatSpot;
}

interface StudyHubSceneProps {
  avatarConfig: AvatarConfig;
  joystickRef: React.MutableRefObject<{ x: number; y: number }>;
  walkGoal: WalkGoalTarget | null;
  seatedSpot: SeatSpot | null;
  waitingBoothIds: Set<string>;
  roomGroups: RoomGroupSession[];
  activeMeetingId: string | null;
  overflowSeats: OverflowSeatDef[];
  occupiedSeatIds: Set<string>;
  livePeers: LivePeerState[];
  userRole?: UserRole;
  isLobbyLecturer?: boolean;
  allowLecturerRoomVisit?: boolean;
  isLecturerPresentInRoom?: boolean;
  onApproachLecturerDoor?: () => void;
  onLecturerDenied?: () => void;
  onPlayerMove?: (state: {
    x: number;
    z: number;
    yaw: number;
    zone: ZoneType;
    seatId: string | null;
    state: 'IDLE' | 'WALK' | 'SIT';
  }) => void;
  onAutoSitArrive?: (seat: SeatSpot) => void;
  onActivity?: () => void;
  onApproachMeetingDoor: () => void;
  onZoneChange: (zone: ZoneType) => void;
  onNearSeatChange: (seat: SeatSpot | null) => void;
  onStandUp: () => void;
  peerCount: number;
  isAppVisible?: boolean;
  onFps?: (fps: number) => void;
}

const FloorPlanes = memo(function FloorPlanes({ onFloorClick }: { onFloorClick: (x: number, z: number) => void }) {
  const textures = useMemo(
    () => ({
      oakExam: createOakPlankTexture(4, 2.5),
      oakDoubt: createOakPlankTexture(4, 2),
      oakLounge: createOakPlankTexture(4, 2),
      lobby: createHerringboneTexture(2, 6),
      carpet: createCarpetTexture('#4c6e80', '#415f70', 6, 4),
      stone: createStoneTileTexture('#e8dfd1', '#d6cbb9', 6, 3),
      meeting: createStoneTileTexture('#7894a8', '#688296', 5, 3),
      restRoom: createCarpetTexture('#7e968b', '#70887d', 4, 4),
      rug: createStripedRugTexture(),
    }),
    [],
  );

  const handleClick = (e: {
    point: THREE.Vector3;
    delta: number;
    stopPropagation: () => void;
  }) => {
    if (e.delta > 6) return;
    e.stopPropagation();
    onFloorClick(e.point.x, e.point.z);
  };

  return (
    <group>
      {/* Surrounding lawn / courtyard */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.5, -0.04, 0]} receiveShadow>
        <planeGeometry args={[140, 140]} />
        <meshStandardMaterial color="#8cb068" roughness={0.95} />
      </mesh>

      {/* Building stone foundation */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.5, -0.015, 0]} receiveShadow>
        <planeGeometry args={[56.4, 33.4]} />
        <meshStandardMaterial color="#d9cfc0" roughness={0.9} />
      </mesh>

      {/* Exam Hall (X: -27..-4, Z: -16..-4) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-15.5, 0, -10.0]} receiveShadow onClick={handleClick}>
        <planeGeometry args={[23.0, 12.0]} />
        <meshStandardMaterial map={textures.oakExam} roughness={0.58} />
      </mesh>

      {/* Central Lobby Boulevard (X: -4..+4, Z: -10.5..+16) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 2.75]} receiveShadow onClick={handleClick}>
        <planeGeometry args={[8.0, 26.5]} />
        <meshStandardMaterial map={textures.lobby} roughness={0.55} />
      </mesh>

      {/* Lecturer & Staff Room Floor (X: -4..+4, Z: -16..-10.5) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, -13.25]} receiveShadow onClick={handleClick}>
        <planeGeometry args={[8.0, 5.5]} />
        <meshStandardMaterial color="#cbb7cf" roughness={0.62} />
      </mesh>

      {/* Quiet Study Center (X: +4..+28, Z: -16..-3) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[16.0, 0, -9.5]} receiveShadow onClick={handleClick}>
        <planeGeometry args={[24.0, 13.0]} />
        <meshStandardMaterial map={textures.carpet} roughness={0.92} />
      </mesh>

      {/* Doubt Clearing Center (X: -27..-4, Z: -4..+6) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-15.5, 0, 1.0]} receiveShadow onClick={handleClick}>
        <planeGeometry args={[23.0, 10.0]} />
        <meshStandardMaterial map={textures.oakDoubt} roughness={0.58} />
      </mesh>

      {/* Co-Study Booths (X: +4..+28, Z: -3..+6) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[16.0, 0, 1.5]} receiveShadow onClick={handleClick}>
        <planeGeometry args={[24.0, 9.0]} />
        <meshStandardMaterial map={textures.stone} roughness={0.72} />
      </mesh>

      {/* Group Meeting Room (X: -27..-4, Z: +6..+16) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-15.5, 0, 11.0]} receiveShadow onClick={handleClick}>
        <planeGeometry args={[23.0, 10.0]} />
        <meshStandardMaterial map={textures.meeting} roughness={0.78} />
      </mesh>

      {/* Resting Lounge (X: +4..+28, Z: +6..+16) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[16.0, 0, 11.0]} receiveShadow onClick={handleClick}>
        <planeGeometry args={[24.0, 10.0]} />
        <meshStandardMaterial map={textures.oakLounge} roughness={0.62} />
      </mesh>

      {/* Dedicated Rest Room Wing Foundation & Calm Sage Floor (X: +28..+38, Z: +6..+16) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[33.0, -0.015, 11.0]} receiveShadow>
        <planeGeometry args={[11.4, 11.4]} />
        <meshStandardMaterial color="#d9cfc0" roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[33.0, 0, 11.0]} receiveShadow onClick={handleClick}>
        <planeGeometry args={[10.0, 10.0]} />
        <meshStandardMaterial map={textures.restRoom} roughness={0.94} />
      </mesh>

      {/* Striped Lounge Rug */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[8.6, 0.015, 11.2]} receiveShadow>
        <planeGeometry args={[6.4, 5.4]} />
        <meshStandardMaterial map={textures.rug} roughness={0.96} />
      </mesh>

      {/* Chalkboard on Exam Hall North Wall */}
      <group position={[-15.2, 1.65, -15.8]}>
        <mesh castShadow>
          <boxGeometry args={[5.4, 1.65, 0.08]} />
          <meshStandardMaterial color="#8c5f38" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.045]}>
          <boxGeometry args={[5.0, 1.4, 0.02]} />
          <meshStandardMaterial color="#2f5c44" roughness={0.85} />
        </mesh>
      </group>

      {/* Meeting Room Wall Projector Screen */}
      <group position={[-26.75, 1.65, 11.0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh castShadow>
          <boxGeometry args={[4.4, 2.0, 0.08]} />
          <meshStandardMaterial color="#40484f" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.045]}>
          <boxGeometry args={[4.1, 1.8, 0.02]} />
          <meshStandardMaterial color="#f5f8fa" emissive="#c6dce8" emissiveIntensity={0.22} roughness={0.25} />
        </mesh>
      </group>

      {/* Entrance walkway */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 20.0]} receiveShadow>
        <planeGeometry args={[5.4, 8.0]} />
        <meshStandardMaterial color="#cfc4b4" roughness={0.88} />
      </mesh>
    </group>
  );
});

const ArchitectureWalls = memo(function ArchitectureWalls() {
  return (
    <group>
      {WALLS.map((w, i) =>
        w.kind === 'glass' ? (
          <group key={i} position={w.pos}>
            <mesh>
              <boxGeometry args={w.size} />
              <meshStandardMaterial
                color="#b8dceb"
                transparent
                opacity={0.34}
                roughness={0.14}
                metalness={0.08}
                depthWrite={false}
              />
            </mesh>
            <mesh position={[0, w.size[1] / 2 - 0.05, 0]}>
              <boxGeometry args={[w.size[0] + 0.04, 0.1, w.size[2] + 0.06]} />
              <meshStandardMaterial color="#3c464d" metalness={0.7} roughness={0.35} />
            </mesh>
            <mesh position={[0, -w.size[1] / 2 + 0.05, 0]}>
              <boxGeometry args={[w.size[0] + 0.04, 0.1, w.size[2] + 0.06]} />
              <meshStandardMaterial color="#3c464d" metalness={0.7} roughness={0.35} />
            </mesh>
          </group>
        ) : (
          <group key={i} position={w.pos}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={w.size} />
              <meshStandardMaterial color="#f2e6cf" roughness={0.86} />
            </mesh>
            <mesh position={[0, w.size[1] / 2 + 0.03, 0]}>
              <boxGeometry args={[w.size[0] + 0.04, 0.07, w.size[2] + 0.04]} />
              <meshStandardMaterial color="#7d6856" roughness={0.72} />
            </mesh>
            <mesh position={[0, -w.size[1] / 2 + 0.09, 0]}>
              <boxGeometry args={[w.size[0] + 0.03, 0.18, w.size[2] + 0.03]} />
              <meshStandardMaterial color="#9c7d60" roughness={0.65} />
            </mesh>
          </group>
        ),
      )}
    </group>
  );
});

const StaticFurniture = memo(function StaticFurniture() {
  return (
    <Suspense fallback={null}>
      {FURNITURE.map((item, idx) => (
        <GlbModel
          key={`${item.model}-${idx}`}
          name={item.model}
          position={item.pos}
          rotationY={item.rotY ?? 0}
          scale={item.scale ?? 1}
        />
      ))}
    </Suspense>
  );
});

const RoomLabels = memo(function RoomLabels() {
  return (
    <>
      {ROOM_LABELS.map((rl) => (
        <Html key={rl.label} position={rl.pos} center distanceFactor={22} zIndexRange={[5, 0]}>
          <div
            style={{
              background: 'rgba(250, 246, 240, 0.92)',
              border: `1px solid ${rl.color}`,
              color: rl.color,
              borderRadius: 6,
              padding: '2px 7px',
              fontSize: 9.5,
              fontWeight: 800,
              letterSpacing: '0.07em',
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            {rl.label}
          </div>
        </Html>
      ))}
    </>
  );
});

const RemotePeerAvatar = memo(function RemotePeerAvatar({ peer }: { peer: LivePeerState }) {
  const groupRef = useRef<THREE.Group>(null);
  const targetRef = useRef({ x: peer.x, z: peer.z, yaw: peer.yaw });
  const isPeerLying = peer.state === 'SIT' && Boolean(peer.seatId?.startsWith('rest-lounger-'));
  const targetY = isPeerLying ? 0 : peer.state === 'SIT' ? 0.04 : 0;

  useEffect(() => {
    targetRef.current.x = peer.x;
    targetRef.current.z = peer.z;
    targetRef.current.yaw = peer.yaw;
  }, [peer.x, peer.z, peer.yaw]);

  const mergedConfig = useMemo<AvatarConfig>(() => {
    const peerGender = peer.avatarConfig?.gender;
    const baseDefaults =
      peerGender === 'male'
        ? DEFAULT_MALE_AVATAR
        : peerGender === 'anarkali'
          ? DEFAULT_ANARKALI_AVATAR
          : DEFAULT_SAREE_AVATAR;
    return {
      ...baseDefaults,
      ...(peer.avatarConfig ?? {}),
      displayName: peer.displayName,
    };
  }, [peer.avatarConfig, peer.displayName]);

  // Smooth interpolation between 10 Hz STOMP packets so remote learners glide cleanly
  useFrame((_, rawDt) => {
    const g = groupRef.current;
    if (!g) return;
    const dt = Math.min(rawDt, 0.05);
    const alpha = Math.min(1, dt * 10);
    const t = targetRef.current;
    g.position.x = THREE.MathUtils.lerp(g.position.x, t.x, alpha);
    g.position.z = THREE.MathUtils.lerp(g.position.z, t.z, alpha);
    g.position.y = targetY;
    let deltaYaw = t.yaw - g.rotation.y;
    while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
    while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
    g.rotation.y += deltaYaw * alpha;
  });

  return (
    <group
      ref={groupRef}
      position={[peer.x, targetY, peer.z]}
      rotation={[0, peer.yaw, 0]}
    >
      <Avatar3D
        config={mergedConfig}
        moving={peer.state === 'WALK'}
        seated={peer.state === 'SIT' && !isPeerLying}
        lying={isPeerLying}
        isRemote
        castShadow={false}
      />
      <Html position={[0, isPeerLying ? 1.02 : peer.state === 'SIT' ? 1.62 : 2.12, 0]} center zIndexRange={[15, 0]}>
        <div
          style={{
            background: 'rgba(59, 110, 140, 0.95)',
            color: '#fff',
            border: '1.5px solid rgba(255,255,255,0.75)',
            borderRadius: 999,
            padding: '2px 9px',
            fontSize: 11,
            fontWeight: 800,
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            boxShadow: '0 3px 10px rgba(30,33,31,0.2)',
          }}
        >
          {getFirstName(peer.displayName)}
        </div>
      </Html>
    </group>
  );
});

function PlayerRig({
  avatarConfig,
  joystickRef,
  walkGoalRef,
  externalWalkGoal,
  seatedSpot,
  dynamicCoStudySeats,
  dynamicRestRoomSeats,
  overflowSeats,
  occupiedSeatIds,
  hasActiveMeeting,
  allowLecturerRoom,
  isLecturerPresentInRoom,
  onApproachLecturerDoor,
  onLecturerDenied,
  onPlayerMove,
  onAutoSitArrive,
  onActivity,
  onApproachMeetingDoor,
  onZoneChange,
  onNearSeatChange,
  onStandUp,
}: {
  avatarConfig: AvatarConfig;
  joystickRef: React.MutableRefObject<{ x: number; y: number }>;
  walkGoalRef: React.MutableRefObject<{ x: number; z: number; token: number } | null>;
  externalWalkGoal: WalkGoalTarget | null;
  seatedSpot: SeatSpot | null;
  dynamicCoStudySeats: SeatSpot[];
  dynamicRestRoomSeats: SeatSpot[];
  overflowSeats: OverflowSeatDef[];
  occupiedSeatIds: Set<string>;
  hasActiveMeeting: boolean;
  allowLecturerRoom: boolean;
  isLecturerPresentInRoom?: boolean;
  onApproachLecturerDoor?: () => void;
  onLecturerDenied?: () => void;
  onPlayerMove?: StudyHubSceneProps['onPlayerMove'];
  onAutoSitArrive?: (seat: SeatSpot) => void;
  onActivity?: () => void;
  onApproachMeetingDoor: () => void;
  onZoneChange: (zone: ZoneType) => void;
  onNearSeatChange: (seat: SeatSpot | null) => void;
  onStandUp: () => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const targetMarkerRef = useRef<THREE.Mesh>(null);
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const heldKeys = useRef<Set<string>>(new Set());
  const savedPose = useMemo(() => {
    try {
      const raw = window.localStorage.getItem('studyhub_last_pose_v1');
      if (!raw) return null;
      const p = JSON.parse(raw) as { x?: number; z?: number; yaw?: number };
      if (
        typeof p.x === 'number' &&
        typeof p.z === 'number' &&
        Number.isFinite(p.x) &&
        Number.isFinite(p.z) &&
        p.x > -26 &&
        p.x < 37.2 &&
        p.z > -15 &&
        p.z < 15.2 &&
        !(p.x > 27.6 && p.z < 6.4)
      ) {
        return { x: p.x, z: p.z, yaw: typeof p.yaw === 'number' && Number.isFinite(p.yaw) ? p.yaw : 0 };
      }
      return null;
    } catch {
      return null;
    }
  }, []);
  const pos = useRef(new THREE.Vector3(savedPose?.x ?? 0, 0, savedPose?.z ?? 10.5));
  const yaw = useRef(savedPose?.yaw ?? 0);
  const pathRef = useRef<[number, number][]>([]);
  const lastHandledGoalToken = useRef(0);
  const lastExternalGoalToken = useRef(0);
  const lastZone = useRef<ZoneType>('LOBBY');
  const lastNearId = useRef<string | null>(null);
  const lastSentAtRef = useRef(0);
  const lastSentKeyRef = useRef('');
  const lastPoseSavedAtRef = useRef(0);
  const lastPoseSavedKeyRef = useRef('');
  const lastSeatScanAtRef = useRef(0);
  const stuckFramesRef = useRef(0);
  const desiredVecRef = useRef(new THREE.Vector3());
  const diffVecRef = useRef(new THREE.Vector3());
  const promptedAtDoorRef = useRef(false);
  const promptedAtLecturerDoorRef = useRef(false);
  const pendingAutoSitRef = useRef<SeatSpot | null>(null);
  const lastActivityPingRef = useRef(0);
  const [isMoving, setIsMoving] = useState(false);
  const isMovingRef = useRef(false);
  const { camera } = useThree();

  // Save pose reliably when app goes to background or closes (never every frame!)
  useEffect(() => {
    const flushPose = () => {
      try {
        window.localStorage.setItem(
          'studyhub_last_pose_v1',
          JSON.stringify({ x: pos.current.x, z: pos.current.z, yaw: yaw.current }),
        );
      } catch {
        // Ignore storage errors
      }
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushPose();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      flushPose();
    };
  }, []);

  // Precompute candidate seat list once per state change instead of allocating every frame
  const candidateSeats = useMemo<SeatSpot[]>(
    () => [
      ...SEATS.filter((s) => s.zone !== 'CO_STUDY' && (s.zone !== 'MEETING_ROOM' || hasActiveMeeting)).map((s) => ({
        ...s,
        occupied: occupiedSeatIds.has(s.seatId) && seatedSpot?.seatId !== s.seatId,
      })),
      ...overflowSeats.map((o) => ({
        ...o.seat,
        occupied: occupiedSeatIds.has(o.seat.seatId) && seatedSpot?.seatId !== o.seat.seatId,
      })),
      ...dynamicCoStudySeats.map((s) => ({
        ...s,
        occupied: (Boolean(s.occupied) || occupiedSeatIds.has(s.seatId)) && seatedSpot?.seatId !== s.seatId,
      })),
      ...dynamicRestRoomSeats.map((s) => ({
        ...s,
        occupied: occupiedSeatIds.has(s.seatId) && seatedSpot?.seatId !== s.seatId,
      })),
    ],
    [hasActiveMeeting, occupiedSeatIds, seatedSpot?.seatId, overflowSeats, dynamicCoStudySeats, dynamicRestRoomSeats],
  );

  useEffect(() => {
    const down = (e: KeyboardEvent) => heldKeys.current.add(e.code);
    const up = (e: KeyboardEvent) => heldKeys.current.delete(e.code);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
  return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // Room button click triggers A* walking path through doorways directly to an open seat (never teleports!)
  useEffect(() => {
    if (!externalWalkGoal || externalWalkGoal.token === lastExternalGoalToken.current) {
      return;
    }
    lastExternalGoalToken.current = externalWalkGoal.token;
    pendingAutoSitRef.current = externalWalkGoal.autoSitSeat ?? null;
    const targetZone = externalWalkGoal.autoSitSeat?.zone;
    const avoidMeeting = !hasActiveMeeting && targetZone !== 'MEETING_ROOM';
    const computed = findWalkingPath(
      pos.current.x,
      pos.current.z,
      externalWalkGoal.x,
      externalWalkGoal.z,
      avoidMeeting,
    );
    if (computed.length === 0 && externalWalkGoal.autoSitSeat && onAutoSitArrive) {
      const targetSeat = externalWalkGoal.autoSitSeat;
      pendingAutoSitRef.current = null;
      onAutoSitArrive(targetSeat);
      return;
    }
    pathRef.current = computed;
    if (seatedSpot && computed.length > 0) onStandUp();
  }, [externalWalkGoal, onStandUp, seatedSpot, onAutoSitArrive]);

  useEffect(() => {
    if (!seatedSpot) return;
    pos.current.set(seatedSpot.position[0], 0, seatedSpot.position[2]);
    yaw.current = seatedSpot.yaw;
    pathRef.current = [];
  }, [seatedSpot]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    // Handle floor-click goals via A* pathfinding
    if (
      walkGoalRef.current &&
      walkGoalRef.current.token !== lastHandledGoalToken.current
    ) {
      lastHandledGoalToken.current = walkGoalRef.current.token;
      pendingAutoSitRef.current = null;
      if (onActivity) onActivity();
      const avoidMeeting =
        !hasActiveMeeting &&
        !(walkGoalRef.current.x < -4.0 && walkGoalRef.current.z > 6.0);
      pathRef.current = findWalkingPath(
        pos.current.x,
        pos.current.z,
        walkGoalRef.current.x,
        walkGoalRef.current.z,
        avoidMeeting,
      );
      if (seatedSpot && pathRef.current.length > 0) onStandUp();
    }

    const k = heldKeys.current;
    let dx = 0;
    let dz = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) dz -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) dz += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) dx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) dx += 1;

    if (dx === 0 && dz === 0) {
      dx = joystickRef.current.x;
      dz = joystickRef.current.y;
    }

    let moving = false;
    const speed = 5.6;

    if (Math.hypot(dx, dz) > 0.05) {
      if (seatedSpot) onStandUp();
      pendingAutoSitRef.current = null;
      pathRef.current = [];
      const nowMs = performance.now();
      if (onActivity && nowMs - lastActivityPingRef.current > 400) {
        lastActivityPingRef.current = nowMs;
        onActivity();
      }
      const mag = Math.max(1, Math.hypot(dx, dz));
      const nx = dx / mag;
      const nz = dz / mag;
      const prevX = pos.current.x;
      const prevZ = pos.current.z;
      const resolved = resolveWallCollision(
        prevX + nx * speed * dt,
        prevZ + nz * speed * dt,
      );
      moving =
        Math.hypot(resolved.x - prevX, resolved.z - prevZ) > 1e-4;
      pos.current.x = resolved.x;
      pos.current.z = resolved.z;
      yaw.current = Math.atan2(nx, nz);
      stuckFramesRef.current = 0;
    } else if (pathRef.current.length > 0) {
      const [tx, tz] = pathRef.current[0];
      const toX = tx - pos.current.x;
      const toZ = tz - pos.current.z;
      const dist = Math.hypot(toX, toZ);
      if (dist < 0.28) {
        stuckFramesRef.current = 0;
        pathRef.current.shift();
        if (pathRef.current.length === 0 && pendingAutoSitRef.current && onAutoSitArrive) {
          const targetSeat = pendingAutoSitRef.current;
          pendingAutoSitRef.current = null;
          onAutoSitArrive(targetSeat);
        }
      } else {
        const prevX = pos.current.x;
        const prevZ = pos.current.z;
        const step = Math.min(dist, speed * dt);
        const nx = toX / dist;
        const nz = toZ / dist;
        const resolved = resolveWallCollision(
          prevX + nx * step,
          prevZ + nz * step,
        );
        const movedDist = Math.hypot(resolved.x - prevX, resolved.z - prevZ);
        pos.current.x = resolved.x;
        pos.current.z = resolved.z;
        yaw.current = Math.atan2(nx, nz);
        if (movedDist < 0.004) {
          stuckFramesRef.current += 1;
          if (stuckFramesRef.current >= 10) {
            stuckFramesRef.current = 0;
            pathRef.current.shift();
            if (pathRef.current.length === 0 && pendingAutoSitRef.current && onAutoSitArrive) {
              const targetSeat = pendingAutoSitRef.current;
              pendingAutoSitRef.current = null;
              onAutoSitArrive(targetSeat);
            }
          }
          moving = false;
        } else {
          stuckFramesRef.current = 0;
          moving = true;
        }
      }
    }

    // Lecturer Room doorway prompt & hard gate:
    // Students cannot enter directly; if the lecturer is inside, prompt to request to speak when approaching!
    if (!allowLecturerRoom) {
      const nearLecturerDoor =
        pos.current.x >= -2.9 &&
        pos.current.x <= 2.9 &&
        pos.current.z <= -8.3 &&
        pos.current.z >= -10.8;

      if (nearLecturerDoor && isLecturerPresentInRoom) {
        if (!promptedAtLecturerDoorRef.current) {
          promptedAtLecturerDoorRef.current = true;
          onApproachLecturerDoor?.();
        }
      } else if (pos.current.z > -7.2 || Math.abs(pos.current.x) > 3.8) {
        promptedAtLecturerDoorRef.current = false;
      }

      if (
        pos.current.x >= -4.2 &&
        pos.current.x <= 4.2 &&
        pos.current.z <= -10.3
      ) {
        pos.current.z = -10.1;
        pathRef.current = [];
        if (isLecturerPresentInRoom) {
          onApproachLecturerDoor?.();
        } else {
          onLecturerDenied?.();
        }
      }
    } else {
      promptedAtLecturerDoorRef.current = false;
    }

    // Private Meeting Room doorway gate: block & prompt BEFORE stepping through the door!
    // Skip prompting when auto-walking via the Rooms menu to a different room (e.g., Exam / Doubts).
    const walkingToOtherRoom =
      pendingAutoSitRef.current !== null &&
      pendingAutoSitRef.current.zone !== 'MEETING_ROOM';
    if (!hasActiveMeeting && !walkingToOtherRoom) {
      const nearDoor =
        pos.current.x <= -3.0 &&
        pos.current.x >= -4.8 &&
        pos.current.z >= 9.6 &&
        pos.current.z <= 12.9;

      // Also guard north glass wall doorway (Z = +6.0, X = -10.5..-6.5) from Doubt Center side
      const nearNorthDoor =
        pos.current.z >= 4.2 &&
        pos.current.z <= 6.8 &&
        pos.current.x >= -11.0 &&
        pos.current.x <= -6.0;

      if (nearDoor) {
        if (pos.current.x < -3.2) {
          pos.current.x = -3.2;
          pathRef.current = [];
        }
        if (!promptedAtDoorRef.current) {
          promptedAtDoorRef.current = true;
          onApproachMeetingDoor();
        }
      } else if (nearNorthDoor) {
        if (pos.current.z > 5.2) {
          pos.current.z = 5.2;
          pathRef.current = [];
        }
        if (!promptedAtDoorRef.current) {
          promptedAtDoorRef.current = true;
          onApproachMeetingDoor();
        }
      } else if (pos.current.x > -1.3 || pos.current.z < 8.4 || pos.current.z > 14.1) {
        if (pos.current.z < 3.6 || pos.current.x < -11.6 || pos.current.x > -5.4) {
          promptedAtDoorRef.current = false;
        }
      }
    } else {
      promptedAtDoorRef.current = false;
    }

    // Show destination ring marker while walking a path
    if (targetMarkerRef.current) {
      if (pathRef.current.length > 0) {
        const [gx, gz] = pathRef.current[pathRef.current.length - 1];
        targetMarkerRef.current.visible = true;
        targetMarkerRef.current.position.set(gx, 0.04, gz);
      } else {
        targetMarkerRef.current.visible = false;
      }
    }

    if (isMovingRef.current !== moving) {
      isMovingRef.current = moving;
      setIsMoving(moving);
    }

    if (groupRef.current) {
      const isLyingLocal = Boolean(seatedSpot?.seatId.startsWith('rest-lounger-'));
      const seatOffsetY = seatedSpot && !isLyingLocal ? seatedSpot.position[1] : 0;
      groupRef.current.position.set(pos.current.x, seatOffsetY, pos.current.z);
      groupRef.current.rotation.y = yaw.current;
    }

    // Smooth camera chase reusing scratch vectors (zero per-frame GC allocations)
    if (controlsRef.current) {
      const desired = desiredVecRef.current.set(pos.current.x, 1.0, pos.current.z);
      const diff = diffVecRef.current
        .subVectors(desired, controlsRef.current.target)
        .multiplyScalar(Math.min(1, dt * 8.0));
      if (diff.lengthSq() > 1e-6) {
        controlsRef.current.target.add(diff);
        camera.position.add(diff);
      }
      controlsRef.current.update();
    }

    // Detect zone change
    const zone = detectZone(pos.current.x, pos.current.z);
    if (zone !== lastZone.current) {
      lastZone.current = zone;
      onZoneChange(zone);
    }

    const nowPerf = performance.now();

    // Throttle nearest-seat detection (~8 Hz) using memoized seat list to keep mobile frame times flat
    if (nowPerf - lastSeatScanAtRef.current >= 120) {
      lastSeatScanAtRef.current = nowPerf;
      let best: SeatSpot | null = null;
      let bestDist = 1.9;
      let bestOccupied = false;
      for (let i = 0; i < candidateSeats.length; i++) {
        const s = candidateSeats[i];
        const d = Math.hypot(s.position[0] - pos.current.x, s.position[2] - pos.current.z);
        if (d > 1.9) continue;
        const occ = Boolean(s.occupied);
        if (!best || (bestOccupied && !occ) || (bestOccupied === occ && d < bestDist)) {
          bestDist = d;
          best = s;
          bestOccupied = occ;
        }
      }
      const nearId = best ? `${best.seatId}:${best.occupied ? '1' : '0'}` : null;
      if (nearId !== lastNearId.current) {
        lastNearId.current = nearId;
        onNearSeatChange(best);
      }
    }

    // Throttle localStorage pose writes to once every 1.5s (synchronous disk flush caused walking stutters!)
    if (nowPerf - lastPoseSavedAtRef.current >= 1500) {
      const poseKey = `${pos.current.x.toFixed(1)},${pos.current.z.toFixed(1)},${yaw.current.toFixed(1)}`;
      if (poseKey !== lastPoseSavedKeyRef.current) {
        lastPoseSavedAtRef.current = nowPerf;
        lastPoseSavedKeyRef.current = poseKey;
        try {
          window.localStorage.setItem(
            'studyhub_last_pose_v1',
            JSON.stringify({ x: pos.current.x, z: pos.current.z, yaw: yaw.current }),
          );
        } catch {
          // Ignore storage errors
        }
      }
    }

    // Broadcast local position over STOMP at ~10 Hz when moving, or heartbeat every 2.5s
    if (onPlayerMove) {
      const moveState: 'IDLE' | 'WALK' | 'SIT' = seatedSpot ? 'SIT' : moving ? 'WALK' : 'IDLE';
      const key = `${pos.current.x.toFixed(2)},${pos.current.z.toFixed(2)},${yaw.current.toFixed(2)},${moveState},${seatedSpot?.seatId ?? ''}`;
      if ((key !== lastSentKeyRef.current && nowPerf - lastSentAtRef.current >= 100) || nowPerf - lastSentAtRef.current >= 2500) {
        lastSentAtRef.current = nowPerf;
        lastSentKeyRef.current = key;
        onPlayerMove({
          x: pos.current.x,
          z: pos.current.z,
          yaw: yaw.current,
          zone,
          seatId: seatedSpot?.seatId ?? null,
          state: moveState,
        });
      }
    }
  });

  return (
    <>
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={5}
        maxDistance={46}
        maxPolarAngle={Math.PI / 2.25}
        minPolarAngle={0.28}
        target={[savedPose?.x ?? 0, 1.0, savedPose?.z ?? 10.5]}
      />
      {/* Active walking destination marker */}
      <mesh ref={targetMarkerRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.25, 0.36, 24]} />
        <meshBasicMaterial color="#3b6e8c" transparent opacity={0.75} />
      </mesh>
      <group ref={groupRef} position={[savedPose?.x ?? 0, 0, savedPose?.z ?? 10.5]}>
        <Suspense fallback={null}>
          <Avatar3D
            config={avatarConfig}
            moving={isMoving}
            seated={seatedSpot !== null && !seatedSpot.seatId.startsWith('rest-lounger-')}
            lying={Boolean(seatedSpot?.seatId.startsWith('rest-lounger-'))}
          />
        </Suspense>
        <Html position={[0, seatedSpot?.seatId.startsWith('rest-lounger-') ? 1.02 : seatedSpot ? 1.62 : 2.12, 0]} center zIndexRange={[15, 0]}>
          <div
            style={{
              background: 'rgba(255, 252, 244, 0.96)',
              border: '1.5px solid #F5AA08',
              color: '#1E211F',
              borderRadius: 999,
              padding: '2px 9px',
              fontSize: 11,
              fontWeight: 800,
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
              boxShadow: '0 3px 10px rgba(30,33,31,0.18)',
            }}
          >
            {getFirstName(avatarConfig.displayName)}
          </div>
        </Html>
      </group>
    </>
  );
}

const DynamicCoStudyGroups = memo(function DynamicCoStudyGroups({ roomGroups }: { roomGroups: RoomGroupSession[] }) {
  const coStudyGroups = useMemo(
    () => roomGroups.filter((g) => g.kind === 'CO_STUDY'),
    [roomGroups],
  );

  return (
    <group name="dynamic-co-study-groups">
      {Object.keys(CO_STUDY_AREAS).map((areaId) => {
        const group = coStudyGroups.find((g) => g.areaId === areaId);
        // If no group claims this area, render 2 default chairs for table areas
        const totalChairs = group ? group.maxMembers : CO_STUDY_AREAS[areaId].kind === 'table' ? 2 : 0;
        const memberCount = group ? group.approvedMembers.length : 0;
        const chairs = totalChairs > 0 ? computeCoStudyChairs(areaId, totalChairs) : [];
        const [cx, cz] = CO_STUDY_AREAS[areaId].center;

  return (
          <group key={areaId}>
            {chairs.map((ch, idx) => (
              <group key={ch.id}>
                {ch.spawnModel && (
                  <GlbModel
                    name="co_study_chair"
                    position={[ch.position[0], 0, ch.position[2]]}
                    rotationY={ch.yaw}
                  />
                )}
                <mesh
                  geometry={SEAT_RING_GEO}
                  material={idx < memberCount ? SEAT_RING_MAT_MINE : SEAT_RING_MAT_OPEN}
                  position={[ch.position[0], ch.spawnModel ? 0.50 : 0.52, ch.position[2]]}
                />
              </group>
            ))}
            {group && (
              <Html position={[cx, 1.55, cz]} center distanceFactor={20} zIndexRange={[5, 0]}>
                <div
                  style={{
                    background: 'rgba(255, 252, 247, 0.92)',
                    border: '1.5px solid #5d8a66',
                    color: '#2c302e',
                    borderRadius: 7,
                    padding: '2px 8px',
                    fontSize: 10,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    pointerEvents: 'none',
                  }}
                >
                  {group.title} · {group.approvedMembers.length}/{group.maxMembers} chairs
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
});

const MeetingRoomPrivacyShell = memo(function MeetingRoomPrivacyShell({
  activeMeeting,
  isLobbyLecturer,
  allMeetings,
}: {
  activeMeeting: RoomGroupSession | null;
  isLobbyLecturer: boolean;
  allMeetings: RoomGroupSession[];
}) {
  // Show only the room label inside meetings — never spawn fake/computer avatars!
  if (activeMeeting) {
    return (
      <group name="private-meeting-inside">
        <Html position={[-15.5, 2.35, 11.0]} center distanceFactor={22} zIndexRange={[5, 0]}>
          <div
            style={{
              background: 'rgba(59, 110, 140, 0.94)',
              color: '#fff',
              borderRadius: 8,
              padding: '3px 10px',
              fontSize: 10.5,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            Your Private Meeting: {activeMeeting.title} · {activeMeeting.approvedMembers.length} in room
          </div>
        </Html>
      </group>
    );
  }

  // Lobby Lecturer sees cleanly inside every private meeting in their own lobby (real livePeers only)
  if (isLobbyLecturer) {
    return (
      <group name="private-meeting-lecturer-view">
        <Html position={[-15.5, 2.35, 11.0]} center distanceFactor={22} zIndexRange={[5, 0]}>
          <div
            style={{
              background: 'rgba(212, 154, 20, 0.94)',
              color: '#1E211F',
              borderRadius: 8,
              padding: '3px 10px',
              fontSize: 10.5,
              fontWeight: 800,
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            Lecturer Access · {allMeetings.length} active meeting{allMeetings.length === 1 ? '' : 's'}
          </div>
        </Html>
      </group>
    );
  }

  // Outsider view: frosted opaque privacy enclosure hides ALL meetings, avatars, and headcounts!
  return (
    <group name="private-meeting-frosted-shell">
      {/* Frosted ceiling/privacy canopy covering interior X: -27..-4, Z: +6..+16 */}
      <mesh position={[-15.5, 2.52, 11.0]} receiveShadow>
        <boxGeometry args={[22.7, 0.12, 9.7]} />
        <meshStandardMaterial color="#cfd8df" roughness={0.78} metalness={0.05} />
      </mesh>
      {/* Frosted north privacy curtain along glass divider Z = +6.0 */}
      <mesh position={[-15.5, 1.3, 6.08]}>
        <boxGeometry args={[22.6, 2.48, 0.08]} />
        <meshStandardMaterial
          color="#c5d2dc"
          transparent
          opacity={0.96}
          roughness={0.62}
          metalness={0.05}
        />
      </mesh>
      {/* Frosted east privacy screen along Lobby side X = -4.08 */}
      <mesh position={[-4.08, 1.3, 11.0]}>
        <boxGeometry args={[0.08, 2.48, 9.7]} />
        <meshStandardMaterial
          color="#c5d2dc"
          transparent
          opacity={0.95}
          roughness={0.62}
          metalness={0.05}
        />
      </mesh>
      {/* Frosted south cutaway privacy apron so camera still sees architectural outline cleanly */}
      <mesh position={[-15.5, 1.65, 15.92]}>
        <boxGeometry args={[22.7, 1.7, 0.08]} />
        <meshStandardMaterial
          color="#c5d2dc"
          transparent
          opacity={0.92}
          roughness={0.62}
          metalness={0.05}
        />
      </mesh>
      <Html position={[-15.5, 2.75, 11.0]} center distanceFactor={24} zIndexRange={[5, 0]}>
        <div
          style={{
            background: 'rgba(44, 48, 46, 0.88)',
            color: '#fff',
            borderRadius: 8,
            padding: '4px 11px',
            fontSize: 10.5,
            fontWeight: 700,
            letterSpacing: '0.04em',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
          }}
        >
          PRIVATE DISCUSSION ROOM · MEMBERS ONLY
        </div>
      </Html>
      {/* Diegetic doorway entry mat & prompt badge just outside the Lobby door */}
      <group position={[-2.9, 0.03, 11.25]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.55, 0.72, 28]} />
          <meshBasicMaterial color="#3b6e8c" transparent opacity={0.75} />
        </mesh>
        <Html position={[0, 0.9, 0]} center zIndexRange={[5, 0]}>
          <div
            style={{
              background: 'rgba(59, 110, 140, 0.92)',
              color: '#fff',
              borderRadius: 999,
              padding: '3px 9px',
              fontSize: 10,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          >
            MEETING DOOR · CREATE / JOIN
          </div>
        </Html>
      </group>
    </group>
  );
});

export const StudyHubScene = memo(function StudyHubScene(props: StudyHubSceneProps) {
  const walkGoalRef = useRef<{ x: number; z: number; token: number } | null>(null);
  const handleFloorClick = useCallback((x: number, z: number) => {
    walkGoalRef.current = { x, z, token: Date.now() };
  }, []);
  const allMeetings = useMemo(
    () => props.roomGroups.filter((g) => g.kind === 'MEETING'),
    [props.roomGroups],
  );
  const activeMeeting =
    props.activeMeetingId
      ? props.roomGroups.find(
          (g) =>
            g.kind === 'MEETING' &&
            g.id === props.activeMeetingId &&
            (g.myStatus === 'HOST' || g.myStatus === 'APPROVED'),
        ) ?? null
      : null;

  const dynamicCoStudySeats = useMemo<SeatSpot[]>(() => {
    const coStudyGroups = props.roomGroups.filter((g) => g.kind === 'CO_STUDY');
    const out: SeatSpot[] = [];
    for (const areaId of Object.keys(CO_STUDY_AREAS)) {
      const group = coStudyGroups.find((g) => g.areaId === areaId);
      const area = CO_STUDY_AREAS[areaId];
      const totalChairs = group ? group.maxMembers : area.kind === 'table' ? 2 : 2;
      const memberCount = group ? group.approvedMembers.length : 0;
      const chairs = computeCoStudyChairs(areaId, totalChairs);
      chairs.forEach((ch, idx) => {
        out.push({
          seatId: ch.id,
          zone: 'CO_STUDY',
          position: ch.position,
          yaw: ch.yaw,
          occupied: idx < memberCount,
        });
      });
    }
    return out;
  }, [props.roomGroups]);

  const restRoomOccupantCount = useMemo(() => {
    let count = 0;
    let maxSeatIdx = 0;
    const trackSeat = (seatId?: string | null) => {
      if (!seatId || !seatId.startsWith('rest-lounger-')) return;
      const n = Number(seatId.slice('rest-lounger-'.length));
      if (Number.isInteger(n) && n > maxSeatIdx) maxSeatIdx = n;
    };
    const myInRest = props.seatedSpot?.zone === 'REST_ROOM' || props.seatedSpot?.seatId.startsWith('rest-lounger-');
    if (myInRest) {
      count += 1;
      trackSeat(props.seatedSpot?.seatId);
    }
    for (const peer of props.livePeers) {
      if (peer.zone === 'REST_ROOM' || peer.seatId?.startsWith('rest-lounger-')) {
        count += 1;
        trackSeat(peer.seatId);
      }
    }
    return Math.max(count, maxSeatIdx);
  }, [props.seatedSpot?.zone, props.seatedSpot?.seatId, props.livePeers]);

  const dynamicRestRoomBeds = useMemo(
    () => computeRestRoomBeds(restRoomOccupantCount),
    [restRoomOccupantCount],
  );
  const dynamicRestRoomSeats = useMemo<SeatSpot[]>(
    () => dynamicRestRoomBeds.map((b) => b.seat),
    [dynamicRestRoomBeds],
  );

  return (
    <Canvas
      frameloop={props.isAppVisible === false ? 'demand' : 'always'}
      dpr={IS_MOBILE_GPU ? [1, 1.15] : [1, 1.5]}
      shadows={IS_MOBILE_GPU ? true : 'percentage'}
      camera={{ position: [0, 15.5, 25.5], fov: 44 }}
      gl={{
        antialias: !IS_MOBILE_GPU,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.06,
      }}
      style={{ width: '100%', height: '100%' }}
    >
      <color attach="background" args={['#e9e2d4']} />
      <fog attach="fog" args={['#e9e2d4', 46, 98]} />

      <hemisphereLight args={['#f6fbff', '#b99b78', IS_MOBILE_GPU ? 0.9 : 0.72]} />
      <directionalLight
        position={[22, 34, 20]}
        intensity={IS_MOBILE_GPU ? 1.45 : 1.55}
        color="#fff4de"
        castShadow
        shadow-mapSize={IS_MOBILE_GPU ? [1024, 1024] : [2048, 2048]}
        shadow-camera-left={-34}
        shadow-camera-right={42}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-22, 16, -16]} intensity={0.45} color="#cce1f2" />

      <pointLight position={[12.5, 2.5, -9.8]} intensity={6.0} distance={14} color="#ffdba1" />
      <pointLight position={[22.0, 2.6, 11.2]} intensity={5.0} distance={12} color="#ffe0b2" />
      <pointLight position={[33.0, 2.5, 11.0]} intensity={4.2} distance={12} color="#e5f2eb" />
      <pointLight position={[-15.0, 2.8, 0.8]} intensity={4.0} distance={12} color="#fff2dc" />

      {!IS_MOBILE_GPU && <Environment preset="apartment" environmentIntensity={0.28} />}

      <FloorPlanes onFloorClick={handleFloorClick} />
      <ArchitectureWalls />
      <StaticFurniture />

      {/* Seat availability markers placed directly on actual 3D chair seats (hide private Meeting Room & dynamic Co-Study seats) */}
      {SEATS.filter(
        (seat) =>
          seat.zone !== 'CO_STUDY' &&
          (seat.zone !== 'MEETING_ROOM' || activeMeeting !== null || Boolean(props.isLobbyLecturer)) &&
          (seat.zone !== 'LECTURER_ROOM' ||
            Boolean(props.isLobbyLecturer) ||
            (Boolean(props.allowLecturerRoomVisit) && seat.seatId.startsWith('lecturer-guest-'))),
      ).map((seat) => {
        const isWaitingDoubt = props.waitingBoothIds.has(seat.seatId);
        const isOccupied = props.occupiedSeatIds.has(seat.seatId);
        const isMine = props.seatedSpot?.seatId === seat.seatId;
  return (
          <group
            key={seat.seatId}
            position={[seat.position[0], seat.zone === 'LOUNGE' || seat.zone === 'REST_ROOM' ? 0.52 : 0.50, seat.position[2]]}
          >
            <mesh
              geometry={SEAT_RING_GEO}
              material={
                isWaitingDoubt
                  ? SEAT_RING_MAT_WAITING
                  : isMine
                    ? SEAT_RING_MAT_MINE
                    : isOccupied
                      ? SEAT_RING_MAT_OCCUPIED
                      : SEAT_RING_MAT_OPEN
              }
            />
            {isWaitingDoubt && (
              <Html position={[0, 1.8, 0]} center zIndexRange={[5, 0]}>
                <div
                  style={{
                    background: '#d98245',
                    color: '#fff',
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: 13,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
                  }}
                >
                  ?
                </div>
              </Html>
            )}
          </group>
        );
      })}

      <RoomLabels />

      <Suspense fallback={null}>
        <DynamicCoStudyGroups roomGroups={props.roomGroups} />
      </Suspense>

      {/* Extendable Rest Room Bed Row — grows automatically edge-to-edge as more characters rest */}
      <Suspense fallback={null}>
        {dynamicRestRoomBeds.map((bed) => {
          const isOccupied = props.occupiedSeatIds.has(bed.seat.seatId);
          const isMine = props.seatedSpot?.seatId === bed.seat.seatId;
          return (
            <group key={bed.seat.seatId}>
              <GlbModel
                name="rest_lounger"
                position={bed.modelPos}
                rotationY={bed.modelRotY}
              />
              <mesh
                geometry={SEAT_RING_GEO}
                material={isMine ? REST_RING_MAT_MINE : isOccupied ? REST_RING_MAT_OCCUPIED : REST_RING_MAT_OPEN}
                position={[bed.seat.position[0], 0.44, bed.seat.position[2]]}
              />
            </group>
          );
        })}
      </Suspense>

      {/* Dynamically spawned N+1th overflow desks/chairs seamlessly matching existing room furniture */}
      <Suspense fallback={null}>
        {props.overflowSeats.map((ov) => {
          const isOccupied = props.occupiedSeatIds.has(ov.seat.seatId);
          const isMine = props.seatedSpot?.seatId === ov.seat.seatId;
          return (
            <group key={ov.seat.seatId}>
              {ov.model && (
                <GlbModel
                  name={ov.model}
                  position={ov.modelPos}
                  rotationY={ov.modelRotY}
                />
              )}
              <mesh
                geometry={SEAT_RING_GEO}
                material={isMine ? SEAT_RING_MAT_MINE : isOccupied ? SEAT_RING_MAT_OCCUPIED : SEAT_RING_MAT_OPEN}
                position={[ov.seat.position[0], ov.seat.zone === 'LOUNGE' || ov.seat.zone === 'REST_ROOM' ? 0.52 : 0.50, ov.seat.position[2]]}
              />
            </group>
          );
        })}
      </Suspense>

      <Suspense fallback={null}>
        <MeetingRoomPrivacyShell
          activeMeeting={activeMeeting}
          isLobbyLecturer={Boolean(props.isLobbyLecturer)}
          allMeetings={allMeetings}
        />
      </Suspense>

      {/* Real STOMP-synchronized multiplayer learners only (zero computer/bot avatars) */}
      <Suspense fallback={null}>
        {props.livePeers.map((peer) => (
          <RemotePeerAvatar key={peer.userId} peer={peer} />
        ))}
      </Suspense>
      {props.onFps && <FpsReporter onFps={props.onFps} />}

      <PlayerRig
        avatarConfig={props.avatarConfig}
        joystickRef={props.joystickRef}
        walkGoalRef={walkGoalRef}
        externalWalkGoal={props.walkGoal}
        seatedSpot={props.seatedSpot}
        dynamicCoStudySeats={dynamicCoStudySeats}
        dynamicRestRoomSeats={dynamicRestRoomSeats}
        overflowSeats={props.overflowSeats}
        occupiedSeatIds={props.occupiedSeatIds}
        hasActiveMeeting={activeMeeting !== null || Boolean(props.isLobbyLecturer)}
        allowLecturerRoom={Boolean(props.isLobbyLecturer) || Boolean(props.allowLecturerRoomVisit)}
        isLecturerPresentInRoom={Boolean(props.isLecturerPresentInRoom)}
        onApproachLecturerDoor={props.onApproachLecturerDoor}
        onLecturerDenied={props.onLecturerDenied}
        onPlayerMove={props.onPlayerMove}
        onAutoSitArrive={props.onAutoSitArrive}
        onActivity={props.onActivity}
        onApproachMeetingDoor={props.onApproachMeetingDoor}
        onZoneChange={props.onZoneChange}
        onNearSeatChange={props.onNearSeatChange}
        onStandUp={props.onStandUp}
      />
    </Canvas>
  );
});
