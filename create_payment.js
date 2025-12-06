import { ethers } from 'ethers';
import dotenv from 'dotenv';

dotenv.config();

const provider = new ethers.JsonRpcProvider(process.env.AVALANCHE_RPC_URL);
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

const claimablePaymentsAddress = process.env.CLAIMABLE_PAYMENTS_ADDRESS;
const usdcAddress = process.env.USDC_ADDRESS;

console.log("🎁 Creating claimable payment for @reworby...\n");

// Contract ABIs
const usdcAbi = [
    "function approve(address spender, uint256 amount) external returns (bool)",
    "function allowance(address owner, address spender) view returns (uint256)"
];

const claimablePaymentsAbi = [
    "function createPayment(address token, uint256 amount, string memory recipient, string memory message) external returns (bytes32)",
    "event PaymentCreated(bytes32 indexed paymentId, address indexed sender, address token, uint256 amount, string recipient)"
];

const usdc = new ethers.Contract(usdcAddress, usdcAbi, wallet);
const payments = new ethers.Contract(claimablePaymentsAddress, claimablePaymentsAbi, wallet);

// Amount: 0.01 USDC
const amount = ethers.parseUnits("0.01", 6);

// Check allowance
console.log("1️⃣ Checking USDC allowance...");
const allowance = await usdc.allowance(wallet.address, claimablePaymentsAddress);
console.log("   Current allowance:", ethers.formatUnits(allowance, 6), "USDC");

if (allowance < amount) {
    console.log("\n2️⃣ Approving USDC spending...");
    const approveTx = await usdc.approve(claimablePaymentsAddress, ethers.parseUnits("1", 6));
    console.log("   Tx:", approveTx.hash);
    await approveTx.wait();
    console.log("   ✅ Approved!");
}

// Create payment
console.log("\n3️⃣ Creating claimable payment...");
const recipient = "@reworby";
const message = "Test payment from TipX402! Claim your 0.01 USDC 🎁";

const tx = await payments.createPayment(usdcAddress, amount, recipient, message);
console.log("   Tx:", tx.hash);

const receipt = await tx.wait();
console.log("   ✅ Payment created!");

// Get payment ID from event
const event = receipt.logs.find(log => {
    try {
        const parsed = payments.interface.parseLog(log);
        return parsed.name === "PaymentCreated";
    } catch {
        return false;
    }
});

if (event) {
    const parsed = payments.interface.parseLog(event);
    const paymentId = parsed.args.paymentId;
    console.log("\n✅ Payment ID:", paymentId);
    console.log("📱 Claim Link: http://localhost:5173/claim/" + paymentId);
}

console.log("\n🎉 Ready to tweet!");
