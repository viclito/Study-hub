ALTER TABLE users
    ADD COLUMN role VARCHAR(16) NOT NULL DEFAULT 'STUDENT';

CREATE TABLE study_halls (
    id                      UUID PRIMARY KEY,
    name                    VARCHAR(120) NOT NULL,
    created_by              UUID REFERENCES users(id) ON DELETE SET NULL,
    max_capacity            INT NOT NULL DEFAULT 50,
    exam_mode               BOOLEAN NOT NULL DEFAULT FALSE,
    announcement            VARCHAR(280) NOT NULL DEFAULT '',
    allow_student_groups    BOOLEAN NOT NULL DEFAULT TRUE,
    voice_enabled           BOOLEAN NOT NULL DEFAULT TRUE,
    status                  VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_study_halls_status ON study_halls(status, created_at);

ALTER TABLE room_groups
    ADD COLUMN official_room BOOLEAN NOT NULL DEFAULT FALSE;
