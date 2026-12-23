ALTER TABLE users
    ADD COLUMN password_hash VARCHAR(120),
    ADD COLUMN username VARCHAR(60);

CREATE UNIQUE INDEX idx_users_username ON users (username);
