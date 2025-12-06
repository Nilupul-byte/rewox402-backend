import { ethers } from 'ethers';
import dotenv from 'dotenv';

dotenv.config();

/**
 * x402 Payment Client for Node.js
 * Enables backend services (like agents) to make x402 payments using EIP-3009
 */

/**
 * Normalizes ECDSA signature v value to legacy format (27/28)
 *
 * Wallets may produce signatures with different v value formats:
 * - yParity: 0 or 1
 * - Legacy: 27 or 28
 * - EIP-155: chainId * 2 + 35 + yParity
 *
 * Avalanche Fuji requires legacy format (27/28) for compatibility
 */
function normalizeSignatureV(signature, chainId) {
    // Extract v value from signature (last byte)
    const vHex = signature.slice(130);
    const vValue = parseInt(vHex, 16);

    let normalizedV;

    if (vValue === 0 || vValue === 1) {
        // Already in yParity format, convert to legacy
        normalizedV = vValue + 27;
    } else if (vValue === 27 || vValue === 28) {
        // Already in legacy format
        normalizedV = vValue;
    } else if (vValue >= 35) {
        // EIP-155 format: v = chainId * 2 + 35 + yParity
        // Extract yParity: yParity = (v - 35 - chainId * 2) % 2
        const yParity = (vValue - 35 - chainId * 2) % 2;
        normalizedV = yParity + 27;
    } else {
        console.warn('⚠️  Unexpected v value:', vValue, '- attempting fallback');
        normalizedV = vValue;
    }

    // Reconstruct signature with normalized v
    const normalizedSignature = signature.slice(0, 130) + normalizedV.toString(16).padStart(2, '0');

    console.log(`   🔧 Signature V normalized: ${vValue} → ${normalizedV}`);

    return normalizedSignature;
}

/**
 * Make an x402-protected API call from Node.js
 *
 * @param {string} url - The x402-protected endpoint
 * @param {Object} options - Fetch options (method, headers, body)
 * @param {string} privateKey - Private key of the wallet making payment
 * @returns {Promise<any>} - The API response
 */
export async function fetchWithX402Payment(url, options = {}, privateKey = process.env.PRIVATE_KEY) {
    try {
        // Step 1: Make initial request (will return 402)
        console.log('   🔵 Step 1: Making initial request to x402 endpoint...');

        const initialResponse = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                'ngrok-skip-browser-warning': 'true', // Bypass ngrok warning page
                ...(options.headers || {})
            }
        });

        // Step 2: If not 402, return the response
        if (initialResponse.status !== 402) {
            console.log(`   ✅ Response: ${initialResponse.status} (no payment required)`);
            return await initialResponse.json();
        }

        console.log('   🔵 Step 2: Received 402 Payment Required');

        // Step 3: Parse payment requirements (Thirdweb x402 format)
        const paymentRequirements = await initialResponse.json();

        console.log('   🔍 Full 402 Response:', JSON.stringify(paymentRequirements, null, 2));

        // Thirdweb returns payment requirements in "accepts" array
        const payment = paymentRequirements.accepts?.[0] || paymentRequirements.payment;

        if (!payment) {
            throw new Error('No payment requirements found in 402 response');
        }

        // Extract EIP-3009 parameters from the extra field
        const extra = payment.extra || {};

        // Map payment fields to our format
        const paymentSpec = {
            price: payment.maxAmountRequired ? parseFloat(payment.maxAmountRequired) / 1000000 : payment.price, // Convert from base units to USDC
            recipient: payment.payTo || payment.recipient,
            currency: payment.asset || payment.currency,
            chain: {
                id: payment.network ? parseInt(payment.network.split(':')[1]) : payment.chain?.id,
                name: payment.network ? 'Avalanche' : payment.chain?.name
            },
            // CRITICAL: Use these exact values from the 402 response!
            // The server generated these and will only accept a payment with matching values
            validAfter: extra.validAfter !== undefined ? extra.validAfter : 0,
            validBefore: extra.validBefore !== undefined ? extra.validBefore : Math.floor(Date.now() / 1000) + 3600,
            nonce: extra.nonce || ethers.hexlify(ethers.randomBytes(32)),
            // Store the full payment requirement for debugging
            fullPayment: payment
        };

        console.log('   🔵 Step 3: Payment requirements:');
        console.log(`      Price: ${paymentSpec.price} USDC`);
        console.log(`      Recipient: ${paymentSpec.recipient}`);
        console.log(`      Chain: ${paymentSpec.chain.name}`);
        console.log(`      Nonce: ${paymentSpec.nonce}`);
        console.log(`      ValidAfter: ${paymentSpec.validAfter}`);
        console.log(`      ValidBefore: ${paymentSpec.validBefore}`);

        // Create wallet from private key
        const wallet = new ethers.Wallet(privateKey);
        const from = wallet.address;

        console.log(`   💰 Paying from wallet: ${from}`);

        // Step 4: Sign EIP-3009 transferWithAuthorization
        console.log('   🔵 Step 4: Signing EIP-3009 payment authorization...');

        const domain = {
            name: 'USD Coin',
            version: '2',
            chainId: paymentSpec.chain.id,
            verifyingContract: paymentSpec.currency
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

        // Convert price to USDC amount (6 decimals)
        const value = ethers.parseUnits(paymentSpec.price.toString(), 6);

        const message = {
            from: from,
            to: paymentSpec.recipient,
            value: value.toString(),
            validAfter: paymentSpec.validAfter,
            validBefore: paymentSpec.validBefore,
            nonce: paymentSpec.nonce
        };

        // Sign the typed data
        const signature = await wallet.signTypedData(domain, types, message);

        // Normalize signature V value for Avalanche Fuji (requires legacy 27/28 format)
        const normalizedSignature = normalizeSignatureV(signature, paymentSpec.chain.id);
        const sig = ethers.Signature.from(normalizedSignature);

        console.log('   ✅ Payment authorization signed!');

        // Step 5: Create payment data in Thirdweb-compatible format
        const paymentData = {
            from: from,
            to: paymentSpec.recipient,
            value: value.toString(),
            validAfter: paymentSpec.validAfter,
            validBefore: paymentSpec.validBefore,
            nonce: paymentSpec.nonce,
            v: sig.v,
            r: sig.r,
            s: sig.s
        };

        const paymentHeader = Buffer.from(JSON.stringify(paymentData)).toString('base64');

        console.log('   🔵 Step 5: Retrying request with signed payment...');

        // Step 6: Retry request with payment header
        const paidResponse = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                'x-payment': paymentHeader,
                'ngrok-skip-browser-warning': 'true', // Bypass ngrok warning page
                ...(options.headers || {})
            }
        });

        if (!paidResponse.ok) {
            const errorText = await paidResponse.text();
            throw new Error(`x402 payment failed: ${paidResponse.status} - ${errorText}`);
        }

        console.log('   ✅ Payment verified & settled on-chain!');
        console.log(`   💸 Paid ${paymentSpec.price} USDC to ${paymentSpec.recipient.substring(0, 10)}...`);

        return await paidResponse.json();

    } catch (error) {
        console.error('   ❌ x402 payment error:', error.message);
        throw error;
    }
}

/**
 * Simplified version that bypasses x402 for agent's own use
 * (Alternative approach for demo purposes)
 *
 * @param {string} url - The endpoint
 * @param {Object} options - Fetch options
 * @param {string} agentApiKey - Special agent API key that bypasses x402
 * @returns {Promise<any>} - The API response
 */
export async function fetchWithAgentKey(url, options = {}, agentApiKey = process.env.AGENT_API_KEY) {
    const response = await fetch(url, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            'x-agent-key': agentApiKey,
            ...(options.headers || {})
        }
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`API call failed: ${response.status} - ${errorText}`);
    }

    return await response.json();
}

export default {
    fetchWithX402Payment,
    fetchWithAgentKey
};
