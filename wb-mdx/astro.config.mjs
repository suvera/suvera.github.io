// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { ASK_CONSENT } from './src/consent.mjs';

// https://astro.build/config
export default defineConfig({
    // 1. Specify your root GitHub Pages domain
    site: 'https://suvera.github.io',

    // 2. Specify the target folder path (must begin and end with a slash)
    base: '/winter-boot/',

    outDir: '../winter-boot',

    // Starlight 0.43 stopped forcing this. Keep it so scoped component styles
    // stay low-specificity and custom.css still overrides them.
    scopedStyleStrategy: 'where',

    build: {
        // Keep styles in the shared, cached _astro/*.css file instead of
        // repeating ~8 KB of identical inline <style> on every page.
        inlineStylesheets: 'never',
    },

    vite: {
        build: {
            rolldownOptions: {
                // Silence known upstream noise: Astro injects a
                // "use astro:head-inject" marker into every content page's
                // propagated-assets module and Rolldown warns about it.
                // See https://github.com/withastro/astro/issues/18087
                onLog(level, log, defaultHandler) {
                    if (
                        log.code === 'MODULE_LEVEL_DIRECTIVE' &&
                        typeof log.message === 'string' &&
                        log.message.includes('use astro:head-inject')
                    ) {
                        return;
                    }
                    defaultHandler(level, log);
                },
            },
        },
    },

    integrations: [
        starlight({
            title: 'Winter Boot: PHP Microservices Framework',
            credits: false,
            components: {
                Footer: './src/components/CustomFooter.astro',
                SocialIcons: './src/components/SocialIcons.astro',
            },
            customCss: ['/src/styles/custom.css'],
            head: [
                // Google tag (GTM container). With ASK_CONSENT (src/consent.mjs)
                // off it loads for everyone. With it on, nothing is requested from
                // Google until the visitor accepts in src/components/CookieBanner.astro.
                // Bump VERSION when the banner text or cookies change, to ask again.
                {
                    tag: 'script',
                    content: `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.siteConsent = (function () {
  var KEY = 'cookie-consent', VERSION = 1, MAX_AGE = 180 * 864e5;
  var loaded = false;
  function read() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY));
      if (c && c.version === VERSION && Date.now() - Date.parse(c.date) < MAX_AGE) return c.choice;
    } catch (e) {}
    return null;
  }
  function save(choice) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ choice: choice, date: new Date().toISOString(), version: VERSION }));
    } catch (e) {}
  }
  // Local previews (astro dev / astro preview) are never counted.
  var local = /^(localhost|127\\.0\\.0\\.1|\\[::1\\])$/.test(location.hostname);
  function load() {
    if (loaded || local) return;
    loaded = true;
    gtag('consent', 'default', {
      ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
      analytics_storage: 'granted'
    });
    gtag('js', new Date());
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-MNSJQ3FT';
    document.head.appendChild(s);
  }
  if (${!ASK_CONSENT} || read() === 'granted') load();
  return { read: read, save: save, load: load, isLoaded: function () { return loaded; } };
})();
`.trim(),
                },
            ],
            social: [
                {
                    icon: 'github',
                    label: 'GitHub',
                    href: 'https://github.com/suvera/winter-boot'
                }
            ],
            sidebar: [
                {
                    label: 'Start Here',
                    items: ['introduction', 'installation', 'create-project', 'quickstart', 'configuration'],
                },
                { label: 'Core', items: [{ autogenerate: { directory: 'core' } }] },
                { label: 'Web', items: [{ autogenerate: { directory: 'web' } }] },
                { label: 'Data', items: [{ autogenerate: { directory: 'data' } }] },
                { label: 'Async', items: [{ autogenerate: { directory: 'async' } }] },
                { label: 'AI', items: [{ autogenerate: { directory: 'ai' } }] },
                { label: 'Operations', items: [{ autogenerate: { directory: 'ops' } }] },
                // Listed explicitly so pages can be grouped by topic without
                // moving files (moving them would change published URLs).
                {
                    label: 'Testing & Deployment',
                    items: ['building/testing', 'advanced/build-deploy'],
                },
                {
                    label: 'Advanced',
                    items: [
                        'advanced/json-xml',
                        'advanced/local-stores',
                        'advanced/native-extension',
                        'building/utilities',
                    ],
                },
                { label: 'Libraries', items: [{ autogenerate: { directory: 'modules' } }] },
                { label: 'Examples', items: [{ autogenerate: { directory: 'examples' } }] },
                'real-applications',
                { label: 'How To', items: [{ autogenerate: { directory: 'howto' } }] },
                {
                    label: 'Reference',
                    items: [{ autogenerate: { directory: 'reference' } }],
                },
            ],
        }),
    ],
});
