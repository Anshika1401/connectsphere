const express = require('express')
const router = express.Router()
const {
    getAdminStats,
    listAllUsers,
    listAllCompanies,
    getActivityLog,
    deleteUser,
    deleteCompany,
    createJobOpening,
    getJobApplications,
    updateApplicationStatus,
    listSkills,
    createSkill,
    listSkillCategories,
    createSkillCategory,
    updateSkillCategory,
    deleteSkillCategory,
    updateSkill,
    suggestSkillCategories,
    suggestSkills,
    deleteSkill
} = require('../controllers/adminController')
const authMiddleware = require('../middleware/authMiddleware')

// Dev-only skill management routes without auth
router.get('/dev/skill-categories', listSkillCategories)
router.get('/dev/skill-categories/suggest', suggestSkillCategories)
router.post('/dev/skill-categories', createSkillCategory)
router.put('/dev/skill-categories/:categoryId', updateSkillCategory)
router.delete('/dev/skill-categories/:categoryId', deleteSkillCategory)
router.get('/dev/skills', listSkills)
router.get('/dev/skills/suggest', suggestSkills)
router.post('/dev/skills', createSkill)
router.put('/dev/skills/:skillId', updateSkill)
router.delete('/dev/skills/:skillId', deleteSkill)

// Platform admin routes
router.get('/stats', authMiddleware, getAdminStats)
router.get('/users', authMiddleware, listAllUsers)
router.get('/companies', authMiddleware, listAllCompanies)
router.get('/activity-log', authMiddleware, getActivityLog)
router.delete('/users/:userId', authMiddleware, deleteUser)
router.delete('/companies/:companyId', authMiddleware, deleteCompany)
router.get('/skills', authMiddleware, listSkills)
router.post('/skills', authMiddleware, createSkill)

// Company admin routes - job management
router.post('/jobs/:companyId', authMiddleware, createJobOpening)
router.get('/applications/:jobId', authMiddleware, getJobApplications)
router.put('/applications/:applicationId/status', authMiddleware, updateApplicationStatus)

module.exports = router
