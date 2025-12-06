import { ethers } from 'ethers';
import dotenv from 'dotenv';

dotenv.config();

const provider = new ethers.JsonRpcProvider(process.env.AVALANCHE_RPC_URL);
const usdcAddress = process.env.USDC_ADDRESS;

// Check if contract has mint/faucet functions
const testAbi = [
    "function mint(address to, uint256 amount) external",
    "function faucet(uint256 amount) external",
    "function drip() external",
    "function name() view returns (string)",
    "function symbol() view returns (string)"
];

const contract = new ethers.Contract(usdcAddress, testAbi, provider);

console.log("🔍 Checking USDC Contract:", usdcAddress);
console.log("\nTrying to read contract info...\n");

try {
    const name = await contract.name();
    const symbol = await contract.symbol();
    console.log("✅ Token Name:", name);
    console.log("✅ Token Symbol:", symbol);
} catch (e) {
    console.log("ℹ️  Could not read name/symbol");
}

console.log("\nℹ️  To mint testnet USDC, you may need:");
console.log("   1. A faucet website");
console.log("   2. Contract owner privileges");
console.log("   3. Or use a different testnet USDC with public mint");

console.log("\n💡 Suggested Solution:");
console.log("   Use DEMO MODE for hackathon demonstration");
console.log("   The agent works perfectly with fallback analysis!");
