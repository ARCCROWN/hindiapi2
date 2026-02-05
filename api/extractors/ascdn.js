import axios from 'axios';

const USER_AGENTS = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
];

function getRandomUserAgent() {
    return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function normalizeHtml(html) {
    if (!html) return '';
    return html
        .replace(/\\u002F/g, '/')
        .replace(/\\\//g, '/')
        .replace(/&amp;/g, '&')
        .replace(/\\u0026/g, '&');
}

function resolveStreamUrl(candidate, baseUrl) {
    if (!candidate) return null;
    if (candidate.startsWith('//')) {
        return `https:${candidate}`;
    }
    if (candidate.startsWith('http://') || candidate.startsWith('https://')) {
        return candidate;
    }
    try {
        return new URL(candidate, baseUrl).toString();
    } catch {
        return null;
    }
}

function extractM3u8Urls(html, baseUrl) {
    const normalized = normalizeHtml(html);
    const urls = new Set();
    const absoluteRegex = /(https?:\/\/[^\s"'<>]+\.m3u8[^\s"'<>]*)/g;
    const protocolRelativeRegex = /(\/\/[^\s"'<>]+\.m3u8[^\s"'<>]*)/g;
    const quotedRegex = /"(?:file|source|src|url)"\s*:\s*"([^"]+\.m3u8[^"]*)"/g;
    const unquotedRegex = /(?:file|source|src|url)\s*:\s*'([^']+\.m3u8[^']*)'/g;
    const playerSrcRegex = /player\.src\(\s*[{[]?\s*(?:src\s*:\s*)?["']([^"']+\.m3u8[^"']*)["']/g;

    const collectMatches = (regex) => {
        let match;
        while ((match = regex.exec(normalized)) !== null) {
            const resolved = resolveStreamUrl(match[1], baseUrl);
            if (resolved) urls.add(resolved);
        }
    };

    let match;
    while ((match = absoluteRegex.exec(normalized)) !== null) {
        const resolved = resolveStreamUrl(match[1], baseUrl);
        if (resolved) urls.add(resolved);
    }

    while ((match = protocolRelativeRegex.exec(normalized)) !== null) {
        const resolved = resolveStreamUrl(match[1], baseUrl);
        if (resolved) urls.add(resolved);
    }

    collectMatches(quotedRegex);
    collectMatches(unquotedRegex);
    collectMatches(playerSrcRegex);

    return Array.from(urls);
}

export async function extractFromAsCdn(playerUrl) {
    try {
        const playerOrigin = new URL(playerUrl).origin;
        const videoIdMatch = playerUrl.match(/\/video\/([a-f0-9]+)/i);
        const userAgent = getRandomUserAgent();
        const headers = {
            'User-Agent': userAgent,
            'Referer': playerUrl,
            'Origin': playerOrigin
        };
        
        if (videoIdMatch) {
            const videoId = videoIdMatch[1];
            const apiHeaders = {
                'User-Agent': userAgent,
                'X-Requested-With': 'XMLHttpRequest',
                'Referer': playerUrl,
                'Origin': playerOrigin
            };
            const apiUrl = `${playerOrigin}/player/index.php?data=${videoId}&do=getVideo`;
            const apiBody = new URLSearchParams({ hash: videoId, r: playerUrl });
            const apiResponse = await axios.post(apiUrl, apiBody.toString(), {
                headers: {
                    ...apiHeaders,
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                timeout: 10000
            });
            const apiData = typeof apiResponse.data === 'string' ? JSON.parse(apiResponse.data) : apiResponse.data;
            const apiStreamUrl = apiData?.videoSource || apiData?.securedLink;
            if (apiStreamUrl) {
                return {
                    streamUrl: apiStreamUrl,
                    headers: {
                        'User-Agent': userAgent,
                        'Referer': playerUrl,
                        'Origin': playerOrigin
                    }
                };
            }
        }

        const response = await axios.get(playerUrl, {
            headers,
            timeout: 10000,
            maxRedirects: 5
        });
        
        const html = response.data;
        const m3u8Candidates = extractM3u8Urls(html, playerOrigin);

        if (m3u8Candidates.length > 0) {
            return {
                streamUrl: m3u8Candidates[0],
                headers: {
                    'User-Agent': userAgent,
                    'Referer': playerUrl,
                    'Origin': playerOrigin
                }
            };
        }
        
        return null;
        
    } catch (error) {
        console.error('AsCdn extraction error:', error.message);
        return null;
    }
}
