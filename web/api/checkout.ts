import type { IncomingMessage, ServerResponse } from 'node:http';

const TIERS: Record<string, { name: string; priceId: string; amountCents: number; mode: 'payment' | 'subscription'; returnPath: string }> = {
  pro_advisor: {
    name: 'PeakMaxx Pro — AI Model Fit & Local LLM Advisor',
    priceId: 'price_1Un0eREg9evyAoHbkPqPAc5k',
    amountCents: 499,
    mode: 'payment',
    returnPath: '/ai-scan',
  },
  audit_fix_pack: {
    name: 'PeakMaxx Full Website Audit & Fix Pack',
    priceId: 'price_1Un0emEg9evyAoHbQlHBU7Ib',
    amountCents: 2900,
    mode: 'payment',
    returnPath: '/audit',
  },
  starter: {
    name: 'PeakMaxx Starter AEO Pack (llms.txt + JSON-LD)',
    priceId: 'price_1Un0etEg9evyAoHbU8EWMsUN',
    amountCents: 9900,
    mode: 'payment',
    returnPath: '/aeo-geo',
  },
  peak: {
    name: 'PeakMaxx Full Agentic AI Business Submission',
    priceId: 'price_1Un0f8Eg9evyAoHb1HnUGukS',
    amountCents: 29900,
    mode: 'payment',
    returnPath: '/aeo-geo',
  },
  monthly: {
    name: 'PeakMaxx Ongoing Monthly GEO & AI Citation Tracking',
    priceId: 'price_1Un0fGEg9evyAoHb6vO7AMz8',
    amountCents: 14900,
    mode: 'subscription',
    returnPath: '/aeo-geo',
  },
};

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(Buffer.from(c));
  let body: { tierId?: string; businessName?: string; domain?: string; email?: string } = {};
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
    return;
  }

  const tierKey = body.tierId || 'peak';
  const tier = TIERS[tierKey] || TIERS.peak;
  const domain = String(body.domain || '').trim();
  const businessName = String(body.businessName || '').trim();
  const email = String(body.email || '').trim();

  if (['starter', 'peak', 'monthly'].includes(tierKey) && (!businessName || !email)) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Business name and email are required.' }));
    return;
  }

  const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (!stripeKey) {
    res.statusCode = 200;
    res.end(
      JSON.stringify({
        configured: false,
        queued: true,
        message: `Submission queued for ${businessName || 'PeakMaxx'} (${domain || 'web'}). Add STRIPE_SECRET_KEY in Vercel env to enable live Stripe Checkout redirect.`,
      })
    );
    return;
  }

  const origin =
    (req.headers.origin as string) ||
    `https://${req.headers.host || 'peakmaxx.vercel.app'}`;

  const params = new URLSearchParams();
  params.set('mode', tier.mode);
  if (email) params.set('customer_email', email);
  params.set('success_url', `${origin}${tier.returnPath}?checkout=success&tier=${encodeURIComponent(tierKey)}&domain=${encodeURIComponent(domain)}`);
  params.set('cancel_url', `${origin}${tier.returnPath}?checkout=canceled`);
  params.set('line_items[0][price]', tier.priceId);
  params.set('line_items[0][quantity]', '1');
  if (businessName) params.set('metadata[businessName]', businessName);
  if (domain) params.set('metadata[domain]', domain);
  params.set('metadata[tier]', tierKey);

  try {
    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });
    const session = (await stripeRes.json()) as { url?: string; error?: { message?: string } };
    if (!stripeRes.ok || !session.url) {
      res.statusCode = 502;
      res.end(JSON.stringify({ error: session.error?.message || 'Stripe Checkout session creation failed.' }));
      return;
    }
    res.statusCode = 200;
    res.end(JSON.stringify({ configured: true, url: session.url }));
  } catch (err) {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: (err as Error).message }));
  }
}
