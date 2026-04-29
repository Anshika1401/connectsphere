const { User, Skill } = require('../models')
const db = require('../config/db')

class UserRepository {
    async createUser(data) {
        try {
            return await User.create(data)
        } catch (err) {
            throw new Error(`Create user failed: ${err.message}`)
        }
    }

    async getUserById(userId) {
        try {
            return await User.findOne({
                where: { user_id: userId },
                attributes: { exclude: ['password_hash'] },
                include: [{ model: Skill, through: { attributes: [] }, as: 'skills' }]
            })
        } catch (err) {
            throw new Error(`Get user failed: ${err.message}`)
        }
    }

    async getUserByEmail(email) {
        try {
            return await User.findOne({ where: { email } })
        } catch (err) {
            throw new Error(`Get user by email failed: ${err.message}`)
        }
    }

    async getUserByPhone(phone) {
        try {
            return await User.findOne({ where: { phone } })
        } catch (err) {
            throw new Error(`Get user by phone failed: ${err.message}`)
        }
    }

    async updateUser(userId, data) {
        try {
            await User.update(data, { where: { user_id: userId } })
            return await this.getUserById(userId)
        } catch (err) {
            throw new Error(`Update user failed: ${err.message}`)
        }
    }

    async deleteUser(userId) {
        try {
            return await User.destroy({ where: { user_id: userId } })
        } catch (err) {
            throw new Error(`Delete user failed: ${err.message}`)
        }
    }

    async addSkillToUser(userId, skillId) {
        try {
            const user = await User.findByPk(userId)
            if (!user) throw new Error('User not found')
            await user.addSkill(skillId)
            return await this.getUserById(userId)
        } catch (err) {
            throw new Error(`Add skill to user failed: ${err.message}`)
        }
    }

    async removeSkillFromUser(userId, skillId) {
        try {
            const user = await User.findByPk(userId)
            if (!user) throw new Error('User not found')
            await user.removeSkill(skillId)
            return await this.getUserById(userId)
        } catch (err) {
            throw new Error(`Remove skill from user failed: ${err.message}`)
        }
    }

    async getAllUsers() {
        try {
            return await User.findAll({
                attributes: { exclude: ['password_hash'] },
                order: [['created_at', 'DESC']]
            })
        } catch (err) {
            throw new Error(`Get all users failed: ${err.message}`)
        }
    }
}

module.exports = new UserRepository()