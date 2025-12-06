/**
 * In-Memory Database for TipX402
 *
 * This is a simple in-memory storage for development.
 * In production, replace with PostgreSQL/MongoDB
 */

class InMemoryDatabase {
    constructor() {
        // Users: { username: string, depositAddress: string, balance: number, createdAt: timestamp }
        this.users = new Map();

        // Payments: { id: string, sender: string, recipient: string, amount: number,
        //             claimed: boolean, claimLink: string, x402ProofHash: string,
        //             onChainPaymentId: number, createdAt: timestamp, claimedAt?: timestamp }
        this.payments = new Map();

        // Deposit addresses: { address: string, username: string, used: boolean }
        this.depositAddresses = new Map();

        // Twitter verification sessions: { sessionId: string, twitterHandle: string,
        //                                   paymentId: string, expiresAt: timestamp }
        this.verificationSessions = new Map();

        // Twitter to wallet mapping: { twitterHandle: string, walletAddress: string }
        this.twitterWallets = new Map();
    }

    // ===== USER OPERATIONS =====

    createUser(username, depositAddress) {
        if (this.users.has(username)) {
            throw new Error('User already exists');
        }

        const user = {
            username,
            depositAddress,
            balance: 0,
            createdAt: Date.now()
        };

        this.users.set(username, user);
        this.depositAddresses.set(depositAddress, { address: depositAddress, username, used: true });

        return user;
    }

    getUser(username) {
        return this.users.get(username) || null;
    }

    getUserByDepositAddress(depositAddress) {
        const addressInfo = this.depositAddresses.get(depositAddress);
        if (!addressInfo) return null;
        return this.getUser(addressInfo.username);
    }

    updateUserBalance(username, amount) {
        const user = this.users.get(username);
        if (!user) {
            throw new Error('User not found');
        }

        user.balance = amount;
        this.users.set(username, user);

        return user;
    }

    addToUserBalance(username, amount) {
        const user = this.users.get(username);
        if (!user) {
            throw new Error('User not found');
        }

        user.balance += amount;
        this.users.set(username, user);

        return user;
    }

    deductFromUserBalance(username, amount) {
        const user = this.users.get(username);
        if (!user) {
            throw new Error('User not found');
        }

        if (user.balance < amount) {
            throw new Error('Insufficient balance');
        }

        user.balance -= amount;
        this.users.set(username, user);

        return user;
    }

    // ===== PAYMENT OPERATIONS =====

    createPayment(paymentData) {
        const payment = {
            id: paymentData.id,
            sender: paymentData.sender,
            recipient: paymentData.recipient,
            amount: paymentData.amount,
            claimed: false,
            claimLink: paymentData.claimLink,
            x402ProofHash: paymentData.x402ProofHash,
            onChainPaymentId: paymentData.onChainPaymentId,
            createdAt: Date.now(),
            metadata: paymentData.metadata || {}
        };

        this.payments.set(payment.id, payment);
        return payment;
    }

    getPayment(paymentId) {
        return this.payments.get(paymentId) || null;
    }

    getPaymentsByUser(username) {
        return Array.from(this.payments.values())
            .filter(p => p.sender === username || p.recipient === username)
            .sort((a, b) => b.createdAt - a.createdAt);
    }

    getPaymentsBySender(username) {
        return Array.from(this.payments.values())
            .filter(p => p.sender === username)
            .sort((a, b) => b.createdAt - a.createdAt);
    }

    getPaymentsByRecipient(username) {
        return Array.from(this.payments.values())
            .filter(p => p.recipient === username)
            .sort((a, b) => b.createdAt - a.createdAt);
    }

    markPaymentClaimed(paymentId, walletAddress) {
        const payment = this.payments.get(paymentId);
        if (!payment) {
            throw new Error('Payment not found');
        }

        payment.claimed = true;
        payment.claimedAt = Date.now();
        payment.claimedByWallet = walletAddress;

        this.payments.set(paymentId, payment);
        return payment;
    }

    // ===== VERIFICATION SESSION OPERATIONS =====

    createVerificationSession(sessionId, twitterHandle, paymentId) {
        const session = {
            sessionId,
            twitterHandle,
            paymentId,
            expiresAt: Date.now() + (15 * 60 * 1000) // 15 minutes
        };

        this.verificationSessions.set(sessionId, session);
        return session;
    }

    getVerificationSession(sessionId) {
        const session = this.verificationSessions.get(sessionId);

        if (!session) return null;

        // Check if expired
        if (Date.now() > session.expiresAt) {
            this.verificationSessions.delete(sessionId);
            return null;
        }

        return session;
    }

    deleteVerificationSession(sessionId) {
        this.verificationSessions.delete(sessionId);
    }

    // ===== TWITTER WALLET MAPPING =====

    setTwitterWallet(twitterHandle, walletAddress) {
        this.twitterWallets.set(twitterHandle.toLowerCase(), walletAddress);
    }

    getTwitterWallet(twitterHandle) {
        return this.twitterWallets.get(twitterHandle.toLowerCase()) || null;
    }

    // ===== STATISTICS =====

    getStats() {
        const totalUsers = this.users.size;
        const totalPayments = this.payments.size;
        const claimedPayments = Array.from(this.payments.values()).filter(p => p.claimed).length;
        const totalVolume = Array.from(this.payments.values()).reduce((sum, p) => sum + p.amount, 0);

        return {
            totalUsers,
            totalPayments,
            claimedPayments,
            unclaimedPayments: totalPayments - claimedPayments,
            totalVolume
        };
    }

    // ===== UTILITY =====

    clear() {
        this.users.clear();
        this.payments.clear();
        this.depositAddresses.clear();
        this.verificationSessions.clear();
        this.twitterWallets.clear();
    }
}

export default new InMemoryDatabase();
