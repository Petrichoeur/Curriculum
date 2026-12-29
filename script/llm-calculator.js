/* =========================================================================
   MODULE: LLM SIZING, ROOFLINE & TCO CALCULATOR (UNIVERSAL & COMPOSABLE)
   - Catalogue : 19 modèles réels (Dense & MoE) + mode Custom libre
   - Hardware : 18 accélérateurs (Consumer / Datacenter / Apple Silicon) + Custom
   - Multi-GPU : 1×, 2×, 4×, 8×, 16× avec efficacité TP NVLink vs PCIe
   - Quantification séparée : Poids (FP16/FP8/Q6_K/INT4) & KV-cache (FP16/FP8)
   - TCO 3 voies : API Cloud vs Location GPU Cloud vs Achat On-Prem
   ========================================================================= */

(function () {
    'use strict';

    const MODELS = [
        // Dense
        { id: 'llama-3.1-8b',        group: 'Dense', label: 'Llama 3.1 8B',              totalB: 8.0,  activeB: 8.0,  arch: 'dense', layers: 32, kvHeads: 8,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 0.15 },
        { id: 'qwen3-8b',            group: 'Dense', label: 'Qwen3 8B',                  totalB: 8.2,  activeB: 8.2,  arch: 'dense', layers: 36, kvHeads: 8,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 0.14 },
        { id: 'phi-4-14b',           group: 'Dense', label: 'Phi-4 14B',                 totalB: 14.7, activeB: 14.7, arch: 'dense', layers: 40, kvHeads: 10, headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 0.20 },
        { id: 'qwen3-14b',           group: 'Dense', label: 'Qwen3 14B',                 totalB: 14.8, activeB: 14.8, arch: 'dense', layers: 40, kvHeads: 8,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 0.22 },
        { id: 'mistral-small-24b',   group: 'Dense', label: 'Mistral Small 3 24B',       totalB: 24.0, activeB: 24.0, arch: 'dense', layers: 40, kvHeads: 8,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 0.30 },
        { id: 'devstral-24b',        group: 'Dense', label: 'Devstral Small 24B',        totalB: 24.0, activeB: 24.0, arch: 'dense', layers: 40, kvHeads: 8,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 0.32 },
        { id: 'gemma-3-27b',         group: 'Dense', label: 'Gemma 3 27B',               totalB: 27.0, activeB: 27.0, arch: 'dense', layers: 62, kvHeads: 16, headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 0.35 },
        { id: 'qwen3-32b',           group: 'Dense', label: 'Qwen3 32B',                 totalB: 32.8, activeB: 32.8, arch: 'dense', layers: 64, kvHeads: 8,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 0.40 },
        { id: 'llama-3.3-70b',       group: 'Dense', label: 'Llama 3.3 70B',             totalB: 70.6, activeB: 70.6, arch: 'dense', layers: 80, kvHeads: 8,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 0.80 },
        { id: 'qwen2.5-72b',         group: 'Dense', label: 'Qwen 2.5 72B',              totalB: 72.7, activeB: 72.7, arch: 'dense', layers: 80, kvHeads: 8,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 0.75 },
        { id: 'mistral-large-123b',  group: 'Dense', label: 'Mistral Large 2 123B',      totalB: 123,  activeB: 123,  arch: 'dense', layers: 88, kvHeads: 8,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 2.00 },
        // MoE
        { id: 'qwen3-30b-a3b',       group: 'MoE',   label: 'Qwen3 30B-A3B',             totalB: 30.5, activeB: 3.3,  arch: 'moe',   layers: 48, kvHeads: 4,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 0.20 },
        { id: 'mistral-5-nano-95b',  group: 'MoE',   label: 'Mistral 5 Nano 95B-A7B',    totalB: 95.2, activeB: 6.7,  arch: 'moe',   layers: 28, kvHeads: 8,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 0.50 },
        { id: 'llama-4-scout-109b',  group: 'MoE',   label: 'Llama 4 Scout 109B-A17B',   totalB: 109,  activeB: 17,   arch: 'moe',   layers: 48, kvHeads: 8,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 0.45 },
        { id: 'mixtral-8x22b',       group: 'MoE',   label: 'Mixtral 8×22B (141B-A39B)', totalB: 141,  activeB: 39,   arch: 'moe',   layers: 56, kvHeads: 8,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 1.10 },
        { id: 'qwen3-235b-a22b',     group: 'MoE',   label: 'Qwen3 235B-A22B',           totalB: 235,  activeB: 22,   arch: 'moe',   layers: 94, kvHeads: 4,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 1.15 },
        { id: 'llama-4-maverick-400b', group: 'MoE', label: 'Llama 4 Maverick 400B-A17B',totalB: 400,  activeB: 17,   arch: 'moe',   layers: 48, kvHeads: 8,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 0.70 },
        { id: 'nemotron-3-ultra-550b', group: 'MoE', label: 'Nemotron-3 Ultra 550B',     totalB: 550,  activeB: 55,   arch: 'moe',   layers: 80, kvHeads: 8,  headDim: 128, mlaRatio: 1,    cloudUsdPer1M: 1.80 },
        { id: 'deepseek-v3-r1-671b', group: 'MoE',   label: 'DeepSeek V3/R1 671B (MLA)', totalB: 671,  activeB: 37,   arch: 'moe',   layers: 61, kvHeads: 8,  headDim: 128, mlaRatio: 0.28, cloudUsdPer1M: 2.10 },
    ];

    const WEIGHT_QUANTS = [
        { id: 'fp16', label: 'FP16',       bytesPerParam: 2.0 },
        { id: 'fp8',  label: 'FP8 / Q8',   bytesPerParam: 1.05 },
        { id: 'q6k',  label: 'Q6_K',       bytesPerParam: 0.82 },
        { id: 'int4', label: 'INT4 / AWQ', bytesPerParam: 0.56 },
    ];

    const KV_QUANTS = [
        { id: 'fp16', label: 'FP16',     kvBytes: 2.0 },
        { id: 'fp8',  label: 'FP8 / Q8', kvBytes: 1.0 },
    ];

    const HARDWARE = [
        // Consumer & Workstation
        { id: 'rtx-a4000-laptop', group: 'Consumer & Workstation', label: 'RTX A4000 Laptop (8 Go)',        vramGb: 8,   ramGb: 64,  unified: false, bwVram: 384,  bwRam: 51,  tflops: 38,   hasFp8: false, watts: 110,  capexUsd: 2200,  cloudGpuHr: 0.25, link: 'pcie' },
        { id: 'rtx-3090',         group: 'Consumer & Workstation', label: 'RTX 3090 (24 Go)',               vramGb: 24,  ramGb: 64,  unified: false, bwVram: 936,  bwRam: 55,  tflops: 142,  hasFp8: false, watts: 350,  capexUsd: 1100,  cloudGpuHr: 0.35, link: 'pcie' },
        { id: 'rtx-4090',         group: 'Consumer & Workstation', label: 'RTX 4090 (24 Go)',               vramGb: 24,  ramGb: 64,  unified: false, bwVram: 1008, bwRam: 64,  tflops: 165,  hasFp8: true,  watts: 450,  capexUsd: 2200,  cloudGpuHr: 0.55, link: 'pcie' },
        { id: 'rtx-5090',         group: 'Consumer & Workstation', label: 'RTX 5090 (32 Go)',               vramGb: 32,  ramGb: 64,  unified: false, bwVram: 1792, bwRam: 80,  tflops: 209,  hasFp8: true,  watts: 575,  capexUsd: 2800,  cloudGpuHr: 0.85, link: 'pcie' },
        { id: 'rtx-6000-ada',     group: 'Consumer & Workstation', label: 'RTX 6000 Ada (48 Go)',           vramGb: 48,  ramGb: 128, unified: false, bwVram: 960,  bwRam: 80,  tflops: 364,  hasFp8: true,  watts: 300,  capexUsd: 7200,  cloudGpuHr: 1.10, link: 'pcie' },
        { id: 'rtx-pro-6000',     group: 'Consumer & Workstation', label: 'RTX PRO 6000 (96 Go)',           vramGb: 96,  ramGb: 128, unified: false, bwVram: 1792, bwRam: 100, tflops: 450,  hasFp8: true,  watts: 600,  capexUsd: 9500,  cloudGpuHr: 1.65, link: 'pcie' },
        // Datacenter NVIDIA & AMD
        { id: 'l4',               group: 'Datacenter NVIDIA & AMD',  label: 'NVIDIA L4 (24 Go)',              vramGb: 24,  ramGb: 64,  unified: false, bwVram: 300,  bwRam: 64,  tflops: 121,  hasFp8: true,  watts: 72,   capexUsd: 2800,  cloudGpuHr: 0.60, link: 'pcie' },
        { id: 'l40s',             group: 'Datacenter NVIDIA & AMD',  label: 'NVIDIA L40S (48 Go)',            vramGb: 48,  ramGb: 128, unified: false, bwVram: 864,  bwRam: 80,  tflops: 362,  hasFp8: true,  watts: 350,  capexUsd: 9000,  cloudGpuHr: 1.15, link: 'pcie' },
        { id: 'a100-40',          group: 'Datacenter NVIDIA & AMD',  label: 'NVIDIA A100 (40 Go HBM2e)',      vramGb: 40,  ramGb: 128, unified: false, bwVram: 1555, bwRam: 100, tflops: 312,  hasFp8: false, watts: 400,  capexUsd: 10500, cloudGpuHr: 1.30, link: 'nvlink' },
        { id: 'a100-80',          group: 'Datacenter NVIDIA & AMD',  label: 'NVIDIA A100 (80 Go HBM2e)',      vramGb: 80,  ramGb: 256, unified: false, bwVram: 2039, bwRam: 120, tflops: 312,  hasFp8: false, watts: 400,  capexUsd: 15500, cloudGpuHr: 1.65, link: 'nvlink' },
        { id: 'h100-pcie',        group: 'Datacenter NVIDIA & AMD',  label: 'NVIDIA H100 PCIe (80 Go)',       vramGb: 80,  ramGb: 256, unified: false, bwVram: 2000, bwRam: 120, tflops: 756,  hasFp8: true,  watts: 350,  capexUsd: 26000, cloudGpuHr: 2.40, link: 'pcie' },
        { id: 'h100-sxm',         group: 'Datacenter NVIDIA & AMD',  label: 'NVIDIA H100 SXM (80 Go)',        vramGb: 80,  ramGb: 256, unified: false, bwVram: 3350, bwRam: 150, tflops: 989,  hasFp8: true,  watts: 700,  capexUsd: 31000, cloudGpuHr: 2.95, link: 'nvlink' },
        { id: 'h200-sxm',         group: 'Datacenter NVIDIA & AMD',  label: 'NVIDIA H200 SXM (141 Go)',       vramGb: 141, ramGb: 256, unified: false, bwVram: 4800, bwRam: 150, tflops: 989,  hasFp8: true,  watts: 700,  capexUsd: 38000, cloudGpuHr: 3.75, link: 'nvlink' },
        { id: 'b200-sxm',         group: 'Datacenter NVIDIA & AMD',  label: 'NVIDIA B200 SXM (192 Go)',       vramGb: 192, ramGb: 512, unified: false, bwVram: 8000, bwRam: 200, tflops: 2250, hasFp8: true,  watts: 1000, capexUsd: 46000, cloudGpuHr: 5.20, link: 'nvlink' },
        { id: 'mi300x',           group: 'Datacenter NVIDIA & AMD',  label: 'AMD MI300X (192 Go HBM3)',       vramGb: 192, ramGb: 512, unified: false, bwVram: 5300, bwRam: 200, tflops: 1307, hasFp8: true,  watts: 750,  capexUsd: 22000, cloudGpuHr: 2.60, link: 'nvlink' },
        // Apple Silicon
        { id: 'm4-max-128',       group: 'Apple Silicon (unifié)',   label: 'MacBook / Studio M4 Max (128 Go → 96 Go GPU)',  vramGb: 96,  ramGb: 32, unified: true, bwVram: 546, bwRam: 546, tflops: 36, hasFp8: false, watts: 120, capexUsd: 4800,  cloudGpuHr: 0, link: 'unified' },
        { id: 'm3-ultra-192',     group: 'Apple Silicon (unifié)',   label: 'Mac Studio M3 Ultra (192 Go → 160 Go GPU)',     vramGb: 160, ramGb: 32, unified: true, bwVram: 800, bwRam: 800, tflops: 54, hasFp8: false, watts: 180, capexUsd: 6800,  cloudGpuHr: 0, link: 'unified' },
        { id: 'm3-ultra-512',     group: 'Apple Silicon (unifié)',   label: 'Mac Studio M3 Ultra (512 Go → 448 Go GPU)',     vramGb: 448, ramGb: 64, unified: true, bwVram: 800, bwRam: 800, tflops: 54, hasFp8: false, watts: 220, capexUsd: 10800, cloudGpuHr: 0, link: 'unified' },
    ];

    const GPU_COUNTS = [1, 2, 4, 8, 16];
    const CTX_OPTIONS = [4, 8, 16, 32, 64, 128];

    const state = {
        m: 'llama-3.3-70b',
        q: 'int4',
        kvq: 'fp8',
        ctx: 32,
        b: 4,
        hw: 'a100-80',
        n: 1,
        vol: 120, // M tok / mois
        cloudMode: 'ondemand', // 'ondemand' | 'dedicated'
        // Hypothèses FinOps éditables
        kwhUsd: 0.22,
        apiPriceOverride: null, // null = tarif du modèle
        amortMonths: 36,
        pue: 1.2,
        // Custom model
        cmTotal: 32,
        cmActive: 32,
        cmLayers: 64,
        cmKvHeads: 8,
        // Custom GPU
        cgVram: 80,
        cgBw: 2000,
        cgTflops: 500,
        cgWatts: 400,
        cgCapex: 15000,
    };

    function getActiveModel() {
        if (state.m === 'custom') {
            const totalB = Math.max(0.5, Number(state.cmTotal) || 32);
            const activeB = Math.max(0.5, Math.min(totalB, Number(state.cmActive) || totalB));
            const layers = Math.max(1, Math.round(Number(state.cmLayers) || 64));
            const kvHeads = Math.max(1, Math.round(Number(state.cmKvHeads) || 8));
            return {
                id: 'custom',
                label: `Custom ${totalB}B${activeB < totalB ? `-A${activeB}B (MoE)` : ' (Dense)'}`,
                totalB,
                activeB,
                arch: activeB < totalB ? 'moe' : 'dense',
                layers,
                kvHeads,
                headDim: 128,
                mlaRatio: 1,
                cloudUsdPer1M: state.apiPriceOverride !== null ? state.apiPriceOverride : 0.80,
            };
        }
        return MODELS.find(x => x.id === state.m) || MODELS[8];
    }

    function getActiveGpu() {
        if (state.hw === 'custom') {
            const vramGb = Math.max(4, Number(state.cgVram) || 80);
            const bwVram = Math.max(50, Number(state.cgBw) || 2000);
            const tflops = Math.max(10, Number(state.cgTflops) || 500);
            const watts = Math.max(30, Number(state.cgWatts) || 400);
            const capexUsd = Math.max(500, Number(state.cgCapex) || 15000);
            return {
                id: 'custom',
                label: `GPU Custom (${vramGb} Go)`,
                vramGb,
                ramGb: 128,
                unified: false,
                bwVram,
                bwRam: 100,
                tflops,
                hasFp8: true,
                watts,
                capexUsd,
                cloudGpuHr: Math.max(0.3, Number((capexUsd / 9000).toFixed(2))),
                link: 'pcie',
            };
        }
        return HARDWARE.find(x => x.id === state.hw) || HARDWARE[2];
    }

    function parseHashParams() {
        const hash = window.location.hash || '';
        const qIdx = hash.indexOf('?');
        if (qIdx === -1) return;
        const params = new URLSearchParams(hash.slice(qIdx + 1));
        const m = params.get('m');
        if (m && (m === 'custom' || MODELS.some(x => x.id === m))) state.m = m;
        const q = params.get('q');
        if (q && WEIGHT_QUANTS.some(x => x.id === q)) state.q = q;
        const kvq = params.get('kvq');
        if (kvq && KV_QUANTS.some(x => x.id === kvq)) state.kvq = kvq;
        const hw = params.get('hw');
        if (hw && (hw === 'custom' || HARDWARE.some(x => x.id === hw))) state.hw = hw;
        const n = Number(params.get('n'));
        if (GPU_COUNTS.includes(n)) state.n = n;
        const ctx = Number(params.get('ctx'));
        if (CTX_OPTIONS.includes(ctx)) state.ctx = ctx;
        const b = Number(params.get('b'));
        if (b >= 1 && b <= 64) state.b = b;
        const vol = Number(params.get('vol'));
        if (vol >= 5 && vol <= 1000) state.vol = vol;
        const cm = params.get('cm');
        if (cm === 'ondemand' || cm === 'dedicated') state.cloudMode = cm;
    }

    function syncHashParams() {
        if (!window.location.hash.startsWith('#llm-calculator')) return;
        const qs = new URLSearchParams({
            m: state.m,
            q: state.q,
            kvq: state.kvq,
            ctx: String(state.ctx),
            b: String(state.b),
            hw: state.hw,
            n: String(state.n),
            vol: String(state.vol),
            cm: state.cloudMode,
        }).toString();
        try {
            window.history.replaceState(null, '', `#llm-calculator?${qs}`);
        } catch (_) {}
    }

    function updateSliderVisual(el) {
        if (!el) return;
        const min = Number(el.min) || 0;
        const max = Number(el.max) || 100;
        const val = Number(el.value) || 0;
        const pct = ((val - min) / Math.max(1, max - min)) * 100;
        el.style.setProperty('--range-pct', `${pct.toFixed(1)}%`);
    }

    function compute() {
        const model = getActiveModel();
        const wQuant = WEIGHT_QUANTS.find(x => x.id === state.q) || WEIGHT_QUANTS[3];
        const kvQuant = KV_QUANTS.find(x => x.id === state.kvq) || KV_QUANTS[1];
        const gpu = getActiveGpu();
        const nGpus = gpu.unified ? 1 : state.n;

        // Scaling Tensor Parallelism réaliste (All-Reduce)
        const tpPenalty = nGpus === 1
            ? 1.0
            : (gpu.link === 'nvlink'
                ? Math.max(0.76, 1 - 0.04 * Math.log2(nGpus))
                : Math.max(0.45, 1 - 0.13 * Math.log2(nGpus)));

        const totalVramGb = gpu.vramGb * nGpus;
        const totalRamGb = gpu.unified ? 0 : gpu.ramGb * Math.max(1, Math.min(4, Math.ceil(nGpus / 2)));
        const usableRamGb = gpu.unified ? 0 : totalRamGb * 0.85;
        const aggBwVram = gpu.bwVram * nGpus * tpPenalty;
        const aggBwRam = gpu.bwRam * (nGpus > 1 ? Math.min(2, nGpus / 2) : 1);
        const rawPeakTflops = gpu.tflops * (wQuant.id === 'fp8' && gpu.hasFp8 ? 1.5 : 1.0) * nGpus * tpPenalty;
        const chassisCostUsd = gpu.unified ? 0 : (nGpus === 1 ? 1500 : 4000);
        const nodeCapexUsd = gpu.capexUsd * nGpus + chassisCostUsd;
        const nodeWatts = gpu.watts * nGpus + (gpu.unified ? 0 : 120 + nGpus * 20);
        const cloudNodeHr = gpu.cloudGpuHr > 0 ? gpu.cloudGpuHr * nGpus : 0;

        // Mémoire requise
        const weightsGb = model.totalB * wQuant.bytesPerParam;
        const activeBytesGb = model.activeB * wQuant.bytesPerParam;
        const kvGb = (2 * model.layers * model.kvHeads * model.headDim * (state.ctx * 1024) * state.b * kvQuant.kvBytes * (model.mlaRatio || 1)) / (1024 ** 3);
        const overheadGb = Math.max(1.2, model.activeB * 0.08 + state.b * 0.15 + (nGpus - 1) * 0.6);
        const totalGb = weightsGb + kvGb + overheadGb;

        let status = 'ok';
        let statusText = gpu.unified
            ? '100 % en Mémoire Unifiée — Débit maximal'
            : `100 % en VRAM (${nGpus}× GPU) — Débit maximal`;
        let effectiveBw = aggBwVram;
        let isOom = false;

        if (totalGb > totalVramGb) {
            const fitsHybrid = !gpu.unified
                && totalGb <= (totalVramGb + usableRamGb)
                && (kvGb + overheadGb + 1.5) < totalVramGb;

            if (fitsHybrid) {
                status = 'warn';
                const vramForWeights = Math.max(0.5, totalVramGb - kvGb - overheadGb);
                if (model.arch === 'moe') {
                    statusText = 'Hybride VRAM + RAM (MoE) — Experts froids offloadés sur CPU';
                    const vramShare = Math.max(0.15, Math.min(0.85, vramForWeights / Math.max(1, activeBytesGb * 1.5)));
                    effectiveBw = 1 / ((vramShare / aggBwVram) + ((1 - vramShare) / aggBwRam));
                } else {
                    statusText = 'Offload partiel CPU/RAM (Dense) — Goulot PCIe / DDR';
                    const vramShare = Math.max(0.05, Math.min(0.9, vramForWeights / Math.max(1, weightsGb)));
                    effectiveBw = 1 / ((vramShare / aggBwVram) + ((1 - vramShare) / aggBwRam));
                }
            } else {
                status = 'oom';
                isOom = true;
                const poolLabel = gpu.unified
                    ? `${totalVramGb} Go unifié max`
                    : `${totalVramGb} Go VRAM + ${Math.round(usableRamGb)} Go RAM`;
                statusText = `OOM — ${totalGb.toFixed(1)} Go requis (${poolLabel})`;
                effectiveBw = aggBwRam;
            }
        }

        // Suggestions en cas d'OOM (multiplier nGpus si possible)
        let fixAction = null;
        if (isOom && !gpu.unified) {
            const nextN = GPU_COUNTS.find(c => c > nGpus && (gpu.vramGb * c) >= totalGb);
            if (nextN) fixAction = { type: 'n', value: nextN, label: `Passer en ${nextN}× ${gpu.label.split(' (')[0]} →` };
        }

        // Roofline
        const ridgePoint = (rawPeakTflops * 1000) / Math.max(1, effectiveBw);
        const kvReadGb = kvGb * 0.5;
        const stepReadGb = Math.max(0.1, activeBytesGb + kvReadGb);
        const aiDecode = (2 * model.activeB * state.b) / stepReadGb;
        const aiPrefill = (2 * model.activeB * 2048) / Math.max(0.1, activeBytesGb);

        const memTpsTotal = (effectiveBw / stepReadGb) * state.b * 0.65;
        const computeTpsTotal = ((rawPeakTflops * 1000) / (2 * model.activeB)) * 0.50;
        const totalTps = isOom ? 0 : Math.max(0.2, Math.min(memTpsTotal, computeTpsTotal));
        const perUserTps = isOom ? 0 : totalTps / state.b;
        const decodeRegime = aiDecode < ridgePoint ? 'Memory-bound' : 'Compute-bound';

        const prefillMemTps = (effectiveBw / Math.max(0.1, activeBytesGb)) * 2048 * 0.65;
        const prefillCompTps = ((rawPeakTflops * 1000) / (2 * model.activeB)) * 0.45;
        const prefillTps = isOom ? 0 : Math.max(12, Math.min(prefillMemTps, prefillCompTps));
        const ttft2kMs = isOom ? 0 : Math.round((2048 / prefillTps) * 1000);

        // FinOps & TCO 3 voies
        const apiPrice = state.apiPriceOverride !== null ? state.apiPriceOverride : model.cloudUsdPer1M;
        const monthlyApiUsd = state.vol * apiPrice;
        let nodesNeeded = 1;
        let activeHoursMonth = 0;
        let utilizationPct = 0;
        let monthlyKwh = 0;
        let monthlyElecUsd = 0;
        let totalCapexUsd = nodeCapexUsd;
        let monthlyAmortUsd = nodeCapexUsd / Math.max(1, state.amortMonths);
        let monthlyOnPremUsd = 0;
        let monthlyCloudGpuUsd = 0;
        let breakEvenMonths = Infinity;

        if (!isOom) {
            activeHoursMonth = ((state.vol * 1e6) / Math.max(0.2, totalTps)) / 3600;
            nodesNeeded = Math.max(1, Math.ceil(activeHoursMonth / 650));
            const activePerNode = activeHoursMonth / nodesNeeded;
            const idlePerNode = Math.max(0, 730 - activePerNode);
            utilizationPct = Math.min(100, (activePerNode / 730) * 100);

            monthlyKwh = nodesNeeded * ((activePerNode * nodeWatts + idlePerNode * nodeWatts * 0.18) * state.pue) / 1000;
            monthlyElecUsd = monthlyKwh * state.kwhUsd;
            totalCapexUsd = nodeCapexUsd * nodesNeeded;
            monthlyAmortUsd = totalCapexUsd / Math.max(1, state.amortMonths);
            monthlyOnPremUsd = monthlyAmortUsd + monthlyElecUsd;

            if (cloudNodeHr > 0) {
                monthlyCloudGpuUsd = state.cloudMode === 'dedicated'
                    ? cloudNodeHr * 730 * nodesNeeded
                    : cloudNodeHr * activeHoursMonth;
            }
            const monthlySavings = monthlyApiUsd - monthlyElecUsd;
            breakEvenMonths = monthlySavings > 10 ? (totalCapexUsd / monthlySavings) : Infinity;
        }

        return {
            model, wQuant, kvQuant, gpu, nGpus, tpPenalty,
            totalVramGb, weightsGb, kvGb, overheadGb, totalGb,
            status, statusText, isOom, fixAction,
            effectiveBw, rawPeakTflops, ridgePoint, aiDecode, aiPrefill,
            totalTps, perUserTps, decodeRegime, prefillTps, ttft2kMs,
            apiPrice, monthlyApiUsd, cloudNodeHr, monthlyCloudGpuUsd,
            nodesNeeded, activeHoursMonth, utilizationPct,
            monthlyKwh, monthlyElecUsd, totalCapexUsd, monthlyAmortUsd, monthlyOnPremUsd, breakEvenMonths,
        };
    }

    function renderRooflineSvg(res) {
        const W = 580, H = 228;
        const padL = 56, padR = 22, padT = 24, padB = 40;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;

        const minAi = 0.5, maxAi = 4096;
        const minPerf = 0.5, maxPerf = 30000;
        const minX = Math.log10(minAi), maxX = Math.log10(maxAi);
        const minY = Math.log10(minPerf), maxY = Math.log10(maxPerf);

        const sx = v => padL + ((Math.log10(Math.max(minAi, Math.min(maxAi, v))) - minX) / (maxX - minX)) * plotW;
        const sy = v => padT + plotH - ((Math.log10(Math.max(minPerf, Math.min(maxPerf, v))) - minY) / (maxY - minY)) * plotH;

        const peak = Math.min(maxPerf * 0.9, res.rawPeakTflops);
        const bwTflops = ai => Math.min(peak, (res.effectiveBw * ai) / 1000);

        const startX = sx(minAi), startY = sy(bwTflops(minAi));
        const endX = sx(maxAi), endY = sy(bwTflops(maxAi));
        const ridgeInChart = res.ridgePoint <= maxAi;
        const ridgeX = sx(res.ridgePoint);
        const ridgeY = sy(bwTflops(Math.min(maxAi, res.ridgePoint)));

        const linePath = ridgeInChart
            ? `M ${startX.toFixed(1)} ${startY.toFixed(1)} L ${ridgeX.toFixed(1)} ${ridgeY.toFixed(1)} L ${endX.toFixed(1)} ${endY.toFixed(1)}`
            : `M ${startX.toFixed(1)} ${startY.toFixed(1)} L ${endX.toFixed(1)} ${endY.toFixed(1)}`;
        const areaPath = `${linePath} L ${endX.toFixed(1)} ${(H - padB).toFixed(1)} L ${startX.toFixed(1)} ${(H - padB).toFixed(1)} Z`;

        const decX = sx(res.aiDecode), decY = sy(bwTflops(res.aiDecode));
        const preX = sx(res.aiPrefill), preY = sy(bwTflops(res.aiPrefill));

        const xTicks = [1, 4, 16, 64, 256, 1024, 4096];
        const yTicks = [1, 10, 100, 1000, 10000];

        const decLabelRight = decX < W - 150;
        const decLabelX = decLabelRight ? decX + 10 : decX - 10;
        const decAnchor = decLabelRight ? 'start' : 'end';
        const decLabelY = decY > H - padB - 24 ? decY - 10 : Math.max(padT + 20, decY + 4);

        const preLabelLeft = preX > padL + 130;
        const preLabelX = preLabelLeft ? preX - 10 : preX + 10;
        const preAnchor = preLabelLeft ? 'end' : 'start';
        const preLabelY = Math.min(H - padB - 14, preY + 18);

        return `
        <svg viewBox="0 0 ${W} ${H}" class="calc-roofline-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Courbe Roofline">
            <defs>
                <linearGradient id="roofAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#6fc3d4" stop-opacity="0.18"/>
                    <stop offset="100%" stop-color="#6fc3d4" stop-opacity="0.01"/>
                </linearGradient>
            </defs>
            ${yTicks.map(t => `<line x1="${padL}" y1="${sy(t).toFixed(1)}" x2="${W - padR}" y2="${sy(t).toFixed(1)}" stroke="rgba(148,163,184,0.1)" stroke-dasharray="3,4"/>
                <text x="${padL - 9}" y="${(sy(t) + 3).toFixed(1)}" fill="#64748b" font-size="9" font-family="monospace" text-anchor="end">${t >= 1000 ? `${t / 1000}K` : t}</text>`).join('')}
            ${xTicks.map(t => `<line x1="${sx(t).toFixed(1)}" y1="${padT}" x2="${sx(t).toFixed(1)}" y2="${H - padB}" stroke="rgba(148,163,184,0.06)"/>
                <text x="${sx(t).toFixed(1)}" y="${H - padB + 15}" fill="#64748b" font-size="9" font-family="monospace" text-anchor="middle">${t}</text>`).join('')}
            <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="rgba(148,163,184,0.3)"/>
            <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="rgba(148,163,184,0.3)"/>

            <path d="${areaPath}" fill="url(#roofAreaGrad)"/>
            <path d="${linePath}" fill="none" stroke="#6fc3d4" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>

            ${ridgeInChart ? `
                <line x1="${ridgeX.toFixed(1)}" y1="${ridgeY.toFixed(1)}" x2="${ridgeX.toFixed(1)}" y2="${H - padB}" stroke="rgba(111,195,212,0.38)" stroke-dasharray="4,4"/>
                <circle cx="${ridgeX.toFixed(1)}" cy="${ridgeY.toFixed(1)}" r="3.5" fill="#6fc3d4"/>
                <text x="${Math.min(W - 95, Math.max(padL + 65, ridgeX)).toFixed(1)}" y="${Math.max(15, ridgeY - 9).toFixed(1)}" fill="#6fc3d4" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="middle">Ridge ${Math.round(res.ridgePoint)} FLOP/B</text>
                <text x="${Math.max(padL + 58, (padL + ridgeX) / 2).toFixed(1)}" y="${padT + 11}" fill="rgba(148,163,184,0.36)" font-size="8.5" font-family="monospace" letter-spacing="1" text-anchor="middle">MEMORY-BOUND</text>
                ${(endX - ridgeX) > 90 ? `<text x="${((ridgeX + endX) / 2).toFixed(1)}" y="${padT + 11}" fill="rgba(148,163,184,0.36)" font-size="8.5" font-family="monospace" letter-spacing="1" text-anchor="middle">COMPUTE-BOUND</text>` : ''}
            ` : `
                <text x="${(padL + plotW / 2).toFixed(1)}" y="${padT + 11}" fill="rgba(251,191,36,0.58)" font-size="8.5" font-family="monospace" letter-spacing="1" text-anchor="middle">MEMORY-BOUND (Ridge ${Math.round(res.ridgePoint)} FLOP/B hors échelle)</text>
            `}

            ${!res.isOom ? `
                <circle cx="${decX.toFixed(1)}" cy="${decY.toFixed(1)}" r="6" fill="#f87171" stroke="#080b12" stroke-width="2"/>
                <text x="${decLabelX.toFixed(1)}" y="${decLabelY.toFixed(1)}" fill="#fca5a5" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="${decAnchor}">Decode · ${res.aiDecode.toFixed(1)} FLOP/B</text>
                <circle cx="${preX.toFixed(1)}" cy="${preY.toFixed(1)}" r="6" fill="#34d399" stroke="#080b12" stroke-width="2"/>
                <text x="${preLabelX.toFixed(1)}" y="${preLabelY.toFixed(1)}" fill="#6ee7b7" font-size="9.5" font-family="monospace" font-weight="700" text-anchor="${preAnchor}">Prefill 2K</text>
            ` : ''}

            <text x="${(padL + plotW / 2).toFixed(1)}" y="${H - 7}" fill="#94a3b8" font-size="9.5" font-family="monospace" text-anchor="middle">Intensité arithmétique (FLOP / Byte)</text>
            <text x="15" y="${(padT + plotH / 2).toFixed(1)}" fill="#94a3b8" font-size="9.5" font-family="monospace" text-anchor="middle" transform="rotate(-90 15 ${(padT + plotH / 2).toFixed(1)})">TFLOP/s</text>
        </svg>`;
    }

    function updateHwSpecTags(res) {
        const el = document.getElementById('calc-hw-specs');
        if (!el) return;
        const linkLabel = res.gpu.unified ? 'Unifié' : (res.nGpus === 1 ? 'Single GPU' : (res.gpu.link === 'nvlink' ? `NVLink (${Math.round(res.tpPenalty * 100)}% eff.)` : `PCIe (${Math.round(res.tpPenalty * 100)}% eff.)`));
        el.innerHTML = `
            <span class="calc-spec-tag">${res.totalVramGb} Go ${res.gpu.unified ? 'unifié' : 'VRAM'}</span>
            <span class="calc-spec-tag">${Math.round(res.effectiveBw)} Go/s eff.</span>
            <span class="calc-spec-tag">${Math.round(res.rawPeakTflops)} TF</span>
            <span class="calc-spec-tag">${linkLabel}</span>
        `;
    }

    function updateCustomVisibility() {
        const cmBox = document.getElementById('calc-custom-model-box');
        const cgBox = document.getElementById('calc-custom-gpu-box');
        if (cmBox) cmBox.hidden = state.m !== 'custom';
        if (cgBox) cgBox.hidden = state.hw !== 'custom';

        const gpu = getActiveGpu();
        const gpuCountWrap = document.getElementById('calc-gpu-count-chips');
        if (gpuCountWrap) {
            gpuCountWrap.querySelectorAll('.calc-chip').forEach(btn => {
                const cnt = Number(btn.dataset.n);
                const disabled = gpu.unified && cnt > 1;
                btn.disabled = disabled;
                btn.classList.toggle('active', cnt === (gpu.unified ? 1 : state.n));
            });
        }
    }

    function updateUI() {
        const res = compute();
        const out = document.getElementById('calc-results-root');
        if (!out) return;

        updateHwSpecTags(res);
        updateCustomVisibility();

        const maxBar = Math.max(res.totalGb, res.totalVramGb, 1);
        const wPct = (res.weightsGb / maxBar) * 100;
        const kvPct = (res.kvGb / maxBar) * 100;
        const ovPct = (res.overheadGb / maxBar) * 100;
        const vramMarkerPct = Math.min(100, (res.totalVramGb / maxBar) * 100);
        const markerAlignClass = vramMarkerPct > 84 ? 'align-right' : (vramMarkerPct < 16 ? 'align-left' : '');

        const freeVramGb = Math.max(0, res.totalVramGb - res.totalGb);
        const memPillText = res.totalGb <= res.totalVramGb
            ? `Marge libre : ${freeVramGb.toFixed(1)} Go`
            : `Dépassement : +${(res.totalGb - res.totalVramGb).toFixed(1)} Go`;

        const beLabel = res.isOom
            ? '—'
            : (Number.isFinite(res.breakEvenMonths)
                ? (res.breakEvenMonths <= 60 ? `${res.breakEvenMonths.toFixed(1)} mois` : '> 5 ans')
                : 'API opt.');

        const kvLabel = res.model.mlaRatio < 1 ? 'KV-cache MLA' : 'KV-cache GQA';

        // TCO 3 voies
        const hasCloudGpu = res.cloudNodeHr > 0 && !res.isOom;
        const costs = [
            { id: 'api', label: `API Cloud ($${res.apiPrice.toFixed(2)}/1M · ${state.vol}M tok)`, val: res.monthlyApiUsd, cls: 'cloud' },
            ...(hasCloudGpu ? [{ id: 'gpu', label: `GPU Cloud ${state.cloudMode === 'dedicated' ? '24/7' : `à la demande (${res.activeHoursMonth.toFixed(0)}h)`}`, val: res.monthlyCloudGpuUsd, cls: 'cloudgpu' }] : []),
            { id: 'onprem', label: `On-Prem (${res.nodesNeeded > 1 ? `${res.nodesNeeded}× nœuds · ` : ''}amorti ${state.amortMonths}m + élec.)`, val: res.isOom ? 0 : res.monthlyOnPremUsd, cls: 'onprem' },
        ];
        const validCosts = costs.filter(c => c.val > 0);
        const winnerId = validCosts.length ? validCosts.reduce((a, b) => (a.val <= b.val ? a : b)).id : '';
        const maxCost = Math.max(...costs.map(c => c.val), 1);

        const winnerLabel = winnerId === 'api' ? 'Option moins chère : API Cloud'
            : (winnerId === 'gpu' ? 'Option moins chère : GPU Cloud'
                : (winnerId === 'onprem' ? 'Option moins chère : On-Prem' : 'Hardware insuffisant'));

        out.innerHTML = `
            <div class="calc-status-banner ${res.status}">
                <div class="calc-status-left">
                    <span class="calc-status-dot"></span>
                    <strong>${res.statusText}</strong>
                </div>
                <div class="calc-status-meta">
                    <span>${res.totalGb.toFixed(1)} Go / ${res.totalVramGb} Go ${res.gpu.unified ? 'unifié' : 'VRAM'}</span>
                    ${res.fixAction ? `<button type="button" class="calc-fix-btn" data-fix-n="${res.fixAction.value}">${res.fixAction.label}</button>` : ''}
                </div>
            </div>

            <div class="calc-kpi-grid">
                <div class="calc-kpi">
                    <span>Débit decode</span>
                    <strong>${res.isOom ? 'OOM' : `${res.perUserTps.toFixed(1)} <em>tok/s</em>`}</strong>
                    <small>${res.isOom ? 'Mémoire insuffisante' : (state.b > 1 ? `${Math.round(res.totalTps)} tok/s total · ${res.decodeRegime}` : res.decodeRegime)}</small>
                </div>
                <div class="calc-kpi accent-violet">
                    <span>TTFT (prompt 2K)</span>
                    <strong>${res.isOom ? '—' : (res.ttft2kMs >= 1000 ? `${(res.ttft2kMs / 1000).toFixed(2)} s` : `${res.ttft2kMs} ms`)}</strong>
                    <small>${res.isOom ? 'Phase Prefill' : `${Math.round(res.prefillTps)} tok/s prefill`}</small>
                </div>
                <div class="calc-kpi accent-amber">
                    <span>API Cloud / mois</span>
                    <strong>$${Math.round(res.monthlyApiUsd).toLocaleString('en-US')}</strong>
                    <small>$${res.apiPrice.toFixed(2)} / 1M tok · ${state.vol}M</small>
                </div>
                <div class="calc-kpi accent-emerald">
                    <span>Break-even On-Prem</span>
                    <strong>${beLabel}</strong>
                    <small>${res.isOom ? 'Non applicable' : `${Math.round(res.monthlyKwh)} kWh · ${Math.round(res.utilizationPct)}% charge`}</small>
                </div>
            </div>

            <div class="calc-card">
                <div class="calc-card-head">
                    <h3>Empreinte Mémoire (${kvLabel} · ${res.kvQuant.label})</h3>
                    <span class="calc-card-pill">${memPillText}</span>
                </div>
                <div class="calc-mem-wrap">
                    <div class="calc-vram-marker ${markerAlignClass}" style="left:${vramMarkerPct.toFixed(1)}%">
                        <span>Limite ${res.totalVramGb} Go</span>
                    </div>
                    <div class="calc-mem-bar">
                        <span class="calc-mem-seg weights" style="width:${wPct.toFixed(1)}%"></span>
                        <span class="calc-mem-seg kv" style="width:${kvPct.toFixed(1)}%"></span>
                        <span class="calc-mem-seg overhead" style="width:${ovPct.toFixed(1)}%"></span>
                    </div>
                </div>
                <div class="calc-mem-legend">
                    <span><i style="background:#6fc3d4"></i>Poids (${res.wQuant.label}) : ${res.weightsGb.toFixed(1)} Go</span>
                    <span><i style="background:#8b7cf6"></i>${kvLabel} (${state.ctx}K × ${state.b}) : ${res.kvGb.toFixed(1)} Go</span>
                    <span><i style="background:#fbbf24"></i>Overhead : ${res.overheadGb.toFixed(1)} Go</span>
                </div>
            </div>

            <div class="calc-card">
                <div class="calc-card-head">
                    <h3>Modèle Roofline · ${res.nGpus > 1 ? `${res.nGpus}× ` : ''}${res.gpu.label.split(' (')[0]}</h3>
                    <span class="calc-card-pill">${Math.round(res.effectiveBw)} Go/s eff. · ${Math.round(res.rawPeakTflops)} TFLOP/s</span>
                </div>
                ${renderRooflineSvg(res)}
            </div>

            <div class="calc-card">
                <div class="calc-card-head">
                    <h3>Comparatif TCO Mensuel (3 voies)</h3>
                    <div class="calc-card-head-right">
                        ${res.cloudNodeHr > 0 ? `
                        <div class="calc-mini-toggle" role="group" aria-label="Mode de facturation GPU Cloud">
                            <button type="button" class="${state.cloudMode === 'ondemand' ? 'active' : ''}" data-cm="ondemand">On-demand</button>
                            <button type="button" class="${state.cloudMode === 'dedicated' ? 'active' : ''}" data-cm="dedicated">24/7</button>
                        </div>` : ''}
                        <span class="calc-card-pill">${winnerLabel}</span>
                    </div>
                </div>
                <div class="calc-tco-bars">
                    ${costs.map(c => {
                        const pct = c.val > 0 ? (c.val / maxCost) * 100 : 0;
                        const isWin = c.id === winnerId && c.val > 0;
                        return `
                        <div>
                            <div class="calc-tco-row-head">
                                <span>${c.label}${isWin ? ' <em class="calc-win-tag">MIN</em>' : ''}</span>
                                <strong>${c.val > 0 ? `$${Math.round(c.val).toLocaleString('en-US')} / mois` : 'OOM'}</strong>
                            </div>
                            <div class="calc-tco-track">
                                <div class="calc-tco-fill ${c.cls}" style="width:${pct.toFixed(1)}%"></div>
                            </div>
                        </div>`;
                    }).join('')}
                </div>
                <p class="calc-tco-note">
                    ${res.isOom
                        ? `<strong>Action requise :</strong> cette configuration dépasse la mémoire disponible. Augmentez le nombre de GPUs, passez en INT4/FP8 ou réduisez le contexte.`
                        : `<strong>CapEx :</strong> $${res.totalCapexUsd.toLocaleString('en-US')} (${res.nodesNeeded > 1 ? `${res.nodesNeeded} nœuds requis · ` : ''}châssis inclus, amorti $${Math.round(res.monthlyAmortUsd)}/mois sur ${state.amortMonths} mois) · <strong>Électricité (PUE ${state.pue}) :</strong> $${res.monthlyElecUsd.toFixed(0)}/mois (${Math.round(res.monthlyKwh)} kWh). ${res.model.arch === 'moe' ? `<strong>MoE :</strong> ${res.model.activeB}B actifs / ${res.model.totalB}B totaux lus par token.` : `<strong>Dense :</strong> ${res.model.totalB}B relus à chaque token.`}`
                    }
                </p>
            </div>
        `;

        const fixBtn = out.querySelector('[data-fix-n]');
        if (fixBtn) {
            fixBtn.addEventListener('click', () => {
                state.n = Number(fixBtn.dataset.fixN);
                updateUI();
            });
        }
        out.querySelectorAll('[data-cm]').forEach(btn => {
            btn.addEventListener('click', () => {
                state.cloudMode = btn.dataset.cm;
                updateUI();
            });
        });

        syncHashParams();
    }

    function buildGroupedOptions(list, selectedId) {
        const groups = {};
        list.forEach(item => {
            if (!groups[item.group]) groups[item.group] = [];
            groups[item.group].push(item);
        });
        return Object.entries(groups).map(([grp, items]) =>
            `<optgroup label="${grp}">${items.map(it =>
                `<option value="${it.id}" ${it.id === selectedId ? 'selected' : ''}>${it.label}</option>`
            ).join('')}</optgroup>`
        ).join('');
    }

    const LlmCalculator = {
        isInitialized: false,
        needsConfig: false,

        init: function () {
            const root = document.getElementById('llm-calc-controls');
            if (!root || this.isInitialized) return;
            this.isInitialized = true;
            parseHashParams();

            root.innerHTML = `
                <div class="calc-control-group">
                    <h2 class="calc-group-title">01 · Modèle &amp; Quantification</h2>
                    <div class="calc-field">
                        <label for="calc-model">Modèle cible</label>
                        <div class="calc-select-wrap">
                            <select id="calc-model" class="calc-select">
                                ${buildGroupedOptions(MODELS, state.m)}
                                <optgroup label="Personnalisé">
                                    <option value="custom" ${state.m === 'custom' ? 'selected' : ''}>Modèle personnalisé…</option>
                                </optgroup>
                            </select>
                        </div>
                    </div>
                    <div id="calc-custom-model-box" class="calc-custom-grid" ${state.m === 'custom' ? '' : 'hidden'}>
                        <label>Total (B)<input type="number" id="cm-total" min="0.5" max="2000" step="0.5" value="${state.cmTotal}"></label>
                        <label>Actifs (B)<input type="number" id="cm-active" min="0.5" max="2000" step="0.5" value="${state.cmActive}"></label>
                        <label>Couches<input type="number" id="cm-layers" min="1" max="256" step="1" value="${state.cmLayers}"></label>
                        <label>KV heads<input type="number" id="cm-kvh" min="1" max="128" step="1" value="${state.cmKvHeads}"></label>
                    </div>
                    <div class="calc-field">
                        <label>Quantification Poids</label>
                        <div class="calc-segmented" id="calc-quant-chips">
                            ${WEIGHT_QUANTS.map(q => `<button type="button" class="calc-chip ${q.id === state.q ? 'active' : ''}" data-q="${q.id}">${q.label}</button>`).join('')}
                        </div>
                    </div>
                    <div class="calc-field">
                        <label>Quantification KV-cache</label>
                        <div class="calc-segmented" id="calc-kvquant-chips">
                            ${KV_QUANTS.map(q => `<button type="button" class="calc-chip ${q.id === state.kvq ? 'active' : ''}" data-kvq="${q.id}">${q.label}</button>`).join('')}
                        </div>
                    </div>
                    <div class="calc-field">
                        <label>Contexte maximal <strong id="calc-ctx-val">${state.ctx}K</strong></label>
                        <div class="calc-segmented ctx-grid" id="calc-ctx-chips">
                            ${CTX_OPTIONS.map(c => `<button type="button" class="calc-chip ${c === state.ctx ? 'active' : ''}" data-ctx="${c}">${c}K</button>`).join('')}
                        </div>
                    </div>
                </div>

                <div class="calc-control-group">
                    <h2 class="calc-group-title">02 · Infrastructure &amp; Charge</h2>
                    <div class="calc-field">
                        <label for="calc-hw">Accélérateur / Machine</label>
                        <div class="calc-select-wrap">
                            <select id="calc-hw" class="calc-select">
                                ${buildGroupedOptions(HARDWARE, state.hw)}
                                <optgroup label="Personnalisé">
                                    <option value="custom" ${state.hw === 'custom' ? 'selected' : ''}>GPU personnalisé…</option>
                                </optgroup>
                            </select>
                        </div>
                        <div id="calc-hw-specs" class="calc-hw-specs"></div>
                    </div>
                    <div id="calc-custom-gpu-box" class="calc-custom-grid" ${state.hw === 'custom' ? '' : 'hidden'}>
                        <label>VRAM (Go)<input type="number" id="cg-vram" min="4" max="2048" step="4" value="${state.cgVram}"></label>
                        <label>BW (Go/s)<input type="number" id="cg-bw" min="50" max="20000" step="50" value="${state.cgBw}"></label>
                        <label>TFLOP/s<input type="number" id="cg-tf" min="10" max="10000" step="10" value="${state.cgTflops}"></label>
                        <label>TDP (W)<input type="number" id="cg-w" min="30" max="2000" step="10" value="${state.cgWatts}"></label>
                        <label class="span-2">Prix GPU ($)<input type="number" id="cg-capex" min="500" max="150000" step="500" value="${state.cgCapex}"></label>
                    </div>
                    <div class="calc-field">
                        <label>Nombre de GPUs</label>
                        <div class="calc-segmented" id="calc-gpu-count-chips">
                            ${GPU_COUNTS.map(cnt => `<button type="button" class="calc-chip ${cnt === state.n ? 'active' : ''}" data-n="${cnt}">${cnt}×</button>`).join('')}
                        </div>
                    </div>
                    <div class="calc-field">
                        <label for="calc-batch">Concurrence (batch) <strong id="calc-batch-val">${state.b} ${state.b > 1 ? 'users' : 'user'}</strong></label>
                        <input type="range" id="calc-batch" class="calc-range" min="1" max="64" step="1" value="${state.b}">
                        <div class="calc-range-scale"><span>1 user</span><span>32</span><span>64 users</span></div>
                    </div>
                    <div class="calc-field">
                        <label for="calc-vol">Volume mensuel <strong id="calc-vol-val">${state.vol}M tok/mois</strong></label>
                        <input type="range" id="calc-vol" class="calc-range" min="5" max="1000" step="5" value="${state.vol}">
                        <div class="calc-range-scale"><span>5M</span><span>500M</span><span>1B tok</span></div>
                    </div>
                    <details class="calc-finops-params">
                        <summary>Hypothèses FinOps (éditables)</summary>
                        <div class="calc-custom-grid">
                            <label>$/kWh<input type="number" id="fp-kwh" min="0.02" max="1" step="0.01" value="${state.kwhUsd}"></label>
                            <label>PUE<input type="number" id="fp-pue" min="1.0" max="2.5" step="0.05" value="${state.pue}"></label>
                            <label>Amort. (mois)<input type="number" id="fp-amort" min="12" max="72" step="6" value="${state.amortMonths}"></label>
                            <label>API $/1M (opt.)<input type="number" id="fp-api" min="0.01" max="20" step="0.05" placeholder="auto"></label>
                        </div>
                    </details>
                </div>
            `;

            const batchSlider = root.querySelector('#calc-batch');
            const volSlider = root.querySelector('#calc-vol');
            updateSliderVisual(batchSlider);
            updateSliderVisual(volSlider);

            root.querySelector('#calc-model').addEventListener('change', (e) => { state.m = e.target.value; updateUI(); });
            root.querySelector('#calc-hw').addEventListener('change', (e) => { state.hw = e.target.value; updateUI(); });

            batchSlider.addEventListener('input', (e) => {
                state.b = Number(e.target.value);
                root.querySelector('#calc-batch-val').textContent = `${state.b} ${state.b > 1 ? 'users' : 'user'}`;
                updateSliderVisual(e.target);
                updateUI();
            });
            volSlider.addEventListener('input', (e) => {
                state.vol = Number(e.target.value);
                root.querySelector('#calc-vol-val').textContent = `${state.vol}M tok/mois`;
                updateSliderVisual(e.target);
                updateUI();
            });

            root.querySelectorAll('#calc-quant-chips .calc-chip').forEach(btn => {
                btn.addEventListener('click', () => {
                    root.querySelectorAll('#calc-quant-chips .calc-chip').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    state.q = btn.dataset.q;
                    updateUI();
                });
            });
            root.querySelectorAll('#calc-kvquant-chips .calc-chip').forEach(btn => {
                btn.addEventListener('click', () => {
                    root.querySelectorAll('#calc-kvquant-chips .calc-chip').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    state.kvq = btn.dataset.kvq;
                    updateUI();
                });
            });
            root.querySelectorAll('#calc-ctx-chips .calc-chip').forEach(btn => {
                btn.addEventListener('click', () => {
                    root.querySelectorAll('#calc-ctx-chips .calc-chip').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    state.ctx = Number(btn.dataset.ctx);
                    root.querySelector('#calc-ctx-val').textContent = `${state.ctx}K`;
                    updateUI();
                });
            });
            root.querySelectorAll('#calc-gpu-count-chips .calc-chip').forEach(btn => {
                btn.addEventListener('click', () => {
                    if (btn.disabled) return;
                    state.n = Number(btn.dataset.n);
                    updateUI();
                });
            });

            // Custom model & GPU bindings
            const bindNum = (id, key, nullable = false) => {
                const el = root.querySelector(id);
                if (!el) return;
                el.addEventListener('input', () => {
                    if (nullable && el.value.trim() === '') {
                        state[key] = null;
                    } else {
                        const v = Number(el.value);
                        if (Number.isFinite(v) && v > 0) state[key] = v;
                    }
                    updateUI();
                });
            };
            bindNum('#cm-total', 'cmTotal');
            bindNum('#cm-active', 'cmActive');
            bindNum('#cm-layers', 'cmLayers');
            bindNum('#cm-kvh', 'cmKvHeads');
            bindNum('#cg-vram', 'cgVram');
            bindNum('#cg-bw', 'cgBw');
            bindNum('#cg-tf', 'cgTflops');
            bindNum('#cg-w', 'cgWatts');
            bindNum('#cg-capex', 'cgCapex');
            bindNum('#fp-kwh', 'kwhUsd');
            bindNum('#fp-pue', 'pue');
            bindNum('#fp-amort', 'amortMonths');
            bindNum('#fp-api', 'apiPriceOverride', true);

            const shareBtn = document.getElementById('calc-share-btn');
            if (shareBtn) {
                shareBtn.addEventListener('click', () => {
                    const url = window.location.href;
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(url).then(() => {
                            const old = shareBtn.textContent;
                            shareBtn.textContent = 'Lien copié !';
                            setTimeout(() => { shareBtn.textContent = old; }, 1600);
                        }).catch(() => {});
                    }
                });
            }

            const ogBtn = document.getElementById('calc-og-btn');
            if (ogBtn) {
                ogBtn.addEventListener('click', () => {
                    const res = compute();
                    const title = `${res.model.label} · ${res.wQuant.label} (${res.nGpus}× ${res.gpu.label.split(' (')[0]})`;
                    const metric = res.isOom
                        ? `OOM · ${res.totalGb.toFixed(1)} Go requis`
                        : `${res.totalGb.toFixed(1)} Go · ${res.perUserTps.toFixed(1)} tok/s · ${res.decodeRegime}`;
                    window.open(`/api/og?title=${encodeURIComponent(title)}&tag=ROOFLINE+%26+TCO&metric=${encodeURIComponent(metric)}`, '_blank', 'noopener,noreferrer');
                });
            }

            updateUI();
        }
    };

    window.LlmCalculator = LlmCalculator;
})();
