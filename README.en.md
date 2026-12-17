# XHS Inspiration Lab

[Live demo](https://lifeas.work/xhslab/) · [Chrome / Edge extension](https://lifeas.work/xhslab/extension/) · [简体中文](README.md)

A local-first workspace for Xiaohongshu creators. Save notes, write down what you disagree with, and turn references into drafts in your own voice. No registration or AI credentials required. The interface is in Chinese. Choose **体验示例** to explore a separate sample workspace.

![Inspiration wall](docs/screenshots/dark.png)

- Organize references and engagement counts by brand. Export text and images.
- Write alongside reference galleries, keep revisions, and optionally copy selected context to your own AI assistant.
- Download editable HTML style examples, schedule posts and manually confirm publication.
- Review snapshots from manual entry, CSV, pasted tables or a user-triggered extension capture.

Data lives in this browser’s IndexedDB. Export and verify a backup before changing origins, switching profiles or clearing site data. Private windows may discard everything on close. Capturing external notes can contact Xiaohongshu and its image hosts. Never post personal backups in issues.

## Run locally

With Node.js 22.16+ run `npm ci`, then `npm run dev`. Open http://127.0.0.1:3290/ and load `extension/` as an unpacked extension for local development.

For self-hosting run `XHS_LAB_URL=https://example.org/lab/ npm run build:pages` and serve the contents of `pages/public/xhslab/` at that HTTPS URL. Download the matching extension from your deployment. Keep Vite servers private.

[Contributing](CONTRIBUTING.md) · [MIT](LICENSE) · [Third-party notice](THIRD-PARTY-MEDIA-DESK-LICENSE) · [Unsplash sample image terms](https://unsplash.com/license)

Independent project, unaffiliated with Xiaohongshu. The code license excludes third-party images and brand marks.
