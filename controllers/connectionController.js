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

const pickTargetUserId = (body) => body.addressee_id || body.recipient_id || body.user_id || body.target_user_id
const pickRequestId = (body) => body.request_id || body.connection_id

const sendRequest = async (req, res) => {
    try {
        const addresseeId = pickTargetUserId(req.body)
        if (!addresseeId) {
            return res.status(400).json({ error: 'addressee_id is required' })
        }

        const result = await relationshipService.sendConnectionRequest(req.user.user_id, addresseeId)
        return res.status(result.created ? 201 : 200).json({
            message: result.created ? 'Connection request sent' : 'Connection request re-opened',
            request: result.connection,
            auto_followed: true,
            revived: result.revived
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to send connection request')
    }
}

const acceptRequest = async (req, res) => {
    try {
        const requestId = pickRequestId(req.body)
        if (!requestId) {
            return res.status(400).json({ error: 'request_id is required' })
        }

        const result = await relationshipService.acceptConnectionRequest(requestId, req.user.user_id)
        return res.status(200).json({
            message: result.alreadyAccepted
                ? 'Connection request already accepted'
                : 'Connection accepted and follow-back created',
            connection: result.connection,
            auto_followed_back: !result.alreadyAccepted,
            already_accepted: result.alreadyAccepted
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to accept connection request')
    }
}

const rejectRequest = async (req, res) => {
    try {
        const requestId = pickRequestId(req.body)
        if (!requestId) {
            return res.status(400).json({ error: 'request_id is required' })
        }

        const result = await relationshipService.rejectConnectionRequest(requestId, req.user.user_id)
        return res.status(200).json({
            message: result.alreadyRejected
                ? 'Connection request already rejected'
                : 'Connection request rejected; requester remains a follower unless they unfollow',
            connection: result.connection,
            requester_follow_preserved: true,
            already_rejected: result.alreadyRejected
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to reject connection request')
    }
}

const removeConnection = async (req, res) => {
    try {
        const otherUserId = pickTargetUserId(req.body)
        if (!otherUserId) {
            return res.status(400).json({ error: 'user_id is required' })
        }

        const result = await relationshipService.removeConnection(req.user.user_id, otherUserId)
        return res.status(200).json({
            message: result.removedConnection
                ? 'Connection removed and mutual follows removed'
                : 'No connection found',
            removed_connection: result.removedConnection,
            removed_follows: result.removedFollowsCount
        })
    } catch (err) {
        return handleRelationshipError(res, err, 'Failed to remove connection')
    }
}

module.exports = {
    sendRequest,
    acceptRequest,
    rejectRequest,
    removeConnection
}
