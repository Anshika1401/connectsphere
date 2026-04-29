const Education = require('../models/Education')
const Experience = require('../models/Experience')
const User = require('../models/User')
const Skill = require('../models/Skill')
const { Op } = require('sequelize')
const eventService = require('../services/eventService')

// ─── EDUCATION ────────────────────────────────────────────────────────────────

const getEducation = async (req, res) => {
    try {
        const userId = req.user.user_id
        const entries = await Education.findAll({
            where: { user_id: userId },
            order: [['start_date', 'DESC']]
        })
        return res.status(200).json({ education: entries })
    } catch (err) {
        console.error('Get education error:', err)
        return res.status(500).json({ error: 'Failed to fetch education' })
    }
}

const createEducation = async (req, res) => {
    try {
        const userId = req.user.user_id
        const { school, degree, field_of_study, start_date, end_date, grade, description, skill_ids } = req.body
        if (!school) return res.status(400).json({ error: 'School is required' })
        if (start_date && end_date && new Date(end_date) < new Date(start_date)) {
            return res.status(400).json({ error: 'End date cannot be before start date' })
        }
        const entry = await Education.create({
            user_id: userId, school, degree, field_of_study,
            start_date: start_date || null, end_date: end_date || null,
            grade, description, skill_ids: skill_ids || []
        })
        return res.status(201).json({ message: 'Education added', education: entry })
    } catch (err) {
        console.error('Create education error:', err)
        return res.status(500).json({ error: 'Failed to create education' })
    }
}

const updateEducation = async (req, res) => {
    try {
        const userId = req.user.user_id
        const { id } = req.params
        const entry = await Education.findOne({ where: { id, user_id: userId } })
        if (!entry) return res.status(404).json({ error: 'Education entry not found' })
        const { school, degree, field_of_study, start_date, end_date, grade, description, skill_ids } = req.body
        if (start_date && end_date && new Date(end_date) < new Date(start_date)) {
            return res.status(400).json({ error: 'End date cannot be before start date' })
        }
        await entry.update({
            school: school ?? entry.school,
            degree: degree ?? entry.degree,
            field_of_study: field_of_study ?? entry.field_of_study,
            start_date: start_date ?? entry.start_date,
            end_date: end_date ?? entry.end_date,
            grade: grade ?? entry.grade,
            description: description ?? entry.description,
            skill_ids: skill_ids ?? entry.skill_ids
        })
        return res.status(200).json({ message: 'Education updated', education: entry })
    } catch (err) {
        console.error('Update education error:', err)
        return res.status(500).json({ error: 'Failed to update education' })
    }
}

const deleteEducation = async (req, res) => {
    try {
        const userId = req.user.user_id
        const { id } = req.params
        const entry = await Education.findOne({ where: { id, user_id: userId } })
        if (!entry) return res.status(404).json({ error: 'Education entry not found' })
        await entry.destroy()
        return res.status(200).json({ message: 'Education deleted' })
    } catch (err) {
        console.error('Delete education error:', err)
        return res.status(500).json({ error: 'Failed to delete education' })
    }
}

// ─── EXPERIENCE ───────────────────────────────────────────────────────────────

const getExperience = async (req, res) => {
    try {
        const userId = req.user.user_id
        const entries = await Experience.findAll({
            where: { user_id: userId },
            order: [['is_current', 'DESC'], ['start_date', 'DESC']]
        })
        return res.status(200).json({ experience: entries })
    } catch (err) {
        console.error('Get experience error:', err)
        return res.status(500).json({ error: 'Failed to fetch experience' })
    }
}

const createExperience = async (req, res) => {
    try {
        const userId = req.user.user_id
        const { title, employment_type, company_name, location, location_type,
                is_current, start_date, end_date, industry, description,
                profile_headline, skill_ids, media_urls } = req.body
        if (!title) return res.status(400).json({ error: 'Title is required' })
        if (!is_current && start_date && end_date && new Date(end_date) < new Date(start_date)) {
            return res.status(400).json({ error: 'End date cannot be before start date' })
        }
        const entry = await Experience.create({
            user_id: userId, title, employment_type, company_name, location, location_type,
            is_current: !!is_current, start_date: start_date || null,
            end_date: is_current ? null : (end_date || null),
            industry, description, profile_headline,
            skill_ids: skill_ids || [], media_urls: media_urls || []
        })

        // Emit network event
        try {
            await eventService.emit(userId, 'new_role', {
                title: entry.title,
                company: entry.company_name,
                employment_type: entry.employment_type
            })
        } catch (e) {
            console.error('Failed to emit new_role event:', e)
        }

        return res.status(201).json({ message: 'Experience added', experience: entry })
    } catch (err) {
        console.error('Create experience error:', err)
        return res.status(500).json({ error: 'Failed to create experience' })
    }
}

const updateExperience = async (req, res) => {
    try {
        const userId = req.user.user_id
        const { id } = req.params
        const entry = await Experience.findOne({ where: { id, user_id: userId } })
        if (!entry) return res.status(404).json({ error: 'Experience entry not found' })
        const { title, employment_type, company_name, location, location_type,
                is_current, start_date, end_date, industry, description,
                profile_headline, skill_ids, media_urls } = req.body
        const isCurrent = is_current !== undefined ? !!is_current : entry.is_current
        if (!isCurrent && start_date && end_date && new Date(end_date) < new Date(start_date)) {
            return res.status(400).json({ error: 'End date cannot be before start date' })
        }
        await entry.update({
            title: title ?? entry.title,
            employment_type: employment_type ?? entry.employment_type,
            company_name: company_name ?? entry.company_name,
            location: location ?? entry.location,
            location_type: location_type ?? entry.location_type,
            is_current: isCurrent,
            start_date: start_date ?? entry.start_date,
            end_date: isCurrent ? null : (end_date ?? entry.end_date),
            industry: industry ?? entry.industry,
            description: description ?? entry.description,
            profile_headline: profile_headline ?? entry.profile_headline,
            skill_ids: skill_ids ?? entry.skill_ids,
            media_urls: media_urls ?? entry.media_urls
        })
        return res.status(200).json({ message: 'Experience updated', experience: entry })
    } catch (err) {
        console.error('Update experience error:', err)
        return res.status(500).json({ error: 'Failed to update experience' })
    }
}

const deleteExperience = async (req, res) => {
    try {
        const userId = req.user.user_id
        const { id } = req.params
        const entry = await Experience.findOne({ where: { id, user_id: userId } })
        if (!entry) return res.status(404).json({ error: 'Experience entry not found' })
        await entry.destroy()
        return res.status(200).json({ message: 'Experience deleted' })
    } catch (err) {
        console.error('Delete experience error:', err)
        return res.status(500).json({ error: 'Failed to delete experience' })
    }
}

// ─── OPEN TO WORK PREFERENCES ─────────────────────────────────────────────────

const updateOpenToWork = async (req, res) => {
    try {
        const userId = req.user.user_id
        const { is_open_to_work, open_to_work_roles, open_to_work_locations } = req.body
        const user = await User.findByPk(userId)
        if (!user) return res.status(404).json({ error: 'User not found' })
        await user.update({
            is_open_to_work: is_open_to_work !== undefined ? is_open_to_work : user.is_open_to_work,
            open_to_work_roles: open_to_work_roles ?? user.open_to_work_roles,
            open_to_work_locations: open_to_work_locations ?? user.open_to_work_locations
        })
        return res.status(200).json({ message: 'Preferences updated', user: {
            is_open_to_work: user.is_open_to_work,
            open_to_work_roles: user.open_to_work_roles,
            open_to_work_locations: user.open_to_work_locations
        }})
    } catch (err) {
        console.error('Update open to work error:', err)
        return res.status(500).json({ error: 'Failed to update preferences' })
    }
}

module.exports = {
    getEducation, createEducation, updateEducation, deleteEducation,
    getExperience, createExperience, updateExperience, deleteExperience,
    updateOpenToWork
}
