import axios from 'axios';
import crypto from 'crypto';

const DECRYPTION_KEY_HEX = "6b69656d7469656e6d75613931316361";

const USER_AGENTS = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
];

function getRandomUserAgent() {
    return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function unpadPKCS7(paddedData) {
    if (!paddedData || paddedData.length === 0) {
        return Buffer.alloc(0);
    }
    
    const padValue = paddedData[paddedData.length - 1];
    if (padValue < 1 || padValue > 16) {
        return paddedData;
    }
    
    // Check if padding is valid
    for (let i = paddedData.length - padValue; i < paddedData.length; i++) {
        if (paddedData[i] !== padValue) {
            return paddedData;
        }
    }
    
    return paddedData.slice(0, paddedData.length - padValue);
}

function decryptToRawText(encryptedHexStr, keyHex) {
    try {
        const keyBytes = Buffer.from(keyHex, 'hex');
        const fullPayloadBytes = Buffer.from(encryptedHexStr.trim(), 'hex');
        
        if (fullPayloadBytes.length < 16) {
            throw new Error('Encrypted data too short');
        }
        
        const iv = fullPayloadBytes.slice(0, 16);
        const ciphertext = fullPayloadBytes.slice(16);
        
        const decipher = crypto.createDecipheriv('aes-128-cbc', keyBytes, iv);
        let decryptedPadded = decipher.update(ciphertext);
        decryptedPadded = Buffer.concat([decryptedPadded, decipher.final()]);
        
        const decryptedBytes = unpadPKCS7(decryptedPadded);
        return decryptedBytes.toString('utf-8');
    } catch (error) {
        console.error('UPNS Decryption error:', error.message);
        return null;
    }
}

export async function extractFromUpns(playerUrl) {
    try {
        const userAgent = getRandomUserAgent();
        const urlObj = new URL(playerUrl);
        const baseUrl = `${urlObj.protocol}//${urlObj.host}`;
        
        const headers = {
            'User-Agent': userAgent,
            'Referer': `${baseUrl}/`
        };
        
        // Extract video ID from URL
        // Pattern 1: https://cloudy.upns.one/video#VIDEO_ID
        // Pattern 2: https://domain.com/#VIDEO_ID
        // Pattern 3: https://cloudy.upns.one/video (ID might be in page content)
        let videoId = null;
        
        // Try to extract from hash (most common pattern)
        const hashMatch = playerUrl.match(/#([a-zA-Z0-9]+)$/);
        if (hashMatch) {
            videoId = hashMatch[1];
        } else {
            // If no hash, try to fetch the page to find the video ID
            try {
                const pageResponse = await axios.get(playerUrl, {
                    headers,
                    timeout: 10000,
                    maxRedirects: 5
                });
                const pageContent = pageResponse.data;
                
                // Look for video ID in various patterns in the page
                const idPatterns = [
                    /#([a-zA-Z0-9]{5,})/,  // Hash pattern
                    /video[#\?]id=([a-zA-Z0-9]+)/,  // Query param
                    /api\/v1\/video\?id=([a-zA-Z0-9]+)/,  // API call in page
                    /player[^"']*#([a-zA-Z0-9]+)/,  // Player with hash
                    /window\.location\.hash\s*=\s*["']#([a-zA-Z0-9]+)["']/,  // JS hash assignment
                    /hash["\s:=]+["']?#([a-zA-Z0-9]+)["']?/  // Generic hash pattern
                ];
                
                for (const pattern of idPatterns) {
                    const match = pageContent.match(pattern);
                    if (match && match[1] && match[1].length >= 4) {
                        videoId = match[1];
                        console.log(`[UPNS] Found video ID from page content: ${videoId}`);
                        break;
                    }
                }
                
                // If still no ID, try to extract from URL parameters or path
                if (!videoId) {
                    const urlParams = new URL(playerUrl).searchParams;
                    videoId = urlParams.get('id') || urlParams.get('video') || urlParams.get('v');
                    
                    if (!videoId) {
                        // Try to extract from path
                        const pathMatch = playerUrl.match(/\/([a-zA-Z0-9]{5,})(?:\/|$|#)/);
                        if (pathMatch) {
                            videoId = pathMatch[1];
                        }
                    }
                }
            } catch (e) {
                console.error('Failed to fetch page for video ID:', e.message);
            }
        }
        
        if (!videoId) {
            console.error('UPNS: Could not extract video ID from URL:', playerUrl);
            return null;
        }
        
        // Call API endpoint
        const apiUrl = `${baseUrl}/api/v1/video?id=${videoId}&w=1920&h=1200&r=`;
        
        const apiResponse = await axios.get(apiUrl, {
            headers,
            timeout: 10000
        });
        
        const encryptedResponseHex = apiResponse.data;
        
        if (!encryptedResponseHex || typeof encryptedResponseHex !== 'string') {
            console.error('UPNS: Invalid API response');
            return null;
        }
        
        // Decrypt the response
        const decryptedText = decryptToRawText(encryptedResponseHex, DECRYPTION_KEY_HEX);
        
        if (!decryptedText) {
            console.error('UPNS: Failed to decrypt response');
            return null;
        }
        
        // Extract HLS stream URL from JSON
        const sourceMatch = decryptedText.match(/"source"\s*:\s*"([^"]+)"/);
        if (!sourceMatch) {
            console.error('UPNS: No "source" field found in decrypted response');
            return null;
        }
        
        let streamUrl = sourceMatch[1].replace(/\\\//g, '/');
        
        // If streamUrl is relative, make it absolute
        if (streamUrl && !streamUrl.startsWith('http')) {
            streamUrl = new URL(streamUrl, baseUrl).toString();
        }
        
        if (!streamUrl) {
            console.error('UPNS: No stream URL found');
            return null;
        }
        
        return {
            streamUrl,
            headers: {
                'User-Agent': userAgent,
                'Referer': `${baseUrl}/`,
                'Origin': baseUrl
            }
        };
        
    } catch (error) {
        console.error('UPNS extraction error:', error.message);
        return null;
    }
}

