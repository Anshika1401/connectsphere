const { DataTypes } = require('sequelize')
const db = require('../config/db')

const Message = db.define('Message', {
    message_id:   { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    sender_id:    { type: DataTypes.STRING(50), allowNull: false },
    receiver_id:  { type: DataTypes.STRING(50), allowNull: false },
    content:      { type: DataTypes.TEXT, allowNull: false },
    is_read:      { type: DataTypes.BOOLEAN, defaultValue: false },
    created_at:   { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
    tableName: 'messages',
    timestamps: false
})

module.exports = Message
