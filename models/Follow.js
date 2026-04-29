const { DataTypes } = require('sequelize')
const db = require('../config/db')

const Follow = db.define('Follow', {
    follow_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    follower_id: { type: DataTypes.STRING(50), allowNull: false },
    followee_id: { type: DataTypes.STRING(50), allowNull: false },
    created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
    tableName: 'follows',
    timestamps: false,
    indexes: [
        {
            unique: true,
            fields: ['follower_id', 'followee_id']
        },
        { fields: ['follower_id', 'created_at'] },
        { fields: ['followee_id', 'created_at'] },
        { fields: ['followee_id', 'follower_id'] },
        { fields: ['created_at'] }
    ],
    validate: {
        noSelfFollow() {
            if (this.follower_id && this.follower_id === this.followee_id) {
                throw new Error('A user cannot follow themselves')
            }
        }
    }
})

module.exports = Follow