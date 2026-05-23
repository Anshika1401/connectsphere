const Job = require('../models/Job')
const Application = require('../models/Application')
const User = require('../models/User')
const Company = require('../models/Company')
const Skill = require('../models/Skill')
const { Op } = require('sequelize')
const { createNotification } = require('./notificationController')

// Get all jobs with pagination
const getAllJobs = async (req, res) => {
    try {
        const page = req.query.page || 1
        const limit = req.query.limit || 10
        const offset = (page - 1) * limit

        const jobs = await Job.findAndCountAll({
            include: [
                {
                    model: Company,
                    as: 'company',
                    attributes: ['handle', 'full_name', 'logo_url']
                }
            ],
            limit: parseInt(limit),
            offset: parseInt(offset),
            order: [['opened_at', 'DESC']]
        })

        res.status(200).json({
            total: jobs.count,
            pages: Math.ceil(jobs.count / limit),
            currentPage: page,
            jobs: jobs.rows
        })
    } catch (err) {
        console.error('Get jobs error:', err)
        res.status(500).json({ error: 'Failed to fetch jobs' })
    }
}

// Get job by ID
const getJobById = async (req, res) => {
    try {
        const jobId = req.params.jobId

        const job = await Job.findByPk(jobId, {
            include: [
                {
                    model: Company,
                    as: 'company',
                    attributes: ['handle', 'full_name', 'logo_url', 'website_url', 'industry']
                },
                {
                    model: Application,
                    as: 'applications',
                    attributes: ['application_id', 'status', 'applied_at'],
                    include: [
                        {
                            model: User,
                            as: 'applicant',
                            attributes: ['user_id', 'full_name', 'email']
                        }
                    ]
                }
            ]
        })

        if (!job) {
            return res.status(404).json({ error: 'Job not found' })
        }

        res.status(200).json(job)
    } catch (err) {
        console.error('Get job error:', err)
        res.status(500).json({ error: 'Failed to fetch job' })
    }
}

// Apply to a job
const applyToJob = async (req, res) => {
    try {
        const userId = req.user.user_id
        const jobId = req.body.job_id
        const requestedSkillIds = Array.isArray(req.body.skill_ids) ? req.body.skill_ids : []

        if (!jobId) {
            return res.status(400).json({ error: 'Job ID is required' })
        }

        // Check if job exists
        const job = await Job.findByPk(jobId)
        if (!job) {
            return res.status(404).json({ error: 'Job not found' })
        }

        // Check if already applied
        const existingApplication = await Application.findOne({
            where: {
                job_id: jobId,
                user_id: userId
            }
        })

        if (existingApplication) {
            return res.status(400).json({ error: 'You have already applied for this job' })
        }

        // Create application
        const application = await Application.create({
            job_id: jobId,
            user_id: userId,
            status: 'Applied'
        })

        // Attach validated skill references to the application.
        const uniqueRequestedIds = [...new Set(requestedSkillIds)]
        let skillsToAttach = []

        if (uniqueRequestedIds.length > 0) {
            skillsToAttach = await Skill.findAll({
                where: { skill_id: { [Op.in]: uniqueRequestedIds } }
            })

            if (skillsToAttach.length !== uniqueRequestedIds.length) {
                return res.status(400).json({ error: 'One or more selected skills are invalid' })
            }
        } else {
            const applicant = await User.findByPk(userId)
            if (applicant) {
                skillsToAttach = await applicant.getSkills({
                    attributes: ['skill_id'],
                    joinTableAttributes: []
                })
            }
        }

        if (skillsToAttach.length > 0) {
            await application.addSkills(skillsToAttach)
        }

        res.status(201).json({
            message: 'Application submitted successfully',
            application: application
        })

        // Notify company admins about new application (fire-and-forget)
        try {
            const jobWithCompany = await Job.findByPk(jobId, { include: [{ model: Company, as: 'company' }] })
            const applicant = await User.findByPk(userId, { attributes: ['full_name'] })
            if (jobWithCompany) {
                const db = require('../config/db')
                const admins = await db.query(
                    'SELECT user_id FROM company_admin WHERE company_id = ?',
                    { replacements: [jobWithCompany.company_id], type: require('sequelize').QueryTypes.SELECT }
                )
                const applicantName = applicant ? applicant.full_name : 'Someone'
                for (const admin of admins) {
                    await createNotification({
                        user_id: admin.user_id,
                        actor_id: userId,
                        type: 'job_application',
                        message: `${applicantName} applied for "${jobWithCompany.title}"`,
                        reference_id: application.application_id
                    })
                }
                // Also notify the applicant
                await createNotification({
                    user_id: userId,
                    actor_id: userId,
                    type: 'job_application',
                    message: `Your application for "${jobWithCompany.title}" at ${jobWithCompany.company ? jobWithCompany.company.full_name : ''} was submitted successfully`,
                    reference_id: application.application_id
                })
            }
        } catch (notifErr) {
            console.error('Notification error (non-fatal):', notifErr)
        }
    } catch (err) {
        console.error('Apply to job error:', err)
        res.status(500).json({ error: 'Failed to apply for job' })
    }
}

// Get user's applications
const getUserApplications = async (req, res) => {
    try {
        const userId = req.user.user_id

        const applications = await Application.findAll({
            where: { user_id: userId },
            include: [
                {
                    model: Job,
                    as: 'job',
                    attributes: ['job_id', 'title', 'company_id', 'location', 'salary'],
                    include: [
                        {
                            model: Company,
                            as: 'company',
                            attributes: ['handle', 'full_name', 'logo_url']
                        }
                    ]
                }
            ],
            order: [['applied_at', 'DESC']]
        })

        res.status(200).json(applications)
    } catch (err) {
        console.error('Get applications error:', err)
        res.status(500).json({ error: 'Failed to fetch applications' })
    }
}

// Get jobs for a specific company
const getCompanyJobs = async (req, res) => {
    try {
        const userId = req.user.user_id
        const companyId = req.params.companyId

        // Verify user is admin of the company
        const db = require('../config/db')
        const adminCheck = await db.query(
            'SELECT * FROM company_admin WHERE user_id = ? AND company_id = ?',
            { replacements: [userId, companyId], type: require('sequelize').QueryTypes.SELECT }
        )

        if (adminCheck.length === 0) {
            return res.status(403).json({ error: 'You are not authorized to view this company\'s jobs' })
        }

        const jobs = await Job.findAll({
            where: { company_id: companyId },
            include: [
                {
                    model: Company,
                    as: 'company',
                    attributes: ['handle', 'full_name', 'logo_url']
                },
                {
                    model: Application,
                    as: 'applications',
                    attributes: ['application_id', 'status', 'applied_at', 'user_id'],
                    include: [
                        {
                            model: User,
                            as: 'applicant',
                            attributes: ['user_id', 'full_name', 'email']
                        }
                    ]
                }
            ],
            order: [['opened_at', 'DESC']]
        })

        res.status(200).json(jobs)
    } catch (err) {
        console.error('Get company jobs error:', err)
        res.status(500).json({ error: 'Failed to fetch company jobs' })
    }
}

// Create a new job
const createJob = async (req, res) => {
    try {
        const userId = req.user.user_id
        const { company_id, title, summary, location, salary, industry } = req.body

        console.log('CreateJob received body:', req.body);
        console.log('CreateJob validation - company_id:', company_id, 'title:', title, 'summary:', summary, 'location:', location);

        if (!company_id || !title || !summary || !location) {
            console.log('Validation failed - missing required fields');
            return res.status(400).json({ error: 'Company ID, title, summary, and location are required' })
        }

        // Verify user is admin of the company or owner
        const Company = require('../models/Company')
        const company = await Company.findByPk(company_id)
        
        if (!company) {
            console.log('Company not found:', company_id);
            return res.status(404).json({ error: 'Company not found' })
        }

        // For now, allow any authenticated user to create jobs for their company
        // In a real app, you'd check if user is an admin of the company

        console.log('Creating job for company:', company_id);

        // Create the job
        const job = await Job.create({
            company_id,
            user_id: userId,
            title,
            summary,
            location,
            salary,
            industry,
            opened_at: new Date()
        })

        console.log('Job created:', job.job_id);

        res.status(201).json({
            message: 'Job created successfully',
            data: job
        })
    } catch (err) {
        console.error('Create job error:', err)
        res.status(500).json({ error: 'Failed to create job' })
    }
}

// Update a job
const updateJob = async (req, res) => {
    try {
        const userId = req.user.user_id
        const jobId = req.params.jobId
        const { title, description, location, salary, industry, job_type, required_skills } = req.body

        // Get job and verify user is company admin
        const job = await Job.findByPk(jobId)
        if (!job) {
            return res.status(404).json({ error: 'Job not found' })
        }

        const db = require('../config/db')
        const adminCheck = await db.query(
            'SELECT * FROM company_admin WHERE user_id = ? AND company_id = ?',
            { replacements: [userId, job.company_id], type: require('sequelize').QueryTypes.SELECT }
        )

        if (adminCheck.length === 0) {
            return res.status(403).json({ error: 'You are not authorized to update this job' })
        }

        // Update job fields
        if (title) job.title = title
        if (description) job.description = description
        if (location) job.location = location
        if (salary !== undefined) job.salary = salary
        if (industry) job.industry = industry
        if (job_type) job.job_type = job_type

        await job.save()

        // Update skills if provided
        if (required_skills && Array.isArray(required_skills)) {
            // Delete old skills
            await db.query('DELETE FROM job_skills WHERE job_id = ?', { replacements: [jobId], type: require('sequelize').QueryTypes.DELETE })
            
            // Add new skills
            if (required_skills.length > 0) {
                const Skill = require('../models/Skill')
                for (const skillName of required_skills) {
                    const [skill] = await Skill.findOrCreate({
                        where: { skill_name: skillName }
                    })
                    await db.query(
                        'INSERT INTO job_skills (job_id, skill_id, createdAt) VALUES (?, ?, ?)',
                        { replacements: [jobId, skill.skill_id, new Date()], type: require('sequelize').QueryTypes.INSERT }
                    )
                }
            }
        }

        res.status(200).json({
            message: 'Job updated successfully',
            job: job
        })
    } catch (err) {
        console.error('Update job error:', err)
        res.status(500).json({ error: 'Failed to update job' })
    }
}

// Delete a job
const deleteJob = async (req, res) => {
    try {
        const userId = req.user.user_id
        const jobId = req.params.jobId

        // Get job and verify user is company admin
        const job = await Job.findByPk(jobId)
        if (!job) {
            return res.status(404).json({ error: 'Job not found' })
        }

        const db = require('../config/db')
        const adminCheck = await db.query(
            'SELECT * FROM company_admin WHERE user_id = ? AND company_id = ?',
            { replacements: [userId, job.company_id], type: require('sequelize').QueryTypes.SELECT }
        )

        if (adminCheck.length === 0) {
            return res.status(403).json({ error: 'You are not authorized to delete this job' })
        }

        // Delete job skills and applications first
        await db.query('DELETE FROM job_skills WHERE job_id = ?', { replacements: [jobId], type: require('sequelize').QueryTypes.DELETE })
        await db.query('DELETE FROM applications WHERE job_id = ?', { replacements: [jobId], type: require('sequelize').QueryTypes.DELETE })

        // Delete the job
        await job.destroy()

        res.status(200).json({ message: 'Job deleted successfully' })
    } catch (err) {
        console.error('Delete job error:', err)
        res.status(500).json({ error: 'Failed to delete job' })
    }
}

// Get applications for a specific job
const getJobApplications = async (req, res) => {
    try {
        const userId = req.user.user_id
        const jobId = req.params.jobId

        // Get job and verify user is company admin
        const job = await Job.findByPk(jobId)
        if (!job) {
            return res.status(404).json({ error: 'Job not found' })
        }

        const db = require('../config/db')
        const adminCheck = await db.query(
            'SELECT * FROM company_admin WHERE user_id = ? AND company_id = ?',
            { replacements: [userId, job.company_id], type: require('sequelize').QueryTypes.SELECT }
        )

        if (adminCheck.length === 0) {
            return res.status(403).json({ error: 'You are not authorized to view applications for this job' })
        }

        const applications = await Application.findAll({
            where: { job_id: jobId },
            include: [
                {
                    model: User,
                    as: 'applicant',
                    attributes: ['user_id', 'full_name', 'email', 'phone', 'location']
                },
                {
                    model: Job,
                    as: 'job',
                    attributes: ['job_id', 'title']
                }
            ],
            order: [['applied_at', 'DESC']]
        })

        res.status(200).json(applications)
    } catch (err) {
        console.error('Get job applications error:', err)
        res.status(500).json({ error: 'Failed to fetch job applications' })
    }
}

// Update application status
const updateApplicationStatus = async (req, res) => {
    try {
        const userId = req.user.user_id
        const applicationId = req.params.applicationId
        const { status } = req.body

        if (!status || !['Pending', 'Applied', 'Rejected', 'Selected'].includes(status)) {
            return res.status(400).json({ error: 'Valid status is required (Pending, Applied, Rejected, Selected)' })
        }

        // Get application and job to verify authorization
        const application = await Application.findByPk(applicationId, {
            include: [
                {
                    model: Job,
                    as: 'job'
                }
            ]
        })

        if (!application) {
            return res.status(404).json({ error: 'Application not found' })
        }

        const db = require('../config/db')
        const adminCheck = await db.query(
            'SELECT * FROM company_admin WHERE user_id = ? AND company_id = ?',
            { replacements: [userId, application.job.company_id], type: require('sequelize').QueryTypes.SELECT }
        )

        if (adminCheck.length === 0) {
            return res.status(403).json({ error: 'You are not authorized to update this application' })
        }

        application.status = status
        await application.save()

        // Notify applicant of status change
        try {
            const jobTitle = application.job ? application.job.title : 'your job'
            await createNotification({
                user_id: application.user_id,
                actor_id: userId,
                type: 'application_update',
                message: `Your application for "${jobTitle}" has been updated to: ${status}`,
                reference_id: applicationId
            })
        } catch (notifErr) {
            console.error('Status notification error (non-fatal):', notifErr)
        }

        res.status(200).json({
            message: 'Application status updated successfully',
            application: application
        })
    } catch (err) {
        console.error('Update application status error:', err)
        res.status(500).json({ error: 'Failed to update application status' })
    }
}

// Withdraw application
const withdrawApplication = async (req, res) => {
    try {
        const userId = req.user.user_id
        const applicationId = req.params.applicationId

        // Verify application belongs to user
        const application = await Application.findByPk(applicationId)
        if (!application) {
            return res.status(404).json({ error: 'Application not found' })
        }

        if (application.user_id !== userId) {
            return res.status(403).json({ error: 'You are not authorized to withdraw this application' })
        }

        await application.destroy()

        res.status(200).json({ message: 'Application withdrawn successfully' })
    } catch (err) {
        console.error('Withdraw application error:', err)
        res.status(500).json({ error: 'Failed to withdraw application' })
    }
}

// Get all users
const getAllUsers = async (req, res) => {
    try {
        const users = await User.findAll({
            attributes: ['user_id', 'full_name', 'email', 'industry', 'summary', 'is_open_to_work'],
            limit: 50
        })

        res.status(200).json({ users: users })
    } catch (err) {
        console.error('Get all users error:', err)
        res.status(500).json({ error: 'Failed to fetch users' })
    }
}

// Get all skills
const getAllSkills = async (req, res) => {
    try {
        const { search = '', category = '' } = req.query
        const where = {}

        if (search) {
            where.name = { [Op.like]: `%${search}%` }
        }

        if (category) {
            where.category = category
        }

        const skills = await Skill.findAll({
            where,
            attributes: ['skill_id', 'name', 'category'],
            order: [['name', 'ASC']]
        })

        res.status(200).json({ 
            data: skills,
            total: skills.length 
        })
    } catch (err) {
        console.error('Get all skills error:', err)
        res.status(500).json({ error: 'Failed to fetch skills' })
    }
}

// Get skills for a specific job
const getJobSkills = async (req, res) => {
    try {
        const jobId = req.params.jobId
        const db = require('../config/db')

        const skills = await db.query(
            `SELECT s.skill_id, s.name FROM skills s
             JOIN job_skills js ON s.skill_id = js.skill_id
             WHERE js.job_id = ?`,
            { replacements: [jobId], type: require('sequelize').QueryTypes.SELECT }
        )

        res.status(200).json({ 
            data: skills,
            total: skills.length 
        })
    } catch (err) {
        console.error('Get job skills error:', err)
        res.status(500).json({ error: 'Failed to fetch job skills' })
    }
}

module.exports = {
    getAllJobs,
    getJobById,
    applyToJob,
    getUserApplications,
    getCompanyJobs,
    createJob,
    updateJob,
    deleteJob,
    getJobApplications,
    updateApplicationStatus,
    withdrawApplication,
    getAllUsers,
    getAllSkills,
    getJobSkills
}
