import { createThirdwebClient } from "thirdweb";
import { avalancheFuji } from "thirdweb/chains";
import dotenv from "dotenv";

dotenv.config();

/**
 * Thirdweb x402 Configuration
 * Sets up the payment facilitator for HTTP 402 payment-required responses
 */

// USDC Fuji Testnet Address
const USDC_FUJI_ADDRESS = "0x5425890298aed601595a70AB815c96711a31Bc65";

// Create Thirdweb client
export const thirdwebClient = createThirdwebClient({
    secretKey: process.env.THIRDWEB_SECRET_KEY,
    clientId: process.env.THIRDWEB_CLIENT_ID,
});

// Configure the x402 facilitator (per official Thirdweb docs)
export const x402Config = {
    client: thirdwebClient,
    serverWalletAddress: "0x4319758C77531929a5e8Bae2a3Dcbd37Aa04702f", // ERC-4337 Smart Account (Facilitator)
};

// Merchant wallet (where payments go)
const MERCHANT_WALLET = "0x4319758C77531929a5e8Bae2a3Dcbd37Aa04702f"; // Can be same as facilitator for testing

// x402 payment resources configuration (using raw amounts like official example)
export const x402Resources = [
    {
        resource: "/api/ai/analyze-tweet",
        price: {
            amount: "10000", // 0.01 USDC (USDC has 6 decimals)
            asset: {
                address: USDC_FUJI_ADDRESS
            }
        },
        recipient: MERCHANT_WALLET,
        chain: avalancheFuji,
        currency: USDC_FUJI_ADDRESS,
    },
    {
        resource: "/api/ai/generate-message",
        price: {
            amount: "5000", // 0.005 USDC
            asset: {
                address: USDC_FUJI_ADDRESS
            }
        },
        recipient: MERCHANT_WALLET,
        chain: avalancheFuji,
        currency: USDC_FUJI_ADDRESS,
    },
    {
        resource: "/api/ai/evaluate-strategy",
        price: {
            amount: "20000", // 0.02 USDC
            asset: {
                address: USDC_FUJI_ADDRESS
            }
        },
        recipient: MERCHANT_WALLET,
        chain: avalancheFuji,
        currency: USDC_FUJI_ADDRESS,
    },
];

/**
 * Get x402 resource configuration by path
 * @param {string} path - API endpoint path
 * @returns {object|null} - Resource configuration or null if not found
 */
export function getResourceConfig(path) {
    return x402Resources.find(r => r.resource === path) || null;
}

/**
 * Check if a path requires x402 payment
 * @param {string} path - API endpoint path
 * @returns {boolean}
 */
export function requiresPayment(path) {
    return x402Resources.some(r => path.startsWith(r.resource));
}

console.log("✅ x402 Facilitator configured");
console.log(`   Chain: Avalanche Fuji Testnet`);
console.log(`   Facilitator (ERC-4337): 0x4319758C77531929a5e8Bae2a3Dcbd37Aa04702f`);
console.log(`   Merchant Wallet: ${MERCHANT_WALLET}`);
console.log(`   USDC Address: ${USDC_FUJI_ADDRESS}`);
console.log(`   Resources: ${x402Resources.length} payment-protected endpoints`);
