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

const app = express()
const PORT = process.env.PORT || 3000

// Middleware
app.use(cors())
app.use(bodyParser.json())
app.use(bodyParser.urlencoded({ extended: true }))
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

// Serve admin skill management page
app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'))
})

// Serve edit profile page
app.get('/edit-profile', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'edit-profile.html'))
})

// Serve dashboard page
// app.get('/dashboard', (req, res) => {
//     res.sendFile(path.join(__dirname, 'public', 'dashboard.html'))
// })

// Serve companies page
app.get('/companies', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'companies.html'))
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
    res.sendFile(path.join(__dirname, 'public', 'companies.html'))
})

app.get('/corporate/companies', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'companies.html'))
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
        await cloudinary.api.ping()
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
