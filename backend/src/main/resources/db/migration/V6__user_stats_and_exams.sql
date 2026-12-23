CREATE TABLE user_daily_stats (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stat_date DATE NOT NULL,
    focus_seconds INTEGER NOT NULL DEFAULT 0,
    break_seconds INTEGER NOT NULL DEFAULT 0,
    zone_seconds_json TEXT NOT NULL DEFAULT '{}',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, stat_date)
);

CREATE INDEX idx_user_daily_stats_user_date ON user_daily_stats (user_id, stat_date DESC);

CREATE TABLE user_exam_results (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id VARCHAR(80) NOT NULL,
    exam_name VARCHAR(160) NOT NULL,
    marks_obtained DOUBLE PRECISION NOT NULL,
    total_marks DOUBLE PRECISION NOT NULL,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    exam_date DATE NOT NULL,
    created_at_ms BIGINT NOT NULL,
    UNIQUE (user_id, client_id)
);

CREATE INDEX idx_user_exam_results_user_created ON user_exam_results (user_id, created_at_ms DESC);
