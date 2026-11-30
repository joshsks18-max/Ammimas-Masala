# Deploying Ammima's Masala to Netlify

**Live site:** https://ammimamasala3d.netlify.app (code: https://github.com/joshsks18-max/Ammimas-Masala, branch `main`).
Every push to `main` redeploys it.

The project is ready to deploy: `npm run build` passes, and `netlify.toml` already tells Netlify how to build it
(`npm run build`, publish folder `dist`, Node 22), plus security headers and long-lived caching for assets.

## 1. Put the code on GitHub

1. Sign in at https://github.com and click **New repository** (https://github.com/new).
2. Name it `ammimas-masala`, choose **Private** or **Public**, and leave "Add a README" unticked. Click **Create repository**.
3. In a terminal, inside the `ammimas-masala-3d` folder:

   ```bash
   git init
   git add .
   git commit -m "Ammima's Masala website"
   git branch -M main
   git remote add origin https://github.com/<your-username>/ammimas-masala.git
   git push -u origin main
   ```

   (`node_modules` and `dist` are excluded by `.gitignore`, so the upload is small.)

## 2. Connect the repository to Netlify

1. Sign in at https://app.netlify.com (signing in with GitHub is easiest).
2. Click **Add new site → Import an existing project → GitHub**, and authorise Netlify if asked.
3. Pick the `ammimas-masala` repository.
4. Netlify reads `netlify.toml`, so the build settings fill in by themselves. Check they show
   build command `npm run build` and publish directory `dist`, then click **Deploy**.
5. After about a minute the site is live at a `*.netlify.app` address.
6. Optional: **Site configuration → Change site name** to `ammimas-masala` to get `ammimas-masala.netlify.app`.

From now on, every push to `main` redeploys the site automatically.

## 3. Custom domain (optional)

**Domain management → Add a domain**, then follow Netlify's DNS steps. HTTPS is set up for free.
Trigger one more deploy afterwards (**Deploys → Trigger deploy**) so the SEO tags pick up the new address.

## How the SEO address works

The canonical link, social preview image, sitemap and `robots.txt` all use the site's full address.
During a Netlify build this comes from Netlify's `URL` variable (your custom domain once it's set as primary),
so nothing needs editing. After renaming the site or changing its primary domain, redeploy once
(**Deploys → Trigger deploy**) so the tags pick up the new address. To force a specific address, add an environment variable `SITE_URL` in Netlify.

## After it's live

- Paste the URL into https://www.opengraph.xyz to check the WhatsApp/Facebook preview.
- Add the site to Google Search Console and submit `https://<your-domain>/sitemap.xml`.
