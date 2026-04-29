const { getFeed } = require('../services/feedService')

/**
 * Get the dynamic feed for the authenticated user
 * GET /api/feed?limit=20&offset=0
 * Implements priority-tier feed algorithm
 */
const getFeedPosts = async (req, res) => {
  try {
    const viewerId = req.user.user_id
    const { limit = 20, offset = 0 } = req.query

    // Validate params
    const parsedLimit = Math.min(Math.max(1, parseInt(limit) || 20), 100) // Max 100
    const parsedOffset = Math.max(0, parseInt(offset) || 0)

    // Fetch feed posts with priority algorithm
    const posts = await getFeed(viewerId, parsedLimit, parsedOffset)

    return res.json({
      success: true,
      count: posts.length,
      limit: parsedLimit,
      offset: parsedOffset,
      posts
    })
  } catch (err) {
    console.error('getFeedPosts error:', err)
    res.status(500).json({
      error: 'Failed to fetch feed',
      details: err.message
    })
  }
}

module.exports = {
  getFeedPosts
}
