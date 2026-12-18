// Single source of truth for PeakMaxx App Store, legal, and support links.
export const APP_STORE_IDS={
 mac:'6847651029',
 ios:'6847651029'
} as const;

const macAppStore=APP_STORE_IDS.mac?`https://apps.apple.com/app/peakdial/id${APP_STORE_IDS.mac}`:'';
const iosAppStore=APP_STORE_IDS.ios?`https://apps.apple.com/app/peakdial/id${APP_STORE_IDS.ios}`:'';

export const LINKS={
 macAppStore,
 iosAppStore,
 isMacLive:Boolean(macAppStore),
 isIosLive:Boolean(iosAppStore),
 macUrl:macAppStore||'/support.html#mac-app-store',
 macDirectDmg:'/downloads/PeakMaxx-macOS.dmg',
 macMirrorDmg:'https://github.com/johnmatveyev-lab/peakdial/releases/latest/download/PeakMaxx-macOS.dmg',
 iosUrl:iosAppStore||'/support.html#ios-app-store',
 testflight:'https://testflight.apple.com/join/E2UTRd7q',
 privacy:'/privacy.html',
 terms:'/terms.html',
 support:'/support.html',
 supportEmail:'jmat2019@icloud.com'
} as const;
