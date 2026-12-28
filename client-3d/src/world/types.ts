export type ZoneType =
  | 'LOBBY'
  | 'EXAM_HALL'
  | 'STUDY_CENTER'
  | 'DOUBT_CENTER'
  | 'CO_STUDY'
  | 'MEETING_ROOM'
  | 'LOUNGE'
  | 'REST_ROOM'
  | 'LECTURER_ROOM';

export type UserRole = 'STUDENT' | 'STAFF';

export const MAX_ATMOSPHERES_PER_STAFF = 1;

export interface HallSettings {
  id: string;
  name: string;
  subjectTag: string;
  createdBy: string;
  assignedStudents: number;
  maxCapacity: number;
  examMode: boolean;
  announcement: string;
  allowStudentGroups: boolean;
  voiceEnabled: boolean;
  isPrivate?: boolean;
  inviteCode?: string;
}

export interface ZoneMeta {
  type: ZoneType;
  label: string;
  shortLabel: string;
  color: string;
  isFocus: boolean;
  isBreak: boolean;
  voiceAllowed: boolean;
  spawn: [number, number]; // [x, z]
  bounds: { xMin: number; xMax: number; zMin: number; zMax: number };
}

// Spacious 55m × 32m campus layout (X: -27..+28, Z: -16..+16)
export const ZONE_META: Record<ZoneType, ZoneMeta> = {
  LOBBY: {
    type: 'LOBBY',
    label: 'Lobby & Reception',
    shortLabel: 'Lobby',
    color: '#6b6e6b',
    isFocus: false,
    isBreak: false,
    voiceAllowed: false,
    spawn: [0, 10.5],
    bounds: { xMin: -4, xMax: 4, zMin: -16, zMax: 16 },
  },
  EXAM_HALL: {
    type: 'EXAM_HALL',
    label: 'Exam Hall',
    shortLabel: 'Exam',
    color: '#c44e48',
    isFocus: true,
    isBreak: false,
    voiceAllowed: false,
    spawn: [-14.0, -5.8],
    bounds: { xMin: -27, xMax: -4, zMin: -16, zMax: -4 },
  },
  STUDY_CENTER: {
    type: 'STUDY_CENTER',
    label: 'Quiet Study Center',
    shortLabel: 'Study',
    color: '#3b6e8c',
    isFocus: true,
    isBreak: false,
    voiceAllowed: false,
    spawn: [14.0, -5.0],
    bounds: { xMin: 4, xMax: 28, zMin: -16, zMax: -3 },
  },
  DOUBT_CENTER: {
    type: 'DOUBT_CENTER',
    label: 'Doubt Clearing Center',
    shortLabel: 'Doubts',
    color: '#d98245',
    isFocus: true,
    isBreak: false,
    voiceAllowed: true,
    spawn: [-14.0, 3.6],
    bounds: { xMin: -27, xMax: -4, zMin: -4, zMax: 6 },
  },
  CO_STUDY: {
    type: 'CO_STUDY',
    label: 'Co-Study Booths',
    shortLabel: 'Co-Study',
    color: '#5d8a66',
    isFocus: true,
    isBreak: false,
    voiceAllowed: true,
    spawn: [13.5, 4.0],
    bounds: { xMin: 4, xMax: 28, zMin: -3, zMax: 6 },
  },
  MEETING_ROOM: {
    type: 'MEETING_ROOM',
    label: 'Group Meeting Room',
    shortLabel: 'Meeting',
    color: '#3b6e8c',
    isFocus: true,
    isBreak: false,
    voiceAllowed: true,
    spawn: [-8.5, 11.2],
    bounds: { xMin: -27, xMax: -4, zMin: 6, zMax: 16 },
  },
  LOUNGE: {
    type: 'LOUNGE',
    label: 'Resting Lounge',
    shortLabel: 'Lounge',
    color: '#e0b24c',
    isFocus: false,
    isBreak: true,
    voiceAllowed: true,
    spawn: [12.5, 11.0],
    bounds: { xMin: 4, xMax: 28, zMin: 6, zMax: 16 },
  },
  REST_ROOM: {
    type: 'REST_ROOM',
    label: 'Rest Room (Timer Paused)',
    shortLabel: 'Rest Room',
    color: '#6e7f77',
    isFocus: false,
    isBreak: false,
    voiceAllowed: false,
    spawn: [30.2, 11.0],
    bounds: { xMin: 28, xMax: 38, zMin: 6, zMax: 16 },
  },
  LECTURER_ROOM: {
    type: 'LECTURER_ROOM',
    label: 'Lecturer & Staff Room',
    shortLabel: 'Lecturer',
    color: '#7a4f7d',
    isFocus: false,
    isBreak: false,
    voiceAllowed: true,
    spawn: [0, -11.6],
    bounds: { xMin: -4, xMax: 4, zMin: -16, zMax: -10.5 },
  },
};

export type HairStyle = 'layered' | 'short' | 'bob' | 'curly' | 'ponytail';
export type AvatarGender = 'female_saree' | 'anarkali' | 'male';
export type SareeDesign = 'solid' | 'brocade' | 'zari_border' | 'butta' | 'ombre';
export type AnarkaliDesign = 'solid' | 'zari_border' | 'butta' | 'kali_stripes' | 'ombre';

export interface AvatarConfig {
  gender?: AvatarGender;
  displayName: string;
  skinTone: string;
  hairStyle: HairStyle;
  hairColor: string;
  outfitColor: string;       // Jacket upper yoke / Male navy bomber / Saree / Anarkali color
  jacketLowerColor: string;  // Jacket lower body / Saree blouse color
  sareeDesign?: SareeDesign; // Saree pattern style
  anarkaliDesign?: AnarkaliDesign; // Anarkali pattern style
  pantsColor: string;        // Cargo joggers / skirt
  shoeAccentColor: string;   // Sneaker/boot panels
  backpackColor: string;
  hasGlasses: boolean;
  hasHeadphones: boolean;
  hasBackpack: boolean;
}

export const DEFAULT_SAREE_AVATAR: AvatarConfig = {
  gender: 'female_saree',
  displayName: 'Study Learner',
  skinTone: '#EBC3A4',
  hairStyle: 'layered',
  hairColor: '#3D2A22',
  outfitColor: '#E6A398',
  jacketLowerColor: '#1D1D1D',
  sareeDesign: 'solid',
  pantsColor: '#E6A398',
  shoeAccentColor: '#B4B6B8',
  backpackColor: '#E6A398',
  hasGlasses: false,
  hasHeadphones: false,
  hasBackpack: false,
};

export const DEFAULT_ANARKALI_AVATAR: AvatarConfig = {
  gender: 'anarkali',
  displayName: 'Study Learner',
  skinTone: '#EBC3A4',
  hairStyle: 'layered',
  hairColor: '#3D2A22',
  outfitColor: '#1E1E20',
  jacketLowerColor: '#C8A24A',
  anarkaliDesign: 'solid',
  pantsColor: '#1E1E20',
  shoeAccentColor: '#C8A24A',
  backpackColor: '#1E1E20',
  hasGlasses: false,
  hasHeadphones: false,
  hasBackpack: false,
};

export const DEFAULT_MALE_AVATAR: AvatarConfig = {
  gender: 'male',
  displayName: 'Study Learner',
  skinTone: '#EAC2A4',
  hairStyle: 'short',
  hairColor: '#4A352A',
  outfitColor: '#355170',
  jacketLowerColor: '#5E635B',
  pantsColor: '#4A4D48',
  shoeAccentColor: '#31485F',
  backpackColor: '#31485F',
  hasGlasses: false,
  hasHeadphones: false,
  hasBackpack: false,
};

export const DEFAULT_AVATAR: AvatarConfig = { ...DEFAULT_SAREE_AVATAR };

export interface SeatSpot {
  seatId: string;
  zone: ZoneType;
  position: [number, number, number];
  yaw: number;
  occupied?: boolean;
}

export interface DoubtTicket {
  id: string;
  boothId: string;
  subject: string;
  title: string;
  description: string;
  status: 'WAITING' | 'CLAIMED' | 'RESOLVED';
  messages: { id: string; sender: 'me' | 'peer'; text: string }[];
}

export interface RoomJoinRequest {
  userId: string;
  name: string;
  state: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export const CAMPUS_LEARNERS: string[] = [
  'Riya',
  'Karthik',
  'Arjun',
  'Priya',
  'Vikram',
  'Neha',
  'Ananya',
  'Rohan',
  'Maya',
  'Leo',
];

export interface RoomGroupSession {
  id: string;
  kind: 'MEETING' | 'CO_STUDY';
  title: string;
  inviteCode?: string;
  sharedWith?: string[];
  hostName: string;
  isMyGroup: boolean;
  areaId: string;
  maxMembers: number;
  approvedMembers: string[];
  pendingRequests: RoomJoinRequest[];
  myStatus: 'HOST' | 'APPROVED' | 'PENDING' | 'REJECTED' | 'NONE';
  official?: boolean;
  muteAll?: boolean;
  allowedSpeakers?: string[];
  messages?: { id: string; sender: string; text: string }[];
}

export function detectZone(x: number, z: number): ZoneType {
  for (const key of Object.keys(ZONE_META) as ZoneType[]) {
    if (key === 'LOBBY') continue;
    const b = ZONE_META[key].bounds;
    if (x >= b.xMin && x <= b.xMax && z >= b.zMin && z <= b.zMax) {
      return key;
    }
  }
  return 'LOBBY';
}

export function formatHms(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}
