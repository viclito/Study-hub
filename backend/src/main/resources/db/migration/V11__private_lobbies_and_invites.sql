ALTER TABLE study_halls ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE study_halls ADD COLUMN IF NOT EXISTS invite_code VARCHAR(24) UNIQUE;
CREATE INDEX IF NOT EXISTS idx_study_halls_invite_code ON study_halls(invite_code);

ALTER TABLE lobby_members ADD COLUMN IF NOT EXISTS batch_group VARCHAR(64) NOT NULL DEFAULT 'General';

CREATE TABLE IF NOT EXISTS lobby_invitations (
    id UUID PRIMARY KEY,
    hall_id UUID NOT NULL REFERENCES study_halls(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lecturer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    batch_group VARCHAR(64) NOT NULL DEFAULT 'General',
    message VARCHAR(280) NOT NULL DEFAULT '',
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_lobby_invitations_student_status ON lobby_invitations(student_id, status);
