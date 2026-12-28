/**
 * Phone-side Bing Image Search fallback.
 * Runs directly on the seller's device over their Indian ISP connection
 * when the cloud backend is blocked by Bing's datacenter filter.
 */

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'pack', 'pouch', 'bottle', 'jar', 'box', 'tin', 'can',
  'bag', 'sachet', 'combo', 'offer', 'free', 'extra', 'new', 'fresh', 'pure', 'natural',
  'premium', 'classic', 'original', 'india', 'indian', 'product', 'packshot', 'image',
  'photo', 'buy', 'online', 'price', 'mrp', 'gm', 'gms', 'gram', 'grams', 'kg', 'kgs',
  'ml', 'ltr', 'liter', 'liters', 'litre', 'pcs', 'piece', 'pieces', 'unit', 'units',
]);

const BLOCKED_URL_SUBSTRINGS = [
  'bing.com', 'bing.net', 'msn.com', 'microsoft.com', 'gstatic.com/images?q=tbn',
  'doubleclick', 'googlesyndication', 'adservice', 'analytics',
  'favicon', 'sprite', 'placeholder', 'no-image', 'noimage', 'default-product',
  'shutterstock', 'istockphoto', 'alamy', 'dreamstime', '123rf', 'gettyimages',
  'depositphotos', 'vecteezy', 'freepik', 'pinterest.', 'facebook.com', 'fbcdn.net',
  'instagram.com', 'twitter.com', 'x.com', 'youtube.com', 'tiktok.com',
  'captcha', 'cloudflare', 'challenge', '.svg', 'data:image/',
];

const PREFERRED_INDIAN_RETAIL_DOMAINS = [
  'bigbasket.com', 'bbassets.com', 'jiomart.com', 'blinkit.com', 'grofers.com',
  'zeptonow.com', 'dmart.in', 'amazon.in', 'media-amazon.com', 'flipkart.com',
  'rukminim', 'nykaa.com', '1mg.com', 'apollopharmacy.in', 'pharmeasy.in',
  'netmeds.com', 'swiggy.com', 'instamart', 'cloudinary.com',
];

function extractSignificantTokens(input?: string | null): string[] {
  if (!input) return [];
  const matches = input.toLowerCase().match(/[a-z0-9]+/g) || [];
  const seen = new Set<string>();
  for (const token of matches) {
    if (token.length >= 3 && !STOP_WORDS.has(token) && !/^\d+$/.test(token)) {
      seen.add(token);
    }
  }
  return Array.from(seen);
}

function isBlockedUrl(url: string): boolean {
  const lower = url.toLowerCase();
  if (!lower.startsWith('https://')) return true;
  return BLOCKED_URL_SUBSTRINGS.some((sub) => lower.includes(sub));
}

function scoreCandidate(
  imageUrl: string,
  title: string,
  queryTokens: string[],
  brandTokens: string[],
): number {
  if (!imageUrl || isBlockedUrl(imageUrl)) return 0;

  let decodedUrl = imageUrl;
  try {
    decodedUrl = decodeURIComponent(imageUrl);
  } catch {
    // Keep raw URL if malformed percent-encoding.
  }

  const haystack = `${title} ${decodedUrl}`.toLowerCase();
  let matchedTokens = 0;
  for (const token of queryTokens) {
    if (haystack.includes(token)) matchedTokens++;
  }

  const brandMatched =
    brandTokens.length === 0 || brandTokens.some((b) => haystack.includes(b));

  const requiredMatches = queryTokens.length <= 2 ? 1 : 2;
  if (matchedTokens < requiredMatches && !(brandMatched && matchedTokens >= 1)) {
    return 0;
  }

  let score = matchedTokens * 2;
  if (brandMatched && brandTokens.length > 0) score += 3;
  if (PREFERRED_INDIAN_RETAIL_DOMAINS.some((d) => imageUrl.toLowerCase().includes(d))) {
    score += 3;
  }
  return score;
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function buildStudioSearchQuery(
  productName: string,
  brand?: string | null,
  unitSize?: string | null,
): string {
  const parts: string[] = [];
  const cleanName = (productName || '').trim();
  const cleanBrand = (brand || '').trim();
  const cleanUnit = (unitSize || '').trim();

  if (
    cleanBrand &&
    cleanBrand.toLowerCase() !== 'generic' &&
    !cleanName.toLowerCase().includes(cleanBrand.toLowerCase())
  ) {
    parts.push(cleanBrand);
  }
  if (cleanName) parts.push(cleanName);
  if (
    cleanUnit &&
    cleanUnit.toLowerCase() !== '1 unit' &&
    !cleanName.toLowerCase().includes(cleanUnit.toLowerCase())
  ) {
    parts.push(cleanUnit);
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

async function runSingleBingImageQuery(
  query: string,
  brandHint: string | null | undefined,
  maxResults: number,
): Promise<string[]> {
  const queryTokens = extractSignificantTokens(query);
  if (queryTokens.length === 0) return [];
  const brandTokens = extractSignificantTokens(brandHint);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const searchUrl =
      `https://www.bing.com/images/search?q=${encodeURIComponent(`${query} product india`)}` +
      '&form=HDRSC2&mkt=en-IN&setlang=en';

    const res = await fetch(searchUrl, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-IN,en;q=0.9',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      },
    });

    if (!res.ok) return [];
    const html = await res.text();
    if (!html) return [];

    const lowerHtml = html.toLowerCase();
    if (lowerHtml.includes('are you a robot') || lowerHtml.includes('captcha')) {
      return [];
    }

    const candidates: Array<{ url: string; score: number }> = [];
    const cardRegex = /m="([^"]*&quot;murl&quot;:&quot;[^"]+&quot;[^"]*)"/gi;
    let match: RegExpExecArray | null;

    while ((match = cardRegex.exec(html)) !== null) {
      const decoded = decodeHtmlEntities(match[1]);
      try {
        const parsed = JSON.parse(decoded);
        const murl = typeof parsed?.murl === 'string' ? parsed.murl.trim() : '';
        const title = typeof parsed?.t === 'string' ? parsed.t.trim() : '';
        const score = scoreCandidate(murl, title, queryTokens, brandTokens);
        if (score >= 2) {
          candidates.push({ url: murl, score });
        }
      } catch {
        // Ignore malformed card JSON metadata.
      }
    }

    // Fallback extraction if Bing serves unescaped JSON snippets
    if (candidates.length === 0) {
      const rawUrlRegex = /"murl"\s*:\s*"(https?:\/\/[^"]+)"/gi;
      let rawMatch: RegExpExecArray | null;
      while ((rawMatch = rawUrlRegex.exec(html)) !== null) {
        const rawUrl = rawMatch[1].replace(/\\\//g, '/').trim();
        const score = scoreCandidate(rawUrl, '', queryTokens, brandTokens);
        if (score >= 2) {
          candidates.push({ url: rawUrl, score });
        }
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    const uniqueUrls: string[] = [];
    for (const item of candidates) {
      if (uniqueUrls.length >= maxResults) break;
      if (!uniqueUrls.includes(item.url)) {
        uniqueUrls.push(item.url);
      }
    }

    return uniqueUrls;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function searchBingProductImagesFromPhone(
  query: string,
  brandHint?: string | null,
  maxResults = 5,
): Promise<string[]> {
  const cleanQuery = (query || '').trim();
  if (!cleanQuery) return [];

  const firstPass = await runSingleBingImageQuery(cleanQuery, brandHint, maxResults);
  if (firstPass.length > 0) return firstPass;

  // Shorter query retry (brand + first 2 product tokens) when verbose flavor/weight text yields 0 cards
  const tokens = extractSignificantTokens(cleanQuery);
  if (tokens.length > 2) {
    const shortQuery = tokens.slice(0, 3).join(' ');
    return await runSingleBingImageQuery(shortQuery, brandHint, maxResults);
  }

  return [];
}
