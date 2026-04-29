const db = require('../config/db');

const getMilestones = async (req, res) => {
    try {
        const userId = req.user.user_id;
        const limit = parseInt(req.query.limit) || 10;
        let cursorDate = new Date().toISOString();
        let cursorId = '';

        if (req.query.cursor) {
            try {
                const decoded = JSON.parse(Buffer.from(req.query.cursor, 'base64url').toString('utf8'));
                if (decoded.created_at) cursorDate = decoded.created_at;
                if (decoded.event_id) cursorId = decoded.event_id;
            } catch (e) {
                console.warn('Invalid cursor provided', e);
            }
        }

        const sql = `
            WITH my_connections AS (
                SELECT CASE WHEN user_low_id = :userId THEN user_high_id
                            ELSE user_low_id END AS peer_id
                FROM connections
                WHERE (user_low_id = :userId OR user_high_id = :userId)
                  AND status = 'accepted'
            )
            SELECT
                ne.event_id, ne.actor_id, ne.event_type,
                ne.payload,  ne.created_at,
                u.full_name, u.dp_url, u.industry
            FROM network_events ne
            JOIN Users u ON u.user_id = ne.actor_id
            WHERE ne.actor_id IN (SELECT peer_id FROM my_connections)
              AND ne.is_public = 1
              AND (
                  ne.created_at < :cursorDate
                  OR (ne.created_at = :cursorDate AND ne.event_id > :cursorId)
              )
            ORDER BY ne.created_at DESC, ne.event_id ASC
            LIMIT :limit;
        `;

        const events = await db.query(sql, {
            replacements: { userId, cursorDate, cursorId, limit: limit + 1 },
            type: db.QueryTypes.SELECT
        });

        let has_more = false;
        let next_cursor = null;

        if (events.length > limit) {
            has_more = true;
            events.pop(); // remove the extra one
            const lastEvent = events[events.length - 1];
            next_cursor = Buffer.from(JSON.stringify({ 
                created_at: lastEvent.created_at, 
                event_id: lastEvent.event_id 
            })).toString('base64url');
        }

        const milestones = events.map(ne => {
            const payload = typeof ne.payload === 'string' ? JSON.parse(ne.payload) : ne.payload;
            let label = `${ne.full_name} has an update`;
            
            const p = payload;
            const name = ne.full_name;
            switch(ne.event_type) {
                case 'new_project':      label = `${name} launched a new project: ${p.title} 🚀`; break;
                case 'contest_win':      label = `${name} won ${p.position} place at ${p.contest_name} 🏆`; break;
                case 'skill_added':      label = `${name} added ${p.skill_name} to their skillset`; break;
                case 'new_role':         label = `${name} started a new role as ${p.title} at ${p.company}`; break;
                case 'education_update': label = `${name} updated their education`; break;
                case 'open_to_work':     label = `${name} is open to new opportunities 🟢`; break;
            }

            return {
                event_id: ne.event_id,
                event_type: ne.event_type,
                created_at: ne.created_at,
                actor: { user_id: ne.actor_id, full_name: ne.full_name, dp_url: ne.dp_url },
                payload: payload,
                label: label
            };
        });

        res.json({ milestones, next_cursor, has_more });
    } catch (err) {
        console.error('Get milestones error:', err);
        res.status(500).json({ error: 'Failed to fetch milestones' });
    }
};

module.exports = { getMilestones };
