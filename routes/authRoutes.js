const express = require('express')
const router = express.Router()
const {
	register,
	login,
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
const authMiddleware = require('../middleware/authMiddleware')

router.post('/register', register)
router.post('/login', login)
router.post('/forgot-password', forgotPassword)
router.post('/verify-reset-otp', verifyResetOtp)
router.post('/reset-password', resetPassword)
router.post('/verify-otp', verifyOtp)
router.post('/regenerate-otp', regenerateOtp)
router.get('/profile', authMiddleware, getMyProfile)
router.put('/profile', authMiddleware, updateMyProfile)

// User profile endpoints - public GET, authenticated PUT
router.get('/user/:userId', getUserProfile)
router.put('/user/:userId', authMiddleware, updateUserProfile)
router.get('/user/:userId/skills', authMiddleware, getUserSkills)
router.put('/user/:userId/skills', authMiddleware, updateUserSkills)

module.exports = router
