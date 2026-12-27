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

    const PRESETS = {
        laptop: { platform: "linux", vram: 8, mem: 64, memtype: "ddr4", quant: "UD-Q4_K_XL", ctx: 32768 },
        gamer: { platform: "linux", vram: 12, mem: 32, memtype: "ddr5", quant: "UD-IQ2_XXS", ctx: 32768 },
        workstation: { platform: "linux", vram: 24, mem: 64, memtype: "ddr5", quant: "UD-Q4_K_XL", ctx: 65536 },
        mac: { platform: "mac", vram: 8, mem: 128, memtype: "max", quant: "UD-Q4_K_XL", ctx: 65536 },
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

    function stepHtml(title, text, code, meta = {}) {
        const badge = meta.time ? `<span class="moe-step-time">${meta.time}</span>` : "";
        const codeBlock = code
            ? `<div class="moe-code"><div class="moe-code-head"><span>bash</span><button type="button" class="moe-copy">Copier</button></div><pre><code>${escapeHtml(code)}</code></pre></div>`
            : "";
        const expectedBlock = meta.expected
            ? `<p class="moe-step-expected"><span>Attendu :</span> ${meta.expected}</p>`
            : "";
        const noteBlock = meta.note ? `<p class="moe-step-note">${meta.note}</p>` : "";
        return `<li class="moe-step-item"><div class="moe-step-head"><h3>${title}</h3>${badge}</div><p class="moe-step-desc">${text}</p>${codeBlock}${expectedBlock}${noteBlock}</li>`;
    }

    function renderSteps(s, res) {
        const el = document.getElementById("moe-steps");
        if (!el) return;
        const q = QUANTS[s.quant];
        const slug = s.quant.toLowerCase();
        const fileGb = fmtNum(q.file, 0);
        const diskEl = document.getElementById("moe-install-disk");
        const timeEl = document.getElementById("moe-install-time");
        if (diskEl) diskEl.textContent = `~${Math.ceil(q.file + 3)} Go libres (NVMe)`;
        if (timeEl) timeEl.textContent = s.quant === "UD-IQ2_XXS" ? "10 à 15 min (1re fois)" : "20 à 30 min (1re fois)";

        const verifyCode =
            `curl http://127.0.0.1:8080/v1/chat/completions \\\n` +
            `  -H "Content-Type: application/json" \\\n` +
            `  -d '{"messages":[{"role":"user","content":"Bonjour"}],"max_tokens":1024}'`;

        const items = [];
        if (s.platform === "mac") {
            items.push(
                stepHtml(
                    "Installer les outils de compilation Apple",
                    "À faire une seule fois (Xcode complet n'est pas nécessaire).",
                    "xcode-select --install",
                    { time: "2 min", expected: "Outils en ligne de commande installés." }
                )
            );
            items.push(
                stepHtml(
                    "Cloner PolyStrata",
                    "Récupère le dépôt officiel dans un dossier local.",
                    "git clone --depth 1 https://github.com/simplexai-labs/PolyStrata.git\ncd PolyStrata",
                    { time: "10 s" }
                )
            );
            items.push(
                stepHtml(
                    "Compiler le moteur Metal et télécharger le modèle",
                    `Compile le moteur pour Apple Silicon puis télécharge les ${fileGb} Go du modèle (reprise automatique si coupure).`,
                    `./setup.sh --family nemochonk --model ${s.quant} \\\n  --context ${s.ctx} --vision no --yes --no-start`,
                    { time: "15 à 25 min", expected: `All set. Script généré : run-nemochonk-${slug}.sh` }
                )
            );
            items.push(
                stepHtml(
                    "Démarrer le serveur local",
                    "Le premier chargement prend une à trois minutes. Les suivants ne prennent que quelques secondes.",
                    `./terminal/run-nemochonk-${slug}.sh`,
                    { time: "1 à 3 min", expected: "ready: http://127.0.0.1:8080/v1" }
                )
            );
            items.push(
                stepHtml(
                    "Vérifier que l'API répond",
                    "Le serveur expose une API compatible OpenAI sur le port 8080 et une interface web sur http://127.0.0.1:8080/.",
                    verifyCode,
                    {
                        time: "10 s",
                        expected: "Une réponse JSON contenant le texte généré.",
                        note: "Je n'ai pas testé sur Mac : les commandes suivent la documentation de PolyStrata.",
                    }
                )
            );
        } else {
            if (res.capGb !== null) {
                items.push(
                    stepHtml(
                        "Ajouter un swap de 16 Go (filet de sécurité)",
                        "Évite que Linux coupe le processus si la RAM sature pendant le chargement initial. Passez cette étape si vous en avez déjà un (swapon --show).",
                        "sudo fallocate -l 16G /swapfile && sudo chmod 600 /swapfile\nsudo mkswap /swapfile && sudo swapon /swapfile",
                        { time: "10 s", expected: "16G actifs dans la sortie de swapon --show." }
                    )
                );
            }
            items.push(
                stepHtml(
                    "Cloner PolyStrata",
                    "Récupère le dépôt officiel dans un dossier local.",
                    "git clone --depth 1 https://github.com/simplexai-labs/PolyStrata.git\ncd PolyStrata",
                    { time: "10 s" }
                )
            );
            const key = res.capGb !== null ? "--ram-experts-mib" : "--kv";
            const extra =
                res.capGb !== null
                    ? `'--ram-experts-mib', '${res.capGb * 1024}', '--kv', 'q8_0'`
                    : `'--kv', 'q8_0'`;
            const step3Text =
                res.capGb !== null
                    ? `Compile le moteur CUDA pour votre GPU (~5 min), télécharge ${fileGb} Go (reprise auto), puis ajoute le plafond de ${res.capGb} Go de RAM et le cache KV q8_0 au JSON généré.`
                    : `Compile le moteur CUDA pour votre GPU (~5 min), télécharge ${fileGb} Go (reprise auto), puis active le cache KV q8_0 (aucun plafond RAM requis avec ${s.mem} Go).`;
            const step3Code =
                `STRATA_UV=1 ./setup.sh --family nemochonk --model ${s.quant} \\\n` +
                `  --context ${s.ctx} --vision no --yes --no-start && \\\n` +
                `python3 -c "import json; p='terminal/strata-nemochonk-${slug}.json'; \\\n` +
                `  c=json.load(open(p)); a=c['args']; \\\n` +
                `  a += [] if '${key}' in a else [${extra}]; \\\n` +
                `  json.dump(c, open(p,'w'), indent=1)"`;
            items.push(
                stepHtml(
                    "Installer, télécharger et configurer",
                    step3Text,
                    step3Code,
                    {
                        time: "20 à 30 min",
                        expected: `All set. + options ajoutées dans terminal/strata-nemochonk-${slug}.json`,
                        note: "STRATA_UV=1 utilise uv pour éviter d'installer python3-venv. Si vous relancez setup.sh plus tard, relancez aussi la commande python3.",
                    }
                )
            );
            items.push(
                stepHtml(
                    "Démarrer le serveur local",
                    "Le premier chargement prend une à trois minutes et peut figer le bureau le temps de lire le modèle. Les suivants prennent quelques secondes.",
                    `./terminal/run-nemochonk-${slug}.sh`,
                    { time: "1 à 3 min", expected: "ready: http://127.0.0.1:8080/v1" }
                )
            );
            items.push(
                stepHtml(
                    "Vérifier que l'API répond",
                    "Ouvrez http://127.0.0.1:8080/ dans votre navigateur pour suivre l'état, ou testez directement l'API compatible OpenAI :",
                    verifyCode,
                    { time: "10 s", expected: "Une réponse JSON contenant le texte généré." }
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

        const badgeEl = document.getElementById("moe-status-badge");
        if (badgeEl) {
            badgeEl.className = `moe-status-badge ${verdict.cls}`;
            badgeEl.textContent = verdict.title;
        }
        const verdictTextEl = document.getElementById("moe-verdict-text");
        if (verdictTextEl) {
            verdictTextEl.textContent = verdict.reason;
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
                    `<li><i class="vram"></i><span>Mémoire unifiée</span><strong>${fmtNum(res.vramSeg)} Go</strong></li>` +
                    (res.diskSeg > 0.05 ? `<li><i class="disk"></i><span>Disque SSD</span><strong>${fmtNum(res.diskSeg)} Go</strong></li>` : "");
            } else {
                const ramTag = res.capGb !== null ? `plafond ${res.capGb} Go` : "libre";
                legendEl.innerHTML =
                    `<li><i class="vram"></i><span>VRAM (GPU)</span><strong>${fmtNum(res.vramSeg)} Go</strong></li>` +
                    `<li><i class="ram"></i><span>RAM (${ramTag})</span><strong>${fmtNum(res.ramSeg)} Go</strong></li>` +
                    (res.diskSeg > 0.05 ? `<li><i class="disk"></i><span>Cache disque</span><strong>${fmtNum(res.diskSeg)} Go</strong></li>` : "");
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

        // Preset quick buttons
        root.querySelectorAll(".moe-preset").forEach((btn) => {
            btn.addEventListener("click", () => {
                const p = PRESETS[btn.getAttribute("data-preset")];
                if (!p) return;
                Object.assign(state, p);
                root.querySelectorAll(".moe-preset").forEach((b) => b.classList.toggle("active", b === btn));
                render();
            });
        });

        // Chip groups
        root.querySelectorAll(".moe-chip").forEach((btn) => {
            btn.addEventListener("click", () => {
                root.querySelectorAll(".moe-preset").forEach((b) => b.classList.remove("active"));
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
                const code = btn.closest(".moe-code")?.querySelector("code");
                if (!code) return;
                const orig = btn.textContent;
                let ok = false;
                try {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        await navigator.clipboard.writeText(code.textContent);
                        ok = true;
                    }
                } catch (_) {}
                if (!ok) {
                    try {
                        const ta = document.createElement("textarea");
                        ta.value = code.textContent;
                        ta.setAttribute("readonly", "");
                        ta.style.position = "fixed";
                        ta.style.opacity = "0";
                        document.body.appendChild(ta);
                        ta.select();
                        ok = document.execCommand("copy");
                        ta.remove();
                    } catch (_) {}
                }
                if (ok) {
                    btn.textContent = "Copié";
                    btn.classList.add("copied");
                } else {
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
