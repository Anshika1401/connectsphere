const { DataTypes } = require('sequelize')
const db = require('../config/db')

const Admin = db.define('Admin', {
    admin_id:      { type: DataTypes.STRING(50), primaryKey: true },
    password_hash: { type: DataTypes.STRING(255), allowNull: false },
    created_at:    { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
    tableName: 'admins',
    timestamps: false
})

module.exports = Admin