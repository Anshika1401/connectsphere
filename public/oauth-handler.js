// oauth-handler.js — shared Firebase OAuth logic for login.html and register.html
// Loaded AFTER the Firebase compat SDK scripts.

// Global state for account linking flow
let pendingLinkingCredential = null
let pendingLinkingProvider = null

/**
 * Helper: Get the other provider name (google → github, github → google)
 */
function getOtherProvider(provider) {
    return provider === 'google' ? 'github' : 'google'
}

/**
 * Helper: Create Firebase provider instance
 */
function createProvider(providerName) {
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
    return provider
}

/**
 * Handle account linking: user signs in with original provider, then links new provider
 */
async function handleAccountLinking(originalProvider, msgEl) {
    try {
        const auth = firebase.auth()
        const provider = createProvider(originalProvider)

        // Step 1: User signs in with original provider
        msgEl.textContent = `Signing in with ${originalProvider === 'google' ? 'Google' : 'GitHub'}...`
        msgEl.className = 'message info'

        const result = await auth.signInWithPopup(provider)
        
        // Step 2: Link the pending credential (new provider) to this user
        if (pendingLinkingCredential) {
            await result.user.linkWithCredential(pendingLinkingCredential)
            
            // Get the updated ID token with both providers linked
            const idToken = await result.user.getIdToken()
            
            // Sign out from Firebase
            try {
                await auth.signOut()
            } catch (signOutErr) {
                console.warn('Firebase sign-out failed (non-critical):', signOutErr)
            }
            
            // Exchange token for ConnectSphere JWT
            const response = await fetch('/api/auth/oauth/callback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ idToken })
            })
            
            const data = await response.json()
            
            if (!response.ok) {
                throw new Error(data.error || 'Authentication failed')
            }
            
            // Store credentials
            localStorage.setItem('authToken', data.token)
            localStorage.setItem('token', data.token)
            localStorage.setItem('user', JSON.stringify(data.user))
            
            // Route based on profile completion
            if (data.profile_complete === false) {
                window.location.href = '/user-profile-dashboard.html'
            } else {
                const redirect = sessionStorage.getItem('redirectAfterLogin') || '/home.html'
                sessionStorage.removeItem('redirectAfterLogin')
                window.location.href = redirect
            }
            
            // Clear linking state
            pendingLinkingCredential = null
            pendingLinkingProvider = null
        }
    } catch (linkErr) {
        let displayMsg = 'Account linking failed. Please try again.'
        
        if (linkErr.code === 'auth/popup-closed-by-user') {
            displayMsg = 'Sign-in was cancelled. Please try again to link your account.'
        } else if (linkErr.code === 'auth/credential-already-in-use') {
            displayMsg = 'This credential is already in use with another account.'
        } else if (linkErr.message) {
            displayMsg = linkErr.message
        }
        
        msgEl.textContent = displayMsg
        msgEl.className = 'message error'
        
        // Clear linking state on error
        pendingLinkingCredential = null
        pendingLinkingProvider = null
        
        console.error('Account linking error:', linkErr)
    }
}

/**
 * Initiates a Firebase popup sign-in for the given provider ('google' | 'github').
 * On success, calls the ConnectSphere backend and handles redirection.
 * Implements account linking for multi-provider scenarios.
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

        // Sign out from Firebase session (principle of least privilege)
        // We only need the ID token for server-to-server verification; no need to keep
        // a Firebase session open on the client
        try {
            await auth.signOut()
        } catch (signOutErr) {
            console.warn('Firebase sign-out failed (non-critical):', signOutErr)
        }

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
            window.location.href = '/user-profile-dashboard.html'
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
        } else if (err.code === 'auth/cancelled-popup-request') {
            displayMsg = 'Sign-in request was cancelled.'
        } else if (err.code === 'auth/network-request-failed') {
            displayMsg = 'Network error. Please check your connection and try again.'
        } else if (err.code === 'auth/account-exists-with-different-credential') {
            // Email is already linked to a different provider
            // Save the pending credential and ask user to sign in with original provider
            pendingLinkingCredential = err.credential
            pendingLinkingProvider = providerName
            
            const otherProvider = getOtherProvider(providerName)
            const providerDisplayName = providerName === 'google' ? 'Google' : 'GitHub'
            const otherProviderDisplayName = otherProvider === 'google' ? 'Google' : 'GitHub'
            
            displayMsg = `This email is already linked to ${otherProviderDisplayName}. Click the ${otherProviderDisplayName} button to sign in and link ${providerDisplayName}.`
            
            if (msgEl) {
                msgEl.textContent = displayMsg
                msgEl.className = 'message warning'
            }
            
            // Automatically attempt account linking with the other provider
            // This provides a seamless experience
            setTimeout(() => {
                handleAccountLinking(otherProvider, msgEl)
            }, 2000)
            
            btnEl.disabled = false
            btnEl.innerHTML = originalText
            console.warn('Account linking required:', err)
            return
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
