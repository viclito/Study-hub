ALTER TABLE room_groups ADD COLUMN IF NOT EXISTS hall_id VARCHAR(64) NOT NULL DEFAULT 'global';
ALTER TABLE room_groups ADD COLUMN IF NOT EXISTS invite_code VARCHAR(24);
ALTER TABLE room_groups ADD COLUMN IF NOT EXISTS mute_all BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE room_groups ADD COLUMN IF NOT EXISTS allowed_speakers JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE room_groups ADD COLUMN IF NOT EXISTS shared_with JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS idx_room_groups_invite_code ON room_groups(invite_code) WHERE invite_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_room_groups_hall_kind_status ON room_groups(hall_id, room_kind, status);

CREATE TABLE IF NOT EXISTS room_group_messages (
    id          UUID PRIMARY KEY,
    group_id    UUID NOT NULL REFERENCES room_groups(id) ON DELETE CASCADE,
    sender_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sender_name VARCHAR(120) NOT NULL,
    body        TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_room_group_messages_group_created ON room_group_messages(group_id, created_at);
