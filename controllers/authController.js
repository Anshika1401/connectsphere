const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const User = require('../models/User')
const Skill = require('../models/Skill')
const { Op } = require('sequelize')
const db = require('../config/db')

const register = async (req, res) => {
    try {
        const { username, full_name, email, phone, password } = req.body

        // Validation
        if (!username || !full_name || !email || !phone || !password) {
            return res.status(400).json({ error: 'All fields are required' })
        }

        // Validate username format
        if (username.length < 3) {
            return res.status(400).json({ error: 'Username must be at least 3 characters' })
        }

        if (!/^[a-zA-Z0-9_-]+$/.test(username)) {
            return res.status(400).json({ error: 'Username can only contain letters, numbers, underscore, and hyphen' })
        }

        // Check if username already exists
        const existingUserByUsername = await User.findOne({
            where: { user_id: username }
        })

        if (existingUserByUsername) {
            return res.status(400).json({ error: 'This username is already taken. Please choose another username.' })
        }

        // Check if email already exists
        const existingUserByEmail = await User.findOne({
            where: { email: email }
        })

        if (existingUserByEmail) {
            return res.status(400).json({ error: 'This email address is already registered. Please use a different email.' })
        }

        // Check if phone already exists
        const existingUserByPhone = await User.findOne({
            where: { phone: phone }
        })

        if (existingUserByPhone) {
            return res.status(400).json({ error: 'This phone number is already registered. Please use a different phone number.' })
        }

        // Hash password
        const salt = await bcrypt.genSalt(10)
        const hashedPassword = await bcrypt.hash(password, salt)

        // Create user with username as user_id
        const newUser = await User.create({
            user_id: username,
            full_name: full_name,
            email: email,
            phone: phone,
            password_hash: hashedPassword
        })

        // Generate JWT token
        const token = jwt.sign(
            { user_id: newUser.user_id, email: newUser.email },
            process.env.JWT_SECRET || 'your-secret-key',
            { expiresIn: '7d' }
        )

        res.status(201).json({
            message: 'User registered successfully',
            user: {
                user_id: newUser.user_id,
                full_name: newUser.full_name,
                email: newUser.email,
                phone: newUser.phone
            },
            token: token
        })
    } catch (err) {
        console.error('Registration error:', err)
        res.status(500).json({ error: 'Registration failed' })
    }
}

// Login user
const login = async (req, res) => {
    try {
        const { username, password } = req.body

        // Validation
        if (!username || !password) {
            return res.status(400).json({ error: 'Username and password are required' })
        }

        // Find user by username (user_id)
        const user = await User.findOne({
            where: { user_id: username }
        })

        if (!user) {
            return res.status(401).json({ error: 'Invalid username' })
        }

        // Compare password
        const passwordMatch = await bcrypt.compare(password, user.password_hash)

        if (!passwordMatch) {
            return res.status(401).json({ error: 'Invalid password' })
        }

        // Generate JWT token
        const token = jwt.sign(
            { user_id: user.user_id, email: user.email },
            process.env.JWT_SECRET || 'your-secret-key',
            { expiresIn: '7d' }
        )

        res.status(200).json({
            message: 'Login successful',
            user: {
                user_id: user.user_id,
                full_name: user.full_name,
                email: user.email,
                phone: user.phone
            },
            token: token
        })
    } catch (err) {
        console.error('Login error:', err)
        res.status(500).json({ error: 'Login failed' })
    }
}

// Get user profile
const getUserProfile = async (req, res) => {
    try {
        const userId = req.params.userId

        const user = await User.findByPk(userId)

        if (!user) {
            return res.status(404).json({ error: 'User not found' })
        }

        res.status(200).json({
            user_id: user.user_id,
            full_name: user.full_name,
            email: user.email,
            phone: user.phone,
            summary: user.summary,
            dp_url: user.dp_url,
            location: user.location,
            industry: user.industry,
            website_url: user.website_url,
            is_open_to_work: user.is_open_to_work
        })
    } catch (err) {
        console.error('Get user error:', err)
        res.status(500).json({ error: 'Failed to fetch user profile' })
    }
}

// Update user profile
const updateUserProfile = async (req, res) => {
    try {
        const userId = req.params.userId
        const { full_name, phone, dob, summary, location, industry, website_url, is_open_to_work } = req.body

        const user = await User.findByPk(userId)

        if (!user) {
            return res.status(404).json({ error: 'User not found' })
        }

        // Only allow users to update their own profile
        if (req.user && req.user.user_id !== userId) {
            return res.status(403).json({ error: 'Unauthorized' })
        }

        await user.update({
            full_name: full_name ?? user.full_name,
            phone: phone ?? user.phone,
            dob: dob ?? user.dob,
            summary: summary ?? user.summary,
            location: location ?? user.location,
            industry: industry ?? user.industry,
            website_url: website_url ?? user.website_url,
            is_open_to_work: is_open_to_work !== undefined ? is_open_to_work : user.is_open_to_work
        })

        res.status(200).json({
            message: 'Profile updated successfully',
            user: {
                user_id: user.user_id,
                full_name: user.full_name,
                email: user.email,
                summary: user.summary,
                location: user.location,
                industry: user.industry,
                website_url: user.website_url,
                is_open_to_work: user.is_open_to_work
            }
        })
    } catch (err) {
        console.error('Update user error:', err)
        res.status(500).json({ error: 'Failed to update profile' })
    }
}

// Update authenticated user's profile
const updateMyProfile = async (req, res) => {
    req.params.userId = req.user.user_id
    return updateUserProfile(req, res)
}

// Get authenticated user's profile
const getMyProfile = async (req, res) => {
    try {
        const user = await User.findByPk(req.user.user_id)

        if (!user) {
            return res.status(404).json({ error: 'User not found' })
        }

        return res.status(200).json({
            user: {
                user_id: user.user_id,
                full_name: user.full_name,
                dob: user.dob,
                email: user.email,
                phone: user.phone,
                summary: user.summary,
                dp_url: user.dp_url,
                dp_privacy: user.dp_privacy,
                location: user.location,
                industry: user.industry,
                website_url: user.website_url,
                is_open_to_work: user.is_open_to_work,
                open_to_work_roles: user.open_to_work_roles || [],
                open_to_work_locations: user.open_to_work_locations || []
            }
        })
    } catch (err) {
        console.error('Get my profile error:', err)
        return res.status(500).json({ error: 'Failed to fetch profile' })
    }
}

// Get a user's selected skills
const getUserSkills = async (req, res) => {
    try {
        const userId = req.params.userId

        if (req.user.user_id !== userId) {
            return res.status(403).json({ error: 'Unauthorized' })
        }

        const user = await User.findByPk(userId)
        if (!user) {
            return res.status(404).json({ error: 'User not found' })
        }

        const skills = await user.getSkills({
            attributes: ['skill_id', 'name', 'category'],
            joinTableAttributes: ['display_order', 'group_name']
        })

        const sortedSkills = skills.sort((a, b) => {
            const aOrder = a.UserSkill?.display_order ?? 0
            const bOrder = b.UserSkill?.display_order ?? 0
            return aOrder - bOrder
        })

        return res.status(200).json({ skills: sortedSkills })
    } catch (err) {
        console.error('Get user skills error:', err)
        return res.status(500).json({ error: 'Failed to fetch user skills' })
    }
}

// Replace user's skills with selected admin-defined skill IDs and save display order
const updateUserSkills = async (req, res) => {
    try {
        const userId = req.params.userId
        const { skill_ids = [], skill_items } = req.body

        if (req.user.user_id !== userId) {
            return res.status(403).json({ error: 'Unauthorized' })
        }

        if (skill_items !== undefined && !Array.isArray(skill_items)) {
            return res.status(400).json({ error: 'skill_items must be an array' })
        }

        if (skill_items === undefined && !Array.isArray(skill_ids)) {
            return res.status(400).json({ error: 'skill_ids must be an array of skill IDs' })
        }

        const user = await User.findByPk(userId)
        if (!user) {
            return res.status(404).json({ error: 'User not found' })
        }

        const normalizedSkillItems = Array.isArray(skill_items)
            ? skill_items
                .filter(item => item && item.skill_id)
                .map(item => ({
                    skill_id: item.skill_id,
                    group_name: typeof item.group_name === 'string' && item.group_name.trim()
                        ? item.group_name.trim().slice(0, 60)
                        : 'General'
                }))
            : skill_ids.map(skillId => ({ skill_id: skillId, group_name: 'General' }))

        const dedupedItems = []
        const seenSkillIds = new Set()
        for (const item of normalizedSkillItems) {
            if (seenSkillIds.has(item.skill_id)) continue
            seenSkillIds.add(item.skill_id)
            dedupedItems.push(item)
        }

        const uniqueSkillIds = dedupedItems.map(item => item.skill_id)
        const skills = uniqueSkillIds.length
            ? await Skill.findAll({ where: { skill_id: { [Op.in]: uniqueSkillIds } } })
            : []

        if (skills.length !== uniqueSkillIds.length) {
            return res.status(400).json({ error: 'One or more selected skills are invalid' })
        }

        // Use transaction to ensure data integrity
        const transaction = await db.transaction()
        try {
            // Delete existing
            await db.models.UserSkill.destroy({ where: { user_id: userId }, transaction })
            
            // Insert new in the order specified
            if (uniqueSkillIds.length > 0) {
                const userSkillsData = dedupedItems.map((item, index) => ({
                    user_id: userId,
                    skill_id: item.skill_id,
                    group_name: item.group_name,
                    display_order: index
                }))
                await db.models.UserSkill.bulkCreate(userSkillsData, { transaction })
            }
            await transaction.commit()
        } catch (tErr) {
            await transaction.rollback()
            throw tErr
        }

        const updatedSkills = await user.getSkills({
            attributes: ['skill_id', 'name', 'category'],
            joinTableAttributes: ['display_order', 'group_name']
        })

        const sortedSkills = updatedSkills.sort((a, b) => {
            const aOrder = a.UserSkill?.display_order ?? 0
            const bOrder = b.UserSkill?.display_order ?? 0
            return aOrder - bOrder
        })

        return res.status(200).json({
            message: 'Skills updated successfully',
            skills: sortedSkills
        })
    } catch (err) {
        console.error('Update user skills error:', err)
        return res.status(500).json({ error: 'Failed to update user skills' })
    }
}

module.exports = {
    register,
    login,
    getUserProfile,
    updateUserProfile,
    getMyProfile,
    updateMyProfile,
    getUserSkills,
    updateUserSkills
}
