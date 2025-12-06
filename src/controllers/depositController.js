import db from '../db/inMemoryDB.js';
import blockchainService from '../services/blockchainService.js';
import { ethers } from 'ethers';

/**
 * Deposit Controller
 * Handles deposit address generation and balance management
 */

/**
 * GET /api/deposit/:username
 * Generate or retrieve deposit address for a user
 */
export async function getDepositAddress(req, res) {
    try {
        const { username } = req.params;

        if (!username) {
            return res.status(400).json({
                error: 'Username is required'
            });
        }

        // Remove @ if present
        const cleanUsername = username.replace('@', '');

        // Check if user exists
        let user = db.getUser(cleanUsername);

        if (user) {
            return res.json({
                username: cleanUsername,
                depositAddress: user.depositAddress,
                balance: user.balance,
                message: 'Existing deposit address'
            });
        }

        // For hackathon demo: Use the deployer wallet as custodial address
        // This way all deposits go to one wallet that can fund on-chain payments
        // In production, use deterministic wallets (HD wallets) for each user
        const custodialWalletAddress = await blockchainService.getWalletAddress();

        // Create user
        user = db.createUser(cleanUsername, custodialWalletAddress);

        return res.json({
            username: cleanUsername,
            depositAddress: user.depositAddress,
            balance: user.balance,
            message: 'New deposit address created',
            instructions: `Send USDC to this address on Avalanche C-Chain. Your balance is tracked separately in our database.`,
            note: 'This is a custodial wallet shared by all users. Balances are tracked individually.'
        });

    } catch (error) {
        console.error('Error in getDepositAddress:', error);
        return res.status(500).json({
            error: 'Failed to generate deposit address',
            message: error.message
        });
    }
}

/**
 * POST /api/deposit/check-balance/:username
 * Check and update balance from deposit address
 */
export async function checkBalance(req, res) {
    try {
        const { username } = req.params;

        if (!username) {
            return res.status(400).json({
                error: 'Username is required'
            });
        }

        const cleanUsername = username.replace('@', '');
        const user = db.getUser(cleanUsername);

        if (!user) {
            return res.status(404).json({
                error: 'User not found',
                message: 'Create a deposit address first'
            });
        }

        // Check on-chain balance
        const onChainBalance = await blockchainService.getUSDCBalance(user.depositAddress);
        const balance = parseFloat(onChainBalance);

        // Update user balance
        db.updateUserBalance(cleanUsername, balance);

        return res.json({
            username: cleanUsername,
            depositAddress: user.depositAddress,
            balance: balance,
            message: 'Balance updated successfully'
        });

    } catch (error) {
        console.error('Error in checkBalance:', error);
        return res.status(500).json({
            error: 'Failed to check balance',
            message: error.message
        });
    }
}

/**
 * GET /api/balance/:username
 * Get current balance for a user
 */
export async function getBalance(req, res) {
    try {
        const { username } = req.params;

        if (!username) {
            return res.status(400).json({
                error: 'Username is required'
            });
        }

        const cleanUsername = username.replace('@', '');
        const user = db.getUser(cleanUsername);

        if (!user) {
            return res.status(404).json({
                error: 'User not found',
                balance: 0
            });
        }

        return res.json({
            username: cleanUsername,
            balance: user.balance,
            depositAddress: user.depositAddress
        });

    } catch (error) {
        console.error('Error in getBalance:', error);
        return res.status(500).json({
            error: 'Failed to get balance',
            message: error.message
        });
    }
}

/**
 * POST /api/deposit/credit/:username/:amount
 * Manually credit balance for testing/demo (REMOVE IN PRODUCTION!)
 */
export async function creditBalance(req, res) {
    try {
        const { username, amount } = req.params;

        if (!username || !amount) {
            return res.status(400).json({
                error: 'Username and amount required'
            });
        }

        const cleanUsername = username.replace('@', '');
        const creditAmount = parseFloat(amount);

        if (creditAmount <= 0 || isNaN(creditAmount)) {
            return res.status(400).json({
                error: 'Invalid amount'
            });
        }

        let user = db.getUser(cleanUsername);

        if (!user) {
            return res.status(404).json({
                error: 'User not found',
                message: 'Create a deposit address first'
            });
        }

        // Credit the balance
        db.addToUserBalance(cleanUsername, creditAmount);
        user = db.getUser(cleanUsername);

        return res.json({
            username: cleanUsername,
            balance: user.balance,
            credited: creditAmount,
            message: `Successfully credited ${creditAmount} USDC (FOR DEMO ONLY)`
        });

    } catch (error) {
        console.error('Error in creditBalance:', error);
        return res.status(500).json({
            error: 'Failed to credit balance',
            message: error.message
        });
    }
}
