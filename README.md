# Peakdial

Performance monitor for macOS and iOS featuring four analog gauges — **CPU**, **RAM**, **Disk**, and **Score** — mapped onto a unified four-tier scale (**Peak**, **Good**, **Busy**, **Slow**).

- **Live Website:** https://peakdial.vercel.app
- **Bundle ID:** `com.johnmathews.peakdial`
- **Price:** Free ($0.00) on the App Store for macOS 13+ & iOS

## Structure

- `macos/` — Native Swift + AppKit HUD application (`Peakdial.swift`), Universal (`arm64` + `x86_64`) Mac App Store Xcode project, and sandboxed IOKit/Mach telemetry.
- `ios/` — Expo / React Native Liquid Glass iOS app (`PeakdialTelemetry` native Swift module for live CPU, RAM, storage, thermal, and uncached burst benchmarks + Mac preset explorer).
- `web/` — Standalone Vite + React + Three.js prelaunch website deployed on Vercel, including `/privacy.html` and `/support.html`.
- `brand/` — Brand design tokens (`Brand/DESIGN.md`), app icon assets, UI mockups, and App Store screenshot sets (`Mac-Store/`, `iPhone-Concepts/`).
- `scripts/` — App Store Connect packaging and submission helper (`publish-asc.sh`).
