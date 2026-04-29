const express = require('express')
const { Op, QueryTypes } = require('sequelize')
const Job = require('../models/Job')
const Application = require('../models/Application')
const User = require('../models/User')
const Company = require('../models/Company')
const db = require('../config/db')
const authMiddleware = require('../middleware/authMiddleware')
const {
    getCompanyJobs,
    createJob,
    updateJob,
    deleteJob,
    getJobApplications,
    updateApplicationStatus,
    getJobSkills,
    getAllSkills
} = require('../controllers/jobController')

const router = express.Router()

// Corporate discovery helpers
router.get('/skills/all', getAllSkills)
router.get('/:jobId/skills', getJobSkills)

// Company-scoped operations
router.get('/company/:companyId', authMiddleware, getCompanyJobs)
router.post('/create', authMiddleware, createJob)
router.put('/:jobId', authMiddleware, updateJob)
router.delete('/:jobId', authMiddleware, deleteJob)
router.get('/:jobId/applications', authMiddleware, getJobApplications)

// Support both styles to ease migration
router.put('/applications/:applicationId/status', authMiddleware, updateApplicationStatus)
router.put('/:applicationId/status', authMiddleware, updateApplicationStatus)

// Aggregate jobs for all companies the current user administrates
router.get('/company-jobs', authMiddleware, async (req, res) => {
    try {
        const adminCompanies = await db.query(
            'SELECT company_id FROM company_admin WHERE user_id = ?',
            { replacements: [req.user.user_id], type: QueryTypes.SELECT }
        )

        const companyIds = adminCompanies.map((row) => row.company_id)

        if (!companyIds.length) {
            return res.status(200).json({ jobs: [] })
        }

        const jobs = await Job.findAll({
            where: {
                company_id: {
                    [Op.in]: companyIds
                }
            },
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

        return res.status(200).json({ jobs })
    } catch (err) {
        console.error('Get corporate company jobs error:', err)
        return res.status(500).json({ error: 'Failed to fetch corporate jobs' })
    }
})

module.exports = router
