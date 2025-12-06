import { ethers } from 'ethers';
import dotenv from 'dotenv';

dotenv.config();

const provider = new ethers.JsonRpcProvider(process.env.AVALANCHE_RPC_URL);
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
const usdcAddress = process.env.USDC_ADDRESS;

console.log("💰 Checking USDC Balance...\n");
console.log("Wallet:", wallet.address);

const usdcAbi = ["function balanceOf(address) view returns (uint256)"];
const usdcContract = new ethers.Contract(usdcAddress, usdcAbi, provider);

const balance = await usdcContract.balanceOf(wallet.address);
console.log("USDC Balance:", ethers.formatUnits(balance, 6), "USDC");

if (balance >= ethers.parseUnits("0.01", 6)) {
    console.log("✅ Sufficient balance to send 0.01 USDC!");
} else {
    console.log("❌ Insufficient balance");
}
