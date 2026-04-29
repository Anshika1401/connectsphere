const Job = require('../models/Job')
const Application = require('../models/Application')
const Company = require('../models/Company')
const User = require('../models/User')
const Admin = require('../models/Admin')
const Skill = require('../models/Skill')
const SkillCategory = require('../models/SkillCategory')
const { Op, fn, col, where } = require('sequelize')

const isDevSkillRoute = (req) => req.originalUrl.includes('/api/admin/dev/')

// Verify if user is a platform admin
const isPlatformAdmin = async (userId) => {
    try {
        const admin = await Admin.findByPk(userId)
        return !!admin
    } catch (err) {
        return false
    }
}

// Get platform statistics
const getAdminStats = async (req, res) => {
    try {
        const userId = req.user.user_id

        // Check if user is platform admin
        const admin = await isPlatformAdmin(userId)
        if (!admin) {
            return res.status(403).json({ error: 'You are not authorized to access admin panel' })
        }

        const db = require('../config/db')

        // Get statistics
        const [users] = await db.query('SELECT COUNT(*) as count FROM Users')
        const [companies] = await db.query('SELECT COUNT(*) as count FROM Companies')
        const [jobs] = await db.query('SELECT COUNT(*) as count FROM Jobs')
        const [applications] = await db.query('SELECT COUNT(*) as count FROM applications')

        res.status(200).json({
            totalUsers: users[0].count,
            totalCompanies: companies[0].count,
            totalJobs: jobs[0].count,
            totalApplications: applications[0].count
        })
    } catch (err) {
        console.error('Get admin stats error:', err)
        res.status(500).json({ error: 'Failed to fetch admin statistics' })
    }
}

// List all users
const listAllUsers = async (req, res) => {
    try {
        const userId = req.user.user_id

        // Check if user is platform admin
        const admin = await isPlatformAdmin(userId)
        if (!admin) {
            return res.status(403).json({ error: 'You are not authorized to access admin panel' })
        }

        const { search = '', page = 1, limit = 10 } = req.query
        const offset = (page - 1) * limit

        const db = require('../config/db')
        let query = 'SELECT user_id, full_name, email, phone, location, industry, created_at FROM Users'
        const queryParams = []

        if (search) {
            query += ' WHERE full_name LIKE ? OR email LIKE ? OR location LIKE ?'
            const searchParam = `%${search}%`
            queryParams.push(searchParam, searchParam, searchParam)
        }

        // Get total count
        const [countResult] = await db.query(
            `SELECT COUNT(*) as total FROM Users ${search ? 'WHERE full_name LIKE ? OR email LIKE ? OR location LIKE ?' : ''}`,
            queryParams
        )

        query += ` LIMIT ${limit} OFFSET ${offset}`
        const [users] = await db.query(query, queryParams)

        res.status(200).json({
            total: countResult[0].total,
            pages: Math.ceil(countResult[0].total / limit),
            currentPage: parseInt(page),
            users: users
        })
    } catch (err) {
        console.error('List users error:', err)
        res.status(500).json({ error: 'Failed to fetch users' })
    }
}

// List all companies
const listAllCompanies = async (req, res) => {
    try {
        const userId = req.user.user_id

        // Check if user is platform admin
        const admin = await isPlatformAdmin(userId)
        if (!admin) {
            return res.status(403).json({ error: 'You are not authorized to access admin panel' })
        }

        const { search = '', industry = '', page = 1, limit = 10 } = req.query
        const offset = (page - 1) * limit

        const db = require('../config/db')
        let query = 'SELECT company_id, company_name, industry, website_url, created_at FROM Companies'
        const queryParams = []
        const whereConditions = []

        if (search) {
            whereConditions.push('company_name LIKE ?')
            queryParams.push(`%${search}%`)
        }

        if (industry) {
            whereConditions.push('industry LIKE ?')
            queryParams.push(`%${industry}%`)
        }

        if (whereConditions.length > 0) {
            query += ' WHERE ' + whereConditions.join(' AND ')
        }

        // Get total count
        const baseQuery = query.replace('SELECT company_id, company_name, industry, website_url, created_at FROM Companies', 'SELECT COUNT(*) as total FROM Companies')
        const [countResult] = await db.query(baseQuery, queryParams)

        query += ` LIMIT ${limit} OFFSET ${offset}`
        const [companies] = await db.query(query, queryParams)

        res.status(200).json({
            total: countResult[0].total,
            pages: Math.ceil(countResult[0].total / limit),
            currentPage: parseInt(page),
            companies: companies
        })
    } catch (err) {
        console.error('List companies error:', err)
        res.status(500).json({ error: 'Failed to fetch companies' })
    }
}

// Get activity log
const getActivityLog = async (req, res) => {
    try {
        const userId = req.user.user_id

        // Check if user is platform admin
        const admin = await isPlatformAdmin(userId)
        if (!admin) {
            return res.status(403).json({ error: 'You are not authorized to access admin panel' })
        }

        const { page = 1, limit = 20 } = req.query
        const offset = (page - 1) * limit

        const db = require('../config/db')

        // Get recent activities (user registrations, company creations, job postings, applications)
        const [activities] = await db.query(`
            SELECT 
                'User Registration' as activity, 
                full_name as description, 
                created_at 
            FROM Users 
            UNION ALL
            SELECT 
                'Company Created' as activity, 
                company_name as description, 
                created_at 
            FROM Companies
            UNION ALL
            SELECT 
                'Job Posted' as activity, 
                title as description, 
                opened_at as created_at 
            FROM Jobs
            UNION ALL
            SELECT 
                'Application Submitted' as activity, 
                CONCAT('Application #', application_id) as description, 
                applied_at as created_at 
            FROM applications
            ORDER BY created_at DESC
            LIMIT ${limit} OFFSET ${offset}
        `)

        res.status(200).json({
            currentPage: parseInt(page),
            activities: activities
        })
    } catch (err) {
        console.error('Get activity log error:', err)
        res.status(500).json({ error: 'Failed to fetch activity log' })
    }
}

// Delete a user
const deleteUser = async (req, res) => {
    try {
        const userId = req.user.user_id
        const userIdToDelete = req.params.userId

        // Check if user is platform admin
        const admin = await isPlatformAdmin(userId)
        if (!admin) {
            return res.status(403).json({ error: 'You are not authorized to perform this action' })
        }

        // Cannot delete self
        if (userId === userIdToDelete) {
            return res.status(400).json({ error: 'Cannot delete your own account' })
        }

        const db = require('../config/db')

        // Delete user and related data
        const user = await User.findByPk(userIdToDelete)
        if (!user) {
            return res.status(404).json({ error: 'User not found' })
        }

        // Delete applications
        await db.query('DELETE FROM applications WHERE user_id = ?', [userIdToDelete])

        // Delete user skills
        await db.query('DELETE FROM user_skills WHERE user_id = ?', [userIdToDelete])

        // Remove from company admin
        await db.query('DELETE FROM company_admin WHERE user_id = ?', [userIdToDelete])

        // Delete the user
        await user.destroy()

        res.status(200).json({ message: 'User deleted successfully' })
    } catch (err) {
        console.error('Delete user error:', err)
        res.status(500).json({ error: 'Failed to delete user' })
    }
}

// Delete a company
const deleteCompany = async (req, res) => {
    try {
        const userId = req.user.user_id
        const companyIdToDelete = req.params.companyId

        // Check if user is platform admin
        const admin = await isPlatformAdmin(userId)
        if (!admin) {
            return res.status(403).json({ error: 'You are not authorized to perform this action' })
        }

        const db = require('../config/db')

        // Find and delete company
        const company = await Company.findByPk(companyIdToDelete)
        if (!company) {
            return res.status(404).json({ error: 'Company not found' })
        }

        // Delete job applications first
        const jobs = await db.query('SELECT job_id FROM Jobs WHERE company_id = ?', [companyIdToDelete])
        for (const job of jobs[0]) {
            await db.query('DELETE FROM applications WHERE job_id = ?', [job.job_id])
            await db.query('DELETE FROM job_skills WHERE job_id = ?', [job.job_id])
        }

        // Delete jobs
        await db.query('DELETE FROM Jobs WHERE company_id = ?', [companyIdToDelete])

        // Delete company admins
        await db.query('DELETE FROM company_admin WHERE company_id = ?', [companyIdToDelete])

        // Delete the company
        await company.destroy()

        res.status(200).json({ message: 'Company deleted successfully' })
    } catch (err) {
        console.error('Delete company error:', err)
        res.status(500).json({ error: 'Failed to delete company' })
    }
}

// Create job opening
const createJobOpening = async (req, res) => {
    try {
        const userId = req.user.user_id
        const companyId = req.params.companyId
        const { title, summary, salary, industry, location, open_till } = req.body

        if (!title) {
            return res.status(400).json({ error: 'Job title is required' })
        }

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
            return res.status(403).json({ error: 'Not authorized to create jobs' })
        }

        const job = await Job.create({
            company_id: companyId,
            user_id: userId,
            title: title,
            summary: summary || '',
            salary: salary || '',
            industry: industry || '',
            location: location || '',
            open_till: open_till || null
        })

        res.status(201).json({
            message: 'Job opening created successfully',
            job: job
        })
    } catch (err) {
        console.error('Create job error:', err)
        res.status(500).json({ error: 'Failed to create job opening' })
    }
}

// Get job applications
const getJobApplications = async (req, res) => {
    try {
        const userId = req.user.user_id
        const jobId = req.params.jobId

        // Get job and check authorization
        const job = await Job.findByPk(jobId, {
            include: [
                {
                    model: Company,
                    as: 'company',
                    include: [
                        {
                            model: User,
                            as: 'admins',
                            where: { user_id: userId },
                            through: { attributes: [] }
                        }
                    ]
                }
            ]
        })

        if (!job || !job.company || job.company.admins.length === 0) {
            return res.status(403).json({ error: 'Not authorized' })
        }

        const applications = await Application.findAll({
            where: { job_id: jobId },
            include: [
                {
                    model: User,
                    as: 'applicant',
                    attributes: ['user_id', 'full_name', 'email', 'phone', 'summary', 'location']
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

// Update application status
const updateApplicationStatus = async (req, res) => {
    try {
        const userId = req.user.user_id
        const applicationId = req.params.applicationId
        const { status } = req.body

        const validStatuses = ['Pending', 'Applied', 'Rejected', 'Selected', 'In Process']
        if (!validStatuses.includes(status)) {
            return res.status(400).json({ error: 'Invalid status' })
        }

        // Get application with authorization check
        const application = await Application.findByPk(applicationId, {
            include: [
                {
                    model: Job,
                    as: 'job',
                    include: [
                        {
                            model: Company,
                            as: 'company',
                            include: [
                                {
                                    model: User,
                                    as: 'admins',
                                    where: { user_id: userId },
                                    through: { attributes: [] }
                                }
                            ]
                        }
                    ]
                }
            ]
        })

        if (!application || !application.job || !application.job.company || application.job.company.admins.length === 0) {
            return res.status(403).json({ error: 'Not authorized' })
        }

        application.status = status
        await application.save()

        res.status(200).json({
            message: 'Application status updated',
            application: application
        })
    } catch (err) {
        console.error('Update status error:', err)
        res.status(500).json({ error: 'Failed to update status' })
    }
}

// List skills (admin)
const listSkills = async (req, res) => {
    try {
        if (!isDevSkillRoute(req)) {
            const userId = req.user.user_id
            const admin = await isPlatformAdmin(userId)
            if (!admin) {
                return res.status(403).json({ error: 'You are not authorized to access admin panel' })
            }
        }

        const { search = '', category = '', categoryId = '' } = req.query
        const where = {}

        if (search) {
            where.name = { [Op.like]: `%${search}%` }
        }

        if (categoryId) {
            where.category_id = categoryId
        } else if (category) {
            where.category = category
        }

        const skills = await Skill.findAll({
            where,
            include: [
                {
                    model: SkillCategory,
                    as: 'skillCategory',
                    attributes: ['category_id', 'name'],
                    required: false
                }
            ],
            order: [['name', 'ASC']]
        })

        return res.status(200).json({
            skills: skills.map((skill) => ({
                skill_id: skill.skill_id,
                name: skill.name,
                category: skill.skillCategory?.name || skill.category,
                category_id: skill.category_id
            }))
        })
    } catch (err) {
        console.error('List skills error:', err)
        return res.status(500).json({ error: 'Failed to fetch skills' })
    }
}

// Create skill (admin)
const createSkill = async (req, res) => {
    try {
        if (!isDevSkillRoute(req)) {
            const userId = req.user.user_id
            const admin = await isPlatformAdmin(userId)
            if (!admin) {
                return res.status(403).json({ error: 'You are not authorized to access admin panel' })
            }
        }

        const { name, categoryId, category } = req.body
        const normalizedName = (name || '').trim()

        if (!normalizedName) {
            return res.status(400).json({ error: 'Skill name is required' })
        }

        if (!categoryId && !category) {
            return res.status(400).json({ error: 'categoryId or category is required' })
        }

        const existing = await Skill.findOne({
            where: where(fn('lower', col('name')), normalizedName.toLowerCase())
        })
        if (existing) {
            return res.status(409).json({ error: 'Skill already exists' })
        }

        let resolvedCategory = null

        if (categoryId) {
            resolvedCategory = await SkillCategory.findByPk(categoryId)
        } else if (category) {
            const normalizedCategoryName = category.trim()
            const [createdOrExisting] = await SkillCategory.findOrCreate({
                where: { name: normalizedCategoryName },
                defaults: { name: normalizedCategoryName }
            })
            resolvedCategory = createdOrExisting
        }

        if (!resolvedCategory) {
            return res.status(400).json({ error: 'Invalid categoryId supplied' })
        }

        const skill = await Skill.create({
            name: normalizedName,
            category: resolvedCategory.name,
            category_id: resolvedCategory.category_id
        })

        return res.status(201).json({
            message: 'Skill created successfully',
            skill
        })
    } catch (err) {
        console.error('Create skill error:', err)
        return res.status(500).json({ error: 'Failed to create skill' })
    }
}

// List skill categories
const listSkillCategories = async (req, res) => {
    try {
        const categories = await SkillCategory.findAll({
            order: [['name', 'ASC']]
        })

        return res.status(200).json({ categories })
    } catch (err) {
        console.error('List skill categories error:', err)
        return res.status(500).json({ error: 'Failed to fetch skill categories' })
    }
}

// Create a skill category
const createSkillCategory = async (req, res) => {
    try {
        const name = (req.body.name || '').trim()

        if (!name) {
            return res.status(400).json({ error: 'Category name is required' })
        }

        const existing = await SkillCategory.findOne({
            where: where(fn('lower', col('name')), name.toLowerCase())
        })
        if (existing) {
            return res.status(409).json({ error: 'Category already exists' })
        }

        const category = await SkillCategory.create({ name })
        return res.status(201).json({
            message: 'Category created successfully',
            category
        })
    } catch (err) {
        console.error('Create skill category error:', err)
        return res.status(500).json({ error: 'Failed to create skill category' })
    }
}

// Update a skill category name
const updateSkillCategory = async (req, res) => {
    try {
        const categoryId = req.params.categoryId
        const name = (req.body.name || '').trim()

        if (!name) {
            return res.status(400).json({ error: 'Category name is required' })
        }

        const category = await SkillCategory.findByPk(categoryId)
        if (!category) {
            return res.status(404).json({ error: 'Category not found' })
        }

        const duplicate = await SkillCategory.findOne({
            where: {
                category_id: { [Op.ne]: categoryId },
                [Op.and]: [where(fn('lower', col('name')), name.toLowerCase())]
            }
        })
        if (duplicate) {
            return res.status(409).json({ error: 'Category already exists' })
        }

        const oldName = category.name
        await category.update({ name })

        await Skill.update(
            { category: name },
            {
                where: {
                    [Op.or]: [{ category_id: categoryId }, { category: oldName }]
                }
            }
        )

        return res.status(200).json({
            message: 'Category updated successfully',
            category
        })
    } catch (err) {
        console.error('Update skill category error:', err)
        return res.status(500).json({ error: 'Failed to update skill category' })
    }
}

// Delete a skill category and all linked skills
const deleteSkillCategory = async (req, res) => {
    const transaction = await Skill.sequelize.transaction()

    try {
        const categoryId = req.params.categoryId
        const category = await SkillCategory.findByPk(categoryId, { transaction })

        if (!category) {
            await transaction.rollback()
            return res.status(404).json({ error: 'Category not found' })
        }

        const deletedSkillsCount = await Skill.destroy({
            where: {
                [Op.or]: [{ category_id: categoryId }, { category: category.name }]
            },
            transaction
        })

        await category.destroy({ transaction })
        await transaction.commit()

        return res.status(200).json({
            message: 'Category and related skills deleted successfully',
            deletedSkillsCount
        })
    } catch (err) {
        await transaction.rollback()
        console.error('Delete skill category error:', err)
        return res.status(500).json({ error: 'Failed to delete skill category' })
    }
}

// Update a skill to a different category and optionally update its name
const updateSkill = async (req, res) => {
    try {
        const skillId = req.params.skillId
        const categoryId = (req.body.categoryId || '').trim()
        const name = (req.body.name || '').trim()

        if (!categoryId && !name) {
            return res.status(400).json({ error: 'categoryId or name is required' })
        }

        const skill = await Skill.findByPk(skillId)
        if (!skill) {
            return res.status(404).json({ error: 'Skill not found' })
        }

        const updateData = {}

        if (name && name !== skill.name) {
            const existing = await Skill.findOne({
                where: where(fn('lower', col('name')), name.toLowerCase())
            })
            if (existing && existing.skill_id !== skillId) {
                return res.status(409).json({ error: 'Skill with this name already exists' })
            }
            updateData.name = name
        }

        if (categoryId) {
            const category = await SkillCategory.findByPk(categoryId)
            if (!category) {
                return res.status(404).json({ error: 'Category not found' })
            }
            updateData.category_id = category.category_id
            updateData.category = category.name
        }

        if (Object.keys(updateData).length > 0) {
            await skill.update(updateData)
        }

        return res.status(200).json({
            message: 'Skill updated successfully',
            skill: {
                skill_id: skill.skill_id,
                name: skill.name,
                category_id: skill.category_id,
                category: skill.category
            }
        })
    } catch (err) {
        console.error('Update skill error:', err)
        return res.status(500).json({ error: 'Failed to update skill' })
    }
}

// Suggest categories by partial name to avoid duplicates
const suggestSkillCategories = async (req, res) => {
    try {
        const q = (req.query.q || '').trim()
        if (!q) {
            return res.status(200).json({ categories: [] })
        }

        const categories = await SkillCategory.findAll({
            where: where(fn('lower', col('name')), { [Op.like]: `%${q.toLowerCase()}%` }),
            attributes: ['category_id', 'name'],
            order: [['name', 'ASC']],
            limit: 10
        })

        return res.status(200).json({ categories })
    } catch (err) {
        console.error('Suggest skill categories error:', err)
        return res.status(500).json({ error: 'Failed to fetch category suggestions' })
    }
}

// Suggest skills by partial name (optionally within a category)
const suggestSkills = async (req, res) => {
    try {
        const q = (req.query.q || '').trim()
        const categoryId = (req.query.categoryId || '').trim()

        if (!q) {
            return res.status(200).json({ skills: [] })
        }

        const whereClause = {
            [Op.and]: [where(fn('lower', col('Skill.name')), { [Op.like]: `%${q.toLowerCase()}%` })]
        }

        if (categoryId) {
            whereClause.category_id = categoryId
        }

        const skills = await Skill.findAll({
            where: whereClause,
            include: [
                {
                    model: SkillCategory,
                    as: 'skillCategory',
                    attributes: ['name'],
                    required: false
                }
            ],
            attributes: ['skill_id', 'name', 'category', 'category_id'],
            order: [['name', 'ASC']],
            limit: 10
        })

        return res.status(200).json({
            skills: skills.map((skill) => ({
                skill_id: skill.skill_id,
                name: skill.name,
                category: skill.skillCategory?.name || skill.category,
                category_id: skill.category_id
            }))
        })
    } catch (err) {
        console.error('Suggest skills error:', err)
        return res.status(500).json({ error: 'Failed to fetch skill suggestions' })
    }
}

// Delete a skill and its references
const deleteSkill = async (req, res) => {
    try {
        const skillId = req.params.skillId

        const skill = await Skill.findByPk(skillId)
        if (!skill) {
            return res.status(404).json({ error: 'Skill not found' })
        }

        // Delete the skill. Because we set onDelete: 'SET NULL' (or CASCADE),
        // the database will automatically handle the user_skills constraint.
        await skill.destroy()

        return res.status(200).json({
            message: 'Skill deleted successfully'
        })
    } catch (err) {
        console.error('Delete skill error:', err)
        return res.status(500).json({ error: 'Failed to delete skill' })
    }
}

module.exports = {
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
}
