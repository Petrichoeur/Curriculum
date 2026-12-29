/* =========================================================================
   MODULE: LLM SIZING, ROOFLINE & FINOPS CALCULATOR
   Calculs first-principles : VRAM (poids + KV-cache GQA + overhead),
   courbe Roofline log-log SVG (memory-bound vs compute-bound),
   tok/s estimé, énergie mensuelle (PUE 1.2) et break-even Cloud vs On-Prem.
   ========================================================================= */

(function () {
    'use strict';

    const MODELS = [
        { id: 'llama-8b',      label: 'Llama 3.3 8B (Dense)',          totalB: 8,   activeB: 8,   arch: 'dense', layers: 32, kvHeads: 8,  headDim: 128, cloudUsdPer1M: 0.18 },
        { id: 'mistral-24b',   label: 'Mistral Small 24B (Dense)',     totalB: 24,  activeB: 24,  arch: 'dense', layers: 40, kvHeads: 8,  headDim: 128, cloudUsdPer1M: 0.35 },
        { id: 'llama-70b',     label: 'Llama 3.3 70B (Dense)',         totalB: 70,  activeB: 70,  arch: 'dense', layers: 80, kvHeads: 8,  headDim: 128, cloudUsdPer1M: 0.85 },
        { id: 'mistral-95b',   label: 'Mistral 5 Nano 95B-A7B (MoE)',  totalB: 95.2,activeB: 6.7, arch: 'moe',   layers: 28, kvHeads: 8,  headDim: 128, cloudUsdPer1M: 0.55 },
        { id: 'qwen-235b',     label: 'Qwen3 235B-A22B (MoE)',         totalB: 235, activeB: 22,  arch: 'moe',   layers: 94, kvHeads: 4,  headDim: 128, cloudUsdPer1M: 1.20 },
        { id: 'nemotron-550b', label: 'Nemotron-3 Ultra 550B (MoE)',   totalB: 550, activeB: 55,  arch: 'moe',   layers: 80, kvHeads: 8,  headDim: 128, cloudUsdPer1M: 2.00 },
        { id: 'deepseek-671b', label: 'DeepSeek R1 671B-A37B (MoE)',   totalB: 671, activeB: 37,  arch: 'moe',   layers: 61, kvHeads: 8,  headDim: 128, cloudUsdPer1M: 2.20 },
    ];

    const QUANTS = [
        { id: 'fp16', label: 'FP16',     bytesPerParam: 2.0,  kvBytes: 2.0 },
        { id: 'fp8',  label: 'FP8 / Q8', bytesPerParam: 1.05, kvBytes: 1.0 },
        { id: 'int4', label: 'INT4 / Q4',bytesPerParam: 0.56, kvBytes: 1.0 },
    ];

    const HARDWARE = [
        { id: 'laptop-8',    label: 'Laptop RTX A4000 (8 Go + 64 Go RAM)', vramGb: 8,   ramGb: 64,  bwVram: 384,  bwRam: 51,   tflops: 38,   watts: 110, capexUsd: 2200 },
        { id: 'rtx4090-1',   label: '1× RTX 4090 (24 Go)',                 vramGb: 24,  ramGb: 64,  bwVram: 1008, bwRam: 60,   tflops: 165,  watts: 420, capexUsd: 3200 },
        { id: 'rtx4090-2',   label: '2× RTX 4090 (48 Go)',                 vramGb: 48,  ramGb: 128, bwVram: 1850, bwRam: 60,   tflops: 310,  watts: 780, capexUsd: 5600 },
        { id: 'l40s-1',      label: '1× NVIDIA L40S (48 Go)',              vramGb: 48,  ramGb: 128, bwVram: 864,  bwRam: 80,   tflops: 362,  watts: 380, capexUsd: 9500 },
        { id: 'a100-1',      label: '1× NVIDIA A100 (80 Go HBM2e)',        vramGb: 80,  ramGb: 256, bwVram: 2039, bwRam: 120,  tflops: 312,  watts: 450, capexUsd: 16000 },
        { id: 'h100-2',      label: '2× NVIDIA H100 (160 Go HBM3)',        vramGb: 160, ramGb: 512, bwVram: 6400, bwRam: 200,  tflops: 1900, watts: 1450, capexUsd: 62000 },
        { id: 'mac-ultra',   label: 'Mac Studio M3 Ultra (192 Go unifié)', vramGb: 170, ramGb: 22,  bwVram: 800,  bwRam: 800,  tflops: 54,   watts: 180, capexUsd: 6800 },
    ];

    const state = {
        m: 'mistral-95b',
        q: 'int4',
        ctx: 32,
        b: 1,
        hw: 'laptop-8',
        vol: 60, // millions de tokens / mois
    };

    function parseHashParams() {
        const hash = window.location.hash || '';
        const qIdx = hash.indexOf('?');
        if (qIdx === -1) return;
        const params = new URLSearchParams(hash.slice(qIdx + 1));
        if (params.get('m') && MODELS.some(x => x.id === params.get('m'))) state.m = params.get('m');
        if (params.get('q') && QUANTS.some(x => x.id === params.get('q'))) state.q = params.get('q');
        if (params.get('hw') && HARDWARE.some(x => x.id === params.get('hw'))) state.hw = params.get('hw');
        const ctx = Number(params.get('ctx'));
        if ([4, 8, 16, 32, 64, 128].includes(ctx)) state.ctx = ctx;
        const b = Number(params.get('b'));
        if (b >= 1 && b <= 32) state.b = b;
        const vol = Number(params.get('vol'));
        if (vol >= 5 && vol <= 500) state.vol = vol;
    }

    function syncHashParams() {
        if (!window.location.hash.startsWith('#llm-calculator')) return;
        const qs = new URLSearchParams({
            m: state.m,
            q: state.q,
            ctx: String(state.ctx),
            b: String(state.b),
            hw: state.hw,
            vol: String(state.vol),
        }).toString();
        try {
            window.history.replaceState(null, '', `#llm-calculator?${qs}`);
        } catch (_) {}
    }

    function compute() {
        const model = MODELS.find(x => x.id === state.m) || MODELS[0];
        const quant = QUANTS.find(x => x.id === state.q) || QUANTS[2];
        const hw = HARDWARE.find(x => x.id === state.hw) || HARDWARE[0];

        const weightsGb = model.totalB * quant.bytesPerParam;
        const activeBytesGb = model.activeB * quant.bytesPerParam;
        // KV cache = 2 (K+V) * layers * kvHeads * headDim * ctx_tokens * batch * kvBytes
        const kvGb = (2 * model.layers * model.kvHeads * model.headDim * (state.ctx * 1024) * state.b * quant.kvBytes) / (1024 ** 3);
        const overheadGb = Math.max(1.2, model.activeB * 0.08 + state.b * 0.15);
        const totalGb = weightsGb + kvGb + overheadGb;

        let status = 'ok';
        let statusText = '100 % en VRAM — Débit maximal';
        let effectiveBw = hw.bwVram;
        if (totalGb > hw.vramGb) {
            if (model.arch === 'moe' && totalGb <= hw.vramGb + hw.ramGb * 0.85 && (kvGb + overheadGb + 2.5) < hw.vramGb) {
                status = 'warn';
                statusText = 'Hybride VRAM + RAM (MoE) — Tronc GPU, experts froids CPU';
                // Bande passante effective pondérée entre VRAM et RAM
                const vramShare = Math.max(0.2, Math.min(0.85, (hw.vramGb - kvGb - overheadGb) / Math.max(1, activeBytesGb * 1.4)));
                effectiveBw = vramShare * hw.bwVram + (1 - vramShare) * hw.bwRam * 1.8;
            } else {
                status = 'oom';
                statusText = `OOM (${totalGb.toFixed(1)} Go > ${hw.vramGb} Go VRAM + marge RAM)`;
                effectiveBw = hw.bwRam * 0.8;
            }
        }

        // Roofline physics
        // Intensité arithmétique Decode ≈ 2 * batch / bytesPerParam (FLOP/Byte)
        const aiDecode = (2 * state.b) / quant.bytesPerParam;
        // Intensité arithmétique Prefill (prompt 2048 tok) ≈ 2 * 512 / bytesPerParam
        const aiPrefill = 512 / quant.bytesPerParam;
        const ridgePoint = (hw.tflops * 1000) / Math.max(1, effectiveBw); // FLOP/Byte

        // tok/s estimé : min(bande_passante / octets_actifs_par_tok, tflops / FLOPs_actifs_par_tok) * efficacité 0.62
        const memBoundTps = (effectiveBw / Math.max(0.5, activeBytesGb)) * 0.62 * (state.b > 1 ? Math.pow(state.b, 0.72) : 1);
        const computeBoundTps = ((hw.tflops * 1000) / (2 * model.activeB)) * 0.48;
        const estTps = Math.max(0.4, Math.min(memBoundTps, computeBoundTps));
        const decodeRegime = aiDecode < ridgePoint ? 'Memory-bound' : 'Compute-bound';
        const prefillTps = Math.max(15, ((hw.tflops * 1000) / (2 * model.activeB)) * 0.42);
        const ttft2kMs = Math.round((2048 / prefillTps) * 1000);

        // FinOps & Énergie (PUE 1.2, 0.20 €/kWh ≈ $0.22/kWh)
        const activeHoursMonth = ((state.vol * 1e6) / Math.max(1, estTps)) / 3600;
        const monthlyKwh = (Math.min(720, Math.max(40, activeHoursMonth + 720 * 0.15)) * hw.watts * 1.2) / 1000;
        const monthlyElecUsd = monthlyKwh * 0.22;
        const monthlyCloudUsd = state.vol * model.cloudUsdPer1M;
        const monthlySavings = monthlyCloudUsd - monthlyElecUsd;
        const breakEvenMonths = monthlySavings > 10 ? (hw.capexUsd / monthlySavings) : Infinity;

        return {
            model, quant, hw,
            weightsGb, kvGb, overheadGb, totalGb,
            status, statusText,
            effectiveBw, ridgePoint, aiDecode, aiPrefill,
            estTps, decodeRegime, ttft2kMs,
            monthlyKwh, monthlyElecUsd, monthlyCloudUsd, breakEvenMonths,
        };
    }

    function renderRooflineSvg(res) {
        const W = 560, H = 220;
        const padL = 56, padR = 20, padT = 20, padB = 38;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;

        // Échelles log10 : AI in [0.5, 1024], Perf in [0.5, 2500] TFLOP/s
        const minX = Math.log10(0.5), maxX = Math.log10(1024);
        const minY = Math.log10(0.5), maxY = Math.log10(2500);
        const sx = v => padL + ((Math.log10(Math.max(0.5, Math.min(1024, v))) - minX) / (maxX - minX)) * plotW;
        const sy = v => padT + plotH - ((Math.log10(Math.max(0.5, Math.min(2500, v))) - minY) / (maxY - minY)) * plotH;

        const peak = Math.min(2200, res.hw.tflops);
        const bwTflops = ai => Math.min(peak, (res.effectiveBw * ai) / 1000);

        const ridgeX = sx(res.ridgePoint);
        const ridgeY = sy(peak);
        const pathD = `M ${sx(0.5).toFixed(1)} ${sy(bwTflops(0.5)).toFixed(1)} L ${ridgeX.toFixed(1)} ${ridgeY.toFixed(1)} L ${sx(1024).toFixed(1)} ${sy(peak).toFixed(1)}`;

        const decPerf = bwTflops(res.aiDecode);
        const prePerf = bwTflops(res.aiPrefill);
        const decX = sx(res.aiDecode), decY = sy(decPerf);
        const preX = sx(res.aiPrefill), preY = sy(prePerf);

        const xTicks = [1, 4, 16, 64, 256, 1024];
        const yTicks = [1, 10, 100, 1000];

        return `
        <svg viewBox="0 0 ${W} ${H}" class="calc-roofline-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Courbe Roofline">
            ${yTicks.map(t => `<line x1="${padL}" y1="${sy(t).toFixed(1)}" x2="${W - padR}" y2="${sy(t).toFixed(1)}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3,3"/>
                <text x="${padL - 8}" y="${(sy(t) + 3).toFixed(1)}" fill="#64748b" font-size="9" text-anchor="end">${t}</text>`).join('')}
            ${xTicks.map(t => `<line x1="${sx(t).toFixed(1)}" y1="${padT}" x2="${sx(t).toFixed(1)}" y2="${H - padB}" stroke="rgba(148,163,184,0.08)"/>
                <text x="${sx(t).toFixed(1)}" y="${H - padB + 14}" fill="#64748b" font-size="9" text-anchor="middle">${t}</text>`).join('')}
            <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#475569"/>
            <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#475569"/>
            <path d="${pathD}" fill="none" stroke="#6fc3d4" stroke-width="2.4"/>
            <line x1="${ridgeX.toFixed(1)}" y1="${ridgeY.toFixed(1)}" x2="${ridgeX.toFixed(1)}" y2="${H - padB}" stroke="rgba(111,195,212,0.35)" stroke-dasharray="4,3"/>
            <text x="${Math.min(W - 85, ridgeX + 6).toFixed(1)}" y="${Math.max(32, ridgeY - 6).toFixed(1)}" fill="#6fc3d4" font-size="9" font-weight="700">Ridge: ${Math.round(res.ridgePoint)} FLOP/B</text>
            <circle cx="${decX.toFixed(1)}" cy="${decY.toFixed(1)}" r="6" fill="#f87171" stroke="#070a10" stroke-width="1.5"/>
            <text x="${Math.min(W - 90, decX + 9).toFixed(1)}" y="${Math.max(26, decY - 4).toFixed(1)}" fill="#fca5a5" font-size="9" font-weight="700">Decode (${res.aiDecode.toFixed(1)})</text>
            <circle cx="${preX.toFixed(1)}" cy="${preY.toFixed(1)}" r="6" fill="#34d399" stroke="#070a10" stroke-width="1.5"/>
            <text x="${Math.max(padL + 10, preX - 46).toFixed(1)}" y="${Math.min(H - padB - 8, preY + 14).toFixed(1)}" fill="#6ee7b7" font-size="9" font-weight="700">Prefill</text>
            <text x="${(padL + plotW / 2).toFixed(1)}" y="${H - 6}" fill="#94a3b8" font-size="9.5" text-anchor="middle">Intensité arithmétique (FLOP / Byte)</text>
            <text x="14" y="${(padT + plotH / 2).toFixed(1)}" fill="#94a3b8" font-size="9.5" text-anchor="middle" transform="rotate(-90 14 ${(padT + plotH / 2).toFixed(1)})">TFLOP/s</text>
        </svg>`;
    }

    function updateUI() {
        const res = compute();
        const out = document.getElementById('calc-results-root');
        if (!out) return;

        const maxBar = Math.max(res.totalGb, res.hw.vramGb, 1);
        const wPct = (res.weightsGb / maxBar) * 100;
        const kvPct = (res.kvGb / maxBar) * 100;
        const ovPct = (res.overheadGb / maxBar) * 100;
        const beLabel = Number.isFinite(res.breakEvenMonths)
            ? (res.breakEvenMonths <= 60 ? `${res.breakEvenMonths.toFixed(1)} mois` : '> 5 ans')
            : 'API moins chère';

        out.innerHTML = `
            <div class="calc-status-banner ${res.status}">
                <strong>${res.statusText}</strong>
                <span>${res.totalGb.toFixed(1)} Go requis · ${res.hw.vramGb} Go VRAM</span>
            </div>
            <div class="calc-kpi-grid">
                <div class="calc-kpi"><span>Débit decode</span><strong>${res.estTps.toFixed(1)} tok/s</strong><small>${res.decodeRegime}</small></div>
                <div class="calc-kpi"><span>TTFT (2K tok)</span><strong>${res.ttft2kMs} ms</strong><small>Phase Prefill</small></div>
                <div class="calc-kpi"><span>API Cloud / mois</span><strong>$${Math.round(res.monthlyCloudUsd)}</strong><small>${state.vol}M tok/mois</small></div>
                <div class="calc-kpi"><span>Break-even</span><strong>${beLabel}</strong><small>${Math.round(res.monthlyKwh)} kWh / mois</small></div>
            </div>
            <div class="calc-card">
                <h3>Répartition Mémoire (Poids + KV-cache GQA + Overhead)</h3>
                <div class="calc-mem-bar">
                    <span class="calc-mem-seg weights" style="width:${wPct.toFixed(1)}%"></span>
                    <span class="calc-mem-seg kv" style="width:${kvPct.toFixed(1)}%"></span>
                    <span class="calc-mem-seg overhead" style="width:${ovPct.toFixed(1)}%"></span>
                </div>
                <div class="calc-mem-legend">
                    <span><i style="background:#6fc3d4"></i>Poids : ${res.weightsGb.toFixed(1)} Go</span>
                    <span><i style="background:#8b7cf6"></i>KV-cache (${state.ctx}K × ${state.b}) : ${res.kvGb.toFixed(1)} Go</span>
                    <span><i style="background:#fbbf24"></i>Overhead : ${res.overheadGb.toFixed(1)} Go</span>
                </div>
            </div>
            <div class="calc-card">
                <h3>Modèle Roofline (${res.hw.label})</h3>
                ${renderRooflineSvg(res)}
                <p class="calc-tco-note">
                    <strong>TCO On-Prem :</strong> matériel estimé <strong>$${res.hw.capexUsd.toLocaleString('en-US')}</strong> · électricité PUE 1.2 : <strong>$${res.monthlyElecUsd.toFixed(0)}/mois</strong> (${Math.round(res.monthlyKwh)} kWh).
                    ${res.model.arch === 'moe' ? `Architecture <strong>MoE</strong> : seuls <strong>${res.model.activeB}B</strong> paramètres actifs sont lus par token sur ${res.model.totalB}B.` : `Architecture <strong>Dense</strong> : la totalité des ${res.model.totalB}B paramètres est relue à chaque token.`}
                </p>
            </div>
        `;
        syncHashParams();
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
                <div class="calc-field">
                    <label for="calc-model">Modèle cible</label>
                    <select id="calc-model" class="calc-select">
                        ${MODELS.map(m => `<option value="${m.id}" ${m.id === state.m ? 'selected' : ''}>${m.label}</option>`).join('')}
                    </select>
                </div>
                <div class="calc-field">
                    <label>Quantification</label>
                    <div class="calc-chips" id="calc-quant-chips">
                        ${QUANTS.map(q => `<button type="button" class="calc-chip ${q.id === state.q ? 'active' : ''}" data-q="${q.id}">${q.label}</button>`).join('')}
                    </div>
                </div>
                <div class="calc-field">
                    <label>Contexte maximal <strong id="calc-ctx-val">${state.ctx}K</strong></label>
                    <div class="calc-chips" id="calc-ctx-chips">
                        ${[4, 8, 16, 32, 64, 128].map(c => `<button type="button" class="calc-chip ${c === state.ctx ? 'active' : ''}" data-ctx="${c}">${c}K</button>`).join('')}
                    </div>
                </div>
                <div class="calc-field">
                    <label for="calc-batch">Concurrence (utilisateurs) <strong id="calc-batch-val">${state.b}</strong></label>
                    <input type="range" id="calc-batch" class="calc-range" min="1" max="32" step="1" value="${state.b}">
                </div>
                <div class="calc-field">
                    <label for="calc-hw">Matériel cible</label>
                    <select id="calc-hw" class="calc-select">
                        ${HARDWARE.map(h => `<option value="${h.id}" ${h.id === state.hw ? 'selected' : ''}>${h.label}</option>`).join('')}
                    </select>
                </div>
                <div class="calc-field">
                    <label for="calc-vol">Volume mensuel <strong id="calc-vol-val">${state.vol}M tok/mois</strong></label>
                    <input type="range" id="calc-vol" class="calc-range" min="5" max="500" step="5" value="${state.vol}">
                </div>
            `;

            root.querySelector('#calc-model').addEventListener('change', (e) => { state.m = e.target.value; updateUI(); });
            root.querySelector('#calc-hw').addEventListener('change', (e) => { state.hw = e.target.value; updateUI(); });
            root.querySelector('#calc-batch').addEventListener('input', (e) => {
                state.b = Number(e.target.value);
                root.querySelector('#calc-batch-val').textContent = String(state.b);
                updateUI();
            });
            root.querySelector('#calc-vol').addEventListener('input', (e) => {
                state.vol = Number(e.target.value);
                root.querySelector('#calc-vol-val').textContent = `${state.vol}M tok/mois`;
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
            root.querySelectorAll('#calc-ctx-chips .calc-chip').forEach(btn => {
                btn.addEventListener('click', () => {
                    root.querySelectorAll('#calc-ctx-chips .calc-chip').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    state.ctx = Number(btn.dataset.ctx);
                    root.querySelector('#calc-ctx-val').textContent = `${state.ctx}K`;
                    updateUI();
                });
            });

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
                    const title = `${res.model.label} · ${res.quant.label} (${res.hw.vramGb} Go)`;
                    const metric = `${res.totalGb.toFixed(1)} Go VRAM · ${res.estTps.toFixed(1)} tok/s · ${res.decodeRegime}`;
                    window.open(`/api/og?title=${encodeURIComponent(title)}&tag=ROOFLINE+%26+TCO&metric=${encodeURIComponent(metric)}`, '_blank', 'noopener,noreferrer');
                });
            }

            updateUI();
        }
    };

    window.LlmCalculator = LlmCalculator;
})();
