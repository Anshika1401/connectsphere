const express = require('express')
const router = express.Router()
const authMiddleware = require('../middleware/authMiddleware')
const postVisibility = require('../middleware/postVisibility')
const {
  createPost,
  getPost,
  updatePost,
  deletePost,
  likePost,
  unlikePost,
  getLikers,
  searchPosts
} = require('../controllers/postController')

// All routes require authentication
router.use(authMiddleware)

// Post CRUD
router.post('/', createPost)

// Search must come before /:id to avoid matching "search" as :id
router.get('/search', searchPosts)

// Individual post routes
router.get('/:id', postVisibility, getPost)
router.patch('/:id', postVisibility, updatePost)
router.delete('/:id', postVisibility, deletePost)

// Likes (must come after /:id routes to avoid matching "likes" as :id)
router.post('/:id/like', postVisibility, likePost)
router.delete('/:id/like', postVisibility, unlikePost)
router.get('/:id/likes', postVisibility, getLikers)

module.exports = router
