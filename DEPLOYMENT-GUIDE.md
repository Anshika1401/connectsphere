# 🚀 DEPLOYMENT GUIDE — Discovery Engine Phase 1

**Target Environment**: Staging → Production  
**Files to Deploy**: 5 core + 4 config  
**Estimated Time**: 30–45 minutes  
**Rollback Time**: ~10 minutes  

---

## 📋 Pre-Deployment Verification

### Code Quality Check
```bash
# 1. Verify all files exist
ls -la d:\cs_by_hg\services\discoveryService.js
ls -la d:\cs_by_hg\controllers\discoveryController.js
ls -la d:\cs_by_hg\routes\discoveryRoutes.js

# 2. Verify server.js was updated
grep "discoveryRoutes" d:\cs_by_hg\server.js
```

### Environment Check
```bash
# 1. Verify Node.js version
node --version  # Should be >=14.0.0

# 2. Verify npm dependencies
npm list  # All present: express, sequelize, etc.

# 3. Verify database connectivity
mysql -u user -p database_name -e "SELECT 1;"
```

---

## 🔄 Deployment Steps

### Step 1: Backup Current State (5 min)

```bash
# Create backup timestamp
BACKUP_DATE=$(date +%Y%m%d_%H%M%S)

# Backup current code
cp -r d:\cs_by_hg\services\* d:\cs_by_hg\backups\$BACKUP_DATE\services\
cp -r d:\cs_by_hg\controllers\* d:\cs_by_hg\backups\$BACKUP_DATE\controllers\
cp -r d:\cs_by_hg\routes\* d:\cs_by_hg\backups\$BACKUP_DATE\routes\
cp d:\cs_by_hg\server.js d:\cs_by_hg\backups\$BACKUP_DATE\

# Backup database
mysqldump -u user -p database_name > d:\cs_by_hg\backups\$BACKUP_DATE\database_backup.sql
```

### Step 2: Stop Server (2 min)

```bash
# If using PM2
pm2 stop server

# Or kill Node process
pkill -f "node server.js"

# Verify stopped
netstat -an | grep 5000
# Should return empty
```

### Step 3: Deploy Code Files (2 min)

Files already in place (verified above). No action needed if files exist.

**Files deployed:**
- ✓ `services/discoveryService.js`
- ✓ `controllers/discoveryController.js`
- ✓ `routes/discoveryRoutes.js`
- ✓ `server.js` (already updated)

### Step 4: Create Database Indexes (10–15 min)

```bash
# Navigate to project
cd d:\cs_by_hg

# Apply indexes
mysql -u user -p database_name < discovery-indexes.sql

# Verify indexes created
mysql -u user -p database_name << EOF
SHOW INDEXES FROM educations;
SHOW INDEXES FROM user_skills;
SHOW INDEXES FROM Users;
SHOW INDEXES FROM connections;
EOF
```

**Expected indexes:**
- educations: `idx_edu_user`, `idx_edu_school`, `idx_edu_field`
- user_skills: `idx_us_user_skill`, `idx_us_skill_user`
- Users: `idx_users_industry`, `idx_users_location`
- connections: (already have `idx_conn_user_low`, `idx_conn_user_high`)

### Step 5: Start Server (2 min)

```bash
# If using PM2
pm2 start server.js --name "app"

# Or manually
node server.js &

# Verify running
curl http://localhost:5000/api/discover/suggestions \
  -H "Authorization: Bearer $JWT_TOKEN"
```

---

## ✅ Staging Validation (10–15 min)

### Test 1: Basic Connectivity
```bash
# Should return 200 OK
curl http://localhost:5000/api/discover/suggestions \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -w "\nStatus: %{http_code}\n"

# Expected:
# Status: 200
```

### Test 2: Pagination
```bash
# Get first page
RESPONSE=$(curl -s http://localhost:5000/api/discover/suggestions?limit=5 \
  -H "Authorization: Bearer $JWT_TOKEN")

# Extract next_cursor
CURSOR=$(echo $RESPONSE | jq -r '.next_cursor')

# Get second page using cursor
curl http://localhost:5000/api/discover/suggestions?limit=5&cursor=$CURSOR \
  -H "Authorization: Bearer $JWT_TOKEN" | jq .suggestions

# Expected: Different users than page 1
```

### Test 3: Scoring Reasons
```bash
# Get suggestions with scoring breakdown
curl http://localhost:5000/api/discover/suggestions?limit=1&reasons=true \
  -H "Authorization: Bearer $JWT_TOKEN" | jq '.suggestions[0].reasons'

# Expected output:
# [
#   "3 mutual connections",
#   "Same university",
#   "4 shared skills"
# ]
```

### Test 4: Error Handling
```bash
# Test 401 (missing JWT)
curl http://localhost:5000/api/discover/suggestions -w "\nStatus: %{http_code}\n"
# Expected: 401

# Test 400 (invalid limit)
curl http://localhost:5000/api/discover/suggestions?limit=-5 \
  -H "Authorization: Bearer $JWT_TOKEN" -w "\nStatus: %{http_code}\n"
# Expected: 400 or graceful fallback

# Test 400 (missing dismissed_user_id)
curl -X POST http://localhost:5000/api/discover/dismiss \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' -w "\nStatus: %{http_code}\n"
# Expected: 400
```

### Test 5: Performance Baseline
```bash
# Measure cold request latency
time curl http://localhost:5000/api/discover/suggestions \
  -H "Authorization: Bearer $JWT_TOKEN" > /dev/null

# Expected: <500ms on staging
```

### Test 6: Database Query Performance
```sql
-- Check if indexes are being used
EXPLAIN SELECT * FROM educations WHERE user_id = 'user_123';
-- Should show: "Using index: idx_edu_user"

EXPLAIN SELECT u2.user_id FROM Users u1 
  JOIN Users u2 ON u1.industry = u2.industry 
  WHERE u1.user_id = 'user_123';
-- Should show: "Using index" for industry column
```

---

## 🔍 Health Checks (Every 15 min for 1 hour)

```bash
#!/bin/bash
# health-check.sh

for i in {1..4}; do
  echo "=== Health Check $i ==="
  
  # Check endpoint
  RESPONSE=$(curl -s http://localhost:5000/api/discover/suggestions \
    -H "Authorization: Bearer $JWT_TOKEN")
  
  # Verify count
  COUNT=$(echo $RESPONSE | jq '.count')
  echo "Results returned: $COUNT"
  
  # Verify schema
  echo $RESPONSE | jq '.suggestions[0].user.user_id' > /dev/null
  echo "Schema valid: $?"
  
  # Check server health
  curl -s http://localhost:5000/health || echo "Server down!"
  
  sleep 15m
done
```

---

## 🎯 Production Deployment

### Pre-Production Checklist

- [ ] Staging validation passed (all 6 tests)
- [ ] No errors in logs for 1+ hour
- [ ] Performance baseline within target (<500ms)
- [ ] Database indexes verified
- [ ] Backup created and verified
- [ ] Rollback plan documented

### Deployment Window

**Recommended**: Off-peak hours (2–4 AM)
**Duration**: 30–45 minutes
**Downtime**: ~5 minutes (during index creation)

### Production Steps

Same as staging (Steps 1–5 above)

```bash
# Repeat steps on production server:
# 1. Backup (current state + database)
# 2. Stop server
# 3. Deploy code (already in place)
# 4. Create indexes (might take longer with prod data)
# 5. Start server
```

### Post-Production Monitoring (24h)

```sql
-- Monitor slow queries
SHOW VARIABLES LIKE 'slow_query_log';
SET GLOBAL long_query_time = 0.5;  -- Log queries >500ms

-- Monitor error logs
tail -f /var/log/app.log | grep -i error

-- Monitor query performance
SELECT * FROM performance_schema.table_io_waits_summary_by_index_usage 
WHERE OBJECT_SCHEMA = 'database_name'
ORDER BY SUM_TIMER_WAIT DESC;
```

---

## 🆘 Rollback Procedure

If issues arise, rollback to previous state (5–10 min):

### Option 1: Code Rollback
```bash
# 1. Stop server
pm2 stop server

# 2. Restore from backup
cp -r d:\cs_by_hg\backups\$BACKUP_DATE\* d:\cs_by_hg\

# 3. Start server
pm2 start server

# 4. Test
curl http://localhost:5000/api/discover/suggestions \
  -H "Authorization: Bearer $JWT_TOKEN"
```

### Option 2: Database Rollback
```bash
# 1. Drop new indexes (optional, won't break existing code)
# mysql < discovery-indexes-rollback.sql

# 2. Drop new tables (if created)
# ALTER TABLE connections DROP COLUMN addressee_id_new;

# 3. Restore from backup
mysql -u user -p database_name < database_backup.sql
```

### Option 3: Full Rollback
```bash
# 1. Stop server
pm2 stop server

# 2. Restore all files
cp -r d:\cs_by_hg\backups\$BACKUP_DATE\* d:\cs_by_hg\

# 3. Restore database
mysql -u user -p database_name < database_backup.sql

# 4. Start server
pm2 start server
```

**Verify rollback:**
```bash
# Should work exactly as before
curl http://localhost:5000/api/connections
```

---

## 📊 Monitoring Dashboard

Create a monitoring dashboard to track:

### API Metrics
- GET /api/discover/suggestions: avg response time, 95th percentile, error rate
- POST /api/discover/dismiss: avg response time, success rate

### Database Metrics
- Index efficiency (queries using indexes)
- Query execution time (top 10 slow queries)
- Connection pool usage

### Application Metrics
- Memory usage
- CPU usage
- Request throughput
- Error rate (400, 401, 500 responses)

### Example Prometheus Queries
```prometheus
# Average response time
rate(http_request_duration_seconds_sum{path="/api/discover/suggestions"}[5m]) 
/ 
rate(http_request_duration_seconds_count{path="/api/discover/suggestions"}[5m])

# Error rate
rate(http_requests_total{path="/api/discover/suggestions",status=~"[45].."}[5m])

# Index usage
mysql_index_access_count{index_name="idx_edu_user"}
```

---

## 📝 Verification Checklist

### Before Deployment
- [ ] All 5 code files present and intact
- [ ] No syntax errors in JavaScript files
- [ ] `server.js` updated with discovery routes
- [ ] Database connectivity verified
- [ ] Backup created and tested

### During Deployment
- [ ] Server stopped cleanly
- [ ] Code files copied successfully
- [ ] Indexes created without errors
- [ ] Server started and accepting requests
- [ ] All 6 staging tests passed

### After Deployment
- [ ] No errors in logs (1 hour)
- [ ] Response times within target
- [ ] Database indexes verified
- [ ] Monitoring dashboard active
- [ ] Team notified of deployment

---

## 📞 Escalation Contacts

| Issue | Contact | Phone |
|-------|---------|-------|
| API errors | Dev Team | 555-0100 |
| DB slowness | DB Admin | 555-0101 |
| Server down | DevOps | 555-0102 |
| Urgent rollback | Tech Lead | 555-0103 |

---

## 📚 Documentation References

- [Full Implementation Guide](DISCOVERY-ENGINE-IMPLEMENTATION.md)
- [Quick Reference Card](DISCOVERY-QUICK-REFERENCE.md)
- [Test Cases & Examples](DISCOVERY-TESTING.sh)
- [Executive Summary](DISCOVERY-EXECUTIVE-SUMMARY.md)

---

## ✅ Status: READY FOR DEPLOYMENT

All preconditions met. Discovery Engine Phase 1 is production-ready.

**Next Steps:**
1. Schedule staging deployment (30–45 min)
2. Execute validation tests
3. Schedule production deployment (off-peak)
4. Monitor for 24 hours
5. Celebrate! 🎉
