const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Connection = require('../models/Connection');
const { Op } = require('sequelize');
const cloudinary = require('cloudinary').v2;
const CloudinaryStorage = require('multer-storage-cloudinary');
const multer = require('multer');

// Configure Cloudinary
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

// Define storage configurations before creating multer instances
const storage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
        folder: 'connectsphere/profiles',
        allowed_formats: ['jpg', 'png', 'jpeg', 'webp'],
        transformation: [{ width: 400, height: 400, crop: 'limit' }]
    }
});

const postMediaStorage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
        folder: 'connectsphere/posts',
        allowed_formats: ['jpg', 'png', 'jpeg', 'webp', 'gif'],
        resource_type: 'auto'
    }
});

// Initialize multer instances
const upload = multer({ storage: storage });
const uploadPostMedia = multer({ storage: postMediaStorage });

const uploadProfilePicture = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No image file provided' });
        }
        
        const userId = req.user.user_id;
        const privacy = req.body.privacy || 'PUBLIC';
        
        const user = await User.findByPk(userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }
        
        // Delete old image from cloudinary if exists
        if (user.dp_cloudinary_id) {
            try {
                await cloudinary.uploader.destroy(user.dp_cloudinary_id);
            } catch (err) {
                console.error('Failed to delete old image:', err);
            }
        }
        
        // multer-storage-cloudinary provides:
        // - req.file.filename: Cloudinary public_id
        // - req.file.path: secure URL
        const cloudinaryId = req.file.filename;
        const cloudinaryUrl = req.file.path;
        
        await user.update({
            dp_cloudinary_id: cloudinaryId,
            dp_privacy: privacy,
            dp_url: cloudinaryUrl || user.dp_url
        });
        
        res.status(200).json({
            message: 'Profile picture updated successfully',
            dp_url: user.dp_url,
            dp_cloudinary_id: user.dp_cloudinary_id
        });
    } catch (err) {
        console.error('Upload error:', err);
        res.status(500).json({ error: 'Failed to upload image' });
    }
};

const serveProfileImage = async (req, res) => {
    try {
        const targetUserId = req.params.userId;
        const user = await User.findByPk(targetUserId);
        
        if (!user || (!user.dp_cloudinary_id && !user.dp_url)) {
            return res.redirect(process.env.DEFAULT_DP);
        }
        
        // Privacy check through our own API policy layer.
        const authHeader = req.headers.authorization;
        let viewerId = null;
        if (authHeader?.startsWith('Bearer ')) {
            try {
                const token = authHeader.split(' ')[1];
                const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
                viewerId = decoded.user_id;
            } catch (err) {
                viewerId = null;
            }
        }

        if (user.dp_privacy === 'PRIVATE' && viewerId !== targetUserId) {
            return res.redirect(process.env.DEFAULT_DP);
        }

        if (user.dp_privacy === 'CONNECTIONS' && viewerId !== targetUserId) {
            if (!viewerId) {
                return res.redirect(process.env.DEFAULT_DP);
            }

            const connection = await Connection.findOne({
                where: {
                    status: { [Op.in]: Connection.ACCEPTED_STATUSES || ['accepted', 'Connected'] },
                    [Op.or]: [
                        { requester_id: viewerId, recipient_id: targetUserId },
                        { requester_id: targetUserId, recipient_id: viewerId },
                        { requester_id: viewerId, receiver_id: targetUserId },
                        { requester_id: targetUserId, receiver_id: viewerId }
                    ]
                }
            });

            if (!connection) {
                return res.redirect(process.env.DEFAULT_DP);
            }
        }
        
        // If we have a stored Cloudinary URL, redirect to it (fast path).
        // (Privacy is still enforced by this endpoint before redirecting.)
        if (typeof user.dp_url === 'string' && user.dp_url.startsWith('http')) {
            res.setHeader('Cache-Control', user.dp_privacy === 'PUBLIC' ? 'public, max-age=3600' : 'private, no-store');
            res.setHeader('Vary', 'Authorization');
            return res.redirect(user.dp_url);
        }

        // Backward-compat: if dp_url isn't a direct URL, generate one from public_id.
        if (!user.dp_cloudinary_id) {
            return res.redirect(process.env.DEFAULT_DP);
        }

        const cloudinaryUrl = cloudinary.url(user.dp_cloudinary_id, {
            secure: true,
            fetch_format: 'auto',
            quality: 'auto'
        });
        res.setHeader('Cache-Control', user.dp_privacy === 'PUBLIC' ? 'public, max-age=3600' : 'private, no-store');
        res.setHeader('Vary', 'Authorization');
        return res.redirect(cloudinaryUrl);
        
    } catch (err) {
        console.error('Serve image error:', err);
        res.redirect(process.env.DEFAULT_DP);
    }
};

const updateProfilePicturePrivacy = async (req, res) => {
    try {
        const userId = req.user.user_id;
        const { privacy } = req.body;
        const allowed = ['PUBLIC', 'CONNECTIONS', 'PRIVATE'];
        if (!allowed.includes(privacy)) {
            return res.status(400).json({ error: 'Invalid privacy value' });
        }

        const user = await User.findByPk(userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        await user.update({ dp_privacy: privacy });
        return res.status(200).json({ message: 'Profile picture privacy updated', dp_privacy: user.dp_privacy });
    } catch (err) {
        console.error('Update DP privacy error:', err);
        return res.status(500).json({ error: 'Failed to update DP privacy' });
    }
};

const removeProfilePicture = async (req, res) => {
    try {
        const userId = req.user.user_id;
        const user = await User.findByPk(userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        if (user.dp_cloudinary_id) {
            try {
                await cloudinary.uploader.destroy(user.dp_cloudinary_id);
            } catch (err) {
                console.error('Cloudinary delete on remove failed:', err);
            }
        }

        await user.update({
            dp_cloudinary_id: null,
            dp_url: process.env.DEFAULT_DP
        });

        return res.status(200).json({ message: 'Profile picture removed', dp_url: user.dp_url });
    } catch (err) {
        console.error('Remove DP error:', err);
        return res.status(500).json({ error: 'Failed to remove profile picture' });
    }
};

const uploadPostImages = async (req, res) => {
    try {
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ error: 'No image files provided' });
        }

        const mediaUrls = req.files.map(file => file.path);

        res.status(200).json({
            message: 'Images uploaded successfully',
            media_urls: mediaUrls
        });
    } catch (err) {
        console.error('Post media upload error:', err);
        res.status(500).json({ error: 'Failed to upload media', details: err.message });
    }
};

module.exports = {
    upload,
    uploadPostMedia,
    uploadProfilePicture,
    uploadPostImages,
    serveProfileImage,
    updateProfilePicturePrivacy,
    removeProfilePicture
};
