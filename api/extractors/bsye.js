import axios from 'axios';
import crypto from 'crypto';

// Base64 decode with URL-safe alphabet (same as filemoon)
function ft(e) {
    let t = e.replace(/-/g, "+").replace(/_/g, "/");
    let r = t.length % 4 === 0 ? 0 : 4 - (t.length % 4);
    let n = t + "=".repeat(r);
    return Buffer.from(n, 'base64');
}

// Join multiple base64 decoded parts
function xn(e) {
    let t = e.map(part => ft(part));
    return Buffer.concat(t);
}

export async function extractFromBsye(url) {
    try {
        // Extract media_id from URL
        // Pattern: /e/MEDIA_ID or /d/MEDIA_ID
        const match = url.match(/\/(?:e|d)\/([0-9a-zA-Z]+)/);
        if (!match) {
            console.error('[BSYE] Invalid URL format:', url);
            return null;
        }

        const mediaId = match[1];
        const parsedUrl = new URL(url);
        const host = parsedUrl.host;
        
        // Build API URL (same as filemoon)
        const apiUrl = `https://${host}/api/videos/${mediaId}/embed/playback`;

        const headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            "Referer": url,
            "X-Requested-With": "XMLHttpRequest",
            "Accept": "application/json"
        };

        console.log(`[BSYE] Calling API: ${apiUrl}`);

        const response = await axios.get(apiUrl, { 
            headers, 
            timeout: 15000,
            validateStatus: (status) => status < 500
        });

        if (response.status !== 200) {
            console.error(`[BSYE] API returned status ${response.status}`);
            return null;
        }

        const data = response.data;

        if (!data) {
            console.error('[BSYE] No data in API response');
            return null;
        }

        let sources = null;

        // Try plain sources first
        if (data?.sources && Array.isArray(data.sources)) {
            sources = data.sources;
            console.log('[BSYE] Found plain sources');
        }

        // Try encrypted playback data (AES-GCM)
        if (!sources && data?.playback) {
            const pd = data.playback;
            try {
                console.log('[BSYE] Attempting to decrypt playback data');
                
                const iv = ft(pd.iv);
                const key = xn(pd.key_parts);
                const payload = ft(pd.payload);

                // AES-GCM: last 16 bytes are the authentication tag
                const tagLength = 16;
                const ciphertext = payload.subarray(0, payload.length - tagLength);
                const tag = payload.subarray(payload.length - tagLength);

                // Decrypt using AES-256-GCM
                const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
                decipher.setAuthTag(tag);
                let decrypted = decipher.update(ciphertext);
                decrypted = Buffer.concat([decrypted, decipher.final()]);

                const ct = JSON.parse(decrypted.toString('utf8'));
                sources = ct.sources;
                console.log('[BSYE] Successfully decrypted playback data');
            } catch (decryptError) {
                console.error('[BSYE] Decryption error:', decryptError.message);
                // Continue to try other methods
            }
        }

        if (!sources || sources.length === 0) {
            console.error('[BSYE] No video sources found in response');
            return null;
        }

        // Find HLS source (prefer .m3u8, otherwise use first source)
        const hlsSource = sources.find(s => {
            const sourceUrl = s.file || s.url || s.src;
            return sourceUrl && sourceUrl.includes('.m3u8');
        }) || sources[0];

        const fileUrl = hlsSource.file || hlsSource.url || hlsSource.src;

        if (!fileUrl) {
            console.error('[BSYE] No valid file URL in sources');
            return null;
        }

        console.log(`[BSYE] Found stream URL: ${fileUrl}`);

        return {
            streamUrl: fileUrl,
            headers: {
                "User-Agent": headers["User-Agent"],
                "Referer": `https://${host}/`,
                "Origin": `https://${host}`
            }
        };

    } catch (error) {
        console.error('[BSYE] Extraction error:', error.message);
        if (error.response) {
            console.error('[BSYE] Response status:', error.response.status);
            console.error('[BSYE] Response data:', error.response.data);
        }
        return null;
    }
}

