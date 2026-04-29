const { DataTypes } = require('sequelize')
const db = require('../config/db')

const Job = db.define('Job', {
    job_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    company_id: { type: DataTypes.STRING(50), allowNull: false },
    user_id: { type: DataTypes.STRING(50), allowNull: false },

    title:      { type: DataTypes.STRING(100), allowNull: false },
    summary:    { type: DataTypes.TEXT },
    salary:     { type: DataTypes.STRING(100) },
    industry:   { type: DataTypes.STRING(100) },
    location:   { type: DataTypes.STRING(100) },
    opened_at:  { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    open_till:  { type: DataTypes.DATE },

    jd_url:     { type: DataTypes.STRING(500) }
}, {
    hooks: {
        beforeCreate: (job) => {
            if (!job.open_till) {
                const date = new Date(job.opened_at || Date.now())
                date.setDate(date.getDate() + 7)
                job.open_till = date
            }
        }
    },
    tableName: 'jobs',
    timestamps: false
})

module.exports = Job