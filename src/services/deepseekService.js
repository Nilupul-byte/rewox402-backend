import dotenv from "dotenv";

dotenv.config();

/**
 * DeepSeek AI Service - Ultra-affordable AI inference
 * Uses DeepSeek's API which is 100x cheaper than GPT-4
 */

class DeepSeekService {
    constructor() {
        this.apiKey = process.env.DEEPSEEK_API_KEY;
        this.model = "deepseek-chat"; // V3.2 non-thinking mode
        this.baseUrl = "https://api.deepseek.com/v1";
        this.maxTokens = 1000;

        // Pricing (per 1M tokens)
        this.inputPrice = 0.28; // USD per 1M tokens
        this.outputPrice = 0.42; // USD per 1M tokens

        console.log("✅ DeepSeek AI Service initialized");
        console.log("   Model:", this.model);
        console.log("   Cost: $0.28 per 1M input tokens (100x cheaper than GPT-4!)");
    }

    /**
     * Analyze a tweet for tipping worthiness
     * @param {object} tweetData - Tweet information
     * @param {object} strategy - Agent strategy parameters
     * @returns {Promise<object>} - Analysis result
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
            const messages = [
                {
                    role: "system",
                    content: "You are an AI agent that evaluates Twitter content for tipping worthy creators. Respond only in valid JSON format."
                },
                {
                    role: "user",
                    content: `Analyze this tweet and decide if it deserves a tip.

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
}`
                }
            ];

            console.log("   🤖 Calling DeepSeek API...");

            const response = await fetch(`${this.baseUrl}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.apiKey}`
                },
                body: JSON.stringify({
                    model: this.model,
                    messages: messages,
                    max_tokens: this.maxTokens,
                    temperature: 0.7,
                    response_format: { type: "json_object" }
                })
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`DeepSeek API error: ${response.status} - ${errorText}`);
            }

            const data = await response.json();
            const content = data.choices[0].message.content;

            // Parse the JSON response
            let analysis;
            try {
                analysis = JSON.parse(content);
            } catch (parseError) {
                console.error("Failed to parse DeepSeek response:", content);
                throw new Error("Invalid AI response format");
            }

            // Calculate cost
            const inputTokens = data.usage.prompt_tokens;
            const outputTokens = data.usage.completion_tokens;
            const totalTokens = data.usage.total_tokens;
            const cost = (inputTokens * this.inputPrice + outputTokens * this.outputPrice) / 1000000;

            console.log(`   ✅ DeepSeek analysis complete!`);
            console.log(`   💰 Cost: $${cost.toFixed(6)} (${totalTokens} tokens)`);

            return {
                ...analysis,
                tokensUsed: totalTokens,
                cost: cost,
                model: this.model,
                aiProvider: "deepseek",
                timestamp: Date.now(),
            };

        } catch (error) {
            console.error("DeepSeek AI Analysis Error:", error);

            // Fallback to demo mode if DeepSeek fails
            return this.fallbackDemoMode(tweetData, strategy);
        }
    }

    /**
     * Fallback to demo mode if API fails
     * @private
     */
    fallbackDemoMode(tweetData, strategy) {
        console.log("⚠️  Falling back to DEMO MODE - Using mock AI analysis");

        const {
            text,
            likes = 0,
            retweets = 0,
            replies = 0
        } = tweetData;

        const {
            minEngagement = 10,
            tipAmount = 0.1
        } = strategy;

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
            aiProvider: 'fallback',
            timestamp: Date.now(),
            isDemoMode: true
        };
    }

    /**
     * Check if DeepSeek service is configured properly
     * @returns {boolean}
     */
    isConfigured() {
        return !!this.apiKey;
    }

    /**
     * Get cost estimate for an inference
     * @returns {string}
     */
    estimateCost() {
        const avgTokens = 1000;
        const avgCost = (avgTokens * (this.inputPrice + this.outputPrice) / 2) / 1000000;
        return `~$${avgCost.toFixed(6)} per analysis`;
    }
}

export default new DeepSeekService();
