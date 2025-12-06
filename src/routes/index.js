import express from 'express';
import {
    getDepositAddress,
    checkBalance,
    getBalance,
    creditBalance
} from '../controllers/depositController.js';
import {
    createTip,
    getPayment,
    getUserTips,
    getStats
} from '../controllers/tipController.js';
import {
    verifyClaimOwnership,
    executeClaim,
    getClaimInfo,
    initTwitterAuth
} from '../controllers/claimController.js';
import {
    analyzeTweet,
    generateMessage,
    recommendTip,
    batchAnalyze,
    evaluateStrategy,
    getCostEstimate,
    healthCheck as aiHealthCheck
} from '../controllers/aiController.js';
import {
    startAgent,
    stopAgent,
    getAgentStatus,
    getAgentStats,
    testAgentWithTweet,
    getAgentConfig
} from '../controllers/agentController.js';
import {
    createX402Payment,
    getX402Info
} from '../controllers/x402PaymentController.js';

const router = express.Router();

// ===== HEALTH CHECK =====
router.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        service: 'TipX402 API',
        timestamp: new Date().toISOString()
    });
});

// ===== DEPOSIT ROUTES =====
router.get('/deposit/:username', getDepositAddress);
router.get('/deposit/check-balance/:username', checkBalance); // Accept GET for easy testing
router.post('/deposit/check-balance/:username', checkBalance); // Also accept POST
router.get('/balance/:username', getBalance);
router.post('/deposit/credit/:username/:amount', creditBalance); // DEMO ONLY - manual credit

// ===== TIP ROUTES =====
router.post('/tip', createTip);
router.get('/tip/:paymentId', getPayment);
router.get('/tips/user/:username', getUserTips);
router.get('/stats', getStats);

// ===== CLAIM ROUTES =====
router.post('/claim/verify', verifyClaimOwnership);
router.post('/claim/execute', executeClaim);
router.get('/claim/info/:paymentId', getClaimInfo);

// ===== AUTH ROUTES =====
router.post('/auth/twitter/init', initTwitterAuth);

// ===== AI ROUTES (Protected by x402) =====
router.post('/ai/analyze-tweet', analyzeTweet);           // $0.01 per analysis
router.post('/ai/generate-message', generateMessage);     // $0.005 per message
router.post('/ai/recommend-tip', recommendTip);           // $0.015 per recommendation
router.post('/ai/batch-analyze', batchAnalyze);           // $0.01 per tweet
router.post('/ai/evaluate-strategy', evaluateStrategy);   // $0.02 per evaluation
router.get('/ai/cost-estimate', getCostEstimate);         // Free
router.get('/ai/health', aiHealthCheck);                  // Free

// ===== AGENT ROUTES (AVAX Community Agent) =====
router.post('/agent/start', startAgent);                  // Start AVAX agent
router.post('/agent/stop', stopAgent);                    // Stop AVAX agent
router.get('/agent/status', getAgentStatus);              // Get agent status
router.get('/agent/stats', getAgentStats);                // Get agent statistics
router.get('/agent/config', getAgentConfig);              // Get agent configuration
router.post('/agent/test', testAgentWithTweet);           // Test agent with tweet

// ===== x402 PAYMENT ROUTES (Thirdweb x402) =====
router.get('/x402/info', getX402Info);                    // x402 service information
router.post('/x402/create-payment', createX402Payment);   // Create payment ($0.01 USDC via x402)

export default router;
