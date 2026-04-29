const express = require('express')
const router = express.Router()

const authMiddleware = require('../middleware/authMiddleware')
const discoveryController = require('../controllers/discoveryController')

/**
 * GET /api/discover/suggestions
 * Get "People You May Know" recommendations
 * 
 * Query params:
 *   ?limit=10                    - results per page (1-20)
 *   &cursor=<token>              - pagination cursor
 *   &reasons=true                - include scoring reasons
 */
router.get('/suggestions', authMiddleware, discoveryController.getSuggestions)

/**
 * POST /api/discover/dismiss
 * Dismiss a suggestion from future recommendations
 * 
 * Body: { "dismissed_user_id": "user_id_to_hide" }
 */
router.post('/dismiss', authMiddleware, discoveryController.dismissSuggestion)

module.exports = router
