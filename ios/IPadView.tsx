import React, { useState } from 'react';
import {
  View,
  Text,
  Pressable,
  Image,
  ImageBackground,
  StyleSheet,
  ScrollView,
  Alert,
  Share,
  Linking,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GlassView, isLiquidGlassAvailable, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { BlurView } from 'expo-blur';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import Svg, { Path, G, Circle, Defs, LinearGradient, RadialGradient, Stop } from 'react-native-svg';
import {
  arc,
  colors,
  details,
  labels,
  modes,
  polar,
  scale,
  series,
  titles,
  workloads,
  type BurstResult,
  type LiveSnapshot,
  type Mode,
  type Reading,
} from './model';
import { analyzeLocalHardwareForAI, PRO_PRODUCT_ID } from './aiModels';

const glass = isGlassEffectAPIAvailable() && isLiquidGlassAvailable();

type PadSection =
  | 'dashboard'
  | 'devices'
  | 'gauges'
  | 'ram'
  | 'cpu'
  | 'disk'
  | 'network'
  | 'tests'
  | 'reports';

const SIDEBAR_ITEMS: { id: PadSection; label: string; icon: SFSymbol }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'square.grid.2x2.fill' },
  { id: 'devices', label: 'Devices (4)', icon: 'laptopcomputer.and.iphone' },
  { id: 'gauges', label: 'Gauges & Dials', icon: 'gauge.with.dots.needle.67percent' },
  { id: 'ram', label: 'Memory & RAM', icon: 'memorychip' },
  { id: 'cpu', label: 'CPU Diagnostics', icon: 'cpu' },
  { id: 'disk', label: 'Disk & Storage', icon: 'internaldrive' },
  { id: 'network', label: 'Network Activity', icon: 'wifi' },
  { id: 'tests', label: 'Thermal & Stress Tests', icon: 'thermometer.medium' },
  { id: 'reports', label: 'History & Reports', icon: 'clock.arrow.circlepath' },
];

const DIAL_ACCENT: Record<Mode, string> = {
  cpu: '#38D9FF',
  ram: '#FFDA34',
  disk: '#FF8A3D',
  score: '#FFD639',
};

function GlassCard({ children, style }: { children: React.ReactNode; style?: ViewStyle | ViewStyle[] }) {
  if (glass) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme="dark" tintColor="#0c1c3666" style={style as ViewStyle}>
        {children}
      </GlassView>
    );
  }
  return (
    <BlurView tint="systemChromeMaterialDark" intensity={76} style={style}>
      {children}
    </BlurView>
  );
}

const dot = (ink: string, w = 8) => ({ backgroundColor: ink, borderRadius: w, width: w, height: w });

function PadSpark({
  data,
  ink,
  height = 38,
  secondaryData,
}: {
  data: number[];
  ink: string;
  height?: number;
  secondaryData?: number[];
}) {
  const buildPath = (arr: number[]) =>
    arr
      .map((n, i) => [(i / Math.max(1, arr.length - 1)) * 220, 46 * (1 - n)] as const)
      .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`)
      .join(' ');

  const p1 = buildPath(data);
  const lastY = 46 * (1 - (data[data.length - 1] ?? 0.5));
  const gid = `pad-sp-${ink.replace('#', '')}-${height}`;

  return (
    <Svg viewBox="0 0 226 50" style={{ width: '100%', height }}>
      <Defs>
        <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={ink} stopOpacity="0.34" />
          <Stop offset="100%" stopColor={ink} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      {secondaryData && (
        <Path d={buildPath(secondaryData)} fill="none" stroke="#4DA3FF" strokeOpacity="0.62" strokeWidth="1.8" strokeLinecap="round" />
      )}
      <Path d={`${p1} L220 50 L0 50 Z`} fill={`url(#${gid})`} />
      <Path d={p1} fill="none" stroke={ink} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx="220" cy={lastY} r="3.4" fill={ink} />
    </Svg>
  );
}

function PadGaugeCard({
  m,
  s,
  caption,
  tick,
  scene,
  onPress,
}: {
  m: Mode;
  s: Reading;
  caption: string;
  tick: number;
  scene: number;
  onPress: () => void;
}) {
  const accent = m === 'score' ? colors[s.rating.score] : DIAL_ACCENT[m];
  const ratio = Math.max(0.03, Math.min(1, s.ratio[m]));
  const ticks = Array.from({ length: 17 }, (_, i) => i * 14.75 - 118);
  const miniData = series(m, tick, scene);

  return (
    <Pressable onPress={onPress} style={{ flex: 1 }} accessibilityRole="button">
      <GlassCard style={st.gaugeCard}>
        <View style={st.gaugeCardInner}>
          <View style={{ width: 118, height: 106 }}>
            <Svg viewBox="0 0 100 94" width="100%" height="100%">
              <Defs>
                <RadialGradient id={`pg-${m}`} cx="50%" cy="42%" r="58%">
                  <Stop offset="0%" stopColor="#263c5b" stopOpacity="0.58" />
                  <Stop offset="75%" stopColor="#0e1b30" stopOpacity="0.88" />
                  <Stop offset="100%" stopColor="#07101f" stopOpacity="0.95" />
                </RadialGradient>
              </Defs>
              <Circle cx="50" cy="50" r="45" fill={`url(#pg-${m})`} stroke="#b8d6fa" strokeOpacity="0.18" strokeWidth="1" />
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
              <Path fill="none" d={arc(39, -118, -118 + 236 * ratio)} stroke={accent} strokeWidth="5.6" strokeLinecap="round" />
              <G rotation={-118 + 236 * ratio} origin="50, 50">
                <Path d="M48 51 L50 20 L52 51 L50 55.5 Z" fill="#ffffff" />
              </G>
              <Circle cx="50" cy="50" r="4.8" fill={accent} />
              <Circle cx="50" cy="50" r="2.1" fill="#0d1b30" />
            </Svg>
            <View style={st.gaugeOverlay}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={st.gaugeVal}>
                {s.compact[m]}
              </Text>
              <Text style={st.gaugeName}>{labels[m].toUpperCase()}</Text>
            </View>
          </View>
          <View style={{ width: '100%', height: 22, marginTop: 4 }}>
            <PadSpark data={miniData} ink={accent} height={22} />
          </View>
          <Text numberOfLines={1} style={st.gaugeCaption}>
            {caption}
          </Text>
        </View>
      </GlassCard>
    </Pressable>
  );
}

export interface IPadViewProps {
  state: Reading;
  source: 'live' | number;
  setSource: (s: 'live' | number) => void;
  liveSnap: LiveSnapshot | null;
  activeBurst: BurstResult | null;
  testing: boolean;
  triggerBurstTest: () => void;
  handleClearCache: () => void;
  cacheMessage: string | null;
  tick: number;
  ring: Record<Mode, number[]> | null;
  proUnlocked: boolean;
  onUnlockPro: () => void;
  onRestorePro: () => void;
}

export function IPadView({
  state,
  source,
  setSource,
  liveSnap,
  activeBurst,
  testing,
  triggerBurstTest,
  handleClearCache,
  cacheMessage,
  tick,
  ring,
  proUnlocked,
  onUnlockPro,
  onRestorePro,
}: IPadViewProps) {
  const [section, setSection] = useState<PadSection>('dashboard');
  const [topSeg, setTopSeg] = useState<'all' | 'mac' | 'ipad'>('ipad');

  const scoreInk = colors[state.rating.score];
  const scoreRail = scale('score', state);
  const memTotalGB = source === 'live' && liveSnap ? Math.round(liveSnap.memTotalGB) : 32;
  const memFreeGB = Math.max(0.2, memTotalGB - state.mem).toFixed(1);
  const netRate = Math.max(0.4, state.io * 0.8 + 0.9).toFixed(1);
  const diskTotalGB = liveSnap ? Math.round(liveSnap.diskTotalGB) : 512;
  const diskUsedGB = liveSnap ? Math.max(12, Math.round(liveSnap.diskTotalGB - liveSnap.diskFreeGB)) : 128;
  const batteryPct = liveSnap && liveSnap.batteryPct > 0 ? Math.round(liveSnap.batteryPct) : 94;
  const aiReport = analyzeLocalHardwareForAI(
    source === 'live' ? liveSnap : null,
    activeBurst,
    source === 'live' ? undefined : 32
  );

  function selectTopSegment(seg: 'all' | 'mac' | 'ipad') {
    Haptics.selectionAsync().catch(() => {});
    setTopSeg(seg);
    if (seg === 'mac') setSource(0);
    else if (seg === 'ipad') setSource('live');
    else setSource(1);
  }

  function exportReport() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const summary = [
      `PeakMaxx Diagnostics Report`,
      `System Score: ${state.score}/100 (${state.rating.score})`,
      `CPU: ${Math.round(state.cpu)}% | RAM Free: ${memFreeGB} GB of ${memTotalGB} GB | Load: ${state.load.toFixed(2)} | Thermal: ${state.thermal}`,
      `AI Readiness: ${aiReport.score}/100 (${aiReport.rating}) · Top Match: ${aiReport.bestFit.model.name}`,
    ].join('\n');
    Share.share({ message: summary, title: 'PeakMaxx Diagnostics Report' }).catch(() => {
      Alert.alert('Diagnostics Report Ready', summary);
    });
  }

  const activeFocusMode: Mode | null =
    section === 'cpu' ? 'cpu' : section === 'ram' ? 'ram' : section === 'disk' ? 'disk' : section === 'gauges' ? 'score' : null;

  return (
    <ImageBackground style={{ flex: 1, backgroundColor: '#091120' }} source={require('./assets/alpine.jpg')}>
      <StatusBar style="light" />
      <SafeAreaView style={st.root}>
        {/* Left Frosted Glass Sidebar */}
        <GlassCard style={st.sidebar}>
          <View style={st.sidebarInner}>
            <View style={st.sideHeader}>
              <Image source={require('./assets/icon.png')} style={st.sideIcon} />
              <View>
                <Text style={st.sideBrand}>PeakMaxx</Text>
                <Text style={st.sideSub}>iPadOS Companion</Text>
              </View>
            </View>

            <View style={st.sideConn}>
              <View style={dot('#27E2A0', 7)} />
              <Text numberOfLines={1} style={st.sideConnText}>
                {source === 'live' ? 'Live · This iPad Pro' : 'Connected to Mac Studio'}
              </Text>
            </View>

            <ScrollView style={{ flex: 1, marginTop: 10 }} showsVerticalScrollIndicator={false}>
              {SIDEBAR_ITEMS.map((item) => {
                const active = section === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setSection(item.id);
                    }}
                    style={[st.sideNavItem, active && st.sideNavItemActive]}
                  >
                    <SymbolView name={item.icon} size={16} tintColor={active ? '#5CE1FF' : '#b8d0ee'} />
                    <Text style={[st.sideNavText, active && st.sideNavTextActive]}>{item.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Bottom Hardware Summary Box */}
            <View style={st.sideFootBox}>
              <View style={st.sideFootRow}>
                <SymbolView name="internaldrive" size={14} tintColor="#9cc3ec" />
                <View>
                  <Text style={st.sideFootTitle}>iPad Storage:</Text>
                  <Text style={st.sideFootVal}>
                    {diskUsedGB} GB / {diskTotalGB} GB
                  </Text>
                </View>
              </View>
              <View style={[st.sideFootRow, { marginTop: 10 }]}>
                <SymbolView name="battery.100" size={14} tintColor="#27E2A0" />
                <View>
                  <Text style={st.sideFootTitle}>Battery:</Text>
                  <Text style={st.sideFootVal}>{batteryPct}% · Healthy</Text>
                </View>
              </View>
            </View>
          </View>
        </GlassCard>

        {/* Right Main Content Canvas */}
        <View style={st.mainArea}>
          {/* Top Bar: Centered 3-way Segment + Right Circular Tools */}
          <View style={st.topBar}>
            <View style={{ width: 120 }} />
            <GlassCard style={st.topSegWrap}>
              <View style={st.topSegRow}>
                {(
                  [
                    ['all', 'All Monitored Devices'],
                    ['mac', 'Mac Studio (Mac)'],
                    ['ipad', 'This iPad Pro'],
                  ] as const
                ).map(([id, label]) => (
                  <Pressable
                    key={id}
                    onPress={() => selectTopSegment(id)}
                    style={[st.topSegBtn, topSeg === id && st.topSegBtnActive]}
                  >
                    <Text style={[st.topSegText, topSeg === id && st.topSegTextActive]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            </GlassCard>
            <View style={st.topRightBtns}>
              <Pressable onPress={() => setSection('reports')} style={st.topCircle}>
                <SymbolView name="sparkles" size={15} tintColor="#e6f2ff" />
              </Pressable>
              <Pressable onPress={handleClearCache} style={st.topCircle}>
                <SymbolView name="arrow.clockwise" size={15} tintColor="#e6f2ff" />
              </Pressable>
              <Pressable onPress={() => Linking.openURL('https://peakdial.vercel.app/ai-scan')} style={st.topCircle}>
                <SymbolView name="gearshape" size={15} tintColor="#e6f2ff" />
              </Pressable>
            </View>
          </View>

          <ScrollView contentContainerStyle={st.canvasScroll} showsVerticalScrollIndicator={false}>
            {/* Hero System Performance Card */}
            <GlassCard style={st.heroCard}>
              <View style={st.heroInner}>
                <View style={st.between}>
                  <Text style={st.heroTitle}>
                    {activeFocusMode ? titles[activeFocusMode] : 'System Performance'}
                  </Text>
                  <View style={[st.ratingBadge, { backgroundColor: scoreInk + '26', borderColor: scoreInk + '75' }]}>
                    <Text style={[st.ratingBadgeText, { color: scoreInk }]}>{state.rating.score}</Text>
                    <View style={dot(scoreInk, 7)} />
                  </View>
                </View>

                <View style={[st.row, { marginTop: 4, marginBottom: 8, gap: 18 }]}>
                  <Text style={st.heroScore}>
                    {activeFocusMode ? state.detail[activeFocusMode] : `${state.score} / 100`}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <PadSpark
                      data={
                        source === 'live' && ring
                          ? ring[activeFocusMode ?? 'score'].map((v) => Math.min(0.95, Math.max(0.1, v / 100)))
                          : series(activeFocusMode ?? 'score', tick, typeof source === 'number' ? source : 0)
                      }
                      ink={scoreInk}
                      height={44}
                    />
                  </View>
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
                      <Text style={[st.railLbl, { color: colors[level] }]}>{level}</Text>
                    </View>
                  ))}
                  <View style={[st.railMark, { left: `${scoreRail.marker}%` }]} />
                </View>

                <View style={st.heroBottom}>
                  <Text style={st.heroMeta}>
                    CPU: <Text style={st.bold}>{Math.round(state.cpu)}%</Text> · RAM:{' '}
                    <Text style={st.bold}>{memFreeGB} GB Free</Text> · System Load:{' '}
                    <Text style={st.bold}>{state.load.toFixed(2)}</Text> · Thermal:{' '}
                    <Text style={st.bold}>{state.thermal}</Text>
                  </Text>
                  <View style={st.row}>
                    <Pressable onPress={() => setSection('tests')} style={st.diagBtn}>
                      <Text style={st.diagBtnText}>Run Diagnostics</Text>
                    </Pressable>
                    <Pressable onPress={triggerBurstTest} style={st.stressPill}>
                      <Text style={st.stressPillText}>{testing ? 'Running…' : 'Stress Test'}</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            </GlassCard>

            {/* 4-Column Horizontal Gauge Row */}
            <View style={st.fourGrid}>
              <PadGaugeCard
                m="cpu"
                s={state}
                caption={`CPU Headroom: ${Math.max(1, 100 - Math.round(state.cpu))}%`}
                tick={tick}
                scene={typeof source === 'number' ? source : 0}
                onPress={() => setSection('cpu')}
              />
              <PadGaugeCard
                m="ram"
                s={state}
                caption={`${memFreeGB} GB Free of ${memTotalGB} GB`}
                tick={tick}
                scene={typeof source === 'number' ? source : 0}
                onPress={() => setSection('ram')}
              />
              <PadGaugeCard
                m="disk"
                s={state}
                caption={`${state.rows[3][2]} SSD`}
                tick={tick}
                scene={typeof source === 'number' ? source : 0}
                onPress={() => setSection('disk')}
              />
              <PadGaugeCard
                m="score"
                s={state}
                caption={`${state.rating.score} Performance Level`}
                tick={tick}
                scene={typeof source === 'number' ? source : 0}
                onPress={() => setSection('gauges')}
              />
            </View>

            {cacheMessage && (
              <View style={st.toastBar}>
                <SymbolView name="checkmark.circle.fill" size={14} tintColor="#27E2A0" />
                <Text style={st.toastText}>{cacheMessage}</Text>
              </View>
            )}

            {/* 2-Column Bottom Diagnostics & History/Tools Row */}
            <View style={st.bottomTwoCol}>
              <GlassCard style={[st.panelHalf, { flex: 1.02 }]}>
                <View style={st.panelHalfInner}>
                  <Text style={st.panelTitle}>
                    {section === 'devices'
                      ? 'Monitored Devices & Profiles'
                      : section === 'tests'
                      ? '128 MB Burst Stress Results'
                      : 'Live Real-Time Diagnostics'}
                  </Text>

                  {section === 'devices' ? (
                    <View style={{ gap: 10, marginTop: 10 }}>
                      {workloads.map((w, idx) => (
                        <Pressable
                          key={w.name}
                          onPress={() => {
                            setSource(idx);
                            setSection('dashboard');
                          }}
                          style={st.deviceRow}
                        >
                          <Text style={st.bold}>Mac Profile · {w.name}</Text>
                          <Text style={st.subSmall}>{w.note}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : section === 'tests' ? (
                    <View style={{ gap: 10, marginTop: 10 }}>
                      {details('score', state, activeBurst !== null).map(([k, v, sub]) => (
                        <View key={k} style={st.between}>
                          <Text style={st.subSmall}>{k}</Text>
                          <Text style={st.bold}>
                            {v} · {sub}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <View style={{ gap: 13, marginTop: 12 }}>
                      {[
                        { label: 'CPU Headroom', pct: state.rows[0][1], ink: '#38D9FF', right: `${Math.round(state.cpu)}% CPU` },
                        { label: 'Memory (RAM)', pct: state.rows[1][1], ink: '#FFDA34', right: `${memFreeGB} GB Free` },
                        { label: 'System Load', pct: state.rows[2][1], ink: '#27E2A0', right: `${state.load.toFixed(2)} Load` },
                        { label: 'Disk & Storage', pct: state.rows[3][1], ink: '#FF6B6B', right: state.rows[3][2] },
                        { label: 'Network Speed', pct: Math.min(95, Math.max(18, Number(netRate) * 18)), ink: '#4DA3FF', right: `${netRate} MB/s` },
                      ].map((row) => (
                        <View key={row.label} style={{ gap: 5 }}>
                          <View style={st.between}>
                            <Text style={st.meterName}>{row.label}</Text>
                            <Text style={st.meterVal}>{row.right}</Text>
                          </View>
                          <View style={st.meterTrack}>
                            <View style={[st.meterFill, { width: `${Math.max(4, Math.min(100, row.pct))}%`, backgroundColor: row.ink }]} />
                          </View>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </GlassCard>

              <GlassCard style={[st.panelHalf, { flex: 1 }]}>
                <View style={st.panelHalfInner}>
                  <View style={st.between}>
                    <Text style={st.panelTitle}>Activity History &amp; Memory Tools</Text>
                    <Text style={{ color: aiReport.color, fontSize: 12, fontWeight: '700' }}>
                      AI Fit {aiReport.score}/100
                    </Text>
                  </View>

                  <View style={st.chartBox}>
                    <PadSpark
                      data={series('score', tick, typeof source === 'number' ? source : 0)}
                      secondaryData={series('cpu', tick, typeof source === 'number' ? source : 0)}
                      ink="#5CE1FF"
                      height={92}
                    />
                    <View style={st.chartAxis}>
                      {['0 AM', '6 AM', '12 PM', '6 PM', '24 PM'].map((t) => (
                        <Text key={t} style={st.axisLbl}>
                          {t}
                        </Text>
                      ))}
                    </View>
                  </View>

                  <Pressable onPress={handleClearCache} style={st.toolBtn}>
                    <SymbolView name="sparkles" size={14} tintColor="#e6f2ff" />
                    <Text style={st.toolBtnText}>Free Memory / Purge Cache</Text>
                  </Pressable>
                  <Pressable onPress={exportReport} style={st.toolBtn}>
                    <SymbolView name="square.and.arrow.up" size={14} tintColor="#e6f2ff" />
                    <Text style={st.toolBtnText}>Export Diagnostics Report</Text>
                  </Pressable>
                  {!proUnlocked ? (
                    <Pressable onPress={onUnlockPro} style={[st.toolBtn, { borderColor: '#27E2A070', backgroundColor: '#27E2A01a' }]}>
                      <SymbolView name="cpu" size={14} tintColor="#27E2A0" />
                      <Text style={[st.toolBtnText, { color: '#b9ffea' }]}>
                        Unlock PeakMaxx Pro AI Fit · {PRO_PRODUCT_ID.endsWith('.pro') ? '$4.99' : ''}
                      </Text>
                    </Pressable>
                  ) : (
                    <Pressable onPress={onRestorePro} style={st.toolBtn}>
                      <Text style={[st.toolBtnText, { color: '#27E2A0' }]}>
                        Pro Active · #1 Match: {aiReport.bestFit.model.name}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </GlassCard>
            </View>
          </ScrollView>
        </View>
      </SafeAreaView>
    </ImageBackground>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', padding: 14, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  bold: { color: '#ffffff', fontWeight: '700' },
  subSmall: { color: '#bfd4ee', fontSize: 12.5 },
  sidebar: { width: 228, borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(226, 240, 255, 0.24)' },
  sidebarInner: { flex: 1, padding: 14, backgroundColor: 'rgba(10, 22, 42, 0.62)' },
  sideHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sideIcon: { width: 38, height: 38, borderRadius: 10 },
  sideBrand: { color: '#ffffff', fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  sideSub: { color: '#aac2e0', fontSize: 11.5 },
  sideConn: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 12, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: 'rgba(6, 16, 34, 0.5)' },
  sideConnText: { color: '#d8e9ff', fontSize: 11.5, fontWeight: '600', flex: 1 },
  sideNavItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 11, borderRadius: 12, marginBottom: 3 },
  sideNavItemActive: { backgroundColor: 'rgba(56, 217, 255, 0.22)', borderWidth: 1, borderColor: 'rgba(92, 225, 255, 0.42)' },
  sideNavText: { color: '#cfe0f6', fontSize: 13.5, fontWeight: '500' },
  sideNavTextActive: { color: '#ffffff', fontWeight: '700' },
  sideFootBox: { marginTop: 10, padding: 12, borderRadius: 16, backgroundColor: 'rgba(6, 15, 32, 0.56)', borderWidth: 1, borderColor: 'rgba(218, 236, 255, 0.16)' },
  sideFootRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sideFootTitle: { color: '#9eb8d8', fontSize: 11 },
  sideFootVal: { color: '#ffffff', fontSize: 12, fontWeight: '600' },
  mainArea: { flex: 1, gap: 12 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  topSegWrap: { borderRadius: 999, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(226, 240, 255, 0.24)' },
  topSegRow: { flexDirection: 'row', padding: 3, backgroundColor: 'rgba(10, 22, 42, 0.58)' },
  topSegBtn: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 999 },
  topSegBtnActive: { backgroundColor: 'rgba(255, 255, 255, 0.22)' },
  topSegText: { color: '#c4d8f2', fontSize: 12.5, fontWeight: '600' },
  topSegTextActive: { color: '#ffffff', fontWeight: '700' },
  topRightBtns: { flexDirection: 'row', gap: 8 },
  topCircle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(14, 28, 52, 0.68)', borderWidth: 1, borderColor: 'rgba(220, 236, 255, 0.24)' },
  canvasScroll: { gap: 12, paddingBottom: 14 },
  heroCard: { borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(226, 240, 255, 0.24)' },
  heroInner: { padding: 16, backgroundColor: 'rgba(10, 22, 42, 0.60)' },
  heroTitle: { color: '#ffffff', fontSize: 17, fontWeight: '600' },
  ratingBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  ratingBadgeText: { fontSize: 12.5, fontWeight: '700' },
  heroScore: { color: '#ffffff', fontSize: 38, fontWeight: '700', letterSpacing: -1.1, fontVariant: ['tabular-nums'] },
  railWrap: { flexDirection: 'row', gap: 4, position: 'relative', marginBottom: 10 },
  railLbl: { textAlign: 'center', fontSize: 11, fontWeight: '600', marginTop: 4 },
  railMark: { position: 'absolute', top: -3, width: 8, height: 12, marginLeft: -4, borderRadius: 5, backgroundColor: '#ffffff' },
  heroBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(218, 236, 255, 0.2)' },
  heroMeta: { color: '#bfd4ee', fontSize: 12.5 },
  diagBtn: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 999, backgroundColor: '#25B8E8' },
  diagBtnText: { color: '#ffffff', fontSize: 12.5, fontWeight: '700' },
  stressPill: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: 'rgba(255, 255, 255, 0.16)', borderWidth: 1, borderColor: 'rgba(226, 240, 255, 0.3)' },
  stressPillText: { color: '#ffffff', fontSize: 12.5, fontWeight: '600' },
  fourGrid: { flexDirection: 'row', gap: 12 },
  gaugeCard: { borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(226, 240, 255, 0.24)' },
  gaugeCardInner: { padding: 12, alignItems: 'center', backgroundColor: 'rgba(10, 22, 42, 0.58)' },
  gaugeOverlay: { position: 'absolute', bottom: 4, left: 0, right: 0, alignItems: 'center' },
  gaugeVal: { color: '#ffffff', fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  gaugeName: { color: '#c8dbf2', fontSize: 10.5, fontWeight: '700', letterSpacing: 0.4 },
  gaugeCaption: { color: '#c4d8f2', fontSize: 11, marginTop: 4 },
  bottomTwoCol: { flexDirection: 'row', gap: 12 },
  panelHalf: { borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(226, 240, 255, 0.24)' },
  panelHalfInner: { padding: 16, backgroundColor: 'rgba(10, 22, 42, 0.60)', gap: 10 },
  panelTitle: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
  meterName: { color: '#eaf4ff', fontSize: 13, fontWeight: '500' },
  meterVal: { color: '#dbe9fa', fontSize: 12.5, fontWeight: '600', fontVariant: ['tabular-nums'] },
  meterTrack: { height: 7, borderRadius: 6, backgroundColor: 'rgba(255, 255, 255, 0.16)', overflow: 'hidden' },
  meterFill: { height: '100%', borderRadius: 6 },
  chartBox: { padding: 10, borderRadius: 16, backgroundColor: 'rgba(6, 15, 32, 0.52)', borderWidth: 1, borderColor: 'rgba(218, 236, 255, 0.16)' },
  chartAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  axisLbl: { color: '#9ab4d6', fontSize: 10.5, fontWeight: '600' },
  toolBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 11, borderRadius: 13, backgroundColor: 'rgba(18, 34, 62, 0.72)', borderWidth: 1, borderColor: 'rgba(220, 236, 255, 0.24)' },
  toolBtnText: { color: '#edf5ff', fontSize: 13, fontWeight: '600' },
  deviceRow: { padding: 10, borderRadius: 12, backgroundColor: 'rgba(6, 15, 32, 0.45)', gap: 3 },
  toastBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(39, 226, 160, 0.18)', borderWidth: 1, borderColor: 'rgba(39, 226, 160, 0.45)' },
  toastText: { color: '#b9ffea', fontSize: 12.5, fontWeight: '600' },
});
