#!/usr/bin/env node
'use strict';

/**
 * Generate static Open Graph share pages from the existing data.js.
 * Run from the repository root: node generate_share_pages.js
 * Requires Node.js 18+; no npm packages are needed.
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = process.cwd();
const DATA_FILE = path.join(ROOT, 'data.js');
const OUTPUT_DIR = path.join(ROOT, 'share');
const SITE_BASE = 'https://wasabisocute.github.io/music_collection/';
const SITE_NAME = 'WASABISOCUTE Music Collection';

if (!fs.existsSync(DATA_FILE)) {
  console.error('Error: data.js was not found. Run this script from the music_collection repository root.');
  process.exit(1);
}

// Evaluate the existing data.js in an isolated VM so template-string lyrics,
// quotes, and multiline fields are handled by JavaScript itself.
const source = fs.readFileSync(DATA_FILE, 'utf8') +
  '\n;globalThis.__shareTracks = tracks; globalThis.__shareConfig = config;';
const sandbox = Object.create(null);
try {
  vm.runInNewContext(source, sandbox, { timeout: 10000, filename: 'data.js' });
} catch (error) {
  console.error('Error: could not load data.js as JavaScript. No share pages were generated.');
  console.error(error.message);
  process.exit(1);
}

const tracks = sandbox.__shareTracks;
if (!Array.isArray(tracks)) {
  console.error('Error: data.js did not expose a tracks array.');
  process.exit(1);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function slugify(value) {
  const slug = String(value ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'track';
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

function descriptionFor(track) {
  const parts = [];
  if (track.artist) parts.push(`Artist: ${track.artist}`);
  if (track.context) parts.push(track.context);
  if (track.desc) parts.push(track.desc);
  const start = Number(track.start ?? 0);
  const end = Number(track.end ?? 0);
  if (Number.isFinite(start) && Number.isFinite(end) && end > start && end > 0) {
    parts.push(`Clip length: ${formatDuration(end - start)}`);
  }
  parts.push(`Listen on ${SITE_NAME}.`);
  return parts.join(' · ');
}

function buildHtml(track, index, pageUrl, playerUrl) {
  const title = String(track.title || `Track ${index + 1}`);
  const artist = String(track.artist || 'Unknown artist');
  const description = descriptionFor(track);
  const videoId = String(track.ytId || '').trim();
  const imageUrl = /^[\w-]{11}$/.test(videoId)
    ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`
    : `${SITE_BASE}picture/logo.png`;
  const duration = Number(track.end ?? 0) - Number(track.start ?? 0);
  const validDuration = Number.isFinite(duration) && duration > 0;
  const escapedTitle = escapeHtml(title);
  const escapedArtist = escapeHtml(artist);
  const escapedDescription = escapeHtml(description);
  const escapedPageUrl = escapeHtml(pageUrl);
  const escapedPlayerUrl = escapeHtml(playerUrl);
  const escapedImageUrl = escapeHtml(imageUrl);
  const escapedSiteName = escapeHtml(SITE_NAME);
  const durationMeta = validDuration
    ? `\n    <meta property="music:duration" content="${Math.floor(duration)}">`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapedTitle} — ${escapedArtist} | ${escapedSiteName}</title>
  <meta name="description" content="${escapedDescription}">
  <link rel="canonical" href="${escapedPageUrl}">
  <meta property="og:type" content="music.song">
  <meta property="og:site_name" content="${escapedSiteName}">
  <meta property="og:title" content="${escapedTitle}">
  <meta property="og:description" content="${escapedDescription}">
  <meta property="og:url" content="${escapedPageUrl}">
  <meta property="og:image" content="${escapedImageUrl}">
  <meta property="og:image:alt" content="${escapedTitle} — ${escapedArtist}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapedTitle}">
  <meta name="twitter:description" content="${escapedDescription}">
  <meta name="twitter:image" content="${escapedImageUrl}">${durationMeta}
  <meta name="theme-color" content="#333459">
  <style>
    :root{color-scheme:dark;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#11121b;color:#f5f5fb}
    *{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px}
    main{width:min(100%,620px);overflow:hidden;border:1px solid #34354e;border-radius:20px;background:#1b1c2a;box-shadow:0 18px 60px #0005}
    img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;background:#25263a}
    section{padding:24px}h1{font-size:clamp(1.35rem,4vw,2rem);line-height:1.2;margin:0 0 8px;overflow-wrap:anywhere}
    .artist{margin:0 0 14px;color:#c4c5db}.description{line-height:1.6;color:#d7d8e8;white-space:pre-wrap;overflow-wrap:anywhere}
    a{display:inline-block;margin-top:14px;padding:12px 16px;border-radius:10px;background:#dfe0ff;color:#252644;text-decoration:none;font-weight:700}
    footer{padding:0 24px 22px;color:#9fa1bd;font-size:.85rem}
  </style>
</head>
<body>
  <main>
    <img src="${escapedImageUrl}" alt="${escapedTitle} cover">
    <section>
      <h1>${escapedTitle}</h1>
      <p class="artist">${escapedArtist}</p>
      <p class="description">${escapedDescription}</p>
      <a href="${escapedPlayerUrl}">Open in Music Collection</a>
    </section>
    <footer>${escapedSiteName}</footer>
  </main>
</body>
</html>
`;
}

// The current player supports #<array-index> as a public track route.
// Numeric indices are used because the current data.js tracks do not define IDs.
const pages = [];
const usedNames = new Set();
for (let index = 0; index < tracks.length; index += 1) {
  const track = tracks[index] || {};
  const title = String(track.title || `Track ${index + 1}`);
  const ytId = String(track.ytId || '').trim();
  const identityPart = /^[\w-]{11}$/.test(ytId) ? ytId : slugify(title);
  const baseName = `${String(index + 1).padStart(3, '0')}-${slugify(title)}-${identityPart}`;
  let folderName = baseName;
  let duplicate = 2;
  while (usedNames.has(folderName)) folderName = `${baseName}-${duplicate++}`;
  usedNames.add(folderName);

  const relativePath = `share/${folderName}/`;
  const pageUrl = new URL(relativePath, SITE_BASE).href;
  const playerUrl = `${SITE_BASE}#${index}`;
  pages.push({ folderName, html: buildHtml(track, index, pageUrl, playerUrl) });
}

// This is a dedicated generated directory. Remove it first so deleted/renamed
// tracks do not leave stale generated pages behind.
fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
for (const page of pages) {
  const folder = path.join(OUTPUT_DIR, page.folderName);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'index.html'), page.html, 'utf8');
}

const indexLines = [
  '<!doctype html>', '<html lang="en"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">',
  `<title>Generated song share pages — ${escapeHtml(SITE_NAME)}</title>`,
  '</head><body><h1>Generated song share pages</h1><ul>'
];
for (let i = 0; i < pages.length; i += 1) {
  const track = tracks[i] || {};
  const label = `${track.title || `Track ${i + 1}`} — ${track.artist || 'Unknown artist'}`;
  indexLines.push(`<li><a href="${escapeHtml(pages[i].folderName)}/">${escapeHtml(label)}</a></li>`);
}
indexLines.push('</ul></body></html>');
fs.writeFileSync(path.join(OUTPUT_DIR, 'index.html'), indexLines.join('\n'), 'utf8');

console.log(`Generated ${pages.length} song share pages in: ${OUTPUT_DIR}`);
console.log(`Example share URL: ${SITE_BASE}share/${pages[0]?.folderName || ''}/`);
console.log('Note: Discord may cache link previews. Test with a newly generated URL first.');
