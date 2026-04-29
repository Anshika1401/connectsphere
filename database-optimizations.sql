-- ========================================================================
-- CONNECTION MANAGEMENT PERFORMANCE OPTIMIZATION INDEXES
-- Blueprint: "My Network" Page — Connection Management System
-- ========================================================================
-- 
-- This file documents all recommended indexes for optimal query performance
-- in the connection management system. Run these after ensuring data is
-- properly backfilled (all addressee_id/recipient_id/receiver_id columns
-- are consolidated to addressee_id only).
--
-- IMPORTANT: Backup your database before running any ALTER TABLE commands.
-- ========================================================================

-- ========================================================================
-- CONNECTIONS TABLE INDEXES
-- ========================================================================
-- These indexes support the most frequent query patterns in My Network.

-- 1. UNIQUE canonical pair (prevents duplicate connections for same user pair)
--    Already exists: UNIQUE INDEX idx_conn_pair (user_low_id, user_high_id)
--    Status: ✅ Ensure this exists and is UNIQUE

-- 2. INBOX QUERY: "Show me all pending requests sent TO me"
--    Query pattern: SELECT * FROM connections 
--                   WHERE addressee_id = ? AND status = 'pending' 
--                   ORDER BY created_at DESC
--    Performance: O(log n + k) with index
CREATE INDEX IF NOT EXISTS idx_conn_inbox 
  ON connections(addressee_id, status, created_at DESC);

-- 3. OUTBOX QUERY: "Show me all pending requests I sent"
--    Query pattern: SELECT * FROM connections 
--                   WHERE requester_id = ? AND status = 'pending' 
--                   ORDER BY created_at DESC
--    Performance: O(log n + k) with index
CREATE INDEX IF NOT EXISTS idx_conn_outbox 
  ON connections(requester_id, status, created_at DESC);

-- 4. ROSTER QUERY (LOW SIDE): "Show me all accepted connections for user X"
--    Query pattern: SELECT * FROM connections 
--                   WHERE (user_low_id = ? OR user_high_id = ?) AND status = 'accepted'
--                   ORDER BY created_at DESC
--    Strategy: MySQL cannot efficiently index OR across two columns, so use two partial indexes
--    This index covers when the user is on the LOW side of the sorted pair
CREATE INDEX IF NOT EXISTS idx_conn_roster_low 
  ON connections(user_low_id, status, created_at DESC);

-- 5. ROSTER QUERY (HIGH SIDE): "Show me all accepted connections for user X"
--    This index covers when the user is on the HIGH side of the sorted pair
CREATE INDEX IF NOT EXISTS idx_conn_roster_high 
  ON connections(user_high_id, status, created_at DESC);

-- ========================================================================
-- FOLLOWS TABLE INDEXES
-- ========================================================================
-- These are already optimal in your Follow model, but documented for completeness.

-- Status: ✅ Already indexed (see models/Follow.js)
-- Indexes that should exist:
--   - UNIQUE (follower_id, followee_id)
--   - (follower_id, created_at DESC)
--   - (followee_id, created_at DESC)

-- ========================================================================
-- USERS TABLE INDEXES
-- ========================================================================
-- For user search/discovery operations (prefix matching for performance)

-- 1. PREFIX SEARCH INDEX: Name-based search (e.g., "Ali" → finds "Alice")
--    Query pattern: SELECT * FROM Users 
--                   WHERE full_name LIKE 'Alice%'
--    Performance: O(log n + k) with index, much faster than substring LIKE
CREATE INDEX IF NOT EXISTS idx_users_name 
  ON Users(full_name);

-- 2. EMAIL SEARCH INDEX: Email prefix search
CREATE INDEX IF NOT EXISTS idx_users_email 
  ON Users(email);

-- 3. (OPTIONAL) FULLTEXT INDEX: For more advanced search
--    Use this ONLY if you want substring/keyword search capability
--    Example: MATCH(full_name, email) AGAINST('keyword' IN BOOLEAN MODE)
--    Note: FULLTEXT requires different query syntax than LIKE
--
-- CREATE FULLTEXT INDEX idx_users_ft 
--   ON Users(full_name, email, industry, location);

-- ========================================================================
-- PERFORMANCE VERIFICATION QUERIES
-- ========================================================================
-- Run these after creating indexes to verify they're being used:

-- Check that indexes exist:
-- SHOW INDEXES FROM connections;
-- SHOW INDEXES FROM Users;
-- SHOW INDEXES FROM follows;

-- Monitor index usage (MySQL):
-- SELECT * FROM performance_schema.table_io_waits_summary_by_index_usage 
-- WHERE OBJECT_SCHEMA = 'your_db' AND OBJECT_NAME = 'connections';

-- Explain query plans (verify indexes are used):
-- EXPLAIN SELECT * FROM connections 
--   WHERE addressee_id = 'user123' AND status = 'pending' 
--   ORDER BY created_at DESC LIMIT 20;

-- ========================================================================
-- MIGRATION NOTES FOR FUTURE OPTIMIZATION (Phase 3)
-- ========================================================================
--
-- After this indexing is stable and all queries use addressee_id exclusively:
--
-- 1. BACKFILL VERIFICATION:
--    SELECT COUNT(*) FROM connections WHERE addressee_id IS NULL;  -- should be 0
--    SELECT COUNT(*) FROM connections WHERE recipient_id != addressee_id;  -- should be 0
--
-- 2. DROP REDUNDANT COLUMNS (after confirmed all code uses addressee_id only):
--    ALTER TABLE connections DROP COLUMN recipient_id;
--    ALTER TABLE connections DROP COLUMN receiver_id;
--
-- 3. MAKE addressee_id NOT NULL (after Phase 2 verification):
--    ALTER TABLE connections MODIFY COLUMN addressee_id VARCHAR(50) NOT NULL;
--
-- 4. UPDATE Connection.js model to remove syncing logic for deprecated columns
--    (see blueprint Section 6 for target model definition)
--
-- ========================================================================
-- PERFORMANCE BASELINE (for monitoring)
-- ========================================================================
--
-- After implementing these indexes, typical query times should be:
--
--   listConnections(userId)               : ~50-150ms for 1000s connections
--   listPendingReceivedRequests(userId)   : ~10-30ms for 100s requests
--   listPendingSentRequests(userId)       : ~10-30ms for 100s requests
--   searchUsers(query)                    : ~30-100ms for 10k users
--
-- If queries are slower, verify:
--   1. Indexes were created successfully (SHOW INDEXES)
--   2. Table statistics are up to date (ANALYZE TABLE)
--   3. Query plans use indexes (EXPLAIN SELECT...)
--   4. No missing WHERE conditions in queries
--
-- ========================================================================
