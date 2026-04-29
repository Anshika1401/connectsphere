const { Application, User, Job, Skill } = require('../models')

class JobApplicationRepository {
    async createApplication(data) {
        try {
            return await Application.create(data)
        } catch (err) {
            throw new Error(`Create application failed: ${err.message}`)
        }
    }

    async getApplicationById(applicationId) {
        try {
            return await Application.findOne({
                where: { application_id: applicationId },
                include: [
                    { model: User, attributes: ['user_id', 'full_name', 'email', 'phone'], as: 'applicant' },
                    { model: Job, attributes: ['job_id', 'title', 'company_id'] },
                    { model: Skill, through: { attributes: [] }, as: 'skills' }
                ]
            })
        } catch (err) {
            throw new Error(`Get application failed: ${err.message}`)
        }
    }

    async getApplicationsByUser(userId) {
        try {
            return await Application.findAll({
                where: { user_id: userId },
                include: [
                    { model: Job, attributes: ['job_id', 'title', 'location', 'company_id'] },
                    { model: Skill, through: { attributes: [] }, as: 'skills' }
                ],
                order: [['applied_at', 'DESC']]
            })
        } catch (err) {
            throw new Error(`Get user applications failed: ${err.message}`)
        }
    }

    async getApplicationsByJob(jobId) {
        try {
            return await Application.findAll({
                where: { job_id: jobId },
                include: [
                    { model: User, attributes: ['user_id', 'full_name', 'email', 'phone'], as: 'applicant' },
                    { model: Skill, through: { attributes: [] }, as: 'skills' }
                ],
                order: [['applied_at', 'DESC']]
            })
        } catch (err) {
            throw new Error(`Get job applications failed: ${err.message}`)
        }
    }

    async updateApplicationStatus(applicationId, status) {
        try {
            await Application.update({ status }, { where: { application_id: applicationId } })
            return await this.getApplicationById(applicationId)
        } catch (err) {
            throw new Error(`Update application status failed: ${err.message}`)
        }
    }

    async deleteApplication(applicationId) {
        try {
            return await Application.destroy({ where: { application_id: applicationId } })
        } catch (err) {
            throw new Error(`Delete application failed: ${err.message}`)
        }
    }

    async checkApplicationExists(jobId, userId) {
        try {
            return await Application.findOne({
                where: { job_id: jobId, user_id: userId }
            })
        } catch (err) {
            throw new Error(`Check application exists failed: ${err.message}`)
        }
    }

    async addSkillToApplication(applicationId, skillId) {
        try {
            const application = await Application.findByPk(applicationId)
            if (!application) throw new Error('Application not found')
            await application.addSkill(skillId)
            return await this.getApplicationById(applicationId)
        } catch (err) {
            throw new Error(`Add skill to application failed: ${err.message}`)
        }
    }

    async updateApplicationResume(applicationId, resumeUrl) {
        try {
            await Application.update({ resume_url: resumeUrl }, { where: { application_id: applicationId } })
            return await this.getApplicationById(applicationId)
        } catch (err) {
            throw new Error(`Update resume failed: ${err.message}`)
        }
    }

    async getApplicationsByStatus(jobId, status) {
        try {
            return await Application.findAll({
                where: { job_id: jobId, status },
                include: [{ model: User, attributes: ['user_id', 'full_name', 'email'], as: 'applicant' }],
                order: [['applied_at', 'DESC']]
            })
        } catch (err) {
            throw new Error(`Get applications by status failed: ${err.message}`)
        }
    }
}

module.exports = new JobApplicationRepository()