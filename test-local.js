// Test the API locally before deploying
import axios from 'axios';

const BASE_URL = 'http://localhost:3000';

async function testExtractTV() {
    console.log('\n🧪 Testing TV Episode Extraction...\n');
    
    try {
        const response = await axios.get(`${BASE_URL}/api/extract`, {
            params: {
                id: 'summer-time-rendering-season-1-117933',
                type: 'tv',
                season: '1',
                episode: '2'
            }
        });
        
        console.log('✅ TV Episode Test Passed');
        console.log('Status:', response.data.status);
        console.log('Toon URL:', response.data.toonUrl);
        
        if (response.data.data.strmup) {
            console.log('\n📺 Strmup.to:');
            console.log('  Original:', response.data.data.strmup.original);
            console.log('  HLS:', response.data.data.strmup.hls);
            console.log('  Proxied:', response.data.data.strmup.proxied);
        }
        
        if (response.data.data.backup) {
            console.log('\n💾 Backup (as-cdn21):');
            console.log('  Original:', response.data.data.backup.original);
            console.log('  HLS:', response.data.data.backup.hls);
            console.log('  Proxied:', response.data.data.backup.proxied);
        }
        
        return true;
    } catch (error) {
        console.log('❌ TV Episode Test Failed');
        console.log('Error:', error.response?.data || error.message);
        return false;
    }
}

async function testProxy() {
    console.log('\n🧪 Testing Proxy Endpoint...\n');
    
    try {
        const testUrl = 'https://s3-hls2-cdn21.strmupcdn.com/hls/ULPXO6BEFQx60GrsxOMv7yO162dFCR/master.m3u8';
        const response = await axios.get(`${BASE_URL}/api/proxy`, {
            params: {
                url: testUrl,
                referer: 'https://strmup.to/'
            }
        });
        
        console.log('✅ Proxy Test Passed');
        console.log('Status:', response.status);
        console.log('Content-Type:', response.headers['content-type']);
        console.log('CORS:', response.headers['access-control-allow-origin']);
        
        if (response.data.includes('#EXTM3U')) {
            console.log('✅ Valid M3U8 playlist received');
        }
        
        return true;
    } catch (error) {
        console.log('❌ Proxy Test Failed');
        console.log('Error:', error.response?.data || error.message);
        return false;
    }
}

async function testDocumentation() {
    console.log('\n🧪 Testing Documentation Endpoint...\n');
    
    try {
        const response = await axios.get(`${BASE_URL}/api/index`);
        
        console.log('✅ Documentation Test Passed');
        console.log('API Name:', response.data.name);
        console.log('Version:', response.data.version);
        
        return true;
    } catch (error) {
        console.log('❌ Documentation Test Failed');
        console.log('Error:', error.response?.data || error.message);
        return false;
    }
}

async function runTests() {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║                                                            ║');
    console.log('║           🧪 Testing Toonstream API Locally               ║');
    console.log('║                                                            ║');
    console.log('╚════════════════════════════════════════════════════════════╝');
    
    const results = {
        documentation: await testDocumentation(),
        extract: await testExtractTV(),
        proxy: await testProxy()
    };
    
    console.log('\n╔════════════════════════════════════════════════════════════╗');
    console.log('║                      Test Results                          ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');
    
    console.log(`Documentation: ${results.documentation ? '✅ PASS' : '❌ FAIL'}`);
    console.log(`Extract:       ${results.extract ? '✅ PASS' : '❌ FAIL'}`);
    console.log(`Proxy:         ${results.proxy ? '✅ PASS' : '❌ FAIL'}`);
    
    const allPassed = Object.values(results).every(r => r);
    
    if (allPassed) {
        console.log('\n🎉 All tests passed! Ready to deploy to Vercel!');
        console.log('\nNext steps:');
        console.log('1. Run: vercel --prod');
        console.log('2. Get your deployment URL');
        console.log('3. Test with your URL');
    } else {
        console.log('\n⚠️  Some tests failed. Fix issues before deploying.');
    }
}

runTests().catch(console.error);
