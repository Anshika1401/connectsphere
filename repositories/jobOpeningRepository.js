const { Job, Skill, Company, User } = require('../models')
const { Op } = require('sequelize')

class JobOpeningRepository {
    async createJob(data) {
        try {
            return await Job.create(data)
        } catch (err) {
            throw new Error(`Create job failed: ${err.message}`)
        }
    }

    async getJobById(jobId) {
        try {
            return await Job.findOne({
                where: { job_id: jobId },
                include: [
                    { model: Skill, through: { attributes: [] }, as: 'skills' },
                    { model: Company, attributes: ['company_id', 'full_name', 'logo_url'] },
                    { model: User, attributes: ['user_id', 'full_name'] }
                ]
            })
        } catch (err) {
            throw new Error(`Get job failed: ${err.message}`)
        }
    }

    async getAllJobs() {
        try {
            return await Job.findAll({
                include: [
                    { model: Skill, through: { attributes: [] }, as: 'skills' },
                    { model: Company, attributes: ['company_id', 'full_name', 'logo_url'] }
                ],
                order: [['opened_at', 'DESC']]
            })
        } catch (err) {
            throw new Error(`Get all jobs failed: ${err.message}`)
        }
    }

    async getJobsByCompany(companyId) {
        try {
            return await Job.findAll({
                where: { company_id: companyId },
                include: [{ model: Skill, through: { attributes: [] }, as: 'skills' }],
                order: [['opened_at', 'DESC']]
            })
        } catch (err) {
            throw new Error(`Get company jobs failed: ${err.message}`)
        }
    }

    async updateJob(jobId, data) {
        try {
            await Job.update(data, { where: { job_id: jobId } })
            return await this.getJobById(jobId)
        } catch (err) {
            throw new Error(`Update job failed: ${err.message}`)
        }
    }

    async deleteJob(jobId) {
        try {
            return await Job.destroy({ where: { job_id: jobId } })
        } catch (err) {
            throw new Error(`Delete job failed: ${err.message}`)
        }
    }

    async addSkillToJob(jobId, skillId) {
        try {
            const job = await Job.findByPk(jobId)
            if (!job) throw new Error('Job not found')
            await job.addSkill(skillId)
            return await this.getJobById(jobId)
        } catch (err) {
            throw new Error(`Add skill to job failed: ${err.message}`)
        }
    }

    async removeSkillFromJob(jobId, skillId) {
        try {
            const job = await Job.findByPk(jobId)
            if (!job) throw new Error('Job not found')
            await job.removeSkill(skillId)
            return await this.getJobById(jobId)
        } catch (err) {
            throw new Error(`Remove skill from job failed: ${err.message}`)
        }
    }

    async getActiveJobs() {
        try {
            const now = new Date()
            return await Job.findAll({
                where: {
                    [Op.and]: [
                        { opened_at: { [Op.lte]: now } },
                        { open_till: { [Op.gte]: now } }
                    ]
                },
                include: [
                    { model: Skill, through: { attributes: [] }, as: 'skills' },
                    { model: Company, attributes: ['company_id', 'full_name', 'logo_url'] }
                ],
                order: [['opened_at', 'DESC']]
            })
        } catch (err) {
            throw new Error(`Get active jobs failed: ${err.message}`)
        }
    }
}

module.exports = new JobOpeningRepository()