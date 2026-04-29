const { DataTypes } = require('sequelize')
const db = require('../config/db')

const Comment = db.define('Comment', {
    comment_id:  { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    post_id:     { type: DataTypes.UUID, allowNull: false },
    author_id:   { type: DataTypes.STRING(50), allowNull: false },
    parent_id:   { type: DataTypes.UUID, allowNull: true },  // for nested replies
    content:     { type: DataTypes.TEXT, allowNull: false },
    created_at:  { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
    tableName: 'comments',
    timestamps: false
})

module.exports = Comment
