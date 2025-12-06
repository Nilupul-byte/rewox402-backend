import { ethers } from 'ethers';
import crypto from 'crypto';

/**
 * Blockchain Service for interacting with ClaimablePayments contract
 * Handles all on-chain operations on Avalanche C-Chain
 */

class BlockchainService {
    constructor() {
        this.provider = null;
        this.wallet = null;
        this.contract = null;
        this.usdcContract = null;
        this.initialized = false;
    }

    /**
     * Initialize the blockchain service
     */
    async initialize() {
        if (this.initialized) return;

        const rpcUrl = process.env.AVALANCHE_RPC_URL || 'https://api.avax-test.network/ext/bc/C/rpc';
        const privateKey = process.env.PRIVATE_KEY;
        const contractAddress = process.env.CONTRACT_ADDRESS;
        const usdcAddress = process.env.USDC_ADDRESS || '0x5425890298aed601595a70AB815c96711a31Bc65';

        if (!privateKey) {
            throw new Error('PRIVATE_KEY not set in environment');
        }

        if (!contractAddress) {
            console.warn('⚠️  CONTRACT_ADDRESS not set. Some features will be limited.');
        }

        // Setup provider and wallet
        this.provider = new ethers.JsonRpcProvider(rpcUrl);
        this.wallet = new ethers.Wallet(privateKey, this.provider);

        console.log('✅ Blockchain service initialized');
        console.log('   Wallet address:', this.wallet.address);
        console.log('   Network:', await this.provider.getNetwork());

        // ClaimablePayments contract ABI (minimal for now)
        const contractABI = [
            'function createPayment(string calldata recipientTwitter, uint256 amount, bytes32 x402ProofHash, string calldata proofMetadata) external returns (uint256 paymentId)',
            'function claim(uint256 paymentId, string calldata twitterHandle, address walletAddress, bytes calldata signature) external',
            'function reclaim(uint256 paymentId) external',
            'function getPayment(uint256 paymentId) external view returns (tuple(uint256 id, address sender, string recipientTwitter, uint256 amount, bool claimed, bool reclaimed, uint256 createdAt, bytes32 x402ProofHash, address claimedBy, uint256 claimedAt))',
            'function canReclaim(uint256 paymentId) external view returns (bool)',
            'function getTotalPayments() external view returns (uint256)'
        ];

        // USDC ERC20 ABI
        const usdcABI = [
            'function balanceOf(address account) external view returns (uint256)',
            'function transfer(address to, uint256 amount) external returns (bool)',
            'function approve(address spender, uint256 amount) external returns (bool)',
            'function allowance(address owner, address spender) external view returns (uint256)',
            'function decimals() external view returns (uint8)'
        ];

        if (contractAddress && contractAddress !== 'deployed_contract_address_here') {
            this.contract = new ethers.Contract(contractAddress, contractABI, this.wallet);
        }

        this.usdcContract = new ethers.Contract(usdcAddress, usdcABI, this.wallet);

        this.initialized = true;
    }

    /**
     * Get USDC balance for an address
     * @param {string} address - Wallet address
     * @returns {Promise<string>} Balance in USDC (formatted)
     */
    async getUSDCBalance(address) {
        await this.ensureInitialized();
        const balance = await this.usdcContract.balanceOf(address);
        return ethers.formatUnits(balance, 6); // USDC has 6 decimals
    }

    /**
     * Generate x402 proof hash for a payment
     * @param {object} paymentData - Payment data
     * @returns {string} Proof hash (bytes32)
     */
    generateX402ProofHash(paymentData) {
        const data = JSON.stringify({
            sender: paymentData.sender,
            recipient: paymentData.recipient,
            amount: paymentData.amount,
            timestamp: paymentData.timestamp || Date.now(),
            nonce: crypto.randomBytes(16).toString('hex')
        });

        return ethers.keccak256(ethers.toUtf8Bytes(data));
    }

    /**
     * Create a claimable payment on-chain
     * @param {string} recipientTwitter - Twitter handle (without @)
     * @param {number} amount - Amount in USDC
     * @param {object} metadata - Additional payment metadata
     * @returns {Promise<object>} Transaction result with payment ID
     */
    async createPayment(recipientTwitter, amount, metadata = {}) {
        await this.ensureInitialized();

        if (!this.contract) {
            throw new Error('Contract not initialized. Set CONTRACT_ADDRESS in .env');
        }

        // Convert amount to USDC units (6 decimals)
        const amountInUnits = ethers.parseUnits(amount.toString(), 6);

        // Generate x402 proof hash
        const proofHash = this.generateX402ProofHash({
            sender: this.wallet.address,
            recipient: recipientTwitter,
            amount: amount,
            timestamp: Date.now()
        });

        const proofMetadata = JSON.stringify({
            version: 'x402-v1',
            platform: 'tipx402',
            ...metadata
        });

        try {
            // First, approve USDC spending if needed
            const allowance = await this.usdcContract.allowance(
                this.wallet.address,
                await this.contract.getAddress()
            );

            if (allowance < amountInUnits) {
                console.log('📝 Approving USDC spending...');
                const approveTx = await this.usdcContract.approve(
                    await this.contract.getAddress(),
                    ethers.MaxUint256
                );
                await approveTx.wait();
                console.log('✅ USDC approved');
            }

            // Create payment on-chain
            console.log('💸 Creating payment on-chain...');
            const tx = await this.contract.createPayment(
                recipientTwitter,
                amountInUnits,
                proofHash,
                proofMetadata
            );

            const receipt = await tx.wait();

            // Extract payment ID from event logs
            const event = receipt.logs.find(log => {
                try {
                    const parsed = this.contract.interface.parseLog(log);
                    return parsed.name === 'PaymentCreated';
                } catch {
                    return false;
                }
            });

            let paymentId = null;
            if (event) {
                const parsed = this.contract.interface.parseLog(event);
                paymentId = Number(parsed.args.paymentId);
            }

            console.log('✅ Payment created on-chain. ID:', paymentId);

            return {
                success: true,
                paymentId,
                transactionHash: receipt.hash,
                blockNumber: receipt.blockNumber,
                x402ProofHash: proofHash
            };
        } catch (error) {
            console.error('❌ Error creating payment:', error);
            throw new Error(`Failed to create payment: ${error.message}`);
        }
    }

    /**
     * Get payment details from blockchain
     * @param {number} paymentId - On-chain payment ID
     * @returns {Promise<object>} Payment details
     */
    async getPaymentDetails(paymentId) {
        await this.ensureInitialized();

        if (!this.contract) {
            throw new Error('Contract not initialized');
        }

        const payment = await this.contract.getPayment(paymentId);

        return {
            id: Number(payment.id),
            sender: payment.sender,
            recipientTwitter: payment.recipientTwitter,
            amount: ethers.formatUnits(payment.amount, 6),
            claimed: payment.claimed,
            reclaimed: payment.reclaimed,
            createdAt: Number(payment.createdAt),
            x402ProofHash: payment.x402ProofHash,
            claimedBy: payment.claimedBy,
            claimedAt: Number(payment.claimedAt)
        };
    }

    /**
     * Check if a payment can be reclaimed
     * @param {number} paymentId - On-chain payment ID
     * @returns {Promise<boolean>}
     */
    async canReclaim(paymentId) {
        await this.ensureInitialized();

        if (!this.contract) {
            throw new Error('Contract not initialized');
        }

        return await this.contract.canReclaim(paymentId);
    }

    /**
     * Reclaim an unclaimed payment after 7 days
     * @param {number} paymentId - On-chain payment ID
     * @returns {Promise<object>} Transaction result
     */
    async reclaimPayment(paymentId) {
        await this.ensureInitialized();

        if (!this.contract) {
            throw new Error('Contract not initialized');
        }

        try {
            const tx = await this.contract.reclaim(paymentId);
            const receipt = await tx.wait();

            return {
                success: true,
                transactionHash: receipt.hash,
                blockNumber: receipt.blockNumber
            };
        } catch (error) {
            console.error('❌ Error reclaiming payment:', error);
            throw new Error(`Failed to reclaim payment: ${error.message}`);
        }
    }

    /**
     * Get total number of payments on contract
     * @returns {Promise<number>}
     */
    async getTotalPayments() {
        await this.ensureInitialized();

        if (!this.contract) {
            return 0;
        }

        const total = await this.contract.getTotalPayments();
        return Number(total);
    }

    /**
     * Helper to ensure service is initialized
     */
    async ensureInitialized() {
        if (!this.initialized) {
            await this.initialize();
        }
    }

    /**
     * Get wallet address
     */
    getWalletAddress() {
        return this.wallet ? this.wallet.address : null;
    }
}

export default new BlockchainService();
