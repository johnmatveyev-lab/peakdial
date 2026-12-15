import type { IncomingMessage, ServerResponse } from 'node:http';

const NIM_BASE = process.env.NVIDIA_NIM_BASE_URL || 'https://integrate.api.nvidia.com/v1';
const NIM_MODELS = process.env.NVIDIA_NIM_MODEL
  ? [process.env.NVIDIA_NIM_MODEL]
  : ['nvidia/nemotron-3.5-lightning-30b-a3b', 'nvidia/nemotron-3.5-bolt-e4b', 'qwen/qwen4-35b-a3b'];

function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'localhost' ||
    h.endsWith('.local') ||
    h.endsWith('.lan') ||
    /^127\./.test(h) ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    h === '::1' ||
    h === '0.0.0.0'
  );
}

function scoreToRating(score: number): 'Peak' | 'Good' | 'Busy' | 'Slow' {
  return score >= 85 ? 'Peak' : score >= 65 ? 'Good' : score >= 40 ? 'Busy' : 'Slow';
}

export default async function handler(req: IncomingMessage & { body?: unknown; query?: Record<string, string> }, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');

  let rawUrl = '';
  if (req.method === 'POST') {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(Buffer.from(c));
    try {
      const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      rawUrl = String(parsed.url || '').trim();
    } catch {
      rawUrl = '';
    }
  } else {
    const u = new URL(req.url || '/', 'https://peakdial.vercel.app');
    rawUrl = (u.searchParams.get('url') || '').trim();
  }

  if (!rawUrl) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Please enter a website URL to audit.' }));
    return;
  }
  if (!/^https?:\/\//i.test(rawUrl)) rawUrl = 'https://' + rawUrl;

  let target: URL;
  try {
    target = new URL(rawUrl);
  } catch {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Invalid URL format.' }));
    return;
  }

  if (isBlockedHost(target.hostname)) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Private or local network URLs cannot be audited.' }));
    return;
  }

  const t0 = Date.now();
  let status = 0;
  let finalUrl = target.toString();
  let html = '';
  let ttfbMs = 0;
  let totalMs = 0;
  let headers: Record<string, string> = {};

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    const r = await fetch(target.toString(), {
      redirect: 'follow',
      signal: ctrl.signal,
      headers: { 'User-Agent': 'PeakdialAuditBot/1.0 (+https://peakdial.vercel.app)' },
    });
    ttfbMs = Date.now() - t0;
    status = r.status;
    finalUrl = r.url;
    r.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
    html = (await r.text()).slice(0, 260_000);
    totalMs = Date.now() - t0;
    clearTimeout(timer);
  } catch (err) {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: `Could not reach ${target.hostname}: ${(err as Error).message}` }));
    return;
  }

  const sizeKB = Math.round((Buffer.byteLength(html, 'utf8') / 1024) * 10) / 10;
  const httpsOk = finalUrl.startsWith('https://');
  const compression = headers['content-encoding'] || 'none';
  const cacheControl = headers['cache-control'] || 'missing';
  const hasHsts = Boolean(headers['strict-transport-security']);
  const hasCsp = Boolean(headers['content-security-policy']);
  const hasNoSniff = Boolean(headers['x-content-type-options']);
  const hasFrameOpts = Boolean(headers['x-frame-options']) || /frame-ancestors/i.test(headers['content-security-policy'] || '');

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';
  const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
  const description = descMatch ? descMatch[1].trim() : '';
  const hasViewport = /<meta[^>]+name=["']viewport["']/i.test(html);
  const hasCanonical = /<link[^>]+rel=["']canonical["']/i.test(html);
  const hasOg = /property=["']og:title["']/i.test(html);
  const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
  const imgTags = html.match(/<img\b[^>]*>/gi) || [];
  const imgWithAlt = imgTags.filter((t) => /\balt=["'][^"']+["']/i.test(t)).length;
  const scriptCount = (html.match(/<script\b/gi) || []).length;

  // Category scores (deterministic baseline)
  let perfScore = 100;
  if (ttfbMs > 1200) perfScore -= 35;
  else if (ttfbMs > 600) perfScore -= 18;
  else if (ttfbMs > 300) perfScore -= 8;
  if (sizeKB > 180) perfScore -= 18;
  else if (sizeKB > 90) perfScore -= 8;
  if (compression === 'none') perfScore -= 12;
  if (cacheControl === 'missing') perfScore -= 10;
  if (scriptCount > 18) perfScore -= 12;
  perfScore = Math.max(15, Math.min(100, perfScore));

  let secScore = 25;
  if (httpsOk) secScore += 25;
  if (hasHsts) secScore += 15;
  if (hasCsp) secScore += 15;
  if (hasNoSniff) secScore += 10;
  if (hasFrameOpts) secScore += 10;

  let seoScore = 20;
  if (title.length >= 15 && title.length <= 70) seoScore += 22;
  else if (title.length > 0) seoScore += 12;
  if (description.length >= 60 && description.length <= 170) seoScore += 22;
  else if (description.length > 0) seoScore += 12;
  if (h1Count === 1) seoScore += 14;
  else if (h1Count > 1) seoScore += 7;
  if (hasCanonical) seoScore += 11;
  if (hasOg) seoScore += 11;

  let uxScore = 40;
  if (hasViewport) uxScore += 25;
  if (status >= 200 && status < 300) uxScore += 15;
  if (imgTags.length === 0 || imgWithAlt / imgTags.length >= 0.85) uxScore += 20;
  else uxScore += Math.round((imgWithAlt / Math.max(1, imgTags.length)) * 20);

  const overall = Math.round(perfScore * 0.35 + seoScore * 0.25 + secScore * 0.20 + uxScore * 0.20);

  const telemetry = {
    url: finalUrl,
    status,
    ttfbMs,
    totalMs,
    sizeKB,
    compression,
    cacheControl,
    httpsOk,
    hasHsts,
    hasCsp,
    hasNoSniff,
    hasFrameOpts,
    title: title.slice(0, 90) || '(Missing)',
    description: description.slice(0, 160) || '(Missing)',
    h1Count,
    hasViewport,
    hasCanonical,
    hasOg,
    imgCount: imgTags.length,
    imgWithAlt,
    scriptCount,
  };

  let aiSummary =
    overall >= 85
      ? `${target.hostname} delivers strong technical fundamentals with fast response timing and clean metadata.`
      : overall >= 65
      ? `${target.hostname} is solid overall, with targeted wins available in security headers, caching, and metadata.`
      : `${target.hostname} has clear high-impact opportunities to speed up TTFB, tighten security headers, and strengthen SEO signals.`;

  let findings: { title: string; impact: 'High' | 'Medium' | 'Low'; category: string; fix: string }[] = [];
  if (!hasCsp) findings.push({ title: 'Missing Content-Security-Policy header', impact: 'High', category: 'Security', fix: 'Add a strict CSP header in your hosting/edge config to prevent XSS and unauthorized third-party scripts.' });
  if (!hasHsts) findings.push({ title: 'HSTS header not enabled', impact: 'Medium', category: 'Security', fix: 'Set Strict-Transport-Security: max-age=31536000; includeSubDomains; preload.' });
  if (ttfbMs > 450) findings.push({ title: `Elevated TTFB (${ttfbMs} ms)`, impact: 'High', category: 'Performance', fix: 'Enable edge CDN caching (s-maxage + stale-while-revalidate) and reduce blocking server queries.' });
  if (!hasCanonical) findings.push({ title: 'Missing canonical link tag', impact: 'Medium', category: 'SEO', fix: `Add <link rel="canonical" href="${finalUrl}" /> inside <head> to consolidate link equity.` });
  if (!description) findings.push({ title: 'Missing meta description', impact: 'High', category: 'SEO', fix: 'Add a 130–155 character meta description targeting your core value proposition.' });
  if (scriptCount > 14) findings.push({ title: `Heavy script count (${scriptCount} tags)`, impact: 'Medium', category: 'Performance', fix: 'Defer non-critical scripts and code-split third-party analytics to reduce main-thread blocking.' });
  if (findings.length === 0) {
    findings.push({ title: 'Strong technical baseline', impact: 'Low', category: 'Performance', fix: 'Continue monitoring Core Web Vitals and automate Lighthouse checks on every deploy.' });
  }

  let nimPowered = false;
  const nimKey = (process.env.NVIDIA_NIM_API_KEY || process.env.NVIDIA_API_KEY || '').trim();
  if (nimKey) {
    for (const model of NIM_MODELS) {
      try {
        const nimCtrl = new AbortController();
        const nimTimer = setTimeout(() => nimCtrl.abort(), 8000);
        const nimRes = await fetch(`${NIM_BASE}/chat/completions`, {
          method: 'POST',
          signal: nimCtrl.signal,
          headers: {
            Authorization: `Bearer ${nimKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            temperature: 0.2,
            max_tokens: 750,
            messages: [
              {
                role: 'system',
                content:
                  'You are a senior web performance & conversion auditor. Reply with ONLY valid raw JSON (no markdown fences, no prose): {"summary":"1-2 sentence executive takeaway","findings":[{"title":"short issue","impact":"High|Medium|Low","category":"Performance|Security|SEO|UX","fix":"concrete 1-sentence fix"}]} with 4-5 prioritized findings based strictly on the provided scan telemetry.',
              },
              { role: 'user', content: JSON.stringify({ overall, perfScore, seoScore, secScore, uxScore, telemetry }) },
            ],
          }),
        });
        clearTimeout(nimTimer);
        if (nimRes.ok) {
          const nimData = (await nimRes.json()) as { choices?: { message?: { content?: string } }[] };
          const raw = nimData.choices?.[0]?.message?.content || '';
          const jsonMatch = raw.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            if (typeof parsed.summary === 'string' && parsed.summary.length > 10) aiSummary = parsed.summary;
            if (Array.isArray(parsed.findings) && parsed.findings.length > 0) findings = parsed.findings.slice(0, 6);
            nimPowered = true;
            break;
          } else {
            console.warn('[audit] NIM non-JSON content length:', model, raw.length);
          }
        } else {
          const errBody = await nimRes.text().catch(() => '');
          console.warn('[audit] NIM HTTP', model, nimRes.status, errBody.slice(0, 140));
        }
      } catch (e) {
        console.warn('[audit] NIM exception:', model, (e as Error).message);
      }
    }
  }

  res.statusCode = 200;
  res.end(
    JSON.stringify({
      overall,
      rating: scoreToRating(overall),
      categories: [
        { name: 'Performance', score: perfScore, rating: scoreToRating(perfScore) },
        { name: 'SEO & Discovery', score: seoScore, rating: scoreToRating(seoScore) },
        { name: 'Security', score: secScore, rating: scoreToRating(secScore) },
        { name: 'UX & Structure', score: uxScore, rating: scoreToRating(uxScore) },
      ],
      telemetry,
      summary: aiSummary,
      findings,
      nimPowered,
      estimatedCostUsd: nimPowered ? 0.004 : 0,
    })
  );
}
