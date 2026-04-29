const router = require('express').Router()
const auth   = require('../middleware/authMiddleware')
const ctrl   = require('../controllers/networkController')

router.get('/milestones', auth, ctrl.getMilestones)
module.exports = router
