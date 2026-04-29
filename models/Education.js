const { DataTypes } = require('sequelize')
const db = require('../config/db')

const Education = db.define('Education', {
    id:           { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    user_id:      { type: DataTypes.STRING(50), allowNull: false },
    school:       { type: DataTypes.STRING(200), allowNull: false },
    degree:       { type: DataTypes.STRING(200) },
    field_of_study: { type: DataTypes.STRING(200) },
    start_date:   { type: DataTypes.DATEONLY },
    end_date:     { type: DataTypes.DATEONLY },
    grade:        { type: DataTypes.STRING(50) },
    description:  { type: DataTypes.TEXT },
    skill_ids:    { type: DataTypes.JSON, defaultValue: [] }
}, {
    tableName: 'educations',
    timestamps: false
})

module.exports = Education
