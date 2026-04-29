const relationshipService = require('../services/relationshipService')

const handleRelationshipError = (res, err, fallbackMessage) => {
    if (err && err.name === 'RelationshipError') {
        return res.status(err.statusCode || 400).json({
            error: err.message,
            details: err.details || undefined
        })
    }

    console.error(fallbackMessage, err)
    return res.status(500).json({ error: fallbackMessage })
}

const pickFolloweeId = (body) => body.followee_id || body.user_id || body.target_user_id

const followUser = async (req, res) => {
    try {
        const followeeId = pickFolloweeId(req.body)
        if (!followeeId) {
            return res.status(400).json({ error: 'followee_id is required' })
        }

        const result = await relationshipService.followUser(req.user.user_id, followeeId)
        return res.status(result.created ? 201 : 200).json({
            message: result.created ? 'Followed successfully' : 'Already following this user',
            follow: result.follow,
            created: result.created
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to follow user')
    }
}

const unfollowUser = async (req, res) => {
    try {
        const followeeId = pickFolloweeId(req.body)
        if (!followeeId) {
            return res.status(400).json({ error: 'followee_id is required' })
        }

        const result = await relationshipService.unfollowUser(req.user.user_id, followeeId)
        return res.status(200).json({
            message: result.unfollowed ? 'Unfollowed successfully' : 'User was not being followed',
            unfollowed: result.unfollowed,
            connection_unchanged: true
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to unfollow user')
    }
}

module.exports = {
    followUser,
    unfollowUser
}
