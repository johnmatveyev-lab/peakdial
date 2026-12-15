import { colors, type Rating } from './model';

export interface HardwareProfile {
  label: string;
  chip: string;
  ramGB: number;
  cores: number;
  ssdFreeGB: number;
  bandwidthGBs: number;
  gpuTier: 'apple-ultra' | 'apple-max' | 'apple-pro' | 'apple-base' | 'discrete-gpu' | 'integrated';
  detected: boolean;
}

export interface AIModelSpec {
  id: string;
  name: string;
  family: string;
  paramsB: number;
  category: 'Coding' | 'Reasoning' | 'Everyday' | 'Vision' | 'Ultra-Fast';
  quant: string;
  vramGB: number;
  diskGB: number;
  ollamaCmd: string;
  summary: string;
}

export interface ModelFitResult {
  model: AIModelSpec;
  rating: Rating;
  color: string;
  fits: boolean;
  estTokPerSec: number;
  headroomGB: number;
  verdict: string;
}

export const HARDWARE_PRESETS: HardwareProfile[] = [
  { label: 'MacBook Air M2 / M3 (16 GB)', chip: 'Apple M3', ramGB: 16, cores: 8, ssdFreeGB: 180, bandwidthGBs: 100, gpuTier: 'apple-base', detected: false },
  { label: 'MacBook Pro M3 Pro (18 GB)', chip: 'Apple M3 Pro', ramGB: 18, cores: 12, ssdFreeGB: 240, bandwidthGBs: 150, gpuTier: 'apple-pro', detected: false },
  { label: 'MacBook Pro M1 / M4 Max (32 GB)', chip: 'Apple M1 Max', ramGB: 32, cores: 10, ssdFreeGB: 320, bandwidthGBs: 400, gpuTier: 'apple-max', detected: false },
  { label: 'Mac Studio M2 Max (64 GB)', chip: 'Apple M2 Max', ramGB: 64, cores: 12, ssdFreeGB: 640, bandwidthGBs: 400, gpuTier: 'apple-max', detected: false },
  { label: 'Mac Studio M2 Ultra (128 GB)', chip: 'Apple M2 Ultra', ramGB: 128, cores: 24, ssdFreeGB: 1200, bandwidthGBs: 800, gpuTier: 'apple-ultra', detected: false },
  { label: 'Intel / Standard Laptop (16 GB)', chip: 'x86-64 Integrated', ramGB: 16, cores: 8, ssdFreeGB: 120, bandwidthGBs: 55, gpuTier: 'integrated', detected: false },
];

export const AI_MODELS: AIModelSpec[] = [
  {
    id: 'llama-3.2-3b',
    name: 'Llama 3.2 3B',
    family: 'Meta',
    paramsB: 3,
    category: 'Ultra-Fast',
    quant: 'Q4_K_M / MLX 4-bit',
    vramGB: 2.4,
    diskGB: 2.0,
    ollamaCmd: 'ollama run llama3.2:3b',
    summary: 'Instant local replies, quick summaries, and offline drafting with minimal battery draw.'
  },
  {
    id: 'qwen-2.5-coder-7b',
    name: 'Qwen 2.5 Coder 7B',
    family: 'Alibaba Qwen',
    paramsB: 7,
    category: 'Coding',
    quant: 'Q4_K_M / MLX 4-bit',
    vramGB: 5.2,
    diskGB: 4.7,
    ollamaCmd: 'ollama run qwen2.5-coder:7b',
    summary: 'Snappy inline autocomplete, refactoring, and terminal scripts on 8–16 GB machines.'
  },
  {
    id: 'gemma-3-12b',
    name: 'Gemma 3 12B',
    family: 'Google',
    paramsB: 12,
    category: 'Vision',
    quant: 'Q4_K_M / MLX 4-bit',
    vramGB: 8.6,
    diskGB: 8.1,
    ollamaCmd: 'ollama run gemma3:12b',
    summary: 'Multimodal text + image understanding with crisp reasoning on 16 GB+ Apple Silicon.'
  },
  {
    id: 'mistral-small-24b',
    name: 'Mistral Small 3 24B',
    family: 'Mistral AI',
    paramsB: 24,
    category: 'Everyday',
    quant: 'Q4_K_M / MLX 4-bit',
    vramGB: 15.8,
    diskGB: 14.3,
    ollamaCmd: 'ollama run mistral-small:24b',
    summary: 'Low-latency workhorse for long-context writing, structured JSON, and tool calling.'
  },
  {
    id: 'qwen-2.5-coder-32b',
    name: 'Qwen 2.5 Coder 32B',
    family: 'Alibaba Qwen',
    paramsB: 32,
    category: 'Coding',
    quant: 'Q4_K_M / MLX 4-bit',
    vramGB: 21.2,
    diskGB: 19.8,
    ollamaCmd: 'ollama run qwen2.5-coder:32b',
    summary: 'Flagship local coding intelligence rivaling cloud models on 32 GB+ unified memory.'
  },
  {
    id: 'deepseek-r1-32b',
    name: 'DeepSeek-R1 32B',
    family: 'DeepSeek',
    paramsB: 32,
    category: 'Reasoning',
    quant: 'Q4_K_M / MLX 4-bit',
    vramGB: 21.6,
    diskGB: 19.9,
    ollamaCmd: 'ollama run deepseek-r1:32b',
    summary: 'Multi-step chain-of-thought reasoning for architecture, math, and deep debugging.'
  },
  {
    id: 'llama-3.3-70b',
    name: 'Llama 3.3 70B',
    family: 'Meta',
    paramsB: 70,
    category: 'Everyday',
    quant: 'Q4_K_M / MLX 4-bit',
    vramGB: 43.5,
    diskGB: 42.5,
    ollamaCmd: 'ollama run llama3.3:70b',
    summary: 'Frontier-class local assistant for 64 GB+ unified memory workstations.'
  },
  {
    id: 'qwen-72b',
    name: 'Qwen 2.5 72B',
    family: 'Alibaba Qwen',
    paramsB: 72,
    category: 'Reasoning',
    quant: 'Q4_K_M / MLX 4-bit',
    vramGB: 46.0,
    diskGB: 47.4,
    ollamaCmd: 'ollama run qwen2.5:72b',
    summary: 'Heavyweight multilingual reasoning and analysis built for 64–128 GB Mac Studio rigs.'
  }
];

function detectGpuRenderer(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return 'Standard GPU';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const r = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if (typeof r === 'string' && r.length > 0) return r.replace(/^ANGLE \((?:Apple, )?/, '').replace(/, OpenGL.*$/, '').replace(/\)$/, '');
    }
    return String(gl.getParameter(gl.RENDERER) || 'Standard GPU');
  } catch {
    return 'Standard GPU';
  }
}

export async function runBrowserHardwareScan(): Promise<{ profile: HardwareProfile; computeMops: number; gpuRaw: string }> {
  const cores = Math.max(4, navigator.hardwareConcurrency || 8);
  const navMem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  const gpuRaw = detectGpuRenderer();
  const isApple = /Apple|M1|M2|M3|M4/i.test(gpuRaw) || (/Mac/i.test(navigator.platform || '') && cores >= 8);

  // Brief real single-core compute micro-benchmark (~180ms)
  const t0 = performance.now();
  let acc = 1.0001;
  for (let i = 1; i < 4_500_000; i++) {
    acc += Math.sqrt(i * 0.00013) * 0.00001;
  }
  const elapsedSec = Math.max(0.01, (performance.now() - t0) / 1000);
  const computeMops = Math.round((4.5 / elapsedSec) * 10) / 10 + (acc > 0 ? 0 : 0);

  let gpuTier: HardwareProfile['gpuTier'] = 'integrated';
  let bandwidthGBs = 60;
  let inferredRam = navMem ? Math.max(8, navMem) : 16;

  if (/Ultra/i.test(gpuRaw) || cores >= 20) {
    gpuTier = 'apple-ultra';
    bandwidthGBs = 800;
    inferredRam = Math.max(inferredRam, 64);
  } else if (/Max/i.test(gpuRaw)) {
    gpuTier = 'apple-max';
    bandwidthGBs = 400;
    inferredRam = Math.max(inferredRam, 32);
  } else if (/Pro/i.test(gpuRaw) || (isApple && cores >= 10)) {
    gpuTier = 'apple-pro';
    bandwidthGBs = 200;
    inferredRam = Math.max(inferredRam, 18);
  } else if (isApple) {
    gpuTier = 'apple-base';
    bandwidthGBs = 100;
    inferredRam = Math.max(inferredRam, 16);
  } else if (/RTX|Radeon RX|GeForce/i.test(gpuRaw)) {
    gpuTier = 'discrete-gpu';
    bandwidthGBs = 320;
    inferredRam = Math.max(inferredRam, 16);
  }

  // Note: browsers cap navigator.deviceMemory at 8 GB for privacy; infer realistic baseline for Apple Silicon
  const chip = /Apple/i.test(gpuRaw) ? gpuRaw : isApple ? 'Apple Silicon' : gpuRaw.slice(0, 32);

  return {
    computeMops,
    gpuRaw,
    profile: {
      label: 'This Device (Browser Scan)',
      chip,
      ramGB: inferredRam,
      cores,
      ssdFreeGB: 180,
      bandwidthGBs,
      gpuTier,
      detected: true,
    },
  };
}

export function computeAIReadinessScore(hw: HardwareProfile): { score: number; rating: Rating; color: string; summary: string } {
  const ramScore = Math.min(100, (hw.ramGB / 64) * 100);
  const bwScore = Math.min(100, (hw.bandwidthGBs / 400) * 100);
  const coreScore = Math.min(100, (hw.cores / 14) * 100);
  const ssdScore = Math.min(100, (hw.ssdFreeGB / 120) * 100);
  const score = Math.max(12, Math.min(100, Math.round(ramScore * 0.50 + bwScore * 0.30 + coreScore * 0.12 + ssdScore * 0.08)));
  const rating: Rating = score >= 85 ? 'Peak' : score >= 65 ? 'Good' : score >= 40 ? 'Busy' : 'Slow';
  const summary =
    rating === 'Peak'
      ? 'Workstation-grade unified memory & bandwidth. Runs 32B–70B local models smoothly.'
      : rating === 'Good'
      ? 'Strong local AI headroom. Ideal for 7B–32B coding and reasoning models.'
      : rating === 'Busy'
      ? 'Best suited for fast 3B–12B quantized models with moderate context windows.'
      : 'Tight memory ceiling. Stick to ultra-fast 3B–7B models to avoid swap stalls.';
  return { score, rating, color: colors[rating], summary };
}

export function evaluateModels(hw: HardwareProfile): ModelFitResult[] {
  // Effective usable memory for local LLM weights + KV cache (~76% of Unified Memory / RAM)
  const usableMemGB = hw.ramGB * 0.76;

  return AI_MODELS.map((model) => {
    const headroomGB = Math.round((usableMemGB - model.vramGB) * 10) / 10;
    const diskOk = hw.ssdFreeGB >= model.diskGB + 12;
    const fits = headroomGB >= 0 && diskOk;

    // Memory-bandwidth bound token generation estimate (tokens/s ≈ bandwidth / active weights GB * efficiency)
    const efficiency = hw.gpuTier.startsWith('apple') ? 0.68 : hw.gpuTier === 'discrete-gpu' ? 0.62 : 0.34;
    const rawTok = (hw.bandwidthGBs / Math.max(1.8, model.vramGB * 0.85)) * efficiency;
    const estTokPerSec = fits ? Math.max(3, Math.min(185, Math.round(rawTok))) : 0;

    let rating: Rating;
    let verdict: string;
    if (!fits) {
      rating = 'Slow';
      verdict = !diskOk
        ? `Needs ${Math.ceil(model.diskGB + 12)} GB free SSD space`
        : `Exceeds safe memory by ${Math.abs(headroomGB).toFixed(1)} GB`;
    } else if (headroomGB >= 6 && estTokPerSec >= 24) {
      rating = 'Peak';
      verdict = `Runs effortlessly · ${headroomGB.toFixed(1)} GB headroom`;
    } else if (headroomGB >= 2 && estTokPerSec >= 12) {
      rating = 'Good';
      verdict = `Smooth local speed · ${headroomGB.toFixed(1)} GB headroom`;
    } else {
      rating = 'Busy';
      verdict = `Fits tightly · close heavy apps first`;
    }

    return { model, rating, color: colors[rating], fits, estTokPerSec, headroomGB, verdict };
  });
}
