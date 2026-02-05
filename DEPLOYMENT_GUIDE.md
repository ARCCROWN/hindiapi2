# 🚀 Deployment Guide - Vercel Toonstream API

Complete guide to deploy your HLS extraction API to Vercel.

## 📋 Prerequisites

- Node.js 18+ installed
- Vercel account (free tier works!)
- Git installed (optional, for GitHub deployment)

## 🎯 Deployment Methods

### Method 1: Vercel CLI (Recommended)

#### Step 1: Install Vercel CLI

```bash
npm install -g vercel
```

#### Step 2: Navigate to Project

```bash
cd vercel-toonstream-api
```

#### Step 3: Install Dependencies

```bash
npm install
```

#### Step 4: Login to Vercel

```bash
vercel login
```

#### Step 5: Deploy

```bash
# Deploy to preview
vercel

# Deploy to production
vercel --prod
```

#### Step 6: Get Your URL

After deployment, you'll get a URL like:
```
https://your-project-name.vercel.app
```

### Method 2: GitHub + Vercel Dashboard

#### Step 1: Create GitHub Repository

```bash
cd vercel-toonstream-api
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git push -u origin main
```

#### Step 2: Connect to Vercel

1. Go to [vercel.com/dashboard](https://vercel.com/dashboard)
2. Click "Add New Project"
3. Import your GitHub repository
4. Click "Deploy"

#### Step 3: Done!

Your API is now live at `https://your-project.vercel.app`

### Method 3: Vercel Dashboard (Direct Upload)

1. Go to [vercel.com/dashboard](https://vercel.com/dashboard)
2. Click "Add New Project"
3. Select "Upload" tab
4. Drag and drop the `vercel-toonstream-api` folder
5. Click "Deploy"

## ✅ Verify Deployment

### Test API Documentation

```bash
curl https://your-project.vercel.app/
```

Should return API documentation.

### Test Extract Endpoint

```bash
curl "https://your-project.vercel.app/api/extract?id=summer-time-rendering-season-1-117933&type=tv&season=1&episode=2"
```

Should return stream URLs.

### Test Proxy Endpoint

```bash
curl "https://your-project.vercel.app/api/proxy?url=https%3A%2F%2Fexample.com%2Ftest.m3u8"
```

## 🔧 Configuration

### Custom Domain (Optional)

1. Go to your project settings on Vercel
2. Click "Domains"
3. Add your custom domain
4. Follow DNS configuration instructions

### Environment Variables (Optional)

Currently, no environment variables are needed. But if you want to add any:

1. Go to project settings
2. Click "Environment Variables"
3. Add your variables

## 📊 Monitoring

### View Logs

```bash
vercel logs
```

Or view in dashboard:
1. Go to your project
2. Click "Deployments"
3. Click on a deployment
4. View "Functions" tab for logs

### Analytics

Vercel provides free analytics:
1. Go to your project
2. Click "Analytics" tab
3. View requests, errors, and performance

## 🎯 Usage After Deployment

### Update Your Code

Replace `https://your-api.vercel.app` with your actual Vercel URL:

```javascript
// Before
const API_URL = 'http://localhost:3000';

// After
const API_URL = 'https://your-project.vercel.app';
```

### Example Request

```javascript
const response = await fetch(
  'https://your-project.vercel.app/api/extract?id=summer-time-rendering-season-1-117933&type=tv&season=1&episode=2'
);
const data = await response.json();

if (data.status === 'success') {
  const streamUrl = data.data.strmup.proxied;
  // Use streamUrl in your video player
}
```

## 🔄 Update Deployment

### Using Vercel CLI

```bash
# Make your changes
# Then redeploy
vercel --prod
```

### Using GitHub

```bash
git add .
git commit -m "Update API"
git push
```

Vercel will automatically redeploy!

## 🐛 Troubleshooting

### Deployment Failed

**Check logs:**
```bash
vercel logs
```

**Common issues:**
- Missing dependencies: Run `npm install` locally first
- Syntax errors: Check your code for errors
- Node version: Ensure Node 18+ in package.json

### API Not Working

**Check function logs:**
1. Go to Vercel dashboard
2. Click your project
3. Go to "Functions" tab
4. Check error logs

**Common issues:**
- CORS errors: Already handled in code
- Timeout: Vercel has 10s timeout for hobby plan
- Rate limiting: Vercel has limits on free tier

### 504 Gateway Timeout

If extraction takes too long:
- Upgrade to Vercel Pro (60s timeout)
- Or optimize extraction code
- Or cache results

## 💰 Pricing

### Free Tier (Hobby)
- ✅ 100GB bandwidth/month
- ✅ 100 deployments/day
- ✅ 10s function timeout
- ✅ Perfect for personal use

### Pro Tier ($20/month)
- ✅ 1TB bandwidth/month
- ✅ Unlimited deployments
- ✅ 60s function timeout
- ✅ Better for production

## 🔒 Security Best Practices

### 1. Add Rate Limiting

```javascript
// In api/extract.js
const rateLimit = new Map();

export default async function handler(req, res) {
  const ip = req.headers['x-forwarded-for'] || req.connection.remoteAddress;
  
  // Check rate limit
  const now = Date.now();
  const requests = rateLimit.get(ip) || [];
  const recentRequests = requests.filter(time => now - time < 60000);
  
  if (recentRequests.length >= 10) {
    return res.status(429).json({ error: 'Too many requests' });
  }
  
  recentRequests.push(now);
  rateLimit.set(ip, recentRequests);
  
  // ... rest of code
}
```

### 2. Add API Key (Optional)

```javascript
export default async function handler(req, res) {
  const apiKey = req.headers['x-api-key'];
  
  if (apiKey !== process.env.API_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  // ... rest of code
}
```

Set `API_KEY` in Vercel environment variables.

### 3. Add CORS Restrictions

```javascript
// Only allow specific origins
const allowedOrigins = ['https://yourdomain.com'];
const origin = req.headers.origin;

if (allowedOrigins.includes(origin)) {
  res.setHeader('Access-Control-Allow-Origin', origin);
}
```

## 📈 Performance Tips

### 1. Enable Caching

Already implemented for video segments:
```javascript
if (decodedUrl.endsWith('.ts')) {
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
}
```

### 2. Use Edge Functions

Vercel automatically uses edge functions for better performance.

### 3. Monitor Performance

Check Vercel Analytics for:
- Response times
- Error rates
- Bandwidth usage

## 🎉 Success!

Your API is now deployed and ready to use!

**Next Steps:**
1. Test all endpoints
2. Update your frontend to use the new API URL
3. Monitor usage in Vercel dashboard
4. Share your API (if public)

## 📞 Support

- Vercel Docs: https://vercel.com/docs
- Vercel Discord: https://vercel.com/discord
- GitHub Issues: Create issues in your repo

---

**Happy Deploying! 🚀**
