import axios from 'axios';
import { extractFromStrmup } from './extractors/strmup.js';
import { extractFromAsCdn } from './extractors/ascdn.js';
import { extractFromUpns } from './extractors/upns.js';

export default async function handler(req, res) {
    // Set CORS headers for all requests
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    res.setHeader('Access-Control-Max-Age', '86400');
    
    // Handle CORS preflight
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

    // Validate required parameters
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
                tv: '/api/extract?id=summer-time-rendering-season-1-117933&type=tv&season=1&episode=2',
                movie: '/api/extract?id=your-name-123456&type=movie'
            }
        });
    }

    // Validate type
    if (type !== 'tv' && type !== 'movie') {
        return res.status(400).json({
            status: 'error',
            message: "Type must be 'tv' or 'movie'"
        });
    }

    // Validate TV parameters
    if (type === 'tv' && (!season || !episode)) {
        return res.status(400).json({
            status: 'error',
            message: 'TV episodes require season and episode parameters',
            example: '/api/extract?id=summer-time-rendering-season-1-117933&type=tv&season=1&episode=2'
        });
    }

    try {
        // Build toonstream URL
        let toonUrl;
        if (type === 'tv') {
            toonUrl = `https://toonstream.world/episode/${id}-${season}x${episode}/`;
        } else {
            toonUrl = `https://toonstream.world/movies/${id}/`;
        }

        console.log(`[EXTRACT] Fetching: ${toonUrl}`);

        // Fetch the page
        const response = await axios.get(toonUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            },
            timeout: 15000
        });

        const html = response.data;

        // Extract strmup.to URLs
        const strmupRegex = /https:\/\/strmup\.to\/\/([a-zA-Z0-9]+)/g;
        const strmupMatches = [...html.matchAll(strmupRegex)];
        const strmupUrl = strmupMatches.length > 0 ? strmupMatches[0][0] : null;

        const asCdnRegex = /https:\/\/as-cdn\d+\.top\/(?:video|embed|e|v)\/([a-zA-Z0-9]+)/g;
        const asCdnMatches = [...html.matchAll(asCdnRegex)];
        const asCdnParam = req.query.backupUrl || req.query.asCdnUrl || req.query.backup;
        const asCdnUrl = asCdnParam ? decodeURIComponent(asCdnParam) : (asCdnMatches.length > 0 ? asCdnMatches[0][0] : null);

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
        
        // Fallback: Try to extract video ID and construct URL
        if (!upnsUrl) {
            // Look for API calls to UPNS
            const apiCallPattern = /api\/v1\/video\?id=([a-zA-Z0-9]+)/gi;
            const apiMatches = [...html.matchAll(apiCallPattern)];
            if (apiMatches.length > 0) {
                const videoId = apiMatches[0][1];
                upnsUrl = `https://cloudy.upns.one/video#${videoId}`;
                console.log(`[EXTRACT] Constructed UPNS URL from API call: ${upnsUrl}`);
            } else {
                // Try to find video ID in various patterns
                const videoIdPatterns = [
                    /video[_-]?id["\s:=]+["']?([a-zA-Z0-9]{5,})["']?/gi,
                    /#([a-zA-Z0-9]{5,})/g
                ];
                
                for (const pattern of videoIdPatterns) {
                    const matches = [...html.matchAll(pattern)];
                    if (matches.length > 0 && matches[0][1]) {
                        const videoId = matches[0][1];
                        upnsUrl = `https://cloudy.upns.one/video#${videoId}`;
                        console.log(`[EXTRACT] Constructed UPNS URL from video ID pattern: ${upnsUrl}`);
                        break;
                    }
                }
            }
        }

        if (!strmupUrl && !asCdnUrl && !upnsUrl) {
            return res.status(404).json({
                status: 'error',
                message: 'No video sources found on the page',
                toonUrl
            });
        }

        const result = {
            status: 'success',
            toonUrl,
            data: {}
        };

        // Extract from strmup.to
        if (strmupUrl) {
            console.log(`[STRMUP] Extracting: ${strmupUrl}`);
            const strmupData = await extractFromStrmup(strmupUrl);
            
            if (strmupData) {
                const baseUrl = `https://${req.headers.host}`;
                const proxiedUrl = `${baseUrl}/api/proxy?url=${encodeURIComponent(strmupData.streamUrl)}&referer=${encodeURIComponent('https://strmup.to/')}`;
                
                result.data.strmup = {
                    original: strmupUrl,
                    hls: strmupData.streamUrl,
                    proxied: proxiedUrl,
                    headers: strmupData.headers
                };
                console.log(`[STRMUP] ✓ Extracted successfully`);
            } else {
                console.log(`[STRMUP] ✗ Extraction failed`);
            }
        }

        // Extract from as-cdn21.top (backup)
        if (asCdnUrl) {
            console.log(`[ASCDN] Extracting: ${asCdnUrl}`);
            const asCdnData = await extractFromAsCdn(asCdnUrl);
            
            if (asCdnData) {
                const baseUrl = `https://${req.headers.host}`;
                const proxiedUrl = `${baseUrl}/api/proxy?url=${encodeURIComponent(asCdnData.streamUrl)}&referer=${encodeURIComponent(asCdnData.headers?.Referer || asCdnUrl)}`;
                
                result.data.backup = {
                    original: asCdnUrl,
                    hls: asCdnData.streamUrl,
                    proxied: proxiedUrl,
                    headers: asCdnData.headers
                };
                console.log(`[ASCDN] ✓ Extracted successfully`);
            } else {
                console.log(`[ASCDN] ✗ Extraction failed`);
            }
        }

        // Extract from UPNS (cloudy.upns.one)
        if (upnsUrl) {
            console.log(`[UPNS] Extracting: ${upnsUrl}`);
            const upnsData = await extractFromUpns(upnsUrl);
            
            if (upnsData) {
                const protocol = req.headers['x-forwarded-proto'] || 'https';
                const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
                const baseUrl = `${protocol}://${host}`;
                const proxiedUrl = `${baseUrl}/api/proxy?url=${encodeURIComponent(upnsData.streamUrl)}&referer=${encodeURIComponent(upnsData.headers?.Referer || upnsUrl)}`;
                
                result.data.upns = {
                    original: upnsUrl,
                    hls: upnsData.streamUrl,
                    proxied: proxiedUrl,
                    headers: upnsData.headers
                };
                console.log(`[UPNS] ✓ Extracted successfully`);
            } else {
                console.log(`[UPNS] ✗ Extraction failed`);
            }
        }

        // Check if we got at least one stream
        if (!result.data.strmup && !result.data.backup && !result.data.upns) {
            return res.status(500).json({
                status: 'error',
                message: 'Failed to extract HLS streams from all sources',
                sources: {
                    strmup: strmupUrl || 'Not found',
                    backup: asCdnUrl || 'Not found',
                    upns: upnsUrl || 'Not found'
                }
            });
        }

        return res.status(200).json(result);

    } catch (error) {
        console.error('[ERROR]', error.message);
        return res.status(500).json({
            status: 'error',
            message: error.message,
            details: 'Failed to extract streams. The page might be unavailable or the format has changed.'
        });
    }
}
