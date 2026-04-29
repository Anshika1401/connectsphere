const fs = require('fs')
const path = require('path')
const { Sequelize } = require('sequelize')
require('dotenv').config()

const dialect = (process.env.DB_DIALECT || 'sqlite').toLowerCase()
const isLoggingEnabled = process.env.DB_LOGGING === 'true'

let db

if (dialect === 'mysql') {
    db = new Sequelize(
        process.env.DB_NAME,
        process.env.DB_USER_NAME || process.env.DB_USER,
        process.env.DB_USER_PASSWORD || process.env.DB_PASSWORD,
        {
            host: process.env.DB_HOST || 'localhost',
            port: process.env.DB_PORT || 3306,
            dialect: 'mysql',
            logging: isLoggingEnabled
        }
    )
} else {
    const sqliteStorage = process.env.SQLITE_STORAGE || path.join(__dirname, '..', 'data', 'dev.sqlite')
    fs.mkdirSync(path.dirname(sqliteStorage), { recursive: true })

    db = new Sequelize({
        dialect: 'sqlite',
        storage: sqliteStorage,
        logging: isLoggingEnabled
    })
}

module.exports = db