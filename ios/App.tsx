import React, { useEffect, useState, type PropsWithChildren } from 'react';
import {
  View,
  Text,
  Pressable,
  Image,
  ImageBackground,
  StyleSheet,
  ScrollView,
  Linking,
  AccessibilityInfo,
  Alert,
  Switch,
  NativeModules,
  Platform,
  useWindowDimensions,
  type ViewStyle,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { GlassView, isLiquidGlassAvailable, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { BlurView } from 'expo-blur';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import Animated, { useReducedMotion, cubicBezier } from 'react-native-reanimated';
import Svg, { Path, G, Circle, Defs, LinearGradient, RadialGradient, Stop } from 'react-native-svg';
import {
  arc,
  colors,
  details,
  labels,
  modes,
  polar,
  readingFromLive,
  sample,
  scale,
  scoreRating,
  series,
  titles,
  workloads,
  type BurstResult,
  type LiveSnapshot,
  type Mode,
  type Reading,
} from './model';
import { analyzeLocalHardwareForAI, PRO_PRODUCT_ID, type AITask } from './aiModels';
import { IPadView } from './IPadView';

interface PeakdialTelemetryNative {
  getSnapshot: () => Promise<LiveSnapshot>;
  runBurstTest: () => Promise<BurstResult>;
}

type TabId = 'overview' | 'devices' | 'gauges' | 'tests' | 'settings';

const nativeTelemetry = NativeModules.PeakdialTelemetry as PeakdialTelemetryNative | undefined;
const glass = isGlassEffectAPIAvailable() && isLiquidGlassAvailable();

const TABS: { id: TabId; label: string; icon: SFSymbol; activeIcon: SFSymbol }[] = [
  { id: 'overview', label: 'Overview', icon: 'square.grid.2x2', activeIcon: 'square.grid.2x2.fill' },
  { id: 'devices', label: 'Devices', icon: 'laptopcomputer.and.iphone', activeIcon: 'laptopcomputer.and.iphone' },
  { id: 'gauges', label: 'Gauges', icon: 'gauge.with.dots.needle.67percent', activeIcon: 'gauge.with.dots.needle.67percent' },
  { id: 'tests', label: 'Tests', icon: 'waveform.path.ecg', activeIcon: 'waveform.path.ecg' },
  { id: 'settings', label: 'Settings', icon: 'gearshape', activeIcon: 'gearshape.fill' },
];

const GAUGE_ACCENT: Record<Mode, string> = {
  cpu: '#38D9FF',
  ram: '#FFDA34',
  disk: '#FF8A3D',
  score: '#FFD639',
};

function Material({ children, style }: { style?: ViewStyle | ViewStyle[]; children: React.ReactNode }) {
  const [solid, reduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceTransparencyEnabled().then(reduce);
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', reduce);
    return () => sub.remove();
  }, []);
  if (solid) return <View style={[style, { backgroundColor: '#12213b' }]}>{children}</View>;
  if (glass) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme="dark" tintColor="#0c1c3666" style={style as ViewStyle}>
        {children}
      </GlassView>
    );
  }
  return (
    <BlurView tint="systemChromeMaterialDark" intensity={78} style={style}>
      {children}
    </BlurView>
  );
}

function Action({
  onPress,
  label,
  children,
  selected,
  style,
}: PropsWithChildren<{ onPress: () => void; label: string; selected?: boolean; style?: ViewStyle }>) {
  const [down, set] = useState(false);
  const reduce = useReducedMotion();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPressIn={() => set(true)}
      onPressOut={() => set(false)}
      pressRetentionOffset={14}
      style={style}
      onPress={onPress}
    >
      <Animated.View
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          transitionProperty: 'transform',
          transitionDuration: '120ms',
          transitionTimingFunction: cubicBezier(0.23, 1, 0.32, 1),
          transform: [{ scale: down && !reduce ? 0.97 : 1 }],
        }}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

const dot = (ink: string, w = 8) => ({ backgroundColor: ink, borderRadius: w, width: w, height: w });

function GaugeTile({
  m,
  s,
  onPress,
}: {
  m: Mode;
  s: Reading;
  onPress: () => void;
}) {
  const accent = m === 'score' ? colors[s.rating.score] : GAUGE_ACCENT[m];
  const ratio = Math.max(0.03, Math.min(1, s.ratio[m]));
  const id = 'tile-' + m;
  const ticks = Array.from({ length: 17 }, (_, i) => i * 14.75 - 118);

  return (
    <Pressable onPress={onPress} style={st.gaugeTileWrap} accessibilityRole="button" accessibilityLabel={`${titles[m]} ${s.compact[m]}`}>
      <Material style={st.gaugeTileGlass}>
        <View style={st.gaugeTileInner}>
          <View style={{ width: 112, height: 102 }}>
            <Svg viewBox="0 0 100 94" width="100%" height="100%">
              <Defs>
                <RadialGradient id={id} cx="50%" cy="42%" r="58%">
                  <Stop offset="0%" stopColor="#263c5b" stopOpacity="0.6" />
                  <Stop offset="75%" stopColor="#0e1b30" stopOpacity="0.88" />
                  <Stop offset="100%" stopColor="#07101f" stopOpacity="0.95" />
                </RadialGradient>
              </Defs>
              <Circle cx="50" cy="50" r="45" fill={`url(#${id})`} stroke="#b8d6fa" strokeOpacity="0.18" strokeWidth="1" />
              <Path fill="none" d={arc(39, -118, 118)} stroke="#d0e4ff" strokeOpacity="0.16" strokeWidth="5.2" strokeLinecap="round" />
              {ticks.map((d, i) => (
                <Path
                  key={d}
                  d={`M${polar(30.5 + (i % 2) * 2.2, d).join(' ')}L${polar(35, d).join(' ')}`}
                  stroke="white"
                  strokeOpacity={i % 2 ? 0.35 : 0.72}
                  strokeWidth={i % 2 ? 0.6 : 1.05}
                />
              ))}
              <Path
                fill="none"
                d={arc(39, -118, -118 + 236 * ratio)}
                stroke={accent}
                strokeWidth="5.6"
                strokeLinecap="round"
              />
              <G rotation={-118 + 236 * ratio} origin="50, 50">
                <Path d="M48 51 L50 20 L52 51 L50 55.5 Z" fill="#ffffff" />
              </G>
              <Circle cx="50" cy="50" r="4.8" fill={accent} />
              <Circle cx="50" cy="50" r="2.1" fill="#0d1b30" />
            </Svg>
            <View style={st.gaugeTextOverlay}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={st.gaugeVal}>
                {s.compact[m]}
              </Text>
              <View style={[st.row, { justifyContent: 'center', gap: 5, marginTop: 1 }]}>
                <View style={dot(accent, 6)} />
                <Text style={st.gaugeLbl}>{labels[m].toUpperCase()}</Text>
              </View>
            </View>
          </View>
        </View>
      </Material>
    </Pressable>
  );
}

function Spark({
  m,
  ink,
  scene,
  tick,
  customValues,
  height = 42,
}: {
  m: Mode;
  ink: string;
  scene: number;
  tick: number;
  customValues?: number[];
  height?: number;
}) {
  const data = (() => {
    if (customValues && customValues.length >= 2) {
      const lo = Math.min(...customValues);
      const hi = Math.max(...customValues);
      const span = Math.max(2, hi - lo);
      return customValues.map((v) => 0.16 + 0.68 * ((v - lo) / span));
    }
    return series(m, tick, scene);
  })();
  const pts = data.map((n, i) => [(i / Math.max(1, data.length - 1)) * 184, 38 * (1 - n)] as const);
  const linePath = pts.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join(' ');
  const last = pts[pts.length - 1];
  const gid = `spark-${m}-${height}`;
  return (
    <Svg viewBox="0 0 190 42" style={{ flex: 1, height }}>
      <Defs>
        <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={ink} stopOpacity="0.34" />
          <Stop offset="100%" stopColor={ink} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Path d={`${linePath} L${last[0].toFixed(1)} 42 L0 42 Z`} fill={`url(#${gid})`} />
      <Path d={linePath} fill="none" stroke={ink} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={last[0]} cy={last[1]} r="3.4" fill={ink} />
    </Svg>
  );
}

function seedRing(val: number): number[] {
  return Array.from({ length: 32 }, (_, i) => Math.max(0, val + Math.sin(i * 0.45) * 1.1));
}

function PeakMaxxApp() {
  const [tab, setTab] = useState<TabId>('overview');
  const [selectedGauge, setSelectedGauge] = useState<Mode>('score');
  const [source, setSource] = useState<'live' | number>(nativeTelemetry ? 'live' : 0);
  const [playing, setPlay] = useState(true);
  const [hapticsOn, setHapticsOn] = useState(true);
  const [alertsOn, setAlertsOn] = useState(true);
  const [tick, setTick] = useState(0);
  const [liveSnap, setLiveSnap] = useState<LiveSnapshot | null>(null);
  const [liveBurst, setLiveBurst] = useState<BurstResult | null>(null);
  const [simBurst, setSimBurst] = useState<BurstResult | null>(null);
  const [testing, setTesting] = useState(false);
  const [cacheMessage, setCacheMessage] = useState<string | null>(null);
  const [proUnlocked, setProUnlocked] = useState(false);
  const [aiTaskFilter, setAiTaskFilter] = useState<'All' | AITask>('All');
  const [ring, setRing] = useState<Record<Mode, number[]> | null>(null);

  const { width } = useWindowDimensions();
  const isPad = Platform.OS === 'ios' && Platform.isPad;
  const deviceLabel = isPad ? 'This iPad' : 'This iPhone';
  const maxPageWidth = isPad ? 700 : 500;

  function hapticTap() {
    if (hapticsOn) Haptics.selectionAsync().catch(() => {});
  }

  useEffect(() => {
    if (source !== 'live' || !nativeTelemetry) return;
    let active = true;
    const poll = () => {
      nativeTelemetry
        .getSnapshot()
        .then((snap) => {
          if (!active) return;
          setLiveSnap(snap);
          const next = readingFromLive(snap, liveBurst);
          setRing((prev) => {
            if (!prev) {
              return {
                cpu: seedRing(next.ratio.cpu * 100),
                ram: seedRing(next.ratio.ram * 100),
                disk: seedRing(next.ratio.disk * 100),
                score: seedRing(next.ratio.score * 100),
              };
            }
            return {
              cpu: [...prev.cpu.slice(1), next.ratio.cpu * 100],
              ram: [...prev.ram.slice(1), next.ratio.ram * 100],
              disk: [...prev.disk.slice(1), next.ratio.disk * 100],
              score: [...prev.score.slice(1), next.ratio.score * 100],
            };
          });
        })
        .catch(() => {});
    };

    poll();
    if (!playing) return;
    const timer = setInterval(poll, 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [source, playing, liveBurst]);

  useEffect(() => {
    if (source !== 'live' && playing) {
      const t = setInterval(() => setTick((n) => n + 1), 1500);
      return () => clearInterval(t);
    }
  }, [source, playing]);

  const state: Reading =
    source === 'live' && liveSnap
      ? readingFromLive(liveSnap, liveBurst)
      : sample(typeof source === 'number' ? source : 0, tick, simBurst);

  const scoreInk = colors[state.rating.score];
  const scoreRail = scale('score', state);
  const tested = source === 'live' ? liveBurst !== null : simBurst !== null;
  const activeBurst = source === 'live' ? liveBurst : simBurst;
  const memTotalGB = source === 'live' && liveSnap ? Math.round(liveSnap.memTotalGB) : 32;
  const memFreeGB = Math.max(0.2, memTotalGB - state.mem).toFixed(1);
  const netRate = (Math.max(0.4, state.io * 0.8 + 0.9)).toFixed(1);
  const thermalTemp = state.thermal === 'Hot' ? '64°C' : state.thermal === 'Warm' ? '51°C' : '38°C';

  const aiReport = analyzeLocalHardwareForAI(
    source === 'live' ? liveSnap : null,
    activeBurst,
    source === 'live' ? undefined : 32
  );
  const filteredModels =
    aiTaskFilter === 'All' ? aiReport.fits : aiReport.fits.filter((f) => f.model.task === aiTaskFilter);

  function triggerBurstTest() {
    if (testing) return;
    if (hapticsOn) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (!nativeTelemetry || source !== 'live') {
      setTesting(true);
      setTimeout(() => {
        setSimBurst({ cpuMops: 555.4, ramGbps: 37.9, ssdReadMBps: 4843, ssdWriteMBps: 1920 });
        setTesting(false);
        if (hapticsOn) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }, 650);
      return;
    }
    setTesting(true);
    nativeTelemetry
      .runBurstTest()
      .then((res) => {
        setLiveBurst(res);
        if (hapticsOn) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      })
      .catch(() => {})
      .finally(() => setTesting(false));
  }

  function handleClearCache() {
    if (hapticsOn) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCacheMessage(`Refreshed telemetry · ${memFreeGB} GB available`);
    if (source === 'live' && nativeTelemetry) {
      nativeTelemetry.getSnapshot().then(setLiveSnap).catch(() => {});
    }
    setTimeout(() => setCacheMessage(null), 2600);
  }

  function handleProUpgrade() {
    if (hapticsOn) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    Alert.alert(
      'PeakMaxx Pro — AI Model Advisor',
      `Unlock hardware-matched AI model rankings across Coding, Reasoning, Everyday, Vision, and Ultra-Fast tasks with exact tok/s estimates.\n\nProduct ID: ${PRO_PRODUCT_ID}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Unlock Pro ($4.99)', onPress: () => setProUnlocked(true) },
      ]
    );
  }

  function handleBellPress() {
    hapticTap();
    Alert.alert(
      'System Diagnostics Alerts',
      `Status: ${state.rating.score} (${state.score}/100)\nCPU: ${Math.round(state.cpu)}% · RAM Free: ${memFreeGB} GB · Thermal: ${state.thermal}\n\nThreshold alerts are ${alertsOn ? 'enabled' : 'muted'} in Settings.`
    );
  }

  if (isPad || width >= 760) {
    return (
      <IPadView
        state={state}
        source={source}
        setSource={setSource}
        liveSnap={liveSnap}
        activeBurst={activeBurst}
        testing={testing}
        triggerBurstTest={triggerBurstTest}
        handleClearCache={handleClearCache}
        cacheMessage={cacheMessage}
        tick={tick}
        ring={ring}
        proUnlocked={proUnlocked}
        onUnlockPro={handleProUpgrade}
        onRestorePro={() => setProUnlocked(true)}
      />
    );
  }

  return (
    <ImageBackground style={{ flex: 1, backgroundColor: '#091120' }} source={require('./assets/alpine.jpg')}>
      <StatusBar style="light" />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <View style={[st.shell, { maxWidth: Math.min(width, maxPageWidth) }]}>
          {/* Persistent Mockup Top Bar */}
          <View style={st.header}>
            <View style={st.row}>
              <Image source={require('./assets/icon.png')} style={st.brandIcon} />
              <Text style={st.brandText}>PeakMaxx</Text>
            </View>
            <Pressable
              onPress={() => {
                hapticTap();
                setTab('devices');
              }}
              style={st.connPill}
              accessibilityRole="button"
              accessibilityLabel="Connected device status"
            >
              <View style={dot('#27E2A0', 7)} />
              <Text numberOfLines={1} style={st.connText}>
                {source === 'live' ? `Live · ${deviceLabel}` : 'Connected to Mac'}
              </Text>
            </Pressable>
            <Pressable onPress={handleBellPress} style={st.bellBtn} accessibilityRole="button" accessibilityLabel="Alerts">
              <SymbolView name={alertsOn ? 'bell.fill' : 'bell.slash'} size={16} tintColor="#e6f2ff" />
            </Pressable>
          </View>

          {/* Main Tab Content */}
          <ScrollView contentContainerStyle={st.scrollBody} showsVerticalScrollIndicator={false}>
            {tab === 'overview' && (
              <>
                {/* Segmented Mac / iPhone Switcher */}
                <Material style={st.segmentWrap}>
                  <View style={st.segmentRow}>
                    <Pressable
                      onPress={() => {
                        hapticTap();
                        setSource(0);
                      }}
                      style={[st.segmentBtn, source !== 'live' && st.segmentBtnActive]}
                    >
                      <Text style={[st.segmentText, source !== 'live' && st.segmentTextActive]}>Mac Studio (Mac)</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        hapticTap();
                        setSource(nativeTelemetry ? 'live' : 1);
                      }}
                      style={[st.segmentBtn, source === 'live' && st.segmentBtnActive]}
                    >
                      <Text style={[st.segmentText, source === 'live' && st.segmentTextActive]}>{deviceLabel}</Text>
                    </Pressable>
                  </View>
                </Material>

                {/* System Performance Hero Card */}
                <Material style={st.cardGlass}>
                  <View style={st.cardInner}>
                    <View style={st.between}>
                      <Text style={st.cardTitle}>System Performance</Text>
                      <View style={[st.ratingPill, { backgroundColor: scoreInk + '26', borderColor: scoreInk + '70' }]}>
                        <Text style={[st.ratingPillText, { color: scoreInk }]}>{state.rating.score}</Text>
                        <View style={dot(scoreInk, 7)} />
                      </View>
                    </View>

                    <View style={[st.row, { marginTop: 6, marginBottom: 10, gap: 14 }]}>
                      <Text style={st.bigScore}>
                        {state.score} <Text style={st.bigScoreDenom}>/ 100</Text>
                      </Text>
                      <Spark
                        m="score"
                        ink={scoreInk}
                        scene={typeof source === 'number' ? source : 0}
                        tick={tick}
                        customValues={source === 'live' && ring ? ring.score : undefined}
                      />
                    </View>

                    <View style={st.railWrap}>
                      {scoreRail.levels.map((level, i) => (
                        <View key={level} style={{ flex: scoreRail.amounts[i] }}>
                          <View
                            style={{
                              height: 6,
                              borderRadius: 6,
                              backgroundColor: colors[level],
                              opacity: level === state.rating.score ? 1 : 0.48,
                            }}
                          />
                          <Text style={[st.railLbl, { color: colors[level], opacity: level === state.rating.score ? 1 : 0.72 }]}>
                            {level}
                          </Text>
                        </View>
                      ))}
                      <View style={[st.railMarker, { left: `${scoreRail.marker}%` }]} />
                    </View>

                    <View style={st.perfFootRow}>
                      <Text style={st.perfFootText}>
                        CPU: <Text style={st.perfFootStrong}>{Math.round(state.cpu)}%</Text>
                      </Text>
                      <Text style={st.perfFootDot}>·</Text>
                      <Text style={st.perfFootText}>
                        RAM: <Text style={st.perfFootStrong}>{memFreeGB} GB Free</Text>
                      </Text>
                      <Text style={st.perfFootDot}>·</Text>
                      <Text style={st.perfFootText}>
                        Thermal: <Text style={st.perfFootStrong}>{thermalTemp} ({state.thermal})</Text>
                      </Text>
                    </View>
                  </View>
                </Material>

                {/* 2x2 Liquid Glass Gauge Grid */}
                <View style={st.gaugeGrid}>
                  {modes.map((id) => (
                    <GaugeTile
                      key={id}
                      m={id}
                      s={state}
                      onPress={() => {
                        hapticTap();
                        setSelectedGauge(id);
                        setTab('gauges');
                      }}
                    />
                  ))}
                </View>

                <View style={st.hintRow}>
                  <SymbolView name="hand.tap" size={13} tintColor="#c6dcf6" />
                  <Text style={st.hintText}>Tap any gauge for real-time live graphs</Text>
                </View>

                {/* 5-Row Detailed Breakdown Glass Card */}
                <Material style={st.cardGlass}>
                  <View style={[st.cardInner, { gap: 11 }]}>
                    {[
                      { label: 'CPU Headroom', pct: state.rows[0][1], ink: '#38D9FF', right: `${Math.round(state.cpu)}% CPU` },
                      { label: 'Memory (RAM)', pct: state.rows[1][1], ink: '#FFDA34', right: `${memFreeGB} GB Free of ${memTotalGB} GB` },
                      { label: 'System Load', pct: state.rows[2][1], ink: '#27E2A0', right: `${state.load.toFixed(2)} Load` },
                      { label: 'Disk & Storage', pct: state.rows[3][1], ink: '#FF6B6B', right: state.rows[3][2] },
                      { label: 'Network Activity', pct: Math.min(95, Math.max(18, Number(netRate) * 18)), ink: '#4DA3FF', right: `${netRate} MB/s` },
                    ].map((row) => (
                      <View key={row.label} style={st.meterRow}>
                        <Text style={st.meterLabel}>{row.label}</Text>
                        <View style={st.meterTrack}>
                          <View style={[st.meterFill, { width: `${Math.max(4, Math.min(100, row.pct))}%`, backgroundColor: row.ink }]} />
                        </View>
                        <Text numberOfLines={1} style={st.meterRight}>
                          {row.right}
                        </Text>
                      </View>
                    ))}
                  </View>
                </Material>

                {cacheMessage && (
                  <View style={st.toastPill}>
                    <SymbolView name="checkmark.circle.fill" size={14} tintColor="#27E2A0" />
                    <Text style={st.toastText}>{cacheMessage}</Text>
                  </View>
                )}

                {/* Dual Action Buttons Row */}
                <View style={st.actionRow}>
                  <Pressable onPress={triggerBurstTest} style={st.stressBtn} accessibilityRole="button">
                    <SymbolView name="play.fill" size={13} tintColor="#ffffff" />
                    <Text style={st.stressBtnText}>{testing ? 'Testing…' : 'Run Stress Test'}</Text>
                  </Pressable>
                  <Pressable onPress={handleClearCache} style={st.cacheBtn} accessibilityRole="button">
                    <SymbolView name="sparkles" size={14} tintColor="#e6f2ff" />
                    <Text style={st.cacheBtnText}>Clear Cache / Free</Text>
                  </Pressable>
                </View>
              </>
            )}

            {tab === 'devices' && (
              <>
                <Text style={st.pageHeading}>Connected Devices</Text>
                <Text style={st.pageSub}>Switch between live on-device sensors or Mac companion telemetry profiles.</Text>

                <Material style={st.cardGlass}>
                  <Pressable
                    onPress={() => {
                      hapticTap();
                      if (nativeTelemetry) setSource('live');
                      setTab('overview');
                    }}
                    style={st.cardInner}
                  >
                    <View style={st.between}>
                      <View style={st.row}>
                        <SymbolView name={isPad ? 'ipad' : 'iphone'} size={20} tintColor="#38D9FF" />
                        <Text style={st.cardTitle}>{deviceLabel} (Local)</Text>
                      </View>
                      <Text style={[st.statusChip, { color: '#27E2A0' }]}>{source === 'live' ? 'Active' : 'Select'}</Text>
                    </View>
                    <Text style={st.cardSub}>
                      {liveSnap
                        ? `${liveSnap.cores} cores · ${Math.round(liveSnap.memTotalGB)} GB RAM · ${Math.round(liveSnap.diskFreeGB)} GB free · ${liveSnap.thermal}`
                        : 'Live native Mach & Darwin telemetry'}
                    </Text>
                  </Pressable>
                </Material>

                {workloads.map((w, idx) => (
                  <Material key={w.name} style={st.cardGlass}>
                    <Pressable
                      onPress={() => {
                        hapticTap();
                        setSource(idx);
                        setTick(0);
                        setTab('overview');
                      }}
                      style={st.cardInner}
                    >
                      <View style={st.between}>
                        <View style={st.row}>
                          <SymbolView name="laptopcomputer" size={19} tintColor="#d8e9ff" />
                          <Text style={st.cardTitle}>Mac Profile · {w.name}</Text>
                        </View>
                        <Text style={[st.statusChip, { color: source === idx ? '#38D9FF' : '#a8c2e2' }]}>
                          {source === idx ? 'Active' : 'Inspect'}
                        </Text>
                      </View>
                      <Text style={st.cardSub}>{w.note}</Text>
                    </Pressable>
                  </Material>
                ))}
              </>
            )}

            {tab === 'gauges' && (
              <>
                <Text style={st.pageHeading}>Real-Time Live Graphs</Text>
                <View style={st.pillTabs}>
                  {modes.map((id) => (
                    <Pressable
                      key={id}
                      onPress={() => {
                        hapticTap();
                        setSelectedGauge(id);
                      }}
                      style={[st.pillTab, selectedGauge === id && st.pillTabActive]}
                    >
                      <Text style={[st.pillTabText, selectedGauge === id && st.pillTabTextActive]}>{labels[id]}</Text>
                    </Pressable>
                  ))}
                </View>

                <Material style={st.cardGlass}>
                  <View style={st.cardInner}>
                    <View style={st.between}>
                      <View style={st.row}>
                        <View style={dot(colors[state.rating[selectedGauge]], 10)} />
                        <Text style={st.cardTitle}>{titles[selectedGauge]}</Text>
                      </View>
                      <Text style={[st.statusChip, { color: colors[state.rating[selectedGauge]] }]}>
                        {state.rating[selectedGauge]}
                      </Text>
                    </View>
                    <Text style={[st.bigScore, { marginVertical: 10 }]}>{state.detail[selectedGauge]}</Text>
                    <Spark
                      m={selectedGauge}
                      ink={colors[state.rating[selectedGauge]]}
                      scene={typeof source === 'number' ? source : 0}
                      tick={tick}
                      customValues={source === 'live' && ring ? ring[selectedGauge] : undefined}
                      height={76}
                    />
                    <View style={st.detailGrid}>
                      {details(selectedGauge, state, tested).map(([k, v, sub]) => (
                        <View key={k} style={st.detailCell}>
                          <Text style={st.detailKey}>{k}</Text>
                          <Text style={st.detailVal}>{v}</Text>
                          <Text style={st.detailSub}>{sub}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                </Material>

                <Pressable onPress={() => setPlay(!playing)} style={st.cacheBtn}>
                  <SymbolView name={playing ? 'pause.fill' : 'play.fill'} size={14} tintColor="#ffffff" />
                  <Text style={st.cacheBtnText}>{playing ? 'Pause Live Sampling' : 'Resume Live Sampling'}</Text>
                </Pressable>
              </>
            )}

            {tab === 'tests' && (
              <>
                <Text style={st.pageHeading}>Stress Tests &amp; AI Fit</Text>
                <Text style={st.pageSub}>Run a 128 MB hardware burst test and check which local AI models run best.</Text>

                <Material style={st.cardGlass}>
                  <View style={st.cardInner}>
                    <View style={st.between}>
                      <Text style={st.cardTitle}>128 MB Burst Benchmark</Text>
                      <Text style={[st.statusChip, { color: '#27E2A0' }]}>{tested ? 'Completed' : 'Ready'}</Text>
                    </View>
                    <View style={st.detailGrid}>
                      <View style={st.detailCell}>
                        <Text style={st.detailKey}>CPU Single-Core</Text>
                        <Text style={st.detailVal}>{activeBurst ? `${activeBurst.cpuMops.toFixed(1)} MOp/s` : '—'}</Text>
                      </View>
                      <View style={st.detailCell}>
                        <Text style={st.detailKey}>RAM Bandwidth</Text>
                        <Text style={st.detailVal}>{activeBurst ? `${activeBurst.ramGbps.toFixed(1)} GB/s` : '—'}</Text>
                      </View>
                      <View style={st.detailCell}>
                        <Text style={st.detailKey}>SSD Uncached Read</Text>
                        <Text style={st.detailVal}>{activeBurst ? `${Math.round(activeBurst.ssdReadMBps)} MB/s` : '—'}</Text>
                      </View>
                      <View style={st.detailCell}>
                        <Text style={st.detailKey}>SSD Uncached Write</Text>
                        <Text style={st.detailVal}>{activeBurst ? `${Math.round(activeBurst.ssdWriteMBps)} MB/s` : '—'}</Text>
                      </View>
                    </View>
                    <Pressable onPress={triggerBurstTest} style={[st.stressBtn, { marginTop: 12 }]}>
                      <SymbolView name="bolt.fill" size={14} tintColor="#ffffff" />
                      <Text style={st.stressBtnText}>{testing ? 'Running 128 MB Test…' : 'Run 128 MB Stress Test'}</Text>
                    </Pressable>
                  </View>
                </Material>

                <Material style={st.cardGlass}>
                  <View style={st.cardInner}>
                    <View style={st.between}>
                      <Text style={st.cardTitle}>AI Model Advisor (Pro)</Text>
                      <Text style={[st.statusChip, { color: aiReport.color }]}>
                        {aiReport.score}/100 · {aiReport.rating}
                      </Text>
                    </View>
                    <Text style={st.cardSub}>
                      #1 Best Match: {aiReport.bestFit.model.name} ({aiReport.bestFit.verdict})
                    </Text>

                    {!proUnlocked ? (
                      <View style={{ gap: 10, marginTop: 12 }}>
                        <Pressable onPress={handleProUpgrade} style={st.stressBtn}>
                          <SymbolView name="sparkles" size={15} tintColor="#ffffff" />
                          <Text style={st.stressBtnText}>Unlock PeakMaxx Pro · $4.99</Text>
                        </Pressable>
                        <Pressable onPress={() => setProUnlocked(true)} style={{ alignItems: 'center', paddingVertical: 4 }}>
                          <Text style={{ color: '#b7d0ee', fontSize: 13, fontWeight: '600' }}>Restore Purchases</Text>
                        </Pressable>
                      </View>
                    ) : (
                      <>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 10 }}>
                          {(['All', 'Coding', 'Reasoning', 'Everyday', 'Vision', 'Ultra-Fast'] as const).map((t) => (
                            <Pressable
                              key={t}
                              onPress={() => setAiTaskFilter(t)}
                              style={[st.pillTab, aiTaskFilter === t && st.pillTabActive]}
                            >
                              <Text style={[st.pillTabText, aiTaskFilter === t && st.pillTabTextActive]}>{t}</Text>
                            </Pressable>
                          ))}
                        </ScrollView>
                        {filteredModels.map((fit) => (
                          <View key={fit.model.id} style={st.modelRow}>
                            <View style={st.between}>
                              <Text style={st.modelName}>{fit.model.name}</Text>
                              <Text style={[st.statusChip, { color: fit.color }]}>{fit.fits ? fit.rating : "Won't Fit"}</Text>
                            </View>
                            <Text style={st.cardSub}>
                              {fit.model.task} · {fit.model.vramGB} GB · {fit.verdict}
                            </Text>
                            <Text style={st.modelCmd}>{fit.model.ollamaCmd}</Text>
                          </View>
                        ))}
                      </>
                    )}
                  </View>
                </Material>
              </>
            )}

            {tab === 'settings' && (
              <>
                <Text style={st.pageHeading}>Settings</Text>
                <Material style={st.cardGlass}>
                  <View style={[st.cardInner, { gap: 14 }]}>
                    <View style={st.between}>
                      <View>
                        <Text style={st.settingTitle}>Live 1-Second Telemetry</Text>
                        <Text style={st.settingSub}>Continuous background gauge sampling</Text>
                      </View>
                      <Switch value={playing} onValueChange={setPlay} trackColor={{ true: '#38D9FF' }} />
                    </View>
                    <View style={st.divider} />
                    <View style={st.between}>
                      <View>
                        <Text style={st.settingTitle}>Haptic Feedback</Text>
                        <Text style={st.settingSub}>Tactile response on gauges and tests</Text>
                      </View>
                      <Switch value={hapticsOn} onValueChange={setHapticsOn} trackColor={{ true: '#38D9FF' }} />
                    </View>
                    <View style={st.divider} />
                    <View style={st.between}>
                      <View>
                        <Text style={st.settingTitle}>Thermal &amp; Memory Alerts</Text>
                        <Text style={st.settingSub}>Notify before sustained throttling</Text>
                      </View>
                      <Switch value={alertsOn} onValueChange={setAlertsOn} trackColor={{ true: '#38D9FF' }} />
                    </View>
                  </View>
                </Material>

                <Material style={st.cardGlass}>
                  <View style={[st.cardInner, { gap: 12 }]}>
                    <Text style={st.cardTitle}>PeakMaxx Web Suite</Text>
                    {[
                      ['AI Model Compatibility Scan', 'https://peakdial.vercel.app/ai-scan'],
                      ['Website Speed & SEO Audit', 'https://peakdial.vercel.app/audit'],
                      ['AEO & GEO AI Readiness', 'https://peakdial.vercel.app/aeo-geo'],
                      ['AI Subscription Usage Tracker', 'https://peakdial.vercel.app/ai-usage'],
                    ].map(([label, url]) => (
                      <Pressable key={label} onPress={() => Linking.openURL(url)} style={st.linkRow}>
                        <Text style={st.linkRowText}>{label}</Text>
                        <SymbolView name="arrow.up.right" size={13} tintColor="#38D9FF" />
                      </Pressable>
                    ))}
                  </View>
                </Material>

                <View style={st.legalRow}>
                  <Pressable onPress={() => Linking.openURL('https://peakdial.vercel.app/privacy.html')}>
                    <Text style={st.legalLink}>Privacy</Text>
                  </Pressable>
                  <Text style={st.legalSep}>·</Text>
                  <Pressable onPress={() => Linking.openURL('https://peakdial.vercel.app/terms.html')}>
                    <Text style={st.legalLink}>Terms</Text>
                  </Pressable>
                  <Text style={st.legalSep}>·</Text>
                  <Pressable onPress={() => Linking.openURL('https://peakdial.vercel.app/support.html')}>
                    <Text style={st.legalLink}>Support</Text>
                  </Pressable>
                </View>
                <Text style={st.versionNote}>PeakMaxx 1.0 · 100% On-Device · Zero Telemetry</Text>
              </>
            )}
          </ScrollView>
        </View>
      </SafeAreaView>

      {/* Bottom 5-Tab Frosted Glass Navigation Bar */}
      <SafeAreaView edges={['bottom']} style={st.tabBarSafe}>
        <View style={[st.tabBar, { maxWidth: Math.min(width, maxPageWidth) }]}>
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => {
                  hapticTap();
                  setTab(t.id);
                }}
                style={st.tabItem}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <SymbolView name={active ? t.activeIcon : t.icon} size={20} tintColor={active ? '#38D9FF' : '#9bb3d1'} />
                <Text style={[st.tabLabel, active && st.tabLabelActive]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
    </ImageBackground>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <PeakMaxxApp />
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  shell: { flex: 1, width: '100%', alignSelf: 'center', paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6, paddingBottom: 10, gap: 8 },
  brandIcon: { width: 32, height: 32, borderRadius: 9 },
  brandText: { color: '#ffffff', fontSize: 19, fontWeight: '700', letterSpacing: -0.4 },
  connPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(14, 28, 52, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(218, 236, 255, 0.25)',
    maxWidth: '48%',
  },
  connText: { color: '#e6f2ff', fontSize: 11.5, fontWeight: '600' },
  bellBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(14, 28, 52, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(218, 236, 255, 0.25)',
  },
  scrollBody: { gap: 12, paddingBottom: 18 },
  segmentWrap: { borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(220, 238, 255, 0.24)' },
  segmentRow: { flexDirection: 'row', padding: 3, backgroundColor: 'rgba(10, 22, 42, 0.56)' },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 11, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: 'rgba(255, 255, 255, 0.22)' },
  segmentText: { color: '#c4d8f2', fontSize: 13.5, fontWeight: '600' },
  segmentTextActive: { color: '#ffffff', fontWeight: '700' },
  cardGlass: { borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(225, 240, 255, 0.24)' },
  cardInner: { padding: 15, backgroundColor: 'rgba(10, 22, 42, 0.58)' },
  cardTitle: { color: '#ffffff', fontSize: 16.5, fontWeight: '600', letterSpacing: -0.2 },
  cardSub: { color: '#cfe0f6', fontSize: 13, lineHeight: 18, marginTop: 4 },
  ratingPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  ratingPillText: { fontSize: 12.5, fontWeight: '700' },
  bigScore: { color: '#ffffff', fontSize: 36, fontWeight: '700', letterSpacing: -1.1, fontVariant: ['tabular-nums'] },
  bigScoreDenom: { fontSize: 22, fontWeight: '500', color: '#c8dbf2' },
  railWrap: { flexDirection: 'row', gap: 4, position: 'relative', marginBottom: 10 },
  railLbl: { textAlign: 'center', fontSize: 11, fontWeight: '600', marginTop: 5 },
  railMarker: { position: 'absolute', top: -3, width: 8, height: 12, marginLeft: -4, borderRadius: 5, backgroundColor: '#ffffff' },
  perfFootRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(215, 234, 255, 0.2)' },
  perfFootText: { color: '#bfd4ee', fontSize: 11.5 },
  perfFootStrong: { color: '#ffffff', fontWeight: '700' },
  perfFootDot: { color: '#7f9cc0', fontSize: 12 },
  gaugeGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  gaugeTileWrap: { width: '48.6%' },
  gaugeTileGlass: { borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(225, 240, 255, 0.24)' },
  gaugeTileInner: { paddingVertical: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10, 22, 42, 0.56)' },
  gaugeTextOverlay: { position: 'absolute', bottom: 4, left: 0, right: 0, alignItems: 'center' },
  gaugeVal: { color: '#ffffff', fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  gaugeLbl: { color: '#d2e4fa', fontSize: 10.5, fontWeight: '700', letterSpacing: 0.4 },
  hintRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  hintText: { color: '#c6dcf6', fontSize: 12, fontWeight: '500' },
  meterRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  meterLabel: { color: '#eaf4ff', fontSize: 13, fontWeight: '500', width: 106 },
  meterTrack: { flex: 1, height: 7, borderRadius: 6, backgroundColor: 'rgba(255, 255, 255, 0.16)', overflow: 'hidden' },
  meterFill: { height: '100%', borderRadius: 6 },
  meterRight: { color: '#dbe9fa', fontSize: 12, fontWeight: '600', textAlign: 'right', minWidth: 96, fontVariant: ['tabular-nums'] },
  actionRow: { flexDirection: 'row', gap: 10 },
  stressBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: '#25B8E8',
    borderWidth: 1,
    borderColor: 'rgba(195, 244, 255, 0.7)',
  },
  stressBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
  cacheBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: 'rgba(14, 28, 52, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(220, 236, 255, 0.28)',
  },
  cacheBtnText: { color: '#edf5ff', fontSize: 13.5, fontWeight: '600' },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: 'rgba(39, 226, 160, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(39, 226, 160, 0.45)',
  },
  toastText: { color: '#b9ffea', fontSize: 12.5, fontWeight: '600' },
  pageHeading: { color: '#ffffff', fontSize: 24, fontWeight: '700', letterSpacing: -0.5, marginTop: 4 },
  pageSub: { color: '#c8dbf2', fontSize: 13.5, lineHeight: 19 },
  statusChip: { fontSize: 12.5, fontWeight: '700' },
  pillTabs: { flexDirection: 'row', gap: 8 },
  pillTab: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 999,
    alignItems: 'center',
    backgroundColor: 'rgba(14, 28, 52, 0.66)',
    borderWidth: 1,
    borderColor: 'rgba(218, 236, 255, 0.22)',
  },
  pillTabActive: { backgroundColor: '#ffffff', borderColor: '#ffffff' },
  pillTabText: { color: '#d0e2f8', fontSize: 13, fontWeight: '600' },
  pillTabTextActive: { color: '#071426', fontWeight: '700' },
  detailGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, marginTop: 14 },
  detailCell: { width: '48%' },
  detailKey: { color: '#a8c2e2', fontSize: 12 },
  detailVal: { color: '#ffffff', fontSize: 17, fontWeight: '700', marginVertical: 2 },
  detailSub: { color: '#bdd3ee', fontSize: 11.5 },
  modelRow: { paddingTop: 12, marginTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(215, 234, 255, 0.22)', gap: 3 },
  modelName: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
  modelCmd: { color: '#9ef6d4', fontSize: 12, fontFamily: 'Menlo', marginTop: 2 },
  settingTitle: { color: '#ffffff', fontSize: 15, fontWeight: '600' },
  settingSub: { color: '#b4cbe8', fontSize: 12, marginTop: 2 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(215, 234, 255, 0.2)' },
  linkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(215, 234, 255, 0.16)' },
  linkRowText: { color: '#e6f2ff', fontSize: 14.5, fontWeight: '600' },
  legalRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, marginTop: 6 },
  legalLink: { color: '#d0e2f8', fontSize: 13, fontWeight: '600' },
  legalSep: { color: '#8ba8cc', fontSize: 13 },
  versionNote: { color: '#8eaad0', fontSize: 12, textAlign: 'center', marginTop: 2 },
  tabBarSafe: { backgroundColor: 'rgba(8, 17, 32, 0.88)', borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(218, 236, 255, 0.2)' },
  tabBar: { flexDirection: 'row', width: '100%', alignSelf: 'center', paddingTop: 8, paddingBottom: 4 },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { color: '#9bb3d1', fontSize: 10.5, fontWeight: '600' },
  tabLabelActive: { color: '#38D9FF', fontWeight: '700' },
});
