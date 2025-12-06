import avaxAgent from '../services/avaxAgent.js';
import twitterMonitor from '../services/twitterMonitor.js';

/**
 * Agent Controller
 * Controls the AVAX Community Agent and monitoring
 */

/**
 * Start the AVAX agent
 */
export async function startAgent(req, res) {
    try {
        console.log("\n📡 API: Start AVAX Agent requested");

        const started = await avaxAgent.start();

        if (started) {
            return res.json({
                success: true,
                message: "AVAX Community Agent started successfully",
                status: avaxAgent.getStatus()
            });
        } else {
            return res.status(500).json({
                success: false,
                error: "Failed to start agent. Check Twitter API configuration."
            });
        }

    } catch (error) {
        console.error("Error starting agent:", error);
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
}

/**
 * Stop the AVAX agent
 */
export async function stopAgent(req, res) {
    try {
        console.log("\n📡 API: Stop AVAX Agent requested");

        avaxAgent.stop();

        return res.json({
            success: true,
            message: "AVAX Community Agent stopped",
            status: avaxAgent.getStatus()
        });

    } catch (error) {
        console.error("Error stopping agent:", error);
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
}

/**
 * Get agent status
 */
export async function getAgentStatus(req, res) {
    try {
        const status = avaxAgent.getStatus();
        const stats = avaxAgent.getStats();
        const twitterStatus = twitterMonitor.getMonitoringStatus();

        return res.json({
            success: true,
            agent: status,
            stats,
            twitter: twitterStatus
        });

    } catch (error) {
        console.error("Error getting agent status:", error);
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
}

/**
 * Get agent statistics
 */
export async function getAgentStats(req, res) {
    try {
        const stats = avaxAgent.getStats();

        return res.json({
            success: true,
            stats
        });

    } catch (error) {
        console.error("Error getting agent stats:", error);
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
}

/**
 * Test agent with a specific tweet
 */
export async function testAgentWithTweet(req, res) {
    try {
        const { tweetUrl, tweetData } = req.body;

        if (!tweetData) {
            return res.status(400).json({
                success: false,
                error: "Missing tweetData"
            });
        }

        console.log(`\n🧪 Testing agent with tweet from @${tweetData.author}`);

        // Simulate tweet processing
        const result = await avaxAgent.onTweetFound(tweetData, avaxAgent.agentConfig);

        return res.json({
            success: true,
            message: "Tweet processed",
            result
        });

    } catch (error) {
        console.error("Error testing agent:", error);
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
}

/**
 * Get agent configuration
 */
export async function getAgentConfig(req, res) {
    try {
        return res.json({
            success: true,
            config: {
                agentName: avaxAgent.agentConfig.agentName,
                brandName: avaxAgent.agentConfig.brandName,
                keywords: avaxAgent.agentConfig.keywords,
                excludeKeywords: avaxAgent.agentConfig.excludeKeywords,
                strategy: avaxAgent.agentConfig.strategy,
                commentTemplate: avaxAgent.agentConfig.commentTemplate
            }
        });

    } catch (error) {
        console.error("Error getting agent config:", error);
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
}
