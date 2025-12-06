import { ethers } from 'ethers';
import dotenv from 'dotenv';

dotenv.config();

const provider = new ethers.JsonRpcProvider(process.env.AVALANCHE_RPC_URL);
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

console.log("🔍 Checking wallet balances...\n");
console.log("Wallet Address:", wallet.address);
console.log("Chain: Avalanche Fuji Testnet\n");

// Check AVAX balance
const avaxBalance = await provider.getBalance(wallet.address);
console.log("💰 AVAX Balance:", ethers.formatEther(avaxBalance), "AVAX");

// Check USDC balance
const usdcAddress = process.env.USDC_ADDRESS;
const usdcAbi = ["function balanceOf(address) view returns (uint256)"];
const usdcContract = new ethers.Contract(usdcAddress, usdcAbi, provider);

try {
    const usdcBalance = await usdcContract.balanceOf(wallet.address);
    console.log("💵 USDC Balance:", ethers.formatUnits(usdcBalance, 6), "USDC");
    
    if (usdcBalance === 0n) {
        console.log("\n⚠️  WARNING: USDC balance is 0!");
        console.log("   You need USDC to pay for x402 API calls");
    }
} catch (error) {
    console.log("❌ Could not check USDC balance:", error.message);
}

console.log("\n📍 Faucet Info:");
console.log("   AVAX Faucet: https://faucet.avax.network/");
console.log("   USDC Address:", usdcAddress);
