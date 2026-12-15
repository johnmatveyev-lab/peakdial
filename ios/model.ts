// The web and native design previews share sample scoring weights with live device telemetry.
export type Mode = 'cpu' | 'ram' | 'disk' | 'score';
export const modes: Mode[] = ['cpu', 'ram', 'disk', 'score'];
export const labels: Record<Mode, string> = { cpu: 'CPU', ram: 'RAM', disk: 'Disk', score: 'Score' };
export const titles: Record<Mode, string> = {
  cpu: 'CPU Load',
  ram: 'Memory (RAM)',
  disk: 'Disk I/O & SSD',
  score: 'System Performance',
};
export const ratings = ['Peak', 'Good', 'Busy', 'Slow'] as const;
export type Rating = (typeof ratings)[number];
export const colors: Record<Rating, string> = {
  Peak: '#27E2A0',
  Good: '#FFDA34',
  Busy: '#FF993A',
  Slow: '#FF606B',
};

export interface LiveSnapshot {
  cpu: number;
  cpuUser: number;
  cpuSys: number;
  busiestCore: number;
  cores: number;
  memUsedGB: number;
  memTotalGB: number;
  memActiveGB: number;
  memWiredGB: number;
  memCompressedGB: number;
  appFootprintMB: number;
  diskFreeGB: number;
  diskTotalGB: number;
  diskIO: number;
  loadProxy: number;
  thermal: string;
  lowPower: boolean;
  uptimeHours: number;
  batteryPct: number;
  batteryState: string;
  machine: string;
}

export interface BurstResult {
  cpuMops: number;
  ramGbps: number;
  ssdReadMBps: number;
  ssdWriteMBps: number;
}

export const workloads = [
  { name: 'Everyday', cpu: 14, mem: 21.67, io: 0.4, free: 41, load: 2.55, thermal: 'Cool', note: 'The SSD has only 41 GB free. CPU and memory still have room.' },
  { name: 'At rest', cpu: 8, mem: 12.5, io: 1.2, free: 340, load: 1.7, thermal: 'Cool', note: 'With few apps open, every gauge has room to spare.' },
  { name: 'Video export', cpu: 78, mem: 23, io: 170, free: 227, load: 12.4, thermal: 'Warm', note: 'Encoding video keeps the CPU busy while the SSD writes the export.' },
  { name: 'Multitasking', cpu: 83, mem: 30.8, io: 108, free: 127, load: 16.1, thermal: 'Hot', note: 'Several demanding apps are open. Memory is nearly full and the CPU is busy.' },
];

export function scoreRating(n: number): Rating {
  return n >= 85 ? 'Peak' : n >= 65 ? 'Good' : n >= 40 ? 'Busy' : 'Slow';
}
const clamp = (v: number) => Math.min(100, Math.max(0, v));
const variation = [0, -0.8, -1.8, -1, -0.4, 0.7, 1.6, 0.4, -0.7, -1.2, -0.4, 0.3, 1.2, 0.8, 0.2, -0.6];

export function sample(scenario = 0, tick = 0, burst: BurstResult | null = null) {
  const s = workloads[scenario];
  const a = variation[tick % 16];
  const b = variation[(tick * 3) % 16];
  const cpu = s.cpu + a;
  const mem = s.mem + b * 0.07;
  const io = Math.max(0, s.io + b * (s.io > 2 ? 3.2 : 0.2));
  const load = s.load + a * 0.06;
  const used = (100 * mem) / 32;
  const free = s.free;
  const capacity = 926;

  // Same weighting, breakpoints and capacity penalty as Peakdial.swift.
  const c = clamp(100 - (Math.max(0, cpu - 15) * 100) / 85);
  const r = clamp(100 - (Math.max(0, used - 50) * 100) / 45);
  const l = clamp(100 - (Math.max(0, load / 10 - 0.5) * 100) / 1.5);
  const d = Math.max(0, clamp((free / capacity / 0.15) * 100) - Math.min(40, Math.max(0, io - 80) * 0.125));
  const score = Math.max(1, Math.round(0.4 * c + 0.35 * r + 0.15 * l + 0.1 * d));

  const rating: Record<Mode, Rating> = {
    cpu: cpu < 40 ? 'Peak' : cpu < 65 ? 'Good' : cpu < 85 ? 'Busy' : 'Slow',
    ram: used < 55 ? 'Peak' : used < 75 ? 'Good' : used < 88 ? 'Busy' : 'Slow',
    disk: free / capacity < 0.08 || io >= 300 ? 'Slow' : free / capacity < 0.15 || io >= 150 ? 'Busy' : io >= 50 ? 'Good' : 'Peak',
    score: scoreRating(score),
  };
  const detail: Record<Mode, string> = {
    cpu: cpu.toFixed(1) + '%',
    ram: mem.toFixed(1) + ' GB',
    disk: io.toFixed(1) + ' MB/s',
    score: score + ' / 100',
  };
  const compact: Record<Mode, string> = {
    cpu: Math.round(cpu) + '%',
    ram: Math.round(mem) + ' GB',
    disk: (io > 10 ? Math.round(io) : io.toFixed(1)) + ' MB/s',
    score: String(score),
  };
  const ratio: Record<Mode, number> = { cpu: cpu / 100, ram: used / 100, disk: Math.min(io / 400, 1), score: score / 100 };
  const rows: [string, number, string][] = [
    ['CPU headroom', c, Math.round(cpu) + '% CPU'],
    ['RAM headroom', r, (32 - mem).toFixed(1) + ' GB free'],
    ['System load', l, load.toFixed(2) + ' load'],
    ['SSD & I/O', d, free + ' GB free'],
  ];
  const usr = +(cpu * 0.57).toFixed(1);
  const scoreCpuVal = burst ? `${burst.cpuMops.toFixed(1)} MOp/s` : '312.8 MOp/s';
  const scoreRamVal = burst ? `${burst.ramGbps.toFixed(1)} GB/s` : '36.4 GB/s';
  const scoreReadVal = burst ? `${Math.round(burst.ssdReadMBps).toLocaleString('en-US')} MB/s` : '5,420 MB/s';
  const scoreWriteVal = burst ? `${Math.round(burst.ssdWriteMBps).toLocaleString('en-US')} MB/s` : '4,890 MB/s';

  const metrics: Record<Mode, string[][]> = {
    cpu: [
      ['User / System', usr.toFixed(1) + '% / ' + (cpu - usr).toFixed(1) + '%', '10 logical cores'],
      ['Load average', load.toFixed(2) + ' · ' + (load * 0.91).toFixed(2), '1 and 5 minutes'],
      ['Busiest core', 'Core 1 · ' + Math.min(99, Math.round(cpu + 31)) + '%', 'Full power mode'],
      ['Thermal state', s.thermal, 'Uptime 108.8 hr'],
    ],
    ram: [
      ['Active / Wired', (mem * 0.41).toFixed(1) + ' / 2.7 GB', '32 GB installed'],
      ['Available', (32 - mem).toFixed(1) + ' GB', (mem * 0.46).toFixed(1) + ' GB compressed'],
      ['Swap / Paging', '185,744 swaps', '10,056,953 page-ins'],
      ['Memory pressure', used.toFixed(1) + '% used', 'RAM score ' + Math.round(r) + ' / 100'],
    ],
    disk: [
      ['Live I/O', detail.disk, Math.round(85 + io * 50).toLocaleString('en-US') + ' IOPS'],
      ['Boot SSD', free + ' GB free', 'of 926 GB total'],
      ['Burst read', burst ? scoreReadVal : 'Not tested', burst ? '16 MB F_NOCACHE' : 'Tap Burst test'],
      ['Burst write', burst ? scoreWriteVal : 'Not tested', '16 MB sample'],
    ],
    score: [
      ['CPU', scoreCpuVal, 'Single thread'],
      ['RAM copy', scoreRamVal, 'Memory bandwidth'],
      ['SSD read', scoreReadVal, '16 MB sample'],
      ['SSD write', scoreWriteVal, '16 MB sample'],
    ],
  };
  return {
    scenario,
    score,
    rating,
    detail,
    compact,
    ratio,
    rows,
    metrics,
    thermal: s.thermal,
    load,
    mem,
    cpu,
    io,
    hardwareSubtitle: '10 cores · 32 GB RAM',
  };
}

export function readingFromLive(snap: LiveSnapshot, burst: BurstResult | null) {
  const cpu = clamp(snap.cpu);
  const totalGB = Math.max(1, snap.memTotalGB);
  const mem = Math.min(totalGB, Math.max(0.1, snap.memUsedGB));
  const used = clamp((100 * mem) / totalGB);
  const free = Math.max(0, snap.diskFreeGB);
  const capacity = Math.max(1, snap.diskTotalGB);
  const io = Math.max(0.1, burst ? Math.max(snap.diskIO, burst.ssdWriteMBps * 0.08) : snap.diskIO);
  const cores = Math.max(1, snap.cores);
  const load = snap.loadProxy;

  const c = clamp(100 - (Math.max(0, cpu - 15) * 100) / 85);
  const r = clamp(100 - (Math.max(0, used - 50) * 100) / 45);
  const l = clamp(100 - (Math.max(0, load / Math.max(1, cores) - 0.5) * 100) / 1.5);
  const d = Math.max(0, clamp((free / capacity / 0.15) * 100) - Math.min(40, Math.max(0, io - 80) * 0.125));
  const score = Math.max(1, Math.round(0.4 * c + 0.35 * r + 0.15 * l + 0.1 * d));

  const rating: Record<Mode, Rating> = {
    cpu: cpu < 40 ? 'Peak' : cpu < 65 ? 'Good' : cpu < 85 ? 'Busy' : 'Slow',
    ram: used < 55 ? 'Peak' : used < 75 ? 'Good' : used < 88 ? 'Busy' : 'Slow',
    disk: free / capacity < 0.08 || io >= 300 ? 'Slow' : free / capacity < 0.15 || io >= 150 ? 'Busy' : io >= 50 ? 'Good' : 'Peak',
    score: scoreRating(score),
  };

  const detail: Record<Mode, string> = {
    cpu: cpu.toFixed(1) + '%',
    ram: mem.toFixed(1) + ' GB',
    disk: io.toFixed(1) + ' MB/s',
    score: score + ' / 100',
  };
  const compact: Record<Mode, string> = {
    cpu: Math.round(cpu) + '%',
    ram: mem >= 10 ? Math.round(mem) + ' GB' : mem.toFixed(1) + ' GB',
    disk: (io > 10 ? Math.round(io) : io.toFixed(1)) + ' MB/s',
    score: String(score),
  };
  const ratio: Record<Mode, number> = {
    cpu: cpu / 100,
    ram: used / 100,
    disk: Math.min(io / 400, 1),
    score: score / 100,
  };
  const rows: [string, number, string][] = [
    ['CPU headroom', c, Math.round(cpu) + '% CPU'],
    ['RAM headroom', r, Math.max(0, totalGB - mem).toFixed(1) + ' GB free'],
    ['Thermal & load', l, snap.thermal + ' · ' + load.toFixed(1)],
    ['Storage & I/O', d, Math.round(free) + ' GB free'],
  ];

  const battNote = snap.batteryPct >= 0 ? `${Math.round(snap.batteryPct)}% · ${snap.batteryState}` : snap.batteryState;
  const readStr = burst ? `${Math.round(burst.ssdReadMBps).toLocaleString('en-US')} MB/s` : 'Not tested';
  const writeStr = burst ? `${Math.round(burst.ssdWriteMBps).toLocaleString('en-US')} MB/s` : 'Not tested';
  const metrics: Record<Mode, string[][]> = {
    cpu: [
      ['User / System', `${snap.cpuUser.toFixed(1)}% / ${snap.cpuSys.toFixed(1)}%`, `${cores} active cores`],
      ['Load estimate', `${load.toFixed(2)}`, snap.lowPower ? 'Low Power Mode on' : 'Standard power'],
      ['Busiest core', `${Math.round(snap.busiestCore)}% peak`, snap.machine],
      ['Thermal state', snap.thermal, `Uptime ${snap.uptimeHours.toFixed(1)} hr`],
    ],
    ram: [
      ['Active / Wired', `${snap.memActiveGB.toFixed(1)} / ${snap.memWiredGB.toFixed(1)} GB`, `${totalGB.toFixed(0)} GB unified RAM`],
      ['Available', `${Math.max(0, totalGB - mem).toFixed(1)} GB`, `${snap.memCompressedGB.toFixed(1)} GB compressed`],
      ['App footprint', `${Math.round(snap.appFootprintMB)} MB`, battNote],
      ['Memory pressure', `${used.toFixed(1)}% used`, `RAM score ${Math.round(r)} / 100`],
    ],
    disk: [
      ['Live I/O', detail.disk, burst ? 'Post-burst est.' : 'Sandboxed activity'],
      ['Device SSD', `${Math.round(free)} GB free`, `of ${Math.round(capacity)} GB total`],
      ['Burst read', readStr, burst ? '16 MB uncached' : 'Tap Run burst test'],
      ['Burst write', writeStr, burst ? '16 MB fsynced' : '16 MB sample'],
    ],
    score: [
      ['CPU', burst ? `${burst.cpuMops.toFixed(1)} MOp/s` : 'Tap test', 'Single thread'],
      ['RAM copy', burst ? `${burst.ramGbps.toFixed(1)} GB/s` : 'Tap test', 'Memory bandwidth'],
      ['SSD read', readStr, '16 MB sample'],
      ['SSD write', writeStr, '16 MB sample'],
    ],
  };

  return {
    scenario: -1,
    score,
    rating,
    detail,
    compact,
    ratio,
    rows,
    metrics,
    thermal: snap.thermal,
    load,
    mem,
    cpu,
    io,
    hardwareSubtitle: `${cores} cores · ${totalGB.toFixed(0)} GB RAM`,
  };
}

export type Reading = ReturnType<typeof sample>;
export function details(m: Mode, s: Reading, tested: boolean) {
  const rows = s.metrics[m];
  return tested && m === 'disk' ? [...rows.slice(0, 2), ...s.metrics.score.slice(2)] : rows;
}
export function scale(mode: Mode, s: Reading) {
  // Disk can be constrained by either throughput or space, so place the marker by the limiting factor.
  const ascending = mode === 'score';
  const levels = ascending ? [...ratings].reverse() : [...ratings];
  const amounts = { score: [40, 25, 20, 15], cpu: [40, 25, 20, 15], ram: [55, 20, 13, 12], disk: [16, 24, 36, 24] }[mode];
  const marker = mode === 'disk' ? [8, 28, 58, 88][ratings.indexOf(s.rating.disk)] : s.ratio[mode] * 100;
  return { levels, amounts, marker: Math.min(99, Math.max(1, marker)) };
}
// Historied samples give the chart its range when viewing sample Mac workloads.
const history = {
  score: [32, 39, 37, 45, 48, 61, 62, 52, 46, 53, 52, 68, 71, 65, 67, 73, 69, 61, 59, 55, 49, 55, 62, 61, 67, 78, 81, 77, 83, 92, 86, 79],
  cpu: [13, 12, 14, 21, 11, 10, 12, 18, 14, 13, 12, 13, 21, 20, 24, 32, 29, 21, 20, 15, 10, 16, 19, 14, 15, 20, 15, 10, 13, 14, 13, 14],
  ram: [43, 44, 43, 45, 45, 46, 47, 47, 48, 47, 49, 50, 50, 49, 55, 55, 52, 56, 55, 55, 56, 57, 58, 58, 57, 61, 62, 62, 64, 66, 65, 67],
  disk: [3, 5, 6, 4, 3, 15, 25, 10, 4, 2, 6, 8, 5, 4, 3, 2, 10, 14, 9, 5, 4, 4, 5, 17, 15, 7, 5, 3, 5, 9, 4, 3],
};
export function series(mode: Mode, tick: number, scenario: number, customValues?: number[]) {
  const values =
    customValues && customValues.length >= 2
      ? customValues
      : Array.from({ length: 32 }, (_, i) => {
          const first = history[mode];
          const t = tick + i - 31;
          if (t < 0)
            return Math.max(
              0,
              100 * sample(scenario, 0).ratio[mode] + (first[i + tick] - first[31]) * (mode === 'disk' ? 0.05 : mode === 'score' ? 0.16 : 0.5)
            );
          return 100 * sample(scenario, t).ratio[mode];
        });
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  return values.map((n) => 0.18 + (0.66 * (n - lo)) / Math.max(0.6, hi - lo));
}
export const polar = (r: number, degrees: number) => [
  50 + r * Math.sin((degrees * Math.PI) / 180),
  50 - r * Math.cos((degrees * Math.PI) / 180),
];
export function arc(r: number, from: number, to: number) {
  return 'M' + polar(r, from).join(' ') + ' A' + r + ' ' + r + ' 0 ' + (to - from > 180 ? 1 : 0) + ' 1 ' + polar(r, to).join(' ');
}
