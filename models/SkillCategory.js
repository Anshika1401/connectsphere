const { DataTypes } = require('sequelize')
const db = require('../config/db')

const SkillCategory = db.define('SkillCategory', {
    category_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING(60), allowNull: false, unique: true }
}, {
    tableName: 'skill_categories',
    timestamps: false
})

module.exports = SkillCategory
