# Peakdial — Design System & Implementation Handoff

> Prelaunch brand, macOS AppKit UI specification, iOS 26 Liquid Glass reference, and App Store asset guide for **Peakdial** (rebrand of `~/Projects/mac-speedometer`, currently *System Speedometer HUD*).

---

## 1. Brand Direction & Visual World

- **Product Name:** Peakdial
- **Category:** Utilities (Mac App Store — Free, macOS 13.0+)
- **Core Thesis:** A floating four-gauge strip sits unobtrusively beside the Dock. Select any dial to inspect CPU, RAM, Disk I/O & SSD, or Overall System Performance (1–100) without covering your workspace.
- **Visual World:** Blue-hour alpine twilight (`#091120` ground, deep sapphire shadows, warm alpenglow highlights), graphite-tinted translucent glass lifting cleanly off the desktop, white SF Pro typography with `tabular-nums`, machined instrument dials, and the four original status inks preserved verbatim from `SystemSpeedometer.swift`.

---

## 2. Color Tokens

### Four-Tier Status Inks (Exact Parity with `SpeedRating` in `SystemSpeedometer.swift`)

| Tier | Score Range | Web / Expo Hex | AppKit `NSColor` (`calibratedRed:green:blue:alpha:`) | Role |
|---|---|---|---|---|
| **Peak** | 85–100 | `#27E2A0` | `(0.16, 0.86, 0.56, 1.0)` | Full headroom; emerald arc & Peak badge |
| **Good** | 65–84 | `#FFDA34` | `(0.98, 0.82, 0.18, 1.0)` | Healthy everyday speed |
| **Busy** | 40–64 | `#FF993A` | `(0.98, 0.52, 0.16, 1.0)` | Elevated load / pressure |
| **Slow** | 0–39 | `#FF606B` | `(0.96, 0.27, 0.32, 1.0)` | Active bottleneck or critical SSD capacity (<8% free) |

### Glass & Surface Palette

| Token | Value | Usage |
|---|---|---|
| `ground.midnight` | `#091120` | Website ground, backdrop base, Reduce Transparency fallback (`#11223A`) |
| `surface.panel` | `rgba(10, 23, 43, 0.70)` | Expanded telemetry panel fill behind blur (`37px` blur, `1.27` saturate) |
| `surface.dock` | `rgba(18, 36, 66, 0.63)` | 4-gauge collapsed dock capsule |
| `border.specular` | `rgba(206, 223, 255, 0.52)` | 1px inner crisp glass bevel hairline |
| `border.topHighlight` | `rgba(245, 250, 255, 0.74)` | Subtle top-edge catchlight (`inset 0 1px 1px`) |
| `text.primary` | `#F8FAFF` | Headings, active telemetry values, dial labels |
| `text.muted` | `#D1DCED` | Secondary metric descriptions, sub-labels (≥ 4.5:1 on glass fill) |
| `dial.faceCenter` | `#384D6B` → `#101C30` → `#050E1D` | Recessed radial dial well gradient |

---

## 3. Typography & Tabular Numerals

- **Font Family:** Native Apple system typography (`SF Pro Display` / `SF Pro Text`, AppKit `NSFont.systemFont`, web `-apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif`).
- **Critical Rule for Live Telemetry:** Every numeric reading (`79 / 100`, `14%`, `21.7 GB`, `0.4 MB/s`, `185,744 swaps`) MUST use `font-variant-numeric: tabular-nums` (CSS), `fontVariant: ['tabular-nums']` (React Native), or `NSFont.monospacedDigitSystemFont(ofSize:weight:)` (AppKit) so live updates never shift horizontally.
- **Scale & Tracking:**
  - Marketing Display H1: Bold (`700`), `-0.028em` tracking, `0.99` line-height
  - Panel Primary Reading: Semibold (`650`), `-0.04em` tracking
  - Panel Title: Semibold (`650`), `-0.025em` tracking
  - Compact Dial Value: Semibold (`660`), centered at `60.8%` vertical offset inside dial face

---

## 4. Instrument Dial Geometry & Scoring Contract

### Dial Geometry (Shared Across Mac AppKit, Expo iOS, Web SVG, and Three.js 3D Dial)
- **Sweep Arc:** `-118°` (bottom-left) clockwise through `0°` (12 o'clock) to `+118°` (bottom-right), total sweep `236°`.
- **Graduations:** 17 radial ticks spaced at `14.75°` intervals (even indices major ticks, odd indices minor ticks).
- **Needle:** Tapered pure-white blade (`#FFFFFF`) pivoting around center `(50, 50)` with status-tinted metallic hub outer ring (`r = 4.8`) and dark graphite core (`r = 2.1`).
- **Active Selection Ring:** Crisp status-colored outer stroke (`0.61cqw`) with soft status tint (`40%` opacity); never a blurry zero-offset halo.

### Scoring Formula (Exact Parity with `SystemSpeedometer.swift`)
- **Weights:** `40%` CPU headroom · `35%` RAM headroom · `15%` System load · `10%` SSD & I/O.
- **Subsystem Breakpoints:**
  - **CPU:** `<40%` Peak · `<65%` Good · `<85%` Busy · `≥85%` Slow
  - **RAM:** `<55%` Peak · `<75%` Good · `<88%` Busy · `≥88%` Slow
  - **Disk:** `freeRatio < 8% || io ≥ 300 MB/s` Slow · `freeRatio < 15% || io ≥ 150 MB/s` Busy · `io ≥ 50 MB/s` Good · else Peak
  - **Overall Score (1–100):** `≥85` Peak · `≥65` Good · `≥40` Busy · `<40` Slow

---

## 5. Mac AppKit Implementation Guide (`~/Projects/mac-speedometer`)

To apply the Peakdial visual identity to `Sources/SystemSpeedometer.swift`:
1. **Glass Panel Surface (`HUDPanel` / `SpeedometerView`):**
   - On macOS 26+, opt into `NSGlassEffectView` (`.regular` style, dark tint `#0A172B` at `0.55–0.70` alpha).
   - On macOS 13–15, layer `NSVisualEffectView` (`material = .hudWindow`, `blendingMode = .behindWindow`, `state = .active`) with a subtle `#0A172B` `0.62` alpha tint and a `1pt` inner specular rim (`#CEDFFF` at `0.42` alpha) plus top-edge highlight (`#F5FAFF` at `0.55` alpha).
   - Respect `NSWorkspace.shared.accessibilityDisplayShouldReduceTransparency` by falling back to opaque `#11223A`.
2. **Dial Well & Rim (`SpeedometerView`):**
   - Update dial face radial gradient from `#384D6B` (center-top) → `#101C30` → `#050E1D` (edge) and add the silver-blue rim gradient (`#D0E4FF` → `#6783A5` → `#0D1B2D` → `#8AAACB`).
3. **Typography & Sparkline:**
   - Add a 32-sample history sparkline beside the primary reading (replacing the redundant stacked text subhead) using smooth Bezier interpolation and a vertical `35% → 0%` status-ink fill gradient.
4. **App Icon & Metadata:**
   - Replace app icon asset catalog with `outputs/Brand/Peakdial-Icon-1024.png` (opaque 1024×1024 master, zero alpha channel).
   - Update bundle display name and App Store Connect listing to **Peakdial** using the 5 Retina `2880×1800` screenshots in `outputs/Mac-Store/`.

---

## 6. Motion & Accessibility Contract

- **Primary Easing:** `cubic-bezier(0.23, 1, 0.32, 1)` (exponential ease-out) across Web CSS, Three.js damping, and Reanimated 4 (`cubicBezier(0.23, 1, 0.32, 1)`).
- **Press Feedback:** `scale(0.97)` in `120ms`; minimum `44×44pt` hit target (`hitSlop` / pseudo-element hit expansion when visual controls are compact).
- **Tab / Gauge Switching:** Instant state switch without lateral sliding (`animation: 'none'` on tabs); needle sweeps smoothly (`420ms`) to the new reading.
- **Web 3D Scroll Dial:** Three.js PBR performance instrument (`src/Dial3D.tsx`) continuously scrubbed via scroll through Peak (100) → Good (79) → Busy (45) → Slow (21), with `IntersectionObserver` pausing offscreen rendering and an SVG fallback if WebGL is unavailable.
- **Reduced Motion (`prefers-reduced-motion: reduce` / iOS `useReducedMotion`):** Disables scroll runway hijacking, parallax, and glass tilt; keeps the 3D dial static and allows instant click-to-inspect across all four tiers with crisp color/text state updates.

---

## 7. Asset Provenance

| Deliverable | Dimensions | Source / Method | Notes |
|---|---|---|---|
| `outputs/Brand/Peakdial-Icon-1024.png` | `1024×1024` (RGB, no alpha) | AI-generated master (`work/peakdial-icon.png`) flattened for App Store Connect | Full-bleed square icon; macOS/iOS apply corner mask automatically |
| `outputs/Brand/Peakdial-Wallpaper-Alpine.png` | `1536×960` | AI-generated original alpine blue-hour photography (`work/peakdial-wallpaper.png`) | Used behind Mac UI references, Expo app, and Guide preview |
| `outputs/Brand/Peakdial-Wallpaper-Altitude.png` | `1536×960` | Extracted photographic alpine summit backdrop (`work/altitude.png`) | Used in Website Hero and Store mockups |
| `outputs/Brand/Brand-Sheet.png` | `2400×1500` (RGB) | Rendered from live Peakdial design tokens (`PrintStudio.tsx`) | Verified in Chromium + Sharp |
| `outputs/Mac-UI/01–07*.png` | `1600×1200` / `1600×720` / `2560×1120` | Rendered directly from Peakdial React `Instrument.tsx` + `model.ts` | Zero marketing copy; clean UI handoff for coding agent |
| `outputs/Mac-Store/01–05*.png` | `2880×1800` (RGB, no alpha) | Rendered at exact Apple Mac App Store 16:10 spec | Illustrative sample workloads (`model.ts`) |
| `outputs/Expo-UI/01–04*.png` | `1320×2868` (iPhone 17 Pro Max) | Captured directly from compiled Release build on iOS 26.3 Simulator (`GlassView` Liquid Glass) | Real `expo-glass-effect` refraction & `expo-symbols` |
| `outputs/iPhone-Concepts/01–04*.png` | `1320×2868` (RGB, no alpha) | Apple 6.9" iPhone App Store mockups framing real `Expo-UI` simulator captures | Illustrative companion concept |
| `outputs/Website/dist/` | Responsive Web | Built with Vite 7 + React 19 + TypeScript + Three.js (`work/peakdial/site`) | Prelaunch site with live demo + 3D scroll dial |
