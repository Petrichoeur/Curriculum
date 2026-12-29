/* ==========================================
   MODULE: PROJECTS
   ========================================== */

const Projects = {
    isInitialized: false,
    needsConfig: false,   // lit son propre JSON, pas data.json
    projects: [],

    init: function () {
        if (this.isInitialized) return this.initPromise;

        console.log("[Projects] Chargement...");

        const container = document.getElementById('projects-list');
        if (!container) return;

        this.initPromise = (async () => {
            try {
                const url = window.I18n ? window.I18n.projectsUrl() : 'config/projects.json';
                const fallback = window.I18n ? window.I18n.projectsFallbackUrl : 'config/projects.json';
                let response = await fetch(url);
                if (!response.ok && fallback !== url) response = await fetch(fallback);
                if (!response.ok) throw new Error("Impossible de charger les projets");
                this.projects = await response.json();
                console.log("[Projects] Projets chargés :", this.projects.length);
            } catch (error) {
                console.error("Erreur critique Projets:", error);
                container.innerHTML = '<p style="color:red; padding:10px;">Erreur de chargement des projets.</p>';
                return;
            }

            this.render();
            this.isInitialized = true;
        })();

        return this.initPromise;
    },

    escapeHtml: function (str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    safeUrl: function (url) {
        const s = String(url ?? '').trim();
        if (/^(https?:\/\/|data\/)/i.test(s)) return this.escapeHtml(s);
        return '#';
    },

    // Métadonnées visuelles indexées par URL (préserve les 7 traductions projects.<lang>.json)
    projectMeta: {
        'https://mirz-ai.com': {
            featured: true,
            badge: 'FLAGSHIP',
            metrics: ['< 200 ms ASR', '28–34 tok/s', '446 tests'],
            ctaLabel: "ESSAYER L'APP →",
            svg: `<svg viewBox="0 0 420 74" class="project-visual-svg" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
                <rect x="6" y="14" width="76" height="44" rx="6" fill="rgba(111,195,212,0.1)" stroke="rgba(111,195,212,0.55)" stroke-width="1.2"/>
                <text x="44" y="34" fill="#9bd6e0" font-size="10" font-weight="700" text-anchor="middle">MIC</text>
                <text x="44" y="48" fill="#98a1b0" font-size="8.5" text-anchor="middle">Bi-canal</text>
                <path d="M84 36 L106 36" stroke="#6fc3d4" stroke-width="1.4"/>
                <polygon points="104,32 110,36 104,40" fill="#6fc3d4"/>
                <rect x="112" y="14" width="84" height="44" rx="6" fill="rgba(139,124,246,0.12)" stroke="rgba(139,124,246,0.6)" stroke-width="1.2"/>
                <text x="154" y="34" fill="#cfc8ff" font-size="10" font-weight="700" text-anchor="middle">ASR</text>
                <text x="154" y="48" fill="#98a1b0" font-size="8.5" text-anchor="middle">&lt; 200 ms</text>
                <path d="M198 36 L220 36" stroke="#8b7cf6" stroke-width="1.4"/>
                <polygon points="218,32 224,36 218,40" fill="#8b7cf6"/>
                <rect x="226" y="14" width="90" height="44" rx="6" fill="rgba(139,124,246,0.16)" stroke="#8b7cf6" stroke-width="1.2"/>
                <text x="271" y="34" fill="#ece9ff" font-size="10" font-weight="700" text-anchor="middle">LLM 9B</text>
                <text x="271" y="48" fill="#98a1b0" font-size="8.5" text-anchor="middle">~9 Go VRAM</text>
                <path d="M318 36 L340 36" stroke="#7fbf8f" stroke-width="1.4"/>
                <polygon points="338,32 344,36 338,40" fill="#7fbf8f"/>
                <rect x="346" y="14" width="68" height="44" rx="6" fill="rgba(127,191,143,0.12)" stroke="rgba(127,191,143,0.6)" stroke-width="1.2"/>
                <text x="380" y="34" fill="#a7f3d0" font-size="10" font-weight="700" text-anchor="middle">TTS</text>
                <text x="380" y="48" fill="#98a1b0" font-size="8.5" text-anchor="middle">Local</text>
            </svg>`
        },
        'https://github.com/Petrichoeur/mirza.local': {
            featured: true,
            badge: 'FLAGSHIP',
            metrics: ['0 Cloud', 'OpenAI API', 'Prometheus + Grafana'],
            ctaLabel: 'CODE GITHUB →',
            svg: `<svg viewBox="0 0 420 74" class="project-visual-svg" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
                <rect x="8" y="14" width="104" height="44" rx="6" fill="rgba(111,195,212,0.1)" stroke="rgba(111,195,212,0.55)" stroke-width="1.2"/>
                <text x="60" y="34" fill="#9bd6e0" font-size="10" font-weight="700" text-anchor="middle">Linux Client</text>
                <text x="60" y="48" fill="#98a1b0" font-size="8.5" text-anchor="middle">CLI · WebUI</text>
                <path d="M114 36 L144 36" stroke="#6fc3d4" stroke-width="1.4"/>
                <polygon points="142,32 148,36 142,40" fill="#6fc3d4"/>
                <rect x="150" y="14" width="122" height="44" rx="6" fill="rgba(139,124,246,0.14)" stroke="rgba(139,124,246,0.6)" stroke-width="1.2"/>
                <text x="211" y="34" fill="#ece9ff" font-size="10" font-weight="700" text-anchor="middle">FastAPI · Metal</text>
                <text x="211" y="48" fill="#98a1b0" font-size="8.5" text-anchor="middle">llama-cpp-python</text>
                <path d="M274 36 L304 36" stroke="#7fbf8f" stroke-width="1.4"/>
                <polygon points="302,32 308,36 302,40" fill="#7fbf8f"/>
                <rect x="310" y="14" width="102" height="44" rx="6" fill="rgba(127,191,143,0.12)" stroke="rgba(127,191,143,0.6)" stroke-width="1.2"/>
                <text x="361" y="34" fill="#a7f3d0" font-size="10" font-weight="700" text-anchor="middle">Observabilité</text>
                <text x="361" y="48" fill="#98a1b0" font-size="8.5" text-anchor="middle">Grafana · Metrics</text>
            </svg>`
        },
        'https://github.com/Petrichoeur/Flop-o-Matic': {
            metrics: ['VRAM / Context', 'FP16 · INT8 · INT4'],
            ctaLabel: 'CODE GITHUB →'
        },
        'https://github.com/Petrichoeur/Neural_Net_from_scratch': {
            metrics: ['100% NumPy', '0 Framework'],
            ctaLabel: 'CODE GITHUB →'
        },
        'https://greengen-academy.iaops.fr': {
            metrics: ['Green IT', 'Quiz IA'],
            ctaLabel: "ESSAYER L'APP →"
        },
        'https://github.com/orurmedon/hydra.sh': {
            metrics: ['SSH Web', 'AI History'],
            ctaLabel: 'CODE GITHUB →'
        }
    },

    render: function () {
        const container = document.getElementById('projects-list');
        if (!container) return;

        if (this.projects.length === 0) {
            container.innerHTML = "<p>Coming soon...</p>";
            return;
        }

        container.innerHTML = `
            <div class="projects-grid">
                ${this.projects.map(project => {
                    const meta = this.projectMeta[project.url] || {};
                    const isFeatured = Boolean(meta.featured);
                    const metrics = meta.metrics || [];
                    const ctaLabel = meta.ctaLabel || 'DÉCOUVRIR →';
                    return `
                    <article class="project-card glass-panel ${isFeatured ? 'featured' : ''}">
                        ${meta.badge ? `<span class="project-flagship-badge">${this.escapeHtml(meta.badge)}</span>` : ''}
                        <h3>${this.escapeHtml(project.title)}</h3>
                        ${meta.svg ? `<div class="project-visual-strip">${meta.svg}</div>` : ''}
                        ${metrics.length ? `<div class="project-metrics">${metrics.map(m => `<span class="project-metric-pill">${this.escapeHtml(m)}</span>`).join('')}</div>` : ''}
                        <p>${this.escapeHtml(project.description)}</p>
                        <div class="project-tags">
                            ${(project.tags || []).map(tag => `<span class="tag">${this.escapeHtml(tag)}</span>`).join('')}
                        </div>
                        <div class="project-actions">
                            <a href="${this.safeUrl(project.url)}" target="_blank" rel="noopener noreferrer" class="cyber-btn small">${this.escapeHtml(ctaLabel)}</a>
                            ${project.demoVideo ? `<button type="button" data-video="${this.safeUrl(project.demoVideo)}" class="cyber-btn small secondary project-demo-btn">DÉMO VIDÉO</button>` : ''}
                        </div>
                    </article>`;
                }).join('')}
            </div>

            <!-- Modal Vidéo Unique -->
            <div id="video-modal" class="modal" role="dialog" aria-modal="true" aria-label="Démonstration vidéo">
                <div class="modal-content video-container">
                    <button type="button" class="close-modal" id="video-modal-close" aria-label="Fermer la vidéo">&times;</button>
                    <video id="demo-video" controls preload="metadata">
                        Votre navigateur ne supporte pas la lecture de vidéos.
                    </video>
                </div>
            </div>
        `;

        container.querySelectorAll('.project-demo-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this._lastTrigger = btn;
                this.openVideoModal(btn.getAttribute('data-video'));
            });
        });

        const modal = document.getElementById('video-modal');
        const closeBtn = document.getElementById('video-modal-close');
        if (modal) {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) this.closeVideoModal();
            });
        }
        if (closeBtn) {
            closeBtn.addEventListener('click', () => this.closeVideoModal());
        }
        if (!this._escBound) {
            this._escBound = true;
            document.addEventListener('keydown', (e) => {
                const m = document.getElementById('video-modal');
                if (e.key === 'Escape' && m && m.style.display === 'flex') {
                    this.closeVideoModal();
                }
            });
        }
    },

    openVideoModal: function (videoSrc) {
        const modal = document.getElementById('video-modal');
        const video = document.getElementById('demo-video');
        if (!modal || !video || !videoSrc || videoSrc === '#') return;

        video.src = videoSrc;
        modal.style.display = "flex";
        video.play().catch(() => {});
        const closeBtn = document.getElementById('video-modal-close');
        if (closeBtn) closeBtn.focus();
    },

    closeVideoModal: function () {
        const modal = document.getElementById('video-modal');
        const video = document.getElementById('demo-video');
        if (!modal || !video) return;

        modal.style.display = "none";
        video.pause();
        video.src = ""; // Stop loading
        if (this._lastTrigger && typeof this._lastTrigger.focus === 'function') {
            this._lastTrigger.focus();
            this._lastTrigger = null;
        }
    }
};

window.Projects = Projects;
