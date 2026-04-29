const express = require('express')
const router = express.Router()

const authMiddleware = require('../middleware/authMiddleware')
const connectionController = require('../controllers/connectionController')

router.post('/request', authMiddleware, connectionController.sendRequest)
router.put('/accept', authMiddleware, connectionController.acceptRequest)
router.delete('/reject', authMiddleware, connectionController.rejectRequest)
router.delete('/remove', authMiddleware, connectionController.removeConnection)

module.exports = router
