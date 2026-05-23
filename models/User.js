const { DataTypes } = require('sequelize')
require('dotenv').config()
const db = require('../config/db')

const User = db.define('User', {

    // ── PRIMARY KEY: unchanged — still the username string ──
    // For email/password users: set at registration
    // For new OAuth users: temporarily set to firebase_uid (28-char string)
    //                      replaced when user completes profile
    user_id: {
        type: DataTypes.STRING(50),
        primaryKey: true
    },

    // ── NEW: stable auto-increment integer (NOT the PK) ──
    // Used as the FK target for UserIdentity ONLY.
    // This value never changes, even when user_id is updated during profile completion.
    internal_id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        unique: true,
        allowNull: false
    },

    // ── CHANGED: allowNull true — OAuth-only users have no password ──
    password_hash: {
        type: DataTypes.STRING(255),
        allowNull: true,
        defaultValue: null
    },

    full_name:  { type: DataTypes.STRING(100), allowNull: false },
    dob:        { type: DataTypes.DATEONLY },
    email:      { type: DataTypes.STRING(100), unique: true, allowNull: false },
    phone:      { type: DataTypes.STRING(20), allowNull: true },

    // ── NEW: profile completion flag ──
    // true  → user has a chosen username and full access (default for email/password)
    // false → new OAuth user, must pick a username before accessing the app
    profile_complete: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true   // existing email/password users auto-backfill as true
    },

    summary:          { type: DataTypes.TEXT },
    dp_url:           { type: DataTypes.STRING(500), defaultValue: process.env.DEFAULT_DP },
    dp_cloudinary_id: { type: DataTypes.STRING(200) },
    dp_privacy:       { type: DataTypes.ENUM('PUBLIC', 'CONNECTIONS', 'PRIVATE'), defaultValue: 'PRIVATE' },
    background_url:   { type: DataTypes.STRING(500), defaultValue: process.env.DEFAULT_COVER },
    location:         { type: DataTypes.STRING(100) },
    industry:         { type: DataTypes.STRING(100) },
    website_url:      { type: DataTypes.STRING(500) },

    account_type:           { type: DataTypes.ENUM('student', 'business'), defaultValue: 'student' },
    is_open_to_work:        { type: DataTypes.BOOLEAN, defaultValue: false },
    open_to_work_roles:     { type: DataTypes.JSON, defaultValue: [] },
    open_to_work_locations: { type: DataTypes.JSON, defaultValue: [] },
    created_at:             { type: DataTypes.DATE, defaultValue: DataTypes.NOW }

}, {
    tableName: 'Users',
    timestamps: false,
    id: false   // Keep this — user_id is still the PK, not 'id'
})

module.exports = User