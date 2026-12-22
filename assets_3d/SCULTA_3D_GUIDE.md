# StudyHub — Sculta 3D Asset & Furnishing Standard

Every 3D furniture item, prop, and room fixture in **StudyHub 3D** is built and furnished using **Sculta** (`wrong-nebula/sculta`, installed at `C:\Users\BERSIS\dev\sculta\sculta.exe`).

## Rules
1. **No raw primitive furniture in Three.js.** Every desk, chair, shelf, booth, counter, lamp, board, sofa, beanbag, and plant lives as a declarative `.sculta` script in `assets_3d/sculta/` and exports to `client-3d/public/models/<name>.glb`.
2. **Always ground geometry with `z0=`.** Verify `bbox` minimums and visually inspect the 4-view render under `assets_3d/renders/<name>.png`.
3. **Match exact chair coordinates** using the glTF Y-up conversion (`Sculta (x, y, z) -> Three.js (x, z, -y)`) so every green seat indicator and avatar sits squarely on a real 3D chair facing the desk.

## Current Sculta Asset Catalog (`14 / 14` Built)

| Model | Source Script | Exported GLB | Room(s) Used |
| :--- | :--- | :--- | :--- |
| Exam Desk + Chair | `assets_3d/sculta/exam_desk.sculta` | `client-3d/public/models/exam_desk.glb` | Exam Hall |
| Study Cubicle + Lamp + Chair | `assets_3d/sculta/study_cubicle.sculta` | `client-3d/public/models/study_cubicle.glb` | Quiet Study Center |
| Computer Workstation + Chair | `assets_3d/sculta/computer_desk.sculta` | `client-3d/public/models/computer_desk.glb` | Quiet Study Center |
| Library Bookshelf | `assets_3d/sculta/bookshelf.sculta` | `client-3d/public/models/bookshelf.glb` | Quiet Study Center |
| Round Collaborative Table + 2 Chairs | `assets_3d/sculta/doubt_table.sculta` | `client-3d/public/models/doubt_table.glb` | Doubt Center, Co-Study |
| Teal Diner Booth + Table | `assets_3d/sculta/diner_booth.sculta` | `client-3d/public/models/diner_booth.glb` | Co-Study Booths |
| Conference Table + 6 Chairs | `assets_3d/sculta/conference_table.sculta` | `client-3d/public/models/conference_table.glb` | Group Meeting Room |
| Framed Whiteboard + Markers | `assets_3d/sculta/whiteboard.sculta` | `client-3d/public/models/whiteboard.glb` | Doubt Center, Meeting Room |
| Terracotta Sofa | `assets_3d/sculta/sofa.sculta` | `client-3d/public/models/sofa.glb` | Resting Lounge |
| Lounge Beanbag | `assets_3d/sculta/beanbag.sculta` | `client-3d/public/models/beanbag.glb` | Resting Lounge |
| Coffee Counter + Espresso + Mug | `assets_3d/sculta/coffee_counter.sculta` | `client-3d/public/models/coffee_counter.glb` | Resting Lounge |
| Vending Machine | `assets_3d/sculta/vending_machine.sculta` | `client-3d/public/models/vending_machine.glb` | Resting Lounge |
| Reception Desk + Monitor + Bell | `assets_3d/sculta/reception_desk.sculta` | `client-3d/public/models/reception_desk.glb` | Lobby & Reception |
| Potted Plant | `assets_3d/sculta/plant.sculta` | `client-3d/public/models/plant.glb` | All Rooms |
