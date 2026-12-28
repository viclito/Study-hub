ALTER TABLE user_exam_results
    ADD COLUMN IF NOT EXISTS subjects_json TEXT NOT NULL DEFAULT '[]';
