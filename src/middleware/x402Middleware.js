import { getResourceConfig } from "../config/x402.js";
import { ethers } from "ethers";
import dotenv from "dotenv";

dotenv.config();

/**
 * x402 Middleware for Express (Custom Implementation)
 * Handles HTTP 402 Payment Required responses and payment verification
 * Based on EIP-3009 for gasless token transfers
 *
 * This is a simplified version that doesn't rely on Thirdweb's settlement
 */

// USDC Contract ABI for EIP-3009 (only the functions we need)
const USDC_ABI = [
    "function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s) external",
    "function authorizationState(address authorizer, bytes32 nonce) external view returns (bool)",
    "function balanceOf(address account) external view returns (uint256)",
    "function name() external view returns (string)",
    "function version() external view returns (string)"
];

// Initialize provider and USDC contract
const provider = new ethers.JsonRpcProvider(process.env.AVALANCHE_RPC_URL);
const usdcContract = new ethers.Contract(
    process.env.USDC_ADDRESS,
    USDC_ABI,
    provider
);

// Wallet for submitting transactions (facilitator)
const facilitatorWallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

/**
 * x402 Payment Middleware
 * Checks if request has valid payment authorization
 * If not, returns HTTP 402 with payment requirements
 */
export async function x402PaymentMiddleware(req, res, next) {
    const resourceConfig = getResourceConfig(req.path);

    // If route doesn't require payment, skip
    if (!resourceConfig) {
        return next();
    }

    // Check for payment header
    const paymentHeader = req.headers["x-payment"] || req.headers["x-payment-authorization"];

    // If no payment provided, return 402
    if (!paymentHeader) {
        return send402Response(res, resourceConfig, req);
    }

    // Verify and settle the payment
    try {
        await verifyAndSettlePayment(paymentHeader, resourceConfig);

        console.log(`✅ Payment verified and settled for ${req.path}`);
        req.x402Payment = {
            verified: true,
            timestamp: Date.now(),
        };
        next();
    } catch (error) {
        console.error("❌ Payment verification failed:", error.message);

        // If verification fails, send 402 again with error details
        return send402Response(res, resourceConfig, req, error.message);
    }
}

/**
 * Send HTTP 402 Payment Required response
 */
function send402Response(res, resourceConfig, req, errorMessage = null) {
    const nonce = ethers.hexlify(ethers.randomBytes(32));
    const validAfter = 0;
    const validBefore = Math.floor(Date.now() / 1000) + 3600; // Valid for 1 hour

    const response = {
        x402Version: 1,
        error: errorMessage || "Payment required",
        accepts: [
            {
                scheme: "exact",
                network: `eip155:${resourceConfig.chain.id}`,
                maxAmountRequired: resourceConfig.price.amount,
                resource: resourceConfig.resource,
                description: `AI ${resourceConfig.resource.split('/').pop()} service`,
                mimeType: "application/json",
                payTo: resourceConfig.recipient,
                maxTimeoutSeconds: 86400,
                asset: resourceConfig.currency,
                outputSchema: {
                    input: {
                        type: "http",
                        method: "POST",
                        discoverable: true
                    }
                },
                extra: {
                    recipientAddress: resourceConfig.recipient,
                    facilitatorAddress: process.env.SERVER_WALLET_ADDRESS,
                    name: "USD Coin",
                    version: "2",
                    primaryType: "TransferWithAuthorization",
                    nonce: nonce,
                    validAfter: validAfter,
                    validBefore: validBefore
                }
            }
        ]
    };

    return res.status(402).json(response);
}

/**
 * Verify EIP-3009 signature and settle payment on-chain
 */
async function verifyAndSettlePayment(paymentHeader, resourceConfig) {
    // Decode payment data from base64
    const paymentData = JSON.parse(Buffer.from(paymentHeader, 'base64').toString('utf-8'));

    console.log("   🔍 Verifying payment...");
    console.log(`      From: ${paymentData.from}`);
    console.log(`      To: ${paymentData.to}`);
    console.log(`      Value: ${paymentData.value}`);
    console.log(`      Nonce: ${paymentData.nonce}`);

    // Validate payment amount
    const expectedAmount = resourceConfig.price.amount;
    if (paymentData.value !== expectedAmount) {
        throw new Error(`Invalid payment amount: expected ${expectedAmount}, got ${paymentData.value}`);
    }

    // Validate recipient
    if (paymentData.to.toLowerCase() !== resourceConfig.recipient.toLowerCase()) {
        throw new Error(`Invalid recipient: expected ${resourceConfig.recipient}, got ${paymentData.to}`);
    }

    // Check if nonce has already been used
    const nonceUsed = await usdcContract.authorizationState(paymentData.from, paymentData.nonce);
    if (nonceUsed) {
        throw new Error("Nonce already used (payment already processed)");
    }

    // Verify the signature by recovering the signer
    const domain = {
        name: 'USD Coin',
        version: '2',
        chainId: resourceConfig.chain.id,
        verifyingContract: resourceConfig.currency
    };

    const types = {
        TransferWithAuthorization: [
            { name: 'from', type: 'address' },
            { name: 'to', type: 'address' },
            { name: 'value', type: 'uint256' },
            { name: 'validAfter', type: 'uint256' },
            { name: 'validBefore', type: 'uint256' },
            { name: 'nonce', type: 'bytes32' }
        ]
    };

    const message = {
        from: paymentData.from,
        to: paymentData.to,
        value: paymentData.value,
        validAfter: paymentData.validAfter,
        validBefore: paymentData.validBefore,
        nonce: paymentData.nonce
    };

    // Reconstruct signature
    const signature = ethers.Signature.from({
        r: paymentData.r,
        s: paymentData.s,
        v: paymentData.v
    });

    const recoveredAddress = ethers.verifyTypedData(domain, types, message, signature);

    if (recoveredAddress.toLowerCase() !== paymentData.from.toLowerCase()) {
        throw new Error(`Invalid signature: expected ${paymentData.from}, got ${recoveredAddress}`);
    }

    console.log("   ✅ Signature verified!");

    // Submit the payment on-chain
    console.log("   🔵 Submitting payment to blockchain...");

    const usdcWithSigner = usdcContract.connect(facilitatorWallet);
    const tx = await usdcWithSigner.transferWithAuthorization(
        paymentData.from,
        paymentData.to,
        paymentData.value,
        paymentData.validAfter,
        paymentData.validBefore,
        paymentData.nonce,
        paymentData.v,
        paymentData.r,
        paymentData.s
    );

    console.log(`   🔵 Transaction submitted: ${tx.hash}`);
    console.log("   ⏳ Waiting for confirmation...");

    const receipt = await tx.wait();

    console.log(`   ✅ Payment settled on-chain! Block: ${receipt.blockNumber}`);

    return {
        verified: true,
        txHash: tx.hash,
        blockNumber: receipt.blockNumber
    };
}

/**
 * Express error handler for x402 errors
 */
export function x402ErrorHandler(err, req, res, next) {
    if (err.name === "X402PaymentError") {
        return res.status(402).json({
            error: "Payment Required",
            message: err.message,
            paymentRequired: true,
        });
    }
    next(err);
}

console.log("✅ x402 Middleware loaded (Custom Implementation)");
