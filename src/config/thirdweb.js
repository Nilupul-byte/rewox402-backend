import { createThirdwebClient } from "thirdweb";
import { avalancheFuji } from "thirdweb/chains";
import dotenv from "dotenv";

dotenv.config();

/**
 * Thirdweb Client Configuration
 * Used for x402 facilitator and wallet connections
 */

// Create Thirdweb client with secret key (server-side)
export const thirdwebClient = createThirdwebClient({
  secretKey: process.env.THIRDWEB_SECRET_KEY,
});

// Chain configuration
export const chain = avalancheFuji;

// Server wallet address (for receiving payments)
export const serverWalletAddress = process.env.PRIVATE_KEY
  ? `0x${process.env.PRIVATE_KEY.slice(2)}`
  : process.env.SERVER_WALLET_ADDRESS;

// USDC contract address on Avalanche Fuji
export const USDC_ADDRESS = process.env.USDC_ADDRESS || "0x5425890298aed601595a70AB815c96711a31Bc65";

// Contract addresses
export const CLAIMABLE_PAYMENTS_ADDRESS = process.env.CONTRACT_ADDRESS;

// x402 Configuration
export const x402Config = {
  enabled: process.env.X402_ENABLED === "true",
  waitUntil: "confirmed", // "confirmed" | "submitted" | "simulated"
};

console.log("✅ Thirdweb configuration loaded");
console.log("   Chain:", chain.name);
console.log("   Server Wallet:", serverWalletAddress);
console.log("   x402 Enabled:", x402Config.enabled);
