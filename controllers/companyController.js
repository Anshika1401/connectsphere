const Company = require('../models/Company')
const User = require('../models/User')
const Application = require('../models/Application')
const Job = require('../models/Job')

// Helper function to generate unique slug
const generateUniqueSlug = async (companyName) => {
    // Convert company name to slug (lowercase, replace spaces with hyphens, remove special chars)
    let slug = companyName
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '') // Remove special characters
        .replace(/\s+/g, '-') // Replace spaces with hyphens
        .replace(/-+/g, '-') // Replace multiple hyphens with single hyphen
        .replace(/^-+|-+$/g, '') // Remove hyphens from start and end

    // Ensure slug is not empty
    if (!slug) {
        slug = 'company'
    }

    // Check if slug already exists
    let uniqueSlug = slug
    let counter = 1
    let existingCompany = await Company.findByPk(uniqueSlug)

    while (existingCompany) {
        uniqueSlug = `${slug}-${counter}`
        counter++
        existingCompany = await Company.findByPk(uniqueSlug)
    }

    return uniqueSlug
}

// Create a new company
const createCompany = async (req, res) => {
    try {
        const userId = req.user.user_id
        const { full_name, handle, summary, industry, size, website_url } = req.body

        if (!full_name) {
            return res.status(400).json({ error: 'Company name is required' })
        }

        if (!handle) {
            return res.status(400).json({ error: 'Company handle is required' })
        }

        // Validate handle format
        if (!/^[a-z0-9-]+$/.test(handle)) {
            return res.status(400).json({ error: 'Company handle can only contain lowercase letters, numbers, and hyphens' })
        }

        if (handle.length < 3 || handle.length > 30) {
            return res.status(400).json({ error: 'Company handle must be 3-30 characters' })
        }

        // Check if already exists
        const existingCompany = await Company.findByPk(handle)
        if (existingCompany) {
            return res.status(400).json({ error: 'This company handle is already taken. Please choose another.' })
        }

        const company = await Company.create({
            handle: handle,
            full_name: full_name,
            summary: summary || '',
            industry: industry || '',
            size: size || '',
            website_url: website_url || ''
        })

        // Add creator as admin
        await company.addAdmins(userId)

        res.status(201).json({
            message: 'Company created successfully',
            company: company
        })
    } catch (err) {
        console.error('Create company error:', err)
        res.status(500).json({ error: 'Failed to create company' })
    }
}

// Get user's companies
const getUserCompanies = async (req, res) => {
    try {
        const userId = req.user.user_id
        const db = require('../config/db')

        const companies = await db.query(
            `SELECT DISTINCT c.* FROM companies c
             JOIN company_admin ca ON c.handle = ca.company_id
             WHERE ca.user_id = ?`,
            { replacements: [userId], type: require('sequelize').QueryTypes.SELECT }
        )

        res.status(200).json({ companies: companies })
    } catch (err) {
        console.error('Get companies error:', err)
        res.status(500).json({ error: 'Failed to fetch companies' })
    }
}

// Update company details
const updateCompany = async (req, res) => {
    try {
        const companyId = req.params.companyId
        const userId = req.user.user_id
        const { full_name, summary, industry, size, website_url } = req.body

        // Check if user is admin
        const db = require('../config/db')
        const adminCheck = await db.query(
            'SELECT * FROM company_admin WHERE company_id = ? AND user_id = ?',
            { replacements: [companyId, userId], type: require('sequelize').QueryTypes.SELECT }
        )

        if (!adminCheck || adminCheck.length === 0) {
            return res.status(403).json({ error: 'Not authorized' })
        }

        const company = await Company.findByPk(companyId)
        if (!company) {
            return res.status(404).json({ error: 'Company not found' })
        }

        if (full_name) company.full_name = full_name
        if (summary) company.summary = summary
        if (industry) company.industry = industry
        if (size) company.size = size
        if (website_url) company.website_url = website_url

        await company.save()

        res.status(200).json({
            message: 'Company updated successfully',
            company: company
        })
    } catch (err) {
        console.error('Update company error:', err)
        res.status(500).json({ error: 'Failed to update company' })
    }
}

// Delete company
const deleteCompany = async (req, res) => {
    try {
        const companyId = req.params.companyId
        const userId = req.user.user_id

        // Check if user is admin
        const db = require('../config/db')
        const adminCheck = await db.query(
            'SELECT * FROM company_admin WHERE company_id = ? AND user_id = ?',
            { replacements: [companyId, userId], type: require('sequelize').QueryTypes.SELECT }
        )

        if (!adminCheck || adminCheck.length === 0) {
            return res.status(403).json({ error: 'Not authorized' })
        }

        const company = await Company.findByPk(companyId)
        if (!company) {
            return res.status(404).json({ error: 'Company not found' })
        }

        await company.destroy()

        res.status(200).json({
            message: 'Company deleted successfully'
        })
    } catch (err) {
        console.error('Delete company error:', err)
        res.status(500).json({ error: 'Failed to delete company' })
    }
}

// Get company stats
const getCompanyStats = async (req, res) => {
    try {
        const companyId = req.params.companyId
        const userId = req.user.user_id

        // Check authorization
        const db = require('../config/db')
        const adminCheck = await db.query(
            'SELECT * FROM company_admin WHERE company_id = ? AND user_id = ?',
            { replacements: [companyId, userId], type: require('sequelize').QueryTypes.SELECT }
        )

        if (!adminCheck || adminCheck.length === 0) {
            return res.status(403).json({ error: 'Not authorized' })
        }

        const jobCount = await Job.count({ where: { company_id: companyId } })
        
        const applicantCount = await db.query(
            `SELECT COUNT(*) as count FROM applications a
             JOIN jobs j ON a.job_id = j.job_id
             WHERE j.company_id = ?`,
            { replacements: [companyId], type: require('sequelize').QueryTypes.SELECT }
        )

        res.status(200).json({
            jobCount: jobCount,
            applicantCount: applicantCount[0].count
        })
    } catch (err) {
        console.error('Get company stats error:', err)
        res.status(500).json({ error: 'Failed to fetch stats' })
    }
}

// Get company admins
const getCompanyAdmins = async (req, res) => {
    try {
        const companyId = req.params.companyId
        const userId = req.user.user_id

        // Check authorization
        const db = require('../config/db')
        const adminCheck = await db.query(
            'SELECT * FROM company_admin WHERE company_id = ? AND user_id = ?',
            { replacements: [companyId, userId], type: require('sequelize').QueryTypes.SELECT }
        )

        if (!adminCheck || adminCheck.length === 0) {
            return res.status(403).json({ error: 'Not authorized' })
        }

        const admins = await db.query(
            `SELECT ca.*, u.email FROM company_admin ca
             JOIN Users u ON ca.user_id = u.user_id
             WHERE ca.company_id = ?`,
            { replacements: [companyId], type: require('sequelize').QueryTypes.SELECT }
        )

        res.status(200).json({
            admins: admins
        })
    } catch (err) {
        console.error('Get company admins error:', err)
        res.status(500).json({ error: 'Failed to fetch admins' })
    }
}

// Remove admin from company
const removeCompanyAdmin = async (req, res) => {
    try {
        const companyId = req.params.companyId
        const adminId = req.params.adminId
        const userId = req.user.user_id

        // Check if requester is admin
        const db = require('../config/db')
        const adminCheck = await db.query(
            'SELECT * FROM company_admin WHERE company_id = ? AND user_id = ?',
            { replacements: [companyId, userId], type: require('sequelize').QueryTypes.SELECT }
        )

        if (!adminCheck || adminCheck.length === 0) {
            return res.status(403).json({ error: 'Not authorized' })
        }

        // Remove admin
        await db.query(
            'DELETE FROM company_admin WHERE company_id = ? AND admin_id = ?',
            { replacements: [companyId, adminId], type: require('sequelize').QueryTypes.DELETE }
        )

        res.status(200).json({
            message: 'Admin removed successfully'
        })
    } catch (err) {
        console.error('Remove admin error:', err)
        res.status(500).json({ error: 'Failed to remove admin' })
    }
}

// Get company details with jobs and applications
const getCompanyDetails = async (req, res) => {
    try {
        const companyId = req.params.companyId
        const userId = req.user.user_id

        const company = await Company.findByPk(companyId, {
            include: [
                {
                    model: User,
                    as: 'admins',
                    attributes: ['user_id', 'full_name', 'email'],
                    through: { attributes: [] }
                }
            ]
        })

        if (!company) {
            return res.status(404).json({ error: 'Company not found' })
        }

        // Check if user is admin
        const isAdmin = company.admins.some(admin => admin.user_id === userId)
        if (!isAdmin) {
            return res.status(403).json({ error: 'Not authorized' })
        }

        res.status(200).json(company)
    } catch (err) {
        console.error('Get company details error:', err)
        res.status(500).json({ error: 'Failed to fetch company details' })
    }
}

// Add admin to company
const addAdminToCompany = async (req, res) => {
    try {
        const companyId = req.params.companyId
        const userId = req.user.user_id
        const { email } = req.body

        if (!email) {
            return res.status(400).json({ error: 'Email is required' })
        }

        // Check if requester is admin
        const company = await Company.findByPk(companyId, {
            include: [
                {
                    model: User,
                    as: 'admins',
                    where: { user_id: userId },
                    through: { attributes: [] }
                }
            ]
        })

        if (!company || company.admins.length === 0) {
            return res.status(403).json({ error: 'Not authorized to manage this company' })
        }

        // Find user by email
        const newAdmin = await User.findOne({ where: { email: email } })

        if (!newAdmin) {
            return res.status(404).json({ error: 'User not found' })
        }

        // Check if already admin
        const existingAdmin = await company.hasAdmin(newAdmin)
        if (existingAdmin) {
            return res.status(400).json({ error: 'User is already an admin' })
        }

        // Add as admin
        await company.addAdmins(newAdmin)

        res.status(200).json({
            message: 'Admin added successfully',
            admin: {
                user_id: newAdmin.user_id,
                full_name: newAdmin.full_name,
                email: newAdmin.email
            }
        })
    } catch (err) {
        console.error('Add admin error:', err)
        res.status(500).json({ error: 'Failed to add admin' })
    }
}

// Get company jobs
const getCompanyJobs = async (req, res) => {
    try {
        const companyId = req.params.companyId
        const userId = req.user.user_id

        // Check authorization
        const company = await Company.findByPk(companyId, {
            include: [
                {
                    model: User,
                    as: 'admins',
                    where: { user_id: userId },
                    through: { attributes: [] }
                }
            ]
        })

        if (!company || company.admins.length === 0) {
            return res.status(403).json({ error: 'Not authorized' })
        }

        const jobs = await Job.findAll({
            where: { company_id: companyId },
            include: [
                {
                    model: Application,
                    as: 'applications',
                    include: [
                        {
                            model: User,
                            as: 'applicant',
                            attributes: ['user_id', 'full_name', 'email', 'phone']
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

// Get all companies (public)
const getAllCompanies = async (req, res) => {
    try {
        const limit = req.query.limit || 50
        const offset = (req.query.page - 1) * limit || 0

        const companies = await Company.findAndCountAll({
            attributes: ['company_id', 'full_name', 'summary', 'industry', 'size', 'logo_url', 'website_url'],
            limit: parseInt(limit),
            offset: parseInt(offset),
            order: [['created_at', 'DESC']]
        })

        res.status(200).json({
            total: companies.count,
            companies: companies.rows
        })
    } catch (err) {
        console.error('Get all companies error:', err)
        res.status(500).json({ error: 'Failed to fetch companies' })
    }
}

module.exports = {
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
}
