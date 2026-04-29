-- ========================================================================
-- DISCOVERY ENGINE PERFORMANCE INDEXES
-- Blueprint: "People You May Know" Recommendation System
-- ========================================================================
-- 
-- These indexes optimize the four signal queries used by the Discovery Engine:
--   S1: Mutual connections (2-hop graph traversal)
--   S2: Shared education (school + field of study)
--   S3: Overlapping skills
--   S4: Same industry / location
--
-- Run these after deploying discoveryService.js to production.
-- Backup database before running ALTER TABLE commands.
--
-- ========================================================================

-- ========================================================================
-- EDUCATIONS TABLE — School and Field of Study Matching
-- ========================================================================
-- S2 query scans: WHERE e1.user_id = ? AND e2.user_id != ?
-- Then joins on school or field_of_study
-- 
-- Status: Add if not exists

ALTER TABLE educations ADD INDEX IF NOT EXISTS idx_edu_user (user_id);

-- For faster LIKE prefix matching on school names (e.g., "Stanford%")
ALTER TABLE educations ADD INDEX IF NOT EXISTS idx_edu_school (school(50));

-- For faster LIKE prefix matching on field names (e.g., "Computer%")
ALTER TABLE educations ADD INDEX IF NOT EXISTS idx_edu_field (field_of_study(50));

-- ========================================================================
-- USER_SKILLS TABLE — Shared Skills Intersection
-- ========================================================================
-- S3 query does: JOIN user_skills us1 ON us1.skill_id = us2.skill_id
-- Then filters: WHERE us1.user_id = ? AND us2.user_id != ?
-- 
-- Critical index for the self-join to work efficiently

ALTER TABLE user_skills ADD INDEX IF NOT EXISTS idx_us_user_skill (user_id, skill_id);

-- Secondary index for reverse lookups: find users by skill
ALTER TABLE user_skills ADD INDEX IF NOT EXISTS idx_us_skill_user (skill_id, user_id);

-- ========================================================================
-- USERS TABLE — Industry and Location Matching
-- ========================================================================
-- S4 query: WHERE (u1.industry = u2.industry OR u1.location = u2.location)
-- These indexes help with filtering after the join

ALTER TABLE Users ADD INDEX IF NOT EXISTS idx_users_industry (industry);

ALTER TABLE Users ADD INDEX IF NOT EXISTS idx_users_location (location(50));

-- ========================================================================
-- CONNECTIONS TABLE — Mutual Connections (2-hop graph)
-- ========================================================================
-- Already exists from Phase 1, but documented for reference:
--   - idx_conn_roster_low:  (user_low_id, status, created_at)
--   - idx_conn_roster_high: (user_high_id, status, created_at)
-- These support the WITH clause that finds my peers and peer's connections

-- Verify they exist:
-- SHOW INDEXES FROM connections WHERE Column_name IN ('user_low_id', 'user_high_id');

-- ========================================================================
-- SUGGESTION_DISMISSALS TABLE — Future Phase 2
-- ========================================================================
-- 
-- Uncomment to enable dismissal tracking (Phase 2)
-- This table stores users who dismissed a suggestion to hide them permanently
--
-- CREATE TABLE IF NOT EXISTS suggestion_dismissals (
--     id          INT AUTO_INCREMENT PRIMARY KEY,
--     viewer_id   VARCHAR(50) NOT NULL,
--     target_id   VARCHAR(50) NOT NULL,
--     dismissed_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
--     UNIQUE KEY uq_dismiss (viewer_id, target_id),
--     INDEX idx_dismiss_viewer (viewer_id),
--     FOREIGN KEY fk_dismiss_viewer (viewer_id) REFERENCES Users(user_id) ON DELETE CASCADE,
--     FOREIGN KEY fk_dismiss_target (target_id) REFERENCES Users(user_id) ON DELETE CASCADE
-- );

-- ========================================================================
-- QUERY PERFORMANCE BASELINE
-- ========================================================================
-- 
-- After creating these indexes, expected performance:
--
-- Scenario                    | Time (warm)  | Time (cold)  | Table Size
-- ----------------------------|--------------|-------------|------------------
-- Get 10 suggestions          | ~5ms cache   | ~150-400ms   | any (10k+ users)
-- S1: Mutual connections      | ~50-80ms     | ~100-200ms   | 100k+ connections
-- S2: Shared education        | ~20-50ms     | ~50-100ms    | 50k+ education rows
-- S3: Shared skills           | ~30-80ms     | ~80-150ms    | 100k+ skill rows
-- S4: Industry/location       | ~40-100ms    | ~100-200ms   | depends on diversity
--
-- All four in parallel (Promise.all) + 200ms overhead = ~400ms cold cache
-- Cursor page 2+ (in-memory cache) = ~5ms

-- ========================================================================
-- TESTING QUERIES
-- ========================================================================
-- 
-- Verify indexes are being used (look for "Using index" in EXPLAIN output):
--
-- EXPLAIN SELECT * FROM educations WHERE user_id = 'user_123';
-- EXPLAIN SELECT * FROM educations WHERE school LIKE 'Stanford%';
-- EXPLAIN SELECT * FROM user_skills WHERE user_id = 'user_123' AND skill_id = 'skill_456';
-- EXPLAIN SELECT u2.user_id FROM Users u1 JOIN Users u2 WHERE u1.industry = u2.industry AND u1.user_id = 'user_123';

-- ========================================================================
-- PERFORMANCE MONITORING
-- ========================================================================
-- 
-- Monitor index usage over time (MySQL 8.0+):
--
-- SELECT * FROM performance_schema.table_io_waits_summary_by_index_usage 
-- WHERE OBJECT_SCHEMA = 'your_db'
--   AND OBJECT_NAME IN ('educations', 'user_skills', 'Users', 'connections')
-- ORDER BY SUM_TIMER_WAIT DESC;

-- ========================================================================
-- MAINTENANCE (Optional, run monthly)
-- ========================================================================
-- 
-- Rebuild indexes to maintain performance:
-- OPTIMIZE TABLE educations;
-- OPTIMIZE TABLE user_skills;
-- OPTIMIZE TABLE Users;

-- Update table statistics for query planner:
-- ANALYZE TABLE educations;
-- ANALYZE TABLE user_skills;
-- ANALYZE TABLE Users;

-- ========================================================================
