import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import routes from './routes/index.js';
import blockchainService from './services/blockchainService.js';
import { x402PaymentMiddleware, x402ErrorHandler } from './middleware/x402Middleware.js';
import './services/x402Facilitator.js'; // Initialize x402 facilitator

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// ===== MIDDLEWARE =====
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] ${req.method} ${req.path}`);
    next();
});

// x402 Payment Middleware (must be before routes)
app.use(x402PaymentMiddleware);

// ===== ROUTES =====
app.use('/api', routes);

// Root endpoint
app.get('/', (req, res) => {
    res.json({
        name: 'TipX402 API',
        version: '1.0.0',
        description: 'Social tipping on X (Twitter) using x402 protocol on Avalanche',
        endpoints: {
            health: '/api/health',
            deposit: '/api/deposit/:username',
            balance: '/api/balance/:username',
            createTip: 'POST /api/tip',
            getTip: '/api/tip/:paymentId',
            claimInfo: '/api/claim/info/:paymentId',
            verifyClaim: 'POST /api/claim/verify',
            executeClaim: 'POST /api/claim/execute',
            stats: '/api/stats'
        },
        docs: 'https://github.com/yourusername/tipx402'
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        error: 'Not found',
        path: req.path
    });
});

// x402 Error handler
app.use(x402ErrorHandler);

// Error handler
app.use((err, req, res, next) => {
    console.error('Error:', err);
    res.status(err.status || 500).json({
        error: err.message || 'Internal server error',
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    });
});

// ===== STARTUP =====
async function startServer() {
    try {
        console.log('');
        console.log('🚀 Starting TipX402 Backend...');
        console.log('');

        // Initialize blockchain service
        console.log('📡 Initializing blockchain service...');
        await blockchainService.initialize();
        console.log('');

        // Start server
        app.listen(PORT, () => {
            console.log('✅ Server started successfully!');
            console.log('');
            console.log(`   📍 API Server: http://localhost:${PORT}`);
            console.log(`   🔗 Frontend: ${process.env.FRONTEND_URL || 'http://localhost:5173'}`);
            console.log(`   🌐 Network: Avalanche ${process.env.AVALANCHE_RPC_URL?.includes('test') ? 'Fuji (Testnet)' : 'Mainnet'}`);
            console.log(`   💰 Wallet: ${blockchainService.getWalletAddress()}`);
            console.log('');
            console.log('📚 API Documentation:');
            console.log(`   Health: GET http://localhost:${PORT}/api/health`);
            console.log(`   Deposit: GET http://localhost:${PORT}/api/deposit/:username`);
            console.log(`   Balance: GET http://localhost:${PORT}/api/balance/:username`);
            console.log(`   Create Tip: POST http://localhost:${PORT}/api/tip`);
            console.log(`   Claim Info: GET http://localhost:${PORT}/api/claim/info/:paymentId`);
            console.log('');
            console.log('💡 Ready to accept requests!');
            console.log('');
        });

    } catch (error) {
        console.error('❌ Failed to start server:', error);
        process.exit(1);
    }
}

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully...');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('\nSIGINT received, shutting down gracefully...');
    process.exit(0);
});

// Start the server
startServer();
