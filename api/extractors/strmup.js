import axios from 'axios';
import crypto from 'crypto';

const USER_AGENTS = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
];

function getRandomUserAgent() {
    return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function decodePrintable95(encodedHexString, shift) {
    if (!encodedHexString) return "";
    
    try {
        const intermediateString = Buffer.from(encodedHexString, 'hex').toString('latin1');
        let decodedChars = [];
        
        for (let index = 0; index < intermediateString.length; index++) {
            const charCode = intermediateString.charCodeAt(index);
            const s = charCode - 32;
            const i = (s - shift - index) % 95;
            const newCharCode = i + 32;
            decodedChars.push(String.fromCharCode(newCharCode));
        }
        
        return decodedChars.join('');
    } catch (error) {
        return "";
    }
}

export async function extractFromStrmup(playerUrl) {
    try {
        const userAgent = getRandomUserAgent();
        const pageHeaders = { 'User-Agent': userAgent };
        
        const pageResponse = await axios.get(playerUrl, {
            headers: pageHeaders,
            timeout: 10000,
            maxRedirects: 5
        });
        
        const pageContent = pageResponse.data;
        const finalUrl = pageResponse.request.res.responseUrl || playerUrl;
        const urlObj = new URL(finalUrl);
        const baseUrl = `${urlObj.protocol}//${urlObj.host}`;
        
        const headers = {
            'User-Agent': userAgent,
            'Referer': playerUrl,
            'Origin': baseUrl
        };
        
        let streamUrl = null;
        
        // Method 1: decodePrintable95
        if (pageContent.includes('decodePrintable95')) {
            const encodedMatch = pageContent.match(/decodePrintable95\("([a-f0-9]+)"/);
            const shiftMatch = pageContent.match(/__enc_shift\s*=\s*(\d+)/);
            
            if (encodedMatch && shiftMatch) {
                const encodedString = encodedMatch[1];
                const shiftKey = parseInt(shiftMatch[1]);
                streamUrl = decodePrintable95(encodedString, shiftKey);
            }
        }
        
        // Method 2: AES decryption
        if (!streamUrl) {
            const mediaId = playerUrl.split('/').pop();
            const sessionIdMatch = pageContent.match(/'([a-f0-9]{32})'/);
            const encryptedDataMatch = pageContent.match(/'([A-Za-z0-9+/=]{200,})'/);
            
            if (sessionIdMatch && encryptedDataMatch) {
                try {
                    const sessionId = sessionIdMatch[1];
                    const encryptedDataB64 = encryptedDataMatch[1];
                    
                    const keyUrl = `${baseUrl}/ajax/stream?session=${sessionId}`;
                    const keyResponse = await axios.get(keyUrl, { headers, timeout: 10000 });
                    
                    const keyB64 = keyResponse.data;
                    const key = Buffer.from(keyB64, 'base64');
                    const encryptedData = Buffer.from(encryptedDataB64, 'base64');
                    
                    const iv = encryptedData.slice(0, 16);
                    const ciphertext = encryptedData.slice(16);
                    
                    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
                    let decrypted = decipher.update(ciphertext);
                    decrypted = Buffer.concat([decrypted, decipher.final()]);
                    
                    const streamInfo = JSON.parse(decrypted.toString('utf-8'));
                    streamUrl = streamInfo.streaming_url;
                } catch (e) {
                    // Continue to method 3
                }
            }
            
            // Method 3: API endpoint
            if (!streamUrl) {
                try {
                    const sUrl = `${baseUrl}/ajax/stream?filecode=${mediaId}`;
                    const sResponse = await axios.get(sUrl, { headers, timeout: 10000 });
                    const streamInfo = sResponse.data;
                    streamUrl = streamInfo.streaming_url;
                } catch (e) {
                    // Failed
                }
            }
        }
        
        if (!streamUrl) {
            return null;
        }
        
        return {
            streamUrl,
            headers: {
                'User-Agent': userAgent,
                'Referer': baseUrl + '/',
                'Origin': baseUrl
            }
        };
        
    } catch (error) {
        console.error('Strmup extraction error:', error.message);
        return null;
    }
}
