const db = require('./config/db');

(async () => {
    try {
        const res = await db.query('SHOW INDEX FROM Users;');
        const indexes = res[0].map(r => r.Key_name);
        for (let idx of indexes) {
            if (idx !== 'PRIMARY' && (idx.startsWith('email') || idx.startsWith('phone'))) {
                try {
                    await db.query(`ALTER TABLE Users DROP INDEX ${idx}`);
                    console.log(`Dropped index ${idx}`);
                } catch(e) {}
            }
        }
        console.log('Cleanup complete.');
        process.exit(0);
    } catch(e) {
        console.error(e);
        process.exit(1);
    }
})();
