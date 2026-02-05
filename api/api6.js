import axios from 'axios';
import { extractFromUpns } from './extractors/upns.js';

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    res.setHeader('Access-Control-Max-Age', '86400');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'GET') {
        return res.status(405).json({
            status: 'error',
            message: 'Method not allowed. Use GET.'
        });
    }

    const { id, type, season, episode } = req.query;

    if (!id || !type) {
        return res.status(400).json({
            status: 'error',
            message: 'Missing required parameters',
            required: {
                id: 'Anime/Movie ID (e.g., summer-time-rendering-season-1-117933)',
                type: "'tv' or 'movie'",
                season: 'Required for TV (e.g., 1)',
                episode: 'Required for TV (e.g., 2)'
            },
            examples: {
                tv: '/api/api6?id=summer-time-rendering-season-1-117933&type=tv&season=1&episode=2',
                movie: '/api/api6?id=your-name-123456&type=movie'
            }
        });
    }

    if (type !== 'tv' && type !== 'movie') {
        return res.status(400).json({
            status: 'error',
            message: "Type must be 'tv' or 'movie'"
        });
    }

    if (type === 'tv' && (!season || !episode)) {
        return res.status(400).json({
            status: 'error',
            message: 'TV episodes require season and episode parameters',
            example: '/api/api6?id=summer-time-rendering-season-1-117933&type=tv&season=1&episode=2'
        });
    }

    try {
        let toonUrl;
        if (type === 'tv') {
            toonUrl = `https://toonstream.world/episode/${id}-${season}x${episode}/`;
        } else {
            toonUrl = `https://toonstream.world/movies/${id}/`;
        }

        console.log(`[API6] Fetching: ${toonUrl}`);

        const response = await axios.get(toonUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            },
            timeout: 15000
        });

        const html = response.data || '';
        
        // Debug: Log if no UPNS URL found initially
        if (!html.includes('cloudy.upns.one') && !html.includes('upns')) {
            console.log('[API6] Warning: No UPNS references found in HTML');
        }

        // Extract UPNS (cloudy.upns.one) URLs - multiple patterns
        let upnsUrl = null;
        
        // Pattern 1: Direct URL with hash - https://cloudy.upns.one/video#VIDEO_ID
        const upnsRegex1 = /https?:\/\/cloudy\.upns\.one\/video(?:[#?]([a-zA-Z0-9]+))?/gi;
        const upnsMatches1 = [...html.matchAll(upnsRegex1)];
        if (upnsMatches1.length > 0) {
            upnsUrl = upnsMatches1[0][0];
        }
        
        // Pattern 2: Iframe src with UPNS
        if (!upnsUrl) {
            const iframeRegex = /<iframe[^>]+src=["']([^"']*cloudy\.upns\.one[^"']*)["']/gi;
            const iframeMatches = [...html.matchAll(iframeRegex)];
            if (iframeMatches.length > 0) {
                upnsUrl = iframeMatches[0][1];
            }
        }
        
        // Pattern 3: In JavaScript variables or data attributes
        if (!upnsUrl) {
            const jsRegex = /(?:src|url|player|embed|source)["\s:=]+(https?:\/\/cloudy\.upns\.one[^\s"';\)]+)/gi;
            const jsMatches = [...html.matchAll(jsRegex)];
            if (jsMatches.length > 0) {
                upnsUrl = jsMatches[0][1].replace(/['"]/g, '');
            }
        }
        
        // Pattern 4: Just the domain with path - cloudy.upns.one/video
        if (!upnsUrl) {
            const domainRegex = /cloudy\.upns\.one\/video(?:[#?]([a-zA-Z0-9]+))?/gi;
            const domainMatches = [...html.matchAll(domainRegex)];
            if (domainMatches.length > 0) {
                upnsUrl = `https://${domainMatches[0][0]}`;
            }
        }
        
        // Pattern 5: Other UPNS domains (upns.pro, rpmhub.site, rpmvip.com)
        if (!upnsUrl) {
            const upnsAltRegex = /https?:\/\/(?:upns\.pro|rpmhub\.site|rpmvip\.com)\/[^"'\s]*#([a-zA-Z0-9]+)/gi;
            const upnsAltMatches = [...html.matchAll(upnsAltRegex)];
            if (upnsAltMatches.length > 0) {
                upnsUrl = upnsAltMatches[0][0];
            }
        }
        
        // Pattern 6: Look for any UPNS domain in href or data attributes
        if (!upnsUrl) {
            const hrefRegex = /(?:href|data-src|data-url)=["']([^"']*cloudy\.upns\.one[^"']*)["']/gi;
            const hrefMatches = [...html.matchAll(hrefRegex)];
            if (hrefMatches.length > 0) {
                upnsUrl = hrefMatches[0][1];
            }
        }
        
        // Ensure URL is complete
        if (upnsUrl && !upnsUrl.startsWith('http')) {
            upnsUrl = `https://${upnsUrl}`;
        }

        if (!upnsUrl) {
            // Try to construct URL from video ID if found in page
            const videoIdPatterns = [
                /video[_-]?id["\s:=]+["']?([a-zA-Z0-9]{5,})["']?/gi,
                /#([a-zA-Z0-9]{5,})/g,
                /cloudy\.upns\.one[^"'\s]*#([a-zA-Z0-9]+)/gi
            ];
            
            let videoId = null;
            for (const pattern of videoIdPatterns) {
                const matches = [...html.matchAll(pattern)];
                if (matches.length > 0 && matches[0][1]) {
                    videoId = matches[0][1];
                    break;
                }
            }
            
            if (videoId) {
                upnsUrl = `https://cloudy.upns.one/video#${videoId}`;
                console.log(`[API6] Constructed UPNS URL from video ID: ${upnsUrl}`);
            } else {
                // Try to find API calls to UPNS
                const apiCallPattern = /api\/v1\/video\?id=([a-zA-Z0-9]+)/gi;
                const apiMatches = [...html.matchAll(apiCallPattern)];
                if (apiMatches.length > 0) {
                    videoId = apiMatches[0][1];
                    upnsUrl = `https://cloudy.upns.one/video#${videoId}`;
                    console.log(`[API6] Found video ID from API call: ${upnsUrl}`);
                }
            }
            
            if (!upnsUrl) {
                // Return detailed error with HTML snippet for debugging
                const htmlSnippet = html.substring(0, 2000).replace(/\s+/g, ' ');
                return res.status(404).json({
                    status: 'error',
                    message: 'No UPNS source found on the page',
                    toonUrl,
                    debug: {
                        htmlLength: html.length,
                        containsCloudy: html.includes('cloudy'),
                        containsUpns: html.includes('upns'),
                        htmlSnippet: htmlSnippet.substring(0, 500)
                    }
                });
            }
        }

        console.log(`[API6] Found UPNS URL: ${upnsUrl}`);

        const upnsData = await extractFromUpns(upnsUrl);
        if (!upnsData) {
            return res.status(500).json({
                status: 'error',
                message: 'Failed to extract HLS stream from UPNS source',
                source: upnsUrl
            });
        }

        const protocol = req.headers['x-forwarded-proto'] || 'https';
        const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
        const baseUrl = `${protocol}://${host}`;
        const proxiedUrl = `${baseUrl}/api/proxy?url=${encodeURIComponent(upnsData.streamUrl)}&referer=${encodeURIComponent(upnsData.headers?.Referer || upnsUrl)}`;

        return res.status(200).json({
            status: 'success',
            toonUrl,
            data: {
                upns: {
                    original: upnsUrl,
                    hls: upnsData.streamUrl,
                    proxied: proxiedUrl,
                    headers: upnsData.headers
                }
            }
        });
    } catch (error) {
        console.error('[API6 ERROR]', error.message);
        return res.status(500).json({
            status: 'error',
            message: error?.message || 'Internal server error',
            details: 'Failed to extract UPNS stream. The page might be unavailable or the format has changed.'
        });
    }
}

