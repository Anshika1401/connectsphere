const { DataTypes } = require('sequelize')
const db = require('../config/db')

const Connection = db.define('Connection', {
    connection_id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    requester_id:  { type: DataTypes.STRING(50), allowNull: false },
    addressee_id:  { type: DataTypes.STRING(50), allowNull: true },
    recipient_id:  { type: DataTypes.STRING(50), allowNull: true },
    // Backward-compatible alias column used by older code/data.
    receiver_id:   { type: DataTypes.STRING(50), allowNull: true },
    // Canonical sorted pair columns prevent duplicate rows for the same pair.
    user_low_id:   { type: DataTypes.STRING(50), allowNull: true },
    user_high_id:  { type: DataTypes.STRING(50), allowNull: true },
    status:        { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'pending' },
    created_at:    { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    updated_at:    { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, {
    indexes: [
        {
            unique: true,
            fields: ['user_low_id', 'user_high_id']
        },
        {
            fields: ['requester_id', 'status', 'created_at']
        },
        {
            fields: ['addressee_id', 'status', 'created_at']
        },
        {
            fields: ['recipient_id', 'status', 'created_at']
        },
        {
            fields: ['receiver_id', 'status', 'created_at']
        },
        {
            fields: ['status', 'user_low_id']
        },
        {
            fields: ['status', 'user_high_id']
        },
        {
            fields: ['created_at']
        }
    ],
    hooks: {
        beforeValidate: (connection) => {
            if (!connection.addressee_id && connection.recipient_id) {
                connection.addressee_id = connection.recipient_id
            }

            if (!connection.addressee_id && connection.receiver_id) {
                connection.addressee_id = connection.receiver_id
            }

            if (!connection.recipient_id && connection.addressee_id) {
                connection.recipient_id = connection.addressee_id
            }

            if (!connection.recipient_id && connection.receiver_id) {
                connection.recipient_id = connection.receiver_id
            }

            if (!connection.receiver_id && connection.addressee_id) {
                connection.receiver_id = connection.addressee_id
            }

            if (!connection.receiver_id && connection.recipient_id) {
                connection.receiver_id = connection.recipient_id
            }

            const addressee = connection.addressee_id || connection.recipient_id || connection.receiver_id
            if (connection.requester_id && addressee) {
                const sorted = [connection.requester_id, addressee].sort((a, b) => a.localeCompare(b))
                connection.user_low_id = sorted[0]
                connection.user_high_id = sorted[1]
            }

            if (connection.status) {
                const normalizedStatus = String(connection.status).toLowerCase()

                if (normalizedStatus === 'connected') {
                    connection.status = 'accepted'
                } else if (normalizedStatus === 'withdrawn') {
                    connection.status = 'rejected'
                } else if (['pending', 'accepted', 'rejected'].includes(normalizedStatus)) {
                    connection.status = normalizedStatus
                }
            }
        }
    },
    validate: {
        recipientRequired() {
            const recipient = this.addressee_id || this.recipient_id || this.receiver_id
            if (!recipient) {
                throw new Error('addressee_id is required')
            }
        },
        noSelfConnection() {
            const recipient = this.addressee_id || this.recipient_id || this.receiver_id
            if (this.requester_id && recipient && this.requester_id === recipient) {
                throw new Error('A user cannot connect with themselves')
            }
        },
        validStatus() {
            const allowedStatuses = ['pending', 'accepted', 'rejected', 'Pending', 'Connected', 'Rejected', 'Withdrawn']
            if (this.status && !allowedStatuses.includes(this.status)) {
                throw new Error('Invalid connection status value')
            }
        }
    },
    tableName: 'connections',
    timestamps: false
})

Connection.PENDING_STATUSES = ['pending', 'Pending']
Connection.ACCEPTED_STATUSES = ['accepted', 'Connected']
Connection.REJECTED_STATUSES = ['rejected', 'Rejected']

module.exports = Connection
