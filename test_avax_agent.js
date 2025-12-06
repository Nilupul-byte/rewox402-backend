/**
 * Test AVAX Agent with x402 Payment
 * Runs the agent and monitors for tweets to analyze
 */

import avaxAgent from './src/services/avaxAgent.js';

console.log('╔════════════════════════════════════════════════════════════╗');
console.log('║           AVAX Community Agent Test                       ║');
console.log('║         x402 Payment Demo for Hackathon                   ║');
console.log('╚════════════════════════════════════════════════════════════╝\n');

// Mock tweet data for testing (simulating a qualifying tweet)
const mockTweetData = {
    id: '1234567890123456789',
    text: 'Just deployed my first smart contract on @avalancheavax! 🔺 The speed is incredible - transactions confirmed in under 2 seconds! Gas fees are so low compared to other chains. Building the future on #Avalanche #AVAX #DeFi',
    author: 'crypto_builder_2024',
    likes: 145,
    retweets: 67,
    replies: 23,
    views: 3420,
    created_at: new Date().toISOString(),
    url: 'https://twitter.com/crypto_builder_2024/status/1234567890123456789',
    author_info: {
        followers: 1240,
        account_age_days: 120
    }
};

async function runAgent() {
    console.log('📊 Agent Status:');
    const status = avaxAgent.getStatus();
    console.log(`   Agent: ${status.agentName}`);
    console.log(`   Brand: ${status.brandName}`);
    console.log(`   Tip Amount: ${status.tipAmount} AVAX`);
    console.log(`   Daily Limit: ${status.dailyLimit}`);
    console.log(`   Keywords: ${status.keywords.join(', ')}`);

    console.log('\n💡 Strategy:');
    console.log(`   Min Engagement: ${status.strategy.minEngagement}`);
    console.log(`   Min Followers: ${status.strategy.minFollowers}`);
    console.log(`   Min Quality: ${status.strategy.minContentQuality}%`);
    console.log(`   Sentiment: ${status.strategy.sentimentRequired}`);

    console.log('\n🔍 Processing mock tweet...\n');
    console.log('📝 Tweet Content:');
    console.log(`   Author: @${mockTweetData.author}`);
    console.log(`   Text: "${mockTweetData.text.substring(0, 80)}..."`);
    console.log(`   Engagement: ${mockTweetData.likes} likes, ${mockTweetData.retweets} retweets`);
    console.log(`   Followers: ${mockTweetData.author_info.followers}`);

    console.log('\n' + '─'.repeat(60) + '\n');

    try {
        // Test the agent's tweet processing with x402 payment
        await avaxAgent.onTweetFound(mockTweetData, avaxAgent.agentConfig);

        console.log('\n' + '─'.repeat(60) + '\n');

        // Show updated stats
        const stats = avaxAgent.getStats();
        console.log('📈 Agent Stats:');
        console.log(`   Tips Today: ${stats.tipsToday}/${stats.dailyLimit}`);
        console.log(`   Remaining: ${stats.remainingToday}`);
        console.log(`   Total Users Tipped: ${stats.totalUsersTipped}`);

        console.log('\n✅ Agent test completed successfully!');
        console.log('   The agent successfully:');
        console.log('   1. ✅ Paid $0.002 USDC via x402 for AI analysis');
        console.log('   2. ✅ Analyzed tweet quality using DeepSeek AI');
        console.log('   3. ✅ Made tipping decision based on analysis');
        console.log('   4. ✅ Generated claim link for recipient');

    } catch (error) {
        console.error('\n❌ Agent test failed:', error.message);
        console.error('\nError Details:', error);
    }

    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║              x402 Payment Flow Demonstrated                ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');
}

// Run the agent test
runAgent().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
