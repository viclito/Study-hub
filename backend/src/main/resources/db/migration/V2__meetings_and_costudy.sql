CREATE TABLE room_groups (
    id              UUID PRIMARY KEY,
    room_kind       VARCHAR(24) NOT NULL,
    title           VARCHAR(160) NOT NULL,
    host_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    area_id         VARCHAR(64) NOT NULL,
    max_members     INT NOT NULL DEFAULT 8,
    status          VARCHAR(24) NOT NULL DEFAULT 'OPEN',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at       TIMESTAMPTZ
);

CREATE INDEX idx_room_groups_kind_status ON room_groups(room_kind, status);

CREATE TABLE room_group_members (
    id              UUID PRIMARY KEY,
    group_id        UUID NOT NULL REFERENCES room_groups(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role            VARCHAR(16) NOT NULL,
    state           VARCHAR(16) NOT NULL,
    requested_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    decided_at      TIMESTAMPTZ,
    CONSTRAINT uq_room_group_user UNIQUE (group_id, user_id)
);

CREATE INDEX idx_room_members_group_state ON room_group_members(group_id, state);
