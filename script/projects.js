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

    render: function () {
        const container = document.getElementById('projects-list');
        if (!container) return;

        if (this.projects.length === 0) {
            container.innerHTML = "<p>Coming soon...</p>";
            return;
        }

        container.innerHTML = `
            <div class="projects-grid">
                ${this.projects.map(project => `
                    <article class="project-card glass-panel">
                        <h3>${this.escapeHtml(project.title)}</h3>
                        <p>${this.escapeHtml(project.description)}</p>
                        <div class="project-tags">
                            ${(project.tags || []).map(tag => `<span class="tag">${this.escapeHtml(tag)}</span>`).join('')}
                        </div>
                        <div class="project-actions">
                            <a href="${this.safeUrl(project.url)}" target="_blank" rel="noopener noreferrer" class="cyber-btn small">DÉCOUVRIR_</a>
                            ${project.demoVideo ? `<button type="button" data-video="${this.safeUrl(project.demoVideo)}" class="cyber-btn small secondary project-demo-btn">VOIR LA DÉMO_</button>` : ''}
                        </div>
                    </article>
                `).join('')}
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
