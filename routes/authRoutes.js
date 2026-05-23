const express = require('express')
const router  = express.Router()

const {
    register,
    login,
    loginBusiness,
    getUserProfile,
    updateUserProfile,
    getMyProfile,
    updateMyProfile,
    getUserSkills,
    updateUserSkills,
    verifyOtp,
    regenerateOtp,
    forgotPassword,
    verifyResetOtp,
    resetPassword
} = require('../controllers/authController')

const { oauthCallback, completeProfile } = require('../controllers/oauthController')
const authMiddleware = require('../middleware/authMiddleware')
const profileGuard   = require('../middleware/profileGuard')

// ── Email / password routes (unchanged) ──────────────────────────────────────
router.post('/register',         register)
router.post('/login',            login)
router.post('/login/business',   loginBusiness)
router.post('/forgot-password',  forgotPassword)
router.post('/verify-reset-otp', verifyResetOtp)
router.post('/reset-password',   resetPassword)
router.post('/verify-otp',       verifyOtp)
router.post('/regenerate-otp',   regenerateOtp)

// ── NEW: OAuth routes ─────────────────────────────────────────────────────────
// oauthCallback — no auth required (unauthenticated entry point)
router.post('/oauth/callback',   oauthCallback)

// complete-profile — requires a valid JWT (even an incomplete one)
// profileGuard is deliberately NOT applied here — that's the whole point of this route
router.post('/complete-profile', authMiddleware, completeProfile)

// ── Profile routes — add profileGuard to block incomplete OAuth users ─────────
router.get('/profile',            authMiddleware, profileGuard, getMyProfile)
router.put('/profile',            authMiddleware, profileGuard, updateMyProfile)

router.get('/user/:userId',       getUserProfile)   // public — no auth needed
router.put('/user/:userId',       authMiddleware, profileGuard, updateUserProfile)
router.get('/user/:userId/skills',authMiddleware, profileGuard, getUserSkills)
router.put('/user/:userId/skills',authMiddleware, profileGuard, updateUserSkills)

module.exports = router
