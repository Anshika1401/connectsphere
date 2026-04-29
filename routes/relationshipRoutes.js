const express = require('express')
const router = express.Router()

const authMiddleware = require('../middleware/authMiddleware')
const relationshipController = require('../controllers/relationshipController')

router.get('/users/search', authMiddleware, relationshipController.searchUsers)

router.get('/following', authMiddleware, relationshipController.getFollowing)
router.get('/following/:userId', authMiddleware, relationshipController.getFollowing)
router.get('/followers', authMiddleware, relationshipController.getFollowers)
router.get('/followers/:userId', authMiddleware, relationshipController.getFollowers)
router.get('/connections', authMiddleware, relationshipController.getConnections)
router.get('/connections/:userId', authMiddleware, relationshipController.getConnections)

router.get('/requests/received', authMiddleware, relationshipController.getPendingReceivedRequests)
router.get('/requests/sent', authMiddleware, relationshipController.getPendingSentRequests)

router.post('/follow/:followeeId', authMiddleware, relationshipController.followUser)
router.delete('/follow/:followeeId', authMiddleware, relationshipController.unfollowUser)
router.delete('/followers/:followerId', authMiddleware, relationshipController.removeFollower)

router.post('/connections/request/:recipientId', authMiddleware, relationshipController.sendConnectionRequest)
router.post('/connections/:requestId/accept', authMiddleware, relationshipController.acceptConnectionRequest)
router.post('/connections/:requestId/reject', authMiddleware, relationshipController.rejectConnectionRequest)
router.post('/connections/:requestId/ignore', authMiddleware, relationshipController.ignoreConnectionRequest)
router.delete('/connections/:requestId/cancel', authMiddleware, relationshipController.cancelConnectionRequest)
router.delete('/connections/:requestId/withdraw', authMiddleware, relationshipController.withdrawConnectionRequest)
router.delete('/connections/user/:otherUserId', authMiddleware, relationshipController.removeConnection)

module.exports = router
