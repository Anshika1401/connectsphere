const { DataTypes } = require('sequelize')
const db = require('../config/db')

const Application = db.define('Application', {
    application_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    job_id:     { type: DataTypes.UUID, allowNull: false },
    user_id:    { type: DataTypes.STRING(50), allowNull: false },

    status:     { type: DataTypes.ENUM('Pending', 'Applied', 'Rejected', 'Selected'), defaultValue: 'Pending' },
    resume_url: { type: DataTypes.STRING(500) },
    applied_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
    indexes: [{
        unique: true,
        fields: ['job_id', 'user_id']
    }],
    tableName: 'applications',
    timestamps: false
})

module.exports = Application