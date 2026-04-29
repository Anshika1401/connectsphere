const { DataTypes } = require('sequelize')
const db = require('../config/db')

const PostLike = db.define('PostLike', {
    like_id:    { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    post_id:    { type: DataTypes.UUID, allowNull: false },
    user_id:    { type: DataTypes.STRING(50), allowNull: false },
    reaction:   { type: DataTypes.ENUM('like', 'celebrate', 'support', 'love', 'insightful', 'funny'), defaultValue: 'like' },
    created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
    indexes: [{ unique: true, fields: ['post_id', 'user_id'] }],
    tableName: 'post_likes',
    timestamps: false
})

module.exports = PostLike
