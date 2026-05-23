const Notification = require('../models/Notification')
const { Op } = require('sequelize')

// Get all notifications for user
const getNotifications = async (req, res) => {
    try {
        const userId = req.user.user_id
        const limit = parseInt(req.query.limit) || 50

        const notifications = await Notification.findAll({
            where: { user_id: userId },
            order: [['created_at', 'DESC']],
            limit
        })

        const unreadCount = await Notification.count({
            where: { user_id: userId, is_read: false }
        })

        res.status(200).json({
            notifications: notifications.map(n => ({
                id: n.notification_id,
                type: mapType(n.type),
                text: n.message,
                read: n.is_read,
                time: new Date(n.created_at).getTime(),
                reference_id: n.reference_id,
                actor_id: n.actor_id
            })),
            unread_count: unreadCount
        })
    } catch (err) {
        console.error('Get notifications error:', err)
        res.status(500).json({ error: 'Failed to fetch notifications' })
    }
}

function mapType(type) {
    const map = {
        connection_request: 'connection',
        connection_accepted: 'connection',
        post_like: 'like',
        post_comment: 'comment',
        post_share: 'comment',
        job_application: 'job',
        application_update: 'job',
        message: 'message',
        group_invite: 'connection',
        group_post: 'comment',
        profile_view: 'connection'
    }
    return map[type] || 'default'
}

// Get unread count only (lightweight poll)
const getUnreadCount = async (req, res) => {
    try {
        const userId = req.user.user_id
        const count = await Notification.count({
            where: { user_id: userId, is_read: false }
        })
        res.status(200).json({ unread_count: count })
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch count' })
    }
}

// Mark a notification as read
const markRead = async (req, res) => {
    try {
        const userId = req.user.user_id
        const { notificationId } = req.params

        await Notification.update(
            { is_read: true },
            { where: { notification_id: notificationId, user_id: userId } }
        )

        res.status(200).json({ message: 'Marked as read' })
    } catch (err) {
        res.status(500).json({ error: 'Failed to mark read' })
    }
}

// Mark all as read
const markAllRead = async (req, res) => {
    try {
        const userId = req.user.user_id

        await Notification.update(
            { is_read: true },
            { where: { user_id: userId, is_read: false } }
        )

        res.status(200).json({ message: 'All marked as read' })
    } catch (err) {
        res.status(500).json({ error: 'Failed to mark all read' })
    }
}

// Create notification (internal helper, also exposed for company application events)
const createNotification = async ({ user_id, actor_id, type, message, reference_id }) => {
    try {
        // Prevent duplicate: same user+type+reference within 1 min
        const existing = await Notification.findOne({
            where: {
                user_id,
                type,
                reference_id: reference_id || null,
                created_at: { [Op.gte]: new Date(Date.now() - 60000) }
            }
        })
        if (existing) return existing

        return await Notification.create({ user_id, actor_id, type, message, reference_id })
    } catch (err) {
        console.error('Create notification error:', err)
    }
}

module.exports = { getNotifications, getUnreadCount, markRead, markAllRead, createNotification }
