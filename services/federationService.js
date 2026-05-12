const db   = require('../config/db')
const User = require('../models/User')
const UserIdentity = require('../models/UserIdentity')
const { Op } = require('sequelize')

/**
 * findOrCreateIdentity
 *
 * Called on every OAuth callback. Handles three cases:
 *
 *  Case 1 — Returning OAuth user:
 *    UserIdentity row already exists → load linked User → return it.
 *
 *  Case 2 — Email already registered (account merge):
 *    No UserIdentity row, but email matches an existing User →
 *    create a new UserIdentity linking this provider to that User → return it.
 *
 *  Case 3 — Brand-new user:
 *    No UserIdentity row, no email match →
 *    create a new User (temp user_id = firebase_uid, profile_complete = false) +
 *    new UserIdentity row → return the new User.
 *
 * @param {Object} firebasePayload  Decoded Firebase ID token from Admin SDK
 * @returns {{ user: User, isNewUser: boolean }}
 */
async function findOrCreateIdentity(firebasePayload) {
    const {
        uid:     firebase_uid,
        email,
        name:    display_name,
        picture: avatar_url
    } = firebasePayload

    // Firebase stores the provider as e.g. 'google.com' or 'github.com'
    const provider = firebasePayload.firebase?.sign_in_provider || 'google.com'

    // ── CASE 1: Returning OAuth user ─────────────────────────────────────────
    const existingIdentity = await UserIdentity.findOne({
        where: { firebase_uid, provider },
        include: [{
            model:      User,
            as:         'user',
            // Use the non-PK join via internal_id (set up in Associations.js)
        }]
    })

    if (existingIdentity && existingIdentity.user) {
        // Refresh display name / avatar in case the user changed them on the provider
        await existingIdentity.update({
            display_name,
            avatar_url,
            provider_email: email || existingIdentity.provider_email
        })
        return { user: existingIdentity.user, isNewUser: false }
    }

    // ── CASE 2: Email match — merge into existing account ────────────────────
    if (email) {
        const existingUser = await User.findOne({ where: { email } })

        if (existingUser) {
            // Link this OAuth provider to the existing account
            await UserIdentity.create({
                internal_user_id: existingUser.internal_id,
                firebase_uid,
                provider,
                provider_email:   email,
                display_name,
                avatar_url
            })

            // Backfill profile photo only if the user has the default one
            if (avatar_url && existingUser.dp_url === process.env.DEFAULT_DP) {
                await existingUser.update({ dp_url: avatar_url })
            }

            return { user: existingUser, isNewUser: false }
        }
    }

    // ── CASE 3: Brand-new OAuth user ─────────────────────────────────────────
    // user_id must be set (it is the PK, NOT NULL).
    // We use the firebase_uid as a temporary placeholder — it is always unique,
    // contains only letters/numbers (valid under the username regex), and is
    // replaced when the user picks their real username in /complete-profile.
    const transaction = await db.transaction()
    try {
        const newUser = await User.create({
            user_id:          firebase_uid,   // temporary — replaced at profile completion
            full_name:        display_name || 'ConnectSphere User',
            email:            email || null,
            password_hash:    null,           // OAuth users have no password
            profile_complete: false,          // blocks app access until username is chosen
            dp_url:           avatar_url || process.env.DEFAULT_DP
        }, { transaction })

        await UserIdentity.create({
            internal_user_id: newUser.internal_id,
            firebase_uid,
            provider,
            provider_email:   email,
            display_name,
            avatar_url
        }, { transaction })

        await transaction.commit()
        return { user: newUser, isNewUser: true }

    } catch (err) {
        await transaction.rollback()
        throw err
    }
}

module.exports = { findOrCreateIdentity }
