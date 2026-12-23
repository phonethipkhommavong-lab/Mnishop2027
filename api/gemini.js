import { GoogleGenAI, Type } from '@google/genai';

const ALLOWED_SCAN_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const FALLBACK_MODELS = [
  process.env.GEMINI_MODEL?.trim(),
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-4-hydrogen',
].filter(Boolean);

const AI_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const AI_RATE_LIMIT_MAX = 12;
const aiRateBuckets = new Map();

function getClientIp(req) {
  const xff = req?.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim().slice(0, 64);
  }
  return String(req?.socket?.remoteAddress || 'unknown').slice(0, 64);
}

function checkAiRateLimit(req, res) {
  const now = Date.now();
  const ip = getClientIp(req);
  if (aiRateBuckets.size > 5000) {
    for (const [k, v] of aiRateBuckets.entries()) {
      if (v.resetAt <= now) aiRateBuckets.delete(k);
    }
  }
  let bucket = aiRateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + AI_RATE_LIMIT_WINDOW_MS };
    aiRateBuckets.set(ip, bucket);
  }
  bucket.count += 1;
  const remaining = Math.max(0, AI_RATE_LIMIT_MAX - bucket.count);
  res.setHeader('X-RateLimit-Limit', String(AI_RATE_LIMIT_MAX));
  res.setHeader('X-RateLimit-Remaining', String(remaining));
  res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));
  if (bucket.count > AI_RATE_LIMIT_MAX) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    return false;
  }
  return true;
}

function isTrustedHostname(host) {
  if (!host) return false;
  const clean = host.toLowerCase();
  return (
    clean === 'minishoplaos.net' ||
    clean.endsWith('.minishoplaos.net') ||
    clean.endsWith('.vercel.app') ||
    clean === 'localhost' ||
    clean === '127.0.0.1'
  );
}

function normalizeHostname(raw) {
  const first = String(raw || '').split(',')[0].trim().toLowerCase();
  if (!first) return '';
  try {
    return first.includes('://')
      ? new URL(first).hostname.toLowerCase()
      : new URL(`https://${first}`).hostname.toLowerCase();
  } catch {
    return first.replace(/:\d+$/, '');
  }
}

function verifyAllowedOrigin(req) {
  if (req?.headers?.['x-requested-with'] !== 'XMLHttpRequest') {
    return false;
  }
  const secFetchSite = String(req?.headers?.['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite === 'same-origin') {
    return true;
  }
  const origin = typeof req?.headers?.origin === 'string' ? req.headers.origin.trim() : '';
  if (!origin) return true;
  if (origin === 'null') {
    const referer = typeof req?.headers?.referer === 'string' ? req.headers.referer.trim() : '';
    return Boolean(referer) && isTrustedHostname(normalizeHostname(referer));
  }
  const originHost = normalizeHostname(origin);
  return isTrustedHostname(originHost);
}

function stripDangerousKeys(value, depth = 0) {
  if (depth > 8 || value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripDangerousKeys(item, depth + 1));
  }
  const clean = {};
  for (const [key, val] of Object.entries(value)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }
    clean[key] = stripDangerousKeys(val, depth + 1);
  }
  return clean;
}

function sanitizeShortString(value, maxLen = 200) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeLanguage(lang) {
  if (lang === 'en' || lang === 'th' || lang === 'zh' || lang === 'lo') {
    return lang;
  }
  return 'lo';
}

function getGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY not configured');
  }
  return new GoogleGenAI({ apiKey });
}

async function generateWithFallback(ai, requestOptions, preferredModel) {
  const candidates = Array.from(
    new Set([preferredModel, ...FALLBACK_MODELS].filter(Boolean))
  );
  let lastError;
  for (const model of candidates) {
    try {
      return await ai.models.generateContent({
        ...requestOptions,
        model,
      });
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isModelIssue =
        /not found|unsupported|invalid model|404|model/i.test(msg);
      if (!isModelIssue) {
        throw err;
      }
    }
  }
  throw lastError || new Error('Gemini API request failed');
}

function parseRequestBody(req) {
  let raw = {};
  if (req.body && typeof req.body === 'object') {
    raw = req.body;
  } else if (typeof req.body === 'string' && req.body.trim()) {
    try {
      raw = JSON.parse(req.body);
    } catch {
      raw = {};
    }
  }
  return stripDangerousKeys(raw);
}

async function handleScanProduct(body, res) {
  const { imageBase64, mimeType, products } = body;

  const cleanMime =
    typeof mimeType === 'string' ? mimeType.trim().toLowerCase() : '';
  const cleanBase64 =
    typeof imageBase64 === 'string' ? imageBase64.trim() : '';

  if (!cleanBase64 || !ALLOWED_SCAN_IMAGE_MIMES.has(cleanMime)) {
    return res.status(400).json({
      error: 'ກະລຸນາອັບໂຫຼດ ຫຼື ຖ່າຍຮູບສິນຄ້າທີ່ຮອງຮັບ (JPG, PNG, WebP)',
    });
  }
  if (cleanBase64.length > 6_000_000) {
    return res.status(413).json({ error: 'ຂະໜາດຮູບພາບໃຫຍ່ເກີນກຳນົດ' });
  }
  if (!Array.isArray(products) || products.length === 0) {
    return res
      .status(400)
      .json({ error: 'ບໍ່ພົບຂໍ້ມູນສິນຄ້າໃນຮ້ານສຳລັບປຽບທຽບ' });
  }

  const ai = getGeminiClient();
  const boundedProducts = products.slice(0, 120);

  const catalogSummary = boundedProducts.map((p) => ({
    id: sanitizeShortString(p?.id, 80),
    name: sanitizeShortString(p?.name, 160),
    nameEn: sanitizeShortString(p?.nameEn, 160),
    category: sanitizeShortString(p?.categoryLabel, 80),
    description: sanitizeShortString(p?.description, 400),
    specs: sanitizeShortString(p?.specs, 240),
    price: Number.isFinite(Number(p?.price))
      ? Math.max(0, Number(p?.price))
      : 0,
  }));

  const prompt = [
    'You are a visual product matching assistant for the Mini Shop online store.',
    'Inspect the uploaded image carefully and identify what product/object it shows (type, shape, material, color, purpose).',
    'Then compare it against this store product catalog and rank up to 4 closest matching products from the catalog:',
    JSON.stringify(catalogSummary),
    'Rules:',
    '- Respond ONLY with valid JSON matching the schema.',
    '- detectedItem: A concise description in Lao language of the item visible in the uploaded photo.',
    '- keywords: 3 to 5 short keywords describing the visual object.',
    '- matches: Array of up to 4 closest product matches from the catalog, ordered from highest similarityScore (0-100) to lowest. Each productId MUST exactly match one of the catalog ids above. reasonLao must explain briefly in Lao why this product is similar or suitable.',
  ].join('\n');

  const response = await generateWithFallback(
    ai,
    {
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: cleanMime,
              data: cleanBase64,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedItem: {
              type: Type.STRING,
              description:
                'Brief Lao description of what is in the uploaded image',
            },
            keywords: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Visual search keywords',
            },
            matches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  productId: { type: Type.STRING },
                  similarityScore: { type: Type.INTEGER },
                  reasonLao: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    },
    sanitizeShortString(body.model, 80) || undefined
  );

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText);
  const validIds = new Set(catalogSummary.map((p) => p.id).filter(Boolean));
  const cleanMatches = (Array.isArray(parsed.matches) ? parsed.matches : [])
    .filter((m) => m && validIds.has(m.productId))
    .sort((a, b) => (b.similarityScore || 0) - (a.similarityScore || 0))
    .slice(0, 4);

  return res.status(200).json({
    detectedItem: parsed.detectedItem || 'ກວດພົບສິນຄ້າໃນຮູບພາບ',
    keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
    matches: cleanMatches,
  });
}

async function handleSupportChat(body, res) {
  const cleanMessage = sanitizeShortString(body.message, 1500);
  if (!cleanMessage) {
    return res.status(400).json({ error: 'ກະລຸນາພິມຂໍ້ຄວາມ' });
  }

  const fallbackReply =
    'ໄດ້ຮັບຂໍ້ຄວາມຂອງທ່ານແລ້ວ ທ່ານສາມາດກວດສອບລາຍລະອຽດເພີ່ມເຕີມຜ່ານຫົວຂໍ້ຊ່ວຍເຫຼືອດ້ານເທິງ ຫຼື ກົດ "ຂ້ອຍຕ້ອງການຕິດຕໍ່ກັບພະນັກງານບໍລິການ" ເພື່ອໃຫ້ແອັດມິນຊ່ວຍດູແລໂດຍກົງໄດ້ເລີຍ';

  try {
    const ai = getGeminiClient();
    const lang = sanitizeLanguage(body.language);
    const langInstruction =
      lang === 'en'
        ? 'Reply politely and concisely in English.'
        : lang === 'zh'
        ? 'Reply politely and concisely in Simplified Chinese.'
        : lang === 'th'
        ? 'Reply politely and concisely in Thai.'
        : 'Reply politely, naturally, and concisely in Lao language (ພາສາລາວ).';

    const orderSummary = Array.isArray(body.recentOrders)
      ? JSON.stringify(body.recentOrders.slice(0, 5))
      : '[]';

    const historyLines = Array.isArray(body.history)
      ? body.history
          .slice(-10)
          .map((item) => {
            const role =
              item?.role === 'model' || item?.role === 'assistant'
                ? 'Assistant'
                : 'Customer';
            const text = sanitizeShortString(item?.text || item?.content, 500);
            return text ? `${role}: ${text}` : '';
          })
          .filter(Boolean)
      : [];

    const prompt = [
      'You are the helpful, polite AI Customer Support Assistant for Mini Shop E-Commerce.',
      langInstruction,
      'Store facts you know:',
      '- Official receiving bank account: PHONETHIP KHAMMAVONG MR, Account Number: 0191213197000.',
      '- Shipping carriers: HAL and Anousith.',
      '- Store Credit ("ຍອດສະສົມ"): refunded automatically when an item is out of stock; used on next orders and cannot be withdrawn.',
      '- Discount Vouchers ("ບັດສ່ວນຫຼຸດ"): code format #minishopXXXXXXX, claimable in the Vouchers menu and selectable at checkout.',
      '- Refunds policy: paid orders are not refundable in cash; out-of-stock refunds go to Store Credit.',
      '- If the user asks for a live human agent, remind them they can tap "ຂ້ອຍຕ້ອງການຕິດຕໍ່ກັບພະນັກງານບໍລິການ" at the top.',
      `Customer Name: ${sanitizeShortString(body.customerName, 80) || 'ລູກຄ້າ'}`,
      `Recent Orders JSON: ${orderSummary}`,
      ...(historyLines.length > 0
        ? ['Conversation History:', ...historyLines]
        : []),
      `Customer Message: ${cleanMessage}`,
      'Keep your answer under 4 short sentences. Do not invent order statuses not in Recent Orders JSON.',
    ].join('\n');

    const response = await generateWithFallback(
      ai,
      { contents: prompt },
      sanitizeShortString(body.model, 80) || undefined
    );

    const reply = (response.text || '').trim();
    return res.status(200).json({
      reply:
        reply ||
        'ຂອບໃຈທີ່ຕິດຕໍ່ Mini Shop ທ່ານສາມາດເລືອກຫົວຂໍ້ຊ່ວຍເຫຼືອດ້ານເທິງ ຫຼື ພິມລາຍລະອຽດເພີ່ມເຕີມໄດ້ເລີຍ',
    });
  } catch {
    return res.status(200).json({ reply: fallbackReply });
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Strict-Transport-Security',
    'max-age=31536000; includeSubDomains; preload'
  );

  const origin = typeof req?.headers?.origin === 'string' ? req.headers.origin.trim() : '';
  if (origin && isTrustedHostname(normalizeHostname(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Requested-With');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  }

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  if (!verifyAllowedOrigin(req)) {
    return res.status(403).json({ error: 'ຄຳຂໍບໍ່ຖືກຕ້ອງ' });
  }

  if (!checkAiRateLimit(req, res)) {
    return res.status(429).json({
      error: 'ໃຊ້ງານລະບົບ AI ຖີ່ເກີນກຳນົດ ກະລຸນາລໍຖ້າສັກຄູ່ແລ້ວລອງໃໝ່',
    });
  }

  try {
    const body = parseRequestBody(req);
    const action = sanitizeShortString(body.action, 40);

    if (
      action === 'scan-product' ||
      (body.imageBase64 && Array.isArray(body.products))
    ) {
      return await handleScanProduct(body, res);
    }

    if (action === 'support-chat') {
      return await handleSupportChat(body, res);
    }

    return res.status(403).json({ error: 'Action not allowed' });
  } catch (err) {
    console.error(
      '[api/gemini] Error:',
      err instanceof Error ? err.message : 'unknown'
    );
    return res.status(500).json({
      error: 'ບໍ່ສາມາດເຊື່ອມຕໍ່ Gemini AI ໄດ້ໃນຂະນະນີ້ ກະລຸນາລອງໃໝ່',
    });
  }
}
