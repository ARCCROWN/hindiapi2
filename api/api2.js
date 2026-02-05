import axios from 'axios';
import { extractFromAsCdn } from './extractors/ascdn.js';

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
                tv: '/api2?id=summer-time-rendering-season-1-117933&type=tv&season=1&episode=2',
                movie: '/api2?id=your-name-123456&type=movie'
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
            example: '/api2?id=summer-time-rendering-season-1-117933&type=tv&season=1&episode=2'
        });
    }

    try {
        let toonUrl;
        if (type === 'tv') {
            toonUrl = `https://toonstream.world/episode/${id}-${season}x${episode}/`;
        } else {
            toonUrl = `https://toonstream.world/movies/${id}/`;
        }

        const response = await axios.get(toonUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            },
            timeout: 15000
        });

        const html = response.data;
        const asCdnRegex = /https:\/\/as-cdn\d+\.top\/(?:video|embed|e|v)\/([a-zA-Z0-9]+)/g;
        const asCdnMatches = [...html.matchAll(asCdnRegex)];
        const asCdnUrl = asCdnMatches.length > 0 ? asCdnMatches[0][0] : null;

        if (!asCdnUrl) {
            return res.status(404).json({
                status: 'error',
                message: 'No as-cdn source found on the page',
                toonUrl
            });
        }

        const asCdnData = await extractFromAsCdn(asCdnUrl);
        if (!asCdnData) {
            return res.status(500).json({
                status: 'error',
                message: 'Failed to extract HLS stream from as-cdn source',
                source: asCdnUrl
            });
        }

        const baseUrl = `https://${req.headers.host}`;
        const proxiedUrl = `${baseUrl}/api/proxy?url=${encodeURIComponent(asCdnData.streamUrl)}&referer=${encodeURIComponent(asCdnData.headers?.Referer || asCdnUrl)}`;

        return res.status(200).json({
            status: 'success',
            toonUrl,
            data: {
                cdn21: {
                    original: asCdnUrl,
                    hls: asCdnData.streamUrl,
                    proxied: proxiedUrl,
                    headers: asCdnData.headers
                }
            }
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: error.message,
            details: 'Failed to extract as-cdn stream. The page might be unavailable or the format has changed.'
        });
    }
}
