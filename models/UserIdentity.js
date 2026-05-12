const { DataTypes } = require('sequelize')
const db = require('../config/db')

/**
 * UserIdentity — one row per OAuth provider linked to a User.
 *
 * A single user can have multiple rows (e.g. Google + GitHub both linked).
 * FKs to Users.internal_id (stable integer) — NOT Users.user_id —
 * so that renaming user_id during profile completion doesn't break this table.
 */
const UserIdentity = db.define('UserIdentity', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },

    // FK to Users.internal_id — intentionally NOT user_id
    internal_user_id: {
        type: DataTypes.INTEGER,
        allowNull: false
    },

    // Firebase UID — 28-character string, unique per provider
    firebase_uid: {
        type: DataTypes.STRING(128),
        allowNull: false
    },

    // Provider string exactly as returned by Firebase token
    provider: {
        type: DataTypes.ENUM('google.com', 'github.com'),
        allowNull: false
    },

    // Email as reported by the OAuth provider
    provider_email: {
        type: DataTypes.STRING(255),
        allowNull: true
    },

    // Display name from the OAuth provider (may differ from User.full_name)
    display_name: {
        type: DataTypes.STRING(255),
        allowNull: true
    },

    // Profile photo URL from the provider
    avatar_url: {
        type: DataTypes.STRING(1000),
        allowNull: true
    },

    linked_at: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW
    }

}, {
    tableName: 'user_identities',
    timestamps: false,
    indexes: [
        // Composite unique: one identity row per (firebase_uid + provider) pair
        {
            unique: true,
            fields: ['firebase_uid', 'provider']
        }
    ]
})

module.exports = UserIdentity
