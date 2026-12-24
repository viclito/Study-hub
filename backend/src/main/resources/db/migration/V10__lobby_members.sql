CREATE TABLE lobby_members (
    hall_id UUID NOT NULL REFERENCES study_halls(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    display_name VARCHAR(120) NOT NULL,
    last_zone VARCHAR(32) NOT NULL DEFAULT 'LOBBY',
    first_joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (hall_id, user_id)
);

CREATE INDEX idx_lobby_members_hall_seen ON lobby_members(hall_id, last_seen_at DESC);
