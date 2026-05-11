require('dotenv').config()
const db = require('../config/db')

async function run() {
    await db.authenticate()
    const tables = ['user_skills', 'applications', 'company_admin']
    for (const t of tables) {
        const [rows] = await db.query(`DESCRIBE \`${t}\``)
        console.log(`\n=== ${t} ===`)
        console.log(JSON.stringify(rows, null, 2))
    }
    await db.close()
}
run().catch(e => { console.error(e.message); process.exit(1) })
