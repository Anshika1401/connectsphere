const Post = require('../models/Post')
const User = require('../models/User')
const { resolveVisibility } = require('../services/postService')

/**
 * Middleware to enforce post visibility
 * Fetches the post and checks if the requesting user can view it
 * Attaches post to req.post if authorized, otherwise returns 403
 */
const postVisibility = async (req, res, next) => {
  try {
    const { id } = req.params
    const viewerId = req.user.user_id

    // Fetch post with author info
    const post = await Post.findByPk(id, {
      include: {
        model: User,
        as: 'author',
        attributes: ['user_id', 'full_name', 'dp_url', 'industry']
      }
    })

    if (!post) {
      return res.status(404).json({ error: 'Post not found' })
    }

    // Check visibility
    const canView = await resolveVisibility(post, viewerId)
    if (!canView) {
      return res.status(403).json({ error: 'You do not have permission to view this post' })
    }

    // Attach post to request for use in route handler
    req.post = post
    next()
  } catch (err) {
    console.error('postVisibility middleware error:', err)
    res.status(500).json({ error: 'Failed to check post visibility', details: err.message })
  }
}

module.exports = postVisibility
