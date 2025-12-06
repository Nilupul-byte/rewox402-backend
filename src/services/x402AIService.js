import dotenv from "dotenv";
import { ethers } from "ethers";

dotenv.config();

/**
 * x402 AI Service - Pay for AI inferences using USDC via Thirdweb x402
 * This service wraps OpenAI API calls with on-chain USDC payments
 */

class X402AIService {
    constructor() {
        this.thirdwebSecretKey = process.env.THIRDWEB_SECRET_KEY;
        this.thirdwebClientId = process.env.THIRDWEB_CLIENT_ID;
        this.openaiApiKey = process.env.OPENAI_API_KEY;
        this.model = process.env.AI_MODEL || "gpt-4o";
        this.maxTokens = parseInt(process.env.MAX_TOKENS_PER_REQUEST) || 1000;

        // x402 payment configuration
        this.x402Endpoint = "https://api.thirdweb.com/v1/x402/fetchWithPayment";
        this.walletAddress = process.env.PRIVATE_KEY ?
            new ethers.Wallet(process.env.PRIVATE_KEY).address : null;

        // USDC on Avalanche Fuji
        this.usdcAddress = process.env.USDC_ADDRESS;
        this.chainId = 43113; // Avalanche Fuji

        // Payment limits
        this.maxPaymentPerInference = ethers.parseUnits("0.1", 6); // 0.1 USDC max per call

        console.log("✅ x402 AI Service initialized");
        console.log("   Model:", this.model);
        console.log("   Payment Chain: Avalanche Fuji");
        console.log("   Wallet:", this.walletAddress);
        console.log("   Max Payment per Inference:", ethers.formatUnits(this.maxPaymentPerInference, 6), "USDC");
    }

    /**
     * Analyze a tweet using OpenAI via x402 payment layer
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
            console.log("   💳 Using x402 payment layer for AI inference...");

            // Build the OpenAI request
            const openaiRequest = {
                model: this.model,
                messages: [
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
                ],
                max_tokens: this.maxTokens,
                temperature: 0.7
            };

            // Make x402-wrapped API call to OpenAI
            const response = await this.makeX402Request(
                "https://api.openai.com/v1/chat/completions",
                "POST",
                openaiRequest
            );

            if (!response.success) {
                throw new Error(response.error || "x402 payment failed");
            }

            // Parse OpenAI response
            const openaiResponse = response.data;
            const content = openaiResponse.choices[0].message.content;

            // Extract JSON from response
            let analysis;
            try {
                const jsonMatch = content.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    analysis = JSON.parse(jsonMatch[0]);
                } else {
                    throw new Error("No JSON found in response");
                }
            } catch (parseError) {
                console.error("Failed to parse AI response:", content);
                throw new Error("Invalid AI response format");
            }

            // Calculate cost from payment info
            const paymentCost = response.payment ?
                ethers.formatUnits(response.payment.amount, 6) : 0;

            return {
                ...analysis,
                paymentMethod: "x402-usdc",
                paymentCost: parseFloat(paymentCost),
                paymentChain: "Avalanche Fuji",
                paymentTxHash: response.payment?.txHash,
                tokensUsed: openaiResponse.usage?.total_tokens || 0,
                model: this.model,
                timestamp: Date.now(),
            };

        } catch (error) {
            console.error("x402 AI Analysis Error:", error);

            // Fallback to demo mode if payment fails
            return this.fallbackDemoMode(tweetData, strategy);
        }
    }

    /**
     * Make an x402-wrapped API request via Thirdweb
     * @param {string} url - Target API URL
     * @param {string} method - HTTP method
     * @param {object} body - Request body
     * @returns {Promise<object>} - Response with payment info
     */
    async makeX402Request(url, method, body) {
        try {
            const x402Request = {
                url: url,
                method: method,
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${this.openaiApiKey}`
                },
                body: body,
                walletAddress: this.walletAddress,
                maxValue: this.maxPaymentPerInference.toString(),
                chainId: this.chainId,
                asset: this.usdcAddress // USDC token address
            };

            console.log("   📡 Sending x402 payment request...");
            console.log("   💰 Max payment:", ethers.formatUnits(this.maxPaymentPerInference, 6), "USDC");

            const response = await fetch(this.x402Endpoint, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "x-secret-key": this.thirdwebSecretKey
                },
                body: JSON.stringify(x402Request)
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error || `x402 request failed: ${response.status}`);
            }

            const data = await response.json();

            console.log("   ✅ x402 payment completed!");
            if (data.payment) {
                console.log("   💳 Paid:", ethers.formatUnits(data.payment.amount, 6), "USDC");
                console.log("   🔗 Tx:", data.payment.txHash?.slice(0, 10) + "...");
            }

            return {
                success: true,
                data: data.response,
                payment: data.payment
            };

        } catch (error) {
            console.error("   ❌ x402 request failed:", error.message);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Fallback to demo mode if payment fails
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
            paymentMethod: 'demo-mode',
            paymentCost: 0,
            tokensUsed: 0,
            model: 'demo-mode',
            timestamp: Date.now(),
            isDemoMode: true
        };
    }

    /**
     * Check if x402 service is configured properly
     * @returns {boolean}
     */
    isConfigured() {
        return !!(this.thirdwebSecretKey && this.openaiApiKey && this.walletAddress);
    }

    /**
     * Get cost estimate for an inference
     * @returns {string}
     */
    estimateCost() {
        return ethers.formatUnits(this.maxPaymentPerInference, 6) + " USDC";
    }
}

export default new X402AIService();
