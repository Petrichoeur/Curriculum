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

    // Stockage des intervalles pour pouvoir les nettoyer proprement
    intervals: [],
    _tickerData: [],
    _tickerHooksBound: false,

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

            this.isInitialized = true;
        }
    },

    onActivate: function () {
        if (!this._modelFetched) {
            this._modelFetched = true;
            this.fetchActiveModel();
        }
    },

    fetchActiveModel: async function () {
        try {
            const res = await fetch('/api/chat');
            if (res.ok) {
                const info = await res.json();
                if (info.model) this.updateModelDisplay(info.model);
            }
        } catch (e) {
            // Fallback silencieux sur le modèle par défaut
        }
    },

    updateModelDisplay: function (modelName) {
        if (!modelName) return;
        this.currentModel = modelName;
        const el = document.getElementById('active-model-display');
        if (el) el.textContent = modelName;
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

        // Liens Sociaux
        const cvBtn = document.getElementById('cv-btn');
        if (cvBtn) {
            cvBtn.href = id.cv_link || "#";
            cvBtn.style.display = id.cv_link ? 'inline-block' : 'none';
        }
        const liBtn = document.getElementById('linkedin-btn');
        if (liBtn) {
            liBtn.href = id.linkedin.startsWith('http') ? id.linkedin : `https://${id.linkedin}`;
        }

        // Bio & Age (sans date de naissance exacte exposée)
        const age = id.birth_year
            ? (new Date().getFullYear() - Number(id.birth_year))
            : this.computeAge(id.birth_date);

        const bioEl = document.getElementById('bio-text');
        if (bioEl) {
            const ageLine = age ? `<div class="bio-line">Âge : ${this.escapeHtml(age)} ans</div>` : '';
            bioEl.innerHTML = `
                <div class="bio-line">Localisation : ${this.escapeHtml(id.location)}</div>
                ${ageLine}
            `;
        }

        // --- ANIMATION DES COMPÉTENCES & INTÉRÊTS (TICKERS) ---
        const expertData = [...data.hard_skills.expert, ...(data.hard_skills.agentic_genai || [])];
        const notionData = [...data.hard_skills.notions_hobbies, ...data.hard_skills.competent];
        const interestData = [...data.interests.music, ...data.interests.reading];
        if (data.interests.other) interestData.push(...data.interests.other);

        this._tickerData = [
            { id: 'ticker-god', items: data.hard_skills.god_tier, speed: 2000 },
            { id: 'ticker-expert', items: expertData, speed: 2200 },
            { id: 'ticker-notion', items: notionData, speed: 2500 },
            { id: 'ticker-interests', items: interestData, speed: 2800 }
        ];
        this.syncTickers();

        if (!this._tickerHooksBound) {
            this._tickerHooksBound = true;
            document.addEventListener('visibilitychange', () => this.syncTickers());
            window.addEventListener('resize', () => this.syncTickers());
            const mq = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
            if (mq && typeof mq.addEventListener === 'function') {
                mq.addEventListener('change', () => this.syncTickers());
            }
        }
    },

    syncTickers: function () {
        this.intervals.forEach(clearInterval);
        this.intervals = [];

        const isMobile = window.innerWidth <= 900;
        const reduced = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        this._tickerData.forEach(({ id, items, speed }) => {
            const el = document.getElementById(id);
            if (!el || !items || items.length === 0) return;
            const first = items[0].split('(')[0].trim();
            if (!el.textContent || el.textContent === 'Chargement...') {
                el.textContent = first;
            }
            if (document.hidden || isMobile || reduced) {
                el.classList.remove('glitching');
                el.textContent = first;
                return;
            }
            this.startTicker(id, items, speed);
        });
    },

    /* ==========================================
       LOGIQUE D'ANIMATION (TICKER & GLITCH)
       ========================================== */
    startTicker: function (elementId, items, speed) {
        const el = document.getElementById(elementId);
        if (!el || !items || items.length === 0) return;

        let index = 0;

        // Fonction de mise à jour
        const update = () => {
            // 1. Glitch Effect Start (Affiche du charabia)
            el.classList.add('glitching');
            el.textContent = this.randomChars(8); // Moins de charabia pour être plus vif

            // 2. Reveal Real Text (Plus rapide : 200ms au lieu de 300ms)
            setTimeout(() => {
                // On nettoie le texte
                const cleanText = items[index].split('(')[0].trim();
                el.textContent = cleanText;
                el.classList.remove('glitching');

                // Préparer le prochain item
                index = (index + 1) % items.length;
            }, 200);
        };

        // Premier appel immédiat
        update();

        // Lancer la boucle
        const intervalId = setInterval(update, speed);
        this.intervals.push(intervalId);
    },

    // Génère des caractères aléatoires pour l'effet de décryptage
    randomChars: function (length) {
        const chars = "010101_[]#%&AFXZ";
        let result = "";
        for (let i = 0; i < length; i++) {
            result += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return result;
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
            this.addMessage('user', text);
            newInput.value = '';
            this.callAPI(text);
        };

        newBtn.addEventListener('click', handleSend);
        newInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleSend();
        });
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
                badge.title = 'Modèle utilisé pour cette réponse';
                badge.textContent = displayModel;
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
                    maxTokens: 350,
                    frequencyPenalty: 0.35,
                    presencePenalty: 0.25,
                    stream: true,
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
                    const errorDetail = data?.error?.message || (typeof data?.error === 'string' ? data.error : null) || "Erreur critique du système Bio-Numérique.";
                    this.addMessage('system', `<strong>ERREUR SYSTEME :</strong> ${this.escapeHtml(errorDetail)}`, true);
                    return;
                }

                const botReply = data.choices?.[0]?.message?.content;
                if (!botReply) {
                    this.addMessage('system', "Données corrompues (Réponse vide).", true);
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
                this.addMessage('system', "Données corrompues (Réponse vide).", true);
                return;
            }

            this.history.push({ role: "user", content: userMessage });
            this.history.push({ role: "assistant", content: fullReply });

        } catch (error) {
            cleanupLoader();
            this.setLoadingState(false);
            console.error("Erreur Réseau:", error);
            this.addMessage('system', "Échec de connexion au réseau neural.", true);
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
