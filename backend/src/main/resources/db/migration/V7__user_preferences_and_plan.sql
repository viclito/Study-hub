CREATE TABLE user_preferences (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    checkin_minutes INTEGER NOT NULL DEFAULT 30,
    checkin_alert_mode VARCHAR(20) NOT NULL DEFAULT 'alarm',
    checkin_sound_id VARCHAR(40) NOT NULL DEFAULT 'focus_pulse',
    plan_date VARCHAR(12),
    plan_start_time VARCHAR(8) NOT NULL DEFAULT '06:00',
    plan_goal_hours DOUBLE PRECISION NOT NULL DEFAULT 6,
    plan_wake_mode VARCHAR(20) NOT NULL DEFAULT 'alarm',
    plan_busy_blocks_json TEXT NOT NULL DEFAULT '[]',
    plan_skipped BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
