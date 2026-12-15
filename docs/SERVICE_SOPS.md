# PeakMaxx — Paid Services Standard Operating Procedures (SOPs)

> **Scope:** Operational fulfillment playbooks for all 5 monetized PeakMaxx products sold via Stripe Checkout (`peakmaxx.app`) and Apple StoreKit 2.

---

## Service Matrix & SLAs

| SOP ID | Product Name | Price | Billing | Fulfillment Mode | Target SLA |
| :--- | :--- | :---: | :---: | :--- | :---: |
| **SOP-01** | PeakMaxx Pro — AI Model Fit & Local LLM Advisor | **$4.99** | One-time | Fully Automated (StoreKit 2 / Web Key) | **Instant (< 5s)** |
| **SOP-02** | PeakMaxx Full Website Audit & Fix Pack | **$29.00** | One-time | Semi-Automated (NIM Audit + Fix Pack) | **< 24 hours** |
| **SOP-03** | PeakMaxx Starter AEO Pack (`llms.txt` + JSON-LD) | **$99.00** | One-time | Done-For-You Asset Delivery | **< 48 hours** |
| **SOP-04** | PeakMaxx Full Agentic AI Business Submission | **$299.00** | One-time | White-Glove DFY Optimization & Indexing | **3–5 business days** |
| **SOP-05** | PeakMaxx Ongoing Monthly GEO & AI Citation Tracking | **$149.00** | Monthly | Recurring Monthly Audit & Optimization | **1st business day / mo** |

---

## SOP-01: PeakMaxx Pro — AI Model Fit & Local LLM Advisor ($4.99 One-Time)

### 1. Trigger & Verification
- **macOS / iOS / iPadOS:** Purchase completed via Apple StoreKit 2 (`com.johnmathews.peakdial.pro`). Entitlement unlocks locally via `Transaction.currentEntitlements` with zero account login required.
- **Web (`/ai-scan` & `/ai-usage`):** Purchase completed via Stripe Checkout (`mode: payment`, `tier: pro_advisor`). Stripe sends branded PeakMaxx receipt automatically.

### 2. Automated Fulfillment Flow
1. **In-App:** StoreKit 2 verifies the JWS receipt on-device and immediately unlocks:
   - Full local LLM compatibility matrix (quantization fit, tok/s estimates, Apple Silicon unified memory headroom).
   - Multi-provider AI quota router (Claude, ChatGPT, Grok, Gemini 5-hour & weekly cap alerts).
2. **Web:** Redirects to `https://peakmaxx.app/ai-scan?checkout=success` which activates Pro state in browser storage and displays the macOS/iOS download + Restore Purchases instructions.

### 3. QA & Support Checklist
- If a customer reports "Pro didn't unlock on Mac/iPhone":
  1. Have them tap **Restore Purchases** in PeakMaxx Settings (Apple ID syncs across Mac, iPhone, and iPad under the same iCloud account).
  2. For web-purchased Pro, verify payment in Stripe Dashboard (`Payments → Succeeded`) and confirm receipt email.
- **Refund Policy:** Apple App Store refunds are handled via `reportaproblem.apple.com`; Stripe web refunds are issued 1-click in Stripe within 14 days if requested.

---

## SOP-02: PeakMaxx Full Website Audit & Fix Pack ($29.00 One-Time)

### 1. Trigger & Intake Verification
- **Trigger:** Stripe Checkout payment succeeded for `PeakMaxx Full Website Audit & Fix Pack ($29)`.
- **Required Metadata (from Stripe session):** `businessName`, `domain`, `email`.
- **SLA:** Deliver completed Fix Pack within **24 hours** (target: under 2 hours).

### 2. Step-by-Step Fulfillment
1. **Run Baseline PeakMaxx + NVIDIA NIM Audit:**
   - Execute `POST https://peakmaxx.app/api/audit` with `{"url": "https://<domain>"}` and capture the JSON output (TTFB, payload size, compression, headers, metadata, NIM executive summary & findings).
2. **Deep Technical Verification:**
   - **Performance:** Inspect TTFB, image formats (WebP/AVIF), render-blocking scripts, and caching (`Cache-Control: public, max-age=..., s-maxage=...`).
   - **Security Headers:** Verify `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options` / `frame-ancestors`, and `Referrer-Policy`.
   - **SEO & Metadata:** Validate `<title>` (50–60 chars), `<meta name="description">` (135–155 chars), `<link rel="canonical">`, OpenGraph (`og:title`, `og:image`), single `<h1>`, and image `alt` coverage.
3. **Generate Copy-Paste Fix Pack:**
   - Produce ready-to-paste snippets tailored to their stack (Vercel `vercel.json`, Cloudflare `_headers`, Nginx, or Next.js `next.config`):
     - Production-safe HTTP security headers block.
     - Rewritten `<head>` SEO + OpenGraph block.
     - Prioritized Top 5 Quick Wins ranked by conversion & Core Web Vitals impact.
4. **QA Check:** Confirm every snippet is valid syntax, references their exact canonical domain, and avoids breaking third-party scripts (analytics, Stripe, fonts).

### 3. Client Delivery & Upsell
- Send via branded PeakMaxx email with PDF/Markdown report attached:
  - **Subject:** `Your PeakMaxx Website Audit & Fix Pack — <domain> (Score: <X>/100)`
  - Include: Before Score, Top 5 High-Impact Fixes, Copy-Paste Snippets, and a **natural upsell CTA** to **SOP-03 ($99 Starter AEO Pack)** or **SOP-04 ($299 Full Agentic AI Submission)** with their free `/aeo-geo` score preview.

---

## SOP-03: PeakMaxx Starter AEO Pack — `/llms.txt` + JSON-LD ($99.00 One-Time)

### 1. Trigger & Intake Verification
- **Trigger:** Stripe Checkout succeeded for `PeakMaxx Starter AEO Pack ($99)`.
- **Metadata:** `businessName`, `domain`, `email`.
- **SLA:** Deliver within **48 hours**.

### 2. Step-by-Step Fulfillment
1. **Run Baseline AEO/GEO Scan:**
   - Execute `POST https://peakmaxx.app/api/aeo-geo` for `https://<domain>` and record baseline scores across all 4 pillars (`AI Crawler Access`, `AEO Extractability`, `GEO Entity Authority`, `Schema & Manifests`) and all 5 AI bots (`GPTBot`, `OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`, `Google-Extended`).
2. **Crawl Core Site Pages (Top 5–10 URLs):**
   - Review homepage, pricing, about, docs/services, and contact pages to extract factual brand claims, pricing, locations, leadership, and FAQs.
3. **Author Production `/llms.txt` (and optional `/llms-full.txt`):**
   - Clean Markdown following the `llmstxt.org` specification:
     - `# Brand Name` + 1-sentence factual summary (`>` blockquote).
     - `## Core Offerings & Pricing` with canonical absolute URLs.
     - `## Key Facts & Entity Attribution` (founded date, headquarters/region, category, official social/press links).
     - `## Documentation & Support` links.
4. **Author Validated JSON-LD Schema Bundle (`schema.jsonld`):**
   - `Organization` (with `name`, `url`, `logo`, `sameAs`, `contactPoint`).
   - `FAQPage` (5–8 high-intent buyer questions with crisp 40–60 word direct answers).
   - `Product` or `SoftwareApplication` / `LocalBusiness` (matched to business type, with `offers` pricing).
   - Validate JSON-LD via Google Rich Results Test / Schema.org validator (0 errors).
5. **Author AI-Friendly `robots.txt` Patch:**
   - Explicitly allow `GPTBot`, `OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`, and `Google-Extended`, plus `Sitemap: https://<domain>/sitemap.xml`.

### 3. Client Delivery & Verification
- Deliver a clean ZIP / folder containing:
  1. `llms.txt` (drop into site root `/public/llms.txt`).
  2. `schema-snippet.html` (paste into `<head>`).
  3. `robots-patch.txt` (append to `/robots.txt`).
  4. 3-minute platform-specific install guide (Vercel / Next.js / WordPress / Webflow / Shopify).
- **Post-Install Bonus Check:** Invite the client to reply "Installed" so we re-run `/api/aeo-geo` and send their updated **Before vs. After AEO/GEO Scorecard** (and offer a `$99` credit toward upgrading to **SOP-04** within 14 days).

---

## SOP-04: PeakMaxx Full Agentic AI Business Submission ($299.00 One-Time)

### 1. Trigger & Intake Verification
- **Trigger:** Stripe Checkout succeeded for `PeakMaxx Full Agentic AI Business Submission ($299)`.
- **SLA:** Kickoff email within **4 business hours**; full completion within **3–5 business days**.

### 2. Step-by-Step Fulfillment
1. **Phase 1 — Full Starter AEO Pack (Day 1):**
   - Complete **all steps of SOP-03** (`/llms.txt`, `/llms-full.txt`, validated `Organization` + `FAQPage` + `Product/LocalBusiness` JSON-LD, AI-open `robots.txt`, XML sitemap check).
2. **Phase 2 — Multi-Engine Indexing & Search Submission (Days 2–3):**
   - **Bing Webmaster Tools & IndexNow** (primary search index feeding ChatGPT Search / `OAI-SearchBot` and Copilot): submit canonical sitemap & trigger IndexNow ping for all core URLs.
   - **Google Search Console** (feeds Google AI Overviews & Gemini): verify sitemap & request indexing for key commercial pages.
   - **Perplexity & OpenAI Discovery Signals:** verify `PerplexityBot`, `OAI-SearchBot`, and `GPTBot` receive HTTP `200` (no Cloudflare WAF/bot-fight challenge blocking them) and verify `/.well-known/ai-plugin.json` / structured OpenAPI or brand manifest if applicable.
3. **Phase 3 — Entity Authority & Knowledge Graph Citations (Days 3–4):**
   - Audit and align NAP (Name, Address/Region, Domain, Category, Tagline) consistency across high-authority entity anchors that LLMs weight heavily:
     - Google Business Profile / Apple Business Connect (if local/physical)
     - Crunchbase, Product Hunt, G2 / Capterra (if SaaS/tech)
     - GitHub Organization / LinkedIn Company / Wikidata eligibility review
     - Niche industry directories & press/citation profiles (minimum 10–15 verified high-signal submissions logged with live URLs).
4. **Phase 4 — Live LLM Citation Benchmark (Day 5):**
   - Run 5 buyer-intent prompts across **ChatGPT, Claude, Perplexity, and Gemini** (e.g., *"Best [category] for [use case]"*, *"What is [Brand] and how much does it cost?"*) and capture baseline visibility + citation accuracy screenshots.

### 3. Client Delivery & Recurring Upsell
- Deliver the **PeakMaxx Agentic AI Launch Dossier**:
  1. Before & After PeakMaxx AEO/GEO Scorecards.
  2. All technical assets (`llms.txt`, JSON-LD, `robots.txt`) + installation confirmation.
  3. **Submission Proof Ledger** (table of every search engine, crawler check, and directory/entity profile submitted with live links & timestamps).
  4. 4-LLM Citation Benchmark screenshots.
  5. Offer seamless enrollment into **SOP-05 ($149/mo Ongoing Monthly GEO Tracking)** to maintain rankings and track month-over-month AI share-of-voice.

---

## SOP-05: PeakMaxx Ongoing Monthly GEO & AI Citation Tracking ($149.00/Month)

### 1. Trigger & Cadence
- **Trigger:** Active Stripe Subscription (`mode: subscription`, `$149/mo`).
- **Cadence:** Recurring monthly cycle executed on the **1st business day of each billing month**.

### 2. Monthly Operational Checklist
1. **Automated Technical & Crawler Health Check:**
   - Re-run `/api/audit` and `/api/aeo-geo` for client domain.
   - Confirm `/llms.txt`, `/sitemap.xml`, JSON-LD schemas, and all 5 AI bots remain `Allowed` (HTTP `200`) with zero regressions after client site deploys.
2. **4-LLM Share-of-Voice & Citation Audit:**
   - Run the client's tracked set of **10 buyer-intent prompts** across **ChatGPT, Claude, Perplexity, and Gemini**.
   - Score: (a) Brand Mention Rate (%), (b) Direct Link Citation Rate (%), (c) Sentiment & Factual Accuracy (pricing/features accurate vs. hallucinated), and (d) Top 3 Competitors cited.
3. **Monthly GEO Optimization Actions (Included):**
   - Refresh `/llms.txt` and `FAQPage` JSON-LD with newly launched pages, pricing updates, or new buyer questions.
   - Publish 2–3 new authoritative entity citations / directory updates or provide 2 AEO-formatted Q&A content briefs targeting prompts where competitors outrank the client.
   - Trigger fresh IndexNow + sitemap pings for updated URLs.
4. **Monthly Executive Report Delivery:**
   - Send concise 1-page **PeakMaxx Monthly AI Visibility Scorecard** showing:
     - MoM AEO/GEO Score trend (`Peak / Good / Busy / Slow`).
     - MoM LLM Share-of-Voice chart across ChatGPT, Claude, Perplexity, Gemini.
     - Actions completed this month + Top 3 priorities for next month.

### 3. Billing, Cancellation & Retention
- **Self-Serve Management:** Customers manage cards, invoices, and cancellations anytime via the branded **PeakMaxx Stripe Customer Portal**.
- **Churn Prevention:** If a subscription cancels, send an automated final handover export of their latest `/llms.txt`, JSON-LD, and citation history with zero lock-in.

---

## Standard Escalation & Refund Rules (All Tiers)
- **Payment Disputes / Failed Charges:** Stripe Smart Retries handle recurring failures automatically; pause SOP-05 monthly work if invoice is >7 days past due.
- **Technical Access Blockers:** If a client cannot edit their root `/llms.txt` or `<head>` (e.g., locked CMS), deliver alternative copy-paste embeds (page-level FAQ blocks + Google Tag Manager JSON-LD) so fulfillment never stalls.
- **Quality Guarantee:** Every deliverable must pass a live PeakMaxx `/api/audit` or `/api/aeo-geo` verification before client handoff.
