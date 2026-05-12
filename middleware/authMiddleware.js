const jwt = require('jsonwebtoken')

const authMiddleware = (req, res, next) => {
    try {
        const token = req.headers.authorization?.split(' ')[1]

        if (!token) {
            return res.status(401).json({ error: 'No token provided' })
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key')

        // req.user now carries all JWT claims:
        //   For email/password users : { user_id, email, profile_complete: true }
        //   For new OAuth users      : { user_id (temp), internal_id, email, profile_complete: false }
        //   For returning OAuth users: { user_id (real), internal_id, email, profile_complete: true }
        req.user = decoded

        next()
    } catch (err) {
        return res.status(401).json({ error: 'Invalid token' })
    }
}

module.exports = authMiddleware
