import axios from 'axios';

const BASE_URL = 'https://watchanimeworld.in';

function extractSearchSection(html) {
    const marker = 'id="aa-movies"';
    const index = html.indexOf(marker);
    if (index === -1) return '';
    return html.slice(index, index + 60000);
}

function parseSearchResults(html) {
    const section = extractSearchSection(html);
    const articles = section.match(/<article[\s\S]*?<\/article>/gi) || [];
    const results = [];

    for (const block of articles) {
        const hrefMatch = block.match(/href="([^"]+)"/i);
        const imgMatch = block.match(/<img[^>]+src="([^"]+)"/i);
        const titleMatch = block.match(/class="entry-title"[^>]*>([^<]+)</i);
        if (!hrefMatch || !titleMatch) continue;
        const href = hrefMatch[1];
        const slugMatch = href.match(/watchanimeworld\.in\/(movies|series)\/([^/"?#]+)/i);
        if (!slugMatch) continue;
        results.push({
            title: titleMatch[1].trim(),
            slug: slugMatch[2],
            poster: imgMatch ? imgMatch[1].replace(/^\/\//, 'https://') : null,
            type: slugMatch[1] === 'movies' ? 'movie' : 'series'
        });
    }

    return results;
}

function normalizeTitle(value) {
    if (!value) return '';
    return value
        .toLowerCase()
        .replace(/&/g, 'and')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function generateSlugCandidates(titles) {
    const stopwords = new Set(['season', 'part', 'cour', 'episode', 'movie', 'tv', 'series']);
    const slugs = new Set();

    for (const title of titles) {
        if (!title) continue;
        const normalized = normalizeTitle(title);
        if (!normalized) continue;
        const words = normalized.split(' ');
        const filtered = words.filter(word => !stopwords.has(word) && !/^\d+$/.test(word));
        const base = filtered.length ? filtered : words;
        if (base.length) {
            slugs.add(base.join('-'));
        }
    }

    return Array.from(slugs);
}

async function getTmdbDetails(tmdbId, type) {
    const apiKey = process.env.TMDB_API_KEY;
    if (!apiKey) {
        return null;
    }
    const mediaType = type === 'tv' ? 'tv' : 'movie';
    const detailsUrl = `https://api.themoviedb.org/3/${mediaType}/${tmdbId}`;
    const externalUrl = `https://api.themoviedb.org/3/${mediaType}/${tmdbId}/external_ids`;
    const [details, external] = await Promise.all([
        axios.get(detailsUrl, { params: { api_key: apiKey } }),
        axios.get(externalUrl, { params: { api_key: apiKey } })
    ]);
    const detailsData = details.data || {};
    return {
        title: detailsData.title || detailsData.name || null,
        originalTitle: detailsData.original_title || detailsData.original_name || null,
        altTitle: detailsData.name || detailsData.title || null,
        posterPath: detailsData.poster_path || null,
        imdbId: external.data?.imdb_id || null
    };
}

function pickBestMatch(results, posterPath, normalizedTitle) {
    if (!results.length) return null;
    if (posterPath) {
        const match = results.find(r => r.poster && r.poster.includes(posterPath));
        if (match) return match;
    }
    if (normalizedTitle) {
        const normalizedMatch = results.find(r => normalizeTitle(r.title) === normalizedTitle);
        if (normalizedMatch) return normalizedMatch;
    }
    return results[0];
}

function extractZephyrIframe(html) {
    const iframeRegex = /<iframe[^>]+(?:src|data-src)="([^"]+)"/gi;
    let match;
    while ((match = iframeRegex.exec(html)) !== null) {
        const src = match[1];
        if (src.toLowerCase().includes('zephyrflick')) {
            return src.startsWith('http') ? src : `${BASE_URL}${src}`;
        }
    }
    return null;
}

async function fetchZephyrHls(playerUrl) {
    const idMatch = playerUrl.match(/\/video\/([a-f0-9]+)/i);
    if (!idMatch) return null;
    const videoId = idMatch[1];
    const apiUrl = `https://play.zephyrflick.top/player/index.php?data=${videoId}&do=getVideo`;
    const body = new URLSearchParams({ hash: videoId, r: playerUrl }).toString();
    const response = await axios.post(apiUrl, body, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'X-Requested-With': 'XMLHttpRequest',
            'Referer': playerUrl,
            'Origin': 'https://play.zephyrflick.top',
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        timeout: 15000
    });
    const data = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
    const videoSource = data?.videoSource || data?.securedLink;
    if (!videoSource) return null;
    return {
        streamUrl: videoSource,
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Referer': playerUrl,
            'Origin': 'https://play.zephyrflick.top'
        }
    };
}

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    res.setHeader('Access-Control-Max-Age', '86400');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'GET') {
        return res.status(405).json({ status: 'error', message: 'Method not allowed. Use GET.' });
    }

    const { tmdbId, type, season, episode } = req.query;
    if (!tmdbId || !type) {
        return res.status(400).json({
            status: 'error',
            message: 'Missing required parameters',
            required: {
                tmdbId: 'TMDB ID',
                type: "'tv' or 'movie'",
                season: 'Required for TV (e.g., 1)',
                episode: 'Required for TV (e.g., 2)'
            }
        });
    }

    if (type !== 'tv' && type !== 'movie') {
        return res.status(400).json({ status: 'error', message: "Type must be 'tv' or 'movie'" });
    }

    if (type === 'tv' && (!season || !episode)) {
        return res.status(400).json({
            status: 'error',
            message: 'TV episodes require season and episode parameters'
        });
    }

    try {
        const details = await getTmdbDetails(tmdbId, type);
        if (!details || !details.title) {
            return res.status(500).json({
                status: 'error',
                message: 'Failed to fetch TMDB details. Check TMDB_API_KEY.'
            });
        }

        const titleCandidates = Array.from(new Set([details.title, details.originalTitle, details.altTitle].filter(Boolean)));
        let match = null;
        let searchResults = [];
        for (const title of titleCandidates) {
            const searchResponse = await axios.get(`${BASE_URL}/`, {
                params: { s: title },
                timeout: 15000
            });
            const results = parseSearchResults(searchResponse.data || '');
            if (results.length) {
                searchResults = results;
                match = pickBestMatch(results, details.posterPath, normalizeTitle(details.title));
                if (match) break;
            }
        }

        if (!match) {
            const slugCandidates = generateSlugCandidates(titleCandidates);
            for (const slug of slugCandidates) {
                const candidateUrl = type === 'tv'
                    ? `${BASE_URL}/episode/${slug}-${season}x${episode}/`
                    : `${BASE_URL}/movies/${slug}`;
                try {
                    const response = await axios.get(candidateUrl, { timeout: 15000 });
                    const zephyrUrl = extractZephyrIframe(response.data || '');
                    if (zephyrUrl) {
                        match = { slug, type: type === 'tv' ? 'series' : 'movie' };
                        break;
                    }
                } catch {
                    continue;
                }
            }
        }

        if (!match) {
            return res.status(404).json({
                status: 'error',
                message: 'No matching content found on WatchAnimeWorld',
                title: details.title,
                searched: titleCandidates,
                candidates: searchResults.map(result => result.slug)
            });
        }

        let watchUrl;
        if (type === 'tv') {
            watchUrl = `${BASE_URL}/episode/${match.slug}-${season}x${episode}/`;
        } else {
            watchUrl = `${BASE_URL}/movies/${match.slug}`;
        }

        const watchResponse = await axios.get(watchUrl, { timeout: 15000 });
        const zephyrUrl = extractZephyrIframe(watchResponse.data || '');
        if (!zephyrUrl) {
            return res.status(404).json({
                status: 'error',
                message: 'No Zephyrflick player found',
                watchUrl
            });
        }

        const zephyrData = await fetchZephyrHls(zephyrUrl);
        if (!zephyrData) {
            return res.status(500).json({
                status: 'error',
                message: 'Failed to extract Zephyrflick HLS',
                zephyrUrl
            });
        }

        const baseUrl = `https://${req.headers.host}`;
        const proxiedUrl = `${baseUrl}/api/proxy?url=${encodeURIComponent(zephyrData.streamUrl)}&referer=${encodeURIComponent(zephyrData.headers?.Referer || zephyrUrl)}`;

        return res.status(200).json({
            status: 'success',
            tmdb: {
                id: tmdbId,
                title: details.title,
                posterPath: details.posterPath,
                imdbId: details.imdbId
            },
            source: {
                watchUrl,
                playerUrl: zephyrUrl
            },
            data: {
                zephyr: {
                    original: zephyrUrl,
                    hls: zephyrData.streamUrl,
                    proxied: proxiedUrl,
                    headers: zephyrData.headers
                }
            }
        });
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            message: error.message,
            details: 'Failed to extract Zephyrflick stream.'
        });
    }
}
