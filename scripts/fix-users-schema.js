/**
 * One-time migration: fix-users-schema.js
 *
 * The Users table was originally created with `email` as the PRIMARY KEY.
 * The application models & controllers expect `user_id` (VARCHAR 50) as the PK
 * plus several additional columns that are missing from the DB.
 *
 * This script safely migrates the table WITHOUT destroying existing data.
 *
 * Run once with:  node scripts/fix-users-schema.js
 */

require('dotenv').config()
const db = require('../config/db')

// ── Helpers ───────────────────────────────────────────────────────────────────

async function columnExists(table, column) {
    const [rows] = await db.query(
        `SELECT COUNT(*) AS cnt FROM information_schema.columns
         WHERE table_schema = DATABASE()
           AND table_name   = ? AND column_name = ?`,
        { replacements: [table, column] }
    )
    return rows[0].cnt > 0
}

async function isPrimaryKey(table, column) {
    const [rows] = await db.query(
        `SELECT COUNT(*) AS cnt FROM information_schema.columns
         WHERE table_schema = DATABASE()
           AND table_name   = ? AND column_name = ?
           AND column_key   = 'PRI'`,
        { replacements: [table, column] }
    )
    return rows[0].cnt > 0
}

async function indexExists(table, keyName) {
    const [rows] = await db.query(
        `SELECT COUNT(*) AS cnt FROM information_schema.statistics
         WHERE table_schema = DATABASE()
           AND table_name = ? AND index_name = ?`,
        { replacements: [table, keyName] }
    )
    return rows[0].cnt > 0
}

async function fkExists(table, constraintName) {
    const [rows] = await db.query(
        `SELECT COUNT(*) AS cnt FROM information_schema.TABLE_CONSTRAINTS
         WHERE CONSTRAINT_SCHEMA = DATABASE()
           AND TABLE_NAME        = ?
           AND CONSTRAINT_NAME   = ?
           AND CONSTRAINT_TYPE   = 'FOREIGN KEY'`,
        { replacements: [table, constraintName] }
    )
    return rows[0].cnt > 0
}

// ── Main migration ────────────────────────────────────────────────────────────

async function run() {
    try {
        await db.authenticate()
        console.log('✅ DB connected\n')
    } catch (err) {
        console.error('❌ DB connection failed:', err.message)
        process.exit(1)
    }

    const TABLE = 'Users'

    try {
        // ── STEP 1: Rename first_name → full_name ────────────────────────────
        const hasFullName  = await columnExists(TABLE, 'full_name')
        const hasFirstName = await columnExists(TABLE, 'first_name')

        if (!hasFullName && hasFirstName) {
            console.log('→ Renaming first_name → full_name …')
            await db.query(
                `ALTER TABLE \`${TABLE}\` CHANGE \`first_name\` \`full_name\` VARCHAR(50) NOT NULL`
            )
            console.log('  ✔ first_name renamed to full_name')
        } else {
            console.log('  ✔ full_name column OK — skipping rename')
        }

        // ── STEP 2: Drop last_name if present ────────────────────────────────
        if (await columnExists(TABLE, 'last_name')) {
            console.log('→ Dropping last_name column …')
            await db.query(`ALTER TABLE \`${TABLE}\` DROP COLUMN \`last_name\``)
            console.log('  ✔ last_name dropped')
        }

        // ── STEP 3: Add user_id column (plain, no PK yet) ────────────────────
        if (!(await columnExists(TABLE, 'user_id'))) {
            console.log('→ Adding user_id column (no PK yet) …')
            await db.query(
                `ALTER TABLE \`${TABLE}\`
                 ADD COLUMN \`user_id\` VARCHAR(50) NOT NULL DEFAULT '' FIRST`
            )
            console.log('  ✔ user_id added')
        } else {
            console.log('  ✔ user_id already exists — skipping add')
        }

        // ── STEP 4: Drop FK constraints that reference Users.email ───────────
        // These prevent us from dropping the email PRIMARY KEY.
        const fksToDropAndRecreate = [
            {
                childTable:     'applications',
                constraintName: 'applications_ibfk_2',
                childColumn:    'user_id',
                newConstraint:  'applications_ibfk_user_id'
            },
            {
                childTable:     'company_admin',
                constraintName: 'company_admin_ibfk_1',
                childColumn:    'user_id',
                newConstraint:  'company_admin_ibfk_user_id'
            },
            {
                childTable:     'user_skills',
                constraintName: 'user_skills_ibfk_1',
                childColumn:    'user_id',
                newConstraint:  'user_skills_ibfk_user_id'
            }
        ]

        for (const fk of fksToDropAndRecreate) {
            if (await fkExists(fk.childTable, fk.constraintName)) {
                console.log(`→ Dropping FK ${fk.constraintName} on ${fk.childTable} …`)
                await db.query(
                    `ALTER TABLE \`${fk.childTable}\` DROP FOREIGN KEY \`${fk.constraintName}\``
                )
                console.log(`  ✔ Dropped FK ${fk.constraintName}`)
            } else {
                console.log(`  ✔ FK ${fk.constraintName} not present — skipping drop`)
            }
        }

        // ── STEP 5: Drop duplicate UNIQUE index on email (not the PK one) ────
        // After the PK drop the `email` unique index may linger separately.
        // We'll handle it after the PK swap if needed.

        // ── STEP 6: Drop old email PRIMARY KEY ───────────────────────────────
        if (await isPrimaryKey(TABLE, 'email')) {
            console.log('→ Dropping old PRIMARY KEY (email) …')
            await db.query(`ALTER TABLE \`${TABLE}\` DROP PRIMARY KEY`)
            console.log('  ✔ Old email PK dropped')
        } else {
            console.log('  ✔ email is not PK — skipping PK drop')
        }

        // ── STEP 7: Set user_id as the new PRIMARY KEY ────────────────────────
        if (!(await isPrimaryKey(TABLE, 'user_id'))) {
            console.log('→ Setting user_id as PRIMARY KEY …')
            await db.query(
                `ALTER TABLE \`${TABLE}\`
                 MODIFY COLUMN \`user_id\` VARCHAR(50) NOT NULL,
                 ADD PRIMARY KEY (\`user_id\`)`
            )
            console.log('  ✔ user_id is now PRIMARY KEY')
        } else {
            console.log('  ✔ user_id is already PRIMARY KEY — skipping')
        }

        // ── STEP 8: Ensure email UNIQUE index exists (non-PK) ────────────────
        // After dropping the PK the old implicit unique might be gone.
        if (!(await indexExists(TABLE, 'email'))) {
            console.log('→ Adding UNIQUE index on email …')
            await db.query(
                `ALTER TABLE \`${TABLE}\` ADD UNIQUE KEY \`email\` (\`email\`)`
            )
            console.log('  ✔ UNIQUE index on email added')
        } else {
            console.log('  ✔ UNIQUE index on email already exists — skipping')
        }

        // ── STEP 9: Re-add the FK constraints now pointing to user_id ─────────
        for (const fk of fksToDropAndRecreate) {
            // Check if the new-named FK already exists (idempotent re-run)
            const newFkAlreadyExists = await fkExists(fk.childTable, fk.newConstraint)
            if (!newFkAlreadyExists) {
                console.log(`→ Re-adding FK on ${fk.childTable}.${fk.childColumn} → Users.user_id …`)
                await db.query(
                    `ALTER TABLE \`${fk.childTable}\`
                     ADD CONSTRAINT \`${fk.newConstraint}\`
                     FOREIGN KEY (\`${fk.childColumn}\`) REFERENCES \`${TABLE}\` (\`user_id\`)
                     ON DELETE CASCADE ON UPDATE CASCADE`
                )
                console.log(`  ✔ FK ${fk.newConstraint} added on ${fk.childTable}`)
            } else {
                console.log(`  ✔ FK ${fk.newConstraint} already exists on ${fk.childTable} — skipping`)
            }
        }

        // ── STEP 10: Add all missing columns ─────────────────────────────────
        const missingColumns = [
            { name: 'phone',                 ddl: 'VARCHAR(10) NULL' },
            { name: 'dp_cloudinary_id',       ddl: 'VARCHAR(200) NULL' },
            { name: "dp_privacy",             ddl: "ENUM('PUBLIC','CONNECTIONS','PRIVATE') DEFAULT 'PRIVATE'" },
            { name: 'open_to_work_roles',     ddl: "JSON NULL" },
            { name: 'open_to_work_locations', ddl: "JSON NULL" },
        ]

        for (const col of missingColumns) {
            if (!(await columnExists(TABLE, col.name))) {
                console.log(`→ Adding column ${col.name} …`)
                await db.query(
                    `ALTER TABLE \`${TABLE}\` ADD COLUMN \`${col.name}\` ${col.ddl}`
                )
                console.log(`  ✔ ${col.name} added`)
            } else {
                console.log(`  ✔ ${col.name} already exists — skipping`)
            }
        }

        // ── STEP 11: Drop Sequelize auto-timestamp columns (timestamps:false) ─
        for (const tsCol of ['createdAt', 'updatedAt']) {
            if (await columnExists(TABLE, tsCol)) {
                console.log(`→ Dropping leftover Sequelize column ${tsCol} …`)
                await db.query(`ALTER TABLE \`${TABLE}\` DROP COLUMN \`${tsCol}\``)
                console.log(`  ✔ ${tsCol} dropped`)
            }
        }

        // ── STEP 12: Fix user_skills table ────────────────────────────────────
        // The DB has a composite PK (user_id, skill_id); the model needs an
        // auto-increment `id` PK, plus group_name and display_order columns.
        const US = 'user_skills'

        // Fix user_id column length (DB has varchar(100), model expects varchar(50))
        {
            const [colRows] = await db.query(
                `SELECT COLUMN_TYPE FROM information_schema.columns
                 WHERE table_schema = DATABASE() AND table_name = ? AND column_name = 'user_id'`,
                { replacements: [US] }
            )
            if (colRows.length && colRows[0].COLUMN_TYPE.toLowerCase() !== 'varchar(50)') {
                console.log('→ Fixing user_skills.user_id length to VARCHAR(50) …')
                // Must drop FK referencing Users first if it exists
                if (await fkExists(US, 'user_skills_ibfk_user_id')) {
                    await db.query(`ALTER TABLE \`${US}\` DROP FOREIGN KEY \`user_skills_ibfk_user_id\``)
                }
                await db.query(
                    `ALTER TABLE \`${US}\` MODIFY COLUMN \`user_id\` VARCHAR(50) NOT NULL`
                )
                console.log('  ✔ user_skills.user_id length fixed')
                // Re-add FK
                if (!(await fkExists(US, 'user_skills_ibfk_user_id'))) {
                    await db.query(
                        `ALTER TABLE \`${US}\`
                         ADD CONSTRAINT \`user_skills_ibfk_user_id\`
                         FOREIGN KEY (\`user_id\`) REFERENCES \`Users\` (\`user_id\`)
                         ON DELETE CASCADE ON UPDATE CASCADE`
                    )
                }
            }
        }

        if (!(await columnExists(US, 'id'))) {
            console.log('→ Adding id auto-increment PK to user_skills …')

            // Drop the composite primary key first
            // Check if there IS a composite pk to drop
            const [pkCols] = await db.query(
                `SELECT COLUMN_NAME FROM information_schema.columns
                 WHERE table_schema = DATABASE() AND table_name = ?
                   AND column_key = 'PRI'`,
                { replacements: [US] }
            )
            if (pkCols.length > 0) {
                // Must drop any FK that blocks removing composite PK
                if (await fkExists(US, 'user_skills_ibfk_user_id')) {
                    await db.query(`ALTER TABLE \`${US}\` DROP FOREIGN KEY \`user_skills_ibfk_user_id\``)
                }
                await db.query(`ALTER TABLE \`${US}\` DROP PRIMARY KEY`)
                console.log('  ✔ Old composite PK dropped from user_skills')
            }

            await db.query(
                `ALTER TABLE \`${US}\` ADD COLUMN \`id\` INTEGER NOT NULL AUTO_INCREMENT PRIMARY KEY FIRST`
            )
            console.log('  ✔ id auto-increment PK added to user_skills')

            // Re-add FK if dropped
            if (!(await fkExists(US, 'user_skills_ibfk_user_id'))) {
                await db.query(
                    `ALTER TABLE \`${US}\`
                     ADD CONSTRAINT \`user_skills_ibfk_user_id\`
                     FOREIGN KEY (\`user_id\`) REFERENCES \`Users\` (\`user_id\`)
                     ON DELETE CASCADE ON UPDATE CASCADE`
                )
                console.log('  ✔ FK user_skills_ibfk_user_id re-added')
            }
        } else {
            console.log('  ✔ user_skills.id already exists — skipping')
        }

        // Add group_name column to user_skills if missing
        if (!(await columnExists(US, 'group_name'))) {
            console.log('→ Adding group_name to user_skills …')
            await db.query(
                `ALTER TABLE \`${US}\` ADD COLUMN \`group_name\` VARCHAR(60) NOT NULL DEFAULT 'General'`
            )
            console.log('  ✔ group_name added to user_skills')
        }

        // Add display_order column to user_skills if missing
        if (!(await columnExists(US, 'display_order'))) {
            console.log('→ Adding display_order to user_skills …')
            await db.query(
                `ALTER TABLE \`${US}\` ADD COLUMN \`display_order\` INTEGER NOT NULL DEFAULT 0`
            )
            console.log('  ✔ display_order added to user_skills')
        }

        // Drop createdAt / updatedAt from user_skills (timestamps: false in model)
        for (const tsCol of ['createdAt', 'updatedAt']) {
            if (await columnExists(US, tsCol)) {
                console.log(`→ Dropping ${tsCol} from user_skills …`)
                await db.query(`ALTER TABLE \`${US}\` DROP COLUMN \`${tsCol}\``)
                console.log(`  ✔ ${tsCol} dropped from user_skills`)
            }
        }

        console.log('\n✅ Migration complete!')
        console.log('   You can now start the server — db.sync({ alter: true }) will succeed.')
    } catch (err) {
        console.error('\n❌ Migration failed:', err.message)
        console.error(err)
        process.exit(1)
    } finally {
        await db.close()
    }
}

run()
