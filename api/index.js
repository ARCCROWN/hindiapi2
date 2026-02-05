// API Documentation Page
export default function handler(req, res) {
    // Set CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }
    
    const baseUrl = `https://${req.headers.host}`;
    
    res.status(200).json({
        name: "Toonstream HLS Extractor API",
        version: "1.0.0",
        endpoints: {
            extract: {
                url: "/api/extract",
                method: "GET",
                description: "Extract HLS streams from toonstream.world",
                parameters: {
                    id: "Required - The anime/movie ID (e.g., 'summer-time-rendering-season-1-117933')",
                    type: "Required - 'tv' for episodes or 'movie' for movies",
                    season: "Required for TV - Season number (e.g., '1')",
                    episode: "Required for TV - Episode number (e.g., '2')"
                },
                examples: {
                    tv: `${baseUrl}/api/extract?id=summer-time-rendering-season-1-117933&type=tv&season=1&episode=2`,
                    movie: `${baseUrl}/api/extract?id=your-name-123456&type=movie`
                }
            },
            proxy: {
                url: "/api/proxy",
                method: "GET",
                description: "Proxy HLS streams to bypass CORS",
                parameters: {
                    url: "Required - URL-encoded stream URL",
                    referer: "Optional - Referer header"
                },
                example: `${baseUrl}/api/proxy?url=https%3A%2F%2Fexample.com%2Fstream.m3u8&referer=https%3A%2F%2Fstrmup.to%2F`
            }
        },
        usage: {
            step1: "Call /api/extract with your anime ID and type",
            step2: "Get proxied URLs from the response",
            step3: "Use proxied URLs in your video player (no CORS errors!)"
        },
        response_format: {
            success: {
                status: "success",
                data: {
                    strmup: {
                        original: "Original strmup.to URL",
                        hls: "Original HLS stream URL",
                        proxied: "Proxied HLS URL (CORS-free)"
                    },
                    backup: {
                        original: "Original as-cdn21.top URL",
                        hls: "Backup HLS stream URL",
                        proxied: "Proxied backup URL (CORS-free)"
                    }
                }
            },
            error: {
                status: "error",
                message: "Error description"
            }
        }
    });
}
