const Follow = require('../models/Follow')
const { Op } = require('sequelize')

/**
 * Resolve visibility — Check if a user can view a post
 * @param {Object} post - Post object with visibility and author_id
 * @param {string} viewerId - ID of the user trying to view the post
 * @returns {Promise<boolean>}
 */
const resolveVisibility = async (post, viewerId) => {
  if (!post) return false

  // Public posts visible to everyone
  if (post.visibility === 'public') return true

  // Archived posts only visible to author
  if (post.visibility === 'archived') return post.author_id === viewerId

  // Private posts: visible to author OR followers
  if (post.visibility === 'private') {
    if (post.author_id === viewerId) return true

    // Check if viewer follows the post author
    const follows = await Follow.findOne({
      where: {
        follower_id: viewerId,
        followee_id: post.author_id
      }
    })
    return !!follows
  }

  return false
}

/**
 * Check if user is following another user
 * @param {string} followerId - ID of the follower
 * @param {string} followeeId - ID of the person being followed
 * @returns {Promise<boolean>}
 */
const isFollowing = async (followerId, followeeId) => {
  const row = await Follow.findOne({
    where: {
      follower_id: followerId,
      followee_id: followeeId
    }
  })
  return !!row
}

module.exports = {
  resolveVisibility,
  isFollowing
}
