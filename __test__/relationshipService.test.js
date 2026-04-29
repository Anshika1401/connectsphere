process.env.NODE_ENV = 'test'
process.env.DB_DIALECT = 'sqlite'
process.env.SQLITE_STORAGE = ':memory:'
process.env.DB_LOGGING = 'false'

const db = require('../config/db')
require('../models/Associations')

const User = require('../models/User')
const Follow = require('../models/Follow')
const Connection = require('../models/Connection')
const relationshipService = require('../services/relationshipService')

const createUser = (userId, fullName) => {
    return User.create({
        user_id: userId,
        password_hash: 'hashed-password',
        full_name: fullName,
        email: `${userId}@example.com`,
        phone: userId.replace(/\D/g, '').padEnd(10, '0').slice(0, 10)
    })
}

const expectRelationshipError = async (promise, statusCode) => {
    await expect(promise).rejects.toMatchObject({
        name: 'RelationshipError',
        statusCode
    })
}

describe('relationshipService integration', () => {
    beforeAll(async () => {
        await db.authenticate()
        await db.sync({ force: true })
    })

    beforeEach(async () => {
        await db.sync({ force: true })
        await Promise.all([
            createUser('user-001', 'Alice Example'),
            createUser('user-002', 'Bob Example'),
            createUser('user-003', 'Cara Example'),
            createUser('user-004', 'Dev Example')
        ])
    })

    afterAll(async () => {
        await db.close()
    })

    test('follows, lists, and unfollows users', async () => {
        const firstFollow = await relationshipService.followUser('user-001', 'user-002')
        expect(firstFollow.created).toBe(true)

        const duplicateFollow = await relationshipService.followUser('user-001', 'user-002')
        expect(duplicateFollow.created).toBe(false)

        const following = await relationshipService.listFollowing('user-001')
        const followers = await relationshipService.listFollowers('user-002')

        expect(following).toHaveLength(1)
        expect(following[0].user.user_id).toBe('user-002')
        expect(followers).toHaveLength(1)
        expect(followers[0].user.user_id).toBe('user-001')

        const unfollow = await relationshipService.unfollowUser('user-001', 'user-002')
        expect(unfollow.unfollowed).toBe(true)

        const secondUnfollow = await relationshipService.unfollowUser('user-001', 'user-002')
        expect(secondUnfollow.unfollowed).toBe(false)
        expect(await Follow.count()).toBe(0)
    })

    test('sends and accepts connection requests with mutual follows', async () => {
        const request = await relationshipService.sendConnectionRequest('user-001', 'user-002')
        expect(request.created).toBe(true)
        expect(request.connection.status).toBe('pending')
        expect(await Follow.count({
            where: { follower_id: 'user-001', followee_id: 'user-002' }
        })).toBe(1)

        const sentRequests = await relationshipService.listPendingSentRequests('user-001')
        const receivedRequests = await relationshipService.listPendingReceivedRequests('user-002')
        expect(sentRequests).toHaveLength(1)
        expect(sentRequests[0].recipient.user_id).toBe('user-002')
        expect(receivedRequests).toHaveLength(1)
        expect(receivedRequests[0].requester.user_id).toBe('user-001')

        await expectRelationshipError(
            relationshipService.sendConnectionRequest('user-002', 'user-001'),
            409
        )

        const accepted = await relationshipService.acceptConnectionRequest(
            request.connection.connection_id,
            'user-002'
        )
        expect(accepted.alreadyAccepted).toBe(false)
        expect(accepted.connection.status).toBe('accepted')

        const connections = await relationshipService.listConnections('user-001')
        expect(connections).toHaveLength(1)
        expect(connections[0].user.user_id).toBe('user-002')
        expect(await Follow.count()).toBe(2)

        await expectRelationshipError(
            relationshipService.sendConnectionRequest('user-001', 'user-002'),
            409
        )
    })

    test('removes a connection and deletes both follow relationships', async () => {
        const request = await relationshipService.sendConnectionRequest('user-001', 'user-002')
        await relationshipService.acceptConnectionRequest(request.connection.connection_id, 'user-002')

        const removed = await relationshipService.removeConnection('user-001', 'user-002')
        expect(removed.removedConnection).toBe(true)
        expect(removed.removedFollowsCount).toBe(2)
        expect(await Connection.count()).toBe(0)
        expect(await Follow.count()).toBe(0)

        const connections = await relationshipService.listConnections('user-001')
        expect(connections).toHaveLength(0)

        const removedAgain = await relationshipService.removeConnection('user-001', 'user-002')
        expect(removedAgain.removedConnection).toBe(false)
    })

    test('rejects pending requests and allows a rejected request to be reopened', async () => {
        const request = await relationshipService.sendConnectionRequest('user-001', 'user-003')

        await expectRelationshipError(
            relationshipService.rejectConnectionRequest(request.connection.connection_id, 'user-001'),
            403
        )

        const rejected = await relationshipService.rejectConnectionRequest(
            request.connection.connection_id,
            'user-003'
        )
        expect(rejected.alreadyRejected).toBe(false)
        expect(rejected.connection.status).toBe('rejected')
        expect(await Follow.count({
            where: { follower_id: 'user-001', followee_id: 'user-003' }
        })).toBe(1)

        const rejectedAgain = await relationshipService.rejectConnectionRequest(
            request.connection.connection_id,
            'user-003'
        )
        expect(rejectedAgain.alreadyRejected).toBe(true)

        await expectRelationshipError(
            relationshipService.acceptConnectionRequest(request.connection.connection_id, 'user-003'),
            409
        )

        const reopened = await relationshipService.sendConnectionRequest('user-001', 'user-003')
        expect(reopened.created).toBe(false)
        expect(reopened.revived).toBe(true)
        expect(reopened.connection.status).toBe('pending')
    })

    test('cancels pending requests by requester only', async () => {
        const request = await relationshipService.sendConnectionRequest('user-002', 'user-003')

        await expectRelationshipError(
            relationshipService.cancelConnectionRequest(request.connection.connection_id, 'user-003'),
            403
        )

        const cancelled = await relationshipService.cancelConnectionRequest(
            request.connection.connection_id,
            'user-002'
        )
        expect(cancelled.cancelled).toBe(true)
        expect(cancelled.alreadyResolved).toBe(false)
        expect(await Connection.findByPk(request.connection.connection_id)).toBeNull()

        await expectRelationshipError(
            relationshipService.cancelConnectionRequest(request.connection.connection_id, 'user-002'),
            404
        )

        const newRequest = await relationshipService.sendConnectionRequest('user-002', 'user-003')
        expect(newRequest.created).toBe(true)
        expect(newRequest.connection.status).toBe('pending')
    })
})
