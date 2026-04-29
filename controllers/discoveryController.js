const discoveryService = require('../services/discoveryService')

/**
 * Discovery Controller — "People You May Know"
 * Handles API requests for suggestion generation and dismissals
 */

/**
 * GET /api/discover/suggestions
 * Get personalized "People You May Know" recommendations
 *
 * Query Params:
 *   - limit: number (1-20, default 10)
 *   - cursor: string (base64url opaque token from previous response.next_cursor)
 *   - reasons: boolean (default false, include scoring reasons if true)
 */
const getSuggestions = async (req, res) => {
    try {
        const { limit, cursor, reasons = 'false' } = req.query
        const viewerId = req.user.user_id

        const result = await discoveryService.getSuggestions(viewerId, {
            limit: Math.min(parseInt(limit) || 10, 20),
            cursor: cursor || null
        })

        // Optionally strip 'reasons' array from response (reduces payload)
        if (reasons !== 'true') {
            result.suggestions = result.suggestions.map(({ reasons: _, ...rest }) => rest)
        }

        return res.status(200).json({
            suggestions: result.suggestions,
            next_cursor: result.next_cursor,
            has_more: result.has_more,
            count: result.suggestions.length
        })
    } catch (err) {
        console.error('Discovery error:', err)
        return res.status(500).json({ error: 'Failed to fetch suggestions' })
    }
}

/**
 * POST /api/discover/dismiss
 * Dismiss a suggestion (hide from future recommendations)
 *
 * Body: { "dismissed_user_id": "user_id" }
 *
 * Response:
 *   - 200: { dismissed: true }
 *   - 400: Missing required field
 *   - 500: Server error
 */
const dismissSuggestion = async (req, res) => {
    try {
        const { dismissed_user_id } = req.body
        const viewerId = req.user.user_id

        if (!dismissed_user_id || typeof dismissed_user_id !== 'string') {
            return res.status(400).json({ error: 'dismissed_user_id (string) required' })
        }

        if (dismissed_user_id === viewerId) {
            return res.status(400).json({ error: 'Cannot dismiss yourself' })
        }

        await discoveryService.dismissUser(viewerId, dismissed_user_id)

        return res.status(200).json({ dismissed: true })
    } catch (err) {
        console.error('Dismiss error:', err)
        return res.status(500).json({ error: 'Failed to dismiss suggestion' })
    }
}

module.exports = {
    getSuggestions,
    dismissSuggestion
}
