const { Op } = require('sequelize')
const db = require('../config/db')
const User = require('../models/User')
const Follow = require('../models/Follow')
const Connection = require('../models/Connection')

class RelationshipError extends Error {
    constructor(statusCode, message, details = null) {
        super(message)
        this.name = 'RelationshipError'
        this.statusCode = statusCode
        this.details = details
    }
}

const normalizeStatus = (status) => String(status || '').toLowerCase()

const isPendingStatus = (status) => {
    return Connection.PENDING_STATUSES
        .map(normalizeStatus)
        .includes(normalizeStatus(status))
}

const isAcceptedStatus = (status) => {
    return Connection.ACCEPTED_STATUSES
        .map(normalizeStatus)
        .includes(normalizeStatus(status))
}

const getRecipientId = (connection) => connection.addressee_id || connection.recipient_id || connection.receiver_id || null

const sortUserPair = (userId1, userId2) => {
    return String(userId1).localeCompare(String(userId2)) <= 0
        ? [userId1, userId2]
        : [userId2, userId1]
}

const ensureDifferentUsers = (userId1, userId2) => {
    if (String(userId1) === String(userId2)) {
        throw new RelationshipError(400, 'Operation requires two different users')
    }
}

const ensureUserExists = async (userId, transaction) => {
    const user = await User.findByPk(userId, { transaction })
    if (!user) {
        throw new RelationshipError(404, `User not found: ${userId}`)
    }
    return user
}

const ensureMutualFollows = async (userId1, userId2, transaction) => {
    await Follow.bulkCreate([
        {
            follower_id: userId1,
            followee_id: userId2
        },
        {
            follower_id: userId2,
            followee_id: userId1
        }
    ], {
        ignoreDuplicates: true,
        transaction
    })
}

const ensureFollow = async (followerId, followeeId, transaction) => {
    await Follow.findOrCreate({
        where: {
            follower_id: followerId,
            followee_id: followeeId
        },
        defaults: {
            follower_id: followerId,
            followee_id: followeeId
        },
        transaction
    })
}

const removeMutualFollows = async (userId1, userId2, transaction) => {
    return Follow.destroy({
        where: {
            [Op.or]: [
                { follower_id: userId1, followee_id: userId2 },
                { follower_id: userId2, followee_id: userId1 }
            ]
        },
        transaction
    })
}

const findConnectionBetween = async (userId1, userId2, transaction) => {
    const [lowId, highId] = sortUserPair(userId1, userId2)

    const canonicalConnection = await Connection.findOne({
        where: {
            user_low_id: lowId,
            user_high_id: highId
        },
        transaction
    })

    if (canonicalConnection) {
        return canonicalConnection
    }

    return Connection.findOne({
        where: {
            [Op.or]: [
                {
                    requester_id: userId1,
                    [Op.or]: [
                        { addressee_id: userId2 },
                        { recipient_id: userId2 },
                        { receiver_id: userId2 }
                    ]
                },
                {
                    requester_id: userId2,
                    [Op.or]: [
                        { addressee_id: userId1 },
                        { recipient_id: userId1 },
                        { receiver_id: userId1 }
                    ]
                }
            ]
        },
        transaction
    })
}

const userSummary = (user) => ({
    user_id: user.user_id,
    full_name: user.full_name,
    email: user.email,
    dp_url: user.dp_url,
    industry: user.industry,
    location: user.location
})

const getPageOptions = (limit, offset) => {
    const parsedLimit = Number.parseInt(limit, 10)
    const parsedOffset = Number.parseInt(offset, 10)

    const safeLimit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 50) : 20
    const safeOffset = Number.isFinite(parsedOffset) ? Math.max(parsedOffset, 0) : 0

    return { safeLimit, safeOffset }
}

const followUser = async (followerId, followeeId) => {
    ensureDifferentUsers(followerId, followeeId)

    return db.transaction(async (transaction) => {
        await Promise.all([
            ensureUserExists(followerId, transaction),
            ensureUserExists(followeeId, transaction)
        ])

        const [follow, created] = await Follow.findOrCreate({
            where: {
                follower_id: followerId,
                followee_id: followeeId
            },
            defaults: {
                follower_id: followerId,
                followee_id: followeeId
            },
            transaction
        })

        return {
            created,
            follow
        }
    })
}

const unfollowUser = async (followerId, followeeId) => {
    ensureDifferentUsers(followerId, followeeId)

    return db.transaction(async (transaction) => {
        await Promise.all([
            ensureUserExists(followerId, transaction),
            ensureUserExists(followeeId, transaction)
        ])

        const removedDirectFollowCount = await Follow.destroy({
            where: {
                follower_id: followerId,
                followee_id: followeeId
            },
            transaction
        })

        return {
            unfollowed: removedDirectFollowCount > 0,
            // Keep response keys for backward compatibility with existing clients.
            removedConnection: false,
            removedMutualFollowsCount: 0
        }
    })
}

const sendConnectionRequest = async (requesterId, recipientId) => {
    ensureDifferentUsers(requesterId, recipientId)

    return db.transaction(async (transaction) => {
        await Promise.all([
            ensureUserExists(requesterId, transaction),
            ensureUserExists(recipientId, transaction)
        ])

        const existingConnection = await findConnectionBetween(requesterId, recipientId, transaction)

        if (existingConnection) {
            const status = normalizeStatus(existingConnection.status)
            const existingRecipientId = getRecipientId(existingConnection)

            if (isAcceptedStatus(status)) {
                throw new RelationshipError(409, 'Users are already connected')
            }

            if (isPendingStatus(status)) {
                if (existingConnection.requester_id === requesterId) {
                    throw new RelationshipError(409, 'Connection request already pending')
                }

                throw new RelationshipError(409, 'Incoming connection request exists. Accept it instead.', {
                    request_id: existingConnection.connection_id,
                    requester_id: existingConnection.requester_id,
                    recipient_id: existingRecipientId
                })
            }

            await existingConnection.update({
                requester_id: requesterId,
                addressee_id: recipientId,
                recipient_id: recipientId,
                receiver_id: recipientId,
                status: 'pending',
                created_at: new Date(),
                updated_at: new Date()
            }, { transaction })

            await ensureFollow(requesterId, recipientId, transaction)

            return {
                created: false,
                revived: true,
                connection: existingConnection
            }
        }

        const connection = await Connection.create({
            requester_id: requesterId,
            addressee_id: recipientId,
            recipient_id: recipientId,
            receiver_id: recipientId,
            status: 'pending'
        }, { transaction })

        await ensureFollow(requesterId, recipientId, transaction)

        return {
            created: true,
            revived: false,
            connection
        }
    })
}

const acceptConnectionRequest = async (requestId, actingUserId = null) => {
    return db.transaction(async (transaction) => {
        const connection = await Connection.findByPk(requestId, { transaction })

        if (!connection) {
            throw new RelationshipError(404, 'Connection request not found')
        }

        const recipientId = getRecipientId(connection)
        if (!recipientId) {
            throw new RelationshipError(500, 'Connection request data is incomplete')
        }

        if (actingUserId && actingUserId !== recipientId) {
            throw new RelationshipError(403, 'Only the recipient can accept this connection request')
        }

        if (isAcceptedStatus(connection.status)) {
            return {
                alreadyAccepted: true,
                connection
            }
        }

        if (!isPendingStatus(connection.status)) {
            throw new RelationshipError(409, `Cannot accept a ${connection.status} request`)
        }

        await connection.update({
            addressee_id: recipientId,
            recipient_id: recipientId,
            receiver_id: recipientId,
            status: 'accepted',
            updated_at: new Date()
        }, { transaction })

        await ensureMutualFollows(connection.requester_id, recipientId, transaction)

        return {
            alreadyAccepted: false,
            connection
        }
    })
}

const rejectConnectionRequest = async (requestId, actingUserId = null) => {
    return db.transaction(async (transaction) => {
        const connection = await Connection.findByPk(requestId, { transaction })

        if (!connection) {
            throw new RelationshipError(404, 'Connection request not found')
        }

        const recipientId = getRecipientId(connection)
        if (!recipientId) {
            throw new RelationshipError(500, 'Connection request data is incomplete')
        }

        if (actingUserId && actingUserId !== recipientId) {
            throw new RelationshipError(403, 'Only the recipient can reject this connection request')
        }

        if (isAcceptedStatus(connection.status)) {
            throw new RelationshipError(409, 'Cannot reject an accepted connection')
        }

        if (!isPendingStatus(connection.status)) {
            return {
                alreadyRejected: true,
                connection
            }
        }

        await connection.update({
            addressee_id: recipientId,
            recipient_id: recipientId,
            receiver_id: recipientId,
            status: 'rejected',
            updated_at: new Date()
        }, { transaction })

        return {
            alreadyRejected: false,
            connection
        }
    })
}

const cancelConnectionRequest = async (requestId, actingUserId = null) => {
    return db.transaction(async (transaction) => {
        const connection = await Connection.findByPk(requestId, { transaction })

        if (!connection) {
            throw new RelationshipError(404, 'Connection request not found')
        }

        if (actingUserId && actingUserId !== connection.requester_id) {
            throw new RelationshipError(403, 'Only the requester can cancel this connection request')
        }

        if (isAcceptedStatus(connection.status)) {
            throw new RelationshipError(409, 'Cannot cancel an accepted connection')
        }

        if (!isPendingStatus(connection.status)) {
            return {
                cancelled: false,
                alreadyResolved: true,
                connection
            }
        }

        await Connection.destroy({
            where: { connection_id: connection.connection_id },
            transaction
        })

        return {
            cancelled: true,
            alreadyResolved: false,
            connection
        }
    })
}

const removeConnection = async (userId1, userId2) => {
    ensureDifferentUsers(userId1, userId2)

    return db.transaction(async (transaction) => {
        await Promise.all([
            ensureUserExists(userId1, transaction),
            ensureUserExists(userId2, transaction)
        ])

        const connection = await findConnectionBetween(userId1, userId2, transaction)
        let removedConnection = false
        let removedFollowsCount = 0

        if (connection) {
            await Connection.destroy({
                where: { connection_id: connection.connection_id },
                transaction
            })
            removedFollowsCount = await removeMutualFollows(userId1, userId2, transaction)
            removedConnection = true
        }

        return {
            removedConnection,
            removedFollowsCount
        }
    })
}

const removeFollower = async (userId, followerId) => {
    return unfollowUser(followerId, userId)
}

const searchUsers = async (viewerId, query = '', limit = 20, offset = 0) => {
    const trimmedQuery = String(query || '').trim()
    const { safeLimit, safeOffset } = getPageOptions(limit, offset)

    const whereClause = {
        user_id: {
            [Op.ne]: viewerId
        },
        [Op.or]: [
            { account_type: 'student' },
            { account_type: null }
        ]
    }

    if (trimmedQuery) {
        // Use prefix match (LIKE prefix%) for index-friendly queries
        // This allows the database to use the index instead of full table scan
        whereClause[Op.or] = [
            { full_name: { [Op.like]: `${trimmedQuery}%` } },
            { email: { [Op.like]: `${trimmedQuery}%` } }
        ]
    }

    const users = await User.findAll({
        attributes: ['user_id', 'full_name', 'email', 'dp_url', 'industry', 'location'],
        where: whereClause,
        order: [['full_name', 'ASC']],
        limit: safeLimit,
        offset: safeOffset
    })

    const targetUserIds = users.map((user) => user.user_id)
    if (!targetUserIds.length) {
        return []
    }

    const [followingRows, followerRows, connectionRows] = await Promise.all([
        Follow.findAll({
            where: {
                follower_id: viewerId,
                followee_id: { [Op.in]: targetUserIds }
            },
            attributes: ['followee_id']
        }),
        Follow.findAll({
            where: {
                follower_id: { [Op.in]: targetUserIds },
                followee_id: viewerId
            },
            attributes: ['follower_id']
        }),
        Connection.findAll({
            where: {
                [Op.or]: [
                    { requester_id: viewerId, addressee_id: { [Op.in]: targetUserIds } },
                    { requester_id: { [Op.in]: targetUserIds }, addressee_id: viewerId },
                    { requester_id: viewerId, recipient_id: { [Op.in]: targetUserIds } },
                    { requester_id: { [Op.in]: targetUserIds }, recipient_id: viewerId },
                    { requester_id: viewerId, receiver_id: { [Op.in]: targetUserIds } },
                    { requester_id: { [Op.in]: targetUserIds }, receiver_id: viewerId }
                ]
            },
            attributes: ['connection_id', 'requester_id', 'addressee_id', 'recipient_id', 'receiver_id', 'status']
        })
    ])

    const followingSet = new Set(followingRows.map((row) => row.followee_id))
    const followerSet = new Set(followerRows.map((row) => row.follower_id))

    const connectionByOtherUser = new Map()
    connectionRows.forEach((connection) => {
        const recipientId = getRecipientId(connection)
        const otherUserId = connection.requester_id === viewerId ? recipientId : connection.requester_id
        if (!otherUserId) return
        connectionByOtherUser.set(otherUserId, connection)
    })

    return users.map((user) => {
        const connection = connectionByOtherUser.get(user.user_id)
        const status = connection ? normalizeStatus(connection.status) : null

        return {
            ...userSummary(user),
            relationship: {
                is_following: followingSet.has(user.user_id),
                follows_you: followerSet.has(user.user_id),
                is_connected: status ? isAcceptedStatus(status) : false,
                connection_status: status,
                pending_direction: status && isPendingStatus(status)
                    ? (connection.requester_id === viewerId ? 'outgoing' : 'incoming')
                    : null,
                connection_request_id: connection ? connection.connection_id : null
            }
        }
    })
}

const listFollowing = async (userId) => {
    await ensureUserExists(userId)

    const rows = await Follow.findAll({
        where: { follower_id: userId },
        include: [{
            model: User,
            as: 'followee',
            attributes: ['user_id', 'full_name', 'email', 'dp_url', 'industry', 'location']
        }],
        order: [['created_at', 'DESC']]
    })

    return rows.map((row) => ({
        created_at: row.created_at,
        user: row.followee ? userSummary(row.followee) : null
    })).filter((row) => row.user)
}

const listFollowers = async (userId) => {
    await ensureUserExists(userId)

    const rows = await Follow.findAll({
        where: { followee_id: userId },
        include: [{
            model: User,
            as: 'follower',
            attributes: ['user_id', 'full_name', 'email', 'dp_url', 'industry', 'location']
        }],
        order: [['created_at', 'DESC']]
    })

    return rows.map((row) => ({
        created_at: row.created_at,
        user: row.follower ? userSummary(row.follower) : null
    })).filter((row) => row.user)
}

const listConnections = async (userId, { limit = 20, offset = 0, query = '', sort = 'recent' } = {}) => {
    await ensureUserExists(userId)
    const { safeLimit, safeOffset } = getPageOptions(limit, offset)

    // Step 1: Get connection IDs using index-friendly sorted-pair query
    const statusFilter = { [Op.in]: Connection.ACCEPTED_STATUSES }
    const pairCondition = {
        [Op.or]: [
            { user_low_id: userId, status: statusFilter },
            { user_high_id: userId, status: statusFilter }
        ]
    }

    const rows = await Connection.findAll({
        where: pairCondition,
        attributes: ['connection_id', 'requester_id', 'addressee_id', 'recipient_id', 'receiver_id', 'user_low_id', 'user_high_id', 'status', 'created_at'],
        order: sort === 'alphabetical' ? [] : [['created_at', 'DESC']]
    })

    // Step 2: Resolve counterpart IDs
    const counterpartIds = rows.map(row =>
        row.user_low_id === userId ? row.user_high_id : row.user_low_id
    ).filter(Boolean)

    if (!counterpartIds.length) {
        return { total: 0, connections: [] }
    }

    // Step 3: Fetch user profiles with optional name filter (paginated here)
    const nameFilter = query && query.trim()
        ? { full_name: { [Op.like]: `${query.trim()}%` } }  // prefix match — uses index
        : {}

    const users = await User.findAll({
        where: {
            user_id: { [Op.in]: [...new Set(counterpartIds)] },
            ...nameFilter,
            [Op.or]: [{ account_type: 'student' }, { account_type: null }]
        },
        attributes: ['user_id', 'full_name', 'dp_url', 'industry', 'location'],
        order: sort === 'alphabetical' ? [['full_name', 'ASC']] : [['full_name', 'ASC']],
        limit: safeLimit,
        offset: safeOffset
    })

    const userMap = new Map(users.map(u => [u.user_id, u]))
    const rowMap = new Map(rows.map(row => {
        const counterpartId = row.user_low_id === userId ? row.user_high_id : row.user_low_id
        return [counterpartId, row]
    }))

    return {
        total: [...new Set(counterpartIds)].length,
        connections: users.map(user => {
            const row = rowMap.get(user.user_id)
            return {
                connection_id: row?.connection_id,
                connected_since: row?.created_at,
                user: userSummary(user)
            }
        }).filter(c => c.connection_id)
    }
}

const listPendingReceivedRequests = async (userId) => {
    await ensureUserExists(userId)

    const rows = await Connection.findAll({
        where: {
            [Op.or]: [
                { addressee_id: userId },
                { recipient_id: userId },
                { receiver_id: userId }
            ],
            status: { [Op.in]: Connection.PENDING_STATUSES }
        },
        attributes: ['connection_id', 'requester_id', 'created_at'],
        order: [['created_at', 'DESC']]
    })

    const requesterIds = rows.map((row) => row.requester_id)
    const requesters = requesterIds.length
        ? await User.findAll({
            where: { user_id: { [Op.in]: [...new Set(requesterIds)] } },
            attributes: ['user_id', 'full_name', 'email', 'dp_url', 'industry', 'location']
        })
        : []

    const requesterMap = new Map(requesters.map((user) => [user.user_id, user]))

    return rows
        .map((row) => ({
            request_id: row.connection_id,
            created_at: row.created_at,
            requester: requesterMap.has(row.requester_id) ? userSummary(requesterMap.get(row.requester_id)) : null
        }))
        .filter((row) => row.requester)
}

const listPendingSentRequests = async (userId) => {
    await ensureUserExists(userId)

    const rows = await Connection.findAll({
        where: {
            requester_id: userId,
            status: { [Op.in]: Connection.PENDING_STATUSES }
        },
        attributes: ['connection_id', 'addressee_id', 'recipient_id', 'receiver_id', 'created_at'],
        order: [['created_at', 'DESC']]
    })

    const recipientIds = rows
        .map((row) => getRecipientId(row))
        .filter(Boolean)

    const recipients = recipientIds.length
        ? await User.findAll({
            where: { user_id: { [Op.in]: [...new Set(recipientIds)] } },
            attributes: ['user_id', 'full_name', 'email', 'dp_url', 'industry', 'location']
        })
        : []

    const recipientMap = new Map(recipients.map((user) => [user.user_id, user]))

    return rows
        .map((row) => {
            const recipientId = getRecipientId(row)
            return {
                request_id: row.connection_id,
                created_at: row.created_at,
                recipient: recipientMap.has(recipientId) ? userSummary(recipientMap.get(recipientId)) : null
            }
        })
        .filter((row) => row.recipient)
}

module.exports = {
    RelationshipError,
    followUser,
    unfollowUser,
    sendConnectionRequest,
    acceptConnectionRequest,
    rejectConnectionRequest,
    cancelConnectionRequest,
    removeConnection,
    removeFollower,
    searchUsers,
    listFollowing,
    listFollowers,
    listConnections,
    listPendingReceivedRequests,
    listPendingSentRequests
}
