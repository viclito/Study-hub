# StudyHub — 2D Virtual Study Center

Cross-platform Mobile/Desktop 2D virtual study center built with **Flutter + Flame** and **Java 21 + Spring Boot 3**.

## Repository Layout

- `infra/` — Docker Compose for **Redis** and **LiveKit** (plus optional offline Postgres profile)
- `backend/` — Java 21 + Spring Boot 3 REST & STOMP WebSocket backend (Google OAuth2, Focus Engine, Doubt Queue, Whiteboard Sync, LiveKit Tokens)
- `client/` — Flutter + Flame 2D client (Phase 2+)
- `.agents/skills/studyhub-final-2d-art/` — Workspace art & craft gate ensuring MVP placeholders are replaced before final release

## Prerequisites

1. **Java 21** & **Maven 3.9+** (`JAVA_HOME` configured)
2. **Flutter 3.50+** (for `client/` in Phase 2+)
3. **Docker Desktop** (for Redis + LiveKit locally)

## Local Setup

1. Copy `.env.example` to `.env` (already pre-configured for local dev) and keep `.env` untracked.
2. Start Redis + LiveKit:
   ```bash
   cd infra
   docker compose up -d
   ```
3. Run backend unit/integration tests:
   ```bash
   cd backend
   mvn test
   ```
4. Start the backend server (automatically runs Flyway migrations against Neon PostgreSQL):
   ```bash
   cd backend
   mvn spring-boot:run
   ```
   *(If Docker/Redis is not running yet, run with `-Dspring-boot.run.arguments="--app.presence.mode=memory"` for single-instance testing.)*
5. Run the Flutter client:
   ```bash
   cd client
   flutter test
   flutter run -d chrome   # or -d windows / Android once desktop/mobile SDKs are installed
   ```
