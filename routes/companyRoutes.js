const express = require('express')
const router = express.Router()
const {
    createCompany,
    getUserCompanies,
    getCompanyDetails,
    updateCompany,
    deleteCompany,
    addAdminToCompany,
    getCompanyJobs,
    getCompanyStats,
    getCompanyAdmins,
    removeCompanyAdmin,
    getAllCompanies
} = require('../controllers/companyController')
const authMiddleware = require('../middleware/authMiddleware')

// Public routes
router.get('/', getAllCompanies)

// Protected routes - need authentication
// IMPORTANT: Specific routes must come before generic :id routes
router.post('/', authMiddleware, createCompany)
router.get('/my-companies', authMiddleware, getUserCompanies)
router.post('/:companyId/admins', authMiddleware, addAdminToCompany)
router.get('/:companyId/admins', authMiddleware, getCompanyAdmins)
router.delete('/:companyId/admins/:adminId', authMiddleware, removeCompanyAdmin)
router.get('/:companyId/jobs', authMiddleware, getCompanyJobs)
router.get('/:companyId/stats', authMiddleware, getCompanyStats)
router.get('/:companyId', authMiddleware, getCompanyDetails)
router.put('/:companyId', authMiddleware, updateCompany)
router.delete('/:companyId', authMiddleware, deleteCompany)

module.exports = router
