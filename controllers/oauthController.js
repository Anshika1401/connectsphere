const jwt = require('jsonwebtoken')
const { Op } = require('sequelize')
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

        const token = jwt.sign(
            tokenPayload,
            process.env.JWT_SECRET || 'your-secret-key',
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
// Body:    { username: string }
//
// Finalizes a new OAuth user's profile by assigning their chosen username.
// Uses internal_id (from JWT) to locate the user — safe even though user_id
// (the PK) is about to be changed.
// ─────────────────────────────────────────────────────────────────────────────
const completeProfile = async (req, res) => {
    try {
        const { username }   = req.body
        const { internal_id } = req.user   // decoded by authMiddleware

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

        // ── Load user by internal_id (stable — does not change when user_id does) ──
        const user = await User.findOne({ where: { internal_id } })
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

        // ── Finalize: update user_id (the PK) and mark profile complete ──
        // Safe because brand-new OAuth users have zero rows in child tables
        // (no posts, no connections, no education, etc.) so no FK violation occurs.
        await user.update({
            user_id:          trimmed,
            profile_complete: true
        })

        // ── Issue a full JWT with the real username ──
        const token = jwt.sign(
            {
                user_id:          trimmed,
                internal_id:      user.internal_id,
                email:            user.email,
                profile_complete: true
            },
            process.env.JWT_SECRET || 'your-secret-key',
            { expiresIn: '7d' }
        )

        return res.status(200).json({
            message: 'Profile completed successfully',
            user: {
                user_id:     trimmed,
                internal_id: user.internal_id,
                full_name:   user.full_name,
                email:       user.email,
                dp_url:      user.dp_url
            },
            token
        })

    } catch (err) {
        // Catch Sequelize unique constraint as a double-safety net
        if (err.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({
                error: 'This username is already taken. Please choose another.'
            })
        }
        console.error('Complete profile error:', err)
        return res.status(500).json({ error: 'Failed to complete profile' })
    }
}

module.exports = { oauthCallback, completeProfile }
