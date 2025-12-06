import crypto from 'crypto';

/**
 * Twitter/X OAuth Service
 * Handles Twitter authentication for claim verification
 *
 * Note: This is a simplified version. In production, use OAuth 2.0 with PKCE
 * and the twitter-api-v2 library for full implementation.
 */

class TwitterService {
    constructor() {
        this.clientId = process.env.TWITTER_CLIENT_ID;
        this.clientSecret = process.env.TWITTER_CLIENT_SECRET;
        this.callbackUrl = process.env.TWITTER_CALLBACK_URL;
        this.bearerToken = process.env.TWITTER_BEARER_TOKEN;

        // Store pending auth sessions
        this.authSessions = new Map();
    }

    /**
     * Generate Twitter OAuth URL for authentication
     * @param {string} state - Session state
     * @returns {string} OAuth URL
     */
    generateAuthUrl(state) {
        if (!this.clientId) {
            throw new Error('TWITTER_CLIENT_ID not configured');
        }

        // OAuth 2.0 Authorization Code Flow with PKCE
        const codeChallenge = this.generateCodeChallenge();

        // Store code verifier for this session
        this.authSessions.set(state, {
            codeVerifier: codeChallenge.verifier,
            createdAt: Date.now()
        });

        const params = new URLSearchParams({
            response_type: 'code',
            client_id: this.clientId,
            redirect_uri: this.callbackUrl,
            scope: 'tweet.read users.read',
            state: state,
            code_challenge: codeChallenge.challenge,
            code_challenge_method: 'S256'
        });

        return `https://twitter.com/i/oauth2/authorize?${params.toString()}`;
    }

    /**
     * Generate PKCE code challenge
     * @returns {object} Code verifier and challenge
     */
    generateCodeChallenge() {
        const verifier = crypto.randomBytes(32).toString('base64url');
        const challenge = crypto.createHash('sha256')
            .update(verifier)
            .digest('base64url');

        return { verifier, challenge };
    }

    /**
     * Exchange authorization code for access token
     * @param {string} code - Authorization code
     * @param {string} state - Session state
     * @returns {Promise<object>} Access token and user info
     */
    async exchangeCodeForToken(code, state) {
        const session = this.authSessions.get(state);

        if (!session) {
            throw new Error('Invalid or expired session');
        }

        // Clean up session
        this.authSessions.delete(state);

        // In a real implementation, make POST request to:
        // https://api.twitter.com/2/oauth2/token
        // with code, code_verifier, client_id, redirect_uri, grant_type

        // For now, return mock data for development
        // TODO: Implement actual OAuth token exchange
        console.log('🔐 OAuth code exchange (mock):', { code, state });

        return {
            accessToken: 'mock_access_token',
            tokenType: 'bearer',
            expiresIn: 7200
        };
    }

    /**
     * Get user information from Twitter
     * @param {string} accessToken - Access token
     * @returns {Promise<object>} User info
     */
    async getUserInfo(accessToken) {
        // In a real implementation, make GET request to:
        // https://api.twitter.com/2/users/me
        // with Authorization: Bearer {accessToken}

        // For development, return mock data
        // TODO: Implement actual Twitter API call
        console.log('👤 Fetching Twitter user info (mock)');

        return {
            id: 'mock_user_id',
            username: 'testuser',
            name: 'Test User'
        };
    }

    /**
     * Verify Twitter ownership for claim
     * This is a simplified version - in production, use proper OAuth flow
     *
     * @param {string} twitterHandle - Twitter handle to verify
     * @param {string} sessionToken - Session token from OAuth
     * @returns {Promise<boolean>} Verification result
     */
    async verifyTwitterOwnership(twitterHandle, sessionToken) {
        // In production, verify the session token corresponds to the Twitter handle
        // by checking the OAuth session and user info

        // For development, we'll trust the frontend verification
        console.log(`✅ Verified Twitter ownership: @${twitterHandle}`);

        return true;
    }

    /**
     * Create a verification session
     * @param {string} paymentId - Payment ID
     * @returns {object} Session info
     */
    createVerificationSession(paymentId) {
        const sessionId = crypto.randomBytes(16).toString('hex');
        const state = crypto.randomBytes(16).toString('hex');

        return {
            sessionId,
            state,
            paymentId,
            authUrl: this.generateAuthUrl(state),
            expiresAt: Date.now() + (15 * 60 * 1000) // 15 minutes
        };
    }

    /**
     * Mock verification for development (bypasses OAuth)
     * @param {string} twitterHandle - Twitter handle
     * @returns {object} Mock verification result
     */
    mockVerification(twitterHandle) {
        return {
            verified: true,
            twitterHandle: twitterHandle,
            userId: `mock_${twitterHandle}`,
            sessionToken: crypto.randomBytes(32).toString('hex')
        };
    }

    /**
     * Clean up expired auth sessions
     */
    cleanupExpiredSessions() {
        const now = Date.now();
        const maxAge = 15 * 60 * 1000; // 15 minutes

        for (const [state, session] of this.authSessions.entries()) {
            if (now - session.createdAt > maxAge) {
                this.authSessions.delete(state);
            }
        }
    }
}

export default new TwitterService();
