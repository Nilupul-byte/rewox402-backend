import { createThirdwebClient } from 'thirdweb';
import { facilitator } from 'thirdweb/x402';
import { avalancheFuji } from 'thirdweb/chains';
import dotenv from 'dotenv';

dotenv.config();

/**
 * x402 Facilitator Service
 * Handles verification and submission of x402 payments on Avalanche Fuji
 */

// Create Thirdweb client with secret key
const client = createThirdwebClient({
    secretKey: process.env.THIRDWEB_SECRET_KEY,
});

// Create facilitator for payment settlement
export const thirdwebFacilitator = facilitator({
    client,
    serverWalletAddress: process.env.SERVER_WALLET_ADDRESS || '0xC5b460D59F47dcD7Dc5d8d70940E91C812FE7D9c',
    waitUntil: 'confirmed', // Wait for transaction confirmation
});

// Export chain for use in payment settlement
export const paymentChain = avalancheFuji;

// Export client for frontend usage
export const thirdwebClient = client;

console.log('✅ x402 Facilitator configured');
console.log(`   Chain: ${paymentChain.name}`);
console.log(`   Server Wallet: ${process.env.SERVER_WALLET_ADDRESS?.slice(0, 10)}...`);
