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

async function safeText(url: string, timeoutMs = 5500): Promise<{ ok: boolean; status: number; text: string }> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const r = await fetch(url, {
      redirect: 'follow',
      signal: ctrl.signal,
      headers: { 'User-Agent': 'PeakdialAEOBot/1.0 (+https://peakdial.vercel.app)' },
    });
    const text = r.ok ? (await r.text()).slice(0, 180_000) : '';
    clearTimeout(timer);
    return { ok: r.ok, status: r.status, text };
  } catch {
    return { ok: false, status: 0, text: '' };
  }
}

function checkBotAllowed(robotsTxt: string, bot: string): 'Allowed' | 'Blocked' | 'Implicit' {
  if (!robotsTxt) return 'Implicit';
  const lines = robotsTxt.split(/\r?\n/).map((l) => l.trim());
  let inBot = false;
  let explicitBlock = false;
  let explicitAllow = false;
  for (const line of lines) {
    if (/^user-agent:/i.test(line)) {
      const agent = line.split(':')[1]?.trim().toLowerCase() || '';
      inBot = agent === bot.toLowerCase();
    } else if (inBot) {
      if (/^disallow:\s*\/\s*$/i.test(line)) explicitBlock = true;
      if (/^allow:\s*\//i.test(line)) explicitAllow = true;
    }
  }
  if (explicitBlock) return 'Blocked';
  if (explicitAllow) return 'Allowed';
  return 'Implicit';
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');

  let rawUrl = '';
  if (req.method === 'POST') {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(Buffer.from(c));
    try {
      rawUrl = String(JSON.parse(Buffer.concat(chunks).toString('utf8')).url || '').trim();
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

  const origin = target.origin;
  const [home, robots, llms, sitemap, plugin] = await Promise.all([
    safeText(target.toString(), 8000),
    safeText(`${origin}/robots.txt`),
    safeText(`${origin}/llms.txt`),
    safeText(`${origin}/sitemap.xml`),
    safeText(`${origin}/.well-known/ai-plugin.json`),
  ]);

  if (!home.ok) {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: `Could not fetch ${target.hostname} (HTTP ${home.status || 'timeout'}).` }));
    return;
  }

  const html = home.text;
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || target.hostname).replace(/\s+/g, ' ').trim();
  const desc = (
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i)?.[1] ||
    ''
  ).trim();

  const bots = [
    { name: 'GPTBot (ChatGPT)', id: 'GPTBot', status: checkBotAllowed(robots.text, 'GPTBot') },
    { name: 'OAI-SearchBot', id: 'OAI-SearchBot', status: checkBotAllowed(robots.text, 'OAI-SearchBot') },
    { name: 'ClaudeBot (Anthropic)', id: 'ClaudeBot', status: checkBotAllowed(robots.text, 'ClaudeBot') },
    { name: 'PerplexityBot', id: 'PerplexityBot', status: checkBotAllowed(robots.text, 'PerplexityBot') },
    { name: 'Google-Extended (Gemini)', id: 'Google-Extended', status: checkBotAllowed(robots.text, 'Google-Extended') },
  ];
  const blockedBots = bots.filter((b) => b.status === 'Blocked').length;

  const jsonLdMatches = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];
  const jsonLdJoined = jsonLdMatches.join('\n');
  const schemasFound = ['Organization', 'FAQPage', 'Product', 'SoftwareApplication', 'Article', 'Person', 'HowTo'].filter((s) =>
    new RegExp(`"${s}"`, 'i').test(jsonLdJoined)
  );

  const plainText = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const wordCount = plainText.trim().split(/\s+/).filter(Boolean).length;
  const hasTables = /<table\b/i.test(html);
  const questionHeadings = (html.match(/<h[23][^>]*>[^<]*\?[^<]*<\/h[23]>/gi) || []).length;
  const hasLlmsTxt = llms.ok && llms.text.length > 40;
  const hasSitemap = sitemap.ok && /<urlset|<sitemapindex/i.test(sitemap.text);
  const hasAiPlugin = plugin.ok && plugin.text.includes('{');

  // 4-pillar AEO + GEO scoring
  let crawlerScore = 85 - blockedBots * 16 + (hasSitemap ? 10 : -10) + (hasLlmsTxt ? 15 : -15);
  crawlerScore = Math.max(12, Math.min(100, crawlerScore));

  let schemaScore = 22 + Math.min(55, schemasFound.length * 18) + (hasAiPlugin ? 15 : 0) + (desc ? 8 : 0);
  schemaScore = Math.max(15, Math.min(100, schemaScore));

  let aeoScore = 30 + (wordCount > 250 ? 22 : 8) + Math.min(20, questionHeadings * 7) + (hasTables ? 14 : 0) + (hasLlmsTxt ? 14 : 0);
  aeoScore = Math.max(15, Math.min(100, aeoScore));

  let geoScore = 28 + (desc.length >= 60 ? 18 : 6) + (schemasFound.includes('Organization') ? 22 : 0) + (hasSitemap ? 14 : 0) + (blockedBots === 0 ? 18 : 4);
  geoScore = Math.max(15, Math.min(100, geoScore));

  const overall = Math.round(crawlerScore * 0.30 + aeoScore * 0.25 + geoScore * 0.25 + schemaScore * 0.20);

  const generatedLlmsTxt = `# ${title}\n\n> ${desc || `Official website for ${target.hostname}.`}\n\n## Core Pages\n- [Home](${origin}/): Primary overview and key offerings\n- [Sitemap](${origin}/sitemap.xml): Canonical index of public pages\n\n## Citation & Attribution\n- Brand: ${title}\n- Canonical Domain: ${origin}\n- AI Crawlers: Permitted for answer citation and synthesis\n`;

  let summary =
    overall >= 85
      ? `${target.hostname} is well-structured for AI answer engines with clean crawler access and entity signals.`
      : `${target.hostname} is currently missing key AEO/GEO signals (${!hasLlmsTxt ? '/llms.txt, ' : ''}${schemasFound.length === 0 ? 'JSON-LD schema, ' : ''}direct entity citations) that lift visibility across ChatGPT, Claude, Perplexity, and Gemini.`;

  let actions: { title: string; engine: string; impact: 'High' | 'Medium'; detail: string }[] = [];
  if (!hasLlmsTxt) actions.push({ title: 'Publish root /llms.txt manifest', engine: 'All AI Engines', impact: 'High', detail: 'Give LLMs a curated markdown map of your core pages, pricing, and brand facts at /llms.txt.' });
  if (schemasFound.length === 0) actions.push({ title: 'Add Organization & FAQPage JSON-LD', engine: 'ChatGPT · Gemini', impact: 'High', detail: 'Embed structured JSON-LD entity and FAQ schema so answer engines verify your brand as a primary source.' });
  if (blockedBots > 0) actions.push({ title: `Unblock ${blockedBots} AI crawler(s) in robots.txt`, engine: 'Crawler Access', impact: 'High', detail: 'Explicitly allow GPTBot, OAI-SearchBot, ClaudeBot, and PerplexityBot in /robots.txt.' });
  if (!hasSitemap) actions.push({ title: 'Publish clean XML sitemap', engine: 'Perplexity · OpenAI', impact: 'Medium', detail: 'Expose /sitemap.xml with canonical URLs so agentic crawlers index fresh pages rapidly.' });
  if (questionHeadings < 2) actions.push({ title: 'Add direct Q&A answer blocks (H2/H3)', engine: 'AEO Extractability', impact: 'Medium', detail: 'Lead key sections with explicit buyer questions and concise 40–60 word answers.' });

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
          headers: { Authorization: `Bearer ${nimKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            temperature: 0.2,
            max_tokens: 750,
            messages: [
              {
                role: 'system',
                content:
                  'You are an AEO (Answer Engine Optimization) and GEO (Generative Engine Optimization — AI search visibility, NEVER geography) specialist. Reply with ONLY valid raw JSON (no markdown fences, no prose): {"summary":"1-2 sentence executive verdict","actions":[{"title":"short fix","engine":"ChatGPT|Claude|Perplexity|Gemini|All AI Engines","impact":"High|Medium","detail":"1-sentence concrete action"}]} with 4-5 actions grounded in the scan data.',
              },
              {
                role: 'user',
                content: JSON.stringify({ domain: target.hostname, overall, crawlerScore, aeoScore, geoScore, schemaScore, hasLlmsTxt, hasSitemap, hasAiPlugin, schemasFound, bots, wordCount, questionHeadings }),
              },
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
            if (typeof parsed.summary === 'string' && parsed.summary.length > 10) summary = parsed.summary;
            if (Array.isArray(parsed.actions) && parsed.actions.length > 0) actions = parsed.actions.slice(0, 5);
            nimPowered = true;
            break;
          }
        }
      } catch {
        // Try next live NIM model
      }
    }
  }

  res.statusCode = 200;
  res.end(
    JSON.stringify({
      url: target.toString(),
      domain: target.hostname,
      overall,
      rating: scoreToRating(overall),
      pillars: [
        { name: 'AI Crawler Access', score: crawlerScore, rating: scoreToRating(crawlerScore) },
        { name: 'AEO Extractability', score: aeoScore, rating: scoreToRating(aeoScore) },
        { name: 'GEO Entity Authority', score: geoScore, rating: scoreToRating(geoScore) },
        { name: 'Schema & Manifests', score: schemaScore, rating: scoreToRating(schemaScore) },
      ],
      bots,
      signals: { hasLlmsTxt, hasSitemap, hasAiPlugin, schemasFound, wordCount, questionHeadings, hasTables },
      summary,
      actions,
      generatedLlmsTxt,
      nimPowered,
    })
  );
}
