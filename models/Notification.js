const { DataTypes } = require('sequelize')
const db = require('../config/db')

const Notification = db.define('Notification', {
    notification_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    user_id:         { type: DataTypes.STRING(50), allowNull: false },
    actor_id:        { type: DataTypes.STRING(50) },  // who triggered this notification
    type:            { type: DataTypes.ENUM(
        'connection_request', 'connection_accepted',
        'post_like', 'post_comment', 'post_share',
        'job_application', 'application_update',
        'message', 'group_invite', 'group_post',
        'profile_view'
    ), allowNull: false },
    reference_id:    { type: DataTypes.STRING(100) }, // ID of the related entity
    message:         { type: DataTypes.TEXT },
    is_read:         { type: DataTypes.BOOLEAN, defaultValue: false },
    created_at:      { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
    tableName: 'notifications',
    timestamps: false
})

module.exports = Notification
