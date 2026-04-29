const express = require('express')
const router = express.Router()
const authMiddleware = require('../middleware/authMiddleware')
const { getFeedPosts } = require('../controllers/feedController')

// All feed routes require authentication
router.use(authMiddleware)

// Get feed with priority-tier algorithm
router.get('/', getFeedPosts)

module.exports = router
