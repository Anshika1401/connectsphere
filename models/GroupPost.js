const { DataTypes } = require('sequelize')
const db = require('../config/db')

const GroupPost = db.define('GroupPost', {
    group_post_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    group_id:      { type: DataTypes.UUID, allowNull: false },
    author_id:     { type: DataTypes.STRING(50), allowNull: false },
    content:       { type: DataTypes.TEXT, allowNull: false },
    media_url:     { type: DataTypes.STRING(500) },
    likes_count:   { type: DataTypes.INTEGER, defaultValue: 0 },
    comments_count:{ type: DataTypes.INTEGER, defaultValue: 0 },
    created_at:    { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
    tableName: 'group_posts',
    timestamps: false
})

module.exports = GroupPost
