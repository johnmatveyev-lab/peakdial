# PeakMaxx — Complete Production Launch & Social Media Kit

> **Date:** December 18, 2026
> **App ID:** `6847651029` (`com.johnmathews.peakdial`)
> **Production Web (Live):** https://peakmaxx.vercel.app (also `peakdial.vercel.app`; custom domain `peakmaxx.app` awaiting DNS)
> **Direct macOS `.dmg` (Live):** https://peakmaxx.vercel.app/downloads/PeakMaxx-macOS.dmg
> **GitHub Release Mirror:** https://github.com/johnmatveyev-lab/peakdial/releases/tag/v1.0.0

---

## 1. Exact Status & Only Remaining Launch Actions

| Channel | Current Live State | What's Left to Go 100% Live |
| :--- | :--- | :--- |
| **Website & All 8 Routes** | **LIVE** (`HTTP 200` on `/`, `/ai-scan`, `/audit`, `/aeo-geo`, `/ai-usage`, `/privacy`, `/terms`, `/support`) | Point `peakmaxx.app` DNS at your registrar (`A @ 216.150.1.1`, `A @ 216.150.16.1`, `CNAME www 6bd1006932d47dd9.vercel-dns-016.com.` or nameservers `ns1.vercel-dns.com` / `ns2.vercel-dns.com`) |
| **Direct macOS Installer** | **LIVE** (`3.4 MB` universal `arm64 + x86_64`, Vercel CDN + GitHub Releases `v1.0.0`) | Ready — every **Download Free** button already serves it |
| **Stripe Live Payments** | **LIVE** (5/5 products, `cs_live_...`, branded `#0B1324` / `#22D3EE` + icon across all surfaces) | Ready to accept real payments today |
| **NVIDIA NIM Live AI Audits** | **LIVE** (`nvidia/nemotron-3.5-lightning-30b-a3b`) | Ready |
| **App Store Connect — iOS `1.0` (Build 3)** | `PREPARE_FOR_SUBMISSION` (`0 errors, 0 warnings, 0 blocking`) | Confirm App Privacy is published (`appstoreconnect.apple.com/apps/6847651029/appPrivacy`) → click **Add for Review** → **Submit** |
| **App Store Connect — macOS `1.0` (Build 2)** | `PREPARE_FOR_SUBMISSION` (`0 errors, 0 warnings, 0 blocking`) | Same — confirm App Privacy → click **Add for Review** → **Submit** |
| **Social & Promo Assets** | **GENERATED** (16:9 + 9:16 promo videos, 16:9 launch banner, 9:16 Reel/TikTok cover, copy kit below) | Upload & post using the ready-to-paste copy below |

---

## 2. Promotional Media Assets Generated

All files are saved in the repo under `marketing/` (and rendered in HD):
- `marketing/PeakMaxx-Promo-16x9.mp4` — **1920×1080 widescreen launch trailer** (YouTube, X/Twitter, LinkedIn, Product Hunt)
- `marketing/PeakMaxx-Promo-9x16.mp4` — **1080×1920 vertical promo video** (Instagram Reels, TikTok, YouTube Shorts)
- `marketing/PeakMaxx-Banner-16x9.jpg` — **16:9 launch thumbnail & banner** (X, Product Hunt gallery, LinkedIn)
- `marketing/PeakMaxx-Reel-Cover-9x16.jpg` — **9:16 vertical Reel / TikTok cover poster**

---

## 3. Ready-to-Post Social Media Copy

### X / Twitter Launch Thread

**Tweet 1 (attach `PeakMaxx-Promo-16x9.mp4`):**
> I built **PeakMaxx** — a free, native Liquid Glass system speedometer for Mac, iPhone & iPad that also scans which local AI models your hardware can actually run.
>
> Zero bloat. Zero telemetry. Zero cloud accounts.
>
> Free Mac download + live web tools 👇
> https://peakmaxx.app *(or https://peakmaxx.vercel.app until DNS finishes)*

**Tweet 2:**
> What's inside PeakMaxx (100% free core):
> ⚡ Live CPU, RAM, Disk & overall System Score (`Peak / Good / Busy / Slow`)
> 🧊 Ultra-minimal Dock-sized gauges with slide-up diagnostics
> 📱 Native iPhone & iPadOS 13" companion apps
> 🧠 Local LLM hardware fit scanner (`/ai-scan`)

**Tweet 3:**
> Built for founders & AI builders too:
> 🔍 Free URL Performance & SEO Audit (`/audit`, powered by NVIDIA NIM)
> 🤖 Free AEO & GEO Audit (`/aeo-geo` — see how ChatGPT, Claude, Perplexity & Gemini read your site + free `/llms.txt`)
> 📊 Multi-AI Usage Tracker (`/ai-usage` — Claude, ChatGPT, Grok & Gemini 5h/weekly limits)

**Tweet 4:**
> Download PeakMaxx for macOS (Apple Silicon M1–M4 + Intel, 3.4 MB universal `.dmg`):
> https://peakmaxx.vercel.app/downloads/PeakMaxx-macOS.dmg
>
> Would love your honest feedback on the gauges & AI readiness score!

---

### Product Hunt Launch Listing

- **Name:** `PeakMaxx`
- **Tagline (≤60 chars):** `Liquid Glass Mac speedometer + AI readiness & AEO suite`
- **First Maker Comment:**
  > Hey Product Hunt! I built PeakMaxx because every system monitor I tried was either buried in cluttered menus or draining battery just to tell me why my Mac felt slow.
  >
  > PeakMaxx gives you four minimal Liquid Glass dials (CPU, RAM, Disk, and overall Score) right on your desktop, iPhone, and iPad — plus a free suite of AI tools built directly on top:
  > - **AI Model Fit Scanner** (`/ai-scan`) — instant local LLM compatibility for Apple Silicon
  > - **Website Speed & SEO Audit** (`/audit`) — live NVIDIA NIM diagnostic report
  > - **AEO & GEO Audit** (`/aeo-geo`) — checks GPTBot, ClaudeBot, PerplexityBot & generates your `/llms.txt`
  > - **AI Usage Tracker** (`/ai-usage`) — track Claude, ChatGPT, Grok & Gemini limits in one dial
  >
  > Core gauges and web scans are 100% free. Direct 3.4 MB universal Mac `.dmg` is live now (and Mac/iOS/iPadOS App Store builds are heading into review!). Drop your URL or Mac spec below — happy to roast scores in the comments!

---

### LinkedIn Post (attach `PeakMaxx-Promo-16x9.mp4` or `PeakMaxx-Banner-16x9.jpg`)

> Most Mac users only notice RAM pressure or SSD bottlenecks *after* a video export or local AI model stalls.
>
> Today I'm launching **PeakMaxx** — a lightweight (3.4 MB) native Liquid Glass telemetry suite for macOS, iPhone, and iPad, paired with free web scanners for modern AI teams:
>
> • **Native Speedometers:** Live CPU, Memory, Disk I/O, and a single 0–100 System Score (`Slow → Busy → Good → Peak`)
> • **Local AI Fit Scanner:** See which LLMs (Llama, Qwen Coder, DeepSeek-R1, Gemma) actually fit your unified memory without swap stalls
> • **Free Website & AEO/GEO Audits:** Instant technical audit powered by NVIDIA NIM plus AI crawler checks for ChatGPT, Claude, Perplexity, and Gemini
> • **AI Usage Telemetry:** Track 5-hour & weekly subscription limits across all 4 major AI providers with local-only cookies
>
> Grab the free universal macOS download (Apple Silicon + Intel) or run a free scan right now:
> https://peakmaxx.vercel.app
>
> #macOS #AppleSilicon #AI #BuildInPublic #SEO #AEO #GEO #Productivity

---

### Instagram Reels / TikTok / YouTube Shorts (attach `PeakMaxx-Promo-9x16.mp4`, cover `PeakMaxx-Reel-Cover-9x16.jpg`)

**On-screen hook:** *"Is your Mac actually running at PEAK?"*
**Caption:**
> Stop guessing why your Mac slows down — and stop running the wrong local AI models.
>
> Meet **PeakMaxx**: a tiny, ultra-clean Liquid Glass speedometer for Mac, iPhone & iPad with a 0–100 Peak Score, plus free AI model fit & website AEO/GEO scanners.
>
> Link in bio to download free (3.4 MB universal Mac installer) ⚡
>
> #macbook #applesilicon #macapps #techsetup #ai #localllm #productivity #indiehacker #swiftui

---

### YouTube Description (attach `PeakMaxx-Promo-16x9.mp4`, thumbnail `PeakMaxx-Banner-16x9.jpg`)

- **Title:** `PeakMaxx — The Liquid Glass Mac Speedometer & AI Readiness Suite (Free)`
- **Description:**
  > PeakMaxx monitors CPU, RAM, Disk I/O, thermal health, and your overall 0–100 System Performance Score across macOS, iPhone, and iPad — plus free web tools for local LLM hardware fit, NVIDIA NIM website audits, and AEO/GEO AI search visibility.
  >
  > Download Free (macOS Universal .dmg): https://peakmaxx.vercel.app/downloads/PeakMaxx-macOS.dmg
  > AI Model Scanner: https://peakmaxx.vercel.app/ai-scan
  > Free Website Audit: https://peakmaxx.vercel.app/audit
  > Free AEO & GEO Audit: https://peakmaxx.vercel.app/aeo-geo
  > AI Usage Tracker: https://peakmaxx.vercel.app/ai-usage

---

## 4. App Store Connect Review Notes (Copy-Paste Ready)

- **Support URL:** `https://peakmaxx.vercel.app/support` *(update to `https://peakmaxx.app/support` once DNS is live)*
- **Privacy Policy URL:** `https://peakmaxx.vercel.app/privacy`
- **Marketing URL:** `https://peakmaxx.vercel.app`
- **Notes for App Review:**
  > PeakMaxx is 100% free with zero account login required. All system metrics are read locally on-device with zero telemetry or personal data collection. macOS build is fully App Sandbox compliant (`L85AF3V872.com.johnmathews.peakdial`).
