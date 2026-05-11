const { Sequelize } = require('sequelize')
const path = require('path')
const fs = require('fs')
require('dotenv').config()

const db = require('../config/db')

async function cleanupPhoneData() {
    try {
        console.log('🔍 Analyzing phone data...')

        // Get all users
        const users = await db.query(
            `SELECT user_id, phone FROM Users ORDER BY created_at ASC`,
            { type: Sequelize.QueryTypes.SELECT }
        )

        console.log(`📊 Total users: ${users.length}`)

        // Find duplicates and nulls
        const phoneMap = new Map()
        const duplicates = []
        const nullPhones = []

        users.forEach(user => {
            if (user.phone === null) {
                nullPhones.push(user.user_id)
            } else {
                if (phoneMap.has(user.phone)) {
                    duplicates.push({
                        user_id: user.user_id,
                        phone: user.phone,
                        originalUser: phoneMap.get(user.phone)
                    })
                } else {
                    phoneMap.set(user.phone, user.user_id)
                }
            }
        })

        console.log(`⚠️  Users with NULL phone: ${nullPhones.length}`)
        console.log(`⚠️  Duplicate phone numbers: ${duplicates.length}`)

        if (nullPhones.length > 0) {
            console.log('\n🧹 Removing rows with NULL phone...')
            await db.query(
                `DELETE FROM Users WHERE phone IS NULL`,
                { type: Sequelize.QueryTypes.RAW }
            )
            console.log(`✅ Deleted ${nullPhones.length} users with NULL phone`)
        }

        if (duplicates.length > 0) {
            console.log('\n🧹 Removing duplicate phone entries...')
            const idsToDelete = duplicates.map(d => `'${d.user_id}'`).join(',')
            await db.query(
                `DELETE FROM Users WHERE user_id IN (${idsToDelete})`,
                { type: Sequelize.QueryTypes.RAW }
            )
            console.log(`✅ Deleted ${duplicates.length} users with duplicate phones`)
        }

        console.log('\n✨ Phone data cleanup complete!')
        console.log('📌 You can now safely sync with unique phone constraint.')

        await db.close()
    } catch (error) {
        console.error('❌ Error during cleanup:', error)
        process.exit(1)
    }
}

cleanupPhoneData()
