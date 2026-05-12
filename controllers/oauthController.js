const jwt = require('jsonwebtoken')
const bcrypt = require('bcryptjs')
const { Op, QueryTypes } = require('sequelize')
const db = require('../config/db')
const { firebaseAuth }       = require('../config/firebase')
const { findOrCreateIdentity } = require('../services/federationService')
const User = require('../models/User')

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/oauth/callback
// Body: { idToken: string }
//
// Frontend sends the Firebase ID token after Google/GitHub sign-in.
// We verify it, run identity federation, and return a ConnectSphere JWT.
// ─────────────────────────────────────────────────────────────────────────────
const oauthCallback = async (req, res) => {
    try {
        const { idToken } = req.body

        if (!idToken || typeof idToken !== 'string') {
            return res.status(400).json({ error: 'idToken is required' })
        }

        // 1. Verify the Firebase ID token using the Admin SDK
        let firebasePayload
        try {
            firebasePayload = await firebaseAuth.verifyIdToken(idToken)
        } catch (verifyErr) {
            console.error('Firebase token verification failed:', verifyErr.message)
            return res.status(401).json({ error: 'Invalid or expired Firebase token' })
        }

        // 2. Federation: find / merge / create
        const { user } = await findOrCreateIdentity(firebasePayload)

        // 3. Build JWT payload
        //    - user_id  : the current PK value (temp firebase_uid OR real username)
        //    - internal_id : stable integer — used by completeProfile to find the user
        //    - profile_complete : frontend uses this to decide where to redirect
        const tokenPayload = {
            user_id:          user.user_id,
            internal_id:      user.internal_id,
            email:            user.email,
            profile_complete: user.profile_complete
        }

        if (!process.env.JWT_SECRET) {
            throw new Error('JWT_SECRET environment variable is not set')
        }

        const token = jwt.sign(
            tokenPayload,
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        )

        return res.status(200).json({
            message:          user.profile_complete ? 'Login successful' : 'Profile completion required',
            profile_complete: user.profile_complete,
            user: {
                user_id:          user.user_id,
                internal_id:      user.internal_id,
                full_name:        user.full_name,
                email:            user.email,
                dp_url:           user.dp_url,
                profile_complete: user.profile_complete
            },
            token
        })

    } catch (err) {
        console.error('OAuth callback error:', err)
        return res.status(500).json({ error: 'OAuth authentication failed' })
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/complete-profile
// Headers: Authorization: Bearer <incomplete_jwt>
// Body:    { username: string, password: string, phone: string }
//
// Finalizes a new OAuth user's profile by assigning their chosen username,
// creating a password for hybrid authentication, and storing phone number.
// Uses internal_id (from JWT) to locate the user — safe even though user_id
// (the PK) is about to be changed.
// ─────────────────────────────────────────────────────────────────────────────
const completeProfile = async (req, res) => {
    try {
        const { username, password, phone } = req.body
        const { internal_id } = req.user   // decoded by authMiddleware

        console.log('[completeProfile] Request received - internal_id:', internal_id, 'username:', username)

        // ── Validate username ──
        if (!username || typeof username !== 'string') {
            return res.status(400).json({ error: 'Username is required' })
        }

        const trimmed = username.trim()

        if (trimmed.length < 3 || trimmed.length > 30) {
            return res.status(400).json({ error: 'Username must be between 3 and 30 characters' })
        }
        if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) {
            return res.status(400).json({
                error: 'Username can only contain letters, numbers, underscores and hyphens'
            })
        }

        // ── Validate password ──
        if (!password || typeof password !== 'string') {
            return res.status(400).json({ error: 'Password is required' })
        }

        const passwordTrimmed = password.trim()

        if (passwordTrimmed.length < 8) {
            return res.status(400).json({ error: 'Password must be at least 8 characters' })
        }
        if (!/[A-Z]/.test(passwordTrimmed)) {
            return res.status(400).json({
                error: 'Password must contain at least one uppercase letter'
            })
        }
        if (!/[a-z]/.test(passwordTrimmed)) {
            return res.status(400).json({
                error: 'Password must contain at least one lowercase letter'
            })
        }
        if (!/[0-9]/.test(passwordTrimmed)) {
            return res.status(400).json({
                error: 'Password must contain at least one number'
            })
        }
        if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(passwordTrimmed)) {
            return res.status(400).json({
                error: 'Password must contain at least one special character (!@#$%^&* etc)'
            })
        }

        // ── Validate phone ──
        if (!phone || typeof phone !== 'string') {
            return res.status(400).json({ error: 'Phone number is required' })
        }

        const phoneTrimmed = phone.trim()
        const phoneDigits = phoneTrimmed.replace(/\D/g, '')

        if (phoneDigits.length < 10) {
            return res.status(400).json({ error: 'Phone number must be at least 10 digits' })
        }
        if (phoneDigits.length > 15) {
            return res.status(400).json({ error: 'Phone number must be 15 digits or fewer' })
        }

        // ── Load user by internal_id (stable — does not change when user_id does) ──
        const user = await User.findOne({ where: { internal_id } })
        console.log('[completeProfile] User lookup - found:', !!user, 'user_id:', user?.user_id)

        if (!user) {
            return res.status(404).json({ error: 'User not found' })
        }

        // ── Guard: profile already complete ──
        if (user.profile_complete) {
            return res.status(400).json({ error: 'Profile is already complete' })
        }

        // ── Check username uniqueness ──
        // DB-level validation: exclude the current user's own temp user_id
        const taken = await User.findOne({
            where: {
                user_id:     trimmed,
                internal_id: { [Op.ne]: internal_id }
            }
        })
        if (taken) {
            return res.status(409).json({
                error: 'This username is already taken. Please choose another.'
            })
        }

        // ── Hash password for secure storage ──
        // Use raw password (NOT trimmed) for hashing; trimming a password before hashing
        // silently changes the password, which is a security anti-pattern. Use trimmed version
        // only for validation.
        const salt = await bcrypt.genSalt(10)
        const hashedPassword = await bcrypt.hash(password, salt)

        // ── Finalize: update user_id (the PK), mark profile complete, store password and phone ──
        // Use raw SQL because Sequelize doesn't handle primary key updates well
        // We need to use a transaction to ensure data consistency
        const transaction = await db.transaction()
        try {
            // Use raw SQL to update the primary key directly
            console.log('[completeProfile] Starting update transaction - old user_id:', user.user_id, 'new user_id:', trimmed)

            // Add pessimistic row-level lock to prevent concurrent double-submit attacks
            await db.query(
                'SELECT * FROM Users WHERE internal_id = ? FOR UPDATE',
                {
                    replacements: [internal_id],
                    type: QueryTypes.SELECT,
                    transaction
                }
            )

            // Use positional placeholders (?) instead of named replacements to avoid binding ambiguity
            // Named replacements in mysql2 can have ordering issues in some driver versions
            await db.query(
                'UPDATE Users SET user_id = ?, profile_complete = true, password_hash = ?, phone = ? WHERE internal_id = ?',
                {
                    replacements: [trimmed, hashedPassword, phoneTrimmed, internal_id],
                    type: QueryTypes.UPDATE,
                    transaction
                }
            )

            await transaction.commit()

            console.log('[completeProfile] Update successful - new user_id:', trimmed)

            // Reload the user with the new username to confirm the update
            const updatedUser = await User.findOne({
                where: { user_id: trimmed }
            })

            if (!updatedUser) {
                console.error('[completeProfile] ERROR: User not found after update! internal_id:', internal_id)
                return res.status(500).json({ error: 'Profile update verification failed' })
            }

            console.log('[completeProfile] User reloaded - user_id:', updatedUser.user_id, 'phone:', updatedUser.phone)

            // ── Issue a full JWT with the real username ──
            if (!process.env.JWT_SECRET) {
                throw new Error('JWT_SECRET environment variable is not set')
            }

            const token = jwt.sign(
                {
                    user_id:          updatedUser.user_id,
                    internal_id:      updatedUser.internal_id,
                    email:            updatedUser.email,
                    profile_complete: true
                },
                process.env.JWT_SECRET,
                { expiresIn: '7d' }
            )

            return res.status(200).json({
                message: 'Profile completed successfully',
                user: {
                    user_id:     updatedUser.user_id,
                    internal_id: updatedUser.internal_id,
                    full_name:   updatedUser.full_name,
                    email:       updatedUser.email,
                    phone:       updatedUser.phone,
                    dp_url:      updatedUser.dp_url
                },
                token
            })

        } catch (updateErr) {
            await transaction.rollback()
            console.error('[completeProfile] Transaction error:', updateErr.message, updateErr)
            throw updateErr
        }

    } catch (err) {
        // Catch Sequelize unique constraint as a double-safety net
        if (err.name === 'SequelizeUniqueConstraintError') {
            console.error('[completeProfile] Unique constraint error:', err.message)
            return res.status(409).json({
                error: 'This username is already taken. Please choose another.'
            })
        }
        console.error('[completeProfile] Error:', err.message, err)
        return res.status(500).json({ error: 'Failed to complete profile' })
    }
}

module.exports = { oauthCallback, completeProfile }
