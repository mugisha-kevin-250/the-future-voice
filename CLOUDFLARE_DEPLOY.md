# Cloudflare edge hosting for The Future Voice

The Next.js application currently contains server-rendered pages, administrator sessions, API routes, MongoDB access, media upload routes and the YouTube worker. It cannot be deployed as a plain static Pages export without splitting those server features out first.

This Cloudflare Worker is the safe first-stage Cloudflare front door: Cloudflare receives the visitor request and forwards it to the existing Render Next.js service. The Render service remains the application/backend origin, so admin cookies, uploads, API routes, MongoDB and the YouTube worker keep working without duplicating credentials or data. Requests to `/api/*` and `/admin*` are explicitly marked no-store.

## Deploy from the Cloudflare dashboard

1. Sign in to the Cloudflare account and open **Workers & Pages**.
2. Choose **Create application → Worker → Import a repository** and connect `mugisha-kevin-250/the-future-voice`.
3. Set the project root to the repository root. The Worker entry point is `cloudflare/worker.js`; the Wrangler configuration is `wrangler.toml`.
4. Deploy the Worker. No build command or Node.js build is needed for this proxy Worker.
5. Open the Worker settings and confirm `RENDER_ORIGIN` is `https://the-future-voice.onrender.com`.
6. Test the generated `*.workers.dev` address. Check `/`, `/videos`, `/articles`, `/admin/login`, and `/api/health`.
7. To use a custom domain, open the Worker **Settings → Domains & Routes → Add → Custom Domain**, then select a domain already active in this Cloudflare account.

## Deploy with Wrangler

Install Node.js 22 or later and run these commands from the repository root:

```bash
npm install --global wrangler
wrangler login
wrangler deploy
```

The default origin is already configured in `wrangler.toml`. Do not put MongoDB credentials, YouTube API keys, admin passwords or session secrets in this Worker configuration.

## Architecture note

This Worker is an edge proxy, not a static copy of the Next.js frontend. It intentionally keeps the Render app as the origin so all existing server-side features continue to work. A fully independent Cloudflare Pages frontend would require converting the server-rendered pages and administrator flows to call a separate Render API, including cross-origin session and upload handling; that is a larger migration and should be done as a separate phase rather than silently breaking the current app.
