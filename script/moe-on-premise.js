/* ==========================================================================
   MoE On Premise — Mistral 5 Nano (NemoChonk-95B-A7B) Simulator & Benchmarks
   Calibrated on real measurements (RTX A4000 8 GB, i9-11950H AVX-512, 64 GB DDR4-3200)
   + PolyStrata published benchmarks (RTX 5060 8 GB, RX 9070 XT 16 GB, Apple M5 Ultra).
   ========================================================================== */

(function () {
    "use strict";

    const QUANTS = {
        "UD-Q4_K_XL": {
            label: "UD-Q4_K_XL",
            fileGb: 53.4,
            arenaGb: 47.9,
            vramBaseGb: 5.0, // dense weights + runtime buffers (q8_0 KV added separately)
            expertBytesFactor: 1.0,
            bitsNote: "MXFP4 experts · Q8_0 dense",
        },
        "MXFP4_MOE": {
            label: "MXFP4_MOE",
            fileGb: 53.4,
            arenaGb: 47.9,
            vramBaseGb: 5.0,
            expertBytesFactor: 1.0,
            bitsNote: "MXFP4 experts · AtomicChat",
        },
        "Q4_K_M": {
            label: "Q4_K_M",
            fileGb: 59.1,
            arenaGb: 55.7,
            vramBaseGb: 4.5,
            expertBytesFactor: 1.15,
            bitsNote: "Q4_K/Q6_K experts & dense",
        },
        "UD-IQ2_XXS": {
            label: "UD-IQ2_XXS",
            fileGb: 24.9,
            arenaGb: 20.5,
            vramBaseGb: 4.4,
            expertBytesFactor: 0.44,
            bitsNote: "2-bit dynamic (qualité réduite)",
        },
        "UD-Q8_K_XL": {
            label: "UD-Q8_K_XL",
            fileGb: 58.0,
            arenaGb: 47.9,
            vramBaseGb: 9.2,
            expertBytesFactor: 1.02,
            bitsNote: "MXFP4 experts · BF16 dense",
        },
    };

    const RAM_PROFILES = {
        ddr4: { label: "DDR4 dual", bwGbs: 51, realFactor: 0.65, cpuPrefillFactor: 1.0, isUma: false },
        ddr5: { label: "DDR5 dual", bwGbs: 90, realFactor: 0.70, cpuPrefillFactor: 1.25, isUma: false },
        ddr5_quad: { label: "DDR5 quad/octa", bwGbs: 210, realFactor: 0.72, cpuPrefillFactor: 1.5, isUma: false },
        uma_200: { label: "Apple Pro", bwGbs: 250, realFactor: 0.78, cpuPrefillFactor: 2.0, isUma: true },
        uma_400: { label: "Apple Max", bwGbs: 500, realFactor: 0.80, cpuPrefillFactor: 3.4, isUma: true },
        uma_800: { label: "Apple Ultra", bwGbs: 800, realFactor: 0.82, cpuPrefillFactor: 5.5, isUma: true },
    };

    const PRESETS = [
        {
            name: "Mon Laptop (réel)",
            sub: "RTX A4000 8G · 64G DDR4",
            platform: "discrete",
            vram: 8,
            ram: 64,
            ramType: "ddr4",
            quant: "UD-Q4_K_XL",
            ctx: 32768,
            ramCap: "32768",
            avx512: true,
            mtp: false,
        },
        {
            name: "PC Gamer",
            sub: "RTX 4070 12G · 32G DDR5",
            platform: "discrete",
            vram: 12,
            ram: 32,
            ramType: "ddr5",
            quant: "UD-IQ2_XXS",
            ctx: 32768,
            ramCap: "24576",
            avx512: false,
            mtp: false,
        },
        {
            name: "Workstation",
            sub: "RTX 4090 24G · 64G DDR5",
            platform: "discrete",
            vram: 24,
            ram: 64,
            ramType: "ddr5",
            quant: "UD-Q4_K_XL",
            ctx: 65536,
            ramCap: "49152",
            avx512: true,
            mtp: true,
        },
        {
            name: "Mac Studio M4 Max",
            sub: "128G Unified Metal 4",
            platform: "apple",
            vram: 96,
            ram: 128,
            ramType: "uma_400",
            quant: "UD-Q4_K_XL",
            ctx: 65536,
            ramCap: "-1",
            avx512: false,
            mtp: true,
        },
        {
            name: "Serveur PME",
            sub: "2×RTX 3090 48G · 128G",
            platform: "discrete",
            vram: 48,
            ram: 128,
            ramType: "ddr5_quad",
            quant: "UD-Q4_K_XL",
            ctx: 65536,
            ramCap: "-1",
            avx512: true,
            mtp: true,
        },
    ];

    const BENCH_ROWS = [
        {
            name: "1. Vulgarisation FR (MoE)",
            base: "35,1 tok/s",
            mtp: "29,3 tok/s",
            delta: "−16,5 %",
            deltaCls: "neg",
            draft: "179 / 267 (67 %)",
            check: "PASS (stop)",
        },
        {
            name: "2. Raisonnement logique (3 boîtes)",
            base: "34,9 tok/s",
            mtp: "30,3 tok/s",
            delta: "−13,2 %",
            deltaCls: "neg",
            draft: "337 / 530 (64 %)",
            check: "PASS (stop)",
        },
        {
            name: "3. Code Python + exécution réelle",
            base: "32,9 tok/s",
            mtp: "33,5 tok/s",
            delta: "+1,8 %",
            deltaCls: "pos",
            draft: "415 / 493 (84 %)",
            check: "PASS (exit 0)",
        },
        {
            name: "4. JSON structuré strict",
            base: "30,5 tok/s",
            mtp: "33,1 tok/s",
            delta: "+8,5 %",
            deltaCls: "pos",
            draft: "65 / 84 (77 %)",
            check: "PASS (valide)",
        },
        {
            name: "5. Prefill 4K + Needle in Haystack",
            base: "438,4 / 31,0 tok/s",
            mtp: "372,7 / 26,1 tok/s",
            delta: "−15,8 % dec",
            deltaCls: "neg",
            draft: "64 / 93 (69 %)",
            check: "PASS (VEGA-7314-M)",
        },
        {
            name: "6. Prefill 16K + Needle in Haystack",
            base: "379,4 / 25,5 tok/s",
            mtp: "389,2 / 25,7 tok/s",
            delta: "+0,8 % dec",
            deltaCls: "pos",
            draft: "69 / 95 (73 %)",
            check: "PASS (AURORA-4829-K)",
        },
        {
            name: "Moyenne Decode",
            base: "31,65 tok/s",
            mtp: "29,67 tok/s",
            delta: "−6,3 %",
            deltaCls: "neg",
            draft: "—",
            check: "6 / 6 PASS",
            isSummary: true,
        },
    ];

    function computeSimulation(cfg) {
        const q = QUANTS[cfg.quant];
        const ramProf = RAM_PROFILES[cfg.ramType];
        const isApple = cfg.platform === "apple";

        // KV cache in q8_0 (~6.1 KB/token approx for 64K ~0.4 GB; fp16 is ~0.8 GB)
        const kvGb = (cfg.ctx / 32768) * 0.28;
        const reserveGb = isApple ? 0.0 : 0.6;
        const mtpOverheadVram = cfg.mtp && !isApple ? 0.2 : 0.0;
        const osReserveGb = isApple ? Math.max(12, cfg.ram * 0.14) : 10;

        let vramUsedGb = 0;
        let vramCapGb = cfg.vram;
        let expertsVramGb = 0;
        let expertsRamGb = 0;
        let expertsSsdGb = 0;
        let ramUsedByModelGb = 0;

        if (isApple) {
            // Unified memory pool holds dense + KV + experts
            vramCapGb = Math.max(4, cfg.ram - osReserveGb);
            const neededGb = q.vramBaseGb + kvGb + q.arenaGb + (cfg.mtp ? 3.3 : 0);
            vramUsedGb = Math.min(vramCapGb, neededGb);
            expertsVramGb = Math.max(0, Math.min(q.arenaGb, vramCapGb - q.vramBaseGb - kvGb - (cfg.mtp ? 3.3 : 0)));
            expertsSsdGb = Math.max(0, q.arenaGb - expertsVramGb);
            ramUsedByModelGb = vramUsedGb;
        } else {
            const fixedVram = q.vramBaseGb + kvGb + reserveGb + mtpOverheadVram;
            expertsVramGb = Math.max(0, Math.min(q.arenaGb, cfg.vram - fixedVram));
            vramUsedGb = Math.min(cfg.vram, fixedVram + expertsVramGb);

            const coldGb = Math.max(0, q.arenaGb - expertsVramGb);
            let capGb = coldGb;
            if (cfg.ramCap === "auto") {
                capGb = Math.max(8, cfg.ram - osReserveGb - 4);
            } else if (cfg.ramCap !== "-1") {
                capGb = parseInt(cfg.ramCap, 10) / 1024;
            }
            const effectiveRamBudget = Math.max(0, Math.min(capGb, cfg.ram - osReserveGb));
            expertsRamGb = Math.min(coldGb, effectiveRamBudget);
            expertsSsdGb = Math.max(0, coldGb - expertsRamGb);
            ramUsedByModelGb = expertsRamGb + (cfg.mtp ? 3.3 : 0);
        }

        const vramCoverage = expertsVramGb / Math.max(0.1, q.arenaGb);
        const ssdRatio = expertsSsdGb / Math.max(0.1, q.arenaGb);
        const fixedFits = isApple
            ? (cfg.ram - osReserveGb) >= (q.vramBaseGb + kvGb + 4)
            : cfg.vram >= (q.vramBaseGb + kvGb + 0.3);

        // Calibrated decode speed model:
        // Anchor 1 (measured): RTX A4000 8 GB, DDR4-3200, AVX-512, UD-Q4_K_XL, 32K, cap 32G => ~31.65 tok/s
        // Anchor 2 (PolyStrata docs): M5 Ultra 256 GB, UD-Q4_K_XL + MTP => ~122 tok/s
        let decodeTps = 0;
        let prefillTps = 0;

        if (!fixedFits) {
            decodeTps = 0;
            prefillTps = 0;
        } else if (isApple) {
            const bwRatio = ramProf.bwGbs / 800;
            const quantBoost = 1 / Math.max(0.55, Math.sqrt(q.expertBytesFactor));
            decodeTps = 96 * bwRatio * quantBoost;
            if (cfg.mtp) decodeTps *= 1.24;
            if (ssdRatio > 0.05) decodeTps *= Math.max(0.18, 1 - ssdRatio * 1.4);
            prefillTps = 2800 * bwRatio * quantBoost;
        } else {
            // Discrete GPU + CPU AVX-512 hybrid
            // At 5% VRAM expert coverage, hit rate on hot experts is ~16% due to MoE Zipf skew.
            const hotHitRate = Math.min(0.95, 0.10 + Math.pow(vramCoverage, 0.58) * 0.88);
            const avxFactor = cfg.avx512 ? 1.0 : 0.78;
            const cpuBwFactor = ramProf.bwGbs / 51;

            // Active experts cost in ms/tok calibrated against 31.65 tok/s baseline (GPU fixed ~11ms, CPU experts ~20.5ms)
            const gpuFixedMs = 11.2 * (cfg.vram >= 20 ? 0.72 : cfg.vram >= 12 ? 0.88 : 1.0);
            const cpuExpertMs = (20.5 * q.expertBytesFactor * (1 - hotHitRate)) / (cpuBwFactor * avxFactor);
            const ssdPenaltyMs = ssdRatio > 0.02 ? (ssdRatio * (cfg.ramCap === "auto" || cfg.ramCap === "-1" ? 95 : 22)) : 0;

            decodeTps = 1000 / Math.max(5.5, gpuFixedMs + cpuExpertMs + ssdPenaltyMs);

            // MTP effect: PolyStrata disables under 35% VRAM coverage because it regresses plain decode (-6% avg)
            if (cfg.mtp) {
                if (vramCoverage >= 0.35) {
                    decodeTps *= 1.18;
                } else {
                    decodeTps *= 0.94;
                }
            }

            // Prefill anchored at ~410 tok/s for RTX A4000 8 GB, scaling with VRAM experts & GPU tier
            const gpuPrefillBoost = cfg.vram >= 40 ? 2.8 : cfg.vram >= 20 ? 1.9 : cfg.vram >= 12 ? 1.3 : 1.0;
            prefillTps = 410 * gpuPrefillBoost * Math.pow(1 / Math.max(0.5, q.expertBytesFactor), 0.45) * ramProf.cpuPrefillFactor;
            if (ssdRatio > 0.25) prefillTps *= Math.max(0.35, 1 - ssdRatio * 0.55);
        }

        // Verdict
        let verdictCls = "ok";
        let verdictTitle = "Fluide — Recommandé";
        let verdictText = "";

        if (!fixedFits) {
            verdictCls = "bad";
            verdictTitle = "Insuffisant — Ne démarre pas";
            verdictText = isApple
                ? `Mémoire unifiée trop faible pour ${q.label} (${q.fileGb} Go). Passe à UD-IQ2_XXS ou réduis le contexte.`
                : `Les couches denses + KV q8_0 (~${(q.vramBaseGb + kvGb).toFixed(1)} Go) dépassent ${cfg.vram} Go de VRAM. Choisis une quant plus petite ou réduis le contexte.`;
        } else if (decodeTps < 10 || (cfg.ram < 32 && q.fileGb > 40)) {
            verdictCls = "bad";
            verdictTitle = "Très limité — Swap / SSD intensif";
            verdictText = `Beaucoup d'experts (${expertsSsdGb.toFixed(1)} Go) devront être lus depuis le NVMe. Privilégie UD-IQ2_XXS (24,9 Go) pour une vraie fluidité.`;
        } else if (expertsSsdGb > 12 || (!isApple && cfg.vram <= 8 && q.vramBaseGb >= 5)) {
            verdictCls = "warn";
            verdictTitle = "Jouable (marge serrée)";
            verdictText = isApple
                ? `${expertsSsdGb.toFixed(1)} Go d'experts resteront sur le SSD.`
                : `La VRAM est bien remplie (${vramUsedGb.toFixed(1)} / ${cfg.vram} Go). Garde un swapfile 16 Go, --kv q8_0 et un plafond RAM (${cfg.ramCap === "-1" ? "32 Go recommandé" : cfg.ramCap === "auto" ? "auto" : (parseInt(cfg.ramCap, 10) / 1024).toFixed(0) + " Go"}).`;
        } else {
            verdictText = isApple
                ? `Le modèle tient confortablement en mémoire unifiée (~${(vramCoverage * 100).toFixed(0)} % des experts en Metal 4).`
                : `${(vramCoverage * 100).toFixed(0)} % des experts accélérés en VRAM + le reste en RAM. Très bonne expérience locale.`;
        }

        if (cfg.mtp && !isApple && vramCoverage < 0.35 && fixedFits) {
            verdictText += " Note : MTP est désactivé par défaut par PolyStrata sous 35 % de couverture VRAM (gain limité au code/JSON).";
        }

        // Generated command
        const args = [
            `--family nemochonk`,
            `--model ${cfg.quant}`,
            `--context ${cfg.ctx}`,
            `--kv q8_0`,
            `--vision no`,
        ];
        const jsonFlags = [`"--kv", "q8_0"`];
        if (!isApple && cfg.ramCap !== "auto") {
            jsonFlags.push(`"--ram-experts-mib", "${cfg.ramCap}"`);
        }
        if (cfg.mtp) {
            jsonFlags.push(`"--draft-model", "mtp-NemoChonk-Nano-95B-A7B-Preview-Q8_0.gguf"`, `"--window", "2"`);
        }
        const envPrefix = cfg.mtp && !isApple && vramCoverage < 0.35 ? "STRATA_NEMO_MTP_FORCE=1 " : "";
        const cmdText = [
            `# 1. Installation PolyStrata`,
            `STRATA_UV=1 ./setup.sh ${args.join(" ")} --yes --no-start`,
            ``,
            `# 2. Flags à ajouter dans terminal/strata-nemochonk-*.json ("args"):`,
            jsonFlags.join(", "),
            ...(envPrefix ? [``, `# 3. Forcer MTP sous 35% VRAM :`, `${envPrefix}./run-nemochonk-*.sh`] : []),
        ].join("\n");

        return {
            verdictCls,
            verdictTitle,
            verdictText,
            decodeTps,
            prefillTps,
            ttft4k: prefillTps > 0 ? 4096 / prefillTps : 0,
            ttft16k: prefillTps > 0 ? 15429 / prefillTps : 0,
            vramUsedGb,
            vramCapGb,
            expertsVramGb,
            expertsRamGb,
            expertsSsdGb,
            ramUsedByModelGb,
            osReserveGb,
            ramTotalGb: cfg.ram,
            vramCoverage,
            cmdText,
        };
    }

    function readForm() {
        return {
            platform: document.getElementById("moe-platform").value,
            vram: parseInt(document.getElementById("moe-vram").value, 10),
            ram: parseInt(document.getElementById("moe-ram").value, 10),
            ramType: document.getElementById("moe-ram-type").value,
            quant: document.getElementById("moe-quant").value,
            ctx: parseInt(document.getElementById("moe-ctx").value, 10),
            ramCap: document.getElementById("moe-ram-cap").value,
            avx512: document.getElementById("moe-avx512").checked,
            mtp: document.getElementById("moe-mtp").checked,
        };
    }

    function applyPreset(p) {
        document.getElementById("moe-platform").value = p.platform;
        document.getElementById("moe-vram").value = p.vram;
        document.getElementById("moe-ram").value = p.ram;
        document.getElementById("moe-ram-type").value = p.ramType;
        document.getElementById("moe-quant").value = p.quant;
        document.getElementById("moe-ctx").value = String(p.ctx);
        document.getElementById("moe-ram-cap").value = p.ramCap;
        document.getElementById("moe-avx512").checked = p.avx512;
        document.getElementById("moe-mtp").checked = p.mtp;
        render();
    }

    function fmtNum(v, decimals = 1) {
        return v.toFixed(decimals).replace(".", ",");
    }

    function render() {
        const cfg = readForm();
        const isApple = cfg.platform === "apple";
        document.getElementById("moe-vram-wrap").style.opacity = isApple ? "0.45" : "1";
        document.getElementById("moe-vram").disabled = isApple;
        document.getElementById("moe-vram-val").textContent = isApple ? "Unifiée" : `${cfg.vram} Go`;
        document.getElementById("moe-ram-val").textContent = `${cfg.ram} Go`;

        const res = computeSimulation(cfg);

        const verdictEl = document.getElementById("moe-verdict");
        verdictEl.className = `moe-verdict ${res.verdictCls}`;
        verdictEl.innerHTML = `<strong>${res.verdictTitle}</strong><span>${res.verdictText}</span>`;

        if (res.decodeTps <= 0) {
            document.getElementById("moe-out-decode").textContent = "—";
            document.getElementById("moe-out-decode-sub").textContent = "ne démarre pas";
            document.getElementById("moe-out-prefill").textContent = "—";
            document.getElementById("moe-out-ttft").textContent = "—";
        } else {
            const lo = Math.max(1, Math.round(res.decodeTps * 0.85));
            const hi = Math.round(res.decodeTps * 1.12);
            document.getElementById("moe-out-decode").textContent = `${lo}–${hi} tok/s`;
            document.getElementById("moe-out-decode-sub").textContent = `cible ~${fmtNum(res.decodeTps)} tok/s`;
            document.getElementById("moe-out-prefill").textContent = `~${Math.round(res.prefillTps)} tok/s`;
            document.getElementById("moe-out-ttft").textContent = `${fmtNum(res.ttft4k)}s / ${fmtNum(res.ttft16k)}s`;
        }

        const vramPct = Math.min(100, (res.vramUsedGb / Math.max(1, res.vramCapGb)) * 100);
        document.getElementById("moe-bar-vram-fill").style.width = `${vramPct.toFixed(1)}%`;
        document.getElementById("moe-bar-vram-txt").textContent =
            `${fmtNum(res.vramUsedGb)} / ${fmtNum(res.vramCapGb, 0)} Go (${Math.round(res.vramCoverage * 100)}% exp.)`;

        const ramTotalUsed = isApple ? res.vramUsedGb + res.osReserveGb : res.ramUsedByModelGb + res.osReserveGb;
        const ramPct = Math.min(100, (ramTotalUsed / Math.max(1, res.ramTotalGb)) * 100);
        document.getElementById("moe-bar-ram-fill").style.width = `${ramPct.toFixed(1)}%`;
        document.getElementById("moe-bar-ram-txt").textContent = isApple
            ? `${fmtNum(ramTotalUsed)} / ${res.ramTotalGb} Go (unifiée + OS)`
            : `${fmtNum(res.expertsRamGb)} Go exp. + ${fmtNum(res.osReserveGb, 0)} Go OS / ${res.ramTotalGb} Go`;

        const ssdPct = Math.min(100, (res.expertsSsdGb / 50) * 100);
        document.getElementById("moe-bar-ssd-fill").style.width = `${ssdPct.toFixed(1)}%`;
        document.getElementById("moe-bar-ssd-txt").textContent =
            res.expertsSsdGb > 0.2 ? `${fmtNum(res.expertsSsdGb)} Go en cache fichiers / NVMe` : "0 Go (tout en mémoire)";

        document.getElementById("moe-out-cmd").textContent = res.cmdText;
    }

    function renderBenchTable() {
        const tbody = document.querySelector("#moe-bench-table tbody");
        if (!tbody) return;
        tbody.innerHTML = BENCH_ROWS.map((r) => {
            const trCls = r.isSummary ? ' class="moe-row-summary"' : "";
            return `<tr${trCls}>
                <td>${r.name}</td>
                <td>${r.base}</td>
                <td>${r.mtp}</td>
                <td class="moe-delta ${r.deltaCls}">${r.delta}</td>
                <td>${r.draft}</td>
                <td class="moe-pass">${r.check}</td>
            </tr>`;
        }).join("");
    }

    function init() {
        if (window.MoeOnPremise.isInitialized) return;
        const root = document.getElementById("moe-on-premise");
        if (!root) return;

        // Render preset buttons
        const presetsEl = document.getElementById("moe-presets");
        PRESETS.forEach((p, idx) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "moe-preset-btn" + (idx === 0 ? " active" : "");
            btn.innerHTML = `<strong>${p.name}</strong><span>${p.sub}</span>`;
            btn.addEventListener("click", () => {
                presetsEl.querySelectorAll(".moe-preset-btn").forEach((b) => b.classList.remove("active"));
                btn.classList.add("active");
                applyPreset(p);
            });
            presetsEl.appendChild(btn);
        });

        // Wire controls
        [
            "moe-platform", "moe-vram", "moe-ram", "moe-ram-type",
            "moe-quant", "moe-ctx", "moe-ram-cap", "moe-avx512", "moe-mtp",
        ].forEach((id) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.addEventListener("input", () => {
                presetsEl.querySelectorAll(".moe-preset-btn").forEach((b) => b.classList.remove("active"));
                render();
            });
            el.addEventListener("change", render);
        });

        // Copy button
        const copyBtn = document.getElementById("moe-copy-btn");
        if (copyBtn) {
            copyBtn.addEventListener("click", async () => {
                const text = document.getElementById("moe-out-cmd").textContent;
                try {
                    await navigator.clipboard.writeText(text);
                    copyBtn.textContent = "Copié !";
                    setTimeout(() => { copyBtn.textContent = "Copier"; }, 1800);
                } catch (_) {
                    copyBtn.textContent = "Erreur";
                }
            });
        }

        renderBenchTable();
        render();
        window.MoeOnPremise.isInitialized = true;
    }

    window.MoeOnPremise = {
        isInitialized: false,
        needsConfig: false,
        init,
    };
})();
