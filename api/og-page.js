const SITE_ORIGIN = 'https://www.minishoplaos.net';
const OG_IMAGE_URL = `${SITE_ORIGIN}/og-image.jpg?v=2`;

const SITE_META_BY_LANG = {
  lo: {
    description: 'ຊື້ໄວ ຊຳລະເງິນໄວ ຈັດສົ່ງໄວ ຕ້ອງ MiniShop ເທົ່ານັ້ນ',
    locale: 'lo_LA',
    url: `${SITE_ORIGIN}/`,
  },
  th: {
    description: 'ซื้อไว ชำระเงินไว จัดส่งไว ต้อง MiniShop เท่านั้น',
    locale: 'th_TH',
    url: `${SITE_ORIGIN}/?lang=th`,
  },
  en: {
    description: 'Buy fast, pay fast, deliver fast — only at MiniShop.',
    locale: 'en_US',
    url: `${SITE_ORIGIN}/?lang=en`,
  },
  zh: {
    description: '快速购买、快速支付、极速配送，尽在 MiniShop。',
    locale: 'zh_CN',
    url: `${SITE_ORIGIN}/?lang=zh`,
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

export default function handler(req, res) {
  const lang = resolveLang(req);
  const meta = SITE_META_BY_LANG[lang];
  const altLocales = Object.entries(SITE_META_BY_LANG)
    .filter(([code]) => code !== lang)
    .map(([, entry]) => entry.locale);

  const safeDesc = escapeHtmlAttr(meta.description);
  const safeAlt = escapeHtmlAttr(`MiniShoplaos — ${meta.description}`);
  const jsonLd = JSON.stringify({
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

  const html = `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>MiniShoplaos</title>
    <meta name="description" content="${safeDesc}" />
    <link rel="canonical" href="${meta.url}" />
    <link rel="alternate" hreflang="lo" href="${SITE_ORIGIN}/" />
    <link rel="alternate" hreflang="th" href="${SITE_ORIGIN}/?lang=th" />
    <link rel="alternate" hreflang="en" href="${SITE_ORIGIN}/?lang=en" />
    <link rel="alternate" hreflang="zh" href="${SITE_ORIGIN}/?lang=zh" />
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

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
  res.setHeader('Vary', 'User-Agent');
  res.status(200).send(html);
}
