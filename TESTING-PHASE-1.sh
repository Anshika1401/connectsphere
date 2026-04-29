#!/usr/bin/env bash
# ========================================================================
# PHASE 1 TESTING GUIDE — Connection Management Blueprint
# ========================================================================
# This file contains cURL examples and expected responses for testing
# all Phase 1 implementations.
#
# Prerequisites:
#   - Server running on http://localhost:5000
#   - Valid JWT token in $JWT_TOKEN environment variable
#   - Test users in database (see setup below)
# ========================================================================

# ========================================================================
# SETUP: Create test users and connections
# ========================================================================

# Assume we have these test users:
#   - user_1: "Alice Smith"
#   - user_2: "Bob Kumar"
#   - user_3: "Charlie Nair"
#   - user_4: "Diana Patel"
#   - user_5: "Eve Johnson"

# First, authenticate and get JWT token:
# export JWT_TOKEN=$(curl -X POST http://localhost:5000/api/auth/login \
#   -H "Content-Type: application/json" \
#   -d '{"email":"alice@example.com","password":"password123"}' \
#   | jq -r '.token')

# ========================================================================
# NEW ENDPOINT 1: POST /api/relationships/connections/:requestId/ignore
# ========================================================================
# Purpose: Addressee silently declines a connection request
# Status code: 200 OK
# Auth: Required (must be addressee)

echo "=== TEST 1: Ignore a connection request ==="
curl -X POST http://localhost:5000/api/relationships/connections/uuid-request-id-123/ignore \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json"

# Expected response (200):
cat << 'EOF'
{
  "message": "Connection request ignored",
  "connection_id": "uuid-request-id-123",
  "acting_as": "addressee"
}
EOF

# ========================================================================
# NEW ENDPOINT 2: DELETE /api/relationships/connections/:requestId/withdraw
# ========================================================================
# Purpose: Requester withdraws a pending connection request they sent
# Status code: 200 OK
# Auth: Required (must be requester)

echo -e "\n=== TEST 2: Withdraw a connection request ==="
curl -X DELETE http://localhost:5000/api/relationships/connections/uuid-request-id-456/withdraw \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json"

# Expected response (200):
cat << 'EOF'
{
  "message": "Connection request withdrawn",
  "connection_id": "uuid-request-id-456",
  "withdrawn": true
}
EOF

# ========================================================================
# UPGRADED ENDPOINT 1: GET /api/relationships/connections (PAGINATED)
# ========================================================================
# Purpose: Get user's accepted connections with pagination and search
# Old behavior: Returned all connections at once (N+1 risk, no pagination)
# New behavior: Paginated, searchable, sortable (index-friendly)

echo -e "\n=== TEST 3: Get connections (first 20, sorted by recent) ==="
curl -X GET "http://localhost:5000/api/relationships/connections?limit=20&offset=0&sort=recent" \
  -H "Authorization: Bearer $JWT_TOKEN"

# Expected response (200):
cat << 'EOF'
{
  "user_id": "user_1",
  "total": 42,
  "limit": 20,
  "offset": 0,
  "count": 20,
  "connections": [
    {
      "connection_id": "uuid-conn-001",
      "connected_since": "2024-03-15T10:30:00.000Z",
      "user": {
        "user_id": "user_2",
        "full_name": "Bob Kumar",
        "email": "bob@example.com",
        "dp_url": "https://...",
        "industry": "Software Engineering",
        "location": "Bangalore, India"
      }
    },
    {
      "connection_id": "uuid-conn-002",
      "connected_since": "2024-03-10T14:22:00.000Z",
      "user": {
        "user_id": "user_3",
        "full_name": "Charlie Nair",
        "email": "charlie@example.com",
        "dp_url": "https://...",
        "industry": "Data Science",
        "location": "Mumbai, India"
      }
    }
    // ... 18 more
  ]
}
EOF

echo -e "\n=== TEST 4: Get connections (search by name prefix) ==="
curl -X GET "http://localhost:5000/api/relationships/connections?limit=20&offset=0&q=Bob&sort=recent" \
  -H "Authorization: Bearer $JWT_TOKEN"

# Expected response (200) — only connections where full_name starts with "Bob":
cat << 'EOF'
{
  "user_id": "user_1",
  "total": 2,
  "limit": 20,
  "offset": 0,
  "count": 1,
  "connections": [
    {
      "connection_id": "uuid-conn-001",
      "connected_since": "2024-03-15T10:30:00.000Z",
      "user": {
        "user_id": "user_2",
        "full_name": "Bob Kumar",
        ...
      }
    }
  ]
}
EOF

echo -e "\n=== TEST 5: Get connections (alphabetical sort) ==="
curl -X GET "http://localhost:5000/api/relationships/connections?limit=20&offset=0&sort=alphabetical" \
  -H "Authorization: Bearer $JWT_TOKEN"

# Expected response (200) — sorted by user full_name alphabetically:
# (connections returned in A-Z order by user.full_name)

echo -e "\n=== TEST 6: Get connections (pagination - page 2) ==="
curl -X GET "http://localhost:5000/api/relationships/connections?limit=20&offset=20" \
  -H "Authorization: Bearer $JWT_TOKEN"

# Expected response (200) — next 20 connections (20-40)

# ========================================================================
# UPGRADED ENDPOINT 2: GET /api/relationships/users/search (PREFIX MATCH)
# ========================================================================
# Purpose: Search users with relationship context
# Old behavior: Used %query% (substring, full table scan)
# New behavior: Uses query% (prefix, index-friendly)

echo -e "\n=== TEST 7: Search users by name prefix ==="
curl -X GET "http://localhost:5000/api/relationships/users/search?q=Al&limit=10&offset=0" \
  -H "Authorization: Bearer $JWT_TOKEN"

# Expected response (200) — users whose full_name starts with "Al":
cat << 'EOF'
{
  "users": [
    {
      "user_id": "user_1",
      "full_name": "Alice Smith",
      "email": "alice@example.com",
      "dp_url": "https://...",
      "industry": "Product Management",
      "location": "Pune, India",
      "relationship": {
        "is_following": false,
        "follows_you": true,
        "is_connected": true,
        "connection_status": "accepted",
        "pending_direction": null,
        "connection_request_id": "uuid-conn-001"
      }
    },
    {
      "user_id": "user_6",
      "full_name": "Alfred Kumar",
      "email": "alfred@example.com",
      "dp_url": "https://...",
      "industry": "Finance",
      "location": "Mumbai, India",
      "relationship": {
        "is_following": true,
        "follows_you": false,
        "is_connected": false,
        "connection_status": null,
        "pending_direction": null,
        "connection_request_id": null
      }
    }
  ],
  "count": 2
}
EOF

# ========================================================================
# REGRESSION TESTS: Ensure existing endpoints still work
# ========================================================================

echo -e "\n=== REGRESSION TEST 1: Send connection request (existing) ==="
curl -X POST http://localhost:5000/api/relationships/connections/request/user_2 \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'

# Expected response (201 or 409, depending on state):
cat << 'EOF'
{
  "message": "Connection request sent",
  "request": { /* connection object */ },
  "revived": false
}
EOF

echo -e "\n=== REGRESSION TEST 2: Accept connection request (existing) ==="
curl -X POST http://localhost:5000/api/relationships/connections/uuid-request-id-123/accept \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json"

# Expected response (200):
cat << 'EOF'
{
  "message": "Connection accepted and mutual follows created",
  "connection": { /* connection object */ },
  "already_accepted": false
}
EOF

echo -e "\n=== REGRESSION TEST 3: Remove connection (existing) ==="
curl -X DELETE http://localhost:5000/api/relationships/connections/user/user_2 \
  -H "Authorization: Bearer $JWT_TOKEN"

# Expected response (200):
cat << 'EOF'
{
  "message": "Connection removed successfully. Mutual follows were removed.",
  "removed_connection": true,
  "removed_follows": 2,
  "follows_unchanged": false
}
EOF

# ========================================================================
# PERFORMANCE TESTS
# ========================================================================

echo -e "\n=== PERFORMANCE TEST 1: List 1000s of connections ==="
# Run this to verify pagination doesn't load all connections at once
time curl -X GET "http://localhost:5000/api/relationships/connections?limit=20&offset=0" \
  -H "Authorization: Bearer $JWT_TOKEN" > /dev/null

# Expected: Should complete in < 200ms with proper indexes

echo -e "\n=== PERFORMANCE TEST 2: Search users with prefix match ==="
# Verify prefix LIKE uses index
time curl -X GET "http://localhost:5000/api/relationships/users/search?q=Al&limit=20" \
  -H "Authorization: Bearer $JWT_TOKEN" > /dev/null

# Expected: Should complete in < 100ms with proper indexes

# ========================================================================
# ERROR HANDLING TESTS
# ========================================================================

echo -e "\n=== ERROR TEST 1: Ignore non-existent request ==="
curl -X POST http://localhost:5000/api/relationships/connections/invalid-uuid/ignore \
  -H "Authorization: Bearer $JWT_TOKEN"

# Expected response (404):
cat << 'EOF'
{
  "error": "Connection request not found"
}
EOF

echo -e "\n=== ERROR TEST 2: Withdraw as wrong user (authorization) ==="
# (Request sent by user_2, but try to withdraw as user_1)
# First: user_2 sends a request to user_1
# Then: user_1 tries to withdraw it (should fail)
curl -X DELETE http://localhost:5000/api/relationships/connections/uuid-request-id-789/withdraw \
  -H "Authorization: Bearer $JWT_TOKEN"

# Expected response (403):
cat << 'EOF'
{
  "error": "Only the requester can cancel this connection request"
}
EOF

echo -e "\n=== ERROR TEST 3: Ignore as wrong user (authorization) ==="
# (Request sent to user_1, but try to ignore as user_2)
curl -X POST http://localhost:5000/api/relationships/connections/uuid-request-id-789/ignore \
  -H "Authorization: Bearer $JWT_TOKEN"

# Expected response (403):
cat << 'EOF'
{
  "error": "Only the recipient can reject this connection request"
}
EOF

# ========================================================================
# DATABASE INDEX VERIFICATION
# ========================================================================

echo -e "\n=== Verify indexes are created ==="
# SSH into database and run:
# mysql> SHOW INDEXES FROM connections;
# Expected output should show:
#   - idx_conn_inbox (addressee_id, status, created_at)
#   - idx_conn_outbox (requester_id, status, created_at)
#   - idx_conn_roster_low (user_low_id, status, created_at)
#   - idx_conn_roster_high (user_high_id, status, created_at)
#   - idx_conn_pair (user_low_id, user_high_id) UNIQUE

# ========================================================================
# QUERY PLAN VERIFICATION (MySQL EXPLAIN)
# ========================================================================

echo -e "\n=== Verify query plans use indexes ==="
cat << 'EOF'
-- These queries should show "Using index" in Extra column:

EXPLAIN SELECT * FROM connections 
WHERE addressee_id = 'user_1' AND status = 'pending' 
ORDER BY created_at DESC LIMIT 20;

EXPLAIN SELECT * FROM connections 
WHERE requester_id = 'user_1' AND status = 'pending' 
ORDER BY created_at DESC LIMIT 20;

EXPLAIN SELECT * FROM Users 
WHERE full_name LIKE 'Al%' LIMIT 20;

-- All should show ref access type (fast index lookup), not ALL (full scan)
EOF

echo -e "\n=== Phase 1 Testing Complete ==="
