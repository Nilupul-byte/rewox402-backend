import deepseekService from '../services/deepseekService.js';
import { settlePayment } from 'thirdweb/x402';
import { thirdwebFacilitator, paymentChain } from '../services/x402Facilitator.js';

/**
 * AI Controller
 * x402-protected AI endpoints using DeepSeek
 */

/**
 * POST /api/ai/analyze-tweet
 * Analyze a tweet for tipping worthiness
 *
 * Protected by x402 - Costs $0.01 per analysis
 *
 * Body: {
 *   tweetUrl: string,
 *   tweetData: {
 *     text: string,
 *     author: string,
 *     likes: number,
 *     retweets: number,
 *     replies: number,
 *     views: number
 *   },
 *   strategy: {
 *     minEngagement: number,
 *     topicsOfInterest: string[],
 *     sentimentPreference: string,
 *     tipAmount: number
 *   }
 * }
 */
export async function analyzeTweet(req, res) {
    try {
        // Payment verification handled by middleware
        // req.x402Payment will be set if payment was verified
        if (req.x402Payment && req.x402Payment.verified) {
            console.log(`✅ x402 payment verified from ${req.x402Payment.from}`);
        }

        const { tweetData, strategy } = req.body;

        if (!tweetData?.text || !tweetData?.author) {
            return res.status(400).json({ error: 'Missing tweetData' });
        }

        console.log(`🤖 AI analyzing tweet from @${tweetData.author}`);

        const analysis = await deepseekService.analyzeTweet(tweetData, strategy);

        console.log(`✅ shouldTip=${analysis.shouldTip}, cost=$${analysis.cost.toFixed(6)}`);

        return res.json({
            success: true,
            analysis: {
                shouldTip: analysis.shouldTip,
                confidence: analysis.confidence,
                recommendedAmount: analysis.recommendedAmount,
                reasoning: analysis.reasoning,
                personalizedMessage: analysis.personalizedMessage,
                topicMatch: analysis.topicMatch,
                sentimentScore: analysis.sentimentScore,
                qualityScore: analysis.qualityScore
            },
            metadata: {
                tokensUsed: analysis.tokensUsed,
                cost: analysis.cost,
                model: analysis.model,
                timestamp: analysis.timestamp
            }
        });

    } catch (error) {
        console.error('Error in analyzeTweet:', error);
        return res.status(500).json({
            error: 'AI analysis failed',
            message: error.message
        });
    }
}

/**
 * POST /api/ai/generate-message
 * Generate a personalized tip message
 *
 * Protected by x402 - Costs $0.005 per message
 *
 * Body: {
 *   recipientHandle: string,
 *   tweetContent: string,
 *   amount: number
 * }
 */
export async function generateMessage(req, res) {
    try {
        const { recipientHandle, tweetContent, amount } = req.body;

        if (!recipientHandle || !tweetContent || !amount) {
            return res.status(400).json({
                error: 'Missing required fields',
                required: ['recipientHandle', 'tweetContent', 'amount']
            });
        }

        console.log(`💬 Generating message for @${recipientHandle}`);

        const result = await aiService.generateTipMessage(
            recipientHandle,
            tweetContent,
            amount
        );

        console.log(`✅ Message generated: "${result.message}"`);
        console.log(`   Tokens Used: ${result.tokensUsed}, Cost: $${result.cost.toFixed(6)} USDC`);

        return res.json({
            success: true,
            message: result.message,
            metadata: {
                tokensUsed: result.tokensUsed,
                cost: result.cost,
                model: result.model,
                timestamp: result.timestamp
            }
        });

    } catch (error) {
        console.error('Error in generateMessage:', error);
        return res.status(500).json({
            error: 'Message generation failed',
            message: error.message
        });
    }
}

/**
 * POST /api/ai/recommend-tip
 * Get a complete tip recommendation (analysis + message)
 *
 * Protected by x402 - Costs $0.015 per recommendation
 *
 * Body: {
 *   tweetData: object,
 *   strategy: object
 * }
 */
export async function recommendTip(req, res) {
    try {
        const { tweetData, strategy } = req.body;

        if (!tweetData || !tweetData.text || !tweetData.author) {
            return res.status(400).json({
                error: 'Missing required fields',
                required: ['tweetData.text', 'tweetData.author']
            });
        }

        console.log(`🎯 Getting tip recommendation for @${tweetData.author}`);

        // First, analyze the tweet
        const analysis = await aiService.analyzeTweet(tweetData, strategy);

        let message = null;
        let totalCost = analysis.cost;
        let totalTokens = analysis.tokensUsed;

        // If we should tip, generate a personalized message
        if (analysis.shouldTip) {
            const messageResult = await aiService.generateTipMessage(
                tweetData.author,
                tweetData.text,
                analysis.recommendedAmount
            );

            message = messageResult.message;
            totalCost += messageResult.cost;
            totalTokens += messageResult.tokensUsed;
        }

        console.log(`✅ Recommendation complete: shouldTip=${analysis.shouldTip}`);
        console.log(`   Total Tokens: ${totalTokens}, Total Cost: $${totalCost.toFixed(6)} USDC`);

        return res.json({
            success: true,
            recommendation: {
                shouldTip: analysis.shouldTip,
                confidence: analysis.confidence,
                amount: analysis.recommendedAmount,
                reasoning: analysis.reasoning,
                message: message,
                qualityScore: analysis.qualityScore,
                sentimentScore: analysis.sentimentScore
            },
            metadata: {
                totalTokensUsed: totalTokens,
                totalCost: totalCost,
                model: analysis.model,
                timestamp: Date.now()
            }
        });

    } catch (error) {
        console.error('Error in recommendTip:', error);
        return res.status(500).json({
            error: 'Tip recommendation failed',
            message: error.message
        });
    }
}

/**
 * POST /api/ai/batch-analyze
 * Analyze multiple tweets at once
 *
 * Protected by x402 - Costs $0.01 per tweet
 *
 * Body: {
 *   tweets: array of tweetData objects,
 *   strategy: object
 * }
 */
export async function batchAnalyze(req, res) {
    try {
        const { tweets, strategy } = req.body;

        if (!tweets || !Array.isArray(tweets) || tweets.length === 0) {
            return res.status(400).json({
                error: 'Invalid tweets array',
                required: 'tweets (non-empty array)'
            });
        }

        if (tweets.length > 10) {
            return res.status(400).json({
                error: 'Too many tweets',
                message: 'Maximum 10 tweets per batch'
            });
        }

        console.log(`🔄 Batch analyzing ${tweets.length} tweets`);

        const results = await aiService.batchAnalyzeTweets(tweets, strategy);

        const totalCost = results.reduce((sum, r) =>
            sum + (r.success ? r.analysis.cost : 0), 0
        );

        const totalTokens = results.reduce((sum, r) =>
            sum + (r.success ? r.analysis.tokensUsed : 0), 0
        );

        console.log(`✅ Batch analysis complete`);
        console.log(`   Success: ${results.filter(r => r.success).length}/${results.length}`);
        console.log(`   Total Tokens: ${totalTokens}, Total Cost: $${totalCost.toFixed(6)} USDC`);

        return res.json({
            success: true,
            results: results,
            metadata: {
                totalAnalyzed: tweets.length,
                successful: results.filter(r => r.success).length,
                failed: results.filter(r => !r.success).length,
                totalTokensUsed: totalTokens,
                totalCost: totalCost
            }
        });

    } catch (error) {
        console.error('Error in batchAnalyze:', error);
        return res.status(500).json({
            error: 'Batch analysis failed',
            message: error.message
        });
    }
}

/**
 * POST /api/ai/evaluate-strategy
 * Evaluate agent strategy effectiveness and get optimization suggestions
 *
 * Protected by x402 - Costs $0.02 per evaluation
 *
 * Body: {
 *   strategyParams: object,
 *   historicalData: {
 *     totalTips: number,
 *     claimed: number,
 *     totalValue: number,
 *     avgCost: number
 *   }
 * }
 */
export async function evaluateStrategy(req, res) {
    try {
        const { strategyParams, historicalData } = req.body;

        if (!strategyParams || !historicalData) {
            return res.status(400).json({
                error: 'Missing required fields',
                required: ['strategyParams', 'historicalData']
            });
        }

        console.log(`📊 Evaluating agent strategy`);

        const evaluation = await aiService.evaluateStrategy(strategyParams, historicalData);

        console.log(`✅ Strategy evaluation complete: score=${evaluation.overallScore}/100`);
        console.log(`   Tokens Used: ${evaluation.tokensUsed}, Cost: $${evaluation.cost.toFixed(6)} USDC`);

        return res.json({
            success: true,
            evaluation: {
                overallScore: evaluation.overallScore,
                strengths: evaluation.strengths,
                weaknesses: evaluation.weaknesses,
                suggestions: evaluation.suggestions,
                expectedImprovement: evaluation.expectedImprovement
            },
            metadata: {
                tokensUsed: evaluation.tokensUsed,
                cost: evaluation.cost
            }
        });

    } catch (error) {
        console.error('Error in evaluateStrategy:', error);
        return res.status(500).json({
            error: 'Strategy evaluation failed',
            message: error.message
        });
    }
}

/**
 * GET /api/ai/cost-estimate
 * Get cost estimates for AI operations
 */
export async function getCostEstimate(req, res) {
    try {
        const estimates = {
            analyzeTweet: aiService.estimateCost(500),
            generateMessage: aiService.estimateCost(100),
            recommendTip: aiService.estimateCost(600),
            evaluateStrategy: aiService.estimateCost(800),
            perToken: aiService.pricePerToken
        };

        return res.json({
            success: true,
            estimates: estimates,
            note: 'Actual costs may vary based on response length'
        });

    } catch (error) {
        console.error('Error in getCostEstimate:', error);
        return res.status(500).json({
            error: 'Failed to get cost estimates',
            message: error.message
        });
    }
}

/**
 * GET /api/ai/health
 * Check if AI service is configured and working
 */
export async function healthCheck(req, res) {
    try {
        const isConfigured = aiService.isConfigured();

        return res.json({
            success: true,
            configured: isConfigured,
            model: aiService.model,
            maxTokens: aiService.maxTokens,
            pricePerToken: aiService.pricePerToken,
            status: isConfigured ? 'ready' : 'not configured'
        });

    } catch (error) {
        console.error('Error in healthCheck:', error);
        return res.status(500).json({
            error: 'Health check failed',
            message: error.message
        });
    }
}
