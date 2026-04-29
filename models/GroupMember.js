const { DataTypes } = require('sequelize')
const db = require('../config/db')

const GroupMember = db.define('GroupMember', {
    id:         { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    group_id:   { type: DataTypes.UUID, allowNull: false },
    user_id:    { type: DataTypes.STRING(50), allowNull: false },
    role:       { type: DataTypes.ENUM('member', 'moderator', 'admin'), defaultValue: 'member' },
    status:     { type: DataTypes.ENUM('active', 'pending', 'banned'), defaultValue: 'active' },
    joined_at:  { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
    indexes: [{ unique: true, fields: ['group_id', 'user_id'] }],
    tableName: 'group_members',
    timestamps: false
})

module.exports = GroupMember
