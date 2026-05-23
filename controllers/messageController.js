const Message = require('../models/Message')
const User = require('../models/User')
const Connection = require('../models/Connection')
const { Op } = require('sequelize')

// Helper: check if two users are connected (accepted)
async function areConnected(userA, userB) {
    const conn = await Connection.findOne({
        where: {
            status: { [Op.in]: ['accepted', 'Connected'] },
            [Op.or]: [
                { requester_id: userA, [Op.or]: [{ addressee_id: userB }, { recipient_id: userB }, { receiver_id: userB }] },
                { requester_id: userB, [Op.or]: [{ addressee_id: userA }, { recipient_id: userA }, { receiver_id: userA }] }
            ]
        }
    })
    return !!conn
}

// Send a message
const sendMessage = async (req, res) => {
    try {
        const sender_id = req.user.user_id
        const { receiver_id, content } = req.body

        if (!receiver_id || !content || !content.trim()) {
            return res.status(400).json({ error: 'receiver_id and content are required' })
        }

        // Only connected users can message each other
        const connected = await areConnected(sender_id, receiver_id)
        if (!connected) {
            return res.status(403).json({ error: 'You can only message your connections' })
        }

        const message = await Message.create({
            sender_id,
            receiver_id,
            content: content.trim(),
            is_read: false
        })

        return res.status(201).json({ message })
    } catch (err) {
        console.error('sendMessage error:', err)
        return res.status(500).json({ error: 'Failed to send message' })
    }
}

// Get conversation between two users
const getConversation = async (req, res) => {
    try {
        const myId = req.user.user_id
        const { peerId } = req.params
        const limit = Math.min(parseInt(req.query.limit) || 50, 100)
        const before = req.query.before // message_id cursor for pagination

        const where = {
            [Op.or]: [
                { sender_id: myId, receiver_id: peerId },
                { sender_id: peerId, receiver_id: myId }
            ]
        }

        const messages = await Message.findAll({
            where,
            order: [['created_at', 'ASC']],
            limit
        })

        // Mark messages from peer as read
        await Message.update(
            { is_read: true },
            { where: { sender_id: peerId, receiver_id: myId, is_read: false } }
        )

        return res.json({ messages })
    } catch (err) {
        console.error('getConversation error:', err)
        return res.status(500).json({ error: 'Failed to get conversation' })
    }
}

// Get all conversation threads for current user
const getThreads = async (req, res) => {
    try {
        const myId = req.user.user_id

        // Get latest message per conversation partner using raw SQL for efficiency
        const db = require('../config/db')
        const [rows] = await db.query(`
            SELECT
                m.*,
                u.full_name, u.dp_url, u.industry,
                (SELECT COUNT(*) FROM messages u2
                 WHERE u2.sender_id = m.peer_id AND u2.receiver_id = :myId AND u2.is_read = false) as unread_count
            FROM (
                SELECT
                    CASE WHEN sender_id = :myId THEN receiver_id ELSE sender_id END as peer_id,
                    MAX(created_at) as last_time
                FROM messages
                WHERE sender_id = :myId OR receiver_id = :myId
                GROUP BY peer_id
            ) latest
            JOIN messages m ON m.created_at = latest.last_time
                AND (m.sender_id = latest.peer_id OR m.receiver_id = latest.peer_id)
                AND (m.sender_id = :myId OR m.receiver_id = :myId)
            JOIN users u ON u.user_id = latest.peer_id
            ORDER BY latest.last_time DESC
        `, { replacements: { myId }, type: db.QueryTypes.SELECT })

        const threads = rows.map(r => ({
            peer_id: r.peer_id,
            peer_name: r.full_name || r.peer_id,
            peer_dp: r.dp_url,
            peer_industry: r.industry,
            last_message: r.content,
            last_time: r.created_at,
            unread_count: parseInt(r.unread_count) || 0
        }))

        return res.json({ threads })
    } catch (err) {
        console.error('getThreads error:', err)
        return res.status(500).json({ error: 'Failed to get threads' })
    }
}

// Mark messages from a peer as read
const markRead = async (req, res) => {
    try {
        const myId = req.user.user_id
        const { peerId } = req.params
        await Message.update(
            { is_read: true },
            { where: { sender_id: peerId, receiver_id: myId, is_read: false } }
        )
        return res.json({ ok: true })
    } catch (err) {
        return res.status(500).json({ error: 'Failed to mark read' })
    }
}

// Get total unread message count for current user
const getUnreadCount = async (req, res) => {
    try {
        const myId = req.user.user_id
        const count = await Message.count({
            where: { receiver_id: myId, is_read: false }
        })
        return res.json({ unread_count: count })
    } catch (err) {
        return res.status(500).json({ error: 'Failed to get unread count' })
    }
}

module.exports = { sendMessage, getConversation, getThreads, markRead, getUnreadCount }
