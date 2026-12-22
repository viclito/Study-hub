---
name: studyhub-final-2d-art
description: >-
  Enforces StudyHub's 2D art pipeline, warm handcrafted UI craft, and anti-AI-slop
  rules. Activate whenever building, reviewing, or finishing 2D maps, sprites,
  HUD components, or preparing the final StudyHub release so MVP placeholders are
  never shipped as the final output.
---

# StudyHub Final 2D Art & Craft Standard

While **MVP placeholders** (clean vector tiles, geometric furniture blocks, and basic sprite sheets) are allowed during early architectural sprints to test movement, collisions, and multiplayer sync, **no release or final milestone is complete until placeholder 2D art is replaced with cohesive final illustrated assets**.

## Mandatory Final Output Gate

Before marking any UI, spatial map, or release milestone as final:

1. **Verify Zero Placeholders Remain:**
   - Inspect `client/assets/maps/study_hub.tmx` and `client/assets/images/` / `client/assets/sprites/`.
   - Confirm no raw solid-color debug rectangles, untextured blocks, or placeholder boxes remain in visible map layers (`floor`, `walls_base`, `furniture_low`, `furniture_top`).
2. **Match the Reference Floorplan Aesthetic:**
   - Top-down 2.5D illustrated warmth matching the 6 core zones:
     - **Exam Hall:** Warm herringbone/plank wood floor, orderly rows of wooden desks, chalkboard, invigilator desk.
     - **Quiet Study Center:** Slate-blue carpet, individual lit wooden study cubicles, bookshelves, computer stations.
     - **Doubt Clearing Center:** Warm wood floor, collaborative tables paired with wall whiteboards, subtle `?` / active-session booth indicators.
     - **Group Meeting Room:** Glass-partitioned conference space, projector screen, dual whiteboards, large conference table + huddle table.
     - **Co-Study Booths:** Rounded tables and diner-style booths for casual paired study.
     - **Resting Place (Lounge):** Beanbags, sofas, coffee counter, vending machines, plants, soft rug accents.
3. **Sprite & Tileset Engineering:**
   - Pack tiles and character frames into clean **texture atlases** (consistent tile grid, e.g., `32x32` or `48x48`, with uniform stroke weight and warm lighting direction).
   - Maintain Y-sorted depth layers so avatars walk naturally behind desk backs and in front of walls/chairs.
   - Include distinct avatar states: `idle`, `walk`, `sit_study`, `sit_relax`, and `raising_doubt`.
4. **Anti-AI-Slop HUD Rules:**
   - Keep **85%+ of the viewport** as the live 2D space.
   - Use only the warm parchment/oak/slate/terracotta palette (`#FAF6F0`, `#F2E9DC`, `#2C302E`, `#3B6E8C`, `#5D8A66`, `#D98245`) with crisp `1.5px` borders—never dark neon purple gradients or generic dashboard card grids.
   - Render all live clocks and focus timers with `tabular-nums` (`FontFeature.tabularFigures()`).

## When Working on MVP Placeholders

If you intentionally create placeholder tiles during early phases:
- Keep all placeholder assets strictly under `client/assets/tiles/placeholder/` (never mixed silently with final art).
- Log remaining placeholder paths in the task checklist or walkthrough so they are explicitly replaced before final sign-off.
