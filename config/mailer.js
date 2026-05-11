require('dotenv').config()
const nodemailer = require('nodemailer')

let transporter

// Determine which email service to use based on environment variables
if (process.env.SENDGRID_API_KEY) {
    // SendGrid API option
    transporter = nodemailer.createTransport({
        host: 'smtp.sendgrid.net',
        port: 587,
        auth: {
            user: 'apikey',
            pass: process.env.SENDGRID_API_KEY
        }
    })
    console.log('📧 Email Service: SendGrid API')
} else if (process.env.NODEMAILER_HOST) {
    // Custom SMTP option
    transporter = nodemailer.createTransport({
        host: process.env.NODEMAILER_HOST,
        port: process.env.NODEMAILER_PORT || 587,
        secure: process.env.NODEMAILER_SECURE === 'true',
        auth: {
            user: process.env.NODEMAILER_USER,
            pass: process.env.NODEMAILER_PASS
        }
    })
    console.log(`📧 Email Service: Custom SMTP (${process.env.NODEMAILER_HOST})`)
} else {
    // Gmail SMTP (default)
    transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS
        }
    })
    console.log('📧 Email Service: Gmail SMTP')
}

module.exports = transporter
