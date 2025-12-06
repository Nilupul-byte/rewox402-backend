import twitterMonitor from './twitterMonitor.js';
import blockchainService from './blockchainService.js';
import { ethers } from 'ethers';
import dotenv from 'dotenv';
import { fetchWithX402Payment } from '../utils/x402Client.js';

dotenv.config();

/**
 * AVAX Community Rewards Agent
 * Monitors Twitter for Avalanche mentions and rewards quality engagement
 */
class AvaxAgent {
    constructor() {
        this.agentConfig = {
            // Agent Identity
            agentAddress: process.env.SAMPLE_AGENT_ADDRESS,
            agentName: "AVAX Community Rewards",
            brandName: "Avalanche",

            // Monitoring Keywords
            keywords: [
                "#Avalanche",
                "#AVAX",
                "$AVAX",
                "@avalancheavax",
                "Avalanche blockchain",
                "Avalanche network",
                "Avalanche ecosystem"
            ],

            // Exclude negative/spam
            excludeKeywords: [
                "scam",
                "rug",
                "ponzi",
                "airdrop farm",
                "bot"
            ],

            // AI Strategy
            strategy: {
                minEngagement: 10, // At least 10 total interactions (testing)
                minFollowers: 100, // At least 100 followers
                minAccountAge: 30, // Account at least 30 days old
                minContentQuality: 65, // AI quality score threshold
                sentimentRequired: "positive", // positive/neutral
                tipAmount: 0.1, // 0.1 AVAX per reward
                maxPerDay: 50,
                maxPerUser: 5 // Per user per month
            },

            // Comment Template
            commentTemplate: "🔺 Great content about Avalanche! You've earned {amount} $AVAX from the AVAX Community Rewards program.\n\n✨ Claim here: {claimLink}\n\n#Avalanche #CommunityRewards #TipX402",

            // Tracking
            tipsToday: 0,
            tipsThisMonth: {},
            lastResetDate: new Date().toDateString(),
            isActive: false
        };

        console.log("\n🏔️  AVAX Community Agent initialized");
        console.log(`   Agent Address: ${this.agentConfig.agentAddress}`);
        console.log(`   Reward Amount: ${this.agentConfig.strategy.tipAmount} AVAX`);
    }

    /**
     * Start the agent
     */
    async start() {
        console.log("\n🚀 Starting AVAX Community Agent...");

        // Check if Twitter is configured
        if (!twitterMonitor.isConfigured()) {
            console.error("❌ Cannot start: Twitter API not configured");
            console.log("   Add TWITTER_BEARER_TOKEN to .env file");
            return false;
        }

        // Reset daily counter if needed
        this.checkDailyReset();

        // Start monitoring Twitter
        await twitterMonitor.startMonitoring({
            ...this.agentConfig,
            onTweetFound: this.onTweetFound.bind(this)
        });

        this.agentConfig.isActive = true;
        console.log("✅ AVAX Agent is now active and monitoring Twitter!");
        console.log(`   Monitoring for: ${this.agentConfig.keywords.join(', ')}`);

        return true;
    }

    /**
     * Stop the agent
     */
    stop() {
        console.log("\n🛑 Stopping AVAX Community Agent...");
        twitterMonitor.stopMonitoring(this.agentConfig.agentAddress);
        this.agentConfig.isActive = false;
        console.log("✅ Agent stopped");
    }

    /**
     * Callback when tweet is found
     */
    async onTweetFound(tweetData, agentConfig) {
        try {
            console.log(`\n🤖 Processing tweet from @${tweetData.author}...`);

            // Check daily limit
            if (this.agentConfig.tipsToday >= this.agentConfig.strategy.maxPerDay) {
                console.log(`   ⏸️  Daily limit reached (${this.agentConfig.tipsToday}/${this.agentConfig.strategy.maxPerDay})`);
                return;
            }

            // Check per-user limit
            const userTips = this.agentConfig.tipsThisMonth[tweetData.author] || 0;
            if (userTips >= this.agentConfig.strategy.maxPerUser) {
                console.log(`   ⏸️  User @${tweetData.author} has reached monthly limit (${userTips}/${this.agentConfig.strategy.maxPerUser})`);
                return;
            }

            // AI Analysis via x402 endpoint - Agent pays via x402 protocol
            console.log(`   🤖 Calling x402 AI endpoint (paying via x402)...`);

            const responseData = await fetchWithX402Payment(
                `http://localhost:${process.env.PORT || 3000}/api/ai/analyze-tweet`,
                {
                    method: 'POST',
                    body: JSON.stringify({
                        tweetData,
                        strategy: {
                            ...this.agentConfig.strategy,
                            topicsOfInterest: ["Avalanche", "AVAX", "blockchain", "DeFi"]
                        }
                    })
                },
                process.env.PRIVATE_KEY
            );

            const { analysis } = responseData;

            console.log(`   📊 AI Analysis (via x402):`);
            console.log(`      Should Tip: ${analysis.shouldTip}`);
            console.log(`      Confidence: ${analysis.confidence}%`);
            console.log(`      Quality: ${analysis.qualityScore}/100`);
            console.log(`      Sentiment: ${analysis.sentimentScore}/100`);
            console.log(`      Reasoning: ${analysis.reasoning}`);
            if (analysis.aiProvider === 'deepseek') {
                console.log(`      💰 DeepSeek Cost: $${analysis.cost.toFixed(6)} (${analysis.tokensUsed} tokens)`);
            } else if (analysis.isDemoMode) {
                console.log(`      ⚠️  Demo Mode: Using fallback analysis`);
            }

            // Check if we should tip
            if (!analysis.shouldTip) {
                console.log(`   ❌ Not rewarding: ${analysis.reasoning}`);
                return;
            }

            if (analysis.confidence < 70) {
                console.log(`   ❌ Confidence too low: ${analysis.confidence}%`);
                return;
            }

            // Execute the tip!
            await this.executeTip(tweetData, analysis);

        } catch (error) {
            console.error(`   ❌ Error processing tweet:`, error.message);
        }
    }

    /**
     * Execute tip to user
     */
    async executeTip(tweetData, analysis) {
        try {
            console.log(`\n💰 Executing tip to @${tweetData.author}...`);

            const tipAmount = this.agentConfig.strategy.tipAmount;
            const tipAmountUSDC = 0.01; // Small USDC amount for demo

            // Generate x402 proof
            const proofData = {
                tweetId: tweetData.id,
                recipient: tweetData.author,
                amount: tipAmount,
                timestamp: Date.now(),
                agent: this.agentConfig.agentName,
                nonce: ethers.hexlify(ethers.randomBytes(16))
            };

            const proofHash = ethers.keccak256(
                ethers.toUtf8Bytes(JSON.stringify(proofData))
            );

            // Create payment on-chain (simulated for now)
            // In production, this would call the smart contract
            const paymentId = `avax_${Date.now()}_${tweetData.id.slice(0, 8)}`;

            console.log(`   ✅ Payment created: ${paymentId}`);
            console.log(`   💵 Amount: ${tipAmount} AVAX`);

            // Generate claim link
            const claimLink = `https://tipx402.com/claim/${paymentId}`;

            // Build comment message with @username mention
            const comment = `@${tweetData.author} ` + this.agentConfig.commentTemplate
                .replace('{amount}', tipAmount)
                .replace('{claimLink}', claimLink);

            // Post reward tweet (mentions user)
            console.log(`   💬 Posting reward tweet...`);
            const reply = await twitterMonitor.replyToTweet(tweetData.id, comment);

            if (reply) {
                console.log(`   ✅ Reward tweet posted successfully!`);
                console.log(`   🔗 Tweet: https://twitter.com/user/status/${reply.id}`);
            } else {
                console.log(`   ⚠️  Could not post tweet (Twitter API write access needed)`);
            }

            // Update counters
            this.agentConfig.tipsToday++;
            this.agentConfig.tipsThisMonth[tweetData.author] =
                (this.agentConfig.tipsThisMonth[tweetData.author] || 0) + 1;

            // Log success
            console.log(`\n🎉 REWARD SENT!`);
            console.log(`   👤 Recipient: @${tweetData.author}`);
            console.log(`   💰 Amount: ${tipAmount} AVAX`);
            console.log(`   🔗 Claim: ${claimLink}`);
            console.log(`   📊 Today's Tips: ${this.agentConfig.tipsToday}/${this.agentConfig.strategy.maxPerDay}`);

            return {
                success: true,
                paymentId,
                claimLink,
                amount: tipAmount
            };

        } catch (error) {
            console.error(`   ❌ Failed to execute tip:`, error.message);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Check and reset daily counter
     */
    checkDailyReset() {
        const today = new Date().toDateString();
        if (this.agentConfig.lastResetDate !== today) {
            console.log(`📅 New day! Resetting daily counter`);
            this.agentConfig.tipsToday = 0;
            this.agentConfig.lastResetDate = today;
        }
    }

    /**
     * Get agent status
     */
    getStatus() {
        return {
            isActive: this.agentConfig.isActive,
            agentName: this.agentConfig.agentName,
            brandName: this.agentConfig.brandName,
            tipsToday: this.agentConfig.tipsToday,
            dailyLimit: this.agentConfig.strategy.maxPerDay,
            remainingToday: this.agentConfig.strategy.maxPerDay - this.agentConfig.tipsToday,
            tipAmount: this.agentConfig.strategy.tipAmount,
            keywords: this.agentConfig.keywords,
            strategy: this.agentConfig.strategy
        };
    }

    /**
     * Get agent stats
     */
    getStats() {
        const totalUsersTipped = Object.keys(this.agentConfig.tipsThisMonth).length;
        const totalTipsThisMonth = Object.values(this.agentConfig.tipsThisMonth)
            .reduce((sum, count) => sum + count, 0);

        return {
            ...this.getStatus(),
            totalUsersTipped,
            totalTipsThisMonth,
            tipsPerUser: this.agentConfig.tipsThisMonth
        };
    }
}

// Export singleton instance
export default new AvaxAgent();
