const express = require('express')
const router = express.Router()
const { 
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
} = require('../controllers/jobController')
const authMiddleware = require('../middleware/authMiddleware')

// Public routes
router.get('/', getAllJobs)
router.get('/skills/all', getAllSkills)
router.get('/all-users', getAllUsers)

// Protected routes - need authentication
// Specific routes before generic :id routes
router.post('/apply', authMiddleware, applyToJob)
router.get('/my-applications', authMiddleware, getUserApplications)
router.post('/create', authMiddleware, createJob)
router.get('/company/:companyId', authMiddleware, getCompanyJobs)
router.get('/:jobId/applications', authMiddleware, getJobApplications)
router.get('/:jobId/skills', getJobSkills)
router.put('/:jobId', authMiddleware, updateJob)
router.delete('/:jobId', authMiddleware, deleteJob)
router.put('/:applicationId/status', authMiddleware, updateApplicationStatus)
router.delete('/:applicationId/withdraw', authMiddleware, withdrawApplication)

// Generic route - must be last
router.get('/:jobId', getJobById)

module.exports = router
