import { openai } from "@ai-sdk/openai";
import { generateText, streamText } from "ai";
import dotenv from "dotenv";

dotenv.config();

/**
 * AI Service for analyzing tweets and generating tip recommendations
 * Uses OpenAI GPT-4 for intelligent content analysis
 */

class AIService {
    constructor() {
        this.model = process.env.AI_MODEL || "gpt-4";
        this.maxTokens = parseInt(process.env.MAX_TOKENS_PER_REQUEST) || 1000;
        this.pricePerToken = parseFloat(process.env.PRICE_PER_INFERENCE_TOKEN) || 0.00001;

        console.log("✅ AI Service initialized");
        console.log("   Model:", this.model);
        console.log("   Max Tokens:", this.maxTokens);
        console.log("   Price per Token:", this.pricePerToken, "USDC");
    }

    /**
     * Analyze a tweet for tipping worthiness
     * @param {object} tweetData - Tweet information
     * @param {object} strategy - Agent strategy parameters
     * @returns {Promise<object>} - Analysis result with tip recommendation
     */
    async analyzeTweet(tweetData, strategy = {}) {
        const {
            text,
            author,
            likes = 0,
            retweets = 0,
            replies = 0,
            views = 0,
        } = tweetData;

        const {
            minEngagement = 10,
            topicsOfInterest = [],
            sentimentPreference = "positive",
            tipAmount = 0.1,
        } = strategy;

        try {
            const prompt = `You are an AI agent that evaluates Twitter content for tipping worthy creators. Analyze this tweet and decide if it deserves a tip.

Tweet Content: "${text}"
Author: @${author}
Engagement: ${likes} likes, ${retweets} retweets, ${replies} replies, ${views} views

Strategy Parameters:
- Minimum Engagement Threshold: ${minEngagement}
- Topics of Interest: ${topicsOfInterest.length > 0 ? topicsOfInterest.join(", ") : "Any"}
- Sentiment Preference: ${sentimentPreference}
- Standard Tip Amount: $${tipAmount} USDC

Evaluation Criteria:
1. Content Quality: Is it original, insightful, or valuable?
2. Engagement Level: Does it meet or exceed the minimum threshold?
3. Topic Relevance: Does it match the topics of interest?
4. Sentiment Analysis: Does the sentiment align with preferences?
5. Creator Value: Is the author providing value to the community?

Respond in JSON format:
{
  "shouldTip": boolean,
  "confidence": number (0-100),
  "recommendedAmount": number (in USDC),
  "reasoning": string (1-2 sentences explaining your decision),
  "personalizedMessage": string (a friendly message to include with the tip),
  "topicMatch": boolean,
  "sentimentScore": number (0-100, where 100 is most positive),
  "qualityScore": number (0-100)
}`;

            const result = await generateText({
                model: openai(this.model),
                prompt: prompt,
                maxTokens: this.maxTokens,
                temperature: 0.7,
            });

            // Parse the JSON response
            let analysis;
            try {
                // Extract JSON from response (handle potential markdown code blocks)
                const jsonMatch = result.text.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    analysis = JSON.parse(jsonMatch[0]);
                } else {
                    throw new Error("No JSON found in response");
                }
            } catch (parseError) {
                console.error("Failed to parse AI response:", result.text);
                throw new Error("Invalid AI response format");
            }

            // Calculate cost
            const tokensUsed = result.usage.totalTokens;
            const cost = tokensUsed * this.pricePerToken;

            return {
                ...analysis,
                tokensUsed,
                cost,
                model: this.model,
                timestamp: Date.now(),
            };
        } catch (error) {
            console.error("AI Analysis Error:", error);

            // DEMO MODE: Return mock analysis if OpenAI fails
            console.log("⚠️  Falling back to DEMO MODE - Using mock AI analysis");

            // Calculate engagement score
            const totalEngagement = likes + retweets + replies;
            const engagementScore = Math.min(100, (totalEngagement / minEngagement) * 50);

            // Simple sentiment analysis based on keywords
            const positiveWords = ['amazing', 'great', 'love', 'awesome', 'incredible', 'best', 'excellent', 'wonderful', 'fantastic'];
            const negativeWords = ['bad', 'terrible', 'worst', 'hate', 'awful', 'scam'];

            const lowerText = text.toLowerCase();
            const hasPositive = positiveWords.some(word => lowerText.includes(word));
            const hasNegative = negativeWords.some(word => lowerText.includes(word));

            let sentimentScore = 50;
            if (hasPositive && !hasNegative) sentimentScore = 85;
            else if (hasNegative) sentimentScore = 20;

            // Quality score based on text length and engagement
            const qualityScore = Math.min(100, (text.length / 2) + engagementScore);

            // Decision logic
            const shouldTip = totalEngagement >= minEngagement && sentimentScore > 40 && qualityScore > 50;

            return {
                shouldTip,
                confidence: shouldTip ? 75 : 45,
                recommendedAmount: tipAmount,
                reasoning: shouldTip
                    ? `This tweet shows strong engagement (${totalEngagement} interactions) and positive sentiment about the topic. The content appears valuable to the community.`
                    : `Tweet doesn't meet minimum requirements. Engagement: ${totalEngagement}/${minEngagement}, Sentiment: ${sentimentScore}/100`,
                personalizedMessage: shouldTip
                    ? `🔺 Great content! You've earned ${tipAmount} AVAX for this valuable contribution to the Avalanche community!`
                    : '',
                topicMatch: true,
                sentimentScore,
                qualityScore: Math.round(qualityScore),
                tokensUsed: 0,
                cost: 0,
                model: 'demo-mode',
                timestamp: Date.now(),
                isDemoMode: true
            };
        }
    }

    /**
     * Generate a personalized tip message
     * @param {string} recipientHandle - Twitter handle of recipient
     * @param {string} tweetContent - Content of the tweet
     * @param {number} amount - Tip amount in USDC
     * @returns {Promise<object>} - Generated message and metadata
     */
    async generateTipMessage(recipientHandle, tweetContent, amount) {
        try {
            const prompt = `Generate a friendly, personalized tip message for a Twitter creator.

Recipient: @${recipientHandle}
Tweet: "${tweetContent}"
Tip Amount: $${amount} USDC

Requirements:
- Be genuine and appreciative
- Reference specific aspects of their content
- Keep it under 200 characters
- Sound human, not robotic
- Include relevant emoji (1-2 max)

Respond with ONLY the message text, no quotes or formatting.`;

            const result = await generateText({
                model: openai(this.model),
                prompt: prompt,
                maxTokens: 100,
                temperature: 0.8,
            });

            const message = result.text.trim().replace(/^["']|["']$/g, "");
            const tokensUsed = result.usage.totalTokens;
            const cost = tokensUsed * this.pricePerToken;

            return {
                message,
                tokensUsed,
                cost,
                model: this.model,
                timestamp: Date.now(),
            };
        } catch (error) {
            console.error("Message Generation Error:", error);
            throw new Error(`Message generation failed: ${error.message}`);
        }
    }

    /**
     * Stream AI analysis (for real-time UI updates)
     * @param {object} tweetData - Tweet information
     * @param {object} strategy - Agent strategy
     * @returns {Promise<object>} - Streaming response
     */
    async analyzeTweetStream(tweetData, strategy = {}) {
        // Similar to analyzeTweet but returns a stream
        // Useful for frontend real-time updates
        const prompt = this._buildAnalysisPrompt(tweetData, strategy);

        return streamText({
            model: openai(this.model),
            prompt: prompt,
            maxTokens: this.maxTokens,
            temperature: 0.7,
        });
    }

    /**
     * Batch analyze multiple tweets
     * @param {Array} tweets - Array of tweet data
     * @param {object} strategy - Agent strategy
     * @returns {Promise<Array>} - Array of analysis results
     */
    async batchAnalyzeTweets(tweets, strategy) {
        const results = [];

        for (const tweet of tweets) {
            try {
                const analysis = await this.analyzeTweet(tweet, strategy);
                results.push({
                    tweetId: tweet.id,
                    analysis,
                    success: true,
                });
            } catch (error) {
                results.push({
                    tweetId: tweet.id,
                    error: error.message,
                    success: false,
                });
            }
        }

        return results;
    }

    /**
     * Evaluate agent strategy effectiveness
     * @param {object} strategyParams - Strategy configuration
     * @param {Array} historicalData - Past tipping results
     * @returns {Promise<object>} - Strategy optimization suggestions
     */
    async evaluateStrategy(strategyParams, historicalData) {
        try {
            const prompt = `You are an AI strategy optimizer for a tipping bot. Analyze this strategy's performance and suggest improvements.

Current Strategy:
${JSON.stringify(strategyParams, null, 2)}

Historical Performance:
- Total Tips Sent: ${historicalData.totalTips}
- Tips Claimed: ${historicalData.claimed}
- Claim Rate: ${(historicalData.claimed / historicalData.totalTips * 100).toFixed(1)}%
- Total Value: $${historicalData.totalValue} USDC
- Average Cost per Analysis: $${historicalData.avgCost}

Provide optimization suggestions in JSON format:
{
  "overallScore": number (0-100),
  "strengths": [string array],
  "weaknesses": [string array],
  "suggestions": [
    {
      "parameter": string,
      "currentValue": any,
      "suggestedValue": any,
      "reasoning": string
    }
  ],
  "expectedImprovement": string
}`;

            const result = await generateText({
                model: openai(this.model),
                prompt: prompt,
                maxTokens: 800,
                temperature: 0.6,
            });

            const jsonMatch = result.text.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                const evaluation = JSON.parse(jsonMatch[0]);
                return {
                    ...evaluation,
                    tokensUsed: result.usage.totalTokens,
                    cost: result.usage.totalTokens * this.pricePerToken,
                };
            }

            throw new Error("Invalid evaluation response");
        } catch (error) {
            console.error("Strategy Evaluation Error:", error);
            throw new Error(`Strategy evaluation failed: ${error.message}`);
        }
    }

    /**
     * Helper to build analysis prompt
     * @private
     */
    _buildAnalysisPrompt(tweetData, strategy) {
        const {
            text,
            author,
            likes = 0,
            retweets = 0,
        } = tweetData;

        const {
            minEngagement = 10,
            topicsOfInterest = [],
            tipAmount = 0.1,
        } = strategy;

        return `Analyze this tweet for tipping worthiness:

Tweet: "${text}"
Author: @${author}
Engagement: ${likes} likes, ${retweets} retweets

Min Engagement: ${minEngagement}
Topics: ${topicsOfInterest.join(", ") || "Any"}
Tip Amount: $${tipAmount}

Should this tweet receive a tip? Respond in JSON.`;
    }

    /**
     * Get cost estimate for an analysis
     * @param {number} estimatedTokens - Estimated token count
     * @returns {number} - Estimated cost in USDC
     */
    estimateCost(estimatedTokens = 500) {
        return estimatedTokens * this.pricePerToken;
    }

    /**
     * Check if AI service is configured properly
     * @returns {boolean}
     */
    isConfigured() {
        return !!process.env.OPENAI_API_KEY;
    }
}

export default new AIService();
