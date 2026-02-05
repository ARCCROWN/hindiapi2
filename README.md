# 🎬 Toonstream HLS Extractor API (Vercel)

A serverless API deployed on Vercel that extracts HLS streams from toonstream.world and provides CORS-free proxy URLs.

## 🚀 Features

- ✅ Extract HLS from **strmup.to** (primary)
- ✅ Extract HLS from **as-cdn21.top** (backup)
- ✅ Generate **proxied URLs** (CORS-free)
- ✅ Support for **TV episodes** and **movies**
- ✅ Serverless deployment on **Vercel**
- ✅ No server maintenance required

## 📡 API Endpoints

### 1. Extract Streams

**Endpoint:** `/api/extract`

**Method:** `GET`

**Parameters:**

| Parameter | Required | Description | Example |
|-----------|----------|-------------|---------|
| `id` | Yes | Anime/Movie ID from URL | `summer-time-rendering-season-1-117933` |
| `type` | Yes | `tv` or `movie` | `tv` |
| `season` | For TV | Season number | `1` |
| `episode` | For TV | Episode number | `2` |

**Examples:**

```bash
# TV Episode
GET /api/extract?id=summer-time-rendering-season-1-117933&type=tv&season=1&episode=2

# Movie
GET /api/extract?id=your-name-123456&type=movie
```

**Response:**

```json
{
  "status": "success",
  "toonUrl": "https://toonstream.world/episode/summer-time-rendering-season-1-117933-1x2/",
  "data": {
    "strmup": {
      "original": "https://strmup.to//iNFTK38rzIPwh",
      "hls": "https://s3-hls2-cdn21.strmupcdn.com/hls/.../master.m3u8",
      "proxied": "https://your-api.vercel.app/api/proxy?url=...",
      "headers": {
        "User-Agent": "...",
        "Referer": "https://strmup.to/",
        "Origin": "https://strmup.to"
      }
    },
    "backup": {
      "original": "https://as-cdn21.top/video/3200dca98ebe9021d31c8cd58b5d995e",
      "hls": "https://backup-cdn.com/stream.m3u8",
      "proxied": "https://your-api.vercel.app/api/proxy?url=...",
      "headers": {
        "User-Agent": "...",
        "Referer": "https://as-cdn21.top/",
        "Origin": "https://as-cdn21.top"
      }
    }
  }
}
```

### 2. Proxy Streams (CORS-Free)

**Endpoint:** `/api/proxy`

**Method:** `GET`

**Parameters:**

| Parameter | Required | Description |
|-----------|----------|-------------|
| `url` | Yes | URL-encoded stream URL |
| `referer` | No | Referer header (default: strmup.to) |

**Example:**

```bash
GET /api/proxy?url=https%3A%2F%2Fexample.com%2Fstream.m3u8&referer=https%3A%2F%2Fstrmup.to%2F
```

## 🎯 How to Get the ID

### For TV Episodes

URL format: `https://toonstream.world/episode/{id}-{season}x{episode}/`

Example: `https://toonstream.world/episode/summer-time-rendering-season-1-117933-1x2/`

- **ID:** `summer-time-rendering-season-1-117933`
- **Season:** `1`
- **Episode:** `2`

### For Movies

URL format: `https://toonstream.world/movies/{id}/`

Example: `https://toonstream.world/movies/your-name-123456/`

- **ID:** `your-name-123456`

## 🚀 Deploy to Vercel

### Option 1: Deploy with Vercel CLI

```bash
# Install Vercel CLI
npm install -g vercel

# Navigate to project folder
cd vercel-toonstream-api

# Install dependencies
npm install

# Deploy
vercel --prod
```

### Option 2: Deploy with GitHub

1. Push this folder to GitHub
2. Go to [vercel.com](https://vercel.com)
3. Click "New Project"
4. Import your GitHub repository
5. Deploy!

### Option 3: Deploy Button

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=YOUR_REPO_URL)

## 💻 Usage Examples

### JavaScript/Fetch

```javascript
// Extract streams
const response = await fetch(
  'https://your-api.vercel.app/api/extract?id=summer-time-rendering-season-1-117933&type=tv&season=1&episode=2'
);
const data = await response.json();

if (data.status === 'success') {
  // Use proxied URL (no CORS!)
  const streamUrl = data.data.strmup.proxied;
  
  // Play in video player
  player.src({
    src: streamUrl,
    type: 'application/x-mpegURL'
  });
}
```

### cURL

```bash
# Extract
curl "https://your-api.vercel.app/api/extract?id=summer-time-rendering-season-1-117933&type=tv&season=1&episode=2"

# Proxy
curl "https://your-api.vercel.app/api/proxy?url=https%3A%2F%2Fexample.com%2Fstream.m3u8"
```

### Python

```python
import requests

# Extract streams
response = requests.get(
    'https://your-api.vercel.app/api/extract',
    params={
        'id': 'summer-time-rendering-season-1-117933',
        'type': 'tv',
        'season': '1',
        'episode': '2'
    }
)

data = response.json()
if data['status'] == 'success':
    proxied_url = data['data']['strmup']['proxied']
    print(f"Stream URL: {proxied_url}")
```

## 🎬 Video Player Integration

### HTML5 Video.js

```html
<video id="player" class="video-js" controls></video>

<script src="https://vjs.zencdn.net/8.6.1/video.min.js"></script>
<script>
  const player = videojs('player');
  
  // Fetch stream
  fetch('https://your-api.vercel.app/api/extract?id=summer-time-rendering-season-1-117933&type=tv&season=1&episode=2')
    .then(r => r.json())
    .then(data => {
      if (data.status === 'success') {
        player.src({
          src: data.data.strmup.proxied,
          type: 'application/x-mpegURL'
        });
      }
    });
</script>
```

### React

```jsx
import { useEffect, useState } from 'react';

function VideoPlayer({ id, type, season, episode }) {
  const [streamUrl, setStreamUrl] = useState(null);
  
  useEffect(() => {
    const params = new URLSearchParams({ id, type, season, episode });
    
    fetch(`https://your-api.vercel.app/api/extract?${params}`)
      .then(r => r.json())
      .then(data => {
        if (data.status === 'success') {
          setStreamUrl(data.data.strmup.proxied);
        }
      });
  }, [id, type, season, episode]);
  
  return (
    <video controls src={streamUrl} />
  );
}
```

## 📁 Project Structure

```
vercel-toonstream-api/
├── api/
│   ├── extractors/
│   │   ├── strmup.js       # Strmup.to extractor
│   │   └── ascdn.js        # As-cdn21.top extractor
│   ├── extract.js          # Main extraction endpoint
│   ├── proxy.js            # CORS-free proxy endpoint
│   └── index.js            # API documentation
├── package.json
├── vercel.json             # Vercel configuration
└── README.md
```

## 🔧 Environment Variables

No environment variables required! The API works out of the box.

## 🐛 Error Handling

### Error Response Format

```json
{
  "status": "error",
  "message": "Error description",
  "details": "Additional information"
}
```

### Common Errors

| Status | Message | Solution |
|--------|---------|----------|
| 400 | Missing required parameters | Check id, type, season, episode |
| 404 | No video sources found | Verify the ID is correct |
| 500 | Failed to extract streams | Try again or check if page is available |

## 📊 Response Times

- Extract endpoint: ~2-5 seconds
- Proxy endpoint: ~100-500ms (first request)
- Proxy endpoint: ~10-50ms (cached segments)

## 🔒 Security & Legal

- ⚠️ This API is for **educational purposes only**
- ⚠️ Respect content licensing and terms of service
- ⚠️ Use only for personal/educational purposes
- ⚠️ Consider rate limiting in production

## 🎓 Credits

Extraction methods based on [docchi-stremio-addon](https://github.com/docchiapp/docchi-stremio-addon)

## 📝 License

MIT

---

**Made with ❤️ for educational purposes**
