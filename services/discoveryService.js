const db = require('../config/db')
const { Op } = require('sequelize')
const Connection = require('../models/Connection')
const User = require('../models/User')

/**
 * Discovery Engine — "People You May Know"
 * Composite scoring algorithm combining 4 signals:
 *   S1: Mutual 1st-degree connections (40 pts)
 *   S2: Shared education — school + field (15 + 10 pts)
 *   S3: Overlapping skills (20 pts)
 *   S4: Same industry or location (10 + 5 pts)
 */

const WEIGHTS = {
    mutual: 40,
    school: 15,
    field: 10,
    skill: 20,
    industry: 10,
    location: 5
}

// ========================================================================
// SQL QUERIES — Signal by Signal
// ========================================================================

/**
 * S1 — Mutual Connections (2-hop graph traversal)
 * Finds users connected to my peers (2-degree network)
 */
const MUTUAL_CONNECTIONS_SQL = `
    WITH my_peers AS (
        SELECT
            CASE WHEN user_low_id = :viewerId THEN user_high_id
                 ELSE user_low_id END AS peer_id
        FROM connections
        WHERE (user_low_id = :viewerId OR user_high_id = :viewerId)
          AND status = 'accepted'
    ),
    candidates AS (
        SELECT
            CASE WHEN c.user_low_id IN (SELECT peer_id FROM my_peers)
                 THEN c.user_high_id
                 ELSE c.user_low_id END AS candidate_id,
            COUNT(*) AS mutual_count
        FROM connections c
        WHERE (
            c.user_low_id IN (SELECT peer_id FROM my_peers) OR
            c.user_high_id IN (SELECT peer_id FROM my_peers)
        )
        AND c.status = 'accepted'
        GROUP BY candidate_id
    )
    SELECT candidate_id, mutual_count
    FROM candidates
    WHERE candidate_id != :viewerId
    ORDER BY mutual_count DESC
    LIMIT 100
`

/**
 * S2 — Shared Education (School and Field of Study)
 * Users with same university or field of study
 */
const SHARED_EDUCATION_SQL = `
    SELECT
        e2.user_id AS candidate_id,
        MAX(CASE WHEN LOWER(e1.school) = LOWER(e2.school) THEN 1 ELSE 0 END) AS school_match,
        MAX(CASE WHEN LOWER(e1.field_of_study) = LOWER(e2.field_of_study) THEN 1 ELSE 0 END) AS field_match
    FROM educations e1
    JOIN educations e2
        ON (LOWER(e1.school) = LOWER(e2.school)
            OR LOWER(e1.field_of_study) = LOWER(e2.field_of_study))
    WHERE e1.user_id = :viewerId
      AND e2.user_id != :viewerId
    GROUP BY e2.user_id
`

/**
 * S3 — Shared Skills
 * Users with overlapping technical or professional skills
 */
const SHARED_SKILLS_SQL = `
    SELECT
        us2.user_id AS candidate_id,
        COUNT(us2.skill_id) AS shared_skill_count,
        GROUP_CONCAT(DISTINCT s.name SEPARATOR ', ') AS shared_skills
    FROM user_skills us1
    JOIN user_skills us2 ON us1.skill_id = us2.skill_id
    JOIN skills s ON s.skill_id = us1.skill_id
    WHERE us1.user_id = :viewerId
      AND us2.user_id != :viewerId
    GROUP BY us2.user_id
    ORDER BY shared_skill_count DESC
    LIMIT 100
`

/**
 * S4 — Shared Industry or Location
 * Users with matching professional industry or geographic location
 */
const SHARED_INDUSTRY_LOCATION_SQL = `
    SELECT
        u2.user_id AS candidate_id,
        (u1.industry = u2.industry) AS industry_match,
        (u1.location = u2.location) AS location_match
    FROM Users u1
    JOIN Users u2 ON u2.user_id != u1.user_id
    WHERE u1.user_id = :viewerId
      AND (u1.industry = u2.industry OR u1.location = u2.location)
`

// ========================================================================
// CORE SCORING LOGIC
// ========================================================================

/**
 * Execute all 4 signal queries in parallel
 * Returns a Map of { candidate_id -> { score, reasons } }
 */
async function buildCandidateScores(viewerId) {
    try {
        const [mutualRows, eduRows, skillRows, industryRows] = await Promise.all([
            db.query(MUTUAL_CONNECTIONS_SQL, {
                replacements: { viewerId },
                type: db.QueryTypes.SELECT
            }),
            db.query(SHARED_EDUCATION_SQL, {
                replacements: { viewerId },
                type: db.QueryTypes.SELECT
            }),
            db.query(SHARED_SKILLS_SQL, {
                replacements: { viewerId },
                type: db.QueryTypes.SELECT
            }),
            db.query(SHARED_INDUSTRY_LOCATION_SQL, {
                replacements: { viewerId },
                type: db.QueryTypes.SELECT
            })
        ])

        const scores = new Map()

        // Helper to accumulate scores
        const upsert = (candidateId, points, reason) => {
            if (!candidateId) return
            const entry = scores.get(candidateId) || { score: 0, reasons: [] }
            entry.score += points
            if (reason) entry.reasons.push(reason)
            scores.set(candidateId, entry)
        }

        // S1: Mutual connections — scaled 0-40
        for (const row of mutualRows) {
            const mutualCount = row.mutual_count || 0
            const points = (Math.min(mutualCount, 10) / 10) * WEIGHTS.mutual
            upsert(row.candidate_id, points, `${mutualCount} mutual connection${mutualCount !== 1 ? 's' : ''}`)
        }

        // S2: Education — school (15 pts) + field (10 pts), each optional
        for (const row of eduRows) {
            if (row.school_match) {
                upsert(row.candidate_id, WEIGHTS.school, 'Same university')
            }
            if (row.field_match) {
                upsert(row.candidate_id, WEIGHTS.field, 'Same field of study')
            }
        }

        // S3: Skills — scaled 0-20
        for (const row of skillRows) {
            const skillCount = row.shared_skill_count || 0
            const points = (Math.min(skillCount, 5) / 5) * WEIGHTS.skill
            const skillList = row.shared_skills ? row.shared_skills.split(', ').slice(0, 3).join(', ') : ''
            upsert(row.candidate_id, points, `${skillCount} shared skill${skillCount !== 1 ? 's' : ''}${skillList ? ` (${skillList})` : ''}`)
        }

        // S4: Industry / Location
        for (const row of industryRows) {
            if (row.industry_match) {
                upsert(row.candidate_id, WEIGHTS.industry, 'Same industry')
            }
            if (row.location_match) {
                upsert(row.candidate_id, WEIGHTS.location, 'Same location')
            }
        }

        return scores
    } catch (err) {
        console.error('Error building candidate scores:', err)
        throw err
    }
}

/**
 * Filter out excluded candidates:
 *   - Self
 *   - Existing 1st-degree connections
 *   - Pending/ignored connection requests (either direction)
 */
async function filterExcluded(viewerId, candidateIds) {
    if (!candidateIds.length) return []

    // Find all connections (accepted, pending, ignored)
    const connections = await Connection.findAll({
        where: {
            [Op.or]: [
                { user_low_id: viewerId },
                { user_high_id: viewerId }
            ],
            status: { [Op.in]: ['accepted', 'pending', 'rejected'] } // rejected includes ignored
        },
        attributes: ['user_low_id', 'user_high_id'],
        raw: true
    })

    const excluded = new Set([viewerId])
    connections.forEach(c => {
        excluded.add(c.user_low_id === viewerId ? c.user_high_id : c.user_low_id)
    })

    return candidateIds.filter(id => !excluded.has(id))
}

// ========================================================================
// CURSOR PAGINATION
// ========================================================================

/**
 * Encode cursor: { score, user_id } -> base64url string
 * Allows deterministic pagination even if candidates change between requests
 */
const encodeCursor = (score, userId) => {
    return Buffer.from(JSON.stringify({ score, user_id: userId })).toString('base64url')
}

/**
 * Decode cursor: base64url string -> { score, user_id }
 */
const decodeCursor = (cursor) => {
    try {
        return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
    } catch (err) {
        return null
    }
}

// ========================================================================
// PUBLIC API
// ========================================================================

/**
 * Get "People You May Know" suggestions
 * Uses cursor-based pagination for stability across requests
 *
 * @param {string} viewerId - Authenticated user's ID
 * @param {Object} options
 * @param {number} options.limit - Results per page (1-20, default 10)
 * @param {string} options.cursor - Opaque pagination cursor from previous response
 * @returns {Object} { suggestions: [...], next_cursor: "...", has_more: bool }
 */
async function getSuggestions(viewerId, { limit = 10, cursor = null } = {}) {
    // Validate limit
    const safeLimit = Math.min(Math.max(parseInt(limit) || 10, 1), 20)

    // Build all candidate scores
    const scoreMap = await buildCandidateScores(viewerId)
    const allCandidateIds = [...scoreMap.keys()]

    if (!allCandidateIds.length) {
        return { suggestions: [], next_cursor: null, has_more: false }
    }

    // Filter excluded candidates
    const filteredIds = await filterExcluded(viewerId, allCandidateIds)

    // Sort: score DESC (best first), then user_id ASC (deterministic order)
    const sorted = filteredIds
        .map(id => ({ user_id: id, ...scoreMap.get(id) }))
        .sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score
            return a.user_id.localeCompare(b.user_id)
        })

    // Apply cursor (find the position to start from)
    let startIdx = 0
    if (cursor) {
        const decoded = decodeCursor(cursor)
        if (!decoded) {
            return { suggestions: [], next_cursor: null, has_more: false }
        }

        // Find first item after cursor position
        // Cursor encodes (score, user_id) of the last item from previous page
        startIdx = sorted.findIndex(
            item => item.score < decoded.score ||
                   (item.score === decoded.score && item.user_id > decoded.user_id)
        )

        if (startIdx === -1) {
            // Cursor pointed to end of list or beyond
            return { suggestions: [], next_cursor: null, has_more: false }
        }
    }

    // Slice current page
    const page = sorted.slice(startIdx, startIdx + safeLimit)
    const nextItem = sorted[startIdx + safeLimit]
    const nextCursor = nextItem ? encodeCursor(nextItem.score, nextItem.user_id) : null

    // Fetch full user profiles for the page — exclude business accounts
    const users = await User.findAll({
        where: {
            user_id: { [Op.in]: page.map(p => p.user_id) },
            [Op.or]: [
                { account_type: 'student' },
                { account_type: null }
            ]
        },
        attributes: [
            'user_id',
            'full_name',
            'dp_url',
            'industry',
            'location',
            'summary'
        ],
        raw: true
    })

    const userMap = new Map(users.map(u => [u.user_id, u]))

    // Build result with user profiles and scoring metadata
    const suggestions = page
        .map(item => {
            const userProfile = userMap.get(item.user_id)
            if (!userProfile) return null

            return {
                user: userProfile,
                score: Math.round(item.score * 100) / 100, // Round to 2 decimals
                reasons: item.reasons || []
            }
        })
        .filter(Boolean)

    return {
        suggestions,
        next_cursor: nextCursor,
        has_more: !!nextCursor
    }
}

/**
 * Dismiss a suggestion
 * Future: Store in suggestion_dismissals table to permanently hide
 * For now: Returns success (table not yet implemented)
 *
 * @param {string} viewerId
 * @param {string} dismissedUserId
 */
async function dismissUser(viewerId, dismissedUserId) {
    // TODO: Implement after Phase 2 (add suggestion_dismissals table)
    // For now, this is a no-op that returns success
    if (!viewerId || !dismissedUserId) {
        throw new Error('viewerId and dismissedUserId required')
    }
    // When dismissals table exists:
    // await Dismissal.findOrCreate({
    //     where: { viewer_id: viewerId, target_id: dismissedUserId },
    //     defaults: { viewer_id: viewerId, target_id: dismissedUserId }
    // })
    return { dismissed: true }
}

module.exports = {
    getSuggestions,
    dismissUser,
    // Exported for testing / debugging
    buildCandidateScores,
    filterExcluded,
    encodeCursor,
    decodeCursor
}
