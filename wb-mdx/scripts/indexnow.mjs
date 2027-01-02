// Tells Bing and the other IndexNow search engines which pages changed.
// Google does not take part in IndexNow.
//
//   node scripts/indexnow.mjs --dry-run            show what would be sent
//   node scripts/indexnow.mjs                      send pages changed in the last 2 days
//   node scripts/indexnow.mjs --since 2026-12-01   send pages changed since a date
//   node scripts/indexnow.mjs --all                send every page (needed once)
//
// Run it after the site is published. The key is public by design: search
// engines compare it with the file of the same name on the site.
import { readdirSync, readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const host = 'suvera.github.io';
const args = process.argv.slice(2);

const key = readdirSync(root).map((f) => /^([0-9a-f]{32})\.txt$/.exec(f)?.[1]).find(Boolean);
if (!key) {
    throw new Error('No IndexNow key file (32 hex digits, .txt) in the site root');
}
const keyLocation = `https://${host}/${key}.txt`;

const at = args.indexOf('--since');
const since = args.includes('--all') ? new Date(0) : at >= 0 ? new Date(args[at + 1]) : new Date(Date.now() - 2 * 86400e3);
if (Number.isNaN(since.getTime())) {
    throw new Error('--since needs a date like 2026-12-01');
}

const xml = readFileSync(new URL('sitemap.xml', root), 'utf8');
const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)]
    .filter(([, , lastmod]) => new Date(lastmod) >= since).map(([, url]) => url);
console.log(`${urlList.length} pages to send`);

if (args.includes('--dry-run')) {
    console.log(urlList.join('\n'));
} else if (urlList.length > 0) {
    const live = await fetch(keyLocation);
    if (!live.ok || (await live.text()).trim() !== key) {
        throw new Error(`${keyLocation} is not online yet. Publish the site first.`);
    }
    const answer = await fetch('https://api.indexnow.org/indexnow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ host, key, keyLocation, urlList }),
    });
    console.log(`IndexNow answered ${answer.status} ${answer.statusText} ${await answer.text()}`.trim());
    process.exitCode = answer.ok ? 0 : 1;
}
