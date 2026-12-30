# Social Media Manager

Next.js dashboard: write **one post** and publish it to **LinkedIn, Facebook, Instagram, TikTok, Pinterest and YouTube**.

It's a hybrid. Each platform is sent one of two ways:

| Platform | Route | Why |
|---|---|---|
| Facebook Pages | **Direct**, through your own Meta app | No app review is needed to post to Pages you admin |
| Instagram (Business/Creator) | **Direct**, through the same Meta app | Same as Facebook |
| LinkedIn (personal profile) | **Direct**, through your own LinkedIn app | The self-serve "Share on LinkedIn" product |
| TikTok | Upload-Post | Direct API posts stay private until TikTok audits your app |
| YouTube | Upload-Post | Direct uploads are forced private until Google audits your app |
| Pinterest | Upload-Post | Direct Pins are visible only to you until Pinterest grants Standard access |

`DIRECT_PLATFORMS` in `.env.local` controls the routing. When TikTok, YouTube or Pinterest approve your own apps, those platforms can get direct connectors in `src/lib/direct/`.

## Setup

```bash
cp .env.example .env.local   # then fill it in (see below)
npm install
npm run dev                   # http://localhost:3000
```

### 1. Basics
- `TOKEN_ENCRYPTION_KEY`: a long random string. Stored access tokens are encrypted with it.
- `DASHBOARD_PASSWORD`: set this before you deploy anywhere public.

### 2. Meta app (Facebook + Instagram)
1. Go to https://developers.facebook.com/apps, then **Create app**, then choose the **Business** type.
2. Add **Facebook Login for Business**. In its settings, add the redirect URI `http://localhost:3000/api/oauth/meta/callback`, plus your production URL later.
3. Copy the App ID and App Secret into `META_APP_ID` and `META_APP_SECRET`.
4. While the app is in **Development mode**, it works for people with a role on the app (you). That's enough to post to your own Pages and Instagram accounts. Managing other people's accounts needs Meta App Review for `pages_manage_posts`, `instagram_content_publish` and the related permissions.
5. Instagram must be a **Business or Creator** account linked to a Facebook Page.
6. In the dashboard, go to **Accounts**, then **Facebook Pages & Instagram**, then **Connect**, and select your Pages.

**Instagram + file uploads:** Instagram downloads media from a URL. Set `PUBLIC_BASE_URL` to this app's public https address, such as your domain or a tunnel like `ngrok http 3000`. Otherwise, paste public media URLs into the composer.

### 3. LinkedIn app (personal profile)
1. Go to https://www.linkedin.com/developers/apps and click **Create app**. LinkedIn requires a Company Page to attach the app to.
2. Under **Products**, add **Sign In with LinkedIn using OpenID Connect** and **Share on LinkedIn**.
3. Under **Auth**, add the redirect URL `http://localhost:3000/api/oauth/linkedin/callback`.
4. Copy the Client ID and Client Secret into `LINKEDIN_CLIENT_ID` and `LINKEDIN_CLIENT_SECRET`.
5. LinkedIn logins last **60 days**. The Accounts page shows the countdown, and you reconnect when it expires.
6. Posting to a **Company Page** is not included. It needs LinkedIn's Community Management API approval.

### 4. Upload-Post (TikTok, YouTube, Pinterest)
1. Create an account at https://upload-post.com and set `UPLOAD_POST_API_KEY`.
2. Go to **Accounts**, then **Upload-Post accounts**, and create a profile. Click **Connect / manage accounts** and log in to TikTok, YouTube and Pinterest.

## How it works

```
Composer ──▶ /api/publish ──┬─ direct targets ──▶ after(): src/lib/direct/{meta,linkedin}.ts ──▶ Graph API / LinkedIn REST
                            │                     (scheduled: built-in scheduler or /api/cron)
                            └─ Upload-Post targets ──▶ Upload-Post API (it schedules natively)
           ◀── /api/posts/:id  (one status view; Upload-Post status is pulled in on read)
```

| Path | Purpose |
|---|---|
| `src/app/api/publish/route.ts` | Validates the post, splits platforms by route, saves the post log |
| `src/lib/direct/meta.ts` | Facebook (text, photo(s), video) and Instagram (image, carousel, Reel, Story) |
| `src/lib/direct/linkedin.ts` | LinkedIn Posts API: text, image(s) and video uploads |
| `src/lib/publisher.ts` | Runs direct targets, retries, scheduler, Upload-Post status sync |
| `src/lib/store.ts` | JSON file DB in `.data/`: connections (encrypted tokens) and the post log |
| `src/app/api/oauth/[provider]/*` | Meta and LinkedIn OAuth login and callback |
| `src/app/api/media/[file]` | Serves uploaded media publicly so Instagram can fetch it |

## Hosting notes

- **Best fit:** one long-running Node server (VPS, Railway, Render, Fly, Docker) running `npm run build && npm start`. The scheduler runs inside the server, and `.data/` must be on a persistent disk.
- **Vercel and other serverless hosts:**
  - Their filesystems don't persist, so replace `src/lib/store.ts` and the media storage with a database and object storage (for example Postgres and S3/R2).
  - Call `GET /api/cron` every minute with the header `Authorization: Bearer $CRON_SECRET`, so scheduled posts go out.
  - Request bodies are limited to about 4.5 MB, so use media URLs for big videos.
- `.data/` holds your tokens and is git-ignored. Back it up and keep it private.

## Limits to know

- Instagram: up to 25 API posts per 24 hours, 10 images per carousel, and no text-only posts.
- Facebook video upload uses a single request. Very large files (over about 1 GB) would need Meta's resumable upload.
- LinkedIn: up to 20 images per post, and videos up to 500 MB (MP4).
- Field mappings follow the Meta Graph API v26.0, LinkedIn API version 202611 and Upload-Post docs as of Dec 2026. Bump `META_GRAPH_VERSION` and `LINKEDIN_VERSION` as those APIs move on. LinkedIn versions are supported for about one year each.
