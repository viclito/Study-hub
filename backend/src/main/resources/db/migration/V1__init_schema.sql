CREATE TABLE users (
    id              UUID PRIMARY KEY,
    google_sub      VARCHAR(128) NOT NULL UNIQUE,
    email           VARCHAR(255) NOT NULL UNIQUE,
    display_name    VARCHAR(120) NOT NULL,
    avatar_url      TEXT,
    avatar_config   JSONB NOT NULL DEFAULT '{}'::jsonb,
    helper_points   INT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE focus_sessions (
    id                    UUID PRIMARY KEY,
    user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    goal_title            VARCHAR(200) NOT NULL DEFAULT 'Focus Session',
    status                VARCHAR(24) NOT NULL,
    current_zone          VARCHAR(32) NOT NULL,
    current_seat_id       VARCHAR(64),
    started_at            TIMESTAMPTZ NOT NULL,
    last_transition_at    TIMESTAMPTZ NOT NULL,
    ended_at              TIMESTAMPTZ,
    total_focus_seconds   BIGINT NOT NULL DEFAULT 0,
    total_break_seconds   BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX idx_focus_sessions_user_status ON focus_sessions(user_id, status);

CREATE TABLE focus_segments (
    id          UUID PRIMARY KEY,
    session_id  UUID NOT NULL REFERENCES focus_sessions(id) ON DELETE CASCADE,
    zone_type   VARCHAR(32) NOT NULL,
    seat_id     VARCHAR(64),
    is_break    BOOLEAN NOT NULL DEFAULT FALSE,
    started_at  TIMESTAMPTZ NOT NULL,
    ended_at    TIMESTAMPTZ
);

CREATE INDEX idx_focus_segments_session ON focus_segments(session_id, started_at);

CREATE TABLE doubt_tickets (
    id              UUID PRIMARY KEY,
    author_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    helper_id       UUID REFERENCES users(id) ON DELETE SET NULL,
    booth_id        VARCHAR(64) NOT NULL,
    subject         VARCHAR(80) NOT NULL,
    title           VARCHAR(200) NOT NULL,
    description     TEXT NOT NULL,
    attachment_url  TEXT,
    status          VARCHAR(24) NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    claimed_at      TIMESTAMPTZ,
    resolved_at     TIMESTAMPTZ
);

CREATE INDEX idx_doubt_tickets_status ON doubt_tickets(status, created_at);

CREATE TABLE doubt_messages (
    id          UUID PRIMARY KEY,
    ticket_id   UUID NOT NULL REFERENCES doubt_tickets(id) ON DELETE CASCADE,
    sender_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body        TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_doubt_messages_ticket ON doubt_messages(ticket_id, created_at);

CREATE TABLE whiteboard_strokes (
    id              UUID PRIMARY KEY,
    room_key        VARCHAR(128) NOT NULL,
    author_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    seq_num         BIGINT NOT NULL,
    stroke_payload  JSONB NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_whiteboard_room_seq ON whiteboard_strokes(room_key, seq_num);
