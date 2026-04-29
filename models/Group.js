const { DataTypes } = require('sequelize')
const db = require('../config/db')

const Group = db.define('Group', {
    group_id:    { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name:        { type: DataTypes.STRING(100), allowNull: false },
    description: { type: DataTypes.TEXT },
    cover_url:   { type: DataTypes.STRING(500) },
    owner_id:    { type: DataTypes.STRING(50), allowNull: false },
    privacy:     { type: DataTypes.ENUM('public', 'private'), defaultValue: 'public' },
    member_count:{ type: DataTypes.INTEGER, defaultValue: 0 },
    created_at:  { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
    tableName: 'groups',
    timestamps: false
})

module.exports = Group
