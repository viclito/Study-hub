---
name: studyhub-sculta-3d
description: >-
  Enforces building and furnishing all StudyHub 3D architecture, rooms, and
  furniture props in Sculta (.sculta -> PBR .glb) with exact floor-grounding,
  chair coordinate parity, and collision hygiene. Activate whenever adding,
  editing, or furnishing 3D models or rooms in client-3d/.
---

# StudyHub Sculta 3D Standard

All 3D furniture, architectural props, fixtures, and room furnishings for **StudyHub 3D** (`client-3d/`) **must be authored in Sculta** (`assets_3d/sculta/*.sculta`) and compiled to PBR `.glb` models in `client-3d/public/models/`.

## Mandatory Rules

1. **Author All Furniture & Props in Sculta:**
   - Do **not** assemble ad-hoc furniture or props out of raw Three.js primitives in React components.
   - Every piece of furniture (desks, chairs, cubicles, bookshelves, whiteboards, chalkboards, tables, booths, sofas, beanbags, coffee counters, vending machines, reception desk, lamps, plants) must have a `.sculta` source script under `assets_3d/sculta/` and compile to `client-3d/public/models/<name>.glb` via:
     ```powershell
     sculta eval --scene --no-strict --out client-3d/public/models/<name>.glb --render assets_3d/renders/<name>.png assets_3d/sculta/<name>.sculta
     ```
2. **Exact Grounding (`z0=0` in Sculta):**
   - In Sculta (`Z-up`), `cyl`, `cone`, and `pipe` center on `z` unless `z0=` is explicitly set. Always pass `z0=0` (or the exact supporting surface height) so legs, bases, and tabletop items sit flush without floating.
3. **Exact Coordinate Conversion (`Sculta Z-up -> Three.js Y-up`):**
   - Sculta `(x, y, z)` exports to Three.js `(x, z, -y)` when `rotY = 0`.
   - For a furniture model rotated around Y by `rotY`, compute every chair seat world position using exact Y-axis rotation:
     - `worldX = fx + lx * cos(rotY) + lz * sin(rotY)`
     - `worldZ = fz - lx * sin(rotY) + lz * cos(rotY)`
   - Set avatar seating `yaw = Math.atan2(deskX - seatX, deskZ - seatZ)` so the seated avatar **always sits on top of the actual 3D chair facing the desk/table**.
4. **QA & Visual Inspection:**
   - Inspect the 4-view studio PNG in `assets_3d/renders/<name>.png` after editing any `.sculta` script.
   - Verify collision boxes (`WALLS`) and A* pathfinding stay synced whenever room dividers or doorways move.
