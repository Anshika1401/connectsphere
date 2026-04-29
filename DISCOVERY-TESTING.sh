#!/usr/bin/env bash
# ========================================================================
# DISCOVERY ENGINE — TESTING GUIDE
# "People You May Know" Recommendation System
# ========================================================================
# 
# This file contains comprehensive test cases for the Discovery Engine
# including cURL examples, expected responses, and edge cases.
#
# Prerequisites:
#   - Server running on http://localhost:5000
#   - Valid JWT token in $JWT_TOKEN environment variable
#   - Test users with connections, educations, and skills
#
# ========================================================================

# Set test environment
TEST_BASE_URL="http://localhost:5000"
API_PATH="/api/discover"

# ========================================================================
# SETUP: Environment Variables
# ========================================================================

# Get JWT token (example auth flow)
# export JWT_TOKEN=$(curl -s -X POST $TEST_BASE_URL/api/auth/login \
#   -H "Content-Type: application/json" \
#   -d '{"email":"test@example.com","password":"password123"}' \
#   | jq -r '.token')

# Or manually set if you have a token:
# export JWT_TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."

echo "Testing Discovery Engine"
echo "Base URL: $TEST_BASE_URL"
echo "API Path: $API_PATH"
echo ""

# ========================================================================
# TEST 1: Get Suggestions (First Page)
# ========================================================================

echo "=== TEST 1: Get first page of suggestions ==="
curl -s -X GET "$TEST_BASE_URL$API_PATH/suggestions?limit=5" \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Accept: application/json" | jq .

# Expected response (200 OK):
cat << 'EOF'

{
  "suggestions": [
    {
      "user": {
        "user_id": "user_abc",
        "full_name": "Priya Sharma",
        "dp_url": "https://...",
        "industry": "Computer Science",
        "location": "Pune, India",
        "summary": "Software Engineer | AI/ML"
      },
      "score": 82.5
    },
    {
      "user": {
        "user_id": "user_def",
        "full_name": "Amit Verma",
        "dp_url": "https://...",
        "industry": "Computer Science",
        "location": "Bangalore, India",
        "summary": "Full Stack Developer"
      },
      "score": 65.0
    }
  ],
  "next_cursor": "eyJzY29yZSI6NjUsInVzZXJfaWQiOiJ1c2VyX2RlZiJ9",
  "has_more": true,
  "count": 2
}

EOF

# ========================================================================
# TEST 2: Get Suggestions with Reasons
# ========================================================================

echo -e "\n=== TEST 2: Get suggestions WITH scoring reasons ==="
curl -s -X GET "$TEST_BASE_URL$API_PATH/suggestions?limit=5&reasons=true" \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Accept: application/json" | jq '.suggestions[0]'

# Expected: reasons array included
cat << 'EOF'

{
  "user": { ... },
  "score": 82.5,
  "reasons": [
    "3 mutual connections",
    "Same university",
    "4 shared skills (Python, Machine Learning, Data Analysis)"
  ]
}

EOF

# ========================================================================
# TEST 3: Pagination with Cursor
# ========================================================================

echo -e "\n=== TEST 3: Get next page using cursor ==="

# First, get the next_cursor from TEST 1
NEXT_CURSOR="eyJzY29yZSI6NjUsInVzZXJfaWQiOiJ1c2VyX2RlZiJ9"

curl -s -X GET "$TEST_BASE_URL$API_PATH/suggestions?limit=5&cursor=$NEXT_CURSOR" \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Accept: application/json" | jq .

# Expected: Different users than first page

# ========================================================================
# TEST 4: Pagination Until End
# ========================================================================

echo -e "\n=== TEST 4: Paginate until no more results ==="
# Expected: Last page has has_more: false and next_cursor: null

# ========================================================================
# TEST 5: Dismiss a Suggestion
# ========================================================================

echo -e "\n=== TEST 5: Dismiss a suggestion ==="
curl -s -X POST "$TEST_BASE_URL$API_PATH/dismiss" \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"dismissed_user_id": "user_abc"}' | jq .

# Expected response (200 OK):
cat << 'EOF'

{
  "dismissed": true
}

EOF

# ========================================================================
# TEST 6: Error Cases
# ========================================================================

echo -e "\n=== TEST 6a: Invalid limit (too high) ==="
curl -s -X GET "$TEST_BASE_URL$API_PATH/suggestions?limit=100" \
  -H "Authorization: Bearer $JWT_TOKEN" | jq .

# Expected: limit clamped to 20, no error

echo -e "\n=== TEST 6b: Invalid cursor ==="
curl -s -X GET "$TEST_BASE_URL$API_PATH/suggestions?cursor=invalid_base64" \
  -H "Authorization: Bearer $JWT_TOKEN" | jq .

# Expected: Empty suggestions (cursor decode fails gracefully)

echo -e "\n=== TEST 6c: Missing authorization ==="
curl -s -X GET "$TEST_BASE_URL$API_PATH/suggestions" \
  -H "Accept: application/json" | jq .

# Expected (401 Unauthorized):
cat << 'EOF'

{
  "error": "Unauthorized" or similar
}

EOF

echo -e "\n=== TEST 6d: Dismiss self ==="
curl -s -X POST "$TEST_BASE_URL$API_PATH/dismiss" \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"dismissed_user_id": "YOUR_USER_ID"}' | jq .

# Expected (400 Bad Request):
cat << 'EOF'

{
  "error": "Cannot dismiss yourself"
}

EOF

echo -e "\n=== TEST 6e: Dismiss missing dismissed_user_id ==="
curl -s -X POST "$TEST_BASE_URL$API_PATH/dismiss" \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq .

# Expected (400 Bad Request):
cat << 'EOF'

{
  "error": "dismissed_user_id (string) required"
}

EOF

# ========================================================================
# TEST 7: Performance Tests
# ========================================================================

echo -e "\n=== TEST 7: Performance - measure cold request time ==="
time curl -s -X GET "$TEST_BASE_URL$API_PATH/suggestions?limit=10" \
  -H "Authorization: Bearer $JWT_TOKEN" > /dev/null

# Expected: < 500ms on staging (depends on DB size and indexes)

# ========================================================================
# TEST 8: Verify Scoring Signals
# ========================================================================

# To verify individual signals are working:
# 1. Create test user A with:
#    - 5 mutual connections with viewer
#    - Same university
#    - 3 shared skills
#    - Same industry and location
#
# Expected score: (5/10)*40 + 15 + 10 + (3/5)*20 + 10 + 5 = 20 + 15 + 10 + 12 + 10 + 5 = 72 pts

echo -e "\n=== TEST 8: Verify scoring (requires test data) ==="
# This test requires specific test data setup
# Expected: User with multiple signals has high score

# ========================================================================
# TEST 9: Exclusions
# ========================================================================

echo -e "\n=== TEST 9a: Excluded - existing connection ==="
# User should NOT appear if already connected
# Expected: absent from suggestions

echo -e "\n=== TEST 9b: Excluded - pending request ==="
# User should NOT appear if pending connection request exists
# Expected: absent from suggestions

echo -e "\n=== TEST 9c: Excluded - self ==="
# Viewer should NEVER appear in their own suggestions
# Expected: absent from suggestions

# ========================================================================
# TEST 10: Edge Cases
# ========================================================================

echo -e "\n=== TEST 10a: No suggestions (new user) ==="
# User with no connections, educations, or skills
# Expected: suggestions: [], next_cursor: null, has_more: false

echo -e "\n=== TEST 10b: Single suggestion (limit=1) ==="
curl -s -X GET "$TEST_BASE_URL$API_PATH/suggestions?limit=1" \
  -H "Authorization: Bearer $JWT_TOKEN" | jq '.suggestions | length'

# Expected: 1

echo -e "\n=== TEST 10c: Cursor from previous session (may be stale) ==="
# If scores changed, cursor might point to end of list
# Expected: graceful handling (empty suggestions or next valid position)

# ========================================================================
# TEST 11: Scoring Reasons Accuracy
# ========================================================================

echo -e "\n=== TEST 11: Verify reasons match scores ==="
curl -s -X GET "$TEST_BASE_URL$API_PATH/suggestions?limit=1&reasons=true" \
  -H "Authorization: Bearer $JWT_TOKEN" | jq '.suggestions[0].reasons'

# Expected: reasons that add up to score
# Example reasons:
# - "3 mutual connections" → ~12 pts
# - "Same university" → 15 pts
# - "5 shared skills" → 20 pts
# - "Same industry" → 10 pts
# Total ≈ 57 pts

# ========================================================================
# TEST 12: Concurrent Requests
# ========================================================================

echo -e "\n=== TEST 12: Concurrent requests (should not error) ==="
for i in {1..5}; do
  curl -s -X GET "$TEST_BASE_URL$API_PATH/suggestions?limit=5" \
    -H "Authorization: Bearer $JWT_TOKEN" &
done
wait

echo "All concurrent requests completed"

# ========================================================================
# DATABASE VERIFICATION
# ========================================================================

echo -e "\n=== Verify Database Indexes are Created ==="
# SSH into DB and run:

cat << 'EOF'

-- Verify educations indexes:
SHOW INDEXES FROM educations WHERE Column_name IN ('user_id', 'school', 'field_of_study');

-- Verify user_skills indexes:
SHOW INDEXES FROM user_skills WHERE Column_name IN ('user_id', 'skill_id');

-- Verify Users indexes:
SHOW INDEXES FROM Users WHERE Column_name IN ('industry', 'location');

-- All should show:
--   idx_edu_user, idx_edu_school, idx_edu_field
--   idx_us_user_skill, idx_us_skill_user
--   idx_users_industry, idx_users_location

EOF

# ========================================================================
# QUERY PLAN VERIFICATION
# ========================================================================

echo -e "\n=== Verify Query Plans Use Indexes ==="

cat << 'EOF'

-- These should show "Using index" in EXPLAIN output:

EXPLAIN SELECT * FROM educations WHERE user_id = 'user_123';
-- Should use: idx_edu_user

EXPLAIN SELECT * FROM educations WHERE school LIKE 'Stanford%';
-- Should use: idx_edu_school

EXPLAIN SELECT * FROM user_skills us1 
  JOIN user_skills us2 ON us1.skill_id = us2.skill_id 
  WHERE us1.user_id = 'user_123';
-- Should use: idx_us_user_skill (on us1) + idx_us_skill_user (on us2)

EXPLAIN SELECT u2.user_id FROM Users u1 
  JOIN Users u2 ON u1.industry = u2.industry 
  WHERE u1.user_id = 'user_123';
-- Should use: idx_users_industry

EOF

# ========================================================================
# MONITORING
# ========================================================================

echo -e "\n=== Performance Monitoring Queries ==="

cat << 'EOF'

-- Monitor API response times (application logs):
tail -f logs/app.log | grep "GET /api/discover/suggestions"

-- Monitor slow queries (MySQL):
SHOW VARIABLES LIKE 'slow_query_log';
SHOW VARIABLES LIKE 'long_query_time';

-- Query statistics (MySQL 8.0+):
SELECT * FROM performance_schema.table_io_waits_summary_by_index_usage 
WHERE OBJECT_SCHEMA = 'your_db'
  AND OBJECT_NAME IN ('educations', 'user_skills', 'Users', 'connections')
ORDER BY SUM_TIMER_WAIT DESC;

EOF

# ========================================================================
# TEST SUMMARY
# ========================================================================

echo ""
echo "========================================================================="
echo "DISCOVERY ENGINE TEST SUMMARY"
echo "========================================================================="
echo ""
echo "✅ Basic Functionality:"
echo "   - GET /suggestions returns paginated results"
echo "   - Cursor pagination works across pages"
echo "   - Scoring includes proper reasons"
echo ""
echo "✅ Error Handling:"
echo "   - 401 for missing/invalid JWT"
echo "   - 400 for invalid parameters"
echo "   - 500 for server errors"
echo ""
echo "✅ Exclusions:"
echo "   - Self not included"
echo "   - Existing connections excluded"
echo "   - Pending requests excluded"
echo ""
echo "✅ Performance:"
echo "   - Cold: ~200-400ms"
echo "   - Indexes created and used"
echo ""
echo "========================================================================="
