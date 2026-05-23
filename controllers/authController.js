const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const User = require('../models/User')
const Skill = require('../models/Skill')
const { Op } = require('sequelize')
const db = require('../config/db')
const OtpVerification = require('../models/OtpVerification')
const transporter = require('../config/mailer')

// Generates a random 6-digit OTP string
function generateOtp() {
    return Math.floor(100000 + Math.random() * 900000).toString()
}

// Sends OTP email to user
async function sendOtpEmail(toEmail, otpCode) {
    await transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to: toEmail,
        subject: 'Your Verification Code',
        text: `Your OTP is: ${otpCode}. It expires in 1 minute.`,
        html: `<p>Your verification code is: <strong style="font-size:24px;">${otpCode}</strong></p><p>This code expires in <strong>1 minute</strong>.</p>`
    })
}

// Sends password reset OTP email to user
async function sendResetOtpEmail(toEmail, otpCode) {
    await transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to: toEmail,
        subject: 'Your Password Reset Code — ConnectSphere',
        text: `Your password reset code is: ${otpCode}. It expires in 10 minutes. If you did not request this, ignore this email.`,
        html: `
          <p>You requested a password reset for your ConnectSphere account.</p>
          <p>Your reset code is: <strong style="font-size:28px;letter-spacing:6px;">${otpCode}</strong></p>
          <p>This code expires in <strong>10 minutes</strong>.</p>
          <p style="color:#666;font-size:12px;">If you did not request this, you can safely ignore this email.</p>
        `
    })
}

const register = async (req, res) => {
    try {
        const { username, full_name, email, phone, password, account_type } = req.body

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
            password_hash: hashedPassword,
            account_type: (account_type === 'business') ? 'business' : 'student'
        })

        // Generate OTP
        const otpCode = generateOtp()
        const expiresAt = new Date(Date.now() + 60 * 1000) // 1 minute from now

        // Save OTP to database
        await OtpVerification.create({
            user_id: newUser.user_id,
            otp_code: otpCode,
            expires_at: expiresAt,
            failed_attempts: 0,
            is_used: false,
            regen_count: 0,
            regen_window_start: new Date()
        })

        // Send OTP email
        await sendOtpEmail(newUser.email, otpCode)

        res.status(200).json({
            message: 'Account created. Please verify your email.',
            user_id: newUser.user_id
        })
    } catch (err) {
        console.error('Registration error:', err)
        if (err.message && err.message.includes('Email send failed')) {
            console.error('Email send failed:', err)
        }
        res.status(500).json({ error: 'Registration failed' })
    }
}

// Internal login helper
async function performLogin(req, res, requiredRole) {
    try {
        const { username, password } = req.body

        if (!username || !password) {
            return res.status(400).json({ error: 'Username and password are required' })
        }

        // Find user by username or email
        const user = await User.findOne({
            where: { [Op.or]: [{ user_id: username }, { email: username }] }
        })

        if (!user) {
            return res.status(401).json({ error: 'Invalid username or password' })
        }

        if (!user.password_hash) {
            return res.status(401).json({ 
                error: 'Invalid username or password. If you signed up with OAuth, please use that provider to log in.' 
            })
        }

        const passwordMatch = await bcrypt.compare(password, user.password_hash)
        if (!passwordMatch) {
            return res.status(401).json({ error: 'Invalid username or password' })
        }

        // Role-based access enforcement
        if (requiredRole === 'business' && user.account_type !== 'business') {
            return res.status(403).json({ error: 'This account is not a business account. Please use the student login instead.' })
        }
        if (requiredRole === 'student' && user.account_type === 'business') {
            return res.status(403).json({ error: 'This is a business account. Please use the business portal to sign in.' })
        }

        if (!process.env.JWT_SECRET) {
            throw new Error('JWT_SECRET environment variable is not set')
        }

        const token = jwt.sign(
            { user_id: user.user_id, email: user.email, profile_complete: true, account_type: user.account_type },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        )

        res.status(200).json({
            message: 'Login successful',
            user: {
                user_id: user.user_id,
                full_name: user.full_name,
                email: user.email,
                phone: user.phone,
                account_type: user.account_type
            },
            token: token
        })
    } catch (err) {
        console.error('Login error:', err)
        res.status(500).json({ error: 'Login failed' })
    }
}

// Login user (supports both email/password and OAuth users with password)
const login = (req, res) => performLogin(req, res, 'student')
const loginBusiness = (req, res) => performLogin(req, res, 'business')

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

// Verify OTP code
const verifyOtp = async (req, res) => {
    try {
        const { user_id, otp_code } = req.body

        // a) Validate inputs
        if (!user_id || !otp_code) {
            return res.status(400).json({ error: 'user_id and otp_code are required' })
        }

        // b) Find the latest active OTP record
        const otpRecord = await OtpVerification.findOne({
            where: { user_id, is_used: false },
            order: [['id', 'DESC']]
        })

        // c) Handle "no record found"
        if (!otpRecord) {
            return res.status(404).json({ error: 'No pending OTP found. Please request a new one.' })
        }

        // d) Check if the OTP is expired
        if (new Date() > otpRecord.expires_at) {
            await otpRecord.update({ is_used: true })
            return res.status(400).json({ error: 'OTP has expired. Please request a new one.' })
        }

        // e) Check if attempts are exhausted
        if (otpRecord.failed_attempts >= 3) {
            await otpRecord.update({ is_used: true })
            return res.status(400).json({ error: 'Too many failed attempts. Please request a new OTP.' })
        }

        // f) Compare the OTP code
        if (otp_code !== otpRecord.otp_code) {
            const newFailedAttempts = otpRecord.failed_attempts + 1
            const attemptsLeft = 3 - newFailedAttempts
            const updateData = { failed_attempts: newFailedAttempts }
            
            // Mark as used if this is the 3rd failure
            if (newFailedAttempts >= 3) {
                updateData.is_used = true
            }
            
            await otpRecord.update(updateData)
            return res.status(400).json({ error: 'Incorrect OTP.', attempts_left: attemptsLeft })
        }

        // g) OTP is correct — issue JWT
        await otpRecord.update({ is_used: true })
        const user = await User.findByPk(user_id)
        
        if (!user) {
            return res.status(404).json({ error: 'User not found' })
        }

        if (!process.env.JWT_SECRET) {
            throw new Error('JWT_SECRET environment variable is not set')
        }

        const token = jwt.sign(
            { user_id: user.user_id, email: user.email, profile_complete: true },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        )

        res.status(200).json({
            message: 'Email verified successfully.',
            user: {
                user_id: user.user_id,
                full_name: user.full_name,
                email: user.email,
                phone: user.phone
            },
            token: token
        })
    } catch (err) {
        console.error('OTP verification error:', err)
        res.status(500).json({ error: 'OTP verification failed' })
    }
}

// Regenerate OTP with rate limiting
const regenerateOtp = async (req, res) => {
    try {
        const { user_id } = req.body

        // a) Validate input
        if (!user_id) {
            return res.status(400).json({ error: 'user_id is required' })
        }

        // b) Find the user
        const user = await User.findByPk(user_id)
        if (!user) {
            return res.status(404).json({ error: 'User not found' })
        }

        // c) Find the latest OTP record for this user
        const otpRecord = await OtpVerification.findOne({
            where: { user_id },
            order: [['id', 'DESC']]
        })

        // d) Check the hourly regeneration cap
        let isWithinWindow = false
        if (otpRecord && otpRecord.regen_window_start) {
            const windowAge = Date.now() - new Date(otpRecord.regen_window_start).getTime()
            isWithinWindow = windowAge < 60 * 60 * 1000 // 60 minutes in ms
            
            if (isWithinWindow && otpRecord.regen_count >= 3) {
                return res.status(429).json({ error: 'You have requested too many OTPs. Please wait before trying again.' })
            }
        }

        // e) Invalidate any existing pending OTP
        await OtpVerification.update(
            { is_used: true },
            { where: { user_id, is_used: false } }
        )

        // f) Calculate the new regen tracking values
        let newRegenCount = 1
        let newRegenWindowStart = new Date()

        if (otpRecord && isWithinWindow) {
            // We're inside the existing window, increment the counter
            newRegenCount = otpRecord.regen_count + 1
            newRegenWindowStart = otpRecord.regen_window_start // keep the original window start
        }
        // If outside the window (or no prior record), reset to 1 and start a fresh window

        // g) Generate and store the new OTP
        const otpCode = generateOtp()
        const expiresAt = new Date(Date.now() + 60 * 1000)

        await OtpVerification.create({
            user_id,
            otp_code: otpCode,
            expires_at: expiresAt,
            failed_attempts: 0,
            is_used: false,
            regen_count: newRegenCount,
            regen_window_start: newRegenWindowStart
        })

        // h) Send the email
        await sendOtpEmail(user.email, otpCode)

        // i) Return the response
        res.status(200).json({ message: 'A new OTP has been sent to your email.' })
    } catch (err) {
        console.error('OTP regeneration error:', err)
        res.status(500).json({ error: 'OTP regeneration failed' })
    }
}

// Forgot password - initiate password reset flow
const forgotPassword = async (req, res) => {
    try {
        const { identifier } = req.body
        const GENERIC_MSG = 'If an account with that username or email exists, you will receive a reset code shortly.'

        // a) Validate input
        if (!identifier || typeof identifier !== 'string' || identifier.trim().length === 0) {
            return res.status(400).json({ error: 'Please provide your username or email.' })
        }
        const id = identifier.trim()

        // b) Find the user - search both user_id and email columns
        const user = await User.findOne({
            where: { [Op.or]: [{ user_id: id }, { email: id }] }
        })

        // c) Respond identically whether user exists or not (anti-enumeration)
        if (!user) {
            return res.status(200).json({ message: GENERIC_MSG })
        }

        // d) Rate-limit OTP generation (max 3 per hour)
        const latestOtp = await OtpVerification.findOne({
            where: { user_id: user.user_id, purpose: 'password_reset' },
            order: [['id', 'DESC']]
        })

        if (latestOtp && latestOtp.regen_window_start) {
            const windowAge = Date.now() - new Date(latestOtp.regen_window_start).getTime()
            const isWithinWindow = windowAge < 60 * 60 * 1000

            if (isWithinWindow && latestOtp.regen_count >= 3) {
                // Still return 200 + generic message — do not leak rate-limit info to attackers
                return res.status(200).json({ message: GENERIC_MSG })
            }
        }

        // e) Invalidate any existing pending reset OTPs for this user
        await OtpVerification.update(
            { is_used: true },
            { where: { user_id: user.user_id, purpose: 'password_reset', is_used: false } }
        )

        // f) Calculate regen tracking values
        let newRegenCount = 1
        let newRegenWindowStart = new Date()

        if (latestOtp && latestOtp.regen_window_start) {
            const windowAge = Date.now() - new Date(latestOtp.regen_window_start).getTime()
            if (windowAge < 60 * 60 * 1000) {
                newRegenCount = latestOtp.regen_count + 1
                newRegenWindowStart = latestOtp.regen_window_start
            }
        }

        // g) Generate OTP and set 10-minute expiry
        const otpCode = generateOtp()
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000)  // 10 minutes

        // h) Save new OTP record with purpose: 'password_reset'
        await OtpVerification.create({
            user_id: user.user_id,
            otp_code: otpCode,
            expires_at: expiresAt,
            failed_attempts: 0,
            is_used: false,
            regen_count: newRegenCount,
            regen_window_start: newRegenWindowStart,
            purpose: 'password_reset',
            reset_token: null
        })

        // i) Send the OTP email
        await sendResetOtpEmail(user.email, otpCode)

        // j) Return the generic success response
        return res.status(200).json({ message: GENERIC_MSG, user_id: user.user_id })
    } catch (err) {
        console.error('Forgot password error:', err)
        res.status(500).json({ error: 'Failed to process password reset request' })
    }
}

// Verify reset OTP and generate secure reset token
const verifyResetOtp = async (req, res) => {
    try {
        const { user_id, otp_code } = req.body

        // a) Validate inputs
        if (!user_id || !otp_code) {
            return res.status(400).json({ error: 'user_id and otp_code are required.' })
        }

        // b) Find the latest active reset OTP record
        const otpRecord = await OtpVerification.findOne({
            where: { user_id, is_used: false, purpose: 'password_reset' },
            order: [['id', 'DESC']]
        })

        // c) Handle no record found
        if (!otpRecord) {
            return res.status(404).json({ error: 'No pending reset code found. Please request a new one.' })
        }

        // d) Check expiry FIRST (before attempt count)
        if (new Date() > otpRecord.expires_at) {
            await otpRecord.update({ is_used: true })
            return res.status(400).json({ error: 'Reset code has expired. Please request a new one.' })
        }

        // e) Check if attempts are exhausted
        if (otpRecord.failed_attempts >= 3) {
            await otpRecord.update({ is_used: true })
            return res.status(400).json({ error: 'Too many failed attempts. Please request a new reset code.' })
        }

        // f) Compare the OTP code
        if (otp_code !== otpRecord.otp_code) {
            const newFailed = otpRecord.failed_attempts + 1
            const attemptsLeft = 3 - newFailed
            const updateData = { failed_attempts: newFailed }

            if (newFailed >= 3) {
                updateData.is_used = true  // lock out on 3rd failure
            }

            await otpRecord.update(updateData)
            return res.status(400).json({ error: 'Incorrect code.', attempts_left: attemptsLeft })
        }

        // g) OTP is correct — generate the secure reset token
        const resetToken = jwt.sign(
            {
                user_id: otpRecord.user_id,
                purpose: 'password_reset',
                otp_id: otpRecord.id
            },
            process.env.RESET_TOKEN_SECRET,
            { expiresIn: '5m' }
        )

        // h) Store the reset token on the OTP row and mark OTP as used
        await otpRecord.update({
            is_used: true,
            reset_token: resetToken
        })

        // i) Return the reset token to the frontend
        return res.status(200).json({
            message: 'Code verified. You may now set your new password.',
            reset_token: resetToken
        })
    } catch (err) {
        console.error('Verify reset OTP error:', err)
        return res.status(500).json({ error: 'OTP verification failed' })
    }
}

// Reset password with reset token
const resetPassword = async (req, res) => {
    try {
        const { reset_token, new_password } = req.body

        // a) Validate inputs
        if (!reset_token || !new_password) {
            return res.status(400).json({ error: 'reset_token and new_password are required.' })
        }
        if (new_password.length < 8) {
            return res.status(400).json({ error: 'Password must be at least 8 characters.' })
        }

        // b) Verify the JWT signature and expiry
        let decoded
        try {
            decoded = jwt.verify(reset_token, process.env.RESET_TOKEN_SECRET)
        } catch (err) {
            if (err.name === 'TokenExpiredError') {
                return res.status(401).json({ error: 'Reset session has expired. Please start over.' })
            }
            return res.status(401).json({ error: 'Invalid reset token.' })
        }

        // Sanity check the purpose claim
        if (decoded.purpose !== 'password_reset') {
            return res.status(401).json({ error: 'Invalid reset token.' })
        }

        // c) Look up the OTP row by reset_token to enforce single-use
        const otpRecord = await OtpVerification.findOne({
            where: {
                reset_token: reset_token,
                user_id: decoded.user_id,
                purpose: 'password_reset'
            }
        })

        if (!otpRecord) {
            return res.status(401).json({ error: 'This reset link has already been used or is invalid.' })
        }

        // d) Find the user
        const user = await User.findByPk(decoded.user_id)
        if (!user) {
            return res.status(404).json({ error: 'User not found.' })
        }

        // e) Hash the new password
        const salt = await bcrypt.genSalt(10)
        const hashedPassword = await bcrypt.hash(new_password, salt)

        // f) Update the password and invalidate the token atomically
        const transaction = await db.transaction()
        try {
            // Update password
            await user.update({ password_hash: hashedPassword }, { transaction })

            // Consume the reset token — set to null to prevent replay
            await otpRecord.update({ reset_token: null }, { transaction })

            await transaction.commit()
        } catch (txErr) {
            await transaction.rollback()
            throw txErr
        }

        // g) Return success
        return res.status(200).json({ message: 'Password updated successfully. You can now log in.' })
    } catch (err) {
        console.error('Reset password error:', err)
        return res.status(500).json({ error: 'Password reset failed' })
    }
}

module.exports = {
    register,
    login,
    loginBusiness,
    getUserProfile,
    updateUserProfile,
    getMyProfile,
    updateMyProfile,
    getUserSkills,
    updateUserSkills,
    verifyOtp,
    regenerateOtp,
    forgotPassword,
    verifyResetOtp,
    resetPassword
}
