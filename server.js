const express = require('express')
const bodyParser = require('body-parser')
const cors = require('cors')
const path = require('path')
require('dotenv').config()

const db = require('./config/db')
const authRoutes = require('./routes/authRoutes')
const jobRoutes = require('./routes/jobRoutes')
const companyRoutes = require('./routes/companyRoutes')
const adminRoutes = require('./routes/adminRoutes')
const corporateJobRoutes = require('./routes/corporateJobRoutes')
const mediaRoutes = require('./routes/mediaRoutes')
const profileRoutes = require('./routes/profileRoutes')
const relationshipRoutes = require('./routes/relationshipRoutes')
const connectionRoutes = require('./routes/connectionRoutes')
const userRelationshipRoutes = require('./routes/userRelationshipRoutes')
const postRoutes = require('./routes/postRoutes')
const feedRoutes = require('./routes/feedRoutes')
const discoveryRoutes = require('./routes/discoveryRoutes')
const networkRoutes = require('./routes/networkRoutes')
const messageRoutes = require('./routes/messageRoutes')
const notificationRoutes = require('./routes/notificationRoutes')

const app = express()
const PORT = process.env.PORT || 3000

// Middleware
app.use(cors())
app.use(bodyParser.json())
app.use(bodyParser.urlencoded({ extended: true }))

// Inject Firebase public config as window globals into every HTML page
app.use((req, res, next) => {
    if (req.path.endsWith('.html') || req.path === '/' || !req.path.includes('.')) {
        res.locals.firebaseConfig = JSON.stringify({
            apiKey:            process.env.FIREBASE_API_KEY,
            authDomain:        process.env.FIREBASE_AUTH_DOMAIN,
            projectId:         process.env.FIREBASE_PROJECT_ID,
            storageBucket:     process.env.FIREBASE_STORAGE_BUCKET,
            messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
            appId:             process.env.FIREBASE_APP_ID
        })
    }
    next()
})

// ── Firebase public config endpoint ──
// Frontend pages call this to get Firebase config at runtime.
// Only exposes client-safe keys (no Admin SDK keys).
app.get('/api/config/firebase', (req, res) => {
    res.json({
        apiKey:            process.env.FIREBASE_API_KEY,
        authDomain:        process.env.FIREBASE_AUTH_DOMAIN,
        projectId:         process.env.FIREBASE_PROJECT_ID,
        storageBucket:     process.env.FIREBASE_STORAGE_BUCKET,
        messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
        appId:             process.env.FIREBASE_APP_ID
    })
})

app.use(express.static(path.join(__dirname, 'public')))

// Root route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'))
})

// Serve login page
app.get('/login', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'))
})

// Serve register page
app.get('/register', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'register.html'))
})

// Serve complete-profile page (OAuth users without a username) - Now points to new dashboard
app.get('/complete-profile', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'user-profile-dashboard.html'))
})

app.get('/complete-profile.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'user-profile-dashboard.html'))
})

// Serve admin skill management page
const adminAuth = (req, res, next) => {
    const b64auth = (req.headers.authorization || '').split(' ')[1] || ''
    const [login, password] = Buffer.from(b64auth, 'base64').toString().split(':')
    const adminUser = process.env.ADMIN_USERNAME || 'admin'
    const adminPass = process.env.ADMIN_PASSWORD || 'admin123'
    if (login && password && login === adminUser && password === adminPass) {
        return next()
    }
    res.set('WWW-Authenticate', 'Basic realm="Admin Area"')
    res.status(401).send('Authentication required.')
}

app.get('/admin', adminAuth, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'))
})

// Serve unified profile page (own profile edit + visitor view)
app.get('/edit-profile', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'user-profile-dashboard.html'))
})

// Clean /profile alias – also supports ?user_id=<id> for viewing others
app.get('/profile', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'user-profile-dashboard.html'))
})

// Serve dashboard page
// app.get('/dashboard', (req, res) => {
//     res.sendFile(path.join(__dirname, 'public', 'dashboard.html'))
// })

// Redirect old companies page to company portal
app.get('/companies', (req, res) => {
    res.redirect('/company-dashboard')
})

// Business portal routes
app.get('/business-login', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'business-login.html'))
})
app.get('/business-register', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'business-register.html'))
})

// Serve company dashboard page
app.get('/company-dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'company-dashboard.html'))
})

// Serve company dashboard page with .html extension
app.get('/company-dashboard.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'company-dashboard.html'))
})

// Corporate interface routes (same server/port, separate URL space)
app.get('/corporate', (req, res) => {
    res.redirect('/company-dashboard')
})

app.get('/corporate/companies', (req, res) => {
    res.redirect('/company-dashboard')
})

app.get('/corporate/company-dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'company-dashboard.html'))
})

app.get('/corporate/company-dashboard.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'company-dashboard.html'))
})

app.get('/corporate/job-management', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'job-management-dashboard.html'))
})

app.get('/corporate/job-management-dashboard.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'job-management-dashboard.html'))
})

app.get('/corporate/business-applicants', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'business-applicants-dashboard.html'))
})

app.get('/corporate/business-applicants-dashboard.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'business-applicants-dashboard.html'))
})

// Short alias for future DNS split
app.use('/corp', (req, res) => {
    res.redirect(`/corporate${req.path}`)
})

// API Routes
app.use('/api/auth', authRoutes)
app.use('/api/jobs', jobRoutes)
app.use('/api/companies', companyRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/media', mediaRoutes)
app.use('/api/profile', profileRoutes)
app.use('/api/relationships', relationshipRoutes)
app.use('/api/connections', connectionRoutes)
app.use('/api/users', userRelationshipRoutes)
app.use('/api/posts', postRoutes)
app.use('/api/feed', feedRoutes)
app.use('/api/discover', discoveryRoutes)
app.use('/api/network', networkRoutes)
app.use('/api/messages', messageRoutes)
app.use('/api/notifications', notificationRoutes)

// Corporate API namespaces
app.use('/corporate/api/companies', companyRoutes)
app.use('/corporate/api/jobs', corporateJobRoutes)
app.use('/corp/api/companies', companyRoutes)
app.use('/corp/api/jobs', corporateJobRoutes)

// Start Express server
const start = async () => {
    try {
        await db.authenticate()
        console.log('DB Connection Successful')
    } catch (err) {
        console.log('DB Connection Failed')
        console.log(err)
        process.exit(1)
    }

    try {
        require('./models/Associations')
    } catch (err) {
        console.log('DB Associations Loading Failed')
        console.log(err)
        process.exit(1)
    }

    try {
        await db.sync({ alter: true })
        console.log('DB Sync Successful')
    } catch (err) {
        console.log('DB Sync Failed')
        console.log(err)
        // process.exit(1) // Commented out to allow server to start even if alter fails on existing tables like Users
    }

    try {
        const cloudinary = require('./config/cloudinary')
        await cloudinary.v2.api.ping()
        console.log('Cloudinary Connection Successful')
    } catch (err) {
        console.log('Cloudinary Connection Unsuccessful')
        console.log(err)
        // process.exit(1) // Commented out to allow server to start
    }
    app.listen(PORT, () => {
        console.log(`✅ Server running on http://localhost:${PORT}`)
    })
}
start()
