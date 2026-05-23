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


// Generic file upload (company logos etc)
router.post('/upload', authMiddleware, upload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ error: 'No file provided' });
        const url = req.file.path || req.file.secure_url || req.file.url;
        res.status(200).json({ url, secure_url: url });
    } catch (err) {
        console.error('Upload error:', err);
        res.status(500).json({ error: 'Upload failed' });
    }
});

module.exports = router;
