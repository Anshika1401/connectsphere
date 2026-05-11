const { DataTypes } = require('sequelize')
const db = require('../config/db')

const OtpVerification = db.define('OtpVerification', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id: { type: DataTypes.STRING(50), allowNull: false },
    otp_code: { type: DataTypes.STRING(6), allowNull: false },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    failed_attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    is_used: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    regen_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    regen_window_start: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
    purpose: {
        type: DataTypes.ENUM('signup', 'password_reset'),
        allowNull: false,
        defaultValue: 'signup'
    },
    reset_token: {
        type: DataTypes.STRING(512),
        allowNull: true,
        defaultValue: null
    }
}, {
    tableName: 'otp_verifications',
    timestamps: false
})

module.exports = OtpVerification
