const express = require('express')
const router = express.Router()
const authMiddleware = require('../middleware/authMiddleware')
const { sendMessage, getConversation, getThreads, markRead, getUnreadCount } = require('../controllers/messageController')

router.get('/threads', authMiddleware, getThreads)
router.get('/unread-count', authMiddleware, getUnreadCount)
router.get('/conversation/:peerId', authMiddleware, getConversation)
router.post('/send', authMiddleware, sendMessage)
router.post('/read/:peerId', authMiddleware, markRead)

module.exports = router
