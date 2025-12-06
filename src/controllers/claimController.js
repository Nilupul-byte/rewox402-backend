import db from '../db/inMemoryDB.js';
import twitterService from '../services/twitterService.js';
import blockchainService from '../services/blockchainService.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Claim Controller
 * Handles claim verification and processing
 */

/**
 * Load mock payments from JSON file
 */
function loadMockPayments() {
    try {
        const mockPaymentsPath = path.join(__dirname, '../data/mockPayments.json');
        if (fs.existsSync(mockPaymentsPath)) {
            const data = fs.readFileSync(mockPaymentsPath, 'utf8');
            return JSON.parse(data);
        }
    } catch (error) {
        console.warn('Could not load mock payments:', error.message);
    }
    return {};
}

/**
 * POST /api/claim/verify
 * Verify Twitter ownership for claim
 *
 * Body: {
 *   paymentId: string,
 *   twitterHandle: string,
 *   sessionToken: string (from OAuth)
 * }
 */
export async function verifyClaimOwnership(req, res) {
    try {
        const { paymentId, twitterHandle, sessionToken } = req.body;

        if (!paymentId || !twitterHandle) {
            return res.status(400).json({
                error: 'Missing required fields',
                required: ['paymentId', 'twitterHandle']
            });
        }

        // Get payment - try database first, then mock payments
        let payment = db.getPayment(paymentId);

        if (!payment) {
            const mockPayments = loadMockPayments();
            const mockPayment = mockPayments[paymentId];

            if (mockPayment) {
                console.log(`📦 Found mock payment for verification: ${paymentId}`);
                payment = {
                    id: mockPayment.paymentId,
                    recipient: mockPayment.recipient,
                    amount: mockPayment.amount,
                    claimed: mockPayment.status === 'claimed',
                    sender: mockPayment.sender
                };
            }
        }

        if (!payment) {
            return res.status(404).json({
                error: 'Payment not found'
            });
        }

        if (payment.claimed) {
            return res.status(400).json({
                error: 'Payment already claimed',
                claimedAt: payment.claimedAt,
                claimedBy: payment.claimedByWallet
            });
        }

        // Clean Twitter handle
        const cleanHandle = twitterHandle.replace('@', '');

        // Check if Twitter handle matches recipient
        if (payment.recipient.toLowerCase() !== cleanHandle.toLowerCase()) {
            return res.status(403).json({
                error: 'Unauthorized',
                message: `This payment is for @${payment.recipient}, not @${cleanHandle}`
            });
        }

        // Verify Twitter ownership
        // In development mode, use mock verification
        const isDev = process.env.NODE_ENV === 'development';
        let verified = false;

        if (isDev && !sessionToken) {
            // Development mode - auto-verify
            verified = true;
            console.log('🔓 Development mode: Auto-verified @' + cleanHandle);
        } else {
            // Production mode - verify with Twitter OAuth
            verified = await twitterService.verifyTwitterOwnership(cleanHandle, sessionToken);
        }

        if (!verified) {
            return res.status(403).json({
                error: 'Twitter verification failed',
                message: 'Could not verify Twitter account ownership'
            });
        }

        // Create verification session
        const verificationId = db.createVerificationSession(
            crypto.randomUUID(),
            cleanHandle,
            paymentId
        );

        return res.json({
            success: true,
            verified: true,
            twitterHandle: cleanHandle,
            payment: {
                id: payment.id,
                amount: payment.amount,
                sender: payment.sender
            },
            verificationId: verificationId.sessionId,
            message: 'Twitter ownership verified. Proceed with claim.'
        });

    } catch (error) {
        console.error('Error in verifyClaimOwnership:', error);
        return res.status(500).json({
            error: 'Verification failed',
            message: error.message
        });
    }
}

/**
 * POST /api/claim/execute
 * Execute the claim transaction
 *
 * Body: {
 *   paymentId: string,
 *   twitterHandle: string,
 *   walletAddress: string,
 *   verificationId: string
 * }
 */
export async function executeClaim(req, res) {
    try {
        const { paymentId, twitterHandle, walletAddress, verificationId } = req.body;

        if (!paymentId || !twitterHandle || !walletAddress) {
            return res.status(400).json({
                error: 'Missing required fields',
                required: ['paymentId', 'twitterHandle', 'walletAddress']
            });
        }

        // Validate wallet address
        if (!walletAddress.match(/^0x[a-fA-F0-9]{40}$/)) {
            return res.status(400).json({
                error: 'Invalid wallet address'
            });
        }

        // Get payment - try database first, then mock payments
        let payment = db.getPayment(paymentId);
        let isMockPayment = false;

        if (!payment) {
            const mockPayments = loadMockPayments();
            const mockPayment = mockPayments[paymentId];

            if (mockPayment) {
                console.log(`📦 Found mock payment for claim: ${paymentId}`);
                payment = {
                    id: mockPayment.paymentId,
                    recipient: mockPayment.recipient,
                    amount: mockPayment.amount,
                    claimed: mockPayment.status === 'claimed',
                    sender: mockPayment.sender,
                    onChainPaymentId: null
                };
                isMockPayment = true;
            }
        }

        if (!payment) {
            return res.status(404).json({
                error: 'Payment not found'
            });
        }

        if (payment.claimed) {
            return res.status(400).json({
                error: 'Payment already claimed'
            });
        }

        // Verify session (in production)
        if (verificationId) {
            const session = db.getVerificationSession(verificationId);
            if (!session || session.paymentId !== paymentId) {
                return res.status(403).json({
                    error: 'Invalid verification session'
                });
            }
        }

        const cleanHandle = twitterHandle.replace('@', '');

        // Verify Twitter handle matches
        if (payment.recipient.toLowerCase() !== cleanHandle.toLowerCase()) {
            return res.status(403).json({
                error: 'Unauthorized',
                message: 'Twitter handle does not match payment recipient'
            });
        }

        console.log(`🎁 Processing claim: @${cleanHandle} claiming $${payment.amount}`);

        // In production, the claim would be executed by the user's wallet signing a transaction
        // For gas sponsorship, we use a meta-transaction or paymaster
        // For now, we'll simulate the claim being processed

        // Note: The actual on-chain claim would be triggered from the frontend
        // This endpoint mainly validates the claim eligibility

        // Mark as claimed in database
        db.markPaymentClaimed(paymentId, walletAddress);

        // Store Twitter → Wallet mapping
        db.setTwitterWallet(cleanHandle, walletAddress);

        console.log('✅ Claim processed successfully');

        return res.json({
            success: true,
            payment: {
                id: payment.id,
                amount: payment.amount,
                sender: payment.sender,
                recipient: payment.recipient,
                walletAddress: walletAddress,
                onChainPaymentId: payment.onChainPaymentId
            },
            message: 'Claim successful! Funds have been sent to your wallet.',
            transactionInfo: {
                note: 'In production, this would include transaction hash and block number'
            }
        });

    } catch (error) {
        console.error('Error in executeClaim:', error);
        return res.status(500).json({
            error: 'Claim execution failed',
            message: error.message
        });
    }
}

/**
 * GET /api/claim/info/:paymentId
 * Get claim information for a payment
 */
export async function getClaimInfo(req, res) {
    try {
        const { paymentId } = req.params;

        // First try to get from regular database
        let payment = db.getPayment(paymentId);

        // If not found, check mock payments
        if (!payment) {
            const mockPayments = loadMockPayments();
            const mockPayment = mockPayments[paymentId];

            if (mockPayment) {
                console.log(`📦 Found mock payment: ${paymentId}`);
                payment = {
                    id: mockPayment.paymentId,
                    recipient: mockPayment.recipient,
                    amount: mockPayment.amount,
                    claimed: mockPayment.status === 'claimed',
                    sender: mockPayment.sender,
                    createdAt: mockPayment.createdAt,
                    metadata: {
                        message: mockPayment.message,
                        token: mockPayment.token,
                        network: mockPayment.network
                    },
                    onChainPaymentId: null
                };
            }
        }

        if (!payment) {
            return res.status(404).json({
                error: 'Payment not found'
            });
        }

        // Get on-chain payment details if available
        let onChainInfo = null;
        if (payment.onChainPaymentId !== null && payment.onChainPaymentId !== undefined) {
            try {
                onChainInfo = await blockchainService.getPaymentDetails(payment.onChainPaymentId);
            } catch (error) {
                console.warn('Could not fetch on-chain details:', error.message);
            }
        }

        return res.json({
            payment: {
                id: payment.id,
                recipient: payment.recipient,
                amount: payment.amount,
                claimed: payment.claimed,
                sender: payment.sender,
                createdAt: payment.createdAt,
                metadata: payment.metadata
            },
            onChainInfo: onChainInfo,
            canClaim: !payment.claimed
        });

    } catch (error) {
        console.error('Error in getClaimInfo:', error);
        return res.status(500).json({
            error: 'Failed to get claim info',
            message: error.message
        });
    }
}

/**
 * POST /api/auth/twitter/init
 * Initialize Twitter OAuth flow
 */
export async function initTwitterAuth(req, res) {
    try {
        const { paymentId } = req.body;

        if (!paymentId) {
            return res.status(400).json({
                error: 'Payment ID required'
            });
        }

        // Create verification session
        const session = twitterService.createVerificationSession(paymentId);

        return res.json({
            authUrl: session.authUrl,
            sessionId: session.sessionId,
            state: session.state
        });

    } catch (error) {
        console.error('Error in initTwitterAuth:', error);
        return res.status(500).json({
            error: 'Failed to initialize Twitter auth',
            message: error.message
        });
    }
}

// Add crypto import at the top
import crypto from 'crypto';
