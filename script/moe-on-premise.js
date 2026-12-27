/* ==========================================================================
   MoE On Premise V2 — Mistral 5 Nano (NemoChonk-95B-A7B)
   Vulgarisation + Simulateur calibré + Tuto pas à pas (mobile-first)
   ========================================================================== */

(function () {
    "use strict";

    const QUANTS = {
        "UD-Q4_K_XL": {
            label: "UD-Q4_K_XL",
            humanLabel: "Recommandée — Haute qualité (Q4 · 53 Go)",
            fileGb: 53.4,
            arenaGb: 47.9,
            vramBaseGb: 5.0,
            expertBytesFactor: 1.0,
        },
        "UD-IQ2_XXS": {
            label: "UD-IQ2_XXS",
            humanLabel: "Légère — Petits PC / 32 Go RAM (2-bit · 25 Go)",
            fileGb: 24.9,
            arenaGb: 20.5,
            vramBaseGb: 4.4,
            expertBytesFactor: 0.44,
        },
        "MXFP4_MOE": {
            label: "MXFP4_MOE",
            humanLabel: "Alternative haute qualité (MXFP4 · 53 Go)",
            fileGb: 53.4,
            arenaGb: 47.9,
            vramBaseGb: 5.0,
            expertBytesFactor: 1.0,
        },
        "Q4_K_M": {
            label: "Q4_K_M",
            humanLabel: "Standard Q4_K_M (59 Go)",
            fileGb: 59.1,
            arenaGb: 55.7,
            vramBaseGb: 4.5,
            expertBytesFactor: 1.15,
        },
        "UD-Q8_K_XL": {
            label: "UD-Q8_K_XL",
            humanLabel: "Maximale — Dense BF16 (58 Go · 12 Go VRAM+)",
            fileGb: 58.0,
            arenaGb: 47.9,
            vramBaseGb: 9.2,
            expertBytesFactor: 1.02,
        },
    };

    const RAM_PROFILES = {
        ddr4: { label: "DDR4 dual", bwGbs: 51, cpuPrefillFactor: 1.0, isUma: false },
        ddr5: { label: "DDR5 dual", bwGbs: 90, cpuPrefillFactor: 1.25, isUma: false },
        ddr5_quad: { label: "DDR5 quad/octa", bwGbs: 210, cpuPrefillFactor: 1.5, isUma: false },
        uma_200: { label: "Apple Pro", bwGbs: 250, cpuPrefillFactor: 2.0, isUma: true },
        uma_400: { label: "Apple Max", bwGbs: 500, cpuPrefillFactor: 3.4, isUma: true },
        uma_800: { label: "Apple Ultra", bwGbs: 800, cpuPrefillFactor: 5.5, isUma: true },
    };

    const PRESETS = [
        {
            name: "Mon Laptop Pro",
            sub: "RTX A4000 8 Go · 64 Go",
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
            sub: "RTX 4070 12 Go · 32 Go",
            platform: "discrete",
            vram: 12,
            ram: 32,
            ramType: "ddr5",
            quant: "UD-IQ2_XXS",
            ctx: 32768,
            ramCap: "16384",
            avx512: false,
            mtp: false,
        },
        {
            name: "Gros PC Fixe",
            sub: "RTX 4090 24 Go · 64 Go",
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
            name: "Mac Studio / Pro",
            sub: "128 Go unifiés",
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
            sub: "2×RTX 3090 48 Go · 128 Go",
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
            name: "1. Explication FR (MoE)",
            base: "35,1 tok/s",
            mtp: "29,3 tok/s",
            delta: "−16,5 %",
            deltaCls: "neg",
            draft: "179 / 267 (67 %)",
            check: "PASS",
        },
        {
            name: "2. Énigme logique (3 boîtes)",
            base: "34,9 tok/s",
            mtp: "30,3 tok/s",
            delta: "−13,2 %",
            deltaCls: "neg",
            draft: "337 / 530 (64 %)",
            check: "PASS",
        },
        {
            name: "3. Code Python (exécuté)",
            base: "32,9 tok/s",
            mtp: "33,5 tok/s",
            delta: "+1,8 %",
            deltaCls: "pos",
            draft: "415 / 493 (84 %)",
            check: "PASS (exit 0)",
        },
        {
            name: "4. JSON strict valide",
            base: "30,5 tok/s",
            mtp: "33,1 tok/s",
            delta: "+8,5 %",
            deltaCls: "pos",
            draft: "65 / 84 (77 %)",
            check: "PASS",
        },
        {
            name: "5. Doc 4K + info cachée",
            base: "438 / 31,0 tok/s",
            mtp: "373 / 26,1 tok/s",
            delta: "−15,8 % dec",
            deltaCls: "neg",
            draft: "64 / 93 (69 %)",
            check: "PASS (VEGA-7314-M)",
        },
        {
            name: "6. Doc 16K + info cachée",
            base: "379 / 25,5 tok/s",
            mtp: "389 / 25,7 tok/s",
            delta: "+0,8 % dec",
            deltaCls: "pos",
            draft: "69 / 95 (73 %)",
            check: "PASS (AURORA-4829-K)",
        },
        {
            name: "Moyenne écriture",
            base: "31,65 tok/s",
            mtp: "29,67 tok/s",
            delta: "−6,3 %",
            deltaCls: "neg",
            draft: "—",
            check: "6 / 6 PASS",
            isSummary: true,
        },
    ];

    function recommendedRamCapMib(ramGb, isApple, fileGb) {
        if (isApple || ramGb >= 96 || (ramGb - 16) >= fileGb) return null;
        if (ramGb <= 32) return 16384;
        if (ramGb <= 48) return 24576;
        if (ramGb <= 64) return 32768;
        return 49152;
    }

    function fmtNum(v, decimals = 1) {
        return v.toFixed(decimals).replace(".", ",");
    }

    function computeSimulation(cfg) {
        const q = QUANTS[cfg.quant];
        const ramProf = RAM_PROFILES[cfg.ramType];
        const isApple = cfg.platform === "apple";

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
                const recMib = recommendedRamCapMib(cfg.ram, false, q.fileGb);
                capGb = recMib !== null ? recMib / 1024 : coldGb;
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

        let decodeTps = 0;
        let prefillTps = 0;

        if (fixedFits) {
            if (isApple) {
                const bwRatio = ramProf.bwGbs / 800;
                const quantBoost = 1 / Math.max(0.55, Math.sqrt(q.expertBytesFactor));
                decodeTps = 96 * bwRatio * quantBoost;
                if (cfg.mtp) decodeTps *= 1.24;
                if (ssdRatio > 0.05) decodeTps *= Math.max(0.18, 1 - ssdRatio * 1.4);
                prefillTps = 2800 * bwRatio * quantBoost;
            } else {
                const hotHitRate = Math.min(0.95, 0.10 + Math.pow(vramCoverage, 0.58) * 0.88);
                const avxFactor = cfg.avx512 ? 1.0 : 0.78;
                const cpuBwFactor = ramProf.bwGbs / 51;

                const gpuFixedMs = 11.2 * (cfg.vram >= 20 ? 0.72 : cfg.vram >= 12 ? 0.88 : 1.0);
                const cpuExpertMs = (20.5 * q.expertBytesFactor * (1 - hotHitRate)) / (cpuBwFactor * avxFactor);
                const ssdPenaltyMs = ssdRatio > 0.02 ? (ssdRatio * (cfg.ramCap === "auto" || cfg.ramCap === "-1" ? 95 : 22)) : 0;

                decodeTps = 1000 / Math.max(5.5, gpuFixedMs + cpuExpertMs + ssdPenaltyMs);
                if (cfg.mtp) {
                    decodeTps *= vramCoverage >= 0.35 ? 1.18 : 0.94;
                }

                const gpuPrefillBoost = cfg.vram >= 40 ? 2.8 : cfg.vram >= 20 ? 1.9 : cfg.vram >= 12 ? 1.3 : 1.0;
                prefillTps = 410 * gpuPrefillBoost * Math.pow(1 / Math.max(0.5, q.expertBytesFactor), 0.45) * ramProf.cpuPrefillFactor;
                if (ssdRatio > 0.25) prefillTps *= Math.max(0.35, 1 - ssdRatio * 0.55);
            }
        }

        let verdictCls = "ok";
        let verdictTitle = "✅ Ça tourne confortablement";
        let verdictText = "";

        if (!fixedFits) {
            verdictCls = "bad";
            verdictTitle = "❌ Mémoire insuffisante pour démarrer";
            verdictText = isApple
                ? `Ton Mac manque de mémoire unifiée pour cette version (${q.fileGb} Go). Essaie la version « Légère » (25 Go).`
                : `La carte graphique (${cfg.vram} Go) ne suffit pas pour le cœur du modèle (~${fmtNum(q.vramBaseGb + kvGb)} Go). Choisis une version plus légère.`;
        } else if (decodeTps < 10 || (cfg.ram < 32 && q.fileGb > 40)) {
            verdictCls = "bad";
            verdictTitle = "⚠️ Trop lent (beaucoup de lecture disque)";
            verdictText = `${fmtNum(expertsSsdGb)} Go du modèle restent sur le disque SSD. Passe sur la version « Légère » (25 Go) pour garder un vrai confort.`;
        } else if (expertsSsdGb > 12 || (!isApple && cfg.vram <= 8 && q.vramBaseGb >= 5)) {
            verdictCls = "warn";
            verdictTitle = "⚠️ Ça passe, mais la marge est serrée";
            verdictText = isApple
                ? `Environ ${fmtNum(expertsSsdGb)} Go d'experts devront être lus depuis le SSD.`
                : `Ta carte graphique est presque pleine (${fmtNum(vramUsedGb)} / ${cfg.vram} Go). Ajoute un swap de 16 Go et plafonne la RAM pour que ton PC reste fluide.`;
        } else {
            verdictText = isApple
                ? `Le modèle tient confortablement dans ta mémoire unifiée (~${Math.round(vramCoverage * 100)} % accélérés sur Apple Silicon).`
                : `Excellente config : ${Math.round(vramCoverage * 100)} % des experts dans le GPU et le reste en RAM rapide.`;
        }

        if (cfg.mtp && !isApple && vramCoverage < 0.35 && fixedFits) {
            verdictText += " Conseil : laisse MTP désactivé (surtout utile au-dessus de 35 % de VRAM).";
        }

        // Compute coherent RAM cap (never exceed ram - 12 Go for OS)
        let effectiveCapMib = null;
        if (!isApple) {
            const maxSafeMib = Math.max(8192, (cfg.ram - 12) * 1024);
            if (cfg.ramCap === "auto") {
                effectiveCapMib = recommendedRamCapMib(cfg.ram, false, q.fileGb);
            } else if (cfg.ramCap !== "-1") {
                const requested = parseInt(cfg.ramCap, 10);
                effectiveCapMib = Math.min(requested, maxSafeMib);
            }
        }

        const args = [
            `--family nemochonk`,
            `--model ${cfg.quant}`,
            `--context ${cfg.ctx}`,
            `--kv q8_0`,
            `--vision no`,
        ];
        const jsonFlags = [`"--kv", "q8_0"`];
        if (!isApple && effectiveCapMib !== null) {
            jsonFlags.push(`"--ram-experts-mib", "${effectiveCapMib}"`);
        }
        if (cfg.mtp) {
            jsonFlags.push(`"--draft-model", "mtp-NemoChonk-Nano-95B-A7B-Preview-Q8_0.gguf"`, `"--window", "2"`);
        }
        const envPrefix = cfg.mtp && !isApple && vramCoverage < 0.35 ? "STRATA_NEMO_MTP_FORCE=1 " : "";
        const setupPrefix = isApple ? "./setup.sh" : "STRATA_UV=1 ./setup.sh";
        const cmdText = [
            `# 1. Installer PolyStrata + télécharger le modèle`,
            `${setupPrefix} ${args.join(" ")} --yes --no-start`,
            ``,
            `# 2. Ajouter dans terminal/strata-nemochonk-*.json ("args") :`,
            jsonFlags.join(", "),
            ...(envPrefix ? [``, `# 3. Forcer MTP sous 35 % de VRAM :`, `${envPrefix}./run-nemochonk-*.sh`] : []),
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
            expertsRamGb,
            expertsSsdGb,
            ramUsedByModelGb,
            osReserveGb,
            ramTotalGb: cfg.ram,
            vramCoverage,
            effectiveCapMib,
            isApple,
            quantSlug: cfg.quant.toLowerCase(),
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
        renderSimulator();
    }

    function renderSimulator() {
        const cfg = readForm();
        const isApple = cfg.platform === "apple";
        const vramWrap = document.getElementById("moe-vram-wrap");
        if (vramWrap) vramWrap.style.opacity = isApple ? "0.45" : "1";
        document.getElementById("moe-vram").disabled = isApple;
        document.getElementById("moe-vram-val").textContent = isApple ? "Partagée" : `${cfg.vram} Go`;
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
            const comfort = res.decodeTps >= 22 ? "fluide" : res.decodeTps >= 12 ? "lisible" : "lent";
            document.getElementById("moe-out-decode").textContent = `~${Math.round(res.decodeTps)} tok/s`;
            document.getElementById("moe-out-decode-sub").textContent = `${lo}–${hi} tok/s (${comfort})`;
            document.getElementById("moe-out-prefill").textContent = `~${Math.round(res.prefillTps)} tok/s`;
            document.getElementById("moe-out-ttft").textContent = `${fmtNum(res.ttft4k)}s / ${fmtNum(res.ttft16k)}s`;
        }

        const vramPct = Math.min(100, (res.vramUsedGb / Math.max(1, res.vramCapGb)) * 100);
        document.getElementById("moe-bar-vram-fill").style.width = `${vramPct.toFixed(1)}%`;
        document.getElementById("moe-bar-vram-txt").textContent =
            `${fmtNum(res.vramUsedGb)} / ${fmtNum(res.vramCapGb, 0)} Go (${Math.round(res.vramCoverage * 100)} % exp.)`;

        const ramTotalUsed = isApple ? res.vramUsedGb + res.osReserveGb : res.ramUsedByModelGb + res.osReserveGb;
        const ramPct = Math.min(100, (ramTotalUsed / Math.max(1, res.ramTotalGb)) * 100);
        document.getElementById("moe-bar-ram-fill").style.width = `${ramPct.toFixed(1)}%`;
        document.getElementById("moe-bar-ram-txt").textContent = isApple
            ? `${fmtNum(ramTotalUsed)} / ${res.ramTotalGb} Go (unifiée)`
            : `${fmtNum(res.expertsRamGb)} Go exp. + ${fmtNum(res.osReserveGb, 0)} Go OS`;

        const ssdPct = Math.min(100, (res.expertsSsdGb / 50) * 100);
        document.getElementById("moe-bar-ssd-fill").style.width = `${ssdPct.toFixed(1)}%`;
        document.getElementById("moe-bar-ssd-txt").textContent =
            res.expertsSsdGb > 0.2 ? `${fmtNum(res.expertsSsdGb)} Go sur SSD` : "0 Go (tout en RAM)";

        document.getElementById("moe-out-cmd").textContent = res.cmdText;
        syncTutorial(cfg, res);
    }

    function syncTutorial(cfg, res) {
        const q = QUANTS[cfg.quant];
        const cfgBadge = document.getElementById("moe-tuto-active-cfg");
        if (cfgBadge) {
            const plat = res.isApple ? "Mac Apple Silicon" : `PC · ${cfg.vram} Go VRAM`;
            cfgBadge.textContent = `Adapté à ta config simulateur : ${plat} · ${cfg.ram} Go RAM · ${cfg.quant} (${cfg.ctx / 1024}K)`;
        }

        const step1Desc = document.getElementById("moe-tuto-step1-desc");
        if (step1Desc) {
            if (res.isApple || cfg.ram >= 96) {
                step1Desc.textContent = res.isApple
                    ? "Optionnel sur Mac : macOS gère la mémoire unifiée automatiquement (tu peux passer directement à l'étape 2)."
                    : `Optionnel avec ${cfg.ram} Go de RAM : le modèle tient largement en mémoire, mais un swap reste utile en filet de sécurité sur Linux.`;
            } else {
                step1Desc.textContent = `Recommandé avec ${cfg.ram} Go de RAM (${q.fileGb} Go pour ${cfg.quant}) : si la mémoire se remplit d'un coup au chargement, ce fichier de secours évite au PC de couper brutalement le programme.`;
            }
        }

        const cmd3 = document.getElementById("moe-cmd-3");
        if (cmd3) {
            const prefix = res.isApple ? "./setup.sh" : "STRATA_UV=1 ./setup.sh";
            cmd3.textContent = `${prefix} \\\n  --family nemochonk --model ${cfg.quant} \\\n  --context ${cfg.ctx} --kv q8_0 --vision no \\\n  --yes --no-start`;
        }

        const step4Desc = document.getElementById("moe-tuto-step4-desc");
        const cmd4 = document.getElementById("moe-cmd-4");
        const jsonName = `terminal/strata-nemochonk-${res.quantSlug}.json`;
        if (step4Desc && cmd4) {
            if (res.isApple || res.effectiveCapMib === null) {
                step4Desc.innerHTML = res.isApple
                    ? `Sur <strong>Mac (${cfg.ram} Go de mémoire unifiée)</strong>, aucun plafond RAM n'est nécessaire : garde simplement le cache KV compressé dans <code>${jsonName}</code>.`
                    : `Avec <strong>${cfg.ram} Go de RAM</strong>, tout le modèle tient sans plafond : ajoute uniquement <code>--kv q8_0</code> dans <code>${jsonName}</code>.`;
                cmd4.textContent = `"--kv", "q8_0"`;
            } else {
                const capGb = Math.round(res.effectiveCapMib / 1024);
                step4Desc.innerHTML = `Pour tes <strong>${cfg.ram} Go de RAM</strong>, un plafond à <strong>${capGb} Go</strong> laisse de la marge à ton navigateur et tes applis. Ouvre <code>${jsonName}</code> et ajoute ces 4 éléments à la fin de <code>"args"</code>.`;
                cmd4.textContent = `"--ram-experts-mib", "${res.effectiveCapMib}", "--kv", "q8_0"`;
            }
        }

        const cmd5 = document.getElementById("moe-cmd-5");
        if (cmd5) {
            cmd5.textContent = `cd ~/testMistral/PolyStrata/terminal\n./run-nemochonk-${res.quantSlug}.sh`;
        }
    }

    function renderBenchTable() {
        const tbody = document.querySelector("#moe-bench-table tbody");
        if (!tbody) return;
        tbody.innerHTML = BENCH_ROWS.map((r) => {
            const trCls = r.isSummary ? ' class="moe-row-summary"' : "";
            return `<tr${trCls}>
                <td data-label="Test">${r.name}</td>
                <td data-label="Sans MTP">${r.base}</td>
                <td data-label="MTP forcé">${r.mtp}</td>
                <td data-label="Écart" class="moe-delta ${r.deltaCls}">${r.delta}</td>
                <td data-label="Draft accepté">${r.draft}</td>
                <td data-label="Résultat" class="moe-pass">${r.check}</td>
            </tr>`;
        }).join("");
    }

    function switchSubtab(target) {
        document.querySelectorAll(".moe-subtab-btn").forEach((btn) => {
            const active = btn.getAttribute("data-subtab") === target;
            btn.classList.toggle("active", active);
            btn.setAttribute("aria-selected", active ? "true" : "false");
        });
        document.querySelectorAll(".moe-view").forEach((view) => {
            view.classList.toggle("active", view.id === `moe-view-${target}`);
        });
        const cw = document.querySelector(".content-wrapper");
        if (cw) cw.scrollTop = 0;
    }

    function wireCopyButtons(root) {
        root.querySelectorAll("[data-copy-target]").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const targetId = btn.getAttribute("data-copy-target");
                const el = document.getElementById(targetId);
                if (!el) return;
                const orig = btn.textContent;
                try {
                    await navigator.clipboard.writeText(el.textContent.trim());
                    btn.textContent = "Copié ✓";
                    btn.classList.add("copied");
                    setTimeout(() => {
                        btn.textContent = orig;
                        btn.classList.remove("copied");
                    }, 1800);
                } catch (_) {
                    btn.textContent = "Impossible";
                    setTimeout(() => { btn.textContent = orig; }, 1500);
                }
            });
        });
    }

    function init() {
        if (window.MoeOnPremise.isInitialized) return;
        const root = document.getElementById("moe-on-premise");
        if (!root) return;

        // Sub-tabs
        root.querySelectorAll(".moe-subtab-btn").forEach((btn) => {
            btn.addEventListener("click", () => switchSubtab(btn.getAttribute("data-subtab")));
        });
        root.querySelectorAll("[data-goto-subtab]").forEach((btn) => {
            btn.addEventListener("click", () => switchSubtab(btn.getAttribute("data-goto-subtab")));
        });

        // Presets
        const presetsEl = document.getElementById("moe-presets");
        if (presetsEl) {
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
        }

        // Simulator controls
        [
            "moe-platform", "moe-vram", "moe-ram", "moe-ram-type",
            "moe-quant", "moe-ctx", "moe-ram-cap", "moe-avx512", "moe-mtp",
        ].forEach((id) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.addEventListener("input", () => {
                if (presetsEl) presetsEl.querySelectorAll(".moe-preset-btn").forEach((b) => b.classList.remove("active"));
                renderSimulator();
            });
            el.addEventListener("change", renderSimulator);
        });

        wireCopyButtons(root);
        renderBenchTable();
        renderSimulator();
        window.MoeOnPremise.isInitialized = true;
    }

    window.MoeOnPremise = {
        isInitialized: false,
        needsConfig: false,
        init,
    };
})();
