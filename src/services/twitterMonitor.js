import { TwitterApi } from 'twitter-api-v2';
import dotenv from 'dotenv';
import aiService from './aiService.js';

dotenv.config();

/**
 * Twitter Monitoring Service
 * Monitors Twitter for brand mentions and triggers AI analysis
 */
class TwitterMonitor {
    constructor() {
        // Initialize Twitter client with OAuth 1.0a for read AND write access
        if (process.env.TWITTER_API_KEY && process.env.TWITTER_API_SECRET &&
            process.env.TWITTER_ACCESS_TOKEN && process.env.TWITTER_ACCESS_TOKEN_SECRET) {

            // OAuth 1.0a - Full read/write access
            this.client = new TwitterApi({
                appKey: process.env.TWITTER_API_KEY,
                appSecret: process.env.TWITTER_API_SECRET,
                accessToken: process.env.TWITTER_ACCESS_TOKEN,
                accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET,
            });

            this.readOnlyClient = this.client.readOnly;
            console.log("✅ Twitter Monitor initialized (Read/Write access)");
        } else if (process.env.TWITTER_BEARER_TOKEN) {
            // Fallback to Bearer token (read-only)
            this.client = new TwitterApi(process.env.TWITTER_BEARER_TOKEN);
            this.readOnlyClient = this.client.readOnly;
            console.log("✅ Twitter Monitor initialized (Read-only)");
        } else {
            console.warn("⚠️  Twitter API not configured");
            this.client = null;
        }

        this.isMonitoring = false;
        this.monitoringAgents = new Map();
    }

    /**
     * Start monitoring for an agent
     * @param {object} agentConfig - Agent configuration
     */
    async startMonitoring(agentConfig) {
        const {
            agentAddress,
            brandName,
            keywords,
            excludeKeywords = [],
            strategy,
            onTweetFound
        } = agentConfig;

        if (!this.client) {
            console.error("❌ Twitter API not configured");
            return;
        }

        console.log(`🔍 Starting monitoring for ${brandName} agent`);
        console.log(`   Keywords: ${keywords.join(', ')}`);
        console.log(`   Exclude: ${excludeKeywords.join(', ')}`);

        // Store agent config
        this.monitoringAgents.set(agentAddress, agentConfig);

        // Start polling (every 15 minutes for Free tier)
        const intervalId = setInterval(async () => {
            await this.checkTweets(agentConfig);
        }, 900000); // 15 minutes

        agentConfig.intervalId = intervalId;

        // Run first check immediately
        await this.checkTweets(agentConfig);
    }

    /**
     * Stop monitoring for an agent
     */
    stopMonitoring(agentAddress) {
        const config = this.monitoringAgents.get(agentAddress);
        if (config && config.intervalId) {
            clearInterval(config.intervalId);
            this.monitoringAgents.delete(agentAddress);
            console.log(`🛑 Stopped monitoring for agent ${agentAddress}`);
        }
    }

    /**
     * Check for new tweets
     */
    async checkTweets(agentConfig) {
        try {
            const {
                brandName,
                keywords,
                excludeKeywords,
                strategy,
                onTweetFound,
                lastTweetId
            } = agentConfig;

            console.log(`\n🔍 Checking tweets for ${brandName}...`);

            // Build search query
            const searchQuery = this.buildSearchQuery(keywords, excludeKeywords);

            // Search recent tweets (last 7 days, Free tier limit)
            // Limited to 5 tweets to minimize rate limit issues
            const searchParams = {
                query: searchQuery,
                max_results: 5, // Reduced to 5 for Free tier rate limits
                'tweet.fields': 'created_at,public_metrics,author_id',
                'user.fields': 'username,public_metrics,created_at',
                expansions: 'author_id',
            };

            if (lastTweetId) {
                searchParams.since_id = lastTweetId;
            }

            const response = await this.readOnlyClient.v2.search(searchQuery, searchParams);

            if (!response.data || response.data.data.length === 0) {
                console.log(`   No new tweets found`);
                return;
            }

            const tweets = response.data.data;
            const users = response.data.includes?.users || [];

            // Filter tweets to last 24 hours only
            const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
            const recentTweets = tweets.filter(tweet => {
                const tweetDate = new Date(tweet.created_at);
                return tweetDate >= twentyFourHoursAgo;
            });

            console.log(`   Found ${tweets.length} new tweets (${recentTweets.length} within last 24h)`);

            // Update last tweet ID
            agentConfig.lastTweetId = tweets[0].id;

            // Process each recent tweet
            for (const tweet of recentTweets) {
                const author = users.find(u => u.id === tweet.author_id);

                if (!author) continue;

                // Check if author meets minimum requirements
                if (!this.meetsMinimumRequirements(author, strategy)) {
                    console.log(`   ⏭️  Skipped @${author.username} (doesn't meet requirements)`);
                    continue;
                }

                // Prepare tweet data for AI analysis
                const tweetData = {
                    id: tweet.id,
                    text: tweet.text,
                    author: author.username,
                    authorId: author.id,
                    likes: tweet.public_metrics.like_count,
                    retweets: tweet.public_metrics.retweet_count,
                    replies: tweet.public_metrics.reply_count,
                    views: tweet.public_metrics.impression_count || 0,
                    createdAt: tweet.created_at,
                    authorFollowers: author.public_metrics.followers_count,
                    authorAccountAge: this.calculateAccountAge(author.created_at)
                };

                // Check engagement threshold
                const totalEngagement = tweetData.likes + tweetData.retweets + tweetData.replies;
                if (totalEngagement < strategy.minEngagement) {
                    console.log(`   ⏭️  Skipped @${author.username} (low engagement: ${totalEngagement})`);
                    continue;
                }

                console.log(`   ✅ Analyzing tweet from @${author.username}`);
                console.log(`      "${tweetData.text.substring(0, 60)}..."`);
                console.log(`      Engagement: ${totalEngagement} (${tweetData.likes}❤️ ${tweetData.retweets}🔄)`);

                // Trigger callback with tweet data
                if (onTweetFound) {
                    await onTweetFound(tweetData, agentConfig);
                }
            }

        } catch (error) {
            console.error(`❌ Error checking tweets:`, error.message);

            // Handle rate limiting
            if (error.code === 429) {
                console.log(`   ⏸️  Rate limited. Waiting before retry...`);
            }
        }
    }

    /**
     * Build Twitter search query
     */
    buildSearchQuery(keywords, excludeKeywords = []) {
        // Include any of the keywords
        const includeQuery = keywords.map(k => `"${k}"`).join(' OR ');

        // Exclude keywords
        const excludeQuery = excludeKeywords.map(k => `-"${k}"`).join(' ');

        // Build final query
        let query = `(${includeQuery})`;
        if (excludeQuery) {
            query += ` ${excludeQuery}`;
        }

        // Add filters
        query += ' -is:retweet'; // No retweets
        query += ' lang:en'; // English only

        return query;
    }

    /**
     * Check if author meets minimum requirements
     */
    meetsMinimumRequirements(author, strategy) {
        // Check minimum followers
        if (strategy.minFollowers && author.public_metrics.followers_count < strategy.minFollowers) {
            return false;
        }

        // Check account age
        const accountAge = this.calculateAccountAge(author.created_at);
        if (strategy.minAccountAge && accountAge < strategy.minAccountAge) {
            return false;
        }

        return true;
    }

    /**
     * Calculate account age in days
     */
    calculateAccountAge(createdAt) {
        const created = new Date(createdAt);
        const now = new Date();
        const ageMs = now - created;
        return Math.floor(ageMs / (1000 * 60 * 60 * 24));
    }

    /**
     * Post mention tweet (for demo/testing)
     * Posts a standalone tweet mentioning the user instead of replying
     */
    async replyToTweet(tweetId, message) {
        if (!this.client) {
            console.error("❌ Twitter API not configured for posting");
            return null;
        }

        try {
            // For demo: Post as standalone tweet instead of reply
            // Message already contains @username mention
            const response = await this.client.v2.tweet(message);
            console.log(`   💬 Posted reward tweet`);
            return response.data;
        } catch (error) {
            console.error(`   ❌ Failed to post tweet:`, error.message);
            return null;
        }
    }

    /**
     * Get agent monitoring status
     */
    getMonitoringStatus() {
        return {
            isMonitoring: this.isMonitoring,
            activeAgents: Array.from(this.monitoringAgents.keys()),
            count: this.monitoringAgents.size
        };
    }

    /**
     * Check if Twitter API is configured
     */
    isConfigured() {
        return !!this.client;
    }
}

// Export singleton instance
export default new TwitterMonitor();
