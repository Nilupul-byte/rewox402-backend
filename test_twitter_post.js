/**
 * Test Twitter posting with current credentials
 */

import { TwitterApi } from 'twitter-api-v2';
import dotenv from 'dotenv';

dotenv.config();

async function testTwitterPost() {
    console.log('🧪 Testing Twitter post capability...\n');

    // Check credentials
    if (!process.env.TWITTER_API_KEY || !process.env.TWITTER_API_SECRET ||
        !process.env.TWITTER_ACCESS_TOKEN || !process.env.TWITTER_ACCESS_TOKEN_SECRET) {
        console.error('❌ Twitter credentials not found in .env');
        process.exit(1);
    }

    try {
        // Initialize Twitter client with OAuth 1.0a
        const client = new TwitterApi({
            appKey: process.env.TWITTER_API_KEY,
            appSecret: process.env.TWITTER_API_SECRET,
            accessToken: process.env.TWITTER_ACCESS_TOKEN,
            accessSecret: process.env.TWITTER_ACCESS_TOKEN_SECRET,
        });

        console.log('✅ Twitter client initialized');
        console.log('📝 Posting test tweet...\n');

        // Post a test tweet mentioning @reworby
        const tweet = await client.v2.tweet(
            '🤖 Testing x402 AI agent integration! @reworby #Avalanche #x402'
        );

        console.log('✅ Tweet posted successfully!');
        console.log(`🔗 Tweet ID: ${tweet.data.id}`);
        console.log(`🔗 URL: https://twitter.com/user/status/${tweet.data.id}`);

    } catch (error) {
        console.error('❌ Failed to post tweet:', error.message);
        if (error.data) {
            console.error('Error details:', JSON.stringify(error.data, null, 2));
        }
        process.exit(1);
    }
}

testTwitterPost();
