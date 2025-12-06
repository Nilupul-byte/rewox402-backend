import { nanoid } from 'nanoid';
import db from '../db/inMemoryDB.js';
import blockchainService from '../services/blockchainService.js';

/**
 * Tip Controller
 * Handles tip creation and management
 */

/**
 * POST /api/tip
 * Create a new tip payment
 *
 * Body: {
 *   sender: string (Twitter handle),
 *   recipient: string (Twitter handle),
 *   amount: number (USDC amount)
 * }
 */
export async function createTip(req, res) {
    try {
        const { sender, recipient, amount, message } = req.body;

        // Validate input
        if (!sender || !recipient || !amount) {
            return res.status(400).json({
                error: 'Missing required fields',
                required: ['sender', 'recipient', 'amount']
            });
        }

        if (amount <= 0) {
            return res.status(400).json({
                error: 'Amount must be greater than 0'
            });
        }

        // Clean usernames
        const cleanSender = sender.replace('@', '');
        const cleanRecipient = recipient.replace('@', '');

        if (cleanSender === cleanRecipient) {
            return res.status(400).json({
                error: 'Cannot send tip to yourself'
            });
        }

        // Check if sender exists and has sufficient balance
        const senderUser = db.getUser(cleanSender);

        if (!senderUser) {
            return res.status(404).json({
                error: 'Sender not found',
                message: 'Please create a deposit address first'
            });
        }

        if (senderUser.balance < amount) {
            return res.status(400).json({
                error: 'Insufficient balance',
                balance: senderUser.balance,
                required: amount
            });
        }

        // Generate payment ID and claim link
        const paymentId = nanoid(10);
        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
        const claimLink = `${frontendUrl}/claim/${paymentId}`;

        // Create payment on blockchain
        console.log(`💸 Creating tip: @${cleanSender} → @${cleanRecipient} ($${amount})`);

        let onChainResult;
        try {
            onChainResult = await blockchainService.createPayment(
                cleanRecipient,
                amount,
                {
                    sender: cleanSender,
                    message: message || '',
                    platform: 'tipx402'
                }
            );
        } catch (blockchainError) {
            console.error('Blockchain error:', blockchainError);
            return res.status(500).json({
                error: 'Failed to create payment on blockchain',
                message: blockchainError.message
            });
        }

        // Deduct from sender's balance
        db.deductFromUserBalance(cleanSender, amount);

        // Create payment record
        const payment = db.createPayment({
            id: paymentId,
            sender: cleanSender,
            recipient: cleanRecipient,
            amount: amount,
            claimLink: claimLink,
            x402ProofHash: onChainResult.x402ProofHash,
            onChainPaymentId: onChainResult.paymentId,
            metadata: {
                message: message || '',
                transactionHash: onChainResult.transactionHash,
                blockNumber: onChainResult.blockNumber
            }
        });

        console.log('✅ Tip created successfully');

        return res.json({
            success: true,
            payment: {
                id: payment.id,
                sender: payment.sender,
                recipient: payment.recipient,
                amount: payment.amount,
                claimLink: payment.claimLink,
                message: message || '',
                onChainPaymentId: payment.onChainPaymentId,
                transactionHash: onChainResult.transactionHash
            },
            senderBalance: db.getUser(cleanSender).balance
        });

    } catch (error) {
        console.error('Error in createTip:', error);
        return res.status(500).json({
            error: 'Failed to create tip',
            message: error.message
        });
    }
}

/**
 * GET /api/tip/:paymentId
 * Get payment details
 */
export async function getPayment(req, res) {
    try {
        const { paymentId } = req.params;

        const payment = db.getPayment(paymentId);

        if (!payment) {
            return res.status(404).json({
                error: 'Payment not found'
            });
        }

        return res.json({
            payment: {
                id: payment.id,
                sender: payment.sender,
                recipient: payment.recipient,
                amount: payment.amount,
                claimed: payment.claimed,
                claimLink: payment.claimLink,
                createdAt: payment.createdAt,
                claimedAt: payment.claimedAt,
                onChainPaymentId: payment.onChainPaymentId,
                metadata: payment.metadata
            }
        });

    } catch (error) {
        console.error('Error in getPayment:', error);
        return res.status(500).json({
            error: 'Failed to get payment',
            message: error.message
        });
    }
}

/**
 * GET /api/tips/user/:username
 * Get all tips for a user (sent and received)
 */
export async function getUserTips(req, res) {
    try {
        const { username } = req.params;
        const cleanUsername = username.replace('@', '');

        const payments = db.getPaymentsByUser(cleanUsername);

        return res.json({
            username: cleanUsername,
            totalTips: payments.length,
            sent: payments.filter(p => p.sender === cleanUsername),
            received: payments.filter(p => p.recipient === cleanUsername)
        });

    } catch (error) {
        console.error('Error in getUserTips:', error);
        return res.status(500).json({
            error: 'Failed to get user tips',
            message: error.message
        });
    }
}

/**
 * GET /api/stats
 * Get platform statistics
 */
export async function getStats(req, res) {
    try {
        const dbStats = db.getStats();
        const totalOnChainPayments = await blockchainService.getTotalPayments();

        return res.json({
            stats: {
                ...dbStats,
                totalOnChainPayments
            }
        });

    } catch (error) {
        console.error('Error in getStats:', error);
        return res.status(500).json({
            error: 'Failed to get stats',
            message: error.message
        });
    }
}
