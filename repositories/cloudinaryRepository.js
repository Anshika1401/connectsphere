const cloudinary = require('../config/cloudinary')

class CloudinaryRepository {
    async uploadProfilePicture(filePath, username) {
        try {
            const result = await cloudinary.v2.uploader.upload(filePath, {
                folder: `connectsphere/users/${username}/profile`,
                transformation: [{ width: 400, height: 400, crop: 'fill' }],
                resource_type: 'image'
            })
            return result.secure_url
        } catch (err) {
            throw new Error(`Upload profile picture failed: ${err.message}`)
        }
    }

    async uploadBackgroundImage(filePath, username) {
        try {
            const result = await cloudinary.v2.uploader.upload(filePath, {
                folder: `connectsphere/users/${username}/background`,
                transformation: [{ width: 1200, height: 300, crop: 'fill' }],
                resource_type: 'image'
            })
            return result.secure_url
        } catch (err) {
            throw new Error(`Upload background failed: ${err.message}`)
        }
    }

    async uploadCompanyLogo(filePath, companyId) {
        try {
            const result = await cloudinary.v2.uploader.upload(filePath, {
                folder: `connectsphere/companies/${companyId}/logo`,
                transformation: [{ width: 300, height: 300, crop: 'fill' }],
                resource_type: 'image'
            })
            return result.secure_url
        } catch (err) {
            throw new Error(`Upload company logo failed: ${err.message}`)
        }
    }

    async uploadCompanyBanner(filePath, companyId) {
        try {
            const result = await cloudinary.v2.uploader.upload(filePath, {
                folder: `connectsphere/companies/${companyId}/banner`,
                transformation: [{ width: 1200, height: 300, crop: 'fill' }],
                resource_type: 'image'
            })
            return result.secure_url
        } catch (err) {
            throw new Error(`Upload company banner failed: ${err.message}`)
        }
    }

    async uploadResume(filePath, username) {
        try {
            const result = await cloudinary.v2.uploader.upload(filePath, {
                folder: `connectsphere/users/${username}/resumes`,
                resource_type: 'raw',
                format: 'pdf'
            })
            return result.secure_url
        } catch (err) {
            throw new Error(`Upload resume failed: ${err.message}`)
        }
    }

    async deleteFile(public_id, resource_type = 'image') {
        try {
            const result = await cloudinary.v2.uploader.destroy(public_id, { resource_type })
            return result
        } catch (err) {
            throw new Error(`Delete file failed: ${err.message}`)
        }
    }

    async getFileUrl(public_id, resource_type = 'image') {
        try {
            return cloudinary.v2.url(public_id, {
                secure: true,
                resource_type
            })
        } catch (err) {
            throw new Error(`Get URL failed: ${err.message}`)
        }
    }
}

module.exports = new CloudinaryRepository()