const express = require('express');
const router = express.Router();
const {
    upload,
    uploadPostMedia,
    uploadProfilePicture,
    uploadPostImages,
    serveProfileImage,
    updateProfilePicturePrivacy,
    removeProfilePicture
} = require('../controllers/mediaController');
const authMiddleware = require('../middleware/authMiddleware');

// Upload profile picture (requires authentication)
router.post('/upload-dp', authMiddleware, upload.single('image'), uploadProfilePicture);
router.put('/dp-privacy', authMiddleware, updateProfilePicturePrivacy);
router.delete('/dp', authMiddleware, removeProfilePicture);

// Upload post media (requires authentication)
router.post('/upload-post-media', authMiddleware, uploadPostMedia.array('media', 10), uploadPostImages);

// Serve profile picture (proxy API)
router.get('/image/:userId', serveProfileImage);

module.exports = router;
