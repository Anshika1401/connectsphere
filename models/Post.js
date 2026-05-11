const { DataTypes } = require('sequelize')
const db = require('../config/db')

const Post = db.define('Post', {
    post_id:     { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    author_id:   { type: DataTypes.STRING(50), allowNull: false },
    // author_type: 'user' or 'company'
    author_type: { type: DataTypes.ENUM('user', 'company'), defaultValue: 'user' },
    content:     { type: DataTypes.TEXT, allowNull: false },
    media_urls:  { type: DataTypes.JSON, allowNull: true },
    media_type:  { type: DataTypes.ENUM('image', 'video', 'document', 'link', 'none'), defaultValue: 'none' },
    visibility:  { type: DataTypes.ENUM('public', 'private', 'archived'), defaultValue: 'public' },
    link_url:    { type: DataTypes.STRING(2000), allowNull: true },
    link_preview: { type: DataTypes.JSON, allowNull: true },
    likes_count: { type: DataTypes.INTEGER, defaultValue: 0 },
    comments_count: { type: DataTypes.INTEGER, defaultValue: 0 },
    shares_count:   { type: DataTypes.INTEGER, defaultValue: 0 },
    created_at:  { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    updated_at:  { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
    tableName: 'posts',
    timestamps: false,
    id: false,  // Disable default id field since we're using post_id as primary key
    indexes: [
        { fields: ['author_id', 'visibility', 'created_at'], name: 'idx_feed' }
    ]
})

module.exports = Post
