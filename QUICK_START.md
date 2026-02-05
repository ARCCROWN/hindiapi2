# ⚡ Quick Start Guide

Get your Toonstream API running in 5 minutes!

## 🚀 Deploy to Vercel (Fastest)

### Step 1: Install Vercel CLI
```bash
npm install -g vercel
```

### Step 2: Deploy
```bash
cd vercel-toonstream-api
vercel --prod
```

### Step 3: Done! 🎉
You'll get a URL like: `https://your-project.vercel.app`

## 📺 Usage

### Extract TV Episode
```bash
curl "https://your-project.vercel.app/api/extract?id=summer-time-rendering-season-1-117933&type=tv&season=1&episode=2"
```

### Extract Movie
```bash
curl "https://your-project.vercel.app/api/extract?id=your-name-123456&type=movie"
```

## 🎯 Response Format

```json
{
  "status": "success",
  "data": {
    "strmup": {
      "original": "https://strmup.to//iNFTK38rzIPwh",
      "hls": "https://s3-hls2-cdn21.strmupcdn.com/hls/.../master.m3u8",
      "proxied": "https://your-api.vercel.app/api/proxy?url=..."
    },
    "backup": {
      "original": "https://as-cdn21.top/video/3200dca98ebe9021d31c8cd58b5d995e",
      "hls": "https://backup-cdn.com/stream.m3u8",
      "proxied": "https://your-api.vercel.app/api/proxy?url=..."
    }
  }
}
```

## 🎬 Use in Video Player

```html
<video id="player" controls></video>

<script>
  fetch('https://your-api.vercel.app/api/extract?id=summer-time-rendering-season-1-117933&type=tv&season=1&episode=2')
    .then(r => r.json())
    .then(data => {
      if (data.status === 'success') {
        document.getElementById('player').src = data.data.strmup.proxied;
      }
    });
</script>
```

## 📋 How to Get the ID

### TV Episodes
URL: `https://toonstream.world/episode/summer-time-rendering-season-1-117933-1x2/`

- **ID:** `summer-time-rendering-season-1-117933`
- **Season:** `1`
- **Episode:** `2`

### Movies
URL: `https://toonstream.world/movies/your-name-123456/`

- **ID:** `your-name-123456`

## 🎨 Try the Demo

Open `example-usage.html` in your browser to see a working demo with video player!

## 📚 Full Documentation

- **[README.md](README.md)** - Complete API documentation
- **[DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)** - Detailed deployment guide

## 🆘 Need Help?

Check the [README.md](README.md) for troubleshooting and examples.

---

**That's it! You're ready to extract HLS streams! 🎉**
