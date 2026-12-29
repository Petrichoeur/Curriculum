/* ==========================================
   MODULE: DIGITAL TWIN (Fast Tickers & Loading)
   ========================================== */

const DigitalTwin = {
    isInitialized: false,
    _modelFetched: false,
    config: null,
    history: [],
    isLoading: false,
    currentModel: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    availableModels: [],
    _telemetrySession: [],
    _globalSummaryFetched: false,
    _graphReady: false,

    // Phrases d'ambiance pour le chargement
    loadingPhrases: [
        "Récupération des données bio-numériques...",
        "Initialisation du jumeau numérique...",
        "Connexion neurale à Florian...",
        "Reverse-proxy sur Bio-FireWall interne...",
        "Difficulté à récupérer donnée Génétique...",
        "Synchronisation des souvenirs...",
        "Déchiffrement de la syntaxe mnémotechnique...",
        "Analyse des schémas cognitifs...",
        "Recompilation des fragments de personnalité..."
    ],

    /**
     * Point d'entrée principal.
     */
    init: function (data) {
        console.log("[Digital Twin] Initialisation...");
        this.config = data;

        // 1. Remplir la barre latérale (Profil + Tickers)
        this.renderProfile();

        // Si c'est la première fois qu'on lance le module :
        if (!this.isInitialized) {
            // 2. Activer les écouteurs d'événements
            this.setupListeners();

            // 3. Message d'accueil système
            this.addMessage('system', `
                <strong>SYSTEM:</strong> Connexion au Jumeau Numérique établie.<br>
                <strong>Profil chargé :</strong> ${this.escapeHtml(data.identity.name)}<br>
                <strong>Statut :</strong> En ligne et prêt à discuter.<br>
                <em>(Posez-moi une question sur mon parcours, mes compétences ou mes projets...)</em>
            `, true);

            // 4. Questions rapides cliquables
            this.renderStarters();

            // 5. Formater le nom du modèle affiché par défaut + charger le catalogue :free
            this.initModelSelector();
            this.restoreSessionTelemetry();
            if (window.ReasoningGraph) window.ReasoningGraph.init();

            this.isInitialized = true;
        }
    },

    initModelSelector: function () {
        const select = document.getElementById('chat-model-select');
        if (!select || select._bound) return;
        select._bound = true;
        try {
            const saved = localStorage.getItem('iaops_selected_free_model');
            if (saved && saved.endsWith(':free')) this.currentModel = saved;
        } catch (_) {}
        select.addEventListener('change', () => {
            const val = select.value;
            if (val && val.endsWith(':free')) {
                this.currentModel = val;
                try { localStorage.setItem('iaops_selected_free_model', val); } catch (_) {}
                this.updateModelDisplay(val);
            }
        });
    },

    populateModelSelector: function (models, defaultModel) {
        const select = document.getElementById('chat-model-select');
        if (!select || !Array.isArray(models) || models.length === 0) return;
        this.availableModels = models;
        select.innerHTML = models.map(m =>
            `<option value="${this.escapeHtml(m.id)}">${this.escapeHtml(m.label || this.formatModelName(m.id))}</option>`
        ).join('');
        let saved = null;
        try { saved = localStorage.getItem('iaops_selected_free_model'); } catch (_) {}
        const chosen = models.some(m => m.id === saved) ? saved : (models.some(m => m.id === defaultModel) ? defaultModel : models[0].id);
        this.currentModel = chosen;
        select.value = chosen;
        this.updateModelDisplay(chosen);
    },

    restoreSessionTelemetry: function () {
        try {
            const raw = sessionStorage.getItem('iaops_session_telemetry');
            const arr = raw ? JSON.parse(raw) : [];
            if (Array.isArray(arr) && arr.length > 0) {
                this._telemetrySession = arr;
                this.updateTelemetryHUD(arr[arr.length - 1]);
            }
        } catch (_) {}
    },

    updateTelemetryHUD: function (tel) {
        if (!tel) return;
        const hud = document.getElementById('telemetry-hud');
        if (hud) hud.hidden = false;
        const ttftEl = document.getElementById('tel-ttft');
        const tpsEl = document.getElementById('tel-tps');
        const tokEl = document.getElementById('tel-tokens');
        const energyEl = document.getElementById('tel-energy');
        const costEl = document.getElementById('tel-cost');
        const archEl = document.getElementById('tel-arch-stats');
        const sessionEl = document.getElementById('tel-session-stats');

        if (ttftEl) {
            ttftEl.textContent = tel.cached ? `⚡ ${tel.ttft_ms} ms` : `${tel.ttft_ms} ms`;
            ttftEl.style.color = tel.cached ? '#34d399' : (tel.ttft_ms < 1200 ? '#6ee7b7' : (tel.ttft_ms < 3000 ? '#fcd34d' : '#fca5a5'));
        }
        if (tpsEl) tpsEl.textContent = tel.cached ? 'CACHE' : `${tel.tokens_per_sec} tok/s`;
        if (tokEl) tokEl.textContent = `${tel.prompt_tokens} / ${tel.completion_tokens}${tel.usage_exact ? '' : ' ~'}`;
        if (energyEl) energyEl.textContent = tel.cached ? '0 mWh' : `${tel.energy_mwh} mWh`;
        if (costEl) costEl.textContent = `$${Number(tel.cost_usd || 0).toFixed(4)}`;
        if (archEl) archEl.textContent = tel.cached
            ? `Cache HIT (${tel.cache_source || 'mem'})`
            : `${String(tel.arch || 'moe').toUpperCase()} · ${tel.active_params_b || '?'}B actifs`;

        if (sessionEl && this._telemetrySession.length > 0) {
            const n = this._telemetrySession.length;
            const avgTtft = Math.round(this._telemetrySession.reduce((s, x) => s + (x.ttft_ms || 0), 0) / n);
            const avgTps = (this._telemetrySession.reduce((s, x) => s + (x.tokens_per_sec || 0), 0) / n).toFixed(1);
            sessionEl.textContent = `${n} req · ${avgTtft} ms · ${avgTps} tok/s`;
        }
    },

    recordSessionTelemetry: function (tel) {
        if (!tel) return;
        this._telemetrySession.push(tel);
        if (this._telemetrySession.length > 50) this._telemetrySession.shift();
        try {
            sessionStorage.setItem('iaops_session_telemetry', JSON.stringify(this._telemetrySession));
        } catch (_) {}
        this.updateTelemetryHUD(tel);
    },

    fetchGlobalTelemetrySummary: async function () {
        if (this._globalSummaryFetched) return;
        this._globalSummaryFetched = true;
        const el = document.getElementById('tel-global-stats');
        if (!el) return;
        try {
            const res = await fetch('/api/telemetry-summary');
            if (!res.ok) return;
            const data = await res.json();
            if (data && data.available) {
                el.textContent = `${data.p50_ttft_ms} / ${data.p95_ttft_ms} ms (${data.count} req)`;
            } else {
                el.textContent = 'Mode local (sessionStorage)';
            }
        } catch (_) {}
    },

    formatModelName: function (rawModel) {
        if (!rawModel) return '';
        const isEn = window.I18n && window.I18n.lang && window.I18n.lang !== 'fr';
        if (rawModel === 'iaops/local-graphrag') return isEn ? 'Local knowledge base' : 'Base locale';
        if (rawModel === 'iaops-cache/canonical') return isEn ? 'Cached answer' : 'Réponse en cache';
        const stripped = String(rawModel).replace(/:free$/i, '');
        const afterSlash = stripped.includes('/') ? stripped.split('/').pop() : stripped;
        return afterSlash
            .replace(/-a\d+b$/i, '')
            .split('-')
            .map(part => {
                if (/^\d+b$/i.test(part)) return part.toUpperCase();
                if (/^\d+$/.test(part)) return part;
                return part.charAt(0).toUpperCase() + part.slice(1);
            })
            .join(' ')
            .replace(/\s+(\d+)\s+/, '-$1 ');
    },

    renderStarters: function () {
        const container = document.getElementById('chat-starters');
        if (!container) return;
        const lang = window.I18n ? window.I18n.lang : 'fr';
        const starters = lang === 'fr' ? [
            "Comment dimensionner la VRAM d'un LLM en local ?",
            "Pourquoi tu refuses les notebooks Jupyter en production ?",
            "Explique-moi l'architecture vocale locale de Mirza",
            "Cloud vs On-Prem pour des LLM : ton retour terrain ?"
        ] : [
            "How do you size VRAM for a local LLM?",
            "Why do you refuse Jupyter notebooks in production?",
            "Explain Mirza's local voice architecture",
            "Cloud vs On-Prem for LLMs: your field feedback?"
        ];
        container.innerHTML = starters.map(q =>
            `<button type="button" class="chat-starter-chip">${this.escapeHtml(q)}</button>`
        ).join('');
        container.querySelectorAll('.chat-starter-chip').forEach(btn => {
            btn.addEventListener('click', () => {
                if (this.isLoading) return;
                const q = btn.textContent.trim();
                if (!q) return;
                container.classList.add('hidden');
                this.addMessage('user', q);
                this.callAPI(q);
            });
        });
    },

    onActivate: function () {
        if (window.ReasoningGraph) window.ReasoningGraph.init();
        if (!this._modelFetched) {
            this._modelFetched = true;
            this.fetchActiveModel();
        }
        this.fetchGlobalTelemetrySummary();
    },

    fetchActiveModel: async function () {
        try {
            const res = await fetch('/api/chat');
            if (res.ok) {
                const info = await res.json();
                if (Array.isArray(info.models) && info.models.length > 0) {
                    this.populateModelSelector(info.models, info.model);
                } else if (info.model) {
                    this.updateModelDisplay(info.model);
                }
            }
        } catch (e) {
            // Fallback silencieux sur le modèle par défaut
        }
    },

    updateModelDisplay: function (modelName) {
        if (!modelName) return;
        // Ne jamais remplacer le modèle choisi par un pseudo-modèle (cache / base locale)
        if (String(modelName).endsWith(':free')) this.currentModel = modelName;
        const el = document.getElementById('active-model-display');
        if (el) {
            el.textContent = this.formatModelName(modelName);
            el.setAttribute('title', modelName);
        }
    },

    /* ==========================================
       RENDU GRAPHIQUE (Sidebar Gauche)
       ========================================== */
    renderProfile: function () {
        const data = this.config;
        const id = data.identity;

        const setTxt = (elementId, text) => {
            const el = document.getElementById(elementId);
            if (el) el.textContent = text;
        };

        // Identité de base avec effet GLITCH
        const nameEl = document.getElementById('name-placeholder');
        if (nameEl) {
            nameEl.textContent = id.name;
            nameEl.setAttribute('data-text', id.name);
        };
        setTxt('title-placeholder', id.role);
        setTxt('tagline-placeholder', `"${id.tagline}"`);

        // Lien LinkedIn (CV retiré)
        const liBtn = document.getElementById('linkedin-btn');
        if (liBtn) {
            liBtn.href = id.linkedin.startsWith('http') ? id.linkedin : `https://${id.linkedin}`;
        }

        // Bio (localisation uniquement : l'âge n'est pas affiché publiquement)
        const bioEl = document.getElementById('bio-text');
        if (bioEl) {
            bioEl.innerHTML = `
                <div class="bio-line">Localisation : ${this.escapeHtml(id.location)}</div>
            `;
        }

        // --- CHIPS DE COMPÉTENCES & INTÉRÊTS (lisibles instantanément) ---
        const hs = data.hard_skills || {};
        this.renderSkillChips('skills-core', [
            ...(hs.god_tier || []),
            ...(hs.expert || []).slice(0, 4)
        ], 5);
        this.renderSkillChips('skills-genai', [
            ...(hs.agentic_genai || []),
            ...(hs.expert || []).slice(4)
        ], 5);
        this.renderSkillChips('skills-infra', [
            ...(hs.competent || []),
            ...(hs.notions_hobbies || [])
        ], 5);
        const interests = data.interests || {};
        this.renderSkillChips('skills-interests', [
            ...(interests.music || []).slice(0, 2),
            ...(interests.reading || []).slice(0, 2),
            ...(interests.other || []).slice(0, 2)
        ], 6);

        // --- PARCOURS & DISTINCTIONS SUR L'ACCUEIL (#home-career) ---
        this.renderHomeCareer(data);
    },

    cleanSkillLabel: function (raw) {
        return String(raw ?? '').split('(')[0].trim();
    },

    renderSkillChips: function (containerId, items, limit) {
        const container = document.getElementById(containerId);
        if (!container) return;
        const cleaned = Array.from(new Set((items || []).map(i => this.cleanSkillLabel(i)).filter(Boolean)));
        if (cleaned.length === 0) {
            container.innerHTML = '';
            return;
        }
        const render = (expanded) => {
            const visible = expanded ? cleaned : cleaned.slice(0, limit);
            const remaining = cleaned.length - visible.length;
            container.innerHTML = visible.map(label =>
                `<span class="skill-chip">${this.escapeHtml(label)}</span>`
            ).join('') + (remaining > 0
                ? `<button type="button" class="skill-chip-more">+${remaining}</button>`
                : (expanded && cleaned.length > limit
                    ? `<button type="button" class="skill-chip-more">−</button>`
                    : ''));
            const toggle = container.querySelector('.skill-chip-more');
            if (toggle) {
                toggle.addEventListener('click', () => render(!expanded));
            }
        };
        render(false);
    },

    renderHomeCareer: function (data) {
        const container = document.getElementById('home-career');
        if (!container) return;
        const timeline = data.career_timeline || [];
        const achievements = data.achievements || [];
        const formations = data.formations || [];

        const timelineHtml = timeline.map(item => `
            <article class="career-item">
                <div class="career-period">${this.escapeHtml(item.period)}</div>
                <div class="career-body">
                    <h3 class="career-role">${this.escapeHtml(item.role)}</h3>
                    <div class="career-company">${this.escapeHtml(item.company)} <span class="career-loc">· ${this.escapeHtml(item.location)}</span></div>
                    <p class="career-details">${this.escapeHtml(item.details)}</p>
                </div>
            </article>
        `).join('');

        const badgesHtml = [
            ...achievements.map(a => `<span class="career-badge achievement">${this.escapeHtml(a)}</span>`),
            ...formations.map(f => `<span class="career-badge formation">${this.escapeHtml(f)}</span>`)
        ].join('');

        container.innerHTML = `
            <div class="home-section-head">
                <h2>Parcours &amp; Terrain</h2>
                <p>De l'enseignement des mathématiques à l'industrialisation de plateformes IA à l'échelle bancaire.</p>
            </div>
            <div class="career-timeline">${timelineHtml}</div>
            ${badgesHtml ? `<div class="career-badges-block"><h3>Distinctions &amp; Formations</h3><div class="career-badges">${badgesHtml}</div></div>` : ''}
        `;
    },

    /* ==========================================
       GESTION DU CHAT & LISTENER
       ========================================== */
    setLoadingState: function (loading) {
        this.isLoading = loading;
        const input = document.getElementById('user-input');
        const btn = document.getElementById('send-btn');
        if (input) {
            input.disabled = loading;
            if (!loading) input.focus();
        }
        if (btn) {
            btn.disabled = loading;
            btn.style.opacity = loading ? '0.5' : '1';
            btn.style.cursor = loading ? 'not-allowed' : 'pointer';
        }
    },

    setupListeners: function () {
        const input = document.getElementById('user-input');
        const btn = document.getElementById('send-btn');

        if (!input || !btn) return;

        const newBtn = btn.cloneNode(true);
        btn.parentNode.replaceChild(newBtn, btn);
        const newInput = input.cloneNode(true);
        input.parentNode.replaceChild(newInput, input);

        const handleSend = () => {
            if (this.isLoading) return;
            const text = newInput.value.trim();
            if (!text) return;
            const startersEl = document.getElementById('chat-starters');
            if (startersEl) startersEl.classList.add('hidden');
            this.addMessage('user', text);
            newInput.value = '';
            this.callAPI(text);
        };

        newBtn.addEventListener('click', handleSend);
        newInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleSend();
        });
    },

    msg: function (fr, en) {
        return (window.I18n && window.I18n.lang && window.I18n.lang !== 'fr') ? en : fr;
    },

    /**
     * Échappe le HTML pour prévenir les injections.
     */
    escapeHtml: function (text) {
        return String(text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    /**
     * Formate le markdown léger de façon sûre (après échappement).
     */
    formatMarkdown: function (rawText) {
        let text = this.escapeHtml(rawText);

        // 1. Blocs de code ```...```
        const codeBlocks = [];
        text = text.replace(/```(?:[a-zA-Z0-9_-]+)?\n?([\s\S]*?)```/g, (_, code) => {
            const index = codeBlocks.length;
            codeBlocks.push(`<pre><code>${code.trim()}</code></pre>`);
            return `__CODE_BLOCK_${index}__`;
        });

        // 2. Code inline `code`
        text = text.replace(/`([^`\n]+)`/g, '<code>$1</code>');

        // 3. Gras **texte**
        text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

        // 4. Italique *texte*
        text = text.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');

        // 4b. Liens internes uniquement [texte](#ancre) (aucune URL externe injectée)
        text = text.replace(/\[([^\]\n]{1,80})\]\((#[a-zA-Z0-9_\-/]{1,80})\)/g, '<a href="$2" class="chat-internal-link">$1</a>');

        // 5. Retours à la ligne
        text = text.replace(/\n/g, '<br>');

        // 6. Restauration des blocs de code (callback pour neutraliser les séquences $&, $$, etc.)
        codeBlocks.forEach((block, idx) => {
            text = text.replace(`__CODE_BLOCK_${idx}__`, () => block);
        });

        return text;
    },

    /**
     * @param {string} role
     * @param {string} text
     * @param {boolean} trusted
     * @param {string|null} model
     */
    addMessage: function (role, text, trusted = false, model = null) {
        const chatWindow = document.getElementById('chat-window');
        if (!chatWindow) return null;

        const div = document.createElement('div');
        div.className = `message ${role}-msg`;

        let body = null;
        if (role === 'bot') {
            const header = document.createElement('div');
            header.className = 'msg-header';

            const author = document.createElement('span');
            author.className = 'msg-author';
            author.textContent = 'FLORIAN (AI)';
            header.appendChild(author);

            const displayModel = model || this.currentModel;
            if (displayModel) {
                const badge = document.createElement('span');
                badge.className = 'msg-model-badge';
                badge.title = displayModel;
                badge.textContent = this.formatModelName(displayModel);
                header.appendChild(badge);
            }
            div.appendChild(header);

            body = document.createElement('div');
            body.className = 'msg-body';
            body.innerHTML = trusted ? text : this.formatMarkdown(text);
            div.appendChild(body);
        } else {
            div.innerHTML = trusted ? text : this.formatMarkdown(text);
        }

        chatWindow.appendChild(div);
        chatWindow.scrollTop = chatWindow.scrollHeight;
        return { div, body, chatWindow };
    },

    /* ==========================================
       BARRE DE CHARGEMENT DYNAMIQUE
       ========================================== */
    createLoadingBar: function () {
        const chatWindow = document.getElementById('chat-window');

        // Conteneur principal
        const container = document.createElement('div');
        container.className = 'loading-container';
        container.id = 'current-loader';

        // Texte (Phrase changeante)
        const textEl = document.createElement('div');
        textEl.className = 'loading-text';
        textEl.textContent = this.loadingPhrases[0];

        // Fond de la barre
        const barBg = document.createElement('div');
        barBg.className = 'loading-bar-bg';

        // Remplissage de la barre
        const barFill = document.createElement('div');
        barFill.className = 'loading-bar-fill';

        // Assemblage
        barBg.appendChild(barFill);
        container.appendChild(textEl);
        container.appendChild(barBg);
        chatWindow.appendChild(container);

        // Scroll en bas
        chatWindow.scrollTop = chatWindow.scrollHeight;

        return { container, textEl, barFill };
    },

    /* ==========================================
       APPEL API (Avec Streaming SSE Temps Réel)
       ========================================== */
    callAPI: async function (userMessage) {
        this.setLoadingState(true);

        // 1. Création et affichage de la barre de chargement
        const loader = this.createLoadingBar();

        // 2. Animation jusqu'au premier token (TTFT)
        let progress = 15;
        let phraseIndex = 0;
        loader.barFill.style.width = `${progress}%`;

        const interval = setInterval(() => {
            progress += Math.random() * 18;
            if (progress > 92) progress = 92;
            loader.barFill.style.width = `${progress}%`;

            if (Math.random() > 0.5) {
                phraseIndex = (phraseIndex + 1) % this.loadingPhrases.length;
                loader.textEl.textContent = this.loadingPhrases[phraseIndex];
            }
        }, 250);

        const cleanupLoader = () => {
            clearInterval(interval);
            if (loader.container && loader.container.parentNode) {
                loader.container.remove();
            }
        };

        try {
            // 3. Préparation des messages (le serveur injecte le prompt système complet)
            const messages = this.history.slice(-10).map(msg => ({
                role: msg.role === 'user' ? 'user' : 'assistant',
                content: msg.content
            }));
            messages.push({ role: 'user', content: userMessage });

            // 4. Appel API avec stream: true
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    messages: messages,
                    temperature: 0.65,
                    maxTokens: 2048,
                    frequencyPenalty: 0.35,
                    presencePenalty: 0.25,
                    stream: true,
                    model: this.currentModel,
                    language: window.I18n ? window.I18n.lang : 'fr'
                })
            });

            const contentType = response.headers.get('content-type') || '';

            if (!response.ok || !contentType.includes('text/event-stream')) {
                const data = await response.json().catch(() => ({}));
                cleanupLoader();
                this.setLoadingState(false);

                if (!response.ok || data.error) {
                    console.error("Erreur API:", data);
                    const errorDetail = data?.error?.message || (typeof data?.error === 'string' ? data.error : null) || this.msg("Le service ne répond pas pour l'instant. Réessaie dans un instant.", "The service is not responding right now. Please try again in a moment.");
                    this.addMessage('system', this.escapeHtml(errorDetail), true);
                    return;
                }

                const botReply = data.choices?.[0]?.message?.content;
                if (!botReply) {
                    this.addMessage('system', this.msg("Pas de réponse cette fois. Réessaie ou change de modèle dans l'en-tête.", "No answer this time. Try again or switch model in the header."), true);
                    return;
                }
                const usedModel = data.model || this.currentModel || 'nvidia/nemotron-3-ultra-550b-a55b:free';
                this.updateModelDisplay(usedModel);
                this.history.push({ role: "user", content: userMessage });
                this.history.push({ role: "assistant", content: botReply });
                this.addMessage('bot', botReply, false, usedModel);
                return;
            }

            // 5. Lecture du flux SSE token par token
            const usedModel = response.headers.get('X-Model-Used') || this.currentModel || 'nvidia/nemotron-3-ultra-550b-a55b:free';
            this.updateModelDisplay(usedModel);

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let fullReply = '';
            let msgUI = null;
            let hadStreamError = false;

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() || '';

                for (const rawLine of lines) {
                    const line = rawLine.trim();
                    if (!line || line.startsWith(':')) continue;
                    if (!line.startsWith('data:')) continue;

                    const payload = line.slice(5).trim();
                    if (payload === '[DONE]') continue;

                    try {
                        const parsed = JSON.parse(payload);
                        if (parsed.type === 'graph' && parsed.graph && window.ReasoningGraph) {
                            window.ReasoningGraph.updateSubgraph(parsed.graph, parsed.retrieval_ms);
                            continue;
                        }
                        if (parsed.type === 'telemetry' && parsed.telemetry) {
                            this.recordSessionTelemetry(parsed.telemetry);
                            continue;
                        }
                        if (parsed.type === 'notice') continue;
                        if (parsed.type === 'error') {
                            hadStreamError = true;
                            cleanupLoader();
                            this.addMessage('system', this.escapeHtml(parsed.error || this.msg('Erreur inattendue.', 'Unexpected error.')), true);
                            continue;
                        }
                        if (parsed.model && parsed.model !== this.currentModel) {
                            this.updateModelDisplay(parsed.model);
                        }
                        const delta = parsed.choices?.[0]?.delta?.content;
                        if (delta) {
                            fullReply += delta;
                            if (!msgUI) {
                                cleanupLoader();
                                msgUI = this.addMessage('bot', fullReply, false, parsed.model || usedModel);
                            } else if (msgUI.body) {
                                msgUI.body.innerHTML = this.formatMarkdown(fullReply);
                                msgUI.chatWindow.scrollTop = msgUI.chatWindow.scrollHeight;
                            }
                        }
                    } catch (e) {
                        // Chunk JSON partiel ignoré
                    }
                }
            }

            cleanupLoader();
            this.setLoadingState(false);

            if (!fullReply.trim()) {
                if (!hadStreamError) {
                    this.addMessage('system', this.msg("Pas de réponse cette fois. Réessaie ou change de modèle dans l'en-tête.", "No answer this time. Try again or switch model in the header."), true);
                }
                return;
            }

            this.history.push({ role: "user", content: userMessage });
            this.history.push({ role: "assistant", content: fullReply });

        } catch (error) {
            cleanupLoader();
            this.setLoadingState(false);
            console.error("Erreur Réseau:", error);
            this.addMessage('system', this.msg("Connexion impossible. Vérifie ton réseau et réessaie.", "Connection failed. Check your network and try again."), true);
        }
    },

    /* ==========================================
       CONSTRUCTION DU PROMPT
       ========================================== */
    computeAge: function (isoDate) {
        if (!isoDate) return '';
        const birthDate = new Date(isoDate);
        if (Number.isNaN(birthDate.getTime())) return '';
        const today = new Date();
        let age = today.getFullYear() - birthDate.getFullYear();
        const m = today.getMonth() - birthDate.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;
        return age;
    }
};

// EXPOSITION GLOBALE
window.DigitalTwin = DigitalTwin;
