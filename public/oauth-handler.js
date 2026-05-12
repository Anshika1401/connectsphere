// oauth-handler.js — shared Firebase OAuth logic for login.html and register.html
// Loaded AFTER the Firebase compat SDK scripts.

/**
 * Initiates a Firebase popup sign-in for the given provider ('google' | 'github').
 * On success, calls the ConnectSphere backend and handles redirection.
 * @param {'google'|'github'} providerName
 * @param {HTMLElement} btnEl   — the button that was clicked (for loading state)
 * @param {HTMLElement} msgEl   — message/error display element on the page
 */
async function oauthSignIn(providerName, btnEl, msgEl) {
    // Show loading state on button
    const originalText = btnEl.innerHTML
    btnEl.disabled = true
    btnEl.innerHTML = '<span class="oauth-spinner"></span> Connecting...'

    try {
        const auth = firebase.auth()
        let provider

        if (providerName === 'google') {
            provider = new firebase.auth.GoogleAuthProvider()
            provider.addScope('email')
            provider.addScope('profile')
        } else if (providerName === 'github') {
            provider = new firebase.auth.GithubAuthProvider()
            provider.addScope('user:email')
        } else {
            throw new Error('Unknown provider: ' + providerName)
        }

        // Open the provider popup
        const result = await auth.signInWithPopup(provider)

        // Get the Firebase ID token to send to our backend
        const idToken = await result.user.getIdToken()

        // Exchange Firebase token for a ConnectSphere JWT
        const response = await fetch('/api/auth/oauth/callback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken })
        })

        const data = await response.json()

        if (!response.ok) {
            throw new Error(data.error || 'Authentication failed')
        }

        // Store credentials in localStorage (same keys as email/password flow)
        localStorage.setItem('authToken', data.token)
        localStorage.setItem('token', data.token)
        localStorage.setItem('user', JSON.stringify(data.user))

        // Route based on profile completion status
        if (data.profile_complete === false) {
            // New OAuth user — must pick a username first
            window.location.href = '/complete-profile.html'
        } else {
            // Returning user or merged account — go to app
            const redirect = sessionStorage.getItem('redirectAfterLogin') || '/home.html'
            sessionStorage.removeItem('redirectAfterLogin')
            window.location.href = redirect
        }

    } catch (err) {
        // Firebase errors have a .code property (e.g. 'auth/popup-closed-by-user')
        let displayMsg = 'Sign-in failed. Please try again.'

        if (err.code === 'auth/popup-closed-by-user') {
            displayMsg = 'Sign-in was cancelled.'
        } else if (err.code === 'auth/account-exists-with-different-credential') {
            displayMsg = 'An account with this email already exists. Try signing in with your original method.'
        } else if (err.message) {
            displayMsg = err.message
        }

        if (msgEl) {
            msgEl.textContent = displayMsg
            msgEl.className = 'message error'
        }

        console.error('OAuth sign-in error:', err)

    } finally {
        // Restore button
        btnEl.disabled = false
        btnEl.innerHTML = originalText
    }
}
