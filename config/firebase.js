const admin = require('firebase-admin')

// Guard against re-initialization on nodemon hot-reloads
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId:   process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            // Private key is stored as a single-line string with literal \n
            // We restore actual newlines here before passing to the SDK
            privateKey: process.env.FIREBASE_PRIVATE_KEY
                ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
                : undefined
        })
    })
    console.log('🔥 Firebase Admin SDK initialized')
}

const firebaseAuth = admin.auth()

module.exports = { admin, firebaseAuth }
