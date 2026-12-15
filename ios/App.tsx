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
  ActionSheetIOS,
  AccessibilityInfo,
  Alert,
  Modal,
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
import { SymbolView } from 'expo-symbols';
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

interface PeakdialTelemetryNative {
  getSnapshot: () => Promise<LiveSnapshot>;
  runBurstTest: () => Promise<BurstResult>;
}

const nativeTelemetry = NativeModules.PeakdialTelemetry as PeakdialTelemetryNative | undefined;
const glass = isGlassEffectAPIAvailable() && isLiquidGlassAvailable();

function Material({ children, style }: { style?: ViewStyle; children: React.ReactNode }) {
  const [solid, reduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceTransparencyEnabled().then(reduce);
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', reduce);
    return () => sub.remove();
  }, []);
  if (solid) return <View style={[style, { backgroundColor: '#12213b' }]}>{children}</View>;
  if (glass)
    return (
      <GlassView glassEffectStyle="regular" colorScheme="dark" tintColor="#0c1c365e" style={style}>
        {children}
      </GlassView>
    );
  return (
    <BlurView tint="systemChromeMaterialDark" intensity={88} style={style}>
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
      pressRetentionOffset={16}
      style={style}
      onPress={onPress}
    >
      <Animated.View
        style={{
          minHeight: 44,
          minWidth: 44,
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

const dot = (ink: string, w = 9) => ({ backgroundColor: ink, borderRadius: w, width: w, height: w });

function NativeGauge({ m, s, active, size, select }: { m: Mode; s: Reading; active: boolean; size: number; select: () => void }) {
  const ink = colors[s.rating[m]];
  const ratio = s.ratio[m];
  const id = 'face' + m;
  return (
    <Action label={titles[m] + ', ' + s.compact[m] + ', ' + s.rating[m]} selected={active} onPress={select}>
      <View style={{ width: size, height: size }}>
        <Svg viewBox="0 0 100 100" width={size} height={size}>
          <Defs>
            <RadialGradient id={id} r="60%" cx="48%" cy="34%">
              <Stop stopColor="#3e557b" />
              <Stop offset="100%" stopColor="#061020" />
            </RadialGradient>
          </Defs>
          <Circle cx="50" cy="50" r="48" fill={'url(#' + id + ')'} stroke={active ? ink : '#b4cced69'} strokeWidth={active ? 2.2 : 1} />
          <Path d={arc(41, -118, 118)} stroke={ink} strokeOpacity={0.22} strokeWidth={5.3} fill="none" />
          <Path d={arc(41, -118, -118 + Math.max(0.019, ratio) * 236)} stroke={ink} strokeWidth={6} strokeLinecap="round" fill="none" />
          {Array.from({ length: 9 }, (_, i) => i * 29.5 - 118).map((d) => (
            <Path key={d} d={'M' + polar(32.5, d).join(' ') + 'L' + polar(37, d).join(' ')} stroke="#ebf3ff" strokeWidth={1.2} />
          ))}
          <G rotation={ratio * 236 - 118} origin="50,50">
            <Path d="M47 51 L50 20 L53 51 Z" fill="white" />
          </G>
          <Circle cx={50} cy={50} r={5.2} fill={ink} />
          <Circle cx={50} cy={50} r={2.2} fill="#0b1a30" />
        </Svg>
        <Text maxFontSizeMultiplier={1.1} adjustsFontSizeToFit numberOfLines={1} style={[st.dialValue, { fontSize: size * (m === 'disk' ? 0.124 : 0.155) }]}>
          {s.compact[m]}
        </Text>
      </View>
      <View style={[st.row, { gap: 5, marginTop: 5 }]}>
        <View style={dot(ink, 6)} />
        <Text style={st.dialLabel} maxFontSizeMultiplier={1.35}>
          {labels[m]}
        </Text>
      </View>
    </Action>
  );
}

function Spark({
  m,
  ink,
  tick,
  scene,
  customValues,
}: {
  m: Mode;
  ink: string;
  tick: number;
  scene: number;
  customValues?: number[];
}) {
  const samples = series(m, tick, Math.max(0, scene), customValues);
  const points = samples.map((n, i) => [i * 9 + 3, 72 * (1 - n)]);
  let line = 'M' + points[0].join(' ');
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i];
    const [x0, y0] = points[i - 1];
    line += ' C ' + (x0 + 4.5) + ' ' + y0 + ' ' + (x - 4.5) + ' ' + y + ' ' + x + ' ' + y;
  }
  const endY = points[points.length - 1]?.[1] ?? 36;
  return (
    <Svg width="100%" height={80} viewBox="0 0 288 80" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="fade" x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop stopColor={ink} stopOpacity={0.31} />
          <Stop stopColor={ink} offset="100%" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={line + ' L282 80 L3 80 Z'} fill="url(#fade)" />
      <Path d={line} stroke={ink} strokeWidth={2.1} fill="none" strokeLinecap="round" />
      <Circle cx={282} cy={endY} fill={ink} r={3.6} />
    </Svg>
  );
}

function seedRing(val: number): number[] {
  const offsets = [-1.4, -0.8, 0.3, 1.1, 0.4, -0.6, -1.2, -0.4, 0.9, 1.5, 0.6, -0.3, -1.0, -0.2, 0.7, 1.2];
  return Array.from({ length: 32 }, (_, i) => Math.max(0.5, Math.min(100, val + offsets[i % 16])));
}

function Preview() {
  const [m, select] = useState<Mode>('score');
  const [tick, setTick] = useState(0);
  const [source, setSource] = useState<'live' | number>(nativeTelemetry ? 'live' : 0);
  const [playing, setPlay] = useState(true);
  const [liveSnap, setLiveSnap] = useState<LiveSnapshot | null>(null);
  const [liveBurst, setLiveBurst] = useState<BurstResult | null>(null);
  const [simBurst, setSimBurst] = useState<BurstResult | null>(null);
  const [testing, setTesting] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [proUnlocked, setProUnlocked] = useState(false);
  const [aiTaskFilter, setAiTaskFilter] = useState<'All' | AITask>('All');
  const [ring, setRing] = useState<Record<Mode, number[]> | null>(null);

  const { width, fontScale } = useWindowDimensions();
  const isTablet = width >= 700;
  const size = isTablet ? Math.min(116, (width - 140) / 4) : Math.min(88, (width - 78) / 4);

  const state: Reading =
    source === 'live' && liveSnap ? readingFromLive(liveSnap, liveBurst) : sample(typeof source === 'number' ? source : 0, tick, simBurst);
  const ink = colors[state.rating[m]];
  const rail = scale(m, state);

  useEffect(() => {
    function link(url: string | null) {
      const chosen = url?.split('://')[1]?.split('/')[0] as Mode;
      if (modes.includes(chosen)) {
        select(chosen);
        setPlay(false);
        setSource(0);
        setTick(chosen === 'cpu' ? 2 : 0);
      }
    }
    Linking.getInitialURL().then(link);
    const sub = Linking.addEventListener('url', (e) => link(e.url));
    return () => sub.remove();
  }, []);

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

  const deviceLabel = Platform.OS === 'ios' && Platform.isPad ? 'This iPad' : 'This iPhone';

  function menu() {
    const options = nativeTelemetry
      ? [`${deviceLabel} · Live`, ...workloads.map((w) => w.name), 'Cancel']
      : [...workloads.map((w) => w.name), 'Cancel'];
    const cancelIndex = options.length - 1;
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: 'Telemetry source',
        options,
        cancelButtonIndex: cancelIndex,
        userInterfaceStyle: 'dark',
      },
      (i) => {
        if (i === cancelIndex) return;
        if (nativeTelemetry) {
          if (i === 0) {
            setSource('live');
            setPlay(true);
          } else {
            setSource(i - 1);
            setTick(0);
          }
        } else if (i < workloads.length) {
          setSource(i);
          setTick(0);
        }
        Haptics.selectionAsync();
      }
    );
  }

  function triggerBurstTest() {
    if (testing) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!nativeTelemetry) {
      setSimBurst({ cpuMops: 312.8, ramGbps: 36.4, ssdReadMBps: 5420, ssdWriteMBps: 4890 });
      return;
    }
    setTesting(true);
    nativeTelemetry
      .runBurstTest()
      .then((res) => {
        if (source === 'live') setLiveBurst(res);
        else setSimBurst(res);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      })
      .catch(() => {})
      .finally(() => setTesting(false));
  }

  const tested = source === 'live' ? liveBurst !== null : simBurst !== null;
  const sourceTitle = source === 'live' ? deviceLabel : 'Sample Mac';
  const sourceBadge = source === 'live' ? 'Live telemetry' : workloads[source].name;
  const aiReport = analyzeLocalHardwareForAI(
    source === 'live' ? liveSnap : null,
    source === 'live' ? liveBurst : simBurst,
    source === 'live' ? undefined : 32
  );
  const filteredModels =
    aiTaskFilter === 'All' ? aiReport.fits : aiReport.fits.filter((f) => f.model.task === aiTaskFilter);

  function handleProUpgrade() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert(
      'Peakmaxx Pro — AI Model Advisor',
      `Unlock unlimited hardware-matched AI model recommendations across Coding, Reasoning, Everyday, Vision, and Ultra-Fast tasks.\n\nProduct ID: ${PRO_PRODUCT_ID}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unlock Pro ($4.99)',
          onPress: () => setProUnlocked(true),
        },
      ]
    );
  }

  return (
    <ImageBackground style={{ flex: 1, backgroundColor: '#0b1d3e' }} source={require('./assets/alpine.jpg')}>
      <StatusBar style="light" />
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={st.page} showsVerticalScrollIndicator={false}>
          <View style={st.top}>
            <View style={st.row}>
              <Image source={require('./assets/icon.png')} style={st.icon} />
              <Text style={st.brand}>Peakmaxx</Text>
            </View>
            <View style={st.row}>
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setAiModalOpen(true);
                }}
                style={st.aiProPill}
                accessibilityRole="button"
                accessibilityLabel="Open Peakmaxx Pro AI Model Advisor"
              >
                <SymbolView name="sparkles" size={14} tintColor="#27E2A0" />
                <Text style={st.aiProPillText}>{proUnlocked ? 'AI Fit' : 'AI Fit · Pro'}</Text>
              </Pressable>
              <Material style={st.circle}>
                <Action label={playing ? 'Pause sampling' : 'Resume sampling'} onPress={() => setPlay(!playing)}>
                  <SymbolView name={playing ? 'pause.fill' : 'play.fill'} size={17} tintColor="white" />
                </Action>
              </Material>
            </View>
          </View>
          <View style={{ minHeight: 36, flex: 1 }} />
          <View style={st.context}>
            <Text style={st.sample}>{sourceTitle}</Text>
            <Action label="Change telemetry source" onPress={menu}>
              <View style={st.row}>
                <Text style={st.workload}>{sourceBadge}</Text>
                <SymbolView name="chevron.up.chevron.down" size={14} tintColor="white" />
              </View>
            </Action>
          </View>
          <Material style={st.plate}>
            <View style={st.inner}>
              <View style={[st.row, { flexWrap: 'wrap' }]}>
                <View style={dot(ink, 10)} />
                <Text style={st.heading}>{titles[m]}</Text>
                {(m === 'disk' || m === 'score') && (
                  <Pressable onPress={triggerBurstTest} style={[st.burstBtn, testing && { opacity: 0.6 }]}>
                    <SymbolView name="bolt.fill" size={12} tintColor={ink} />
                    <Text style={[st.burstText, { color: ink }]}>{testing ? 'Testing…' : 'Burst test'}</Text>
                  </Pressable>
                )}
              </View>
              <View style={st.number}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={st.value}>
                  {state.detail[m]}
                </Text>
                <Text style={[st.badge, { backgroundColor: ink + '1e', color: ink, borderColor: ink + '70' }]}>{state.rating[m]}</Text>
              </View>
              <Spark m={m} ink={ink} scene={typeof source === 'number' ? source : 0} tick={tick} customValues={source === 'live' && ring ? ring[m] : undefined} />
              <View style={st.rail}>
                {rail.levels.map((level, i) => (
                  <View key={level} style={{ flex: rail.amounts[i] }}>
                    <View style={{ height: 6, borderRadius: 6, opacity: level === state.rating[m] ? 1 : 0.42, backgroundColor: colors[level] }} />
                    <Text maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit style={[st.level, { color: colors[level] }]}>
                      {level}
                    </Text>
                  </View>
                ))}
                <View style={[st.mark, { left: (rail.marker + '%') as `${number}%` }]} />
              </View>
              {m === 'score' ? (
                state.rows.map(([key, n, value]) => (
                  <View style={[st.row, { flexWrap: 'wrap', minHeight: 40 }]} key={key}>
                    <View style={[st.row, { minWidth: '42%' }]}>
                      <View style={dot(colors[scoreRating(n)], 8)} />
                      <Text style={st.label}>{key}</Text>
                    </View>
                    {fontScale <= 1.15 && (
                      <View style={st.line}>
                        <View style={{ height: 7, width: (n + '%') as `${number}%`, backgroundColor: colors[scoreRating(n)], borderRadius: 5 }} />
                      </View>
                    )}
                    <Text style={[st.label, { minWidth: '29%', marginLeft: 'auto', textAlign: 'right' }]}>{value}</Text>
                  </View>
                ))
              ) : (
                <View style={st.grid}>
                  {details(m, state, tested).map(([key, v, note]) => (
                    <View key={key} style={{ width: fontScale > 1.2 ? '100%' : '49%', minHeight: 80, justifyContent: 'center' }}>
                      <Text style={st.sub}>{key}</Text>
                      <Text style={st.metric}>{v}</Text>
                      <Text style={st.sub}>{note}</Text>
                    </View>
                  ))}
                </View>
              )}
              <View style={st.thermal}>
                <SymbolView name="thermometer.medium" size={17} tintColor="#cfe1ff" />
                <Text style={st.label}>{state.thermal}</Text>
                <Text style={[st.sub, { marginLeft: 'auto' }]}>{state.hardwareSubtitle}</Text>
              </View>
            </View>
          </Material>
          <Material style={st.dock}>
            <View style={st.strip}>
              {modes.map((id) => (
                <NativeGauge
                  key={id}
                  m={id}
                  active={id === m}
                  s={state}
                  size={size}
                  select={() => {
                    if (m !== id) {
                      select(id);
                      Haptics.selectionAsync();
                    }
                  }}
                />
              ))}
            </View>
          </Material>
          <View style={st.legalRow}>
            <Pressable onPress={() => Linking.openURL('https://peakdial.vercel.app/privacy.html')} accessibilityRole="link">
              <Text style={st.legalLink}>Privacy</Text>
            </Pressable>
            <Text style={st.legalSep}>·</Text>
            <Pressable onPress={() => Linking.openURL('https://peakdial.vercel.app/terms.html')} accessibilityRole="link">
              <Text style={st.legalLink}>Terms</Text>
            </Pressable>
            <Text style={st.legalSep}>·</Text>
            <Pressable onPress={() => Linking.openURL('https://peakdial.vercel.app/support.html')} accessibilityRole="link">
              <Text style={st.legalLink}>Support</Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
      <Modal visible={aiModalOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setAiModalOpen(false)}>
        <View style={st.modalRoot}>
          <SafeAreaView style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={st.modalScroll} showsVerticalScrollIndicator={false}>
              <View style={st.modalHeader}>
                <View style={st.row}>
                  <SymbolView name="sparkles" size={20} tintColor="#27E2A0" />
                  <Text style={st.modalTitle}>AI Model Advisor</Text>
                </View>
                <Pressable onPress={() => setAiModalOpen(false)} style={st.modalClose} accessibilityRole="button" accessibilityLabel="Close AI Advisor">
                  <SymbolView name="xmark" size={15} tintColor="white" />
                </Pressable>
              </View>

              <View style={st.modalCard}>
                <View style={st.row}>
                  <View style={dot(aiReport.color, 10)} />
                  <Text style={st.modalSubTitle}>System Scan · {sourceTitle}</Text>
                  <Text style={[st.badge, { marginLeft: 'auto', fontSize: 13, backgroundColor: aiReport.color + '1e', color: aiReport.color, borderColor: aiReport.color + '70' }]}>
                    {aiReport.score} / 100 · {aiReport.rating}
                  </Text>
                </View>
                <Text style={st.modalMeta}>
                  {aiReport.ramGB} GB RAM · {aiReport.cores} cores · ~{aiReport.estBandwidthGBs} GB/s · {aiReport.freeDiskGB} GB free · {aiReport.thermal}
                </Text>
                <View style={st.bestPickBox}>
                  <Text style={st.bestPickLabel}>#1 BEST MATCH FOR THIS SYSTEM</Text>
                  <Text style={st.bestPickName}>{aiReport.bestFit.model.name}</Text>
                  <Text style={st.modalMeta}>
                    {aiReport.bestFit.model.task} · {aiReport.bestFit.verdict} · {aiReport.bestFit.model.quant}
                  </Text>
                </View>
              </View>

              {!proUnlocked ? (
                <View style={[st.modalCard, st.proGateCard]}>
                  <Text style={st.proGateTitle}>Unlock Peakmaxx Pro AI Fit</Text>
                  <Text style={st.modalMeta}>
                    See the complete task-by-task ranking (Coding, Reasoning, Everyday, Vision, Ultra-Fast), exact tokens/sec estimates, quantization picks, and one-tap Ollama install commands for your hardware.
                  </Text>
                  <Pressable onPress={handleProUpgrade} style={st.proBuyBtn} accessibilityRole="button">
                    <SymbolView name="sparkles" size={16} tintColor="#061426" />
                    <Text style={st.proBuyBtnText}>Upgrade to Peakmaxx Pro · $4.99</Text>
                  </Pressable>
                  <Pressable onPress={() => setProUnlocked(true)} style={st.restoreBtn} accessibilityRole="button">
                    <Text style={st.restoreBtnText}>Restore Purchases</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={st.modalCard}>
                  <Text style={st.modalSubTitle}>Recommended Models by Task</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.taskRow}>
                    {(['All', 'Coding', 'Reasoning', 'Everyday', 'Vision', 'Ultra-Fast'] as const).map((t) => (
                      <Pressable
                        key={t}
                        onPress={() => setAiTaskFilter(t)}
                        style={[st.taskChip, aiTaskFilter === t && st.taskChipActive]}
                      >
                        <Text style={[st.taskChipText, aiTaskFilter === t && st.taskChipTextActive]}>{t}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                  {filteredModels.map((fit) => (
                    <View key={fit.model.id} style={st.modelRow}>
                      <View style={st.row}>
                        <Text style={st.modelName}>{fit.model.name}</Text>
                        <Text style={[st.modelBadge, { color: fit.color, borderColor: fit.color + '70' }]}>
                          {fit.fits ? fit.rating : "Won't Fit"}
                        </Text>
                      </View>
                      <Text style={st.modalMeta}>
                        {fit.model.task} · {fit.model.vramGB} GB VRAM · {fit.verdict}
                      </Text>
                      <Text style={st.modelCmd}>{fit.model.ollamaCmd}</Text>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </ImageBackground>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Preview />
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  page: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, flexGrow: 1, width: '100%', maxWidth: 580, alignSelf: 'center' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { color: 'white', fontSize: 26, fontWeight: '700', letterSpacing: -0.7 },
  icon: { width: 41, height: 41, borderRadius: 11 },
  circle: { borderRadius: 25, overflow: 'hidden' },
  context: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, marginBottom: 5, flexWrap: 'wrap' },
  workload: { fontSize: 16, fontWeight: '600', color: 'white' },
  sample: { color: 'white', fontSize: 16, fontWeight: '500' },
  plate: { borderRadius: 34, overflow: 'hidden' },
  inner: { padding: 21, backgroundColor: '#09182e74' },
  heading: { fontSize: 20, fontWeight: '600', color: 'white', letterSpacing: -0.25 },
  burstBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#ffffff18',
    borderWidth: 1,
    borderColor: '#ffffff30',
  },
  burstText: { fontSize: 12, fontWeight: '600' },
  number: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginVertical: 8 },
  value: { fontSize: 46, fontWeight: '600', letterSpacing: -1.4, color: 'white', flexShrink: 1, fontVariant: ['tabular-nums'] },
  badge: { fontSize: 16, fontWeight: '600', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12, overflow: 'hidden', borderWidth: 1 },
  rail: { flexDirection: 'row', gap: 4, marginBottom: 15, marginTop: 9 },
  mark: { position: 'absolute', width: 9, height: 15, marginLeft: -4, top: -4.5, borderRadius: 8, backgroundColor: 'white' },
  level: { textAlign: 'center', marginTop: 7, fontSize: 13, fontWeight: '600' },
  label: { color: '#f5f9ff', fontWeight: '500', fontSize: 15, letterSpacing: -0.2, fontVariant: ['tabular-nums'] },
  line: { flex: 1, height: 7, backgroundColor: '#ffffff26', borderRadius: 6 },
  thermal: { flexDirection: 'row', gap: 6, alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#bcd8f560', marginTop: 12, paddingTop: 14, flexWrap: 'wrap' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  sub: { color: '#cddcf3', fontSize: 13 },
  metric: { color: 'white', fontWeight: '600', marginVertical: 3, fontSize: 18 },
  dock: { borderRadius: 34, marginTop: 14, overflow: 'hidden' },
  strip: { flexDirection: 'row', justifyContent: 'space-between', padding: 13, backgroundColor: '#06132b63' },
  dialValue: { position: 'absolute', top: '61%', color: 'white', textAlign: 'center', width: '100%', fontWeight: '600', fontVariant: ['tabular-nums'] },
  dialLabel: { color: 'white', fontSize: 13, fontWeight: '600' },
  legalRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, marginTop: 14, paddingBottom: 4 },
  aiProPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#0c1c36cc',
    borderWidth: 1,
    borderColor: '#27E2A070',
  },
  aiProPillText: { color: '#eafaf4', fontSize: 13.5, fontWeight: '700' },
  modalRoot: { flex: 1, backgroundColor: '#091120' },
  modalScroll: { padding: 20, gap: 16 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { color: 'white', fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff1c',
    borderWidth: 1,
    borderColor: '#ffffff30',
  },
  modalCard: {
    borderRadius: 24,
    padding: 18,
    gap: 12,
    backgroundColor: '#10213d',
    borderWidth: 1,
    borderColor: '#c8d9fa38',
  },
  modalSubTitle: { color: 'white', fontSize: 16, fontWeight: '700' },
  modalMeta: { color: '#cfe0f5', fontSize: 13.5, lineHeight: 19 },
  bestPickBox: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#27E2A018',
    borderWidth: 1,
    borderColor: '#27E2A055',
    gap: 4,
  },
  bestPickLabel: { color: '#27E2A0', fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  bestPickName: { color: 'white', fontSize: 20, fontWeight: '700' },
  proGateCard: { backgroundColor: '#12284a', borderColor: '#27E2A055' },
  proGateTitle: { color: 'white', fontSize: 19, fontWeight: '700' },
  proBuyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: '#27E2A0',
    marginTop: 4,
  },
  proBuyBtnText: { color: '#061426', fontSize: 15.5, fontWeight: '700' },
  restoreBtn: { alignItems: 'center', paddingVertical: 8 },
  restoreBtnText: { color: '#b7d0ee', fontSize: 13.5, fontWeight: '600' },
  taskRow: { flexDirection: 'row', gap: 6, paddingVertical: 4 },
  taskChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#ffffff12',
    borderWidth: 1,
    borderColor: '#ffffff24',
  },
  taskChipActive: { backgroundColor: '#ffffff', borderColor: '#ffffff' },
  taskChipText: { color: '#d6e6fa', fontSize: 12.5, fontWeight: '600' },
  taskChipTextActive: { color: '#081529' },
  modelRow: {
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: '#c8d9fa30',
    gap: 4,
  },
  modelName: { color: 'white', fontSize: 16, fontWeight: '700', flex: 1 },
  modelBadge: { fontSize: 12, fontWeight: '700', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  modelCmd: { color: '#9ef6d4', fontSize: 12.5, fontFamily: 'Menlo', marginTop: 2 },
  legalLink: { color: '#cfe0f8', fontSize: 13, fontWeight: '500' },
  legalSep: { color: '#8ea8cc', fontSize: 13 },
});
