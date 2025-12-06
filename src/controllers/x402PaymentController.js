import { settlePayment } from 'thirdweb/x402';
import { thirdwebFacilitator, paymentChain } from '../services/x402Facilitator.js';
import { TwitterApi } from 'twitter-api-v2';
import { ethers } from 'ethers';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Twitter client for posting tweets
const twitterClient = new TwitterApi({
    appKey: process.env.TWITTER_API_KEY,
    appSecret: process.env.TWITTER_API_SECRET,
    accessToken: process.env.TWITTER_ACCESS_TOKEN,
    accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET,
});

/**
 * POST /api/x402/create-payment
 * x402-protected endpoint to create a claimable payment
 *
 * Requires $0.01 USDC payment via x402
 *
 * Body: {
 *   recipient: string (Twitter handle, e.g., "@reworby"),
 *   amount: string (USDC amount, e.g., "0.01"),
 *   message: string (optional message)
 * }
 */
export async function createX402Payment(req, res) {
    try {
        const paymentData = req.headers['x-payment'];
        const resourceUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}${req.originalUrl}`;

        console.log('\\n💳 x402 Payment Request Received');
        console.log(`   Resource: ${req.method} ${resourceUrl}`);
        console.log(`   Payment Data: ${paymentData ? 'Present' : 'Missing'}`);

        // Settle payment using Thirdweb facilitator
        const result = await settlePayment({
            resourceUrl,
            method: req.method,
            paymentData,
            payTo: process.env.SERVER_WALLET_ADDRESS,
            network: paymentChain,
            price: '$0.01', // $0.01 USDC to create a payment
            facilitator: thirdwebFacilitator,
        });

        console.log(`   Settlement Status: ${result.status}`);

        // If payment not settled, return 402 response
        if (result.status !== 200) {
            console.log('   ❌ Payment not settled, returning 402');
            return res.status(result.status).json(result.responseBody);
        }

        console.log('   ✅ Payment settled successfully!');

        // Extract request body
        const { recipient, amount, message } = req.body;

        if (!recipient || !amount) {
            return res.status(400).json({
                error: 'Missing required fields',
                required: ['recipient', 'amount']
            });
        }

        // Clean Twitter handle
        const cleanRecipient = recipient.replace('@', '');

        // Generate payment ID
        const paymentId = `x402_${Date.now()}_${cleanRecipient}`;
        const claimLink = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/claim/${paymentId}`;

        console.log(`\\n🎁 Creating payment: ${paymentId}`);
        console.log(`   Recipient: @${cleanRecipient}`);
        console.log(`   Amount: ${amount} USDC`);

        // Create payment record
        const paymentRecord = {
            paymentId,
            recipient: `@${cleanRecipient}`,
            amount,
            token: 'USDC',
            sender: 'TipX402 Platform',
            message: message || `You've received ${amount} USDC! Claim it now.`,
            status: 'pending',
            createdAt: Date.now(),
            claimable: true,
            network: 'Avalanche Fuji',
            txHash: null,
            x402TxHash: result.responseHeaders?.['x-receipt'] || null
        };

        // Save to mock payments file
        const mockPaymentsPath = path.join(__dirname, '../data/mockPayments.json');
        let mockPayments = {};

        if (fs.existsSync(mockPaymentsPath)) {
            const data = fs.readFileSync(mockPaymentsPath, 'utf8');
            mockPayments = JSON.parse(data);
        }

        mockPayments[paymentId] = paymentRecord;
        fs.writeFileSync(mockPaymentsPath, JSON.stringify(mockPayments, null, 2));

        console.log('   ✅ Payment record saved');

        // Post tweet to recipient
        try {
            const tweetMessage = `@${cleanRecipient} 🎁 You've received ${amount} USDC from TipX402!

✨ Claim here: ${claimLink}

Powered by x402 payments on #Avalanche
#TipX402 #x402 #Web3`;

            const tweet = await twitterClient.v2.tweet(tweetMessage);

            console.log('   ✅ Tweet posted successfully!');
            console.log(`   🔗 Tweet URL: https://twitter.com/user/status/${tweet.data.id}`);

            paymentRecord.tweetId = tweet.data.id;
            paymentRecord.tweetUrl = `https://twitter.com/user/status/${tweet.data.id}`;

            // Update payment record with tweet info
            mockPayments[paymentId] = paymentRecord;
            fs.writeFileSync(mockPaymentsPath, JSON.stringify(mockPayments, null, 2));

        } catch (tweetError) {
            console.warn('   ⚠️  Failed to post tweet:', tweetError.message);
        }

        // Return success response
        return res.status(200).json({
            success: true,
            paymentId,
            claimLink,
            recipient: `@${cleanRecipient}`,
            amount,
            message: paymentRecord.message,
            tweetUrl: paymentRecord.tweetUrl,
            x402Receipt: result.responseHeaders?.['x-receipt']
        });

    } catch (error) {
        console.error('\\n❌ Error in createX402Payment:', error);
        return res.status(500).json({
            error: 'Failed to create payment',
            message: error.message
        });
    }
}

/**
 * GET /api/x402/info
 * Information about x402 payment endpoints
 */
export function getX402Info(req, res) {
    return res.json({
        service: 'TipX402 x402 Payment Service',
        protocol: 'x402 HTTP Payment Required',
        chain: 'Avalanche Fuji',
        facilitator: 'Thirdweb',
        endpoints: [
            {
                path: '/api/x402/create-payment',
                method: 'POST',
                price: '$0.01 USDC',
                description: 'Create a claimable payment with x402'
            }
        ],
        documentation: 'https://portal.thirdweb.com/x402'
    });
}
