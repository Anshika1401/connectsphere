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

const followUser = async (req, res) => {
    try {
        const followerId = req.user.user_id
        const followeeId = req.params.followeeId

        const result = await relationshipService.followUser(followerId, followeeId)

        return res.status(result.created ? 201 : 200).json({
            message: result.created ? 'Followed successfully' : 'Already following this user',
            follow: result.follow
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to follow user')
    }
}

const unfollowUser = async (req, res) => {
    try {
        const followerId = req.user.user_id
        const followeeId = req.params.followeeId

        const result = await relationshipService.unfollowUser(followerId, followeeId)

        return res.status(200).json({
            message: result.unfollowed ? 'Unfollowed successfully' : 'User was not being followed',
            unfollowed: result.unfollowed,
            removed_connection: result.removedConnection,
            removed_mutual_follows: result.removedMutualFollowsCount
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to unfollow user')
    }
}

const sendConnectionRequest = async (req, res) => {
    try {
        const requesterId = req.user.user_id
        const recipientId = req.params.recipientId

        const result = await relationshipService.sendConnectionRequest(requesterId, recipientId)

        return res.status(result.created ? 201 : 200).json({
            message: result.created
                ? 'Connection request sent'
                : 'Connection request re-opened',
            request: result.connection,
            revived: result.revived
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to send connection request')
    }
}

const acceptConnectionRequest = async (req, res) => {
    try {
        const requestId = req.params.requestId
        const actingUserId = req.user.user_id

        const result = await relationshipService.acceptConnectionRequest(requestId, actingUserId)

        return res.status(200).json({
            message: result.alreadyAccepted
                ? 'Connection request already accepted'
                : 'Connection accepted and mutual follows created',
            connection: result.connection,
            already_accepted: result.alreadyAccepted
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to accept connection request')
    }
}

const rejectConnectionRequest = async (req, res) => {
    try {
        const requestId = req.params.requestId
        const actingUserId = req.user.user_id

        const result = await relationshipService.rejectConnectionRequest(requestId, actingUserId)

        return res.status(200).json({
            message: result.alreadyRejected
                ? 'Connection request already rejected'
                : 'Connection request rejected',
            connection: result.connection,
            already_rejected: result.alreadyRejected
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to reject connection request')
    }
}

const cancelConnectionRequest = async (req, res) => {
    try {
        const requestId = req.params.requestId
        const actingUserId = req.user.user_id

        const result = await relationshipService.cancelConnectionRequest(requestId, actingUserId)

        return res.status(200).json({
            message: result.cancelled
                ? 'Connection request cancelled'
                : 'Connection request was already resolved',
            request: result.connection,
            cancelled: result.cancelled,
            already_resolved: result.alreadyResolved
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to cancel connection request')
    }
}

const removeConnection = async (req, res) => {
    try {
        const userId = req.user.user_id
        const otherUserId = req.params.otherUserId

        const result = await relationshipService.removeConnection(userId, otherUserId)

        return res.status(200).json({
            message: result.removedConnection
                ? 'Connection removed successfully. Mutual follows were removed.'
                : 'No active connection found',
            removed_connection: result.removedConnection,
            removed_follows: result.removedFollowsCount,
            follows_unchanged: false
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to remove connection')
    }
}

const removeFollower = async (req, res) => {
    try {
        const userId = req.user.user_id
        const followerId = req.params.followerId

        const result = await relationshipService.removeFollower(userId, followerId)

        return res.status(200).json({
            message: result.unfollowed ? 'Follower removed successfully' : 'No follower relationship found',
            unfollowed: result.unfollowed,
            removed_connection: result.removedConnection,
            removed_mutual_follows: result.removedMutualFollowsCount
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to remove follower')
    }
}

const searchUsers = async (req, res) => {
    try {
        const viewerId = req.user.user_id
        const { q = '', limit = 20, offset = 0 } = req.query

        const users = await relationshipService.searchUsers(viewerId, q, limit, offset)

        return res.status(200).json({
            users,
            count: users.length
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to search users')
    }
}

const getFollowing = async (req, res) => {
    try {
        const targetUserId = req.params.userId || req.user.user_id
        const following = await relationshipService.listFollowing(targetUserId)

        return res.status(200).json({
            user_id: targetUserId,
            following,
            count: following.length
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to load following list')
    }
}

const getFollowers = async (req, res) => {
    try {
        const targetUserId = req.params.userId || req.user.user_id
        const followers = await relationshipService.listFollowers(targetUserId)

        return res.status(200).json({
            user_id: targetUserId,
            followers,
            count: followers.length
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to load follower list')
    }
}

const getConnections = async (req, res) => {
    try {
        const targetUserId = req.params.userId || req.user.user_id
        const { limit = 20, offset = 0, q = '', sort = 'recent' } = req.query
        
        const connections = await relationshipService.listConnections(targetUserId, { 
            limit, 
            offset, 
            query: q, 
            sort 
        })

        return res.status(200).json({
            user_id: targetUserId,
            total: connections.total,
            limit: parseInt(limit, 10) || 20,
            offset: parseInt(offset, 10) || 0,
            connections: connections.connections,
            count: connections.connections.length
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to load connection list')
    }
}

const getPendingReceivedRequests = async (req, res) => {
    try {
        const userId = req.user.user_id
        const requests = await relationshipService.listPendingReceivedRequests(userId)

        return res.status(200).json({
            requests,
            count: requests.length
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to load received requests')
    }
}

const getPendingSentRequests = async (req, res) => {
    try {
        const userId = req.user.user_id
        const requests = await relationshipService.listPendingSentRequests(userId)

        return res.status(200).json({
            requests,
            count: requests.length
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to load sent requests')
    }
}

const ignoreConnectionRequest = async (req, res) => {
    try {
        const requestId = req.params.requestId
        const actingUserId = req.user.user_id

        const result = await relationshipService.rejectConnectionRequest(requestId, actingUserId)

        return res.status(200).json({
            message: result.alreadyRejected
                ? 'Connection request already ignored'
                : 'Connection request ignored',
            connection_id: result.connection?.connection_id,
            acting_as: 'addressee'
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to ignore connection request')
    }
}

const withdrawConnectionRequest = async (req, res) => {
    try {
        const requestId = req.params.requestId
        const actingUserId = req.user.user_id

        const result = await relationshipService.cancelConnectionRequest(requestId, actingUserId)

        return res.status(200).json({
            message: result.cancelled
                ? 'Connection request withdrawn'
                : 'Connection request was already resolved',
            connection_id: result.connection?.connection_id,
            withdrawn: result.cancelled
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to withdraw connection request')
    }
}

module.exports = {
    followUser,
    unfollowUser,
    sendConnectionRequest,
    acceptConnectionRequest,
    rejectConnectionRequest,
    cancelConnectionRequest,
    removeConnection,
    removeFollower,
    searchUsers,
    getFollowing,
    getFollowers,
    getConnections,
    getPendingReceivedRequests,
    getPendingSentRequests,
    ignoreConnectionRequest,
    withdrawConnectionRequest
}
