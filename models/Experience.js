const { DataTypes } = require('sequelize')
const db = require('../config/db')

const Experience = db.define('Experience', {
    id:              { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id:         { type: DataTypes.STRING(50), allowNull: false },
    title:           { type: DataTypes.STRING(200), allowNull: false },
    employment_type: { type: DataTypes.ENUM('Full-time','Part-time','Self-employed','Freelance','Contract','Internship','Apprenticeship','Seasonal') },
    company_name:    { type: DataTypes.STRING(200) },
    location:        { type: DataTypes.STRING(200) },
    location_type:   { type: DataTypes.ENUM('On-site','Hybrid','Remote') },
    is_current:      { type: DataTypes.BOOLEAN, defaultValue: false },
    start_date:      { type: DataTypes.DATEONLY },
    end_date:        { type: DataTypes.DATEONLY },
    industry:        { type: DataTypes.STRING(150) },
    description:     { type: DataTypes.TEXT },
    profile_headline:{ type: DataTypes.STRING(300) },
    skill_ids:       { type: DataTypes.JSON, defaultValue: [] },
    media_urls:      { type: DataTypes.JSON, defaultValue: [] }
}, {
    tableName: 'experiences',
    timestamps: false
})

module.exports = Experience
