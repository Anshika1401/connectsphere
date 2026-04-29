const Post = require('../models/Post')
const User = require('../models/User')
const Follow = require('../models/Follow')
const { Op } = require('sequelize')
const db = require('../config/db')

/**
 * Get dynamic feed for a user with priority-tier algorithm
 * Tier 1 (score 3): Posts by users the viewer FOLLOWS
 * Tier 2 (score 2): Posts by users who FOLLOW the viewer
 * Tier 3 (score 1): Public posts from non-network users
 * @param {string} viewerId - ID of the user viewing the feed
 * @param {number} limit - Number of posts per page (default 20)
 * @param {number} offset - Pagination offset (default 0)
 * @returns {Promise<Array>} Array of posts with priority scoring
 */
const getFeed = async (viewerId, limit = 20, offset = 0) => {
  try {
    // Fetch users the viewer follows
    const followingRows = await Follow.findAll({
      where: { follower_id: viewerId },
      attributes: ['followee_id'],
      raw: true
    })
    const followingIds = followingRows.map(r => r.followee_id)

    // Fetch users who follow the viewer
    const followerRows = await Follow.findAll({
      where: { followee_id: viewerId },
      attributes: ['follower_id'],
      raw: true
    })
    const followerIds = followerRows.map(r => r.follower_id)

    // Build visibility condition - what posts can this user see?
    const visibilityWhere = {
      [Op.or]: [
        // Public posts visible to everyone
        { visibility: 'public' },
        // User's own posts (including archived)
        { author_id: viewerId },
        // Private posts from users the viewer follows
        {
          [Op.and]: [
            { visibility: 'private' },
            { author_id: { [Op.in]: followingIds.length > 0 ? followingIds : [null] } }
          ]
        }
      ]
    }

    // Build CASE statement for priority scoring
    let orderClause
    let replacements = []

    if (followingIds.length === 0 && followerIds.length === 0) {
      // Empty network - just sort by recency + likes
      orderClause = [
        ['created_at', 'DESC'],
        ['likes_count', 'DESC']
      ]
    } else if (followingIds.length === 0) {
      // Only followers exist
      orderClause = [
        [
          db.literal(
            `(CASE WHEN author_id IN (${followerIds.map(() => '?').join(',')}) THEN 2 ELSE 1 END)`
          ),
          'DESC'
        ],
        ['created_at', 'DESC']
      ]
      replacements = [...followerIds]
    } else if (followerIds.length === 0) {
      // Only following exists
      orderClause = [
        [
          db.literal(
            `(CASE WHEN author_id IN (${followingIds.map(() => '?').join(',')}) THEN 3 ELSE 1 END)`
          ),
          'DESC'
        ],
        ['created_at', 'DESC']
      ]
      replacements = [...followingIds]
    } else {
      // Both followers and following exist - full priority scoring
      const followingPlaceholders = followingIds.map(() => '?').join(',')
      const followerPlaceholders = followerIds.map(() => '?').join(',')

      orderClause = [
        [
          db.literal(
            `(CASE WHEN author_id IN (${followingPlaceholders}) THEN 3
                    WHEN author_id IN (${followerPlaceholders}) THEN 2
                    ELSE 1 END)`
          ),
          'DESC'
        ],
        ['created_at', 'DESC']
      ]
      replacements = [...followingIds, ...followerIds]
    }

    // Fetch posts with priority ordering
    const posts = await Post.findAll({
      where: {
        ...visibilityWhere,
        visibility: { [Op.ne]: 'archived' } // Never show archived posts to anyone except author
      },
      include: {
        model: User,
        as: 'author',
        attributes: ['user_id', 'full_name', 'dp_url', 'industry']
      },
      order: orderClause,
      replacements,
      limit: +limit,
      offset: +offset,
      subQuery: false
    })

    return posts
  } catch (err) {
    console.error('getFeed error:', err)
    throw err
  }
}

module.exports = {
  getFeed
}
