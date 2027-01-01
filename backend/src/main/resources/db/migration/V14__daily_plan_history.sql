CREATE TABLE IF NOT EXISTS user_daily_plan_history (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_date VARCHAR(12) NOT NULL,
    plan_start_time VARCHAR(8) NOT NULL,
    plan_goal_hours DOUBLE PRECISION NOT NULL,
    plan_wake_mode VARCHAR(20) NOT NULL DEFAULT 'alarm',
    plan_busy_blocks_json TEXT NOT NULL DEFAULT '[]',
    plan_skipped BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_user_daily_plan_history UNIQUE (user_id, plan_date)
);

CREATE INDEX IF NOT EXISTS idx_user_daily_plan_history_user_date
    ON user_daily_plan_history (user_id, plan_date DESC);

-- Backfill existing saved plan snapshot from user_preferences
INSERT INTO user_daily_plan_history (
    id, user_id, plan_date, plan_start_time, plan_goal_hours,
    plan_wake_mode, plan_busy_blocks_json, plan_skipped, updated_at
)
SELECT
    md5(user_id::text || ':' || plan_date)::uuid,
    user_id,
    plan_date,
    plan_start_time,
    plan_goal_hours,
    plan_wake_mode,
    plan_busy_blocks_json,
    plan_skipped,
    updated_at
FROM user_preferences
WHERE plan_date IS NOT NULL AND plan_date <> ''
ON CONFLICT (user_id, plan_date) DO NOTHING;
