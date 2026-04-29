const { DataTypes } = require('sequelize')
const db = require('../config/db')

const Skill = db.define('Skill', {
    skill_id:   { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name:       { type: DataTypes.STRING(30), allowNull: false, unique: true },
    category:   { type: DataTypes.STRING(60), allowNull: false, defaultValue: 'general' },
    category_id: { type: DataTypes.UUID, allowNull: true }
}, {
    tableName: 'skills',
    timestamps: false
})

module.exports = Skill