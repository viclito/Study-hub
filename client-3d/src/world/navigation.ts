import { FURNITURE, WALLS } from './layout';

export const AVATAR_RADIUS = 0.34;
const MIN_X = -27.0;
const MAX_X = 38.0;
const MIN_Z = -16.0;
const MAX_Z = 16.0;
const CELL = 0.5;
const GRID_W = Math.ceil((MAX_X - MIN_X) / CELL);
const GRID_H = Math.ceil((MAX_Z - MIN_Z) / CELL);

interface Rect2D {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
}

interface LocalCollider {
  w: number;
  d: number;
  offsetX?: number;
  offsetZ?: number;
}

// Local footprints derived from Sculta (.sculta -> Three.js Y-up), keeping chair
// seats open and reachable while blocking desks, walls, shelves, and counters.
const LOCAL_COLLIDERS: Record<string, LocalCollider> = {
  exam_desk: { w: 1.18, d: 0.56 },
  study_cubicle: { w: 1.32, d: 0.68 },
  computer_desk: { w: 1.22, d: 0.58 },
  bookshelf: { w: 1.26, d: 0.38 },
  doubt_table: { w: 1.02, d: 1.02 },
  co_study_table: { w: 1.16, d: 1.16 },
  diner_booth: { w: 1.34, d: 0.6 },
  conference_table: { w: 4.1, d: 1.24 },
  reception_desk: { w: 2.08, d: 0.78 },
  coffee_counter: { w: 2.28, d: 0.86 },
  vending_machine: { w: 0.94, d: 0.76 },
  sofa: { w: 2.0, d: 0.36, offsetZ: 0.24 },
  rest_lounger: { w: 0.94, d: 0.62, offsetZ: 0.68 },
  plant: { w: 0.46, d: 0.46 },
};

const WALL_RECTS: Rect2D[] = WALLS.map((w) => ({
  xMin: w.pos[0] - w.size[0] / 2,
  xMax: w.pos[0] + w.size[0] / 2,
  zMin: w.pos[2] - w.size[2] / 2,
  zMax: w.pos[2] + w.size[2] / 2,
}));

const FURNITURE_RECTS: Rect2D[] = FURNITURE.flatMap((item) => {
  const def = LOCAL_COLLIDERS[item.model];
  if (!def) return [];
  const rotY = item.rotY ?? 0;
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const ox = def.offsetX ?? 0;
  const oz = def.offsetZ ?? 0;
  const cx = item.pos[0] + ox * c + oz * s;
  const cz = item.pos[2] - ox * s + oz * c;
  // Exact rotated axis-aligned bounding box extents
  const halfX = (Math.abs(def.w * c) + Math.abs(def.d * s)) / 2;
  const halfZ = (Math.abs(def.w * s) + Math.abs(def.d * c)) / 2;
  return [
    {
      xMin: cx - halfX,
      xMax: cx + halfX,
      zMin: cz - halfZ,
      zMax: cz + halfZ,
    },
  ];
});

const ALL_SOLID_RECTS: Rect2D[] = [...WALL_RECTS, ...FURNITURE_RECTS];

/**
 * Pushes a circular avatar out of every intersecting solid wall, glass wall,
 * or furniture AABB. Two relaxation passes handle tight corners smoothly.
 */
export function resolveWallCollision(
  x: number,
  z: number,
  radius = AVATAR_RADIUS,
): { x: number; z: number } {
  const maxAllowedX = z < 6.0 ? 28.0 : MAX_X;
  let px = Math.max(MIN_X + radius + 0.16, Math.min(maxAllowedX - radius - 0.16, x));
  let pz = Math.max(MIN_Z + radius + 0.16, Math.min(MAX_Z - radius - 0.16, z));

  for (let pass = 0; pass < 2; pass++) {
    for (const r of ALL_SOLID_RECTS) {
      const closestX = Math.max(r.xMin, Math.min(px, r.xMax));
      const closestZ = Math.max(r.zMin, Math.min(pz, r.zMax));
      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          px += (dx / dist) * push;
          pz += (dz / dist) * push;
        } else {
          const left = px - r.xMin;
          const right = r.xMax - px;
          const top = pz - r.zMin;
          const bottom = r.zMax - pz;
          const m = Math.min(left, right, top, bottom);
          if (m === left) px = r.xMin - radius;
          else if (m === right) px = r.xMax + radius;
          else if (m === top) pz = r.zMin - radius;
          else pz = r.zMax + radius;
        }
      }
    }
  }
  return { x: px, z: pz };
}

function isBlockedCell(gx: number, gz: number): boolean {
  if (gx < 0 || gz < 0 || gx >= GRID_W || gz >= GRID_H) return true;
  const wx = MIN_X + (gx + 0.5) * CELL;
  const wz = MIN_Z + (gz + 0.5) * CELL;
  if (wx > 27.9 && wz < 6.1) return true;
  const wallPad = 0.42;
  for (const r of WALL_RECTS) {
    if (
      wx >= r.xMin - wallPad &&
      wx <= r.xMax + wallPad &&
      wz >= r.zMin - wallPad &&
      wz <= r.zMax + wallPad
    ) {
      return true;
    }
  }
  const furnPad = 0.28;
  for (const r of FURNITURE_RECTS) {
    if (
      wx >= r.xMin - furnPad &&
      wx <= r.xMax + furnPad &&
      wz >= r.zMin - furnPad &&
      wz <= r.zMax + furnPad
    ) {
      return true;
    }
  }
  return false;
}

const BLOCKED_GRID: Uint8Array = (() => {
  const arr = new Uint8Array(GRID_W * GRID_H);
  for (let gz = 0; gz < GRID_H; gz++) {
    for (let gx = 0; gx < GRID_W; gx++) {
      arr[gz * GRID_W + gx] = isBlockedCell(gx, gz) ? 1 : 0;
    }
  }
  return arr;
})();

function toCell(wx: number, wz: number): [number, number] {
  const gx = Math.max(0, Math.min(GRID_W - 1, Math.floor((wx - MIN_X) / CELL)));
  const gz = Math.max(0, Math.min(GRID_H - 1, Math.floor((wz - MIN_Z) / CELL)));
  return [gx, gz];
}

function toWorld(gx: number, gz: number): [number, number] {
  return [MIN_X + (gx + 0.5) * CELL, MIN_Z + (gz + 0.5) * CELL];
}

function nearestWalkableCell(gx: number, gz: number): [number, number] {
  if (BLOCKED_GRID[gz * GRID_W + gx] === 0) return [gx, gz];
  for (let r = 1; r <= 6; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = gx + dx;
        const nz = gz + dz;
        if (nx >= 0 && nz >= 0 && nx < GRID_W && nz < GRID_H) {
          if (BLOCKED_GRID[nz * GRID_W + nx] === 0) return [nx, nz];
        }
      }
    }
  }
  return [gx, gz];
}

/**
 * 8-directional A* pathfinder routing cleanly through doorways and around
 * furniture so clicking a room button or floor point walks smoothly.
 * When `avoidMeetingRoom` is true, outsiders route around the private
 * Group Meeting Room so walking to Exam / Study / Doubts never cuts through it.
 */
export function findWalkingPath(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  avoidMeetingRoom = false,
): [number, number][] {
  const [rawSx, rawSz] = toCell(startX, startZ);
  const [rawGx, rawGz] = toCell(goalX, goalZ);
  const [sx, sz] = nearestWalkableCell(rawSx, rawSz);
  const [gx, gz] = nearestWalkableCell(rawGx, rawGz);

  if (sx === gx && sz === gz) {
    const safe = resolveWallCollision(goalX, goalZ);
    return [[safe.x, safe.z]];
  }

  const total = GRID_W * GRID_H;
  const gScore = new Float32Array(total).fill(Infinity);
  const fScore = new Float32Array(total).fill(Infinity);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);

  const startIdx = sz * GRID_W + sx;
  const goalIdx = gz * GRID_W + gx;
  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(gx - sx, gz - sz);
  const open: number[] = [startIdx];
  inOpen[startIdx] = 1;

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ];

  while (open.length > 0) {
    let bestPos = 0;
    for (let i = 1; i < open.length; i++) {
      if (fScore[open[i]] < fScore[open[bestPos]]) bestPos = i;
    }
    const current = open.splice(bestPos, 1)[0];
    if (current === goalIdx) {
      const cells: [number, number][] = [];
      let cur = current;
      while (cur !== -1) {
        const cx = cur % GRID_W;
        const cz = (cur / GRID_W) | 0;
        cells.push(toWorld(cx, cz));
        cur = cameFrom[cur];
      }
      cells.reverse();
      const pruned: [number, number][] = [];
      for (let i = 1; i < cells.length; i++) {
        if (i === cells.length - 1 || i === 1) {
          pruned.push(cells[i]);
          continue;
        }
        const prev = pruned[pruned.length - 1];
        const curr = cells[i];
        const next = cells[i + 1];
        const dx1 = curr[0] - prev[0];
        const dz1 = curr[1] - prev[1];
        const dx2 = next[0] - curr[0];
        const dz2 = next[1] - curr[1];
        if (Math.abs(dx1 * dz2 - dz1 * dx2) > 1e-4) {
          pruned.push(curr);
        }
      }
      return pruned;
    }

    closed[current] = 1;
    const cx = current % GRID_W;
    const cz = (current / GRID_W) | 0;

    for (const [dx, dz, cost] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= GRID_W || nz >= GRID_H) continue;
      const nIdx = nz * GRID_W + nx;
      if (closed[nIdx] || BLOCKED_GRID[nIdx]) continue;
      if (avoidMeetingRoom && nIdx !== startIdx && nIdx !== goalIdx) {
        const [wx, wz] = toWorld(nx, nz);
        if (wx < -2.6 && wz > 4.6) continue;
      }
      if (dx !== 0 && dz !== 0) {
        if (
          BLOCKED_GRID[cz * GRID_W + nx] ||
          BLOCKED_GRID[nz * GRID_W + cx]
        ) {
          continue;
        }
      }

      const tentative = gScore[current] + cost;
      if (tentative < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentative;
        fScore[nIdx] = tentative + Math.hypot(gx - nx, gz - nz);
        if (!inOpen[nIdx]) {
          open.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  return [];
}
