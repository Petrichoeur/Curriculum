/* ==========================================================================
   MoE On Premise - V4 (carnet de labo)
   Un seul état pilote le verdict, la répartition mémoire et les commandes.
   ========================================================================== */

(function () {
    "use strict";

    const QUANTS = {
        "UD-IQ2_XXS": {
            file: 24.9,
            arena: 20.5,
            base: 4.4,
            f: 0.44,
            hint: "2 bits : tient dans 32 Go de RAM, qualité en retrait.",
        },
        "UD-Q4_K_XL": {
            file: 53.4,
            arena: 47.9,
            base: 5.0,
            f: 1.0,
            hint: "4 bits : la version que j'ai testée.",
        },
        "UD-Q8_K_XL": {
            file: 58.0,
            arena: 47.9,
            base: 9.2,
            f: 1.02,
            hint: "Couches denses en BF16 : demande au moins 12 Go de VRAM.",
        },
    };

    const MAC_BW = {
        pro: 273,
        max: 546,
        ultra: 819,
    };

    const state = {
        platform: "linux",
        vram: 8,
        mem: 64,
        memtype: "ddr4",
        quant: "UD-Q4_K_XL",
        ctx: 32768,
    };

    function fmtNum(v, decimals = 1) {
        return v.toFixed(decimals).replace(".", ",");
    }

    function fmtDuration(sec) {
        const s = Math.max(1, Math.round(sec));
        if (s < 60) return `${s} s`;
        const m = Math.floor(s / 60);
        const r = s % 60;
        return r > 0 ? `${m} min ${r} s` : `${m} min`;
    }

    function escapeHtml(str) {
        return str
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
    }

    function compute(s) {
        const q = QUANTS[s.quant];
        const kv = (s.ctx / 32768) * 0.28;

        if (s.platform === "mac") {
            const usable = s.mem - Math.max(12, s.mem * 0.14);
            if (usable < q.base + kv + 4) {
                return {
                    noStart: true,
                    reason: `Il manque de la mémoire unifiée pour cette version (${fmtNum(q.file, 0)} Go).${s.quant !== "UD-IQ2_XXS" ? " Essayez UD-IQ2_XXS." : ""}`,
                    capGb: null,
                    vramSeg: 0,
                    ramSeg: 0,
                    diskSeg: q.arena,
                    tps: 0,
                    ttft: 0,
                    cov: 0,
                    ramText: "-",
                };
            }
            const inMem = Math.min(q.arena, usable - q.base - kv);
            const disk = Math.max(0, q.arena - inMem);
            const dr = disk / q.arena;
            const bw = MAC_BW[s.memtype] || MAC_BW.max;
            let tps = (96 * (bw / 800)) / Math.max(0.55, Math.sqrt(q.f));
            if (dr > 0.05) {
                tps *= Math.max(0.18, 1 - dr * 1.4);
            }
            const prefill = (2800 * (bw / 800)) / Math.max(0.55, Math.sqrt(q.f));
            const ttft = 15429 / prefill;
            return {
                noStart: false,
                capGb: null,
                vramSeg: q.base + kv + inMem,
                ramSeg: 0,
                diskSeg: disk,
                disk,
                dr,
                tps,
                ttft,
                cov: inMem / q.arena,
                ramText: `~${Math.round(q.base + kv + inMem)} Go sur ${s.mem}`,
            };
        }

        // PC Linux
        const fixed = q.base + kv + 0.6;
        if (s.vram < fixed + 0.3) {
            return {
                noStart: true,
                reason: `Le cœur du modèle et le cache KV demandent environ ${fmtNum(fixed, 1)} Go de VRAM ; la carte en a ${s.vram}.${s.quant !== "UD-IQ2_XXS" ? " Essayez UD-IQ2_XXS." : ""}`,
                capGb: null,
                vramSeg: s.vram,
                ramSeg: 0,
                diskSeg: q.arena,
                tps: 0,
                ttft: 0,
                cov: 0,
                ramText: "-",
            };
        }

        const vramExp = Math.min(q.arena, s.vram - fixed);
        const cov = vramExp / q.arena;
        const outside = q.arena - vramExp;

        let capGb = null;
        let ramExp = outside;
        if (s.mem - 20 < outside) {
            capGb = Math.floor(s.mem / 2);
            ramExp = Math.min(outside, capGb);
        }

        const disk = Math.max(0, outside - ramExp);
        const dr = disk / q.arena;

        const hit = Math.min(0.95, 0.1 + Math.pow(cov, 0.58) * 0.88);
        const bw = s.memtype === "ddr4" ? 51 : 90;
        const gpuMs = 11.2 * (s.vram >= 20 ? 0.72 : s.vram >= 12 ? 0.88 : 1);
        const cpuMs = (20.5 * q.f * (1 - hit)) / (bw / 51);
        const diskMs = dr > 0.02 ? dr * (ramExp < outside * 0.5 ? 60 : 22) : 0;
        const tps = 1000 / Math.max(5.5, gpuMs + cpuMs + diskMs);

        const prefill =
            410 *
            (s.vram >= 40 ? 2.8 : s.vram >= 20 ? 1.9 : s.vram >= 12 ? 1.3 : 1) *
            Math.pow(1 / Math.max(0.5, q.f), 0.45) *
            (s.memtype === "ddr5" ? 1.25 : 1);
        const ttft = 15429 / prefill;

        return {
            noStart: false,
            fixed,
            capGb,
            vramSeg: q.base + kv + vramExp,
            ramSeg: ramExp,
            diskSeg: disk,
            disk,
            dr,
            tps,
            ttft,
            cov,
            ramText: capGb !== null ? `${capGb} Go sur ${s.mem}` : `~${Math.round(ramExp)} Go sur ${s.mem}`,
        };
    }

    function getVerdict(s, res) {
        if (res.noStart) {
            return { cls: "bad", title: "Ne démarre pas", reason: res.reason };
        }
        if (res.dr > 0.35 || res.tps < 8) {
            const extra = s.quant !== "UD-IQ2_XXS" ? " Avec UD-IQ2_XXS (25 Go), tout tiendrait en mémoire." : "";
            return {
                cls: "bad",
                title: "Tourne, mais lentement",
                reason: `Environ ${fmtNum(res.disk, 1)} Go d'experts seraient relus depuis le disque à chaque appel.${extra}`,
            };
        }
        const pct = Math.round(res.cov * 100);
        if (s.platform === "linux" && (res.disk > 0 || s.vram - res.fixed < 3)) {
            return {
                cls: "warn",
                title: "Tourne, marge serrée",
                reason: `Seuls ${pct} % des experts tiennent en VRAM ; le reste est calculé par le CPU. La vitesse dépend surtout de la bande passante de votre RAM.`,
            };
        }
        return {
            cls: "ok",
            title: "Tourne confortablement",
            reason:
                s.platform === "mac"
                    ? "Le modèle tient entièrement en mémoire unifiée."
                    : `${pct} % des experts en VRAM, le reste en RAM.`,
        };
    }

    function stepHtml(title, text, code, note) {
        const codeBlock = code
            ? `<div class="moe-code"><pre><code>${escapeHtml(code)}</code></pre><button type="button" class="moe-copy">Copier</button></div>`
            : "";
        const noteBlock = note ? `<p class="moe-note">${note}</p>` : "";
        return `<li class="moe-step"><h3>${title}</h3><p>${text}</p>${codeBlock}${noteBlock}</li>`;
    }

    function renderSteps(s, res) {
        const el = document.getElementById("moe-steps");
        if (!el) return;
        const q = QUANTS[s.quant];
        const slug = s.quant.toLowerCase();
        const fileGb = fmtNum(q.file, 0);
        const verifyCode =
            `curl http://127.0.0.1:8080/v1/chat/completions \\\n` +
            `  -H "Content-Type: application/json" \\\n` +
            `  -d '{"messages":[{"role":"user","content":"Bonjour"}],"max_tokens":1024}'`;

        const items = [];
        if (s.platform === "mac") {
            items.push(
                stepHtml(
                    "Installer les outils de compilation",
                    "Une seule fois. Xcode complet n'est pas nécessaire.",
                    "xcode-select --install"
                )
            );
            items.push(
                stepHtml(
                    "Cloner PolyStrata",
                    "",
                    "git clone --depth 1 https://github.com/simplexai-labs/PolyStrata.git\ncd PolyStrata"
                )
            );
            items.push(
                stepHtml(
                    "Compiler le moteur Metal et télécharger le modèle",
                    `Environ 7 minutes de compilation, puis ${fileGb} Go de téléchargement.`,
                    `./setup.sh --family nemochonk --model ${s.quant} \\\n  --context ${s.ctx} --vision no --yes --no-start`
                )
            );
            items.push(
                stepHtml(
                    "Démarrer le serveur",
                    "Le premier chargement prend une à trois minutes et peut figer le bureau le temps de lire le modèle. Les suivants prennent quelques secondes.",
                    `./terminal/run-nemochonk-${slug}.sh`
                )
            );
            items.push(
                stepHtml(
                    "Vérifier",
                    "Le serveur expose une API compatible OpenAI sur le port 8080, et une page de suivi sur http://127.0.0.1:8080/.",
                    verifyCode,
                    "Je n'ai pas testé sur Mac : les commandes suivent la documentation de PolyStrata."
                )
            );
        } else {
            if (res.capGb !== null) {
                items.push(
                    stepHtml(
                        "Ajouter un swap de 16 Go",
                        "Sans swap, si la RAM sature pendant le chargement, Linux tue le processus ; avec, il ralentit au lieu de planter. Inutile si vous en avez déjà un (vérifiez avec swapon --show).",
                        "sudo fallocate -l 16G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile"
                    )
                );
            }
            items.push(
                stepHtml(
                    "Cloner PolyStrata",
                    "",
                    "git clone --depth 1 https://github.com/simplexai-labs/PolyStrata.git\ncd PolyStrata"
                )
            );
            const key = res.capGb !== null ? "--ram-experts-mib" : "--kv";
            const extra =
                res.capGb !== null
                    ? `'--ram-experts-mib', '${res.capGb * 1024}', '--kv', 'q8_0'`
                    : `'--kv', 'q8_0'`;
            const step3Text =
                res.capGb !== null
                    ? `Le script compile le moteur pour votre GPU (environ 5 minutes), télécharge ${fileGb} Go depuis Hugging Face (un téléchargement interrompu reprend là où il s'était arrêté), puis la dernière ligne ajoute deux options au fichier de configuration : un plafond de ${res.capGb} Go de RAM pour les experts, soit la moitié de vos ${s.mem} Go, et le cache KV compressé. STRATA_UV=1 utilise uv pour l'environnement Python, ce qui évite d'avoir besoin du paquet python3-venv.`
                    : `Le script compile le moteur pour votre GPU (environ 5 minutes), télécharge ${fileGb} Go depuis Hugging Face (un téléchargement interrompu reprend là où il s'était arrêté), puis la dernière ligne active le cache KV compressé ; avec ${s.mem} Go, aucun plafond de RAM n'est nécessaire. STRATA_UV=1 utilise uv pour l'environnement Python, ce qui évite d'avoir besoin du paquet python3-venv.`;
            const step3Code =
                `STRATA_UV=1 ./setup.sh --family nemochonk --model ${s.quant} \\\n` +
                `  --context ${s.ctx} --vision no --yes --no-start && \\\n` +
                `python3 -c "import json; p='terminal/strata-nemochonk-${slug}.json'; c=json.load(open(p)); a=c['args']; a += [] if '${key}' in a else [${extra}]; json.dump(c, open(p,'w'), indent=1)"`;
            items.push(
                stepHtml(
                    "Installer, télécharger et configurer",
                    step3Text,
                    step3Code,
                    "Si vous relancez setup.sh plus tard, relancez aussi la dernière ligne : setup réécrit le fichier de configuration."
                )
            );
            items.push(
                stepHtml(
                    "Démarrer le serveur",
                    "Le premier chargement prend une à trois minutes et peut figer le bureau le temps de lire le modèle. Les suivants prennent quelques secondes.",
                    `./terminal/run-nemochonk-${slug}.sh`
                )
            );
            items.push(
                stepHtml(
                    "Vérifier",
                    "Le serveur expose une API compatible OpenAI sur le port 8080, et une page de suivi sur http://127.0.0.1:8080/.",
                    verifyCode
                )
            );
        }

        el.innerHTML = items.join("");
    }

    function setSeg(id, val) {
        const el = document.getElementById(id);
        if (!el) return;
        if (val > 0.05) {
            el.style.display = "block";
            el.style.flexGrow = String(val);
        } else {
            el.style.display = "none";
            el.style.flexGrow = "0";
        }
    }

    function render() {
        const isMac = state.platform === "mac";

        document.querySelectorAll(".moe-chip").forEach((btn) => {
            const field = btn.getAttribute("data-field");
            const val = btn.getAttribute("data-value");
            const active = String(state[field]) === val;
            btn.classList.toggle("active", active);
            btn.setAttribute("aria-pressed", active ? "true" : "false");
        });

        const vramField = document.getElementById("moe-field-vram");
        if (vramField) vramField.style.display = isMac ? "none" : "";

        const memLabel = document.getElementById("moe-mem-label");
        if (memLabel) memLabel.textContent = isMac ? "Mémoire unifiée" : "RAM";

        const mtPc = document.getElementById("moe-memtype-pc");
        const mtMac = document.getElementById("moe-memtype-mac");
        if (mtPc) mtPc.style.display = isMac ? "none" : "";
        if (mtMac) mtMac.style.display = isMac ? "" : "none";

        const hint = document.getElementById("moe-quant-hint");
        if (hint) hint.textContent = QUANTS[state.quant].hint;

        const res = compute(state);
        const verdict = getVerdict(state, res);

        const verdictEl = document.getElementById("moe-verdict");
        if (verdictEl) {
            verdictEl.className = `moe-verdict ${verdict.cls}`;
            verdictEl.innerHTML = `<strong>${verdict.title}</strong><span>${verdict.reason}</span>`;
        }

        const tpsEl = document.getElementById("moe-out-tps");
        const ttftEl = document.getElementById("moe-out-ttft");
        const ramEl = document.getElementById("moe-out-ram");

        if (res.noStart) {
            if (tpsEl) tpsEl.textContent = "-";
            if (ttftEl) ttftEl.textContent = "-";
            if (ramEl) ramEl.textContent = "-";
        } else {
            const lo = Math.max(1, Math.round(res.tps * 0.8));
            const hi = Math.round(res.tps * 1.15);
            if (tpsEl) tpsEl.textContent = `${lo} à ${hi} tok/s`;
            if (ttftEl) ttftEl.textContent = fmtDuration(res.ttft);
            if (ramEl) ramEl.textContent = res.ramText;
        }

        setSeg("moe-sim-seg-vram", res.vramSeg);
        setSeg("moe-sim-seg-ram", res.ramSeg);
        setSeg("moe-sim-seg-disk", res.diskSeg);

        const legendEl = document.getElementById("moe-sim-legend");
        if (legendEl) {
            if (isMac) {
                legendEl.innerHTML =
                    `<li><i class="vram"></i><strong>Mémoire unifiée (${fmtNum(res.vramSeg)} Go) :</strong> Modèle chargé en mémoire partagée.</li>` +
                    `<li><i class="disk"></i><strong>Disque (${fmtNum(res.diskSeg)} Go) :</strong> Experts relus depuis le SSD si besoin.</li>`;
            } else {
                const ramLabel = res.capGb !== null ? `${fmtNum(res.ramSeg)} Go, plafond ${res.capGb} Go` : `${fmtNum(res.ramSeg)} Go, sans plafond`;
                legendEl.innerHTML =
                    `<li><i class="vram"></i><strong>VRAM (${fmtNum(res.vramSeg)} Go) :</strong> Couches denses, cache KV et experts chauds.</li>` +
                    `<li><i class="ram"></i><strong>RAM (${ramLabel}) :</strong> Experts calculés par le CPU.</li>` +
                    `<li><i class="disk"></i><strong>Cache disque (${fmtNum(res.diskSeg)} Go) :</strong> Experts rarement appelés, relus depuis le SSD sinon.</li>`;
            }
        }

        const summaryEl = document.getElementById("moe-cfg-summary");
        if (summaryEl) {
            const ctxK = `${state.ctx / 1024}K`;
            summaryEl.textContent = isMac
                ? `Mac · ${state.mem} Go unifiés · ${state.quant} · ${ctxK}`
                : `PC Linux · ${state.vram} Go VRAM · ${state.mem} Go RAM · ${state.quant} · ${ctxK}`;
        }

        renderSteps(state, res);
    }

    const VALID_TABS = ["results", "machine", "install", "limits"];

    function switchTab(name, opts = {}) {
        if (!VALID_TABS.includes(name)) name = "results";
        let activeBtn = null;
        document.querySelectorAll(".moe-tab").forEach((btn) => {
            const active = btn.getAttribute("data-tab") === name;
            btn.classList.toggle("active", active);
            btn.setAttribute("aria-selected", active ? "true" : "false");
            btn.tabIndex = active ? 0 : -1;
            if (active) activeBtn = btn;
        });
        document.querySelectorAll(".moe-view").forEach((view) => {
            view.classList.toggle("active", view.id === `moe-view-${name}`);
        });
        try {
            sessionStorage.setItem("moe-tab", name);
        } catch (_) {}
        if (opts.focus && activeBtn) activeBtn.focus();
        const tablist = document.querySelector(".moe-tabs");
        if (tablist && tablist.getBoundingClientRect().top < 0) {
            tablist.scrollIntoView({ block: "start" });
        }
    }

    function init() {
        if (window.MoeOnPremise.isInitialized) return;
        const root = document.getElementById("moe-on-premise");
        if (!root) return;

        // Tab buttons & keyboard navigation
        const tablist = root.querySelector(".moe-tabs");
        if (tablist) {
            tablist.addEventListener("click", (ev) => {
                const btn = ev.target.closest(".moe-tab");
                if (!btn) return;
                switchTab(btn.getAttribute("data-tab"));
            });
            tablist.addEventListener("keydown", (ev) => {
                const tabs = Array.from(tablist.querySelectorAll(".moe-tab"));
                const idx = tabs.indexOf(document.activeElement);
                if (idx === -1) return;
                let nextIdx = null;
                if (ev.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
                else if (ev.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
                else if (ev.key === "Home") nextIdx = 0;
                else if (ev.key === "End") nextIdx = tabs.length - 1;
                if (nextIdx !== null) {
                    ev.preventDefault();
                    switchTab(tabs[nextIdx].getAttribute("data-tab"), { focus: true });
                }
            });
        }

        // Cross-tab navigation buttons
        root.querySelectorAll("[data-goto-tab]").forEach((btn) => {
            btn.addEventListener("click", () => {
                switchTab(btn.getAttribute("data-goto-tab"));
            });
        });

        // Chip groups
        root.querySelectorAll(".moe-chip").forEach((btn) => {
            btn.addEventListener("click", () => {
                const field = btn.getAttribute("data-field");
                const raw = btn.getAttribute("data-value");
                if (field === "platform") {
                    if (state.platform === raw) return;
                    state.platform = raw;
                    state.memtype = raw === "mac" ? "max" : "ddr4";
                } else if (field === "vram" || field === "mem" || field === "ctx") {
                    state[field] = parseInt(raw, 10);
                } else {
                    state[field] = raw;
                }
                render();
            });
        });

        // Event delegation for copy buttons inside dynamically rendered steps
        const stepsEl = document.getElementById("moe-steps");
        if (stepsEl) {
            stepsEl.addEventListener("click", async (ev) => {
                const btn = ev.target.closest(".moe-copy");
                if (!btn) return;
                const code = btn.parentElement.querySelector("code");
                if (!code) return;
                const orig = btn.textContent;
                try {
                    await navigator.clipboard.writeText(code.textContent);
                    btn.textContent = "Copié";
                    btn.classList.add("copied");
                } catch (_) {
                    btn.textContent = "Erreur";
                }
                setTimeout(() => {
                    btn.textContent = orig;
                    btn.classList.remove("copied");
                }, 1500);
            });
        }

        render();
        let saved = "results";
        try {
            const v = sessionStorage.getItem("moe-tab");
            if (v && VALID_TABS.includes(v)) saved = v;
        } catch (_) {}
        switchTab(saved);
        window.MoeOnPremise.isInitialized = true;
    }

    window.MoeOnPremise = {
        isInitialized: false,
        needsConfig: false,
        init,
    };
})();
