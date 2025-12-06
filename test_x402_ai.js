/**
 * Test script for x402 AI endpoint
 * Tests both agent bypass and external user x402 payment requirement
 */

const AGENT_KEY = 'demo_agent_key_12345';
const API_URL = 'http://localhost:3000/api/ai/analyze-tweet';

// Mock tweet data
const mockTweetData = {
    id: '1234567890',
    text: 'Just launched my new DeFi project on @avalancheavax! 🔺 The speed is incredible and gas fees are so low. Building the future of finance on #Avalanche #AVAX #DeFi',
    author: 'crypto_builder',
    likes: 245,
    retweets: 89,
    replies: 34,
    views: 5420,
    created_at: '2024-12-04T10:30:00Z'
};

const strategy = {
    minEngagement: 10,
    minFollowers: 100,
    minAccountAge: 30,
    minContentQuality: 65,
    sentimentRequired: 'positive',
    topicsOfInterest: ['Avalanche', 'AVAX', 'blockchain', 'DeFi']
};

async function testAgentAccess() {
    console.log('\n🤖 TEST 1: Agent Access (Should succeed with agent key)\n');
    console.log('   Testing agent calling its own AI endpoint...');

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-agent-key': AGENT_KEY
            },
            body: JSON.stringify({
                tweetData: mockTweetData,
                strategy: strategy
            })
        });

        const data = await response.json();

        if (response.ok) {
            console.log('   ✅ SUCCESS! Agent accessed AI endpoint');
            console.log(`   📊 Analysis Result:`);
            console.log(`      Should Tip: ${data.analysis.shouldTip}`);
            console.log(`      Confidence: ${data.analysis.confidence}%`);
            console.log(`      Quality: ${data.analysis.qualityScore}/100`);
            console.log(`      Reasoning: ${data.analysis.reasoning}`);
            if (data.metadata) {
                console.log(`   💰 Cost: $${data.metadata.cost?.toFixed(6)} (${data.metadata.tokensUsed} tokens)`);
            }
            return true;
        } else {
            console.log('   ❌ FAILED:', data);
            return false;
        }
    } catch (error) {
        console.log('   ❌ ERROR:', error.message);
        return false;
    }
}

async function testExternalAccess() {
    console.log('\n🌐 TEST 2: External User Access (Should require x402 payment)\n');
    console.log('   Testing external user calling AI endpoint without payment...');

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
                // No x-agent-key and no x-payment header
            },
            body: JSON.stringify({
                tweetData: mockTweetData,
                strategy: strategy
            })
        });

        const data = await response.json();

        if (response.status === 402) {
            console.log('   ✅ SUCCESS! Endpoint correctly requires x402 payment');
            console.log('   💳 Payment Required Response:');
            console.log('      Status:', response.status);
            console.log('      Message:', JSON.stringify(data).substring(0, 150) + '...');
            return true;
        } else if (response.ok) {
            console.log('   ⚠️  WARNING: Endpoint allowed access without payment!');
            console.log('      This should not happen for external users.');
            return false;
        } else {
            console.log('   ❌ Unexpected error:', response.status, data);
            return false;
        }
    } catch (error) {
        console.log('   ❌ ERROR:', error.message);
        return false;
    }
}

async function testInvalidAgentKey() {
    console.log('\n🔒 TEST 3: Invalid Agent Key (Should require x402 payment)\n');
    console.log('   Testing with wrong agent key...');

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-agent-key': 'wrong_key_12345'
            },
            body: JSON.stringify({
                tweetData: mockTweetData,
                strategy: strategy
            })
        });

        const data = await response.json();

        if (response.status === 402) {
            console.log('   ✅ SUCCESS! Invalid key correctly requires x402 payment');
            return true;
        } else {
            console.log('   ❌ FAILED: Should have required x402 payment');
            console.log('      Status:', response.status);
            return false;
        }
    } catch (error) {
        console.log('   ❌ ERROR:', error.message);
        return false;
    }
}

async function runAllTests() {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║         x402 AI Endpoint Test Suite                       ║');
    console.log('║                                                            ║');
    console.log('║  Testing DeepSeek AI integration with x402 payments       ║');
    console.log('╚════════════════════════════════════════════════════════════╝');

    const test1 = await testAgentAccess();
    const test2 = await testExternalAccess();
    const test3 = await testInvalidAgentKey();

    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║                    Test Results                            ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');
    console.log(`   Test 1 (Agent Access):        ${test1 ? '✅ PASS' : '❌ FAIL'}`);
    console.log(`   Test 2 (External Access):     ${test2 ? '✅ PASS' : '❌ FAIL'}`);
    console.log(`   Test 3 (Invalid Agent Key):   ${test3 ? '✅ PASS' : '❌ FAIL'}`);

    const allPassed = test1 && test2 && test3;

    if (allPassed) {
        console.log('\n   🎉 ALL TESTS PASSED!');
        console.log('   ✅ x402 AI endpoint is working correctly');
        console.log('   ✅ Agent can access without payment');
        console.log('   ✅ External users require x402 payment');
    } else {
        console.log('\n   ⚠️  SOME TESTS FAILED');
        console.log('   Please review the output above');
    }

    console.log('\n════════════════════════════════════════════════════════════\n');
}

// Run tests
runAllTests().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
