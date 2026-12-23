# Analysor website

The website for [Analysor](https://github.com/AhmedNAgy25/analysor), a HAR file analyzer for the web, the terminal and AI assistants.

Every block in the 3D scene is one request from a real recording. One unit of length is one second, so nothing is drawn longer or shorter than it was.

## Work on it

```sh
npm install
npm run dev      # http://localhost:5180
npm run build
npm test         # needs a build, and `npx playwright install chromium` once. The 3D tests run last, on their own
```

- `src/story/` decides where each block and the camera are for a scroll position.
- `src/bench/` draws them with Three.js. `src/ui/` holds the labels, the wait and the buttons.
- Raw colours belong in `src/style.css` only.
- `src/capture.json` comes from Analysor's own engine: `node scripts/capture.mjs <analysor checkout>`.
- The screenshots and command output come from the real product: `node scripts/product.mjs <analysor checkout>`.
- `captures/` holds recordings of this site after each phase of making it lighter. `node scripts/record-phases.mjs` makes them again, after a build. Run `scripts/product.mjs` after it.
- `node scripts/measure.mjs [folder] [other folder]` measures loading on a slow connection and the cost of drawing. Give it an older build to compare with, and close other heavy programs first.
- `node scripts/fonts.mjs` rebuilds the small fonts. Run it after using a new symbol or weight.
- The logos in `src/assets/logos/` come from Simple Icons and belong to their owners.
- `content/docs.md` is the docs page. `content/changelog.md` is copied from the product: `node scripts/changelog.mjs <analysor checkout>`, once per release.
- `content/guides/*.md` are the guides. A new one also needs a `guides/<name>/index.html`, copied from another guide, and a place in `build/guides.ts`. Change `updated` when you change the text.
- `build/` makes the pages. `build/meta.ts` holds every title, description and link preview, and writes `sitemap.xml`, `robots.txt` and `llms.txt`.
- The published address comes from `SITE_URL`. The workflow passes the real one, also after a move to another domain.
- `node scripts/share.mjs` draws the link preview picture and the phone icon.
- On large windows, `src/ui/paging.ts` moves from section to section. A section takes part when it has `data-scene`, `data-steps` or `data-stop`.
- After changing the opening scene, run `node scripts/posters.mjs` and build again.

A push to `main` publishes the site through `.github/workflows/site.yml`.
