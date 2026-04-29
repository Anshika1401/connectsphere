const express = require('express')
const router = express.Router()
const authMiddleware = require('../middleware/authMiddleware')
const {
    getEducation, createEducation, updateEducation, deleteEducation,
    getExperience, createExperience, updateExperience, deleteExperience,
    updateOpenToWork
} = require('../controllers/profileController')

// Education CRUD
router.get('/education', authMiddleware, getEducation)
router.post('/education', authMiddleware, createEducation)
router.put('/education/:id', authMiddleware, updateEducation)
router.delete('/education/:id', authMiddleware, deleteEducation)

// Experience CRUD
router.get('/experience', authMiddleware, getExperience)
router.post('/experience', authMiddleware, createExperience)
router.put('/experience/:id', authMiddleware, updateExperience)
router.delete('/experience/:id', authMiddleware, deleteExperience)

// Open to Work preferences
router.put('/open-to-work', authMiddleware, updateOpenToWork)

module.exports = router
