import type { IncomingMessage, ServerResponse } from 'node:http';

const TIERS: Record<string, { name: string; amountCents: number; mode: 'payment' | 'subscription' }> = {
  starter: {
    name: 'Peakmaxx Starter AEO Pack (llms.txt + JSON-LD)',
    amountCents: 9900,
    mode: 'payment',
  },
  peak: {
    name: 'Peakmaxx Full Agentic AI Business Submission',
    amountCents: 29900,
    mode: 'payment',
  },
  monthly: {
    name: 'Peakmaxx Ongoing Monthly GEO & AI Citation Tracking',
    amountCents: 14900,
    mode: 'subscription',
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

  const tier = TIERS[body.tierId || 'peak'] || TIERS.peak;
  const domain = String(body.domain || '').trim();
  const businessName = String(body.businessName || '').trim();
  const email = String(body.email || '').trim();

  if (!businessName || !email) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Business name and email are required.' }));
    return;
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    res.statusCode = 200;
    res.end(
      JSON.stringify({
        configured: false,
        queued: true,
        message: `Submission queued for ${businessName} (${domain}). Add STRIPE_SECRET_KEY in Vercel env to enable live Stripe Checkout redirect.`,
      })
    );
    return;
  }

  const origin =
    (req.headers.origin as string) ||
    `https://${req.headers.host || 'peakdial.vercel.app'}`;

  const params = new URLSearchParams();
  params.set('mode', tier.mode);
  params.set('customer_email', email);
  params.set('success_url', `${origin}/aeo-geo?checkout=success&domain=${encodeURIComponent(domain)}`);
  params.set('cancel_url', `${origin}/aeo-geo?checkout=canceled#submit-ai`);
  params.set('line_items[0][quantity]', '1');
  params.set('line_items[0][price_data][currency]', 'usd');
  params.set('line_items[0][price_data][unit_amount]', String(tier.amountCents));
  params.set('line_items[0][price_data][product_data][name]', tier.name);
  params.set(
    'line_items[0][price_data][product_data][description]',
    `Business: ${businessName} · Domain: ${domain}`
  );
  if (tier.mode === 'subscription') {
    params.set('line_items[0][price_data][recurring][interval]', 'month');
  }
  params.set('metadata[businessName]', businessName);
  params.set('metadata[domain]', domain);
  params.set('metadata[tier]', body.tierId || 'peak');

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
