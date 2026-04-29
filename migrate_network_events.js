const db = require('./config/db');

const migrate = async () => {
    try {
        await db.query(`
        CREATE TABLE IF NOT EXISTS network_events (
            event_id      CHAR(36)     NOT NULL PRIMARY KEY,
            actor_id      VARCHAR(50)  NOT NULL,
            event_type    ENUM(
                'new_project',
                'contest_win',
                'skill_added',
                'new_role',
                'education_update',
                'open_to_work'
            )              NOT NULL,
            payload        JSON         NOT NULL,
            is_public      TINYINT(1)   NOT NULL DEFAULT 1,
            created_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
            INDEX idx_ne_actor    (actor_id, created_at DESC),
            INDEX idx_ne_type     (event_type, created_at DESC),
            CONSTRAINT fk_ne_actor FOREIGN KEY (actor_id)
                REFERENCES Users(user_id) ON DELETE CASCADE
        );`);
        console.log('network_events table created');
        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
};

migrate();
