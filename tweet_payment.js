import { TwitterApi } from 'twitter-api-v2';
import dotenv from 'dotenv';

dotenv.config();

// Initialize Twitter client with OAuth 1.0a
const client = new TwitterApi({
    appKey: process.env.TWITTER_API_KEY,
    appSecret: process.env.TWITTER_API_SECRET,
    accessToken: process.env.TWITTER_ACCESS_TOKEN,
    accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET,
});

// Generate payment ID
const paymentId = `usdc_test_${Date.now()}_reworby`;
const claimLink = `http://localhost:5173/claim/${paymentId}`;

const message = `@reworby 🎁 You've received 0.01 USDC from TipX402!

✨ Claim here: ${claimLink}

#TipX402 #x402 #Avalanche`;

console.log("📱 Tweeting payment to @reworby...\n");
console.log("Message:", message);
console.log("\nPayment ID:", paymentId);

try {
    const tweet = await client.v2.tweet(message);
    console.log("\n✅ Tweet posted!");
    console.log("Tweet ID:", tweet.data.id);
    console.log("URL: https://twitter.com/user/status/" + tweet.data.id);

    // Note: For a real payment, you would also need to:
    // 1. Store payment info in database
    // 2. Lock USDC in smart contract
    // 3. Associate paymentId with the locked funds
} catch (error) {
    console.error("\n❌ Error posting tweet:", error.message);

    if (error.data) {
        console.error("Details:", JSON.stringify(error.data, null, 2));
    }
}
