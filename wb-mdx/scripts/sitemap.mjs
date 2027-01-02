// Writes ../sitemap.xml: every built page with the date its source last changed.
// Runs at the end of build.sh. changefreq and priority are optional and search
// engines such as Google ignore them, so they are left out.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const path = (p) => fileURLToPath(new URL(p, root));
const git = (...args) => execFileSync('git', args, { cwd: path('.'), encoding: 'utf8' }).trim();
const base = 'https://suvera.github.io/winter-boot/';

// Astro's own list of public pages: it already leaves out 404 and drafts.
const built = readFileSync(path('../winter-boot/sitemap-0.xml'), 'utf8');
const urls = [...built.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort();
if (urls.length === 0) {
    throw new Error('No pages found in ../winter-boot/sitemap-0.xml');
}

function lastmod(url) {
    const slug = url.slice(base.length).replace(/\/$/, '') || 'index';
    const file = [`${slug}.mdx`, `${slug}.md`, `${slug}/index.mdx`, `${slug}/index.md`]
        .map((f) => `src/content/docs/${f}`).find((f) => existsSync(path(f)));
    if (!url.startsWith(base) || !file) {
        throw new Error(`No source file found for ${url}`);
    }
    const changed = git('status', '--porcelain', '--', file) !== '';
    const date = changed ? statSync(path(file)).mtime : new Date(git('log', '-1', '--format=%cI', '--', file));
    return date.toISOString().replace(/\.\d+Z$/, '+00:00');
}

const entries = urls.map((url) => `    <url>\n        <loc>${url}</loc>\n        <lastmod>${lastmod(url)}</lastmod>\n    </url>\n`);
writeFileSync(path('../sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset
      xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
      xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
      xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9
            http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd">
${entries.join('')}</urlset>
`);
console.log(`Sitemap: ${urls.length} pages in ../sitemap.xml`);
