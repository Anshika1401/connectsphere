require('dotenv').config()
const db = require('../config/db')

/**
 * Reset MySQL Database - Drops all tables to allow fresh recreation
 * Use this when you have conflicting table structures
 */
async function resetDatabase() {
    try {
        console.log('🔄 Resetting MySQL Database...')
        
        // Disable foreign key checks temporarily
        await db.query('SET FOREIGN_KEY_CHECKS=0')
        
        // Get all tables in the database
        const tables = await db.query(`
            SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES 
            WHERE TABLE_SCHEMA = ?
        `, { replacements: [process.env.DB_NAME] })
        
        // Drop each table
        for (const table of tables[0]) {
            const tableName = table.TABLE_NAME
            try {
                await db.query(`DROP TABLE IF EXISTS \`${tableName}\``)
                console.log(`✅ Dropped table: ${tableName}`)
            } catch (err) {
                console.warn(`⚠️  Failed to drop ${tableName}:`, err.message)
            }
        }
        
        // Re-enable foreign key checks
        await db.query('SET FOREIGN_KEY_CHECKS=1')
        
        console.log('\n✨ Database reset complete. Tables will be recreated on server start.')
        console.log('📝 Next: npm start (or npm run dev)')
        
    } catch (error) {
        console.error('❌ Error resetting database:', error.message)
        process.exit(1)
    } finally {
        await db.close()
        process.exit(0)
    }
}

resetDatabase()
