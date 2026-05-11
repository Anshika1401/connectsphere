const { DataTypes } = require('sequelize')
require('dotenv').config()
const db = require('../config/db')

const User = db.define('User', {
    user_id: { type: DataTypes.STRING(50), primaryKey: true},
    password_hash:   { type: DataTypes.STRING(255), allowNull: false },

    full_name: { type: DataTypes.STRING(50), allowNull: false },
    dob:        { type: DataTypes.DATEONLY },
    email:      { type: DataTypes.STRING(100), unique: true, allowNull: false},
    phone:      { type: DataTypes.STRING(10), allowNull: true },

    summary:         { type: DataTypes.TEXT },
    dp_url:          { type: DataTypes.STRING(500), defaultValue:process.env.DEFAULT_DP },
    dp_cloudinary_id:{ type: DataTypes.STRING(200) },
    dp_privacy:      { type: DataTypes.ENUM('PUBLIC', 'CONNECTIONS', 'PRIVATE'), defaultValue: 'PRIVATE' },
    background_url:  { type: DataTypes.STRING(500), defaultValue:process.env.DEFAULT_COVER },
    location:        { type: DataTypes.STRING(100) },
    industry:        { type: DataTypes.STRING(100) },
    website_url:     { type: DataTypes.STRING(500) },

    // open to work functionality
    is_open_to_work:          { type: DataTypes.BOOLEAN, defaultValue: false },
    open_to_work_roles:       { type: DataTypes.JSON, defaultValue: [] },
    open_to_work_locations:   { type: DataTypes.JSON, defaultValue: [] },
    created_at:      { type: DataTypes.DATE, defaultValue: DataTypes.NOW }

}, {
    tableName: 'Users',
    timestamps: false,
    id: false  // Disable default id field since we're using user_id as primary key
})

module.exports = User