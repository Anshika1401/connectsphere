const { Skill } = require('../models')

class SkillRepository {
    async createSkill(name) {
        try {
            return await Skill.create({ name })
        } catch (err) {
            throw new Error(`Create skill failed: ${err.message}`)
        }
    }

    async getAllSkills() {
        try {
            return await Skill.findAll({ order: [['name', 'ASC']] })
        } catch (err) {
            throw new Error(`Get skills failed: ${err.message}`)
        }
    }

    async getSkillById(id) {
        try {
            return await Skill.findOne({ where: { id } })
        } catch (err) {
            throw new Error(`Get skill failed: ${err.message}`)
        }
    }

    async deleteSkill(id) {
        try {
            return await Skill.destroy({ where: { id } })
        } catch (err) {
            throw new Error(`Delete skill failed: ${err.message}`)
        }
    }
}

module.exports = new SkillRepository()