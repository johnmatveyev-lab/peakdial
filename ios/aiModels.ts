import { colors, type BurstResult, type LiveSnapshot, type Rating } from './model';

export type AITask = 'Coding' | 'Reasoning' | 'Everyday' | 'Vision' | 'Ultra-Fast';

export interface LocalAIModel {
  id: string;
  name: string;
  family: string;
  task: AITask;
  vramGB: number;
  quant: string;
  ollamaCmd: string;
  summary: string;
}

export interface AIModelFit {
  model: LocalAIModel;
  rating: Rating;
  color: string;
  fits: boolean;
  estTokPerSec: number;
  headroomGB: number;
  verdict: string;
}

export const PRO_PRODUCT_ID = 'com.johnmathews.peakdial.pro';

export const LOCAL_AI_MODELS: LocalAIModel[] = [
  {
    id: 'llama-3.2-3b',
    name: 'Llama 3.2 3B',
    family: 'Meta',
    task: 'Ultra-Fast',
    vramGB: 2.4,
    quant: 'MLX 4-bit',
    ollamaCmd: 'ollama run llama3.2:3b',
    summary: 'Instant offline answers & drafting with minimal battery or thermal impact.',
  },
  {
    id: 'qwen-2.5-coder-7b',
    name: 'Qwen 2.5 Coder 7B',
    family: 'Alibaba',
    task: 'Coding',
    vramGB: 5.2,
    quant: 'MLX 4-bit',
    ollamaCmd: 'ollama run qwen2.5-coder:7b',
    summary: 'Fast local autocomplete, refactoring, and scripting on 8–16 GB devices.',
  },
  {
    id: 'gemma-3-12b',
    name: 'Gemma 3 12B',
    family: 'Google',
    task: 'Vision',
    vramGB: 8.6,
    quant: 'MLX 4-bit',
    ollamaCmd: 'ollama run gemma3:12b',
    summary: 'Multimodal image + text analysis tuned for 16 GB+ Apple Silicon.',
  },
  {
    id: 'mistral-small-24b',
    name: 'Mistral Small 3 24B',
    family: 'Mistral',
    task: 'Everyday',
    vramGB: 15.8,
    quant: 'Q4_K_M',
    ollamaCmd: 'ollama run mistral-small:24b',
    summary: 'Low-latency general assistant with structured JSON and tool use.',
  },
  {
    id: 'qwen-2.5-coder-32b',
    name: 'Qwen 2.5 Coder 32B',
    family: 'Alibaba',
    task: 'Coding',
    vramGB: 21.2,
    quant: 'MLX 4-bit',
    ollamaCmd: 'ollama run qwen2.5-coder:32b',
    summary: 'Flagship local coding intelligence for 32 GB+ unified memory rigs.',
  },
  {
    id: 'deepseek-r1-32b',
    name: 'DeepSeek-R1 32B',
    family: 'DeepSeek',
    task: 'Reasoning',
    vramGB: 21.6,
    quant: 'MLX 4-bit',
    ollamaCmd: 'ollama run deepseek-r1:32b',
    summary: 'Multi-step chain-of-thought reasoning for architecture & debugging.',
  },
  {
    id: 'llama-3.3-70b',
    name: 'Llama 3.3 70B',
    family: 'Meta',
    task: 'Everyday',
    vramGB: 43.5,
    quant: 'Q4_K_M',
    ollamaCmd: 'ollama run llama3.3:70b',
    summary: 'Frontier-class local assistant for 64 GB+ Apple Silicon Studios.',
  },
];

export function analyzeLocalHardwareForAI(
  snap: LiveSnapshot | null,
  burst: BurstResult | null,
  overrideRamGB?: number
) {
  const ramGB = overrideRamGB ?? (snap ? Math.max(4, Math.round(snap.memTotalGB)) : 16);
  const freeDiskGB = snap ? Math.round(snap.diskFreeGB) : 120;
  const cores = snap ? Math.max(4, snap.cpuCores) : 8;
  const thermal = snap?.thermalLabel ?? 'Cool';
  const estBandwidthGBs = burst
    ? Math.max(50, Math.round(burst.ramGbps * 5.2))
    : ramGB >= 64
    ? 400
    : ramGB >= 32
    ? 300
    : ramGB >= 16
    ? 120
    : 65;

  const ramScore = Math.min(100, (ramGB / 64) * 100);
  const bwScore = Math.min(100, (estBandwidthGBs / 400) * 100);
  const coreScore = Math.min(100, (cores / 12) * 100);
  const thermalPenalty = thermal === 'Hot' ? 14 : thermal === 'Warm' ? 5 : 0;
  const score = Math.max(
    10,
    Math.min(100, Math.round(ramScore * 0.52 + bwScore * 0.30 + coreScore * 0.18 - thermalPenalty))
  );
  const rating: Rating = score >= 85 ? 'Peak' : score >= 65 ? 'Good' : score >= 40 ? 'Busy' : 'Slow';
  const usableMemGB = ramGB * 0.74;

  const fits: AIModelFit[] = LOCAL_AI_MODELS.map((model) => {
    const headroomGB = Math.round((usableMemGB - model.vramGB) * 10) / 10;
    const diskOk = freeDiskGB >= model.vramGB + 6;
    const ok = headroomGB >= 0 && diskOk;
    const estTokPerSec = ok ? Math.max(4, Math.min(165, Math.round((estBandwidthGBs / (model.vramGB * 0.85)) * 0.64))) : 0;
    const r: Rating = !ok ? 'Slow' : headroomGB >= 5 && estTokPerSec >= 24 ? 'Peak' : headroomGB >= 1.5 ? 'Good' : 'Busy';
    const verdict = !ok
      ? !diskOk
        ? `Needs ${Math.ceil(model.vramGB + 6)} GB free storage`
        : `Needs ${Math.ceil(model.vramGB / 0.74)} GB+ RAM`
      : `~${estTokPerSec} tok/s · ${headroomGB.toFixed(1)} GB headroom`;
    return { model, rating: r, color: colors[r], fits: ok, estTokPerSec, headroomGB, verdict };
  });

  const bestFit =
    [...fits].reverse().find((f) => f.fits && (f.rating === 'Peak' || f.rating === 'Good')) ??
    fits.find((f) => f.fits) ??
    fits[0];

  return { ramGB, freeDiskGB, cores, thermal, estBandwidthGBs, score, rating, color: colors[rating], fits, bestFit };
}
