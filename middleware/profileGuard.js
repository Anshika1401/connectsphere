/**
 * profileGuard
 *
 * Blocks requests from users whose profile is not yet complete
 * (i.e. new OAuth users who haven't picked a username yet).
 *
 * Must be used AFTER authMiddleware so that req.user is populated.
 *
 * Usage:
 *   router.get('/some-route', authMiddleware, profileGuard, controller.handler)
 */
const profileGuard = (req, res, next) => {
    if (req.user && req.user.profile_complete === false) {
        return res.status(403).json({
            error:    'Profile incomplete',
            redirect: '/user-profile-dashboard.html',
            message:  'Please choose a username before accessing this resource.'
        })
    }
    next()
}

module.exports = profileGuard
