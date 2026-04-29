const express = require('express')
const router = express.Router()

const authMiddleware = require('../middleware/authMiddleware')
const userRelationshipController = require('../controllers/userRelationshipController')

router.post('/follow', authMiddleware, userRelationshipController.followUser)
router.delete('/unfollow', authMiddleware, userRelationshipController.unfollowUser)

module.exports = router
