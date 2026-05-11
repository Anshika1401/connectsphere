const { DataTypes } = require('sequelize')
require('dotenv').config()
const db = require('../config/db')

const Company = db.define('Company', {
    handle:{ type: DataTypes.STRING(50), primaryKey:true},

    full_name:   { type: DataTypes.STRING(100), allowNull: false },
    summary:     { type: DataTypes.STRING(500) },

    industry:    { type: DataTypes.STRING(100) },
    size:        { type: DataTypes.STRING(50) },

    website_url:     { type: DataTypes.STRING(500) },
    logo_url:    { type: DataTypes.STRING(500), defaultValue:process.env.DEFAULT_DP},
    background_url:  { type: DataTypes.STRING(500), defaultValue:process.env.DEFAULT_COVER },
    created_at:  { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
    tableName: 'companies',
    timestamps: false,
    id: false  // Disable default id field since we're using handle as primary key
})

module.exports = Company