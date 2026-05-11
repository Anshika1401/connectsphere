const path = require('path')
const fs = require('fs')
require('dotenv').config()

const sqliteStorage = process.env.SQLITE_STORAGE || path.join(__dirname, '..', 'data', 'dev.sqlite')

try {
    if (fs.existsSync(sqliteStorage)) {
        fs.unlinkSync(sqliteStorage)
        console.log(`✅ Deleted database: ${sqliteStorage}`)
    } else {
        console.log(`ℹ️  Database file does not exist: ${sqliteStorage}`)
    }
    console.log('\n✨ Database reset complete. Run server to recreate with fresh schema.')
} catch (error) {
    console.error('❌ Error resetting database:', error.message)
    process.exit(1)
}
