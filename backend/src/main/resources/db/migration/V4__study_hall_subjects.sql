ALTER TABLE study_halls
    ADD COLUMN subject_tag VARCHAR(48) NOT NULL DEFAULT 'General',
    ADD COLUMN assigned_students INT NOT NULL DEFAULT 0;
