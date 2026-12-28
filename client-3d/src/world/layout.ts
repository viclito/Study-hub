import { SeatSpot, ZoneType } from './types';

export interface FurniturePlacement {
  model: string;
  pos: [number, number, number];
  rotY?: number;
  scale?: number;
  seatPrefix?: string;
  seatZone?: ZoneType;
}

export interface WallSegment {
  pos: [number, number, number];
  size: [number, number, number];
  kind: 'solid' | 'glass' | 'low';
}

interface LocalSeatDef {
  lx: number;
  lz: number;
  targetX: number;
  targetZ: number;
  seatY?: number;
}

const LOCAL_SEATS_BY_MODEL: Record<string, LocalSeatDef[]> = {
  exam_desk: [{ lx: 0, lz: -0.52, targetX: 0, targetZ: 0, seatY: 0.04 }],
  study_cubicle: [{ lx: 0, lz: -0.56, targetX: 0, targetZ: 0, seatY: 0.04 }],
  computer_desk: [{ lx: 0, lz: -0.54, targetX: 0, targetZ: 0, seatY: 0.04 }],
  doubt_table: [
    { lx: -0.92, lz: 0, targetX: 0, targetZ: 0, seatY: 0.04 },
    { lx: 0.92, lz: 0, targetX: 0, targetZ: 0, seatY: 0.04 },
  ],
  diner_booth: [
    { lx: 0, lz: -0.78, targetX: 0, targetZ: 0, seatY: 0.08 },
    { lx: 0, lz: 0.78, targetX: 0, targetZ: 0, seatY: 0.08 },
  ],
  conference_table: [
    { lx: -1.2, lz: -0.98, targetX: -1.2, targetZ: 0, seatY: 0.06 },
    { lx: 0, lz: -0.98, targetX: 0, targetZ: 0, seatY: 0.06 },
    { lx: 1.2, lz: -0.98, targetX: 1.2, targetZ: 0, seatY: 0.06 },
    { lx: -1.2, lz: 0.98, targetX: -1.2, targetZ: 0, seatY: 0.06 },
    { lx: 0, lz: 0.98, targetX: 0, targetZ: 0, seatY: 0.06 },
    { lx: 1.2, lz: 0.98, targetX: 1.2, targetZ: 0, seatY: 0.06 },
  ],
  sofa: [
    { lx: -0.42, lz: -0.18, targetX: -0.42, targetZ: -1.0, seatY: 0.1 },
    { lx: 0.42, lz: -0.18, targetX: 0.42, targetZ: -1.0, seatY: 0.1 },
  ],
  reception_desk: [{ lx: 0, lz: -0.68, targetX: 0, targetZ: 0.4, seatY: 0.04 }],
  co_study_chair: [{ lx: 0, lz: 0, targetX: 0, targetZ: 1.0, seatY: 0.04 }],
  beanbag: [{ lx: 0, lz: -0.05, targetX: 0, targetZ: -1.0, seatY: -0.08 }],
  rest_lounger: [{ lx: 0, lz: 0.04, targetX: 0, targetZ: -1.0, seatY: 0.12 }],
};

// Spacious 55m × 32m floorplan (X: -27..+28, Z: -16..+16) with wide airy aisles
export const FURNITURE: FurniturePlacement[] = [
  // Lecturer & Staff Room (X: -4..+4, Z: -16..-10.5) — desk faces students (+Z), monitor faces lecturer (-Z)
  { model: 'reception_desk', pos: [0, 0, -13.8], rotY: 0 },
  // Physical lecturer chair directly behind the desk facing south toward the 3 visitor chairs & campus
  { model: 'co_study_chair', pos: [0, 0, -14.48], rotY: 0, seatPrefix: 'lecturer-desk-1', seatZone: 'LECTURER_ROOM' },
  // 3 visitor/student chairs positioned directly opposite the lecturer's desk for called students
  { model: 'co_study_chair', pos: [-1.15, 0, -12.1], rotY: Math.atan2(1.15, -1.7), seatPrefix: 'lecturer-guest-1', seatZone: 'LECTURER_ROOM' },
  { model: 'co_study_chair', pos: [0.0, 0, -12.1], rotY: Math.PI, seatPrefix: 'lecturer-guest-2', seatZone: 'LECTURER_ROOM' },
  { model: 'co_study_chair', pos: [1.15, 0, -12.1], rotY: Math.atan2(-1.15, -1.7), seatPrefix: 'lecturer-guest-3', seatZone: 'LECTURER_ROOM' },
  { model: 'bookshelf', pos: [-2.6, 0, -15.3], rotY: 0 },
  { model: 'bookshelf', pos: [2.6, 0, -15.3], rotY: 0 },
  { model: 'whiteboard', pos: [0, 1.05, -15.72] },
  { model: 'plant', pos: [-2.9, 0, -11.4] },
  { model: 'plant', pos: [2.9, 0, -11.4] },

  // Central Lobby Boulevard (X: -4..+4, 8m wide)
  { model: 'reception_desk', pos: [0, 0, 1.0], rotY: 0 },
  { model: 'plant', pos: [-2.8, 0, 14.4] },
  { model: 'plant', pos: [2.8, 0, 14.4] },

  // Exam Hall (X: -27..-4, Z: -16..-4) — generous spacing between rows & desks
  { model: 'exam_desk', pos: [-22.4, 0, -11.6], rotY: Math.PI, seatPrefix: 'exam-desk-1', seatZone: 'EXAM_HALL' },
  { model: 'exam_desk', pos: [-18.8, 0, -11.6], rotY: Math.PI, seatPrefix: 'exam-desk-2', seatZone: 'EXAM_HALL' },
  { model: 'exam_desk', pos: [-15.2, 0, -11.6], rotY: Math.PI, seatPrefix: 'exam-desk-3', seatZone: 'EXAM_HALL' },
  { model: 'exam_desk', pos: [-11.6, 0, -11.6], rotY: Math.PI, seatPrefix: 'exam-desk-4', seatZone: 'EXAM_HALL' },
  { model: 'exam_desk', pos: [-8.0, 0, -11.6], rotY: Math.PI, seatPrefix: 'exam-desk-5', seatZone: 'EXAM_HALL' },
  { model: 'exam_desk', pos: [-22.4, 0, -7.8], rotY: Math.PI, seatPrefix: 'exam-desk-6', seatZone: 'EXAM_HALL' },
  { model: 'exam_desk', pos: [-18.8, 0, -7.8], rotY: Math.PI, seatPrefix: 'exam-desk-7', seatZone: 'EXAM_HALL' },
  { model: 'exam_desk', pos: [-15.2, 0, -7.8], rotY: Math.PI, seatPrefix: 'exam-desk-8', seatZone: 'EXAM_HALL' },
  { model: 'exam_desk', pos: [-11.6, 0, -7.8], rotY: Math.PI, seatPrefix: 'exam-desk-9', seatZone: 'EXAM_HALL' },
  { model: 'exam_desk', pos: [-8.0, 0, -7.8], rotY: Math.PI, seatPrefix: 'exam-desk-10', seatZone: 'EXAM_HALL' },
  { model: 'plant', pos: [-25.5, 0, -14.5] },
  { model: 'plant', pos: [-5.5, 0, -14.5] },

  // Quiet Study Center (X: +4..+28, Z: -16..-3) — airy cubicles, bookshelves & PC stations
  { model: 'study_cubicle', pos: [7.6, 0, -12.0], rotY: Math.PI, seatPrefix: 'study-cubicle-1', seatZone: 'STUDY_CENTER' },
  { model: 'study_cubicle', pos: [11.0, 0, -12.0], rotY: Math.PI, seatPrefix: 'study-cubicle-2', seatZone: 'STUDY_CENTER' },
  { model: 'study_cubicle', pos: [14.4, 0, -12.0], rotY: Math.PI, seatPrefix: 'study-cubicle-3', seatZone: 'STUDY_CENTER' },
  { model: 'study_cubicle', pos: [17.8, 0, -12.0], rotY: Math.PI, seatPrefix: 'study-cubicle-4', seatZone: 'STUDY_CENTER' },
  { model: 'study_cubicle', pos: [7.6, 0, -7.4], rotY: Math.PI, seatPrefix: 'study-cubicle-5', seatZone: 'STUDY_CENTER' },
  { model: 'study_cubicle', pos: [11.0, 0, -7.4], rotY: Math.PI, seatPrefix: 'study-cubicle-6', seatZone: 'STUDY_CENTER' },
  { model: 'study_cubicle', pos: [14.4, 0, -7.4], rotY: Math.PI, seatPrefix: 'study-cubicle-7', seatZone: 'STUDY_CENTER' },
  { model: 'study_cubicle', pos: [17.8, 0, -7.4], rotY: Math.PI, seatPrefix: 'study-cubicle-8', seatZone: 'STUDY_CENTER' },
  { model: 'bookshelf', pos: [21.2, 0, -15.2], rotY: 0 },
  { model: 'bookshelf', pos: [22.8, 0, -15.2], rotY: 0 },
  { model: 'bookshelf', pos: [24.4, 0, -15.2], rotY: 0 },
  { model: 'bookshelf', pos: [26.0, 0, -15.2], rotY: 0 },
  { model: 'computer_desk', pos: [23.8, 0, -10.8], rotY: -Math.PI / 2, seatPrefix: 'study-pc-1', seatZone: 'STUDY_CENTER' },
  { model: 'computer_desk', pos: [23.8, 0, -7.2], rotY: -Math.PI / 2, seatPrefix: 'study-pc-2', seatZone: 'STUDY_CENTER' },
  { model: 'plant', pos: [5.6, 0, -14.5] },
  { model: 'plant', pos: [26.4, 0, -4.6] },

  // Doubt Clearing Center (X: -27..-4, Z: -4..+6) — wide spacing between booths
  { model: 'doubt_table', pos: [-21.5, 0, 0.8], seatPrefix: 'doubt-booth-1', seatZone: 'DOUBT_CENTER' },
  { model: 'doubt_table', pos: [-15.0, 0, 0.8], seatPrefix: 'doubt-booth-2', seatZone: 'DOUBT_CENTER' },
  { model: 'doubt_table', pos: [-8.5, 0, 0.8], seatPrefix: 'doubt-booth-3', seatZone: 'DOUBT_CENTER' },
  { model: 'whiteboard', pos: [-21.5, 1.05, -3.72] },
  { model: 'whiteboard', pos: [-15.0, 1.05, -3.72] },
  { model: 'whiteboard', pos: [-8.5, 1.05, -3.72] },
  { model: 'plant', pos: [-25.5, 0, 4.4] },

  // Co-Study Booths (X: +4..+28, Z: -3..+6) — standalone tables spawn exact dynamic chairs 1:1 with group size!
  { model: 'co_study_table', pos: [9.0, 0, 1.2] },
  { model: 'co_study_table', pos: [14.5, 0, 1.2] },
  { model: 'diner_booth', pos: [20.2, 0, 1.2], seatPrefix: 'costudy-booth-1', seatZone: 'CO_STUDY' },
  { model: 'diner_booth', pos: [24.6, 0, 1.2], seatPrefix: 'costudy-booth-2', seatZone: 'CO_STUDY' },

  // Group Meeting Room (X: -27..-4, Z: +6..+16)
  { model: 'conference_table', pos: [-15.5, 0, 11.0], seatPrefix: 'meeting-seat', seatZone: 'MEETING_ROOM' },
  { model: 'whiteboard', pos: [-18.5, 1.05, 6.28] },
  { model: 'whiteboard', pos: [-12.5, 1.05, 6.28] },
  { model: 'plant', pos: [-25.2, 0, 7.6] },
  { model: 'plant', pos: [-5.6, 0, 14.4] },

  // Resting Lounge (X: +4..+28, Z: +6..+16) — Tea & Short Break Zone (break timer runs)
  { model: 'beanbag', pos: [7.6, 0, 9.8], rotY: 0.4, seatPrefix: 'lounge-beanbag-1', seatZone: 'LOUNGE' },
  { model: 'beanbag', pos: [10.0, 0, 11.0], rotY: -0.3, seatPrefix: 'lounge-beanbag-2', seatZone: 'LOUNGE' },
  { model: 'beanbag', pos: [8.0, 0, 13.0], rotY: 1.2, seatPrefix: 'lounge-beanbag-3', seatZone: 'LOUNGE' },
  { model: 'sofa', pos: [16.0, 0, 8.6], rotY: Math.PI, seatPrefix: 'lounge-sofa-n', seatZone: 'LOUNGE' },
  { model: 'sofa', pos: [16.0, 0, 13.2], rotY: 0, seatPrefix: 'lounge-sofa-s', seatZone: 'LOUNGE' },
  { model: 'coffee_counter', pos: [22.8, 0, 14.3], rotY: 0 },
  { model: 'vending_machine', pos: [26.2, 0, 7.6], rotY: -Math.PI / 2 },
  { model: 'vending_machine', pos: [26.2, 0, 9.2], rotY: -Math.PI / 2 },
  { model: 'plant', pos: [5.6, 0, 14.2] },
  { model: 'plant', pos: [21.2, 0, 7.4] },

  // Dedicated Rest Room (X: +28..+38, Z: +6..+16) — Total Long Rest (all timers paused)
  // Sleeping beds are spawned dynamically edge-to-edge via computeRestRoomBeds() so the bed
  // extends automatically to match how many characters enter the Rest Room!
  { model: 'beanbag', pos: [36.6, 0, 10.6], rotY: -Math.PI / 2, seatPrefix: 'rest-beanbag-1', seatZone: 'REST_ROOM' },
  { model: 'beanbag', pos: [36.6, 0, 12.6], rotY: -Math.PI / 2, seatPrefix: 'rest-beanbag-2', seatZone: 'REST_ROOM' },
  { model: 'plant', pos: [29.0, 0, 7.2] },
  { model: 'plant', pos: [29.0, 0, 14.8] },
];

export const SEATS: SeatSpot[] = FURNITURE.flatMap((item) => {
  if (!item.seatPrefix || !item.seatZone) return [];
  const localDefs = LOCAL_SEATS_BY_MODEL[item.model];
  if (!localDefs) return [];

  const rotY = item.rotY ?? 0;
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const [fx, , fz] = item.pos;

  return localDefs.map((d, idx) => {
    const worldX = fx + d.lx * c + d.lz * s;
    const worldZ = fz - d.lx * s + d.lz * c;
    const tx = fx + d.targetX * c + d.targetZ * s;
    const tz = fz - d.targetX * s + d.targetZ * c;
    const yaw = Math.atan2(tx - worldX, tz - worldZ);
    const id =
      localDefs.length === 1 ? item.seatPrefix! : `${item.seatPrefix}-${idx + 1}`;
    return {
      seatId: id,
      zone: item.seatZone!,
      position: [worldX, d.seatY ?? 0.04, worldZ] as [number, number, number],
      yaw,
    };
  });
});

const H = 2.6;
const H_LOW = 0.85;
const T = 0.3;

export const WALLS: WallSegment[] = [
  // Outer walls: X -27..+28 (55m), Z -16..+16 (32m) + East Rest Room wing (X +28..+38, Z +6..+16)
  { pos: [0.5, H / 2, -16.0], size: [55.3, H, T], kind: 'solid' },
  { pos: [-27.0, H / 2, 0], size: [T, H, 32.3], kind: 'solid' },
  { pos: [28.0, H / 2, -5.0], size: [T, H, 22.3], kind: 'solid' },
  // Partition: Resting Lounge / Rest Room (X = +28.0, doorway Z +10.5..+13.5)
  { pos: [28.0, H / 2, 8.25], size: [T, H, 4.5], kind: 'solid' },
  { pos: [28.0, H / 2, 14.85], size: [T, H, 2.6], kind: 'solid' },
  // Rest Room outer perimeter (X: +28..+38, Z: +6..+16)
  { pos: [33.0, H / 2, 6.0], size: [10.3, H, T], kind: 'solid' },
  { pos: [38.0, H / 2, 11.0], size: [T, H, 10.3], kind: 'solid' },
  { pos: [33.0, H_LOW / 2, 16.0], size: [10.3, H_LOW, T], kind: 'low' },

  // South cutaway wall with wide glass entrance doors
  { pos: [-15.5, H_LOW / 2, 16.0], size: [23.0, H_LOW, T], kind: 'low' },
  { pos: [0.0, H_LOW / 2, 16.0], size: [8.0, H_LOW, T], kind: 'glass' },
  { pos: [16.0, H_LOW / 2, 16.0], size: [24.0, H_LOW, T], kind: 'low' },

  // Glass partition separating Lecturer & Staff Room (Z = -10.5, wide central doorway X -1.8..+1.8)
  { pos: [-2.9, H / 2, -10.5], size: [2.2, H, 0.16], kind: 'glass' },
  { pos: [2.9, H / 2, -10.5], size: [2.2, H, 0.16], kind: 'glass' },

  // Divider: Exam Hall / Doubt Center (Z = -4.0, wide doorway X -17..-13)
  { pos: [-22.0, H / 2, -4.0], size: [10.0, H, T], kind: 'solid' },
  { pos: [-8.5, H / 2, -4.0], size: [9.0, H, T], kind: 'solid' },

  // Divider: Doubt Center / Meeting Room GLASS WALL (Z = +6.0, doorway X -10.5..-6.5)
  { pos: [-18.75, H / 2, 6.0], size: [16.5, H, 0.16], kind: 'glass' },
  { pos: [-5.25, H / 2, 6.0], size: [2.5, H, 0.16], kind: 'glass' },

  // Divider: Left wing / Central Lobby (X = -4.0, wide doorways at Z -9.5..-6.0, -0.5..+3.0, +9.5..+13.0)
  { pos: [-4.0, H / 2, -12.75], size: [T, H, 6.5], kind: 'solid' },
  { pos: [-4.0, H / 2, -3.25], size: [T, H, 5.5], kind: 'solid' },
  { pos: [-4.0, H / 2, 6.25], size: [T, H, 6.5], kind: 'solid' },
  { pos: [-4.0, H / 2, 14.5], size: [0.16, H, 3.0], kind: 'glass' },

  // Divider: Central Lobby / Right wing (X = +4.0, wide doorways at Z -9.5..-6.0, -0.5..+3.0, +9.5..+13.0)
  { pos: [4.0, H / 2, -12.75], size: [T, H, 6.5], kind: 'solid' },
  { pos: [4.0, H / 2, -3.25], size: [T, H, 5.5], kind: 'solid' },
  { pos: [4.0, H / 2, 6.25], size: [T, H, 6.5], kind: 'solid' },
  { pos: [4.0, H / 2, 14.5], size: [T, H, 3.0], kind: 'solid' },

  // Divider: Study Center / Co-Study (Z = -3.0, wide doorway X +12.5..+16.5)
  { pos: [8.25, H / 2, -3.0], size: [8.5, H, T], kind: 'solid' },
  { pos: [22.25, H / 2, -3.0], size: [11.5, H, T], kind: 'solid' },

  // Divider: Co-Study / Resting Lounge (Z = +6.0, wide doorway X +11.5..+15.5)
  { pos: [7.75, H / 2, 6.0], size: [7.5, H, T], kind: 'solid' },
  { pos: [21.75, H / 2, 6.0], size: [12.5, H, T], kind: 'solid' },
];

export const CO_STUDY_AREAS: Record<string, { center: [number, number]; kind: 'table' | 'booth' }> = {
  'costudy-table-1': { center: [9.0, 1.2], kind: 'table' },
  'costudy-table-2': { center: [14.5, 1.2], kind: 'table' },
  'costudy-booth-1': { center: [20.2, 1.2], kind: 'booth' },
  'costudy-booth-2': { center: [24.6, 1.2], kind: 'booth' },
};

export interface DynamicChairSpot {
  id: string;
  position: [number, number, number];
  yaw: number;
  spawnModel: boolean; // false when using built-in diner_booth bench seat
}

/**
 * Computes exact 1:1 chair positions & orientations matching a Co-Study group's member count.
 * Round tables spawn all N chairs in a balanced circle facing the center.
 * Diner booths keep their 2 bench seats and spawn N - 2 extra Sculta chairs at the booth ends.
 */
export function computeCoStudyChairs(areaId: string, totalCount: number): DynamicChairSpot[] {
  const area = CO_STUDY_AREAS[areaId] ?? CO_STUDY_AREAS['costudy-table-1'];
  const [cx, cz] = area.center;
  const n = Math.max(1, Math.min(12, totalCount));

  if (area.kind === 'booth') {
    const spots: DynamicChairSpot[] = [];
    // Built-in north & south booth benches
    if (n >= 1) {
      spots.push({ id: `${areaId}-seat-1`, position: [cx, 0.08, cz - 0.78], yaw: 0, spawnModel: false });
    }
    if (n >= 2) {
      spots.push({ id: `${areaId}-seat-2`, position: [cx, 0.08, cz + 0.78], yaw: Math.PI, spawnModel: false });
    }
    // Dynamic extra Sculta chairs flanking the east/west ends of the booth table
    for (let i = 2; i < n; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tier = Math.floor((i - 2) / 2);
      const x = cx + side * (1.06 + tier * 0.62);
      const z = cz + (tier > 0 ? (i % 4 < 2 ? -0.35 : 0.35) : 0);
      spots.push({
        id: `${areaId}-extra-${i + 1}`,
        position: [x, 0.04, z],
        yaw: Math.atan2(cx - x, cz - z),
        spawnModel: true,
      });
    }
    return spots;
  }

  // Round standalone table: spawn all N Sculta chairs evenly around the table facing inward
  const radius = n <= 4 ? 1.12 : n <= 6 ? 1.28 : n <= 8 ? 1.46 : 1.66;
  return Array.from({ length: n }, (_, i) => {
    const angle = (2 * Math.PI * i) / n;
    const x = cx + Math.sin(angle) * radius;
    const z = cz + Math.cos(angle) * radius;
    return {
      id: `${areaId}-chair-${i + 1}`,
      position: [x, 0.04, z],
      yaw: Math.atan2(cx - x, cz - z),
      spawnModel: true,
    };
  });
}

export interface DynamicRestBedSpot {
  seat: SeatSpot;
  modelPos: [number, number, number];
  modelRotY: number;
}

/**
 * Generates an extendable side-by-side Rest Room bed row that grows dynamically
 * with the number of characters resting inside the Rest Room.
 * North wall holds bays 1..8 (headboards flush along Z=6.4); bays 9..16 extend along Z=15.6.
 */
export function computeRestRoomBeds(occupantCount: number): DynamicRestBedSpot[] {
  const totalBeds = Math.max(2, occupantCount + 1);
  const spacing = 0.96;
  const startX = 30.0;
  return Array.from({ length: totalBeds }, (_, i) => {
    const tier = Math.floor(i / 8);
    const col = i % 8;
    const isSouth = tier % 2 === 1;
    // Keep North row along Z=7.4, South row along Z=14.6, any extra rows tucked inside X>=31.2 clear of doorway & beanbags
    const fx = tier >= 2 ? 31.4 + col * 0.94 : startX + col * spacing;
    const fz = tier >= 2 ? (isSouth ? 12.6 : 9.6) : isSouth ? 14.6 : 7.4;
    const modelRotY = isSouth ? 0 : Math.PI;
    const yaw = isSouth ? Math.PI : 0;
    return {
      seat: {
        seatId: `rest-lounger-${i + 1}`,
        zone: 'REST_ROOM',
        position: [fx, 0, fz],
        yaw,
      },
      modelPos: [fx, 0, fz],
      modelRotY,
    };
  });
}

export const ROOM_LABELS: { label: string; pos: [number, number, number]; color: string }[] = [
  { label: 'EXAM HALL', pos: [-15.2, 0.04, -14.4], color: '#c44e48' },
  { label: 'QUIET STUDY CENTER', pos: [14.0, 0.04, -14.4], color: '#3b6e8c' },
  { label: 'DOUBT CLEARING CENTER', pos: [-15.0, 0.04, -2.5], color: '#d98245' },
  { label: 'CO-STUDY BOOTHS', pos: [15.5, 0.04, -1.6], color: '#5d8a66' },
  { label: 'GROUP MEETING ROOM', pos: [-15.5, 0.04, 14.5], color: '#3b6e8c' },
  { label: 'RESTING LOUNGE', pos: [16.0, 0.04, 7.2], color: '#c7952d' },
  { label: 'REST ROOM (TIMER PAUSED)', pos: [33.0, 0.04, 11.0], color: '#566b61' },
  { label: 'LECTURER ROOM', pos: [0.0, 0.04, -12.4], color: '#7a4f7d' },
];

export interface OverflowSeatDef {
  seat: SeatSpot;
  model: string;
  modelPos: [number, number, number];
  modelRotY: number;
}

/**
 * Dynamically creates an N+1th overflow seat + real Sculta furniture model inside any room
 * whenever all existing seats in that room are occupied. Every overflow seat uses the EXACT
 * same model, rotation, column/row spacing, and seat anchor offset as the existing room furniture
 * so extra seats blend in seamlessly with zero "corner" look.
 */
export function createOverflowSeatForZone(
  zone: ZoneType,
  overflowIdx: number,
  displayNumber: number,
): OverflowSeatDef {
  if (zone === 'EXAM_HALL') {
    // Exact existing X columns & rotY=Math.PI, placed in a matching unobstructed row in front of chalkboard!
    const colsX = [-22.4, -18.8, -15.2, -11.6, -8.0];
    const rowsZ = [-14.0, -5.8, -9.7];
    const fx = colsX[overflowIdx % colsX.length];
    const fz = rowsZ[Math.floor(overflowIdx / colsX.length) % rowsZ.length];
    return {
      seat: {
        seatId: `exam-desk-${displayNumber}`,
        zone,
        position: [fx, 0.04, fz + 0.52],
        yaw: Math.PI,
      },
      model: 'exam_desk',
      modelPos: [fx, 0, fz],
      modelRotY: Math.PI,
    };
  }

  if (zone === 'STUDY_CENTER') {
    // Exact existing cubicle X columns & rotY=Math.PI, matching the existing 2 cubicle rows!
    const colsX = [7.6, 11.0, 14.4, 17.8];
    const rowsZ = [-14.2, -5.1, -9.7];
    const fx = colsX[overflowIdx % colsX.length];
    const fz = rowsZ[Math.floor(overflowIdx / colsX.length) % rowsZ.length];
    return {
      seat: {
        seatId: `study-cubicle-${displayNumber}`,
        zone,
        position: [fx, 0.04, fz + 0.56],
        yaw: Math.PI,
      },
      model: 'study_cubicle',
      modelPos: [fx, 0, fz],
      modelRotY: Math.PI,
    };
  }

  if (zone === 'DOUBT_CENTER') {
    // Exact matching doubt_table columns aligned symmetrically behind the first row!
    const colsX = [-21.5, -15.0, -8.5];
    const tableIdx = Math.floor(overflowIdx / 2);
    const side = overflowIdx % 2 === 0 ? -0.92 : 0.92;
    const fx = colsX[tableIdx % colsX.length];
    const fz = 3.55;
    return {
      seat: {
        seatId: `doubt-booth-${4 + tableIdx}-${(overflowIdx % 2) + 1}`,
        zone,
        position: [fx + side, 0.04, fz],
        yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2,
      },
      model: overflowIdx % 2 === 0 ? 'doubt_table' : '',
      modelPos: [fx, 0, fz],
      modelRotY: 0,
    };
  }

  if (zone === 'CO_STUDY') {
    // Exact matching chair radial ring around co_study_table-1 ([9.0, 1.2]) / table-2 ([14.5, 1.2])
    const areaId = overflowIdx % 2 === 0 ? 'costudy-table-1' : 'costudy-table-2';
    const [cx, cz] = CO_STUDY_AREAS[areaId].center;
    const slot = Math.floor(overflowIdx / 2);
    const angle = (Math.PI / 4) + slot * (Math.PI / 2);
    const radius = 1.28;
    const fx = cx + Math.sin(angle) * radius;
    const fz = cz + Math.cos(angle) * radius;
    const yaw = Math.atan2(cx - fx, cz - fz);
    return {
      seat: {
        seatId: `costudy-seat-${displayNumber}`,
        zone,
        position: [fx, 0.04, fz],
        yaw,
      },
      model: 'co_study_chair',
      modelPos: [fx, 0, fz],
      modelRotY: yaw,
    };
  }

  if (zone === 'MEETING_ROOM') {
    // Exact conference_table grid alignment (1.2m column spacing, +/-0.98m north/south flanks!)
    const colsX = [-17.9, -13.1, -19.1, -11.9];
    const fx = colsX[overflowIdx % colsX.length];
    const north = Math.floor(overflowIdx / colsX.length) % 2 === 0;
    const fz = 11.0 + (north ? -0.98 : 0.98);
    const yaw = north ? 0 : Math.PI;
    return {
      seat: {
        seatId: `meeting-seat-${displayNumber}`,
        zone,
        position: [fx, 0.06, fz],
        yaw,
      },
      model: 'co_study_chair',
      modelPos: [fx, 0, fz],
      modelRotY: yaw,
    };
  }

  if (zone === 'REST_ROOM') {
    const isNorth = overflowIdx % 2 === 0;
    const fz = isNorth ? 7.8 : 14.2;
    const fx = 31.2 + (Math.floor(overflowIdx / 2) % 3) * 2.2;
    const rotY = isNorth ? Math.PI : 0;
    return {
      seat: {
        seatId: `rest-lounger-extra-${displayNumber}`,
        zone: 'REST_ROOM',
        position: [fx, 0.12, fz + (isNorth ? -0.04 : 0.04)],
        yaw: rotY,
      },
      model: 'rest_lounger',
      modelPos: [fx, 0, fz],
      modelRotY: rotY,
    };
  }

  // LOUNGE: exact aligned sofa pair matching existing sofas at X=16.0, Z=[8.6, 13.2]!
  const isNorth = overflowIdx % 2 === 0;
  const fz = isNorth ? 8.6 : 13.2;
  const fx = 19.2 + Math.floor(overflowIdx / 2) * 3.0;
  const rotY = isNorth ? Math.PI : 0;
  return {
    seat: {
      seatId: `lounge-sofa-extra-${displayNumber}`,
      zone: zone === 'LECTURER_ROOM' ? 'LECTURER_ROOM' : 'LOUNGE',
      position: [fx, 0.1, fz + (isNorth ? 0.18 : -0.18)],
      yaw: rotY,
    },
    model: 'sofa',
    modelPos: [fx, 0, fz],
    modelRotY: rotY,
  };
}
