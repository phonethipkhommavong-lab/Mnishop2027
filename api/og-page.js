import fs from 'node:fs';
import path from 'node:path';

const SITE_ORIGIN = 'https://www.minishoplaos.net';
const OG_IMAGE_URL = `${SITE_ORIGIN}/og-banner-v2.jpg`;
const CACHE_TTL_MS = 5 * 60 * 1000;

let cachedHtml = '';
let cachedAt = 0;

const SITE_META_BY_LANG = {
  lo: {
    description: 'ຊື້ໄວ ຊຳລະເງິນໄວ ຈັດສົ່ງໄວ ຕ້ອງ MiniShop ເທົ່ານັ້ນ',
    locale: 'lo_LA',
    url: `${SITE_ORIGIN}/`,
  },
  th: {
    description: 'ซื้อไว ชำระเงินไว จัดส่งไว ต้อง MiniShop เท่านั้น',
    locale: 'th_TH',
    url: `${SITE_ORIGIN}/th`,
  },
  en: {
    description: 'Buy fast, pay fast, deliver fast — only at MiniShop.',
    locale: 'en_US',
    url: `${SITE_ORIGIN}/en`,
  },
  zh: {
    description: '快速购买、快速支付、极速配送，尽在 MiniShop。',
    locale: 'zh_CN',
    url: `${SITE_ORIGIN}/zh`,
  },
};

function resolveLang(req) {
  try {
    const queryLang =
      typeof req?.query?.lang === 'string'
        ? req.query.lang
        : Array.isArray(req?.query?.lang)
          ? req.query.lang[0]
          : new URL(req?.url || '/', SITE_ORIGIN).searchParams.get('lang');
    const normalized = String(queryLang || '').trim().toLowerCase();
    if (normalized === 'th' || normalized === 'en' || normalized === 'zh' || normalized === 'lo') {
      return normalized;
    }
  } catch {
    // ignore malformed URL
  }
  return 'lo';
}

function escapeHtmlAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function resolveSafeHost(req) {
  const rawHost = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (/^[a-z0-9.-]+\.(minishoplaos\.net|vercel\.app)$/.test(rawHost)) {
    return rawHost;
  }
  return 'www.minishoplaos.net';
}

async function loadBaseIndexHtml(req) {
  const now = Date.now();
  if (cachedHtml && now - cachedAt < CACHE_TTL_MS) {
    return cachedHtml;
  }

  try {
    const localPath = path.join(process.cwd(), 'dist', 'index.html');
    if (fs.existsSync(localPath)) {
      const localHtml = fs.readFileSync(localPath, 'utf8');
      if (localHtml.includes('id="root"')) {
        cachedHtml = localHtml;
        cachedAt = now;
        return localHtml;
      }
    }
  } catch {
    // fallback to remote CDN fetch
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const safeHost = resolveSafeHost(req);
    const resp = await fetch(`https://${safeHost}/index.html`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'MiniShop-OG-Renderer/1.0' },
    });
    if (!resp.ok) return null;
    const remoteHtml = await resp.text();
    if (!remoteHtml.includes('id="root"')) return null;
    cachedHtml = remoteHtml;
    cachedAt = now;
    return remoteHtml;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function buildJsonLd(lang, meta) {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'MiniShoplaos',
    url: meta.url,
    inLanguage: lang,
    description: meta.description,
    publisher: {
      '@type': 'Organization',
      name: 'MiniShoplaos',
      url: `${SITE_ORIGIN}/`,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_ORIGIN}/favicon-192x192.png`,
        width: 192,
        height: 192,
      },
    },
  });
}

function patchIndexHtml(baseHtml, lang, meta) {
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeAlt = escapeHtmlAttr(`MiniShoplaos — ${meta.description}`);
  const jsonLd = buildJsonLd(lang, meta);
  const altLocales = Object.entries(SITE_META_BY_LANG)
    .filter(([code]) => code !== lang)
    .map(([, entry]) => `    <meta property="og:locale:alternate" content="${entry.locale}" />`)
    .join('\n');

  let patched = baseHtml;
  patched = patched.replace(/<html\s+lang="[^"]*">/i, `<html lang="${lang}">`);
  patched = patched.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  patched = patched.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${meta.url}" />`
  );
  patched = patched.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  patched = patched.replace(
    /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image:alt" content="${safeAlt}" />`
  );
  patched = patched.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${meta.url}" />`
  );
  patched = patched.replace(
    /<meta\s+property="og:locale"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:locale" content="${meta.locale}" />`
  );
  patched = patched.replace(
    /(?:\s*<meta\s+property="og:locale:alternate"\s+content="[^"]*"\s*\/?>)+/i,
    `\n${altLocales}`
  );
  patched = patched.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  );
  patched = patched.replace(
    /<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
    `<script type="application/ld+json">${jsonLd}</script>`
  );
  return patched;
}

function buildFallbackHtml(lang, meta) {
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeAlt = escapeHtmlAttr(`MiniShoplaos — ${meta.description}`);
  const altLocales = Object.entries(SITE_META_BY_LANG)
    .filter(([code]) => code !== lang)
    .map(([, entry]) => entry.locale);
  const jsonLd = buildJsonLd(lang, meta);

  return `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>MiniShoplaos</title>
    <meta name="description" content="${safeDesc}" />
    <link rel="canonical" href="${meta.url}" />
    <link rel="alternate" hreflang="lo" href="${SITE_ORIGIN}/" />
    <link rel="alternate" hreflang="th" href="${SITE_ORIGIN}/th" />
    <link rel="alternate" hreflang="en" href="${SITE_ORIGIN}/en" />
    <link rel="alternate" hreflang="zh" href="${SITE_ORIGIN}/zh" />
    <link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/" />
    <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png" />
    <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png" />
    <link rel="shortcut icon" href="/favicon.ico" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <meta property="og:site_name" content="MiniShoplaos" />
    <meta property="og:title" content="MiniShoplaos" />
    <meta property="og:description" content="${safeDesc}" />
    <meta property="og:image" content="${OG_IMAGE_URL}" />
    <meta property="og:image:secure_url" content="${OG_IMAGE_URL}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${safeAlt}" />
    <meta property="og:url" content="${meta.url}" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="${meta.locale}" />
${altLocales.map((loc) => `    <meta property="og:locale:alternate" content="${loc}" />`).join('\n')}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="MiniShoplaos" />
    <meta name="twitter:description" content="${safeDesc}" />
    <meta name="twitter:image" content="${OG_IMAGE_URL}" />
    <script type="application/ld+json">${jsonLd}</script>
  </head>
  <body>
    <p><a href="${meta.url}">MiniShoplaos</a> — ${safeDesc}</p>
  </body>
</html>`;
}

export default async function handler(req, res) {
  const lang = resolveLang(req);
  const meta = SITE_META_BY_LANG[lang];

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
  res.setHeader('Vary', 'User-Agent');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Strict-Transport-Security',
    'max-age=31536000; includeSubDomains; preload'
  );
  if (req?.method === 'HEAD') {
    res.status(200).end();
    return;
  }

  const baseHtml = await loadBaseIndexHtml(req);
  const html = baseHtml
    ? patchIndexHtml(baseHtml, lang, meta)
    : buildFallbackHtml(lang, meta);
  res.status(200).send(html);
}
