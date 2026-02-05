import axios from 'axios';
import { extractFromBsye } from './extractors/bsye.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load JSON data
function loadMovieData(category) {
    try {
        const jsonPath = path.join(__dirname, 'api4', 'data', 'movies', `${category}.json`);
        if (!fs.existsSync(jsonPath)) {
            console.error(`[API7] JSON file not found: ${jsonPath}`);
            return null;
        }
        const jsonData = fs.readFileSync(jsonPath, 'utf-8');
        return JSON.parse(jsonData);
    } catch (error) {
        console.error(`[API7] Error loading ${category}.json:`, error.message);
        return null;
    }
}

function findMovieById(category, tmdbId) {
    const movies = loadMovieData(category);
    if (!movies || !Array.isArray(movies)) {
        return null;
    }
    
    return movies.find(movie => String(movie.tmdb_id) === String(tmdbId));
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
        return res.status(405).json({
            status: 'error',
            message: 'Method not allowed. Use GET.'
        });
    }

    const { id, category } = req.query;

    if (!id || !category) {
        return res.status(400).json({
            status: 'error',
            message: 'Missing required parameters',
            required: {
                id: 'TMDB ID (e.g., 682153)',
                category: "'doraemon' or 'shinchan'"
            },
            examples: {
                doraemon: '/api/api7?id=682153&category=doraemon',
                shinchan: '/api/api7?id=128883&category=shinchan'
            }
        });
    }

    if (category !== 'doraemon' && category !== 'shinchan') {
        return res.status(400).json({
            status: 'error',
            message: "Category must be 'doraemon' or 'shinchan'"
        });
    }

    try {
        console.log(`[API7] Looking up ${category} movie with ID: ${id}`);

        // Find movie in JSON data
        const movie = findMovieById(category, id);

        if (!movie) {
            return res.status(404).json({
                status: 'error',
                message: `Movie with ID ${id} not found in ${category} data`,
                availableCategories: ['doraemon', 'shinchan']
            });
        }

        console.log(`[API7] Found movie: ${movie.title}`);
        console.log(`[API7] BSYE URL: ${movie.url}`);

        // Extract HLS from BSYE URL
        const bsyeData = await extractFromBsye(movie.url);
        
        if (!bsyeData) {
            return res.status(500).json({
                status: 'error',
                message: 'Failed to extract HLS stream from BSYE source',
                source: movie.url,
                movie: {
                    title: movie.title,
                    tmdb_id: movie.tmdb_id
                }
            });
        }

        // Generate proxy URL
        const protocol = req.headers['x-forwarded-proto'] || 'https';
        const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
        const baseUrl = `${protocol}://${host}`;
        const proxiedUrl = `${baseUrl}/api/proxy?url=${encodeURIComponent(bsyeData.streamUrl)}&referer=${encodeURIComponent(bsyeData.headers?.Referer || movie.url)}`;

        return res.status(200).json({
            status: 'success',
            movie: {
                title: movie.title,
                tmdb_id: movie.tmdb_id,
                category: category
            },
            data: {
                bsye: {
                    original: movie.url,
                    hls: bsyeData.streamUrl,
                    proxied: proxiedUrl,
                    headers: bsyeData.headers
                }
            }
        });

    } catch (error) {
        console.error('[API7 ERROR]', error.message);
        return res.status(500).json({
            status: 'error',
            message: error?.message || 'Internal server error',
            details: 'Failed to extract BSYE stream. The page might be unavailable or the format has changed.'
        });
    }
}

