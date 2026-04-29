const db = require('../config/db');
const { v4: uuidv4 } = require('crypto').randomUUID ? require('crypto') : require('uuid');

const emit = async (actorId, eventType, payload, transaction = null) => {
    const sql = `
        INSERT INTO network_events (event_id, actor_id, event_type, payload)
        VALUES (:event_id, :actor_id, :event_type, :payload)
    `;
    await db.query(sql, {
        replacements: {
            event_id:   uuidv4(),
            actor_id:   actorId,
            event_type: eventType,
            payload:    JSON.stringify(payload)
        },
        type: db.QueryTypes.INSERT,
        transaction
    });
};

module.exports = { emit };
