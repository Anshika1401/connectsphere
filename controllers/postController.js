const Post = require('../models/Post')
const User = require('../models/User')
const PostLike = require('../models/PostLike')
const { resolveVisibility } = require('../services/postService')
const { Op } = require('sequelize')

/**
 * Create a new post
 * POST /api/posts
 */
const createPost = async (req, res) => {
  try {
    const userId = req.user.user_id
    const { content, visibility = 'public', link_url, media_urls = [] } = req.body

    // Validation
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Post content is required' })
    }

    if (content.trim().length > 3000) {
      return res.status(400).json({ error: 'Post content exceeds 3000 characters' })
    }

    if (!['public', 'private', 'archived'].includes(visibility)) {
      return res.status(400).json({ error: 'Invalid visibility option' })
    }

    // Create post
    const post = await Post.create({
      author_id: userId,
      author_type: 'user',
      content: content.trim(),
      visibility,
      link_url: link_url || null,
      media_urls: Array.isArray(media_urls) && media_urls.length > 0 ? media_urls : null,
      media_type: media_urls && media_urls.length > 0 ? 'image' : 'none'
    })

    // Fetch with author details
    const postWithAuthor = await Post.findByPk(post.post_id, {
      include: {
        model: User,
        as: 'author',
        attributes: ['user_id', 'full_name', 'dp_url', 'industry']
      }
    })

    return res.status(201).json({
      success: true,
      message: 'Post created successfully',
      post: postWithAuthor
    })
  } catch (err) {
    console.error('createPost error:', err)
    res.status(500).json({ error: 'Failed to create post', details: err.message })
  }
}

/**
 * Get a single post by ID
 * GET /api/posts/:id
 * (Visibility already checked by middleware)
 */
const getPost = async (req, res) => {
  try {
    // Post already fetched and visibility checked by middleware
    const post = req.post

    // Fetch likes if not already included
    if (!post.likes) {
      await post.reload({
        include: {
          model: PostLike,
          as: 'likes',
          attributes: ['like_id', 'user_id', 'reaction'],
          include: {
            model: User,
            as: 'liker',
            attributes: ['user_id', 'full_name', 'dp_url']
          }
        }
      })
    }

    return res.json({ success: true, post })
  } catch (err) {
    console.error('getPost error:', err)
    res.status(500).json({ error: 'Failed to fetch post', details: err.message })
  }
}

/**
 * Update a post (author-only)
 * PATCH /api/posts/:id
 * (Visibility already checked by middleware)
 */
const updatePost = async (req, res) => {
  try {
    const post = req.post
    const userId = req.user.user_id
    const { content, visibility, link_url } = req.body

    // Author-only check
    if (post.author_id !== userId) {
      return res.status(403).json({ error: 'Only the post author can edit this post' })
    }

    // Update fields
    if (content !== undefined) {
      if (!content.trim()) {
        return res.status(400).json({ error: 'Post content cannot be empty' })
      }
      if (content.trim().length > 3000) {
        return res.status(400).json({ error: 'Post content exceeds 3000 characters' })
      }
      post.content = content.trim()
    }

    if (visibility !== undefined) {
      if (!['public', 'private', 'archived'].includes(visibility)) {
        return res.status(400).json({ error: 'Invalid visibility option' })
      }
      post.visibility = visibility
    }

    if (link_url !== undefined) {
      post.link_url = link_url || null
    }

    post.updated_at = new Date()
    await post.save()

    return res.json({
      success: true,
      message: 'Post updated successfully',
      post
    })
  } catch (err) {
    console.error('updatePost error:', err)
    res.status(500).json({ error: 'Failed to update post', details: err.message })
  }
}

/**
 * Delete a post (author-only)
 * DELETE /api/posts/:id
 * (Visibility already checked by middleware)
 */
const deletePost = async (req, res) => {
  try {
    const post = req.post
    const userId = req.user.user_id

    // Author-only check
    if (post.author_id !== userId) {
      return res.status(403).json({ error: 'Only the post author can delete this post' })
    }

    await post.destroy()

    return res.json({
      success: true,
      message: 'Post deleted successfully'
    })
  } catch (err) {
    console.error('deletePost error:', err)
    res.status(500).json({ error: 'Failed to delete post', details: err.message })
  }
}

/**
 * Like a post
 * POST /api/posts/:id/like
 * (Visibility already checked by middleware)
 */
const likePost = async (req, res) => {
  try {
    const { id } = req.params
    const userId = req.user.user_id
    const { reaction = 'like' } = req.body
    const post = req.post

    // Find or create like
    const [like, created] = await PostLike.findOrCreate({
      where: {
        post_id: id,
        user_id: userId
      },
      defaults: {
        reaction
      }
    })

    // Update reaction if it exists
    if (!created && like.reaction !== reaction) {
      like.reaction = reaction
      await like.save()
    }

    // Increment likes count if this is a new like
    if (created) {
      post.likes_count = (post.likes_count || 0) + 1
      await post.save()
    }

    return res.json({
      success: true,
      message: created ? 'Post liked' : 'Reaction updated',
      like,
      likes_count: post.likes_count
    })
  } catch (err) {
    console.error('likePost error:', err)
    res.status(500).json({ error: 'Failed to like post', details: err.message })
  }
}

/**
 * Unlike a post
 * DELETE /api/posts/:id/like
 * (Visibility already checked by middleware)
 */
const unlikePost = async (req, res) => {
  try {
    const { id } = req.params
    const userId = req.user.user_id
    const post = req.post

    const like = await PostLike.findOne({
      where: {
        post_id: id,
        user_id: userId
      }
    })

    if (!like) {
      return res.status(404).json({ error: 'Like not found' })
    }

    await like.destroy()

    // Decrement likes count
    post.likes_count = Math.max(0, (post.likes_count || 1) - 1)
    await post.save()

    return res.json({
      success: true,
      message: 'Like removed',
      likes_count: post.likes_count
    })
  } catch (err) {
    console.error('unlikePost error:', err)
    res.status(500).json({ error: 'Failed to unlike post', details: err.message })
  }
}

/**
 * Get all likes on a post
 * GET /api/posts/:id/likes
 * (Visibility already checked by middleware)
 */
const getLikers = async (req, res) => {
  try {
    const { id } = req.params

    const likes = await PostLike.findAll({
      where: { post_id: id },
      include: {
        model: User,
        as: 'liker',
        attributes: ['user_id', 'full_name', 'dp_url', 'industry']
      },
      order: [['created_at', 'DESC']]
    })

    return res.json({
      success: true,
      count: likes.length,
      likes
    })
  } catch (err) {
    console.error('getLikers error:', err)
    res.status(500).json({ error: 'Failed to fetch likes', details: err.message })
  }
}

/**
 * Search for posts
 * GET /api/posts/search?q=keyword&limit=20&offset=0
 * Searches across posts visible to the requester
 */
const searchPosts = async (req, res) => {
  try {
    const { q, author, limit = 20, offset = 0 } = req.query
    const viewerId = req.user.user_id

    // Validate query
    if ((!q || !q.trim()) && !author) {
      return res.status(400).json({ error: 'Search query or author is required' })
    }

    // Get follower_ids of viewer (for private post access)
    const Follow = require('../models/Follow')
    const following = await Follow.findAll({
      where: { follower_id: viewerId },
      attributes: ['followee_id'],
      raw: true
    })
    const followingIds = following.map(f => f.followee_id)

    // Build visibility condition
    const visibilityWhere = {
      [Op.or]: [
        { visibility: 'public' },
        { author_id: viewerId },
        {
          [Op.and]: [
            { visibility: 'private' },
            { author_id: { [Op.in]: followingIds.length > 0 ? followingIds : [null] } }
          ]
        }
      ]
    }

    // Build base find condition
    const searchWhere = {
      ...visibilityWhere,
      visibility: { [Op.ne]: 'archived' }
    }

    if (q && q.trim()) {
      searchWhere.content = { [Op.like]: `%${q.trim()}%` }
    }

    if (author) {
      searchWhere.author_id = author
    }

    // Search posts
    const posts = await Post.findAll({
      where: searchWhere,
      include: {
        model: User,
        as: 'author',
        attributes: ['user_id', 'full_name', 'dp_url', 'industry']
      },
      order: [['created_at', 'DESC']],
      limit: +limit,
      offset: +offset
    })

    return res.json({
      success: true,
      count: posts.length,
      posts
    })
  } catch (err) {
    console.error('searchPosts error:', err)
    res.status(500).json({ error: 'Failed to search posts', details: err.message })
  }
}

module.exports = {
  createPost,
  getPost,
  updatePost,
  deletePost,
  likePost,
  unlikePost,
  getLikers,
  searchPosts
}
