/* =========================================================================
   MODULE: EDUCATIONAL (ORGANISATION PAR CHAPITRES & LABS INTERACTIFS)
   Gestion des cours, navigation par chapitres et ergonomie mobile optimisée.
   ========================================================================= */

const Educational = {
    isInitialized: false,
    needsConfig: false,
    currentCourseIndex: 0,
    currentSlideIndex: 0,
    courses: [],
    chapters: [],
    activeFilter: 'ALL',
    searchQuery: '',
    readStorageKey: 'iaops_read_courses',
    quizStorageKey: 'iaops_quiz_progress',
    quizzes: null,
    readCourses: new Set(),

    loadQuizzes: async function() {
        if (this.quizzes) return this.quizzes;
        try {
            const res = await fetch('data/chapter-quizzes.json');
            if (res.ok) this.quizzes = await res.json();
        } catch (_) {}
        return this.quizzes || {};
    },

    renderChapterQuiz: function(container, domainId) {
        if (!container || !domainId || !this.quizzes || !this.quizzes[domainId]) return;
        const items = this.quizzes[domainId];
        if (!Array.isArray(items) || items.length === 0) return;

        const isEn = Boolean(window.I18n && window.I18n.lang === 'en');
        let saved = {};
        try { saved = JSON.parse(localStorage.getItem(this.quizStorageKey) || '{}') || {}; } catch (_) {}

        const block = document.createElement('section');
        block.className = 'edu-quiz-box';
        const correctTotal = items.filter(q => saved[q.id] === q.answer).length;
        block.innerHTML = `
            <div class="edu-quiz-head">
                <span class="edu-bridge-badge">FIRST-PRINCIPLES CHECK</span>
                <span class="edu-quiz-score" id="edu-quiz-score">${correctTotal} / ${items.length}</span>
            </div>
            <h3>${isEn ? 'Chapter quick check' : 'Vérification rapide du chapitre'}</h3>
            <div class="edu-quiz-list"></div>
        `;
        const listEl = block.querySelector('.edu-quiz-list');

        items.forEach((q, qi) => {
            const qEl = document.createElement('div');
            qEl.className = 'edu-quiz-item';
            const qText = isEn ? q.q_en : q.q_fr;
            const choices = isEn ? q.choices_en : q.choices_fr;
            const explain = isEn ? q.explain_en : q.explain_fr;
            const chosenPrev = saved[q.id];

            qEl.innerHTML = `
                <p class="edu-quiz-q"><strong>${qi + 1}.</strong> ${qText}</p>
                <div class="edu-quiz-choices">
                    ${choices.map((c, ci) => `<button type="button" class="edu-quiz-btn" data-ci="${ci}">${c}</button>`).join('')}
                </div>
                <div class="edu-quiz-feedback" style="display:none;"></div>
            `;
            const fb = qEl.querySelector('.edu-quiz-feedback');
            const btns = qEl.querySelectorAll('.edu-quiz-btn');

            const applyChoice = (ci) => {
                const ok = ci === q.answer;
                btns.forEach((b, idx) => {
                    b.classList.remove('correct', 'wrong');
                    if (idx === q.answer) b.classList.add('correct');
                    else if (idx === ci && !ok) b.classList.add('wrong');
                });
                fb.style.display = 'block';
                fb.className = `edu-quiz-feedback ${ok ? 'ok' : 'ko'}`;
                fb.textContent = `${ok ? '✓ ' : '✗ '}${explain}`;
            };

            if (chosenPrev !== undefined) applyChoice(chosenPrev);

            btns.forEach(b => {
                b.addEventListener('click', () => {
                    const ci = Number(b.dataset.ci);
                    saved[q.id] = ci;
                    try { localStorage.setItem(this.quizStorageKey, JSON.stringify(saved)); } catch (_) {}
                    applyChoice(ci);
                    const scoreEl = block.querySelector('#edu-quiz-score');
                    if (scoreEl) {
                        const cNow = items.filter(it => saved[it.id] === it.answer).length;
                        scoreEl.textContent = `${cNow} / ${items.length}`;
                    }
                });
            });

            listEl.appendChild(qEl);
        });

        const permalink = container.querySelector('.edu-permalink');
        if (permalink && permalink.parentElement) {
            container.insertBefore(block, permalink.parentElement);
        } else {
            container.appendChild(block);
        }
    },

    loadReadCourses: function() {
        try {
            const raw = localStorage.getItem(this.readStorageKey);
            const arr = raw ? JSON.parse(raw) : [];
            if (Array.isArray(arr)) this.readCourses = new Set(arr);
        } catch (_) {
            this.readCourses = new Set();
        }
    },

    markCourseRead: function(courseId) {
        if (!courseId) return;
        this.readCourses.add(courseId);
        try {
            localStorage.setItem(this.readStorageKey, JSON.stringify(Array.from(this.readCourses)));
        } catch (_) {}
        this.updateProgressUI();
    },

    updateProgressUI: function() {
        const total = this.courses.length || 26;
        const readCount = this.courses.filter(c => this.readCourses.has(c.id)).length;
        const badge = document.getElementById('pedagogy-progress-badge');
        if (badge) badge.textContent = `${readCount} / ${total} lus`;
        this.courses.forEach(c => {
            if (c.btnElement) {
                c.btnElement.classList.toggle('is-read', this.readCourses.has(c.id));
            }
        });
    },

    estimateReadMinutes: function(htmlContent) {
        const text = String(htmlContent || '')
            .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        const words = text ? text.split(' ').length : 0;
        return Math.max(2, Math.round(words / 200));
    },

    getPracticeBridge: function(courseId) {
        if (['kv_cache', 'inference_servers', 'GreenAI', 'cpu_gpu'].includes(courseId)) {
            return `
                <aside class="edu-bridge-card bridge-teal">
                    <span class="edu-bridge-badge">APPLICATION RÉELLE</span>
                    <div class="edu-bridge-body">
                        <strong>Voir ces notions mesurées sur du matériel réel</strong>
                        <p>Mistral 5 Nano (95B) à 31,7 tok/s sur 8 Go de VRAM, avec simulateur matériel et estimation VRAM.</p>
                    </div>
                    <div class="edu-bridge-actions">
                        <a href="#moe-on-premise" class="home-btn-primary">Ouvrir MoE On Premise →</a>
                        <a href="https://github.com/Petrichoeur/Flop-o-Matic" target="_blank" rel="noopener noreferrer" class="home-btn-ghost">Flop-o-Matic</a>
                    </div>
                </aside>`;
        }
        if (['llm_harness', 'mcp', 'agentic'].includes(courseId)) {
            return `
                <aside class="edu-bridge-card bridge-green">
                    <span class="edu-bridge-badge">EN PRODUCTION LOCALE</span>
                    <div class="edu-bridge-body">
                        <strong>Découvrir Mirza — Assistant vocal agentique</strong>
                        <p>Pipeline 100 % local (ASR &lt; 200 ms, LLM 9B, TTS), mémoire RAG et agent outillé en ~9 Go de VRAM.</p>
                    </div>
                    <div class="edu-bridge-actions">
                        <a href="#projects" class="home-btn-primary">Voir les projets →</a>
                    </div>
                </aside>`;
        }
        if (['mlp', 'perceptron', 'training'].includes(courseId)) {
            return `
                <aside class="edu-bridge-card bridge-violet">
                    <span class="edu-bridge-badge">ATELIER INTERACTIF</span>
                    <div class="edu-bridge-body">
                        <strong>Expérimenter en direct dans MLP Studio</strong>
                        <p>Construisez une fonction cible et observez l'entraînement, les poids synaptiques et la généralisation.</p>
                    </div>
                    <div class="edu-bridge-actions">
                        <a href="#mlp-studio" class="home-btn-primary">Lancer MLP Studio →</a>
                    </div>
                </aside>`;
        }
        return '';
    },

    // Table de correspondance legacy index -> id sémantique
    legacyIndexMap: {
        0: 'intro',
        1: 'perceptron',
        2: 'mlp',
        3: 'DataShift',
        4: 'vc_dimension',
        5: 'GreenAI',
        6: 'cpu_gpu',
        7: 'rnn',
        8: 'embedding',
        9: 'transformer',
        10: 'llm',
        11: 'training',
        12: 'inference_servers',
        13: 'illusion_conscience',
        14: 'distillation',
        15: 'kv_cache',
        16: 'llm_router',
        17: 'agentic',
        18: 'llm_harness',
        19: 'mcp',
        20: 'jepa_latent',
        21: 'system_one_jev',
        22: 'ensemble_ga'
    },

    isMobile: function() {
        return window.innerWidth <= 900;
    },

    /**
     * Initialisation : Charge les cours JSON structurés par domaines
     */
    init: function () {
        if (this.isInitialized) return this.initPromise;

        const listContainer = document.getElementById('pedagogy-list');
        if (!listContainer) return;

        this.initPromise = (async () => {
            try {
                const url = window.I18n ? window.I18n.educationalUrl() : 'config/educational.json';
                const fallback = window.I18n ? window.I18n.educationalFallbackUrl : 'config/educational.json';
                let response = await fetch(`${url}${url.includes('?') ? '&' : '?'}v=5.6`);
                if (!response.ok && fallback !== url) {
                    response = await fetch(`${fallback}${fallback.includes('?') ? '&' : '?'}v=5.6`);
                }
                if (!response.ok) throw new Error("Impossible de charger les cours");
                this.courses = await response.json();
            } catch (error) {
                console.error("Erreur critique Pédagogie:", error);
                listContainer.innerHTML = '<div style="color:red; padding:15px;">Erreur de chargement des cours.</div>';
                return;
            }

            // Groupement des cours par chapitres / domaines
            const chapterMap = new Map();
            this.courses.forEach((course, idx) => {
                const chId = course.domainId || 'ch1_stats';
                if (!chapterMap.has(chId)) {
                    chapterMap.set(chId, {
                        id: chId,
                        num: course.chapterNum || 'CH',
                        title: course.chapterTitle || 'Chapitre',
                        short: course.chapterShort || 'DOM',
                        courses: []
                    });
                }
                chapterMap.get(chId).courses.push({ course, index: idx });
            });
            this.chapters = Array.from(chapterMap.values());

            // Charger la progression de lecture sauvegardée + quiz de chapitres
            this.loadReadCourses();
            this.loadQuizzes();

            // Construction du Menu par Chapitres
            this.renderMenu();

            // Brancher la recherche instantanée
            const searchInput = document.getElementById('pedagogy-search');
            if (searchInput && !searchInput._bound) {
                searchInput._bound = true;
                searchInput.addEventListener('input', (e) => {
                    this.applySearch(e.target.value);
                });
            }

            // Charger le premier cours par défaut
            if (this.courses.length > 0) {
                this.loadCourse(0);
            }

            this.initModalListeners();
            this.isInitialized = true;
        })();

        return this.initPromise;
    },

    /**
     * Construction du menu latéral hiérarchisé par chapitres
     */
    renderMenu: function() {
        const filterBar = document.getElementById('pedagogy-filter-bar');
        const listContainer = document.getElementById('pedagogy-list');
        if (!listContainer) return;

        // 0. Compteurs dynamiques (nombre réel de cours dans educational.json)
        const totalBadge = document.querySelector('.pedagogy-total-badge');
        if (totalBadge) totalBadge.textContent = `${this.courses.length} COURS`;
        const mobileBtnText = document.getElementById('mobile-menu-btn-text');
        if (mobileBtnText) mobileBtnText.textContent = `COURS (${this.courses.length})`;

        // 1. Barre de filtres par domaine
        if (filterBar) {
            const filterItems = [
                { id: 'ALL', label: 'TOUS' },
                ...this.chapters.map(ch => ({ id: ch.id, label: ch.short }))
            ];

            filterBar.innerHTML = filterItems.map(f => `
                <button class="pedagogy-filter-pill ${this.activeFilter === f.id ? 'active' : ''}" 
                        data-filter="${f.id}"
                        onclick="Educational.setFilter('${f.id}')">
                    ${f.label}
                </button>
            `).join('');
        }

        // 2. Construction des blocs de chapitres
        listContainer.innerHTML = '';
        listContainer.className = 'pedagogy-chapters-container';

        this.chapters.forEach((ch, chIdx) => {
            const isVisible = (this.activeFilter === 'ALL' || this.activeFilter === ch.id);
            const groupEl = document.createElement('div');
            // Seul le premier chapitre est déplié par défaut, les autres sont repliés
            const startCollapsed = chIdx > 0;
            groupEl.className = `pedagogy-chapter-group ${isVisible ? '' : 'hidden'} ${startCollapsed ? 'collapsed' : ''} ${chIdx === 0 ? 'active-group' : ''}`;
            groupEl.id = `chapter-group-${ch.id}`;

            const headerEl = document.createElement('div');
            headerEl.className = 'pedagogy-chapter-header';
            headerEl.setAttribute('role', 'button');
            headerEl.setAttribute('tabindex', '0');
            headerEl.setAttribute('aria-controls', `courses-ul-${ch.id}`);
            headerEl.setAttribute('aria-expanded', startCollapsed ? 'false' : 'true');
            headerEl.onclick = () => this.toggleChapter(ch.id);
            headerEl.onkeydown = (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    this.toggleChapter(ch.id);
                }
            };

            headerEl.innerHTML = `
                <div class="chapter-header-left">
                    <span class="chapter-num-badge">${ch.num}</span>
                    <span class="chapter-title-text">${ch.title.replace(/^[^:：]+[:：]\s*/, '')}</span>
                </div>
                <div class="chapter-header-right">
                    <span class="chapter-count-badge">${ch.courses.length}</span>
                    <span class="chapter-chevron" id="chevron-${ch.id}" aria-hidden="true">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="6 9 12 15 18 9"></polyline>
                        </svg>
                    </span>
                </div>
            `;

            const coursesUl = document.createElement('ul');
            coursesUl.className = 'pedagogy-chapter-courses';
            coursesUl.id = `courses-ul-${ch.id}`;

            ch.courses.forEach(({ course, index }) => {
                const li = document.createElement('li');
                const btn = document.createElement('button');
                btn.className = 'course-btn';
                btn.setAttribute('data-course-id', course.id);
                btn.textContent = course.title;
                btn.onclick = () => this.loadCourse(index);
                course.btnElement = btn;
                li.appendChild(btn);
                coursesUl.appendChild(li);
            });

            groupEl.appendChild(headerEl);
            groupEl.appendChild(coursesUl);
            listContainer.appendChild(groupEl);
        });

        // Message vide pour la recherche
        const emptyEl = document.createElement('div');
        emptyEl.id = 'pedagogy-search-empty';
        emptyEl.className = 'pedagogy-search-empty';
        emptyEl.style.display = 'none';
        emptyEl.textContent = 'Aucun cours ne correspond à cette recherche.';
        listContainer.appendChild(emptyEl);

        this.updateProgressUI();
    },

    applySearch: function(rawQuery) {
        const q = String(rawQuery || '').trim().toLowerCase();
        this.searchQuery = q;
        let totalVisible = 0;

        this.chapters.forEach(ch => {
            const group = document.getElementById(`chapter-group-${ch.id}`);
            if (!group) return;
            let chMatches = 0;
            ch.courses.forEach(({ course }) => {
                const li = course.btnElement ? course.btnElement.parentElement : null;
                if (!li) return;
                if (!q) {
                    li.style.display = '';
                    chMatches++;
                    return;
                }
                const haystack = `${course.title || ''} ${course.desc || ''} ${course.id || ''} ${(course.content || '').replace(/<[^>]+>/g, ' ').slice(0, 1200)}`.toLowerCase();
                const match = haystack.includes(q);
                li.style.display = match ? '' : 'none';
                if (match) chMatches++;
            });

            const domainOk = (this.activeFilter === 'ALL' || this.activeFilter === ch.id);
            const showGroup = q ? chMatches > 0 : domainOk;
            group.classList.toggle('hidden', !showGroup);
            if (q && chMatches > 0) {
                group.classList.remove('collapsed');
                const header = group.querySelector('.pedagogy-chapter-header');
                if (header) header.setAttribute('aria-expanded', 'true');
            }
            totalVisible += chMatches;
        });

        const emptyEl = document.getElementById('pedagogy-search-empty');
        if (emptyEl) {
            emptyEl.style.display = (q && totalVisible === 0) ? 'block' : 'none';
        }
    },

    /**
     * Gestion du tiroir menu sur mobile
     */
    toggleMobileMenu: function() {
        const menuBody = document.getElementById('pedagogy-menu-body');
        const icon = document.getElementById('mobile-menu-btn-icon');
        const btn = document.getElementById('pedagogy-mobile-menu-btn');
        if (!menuBody) return;

        const isOpen = menuBody.classList.toggle('mobile-open');
        if (icon) icon.textContent = isOpen ? '▲' : '▼';
        if (btn) btn.classList.toggle('active', isOpen);
    },

    closeMobileMenu: function() {
        const menuBody = document.getElementById('pedagogy-menu-body');
        const icon = document.getElementById('mobile-menu-btn-icon');
        const btn = document.getElementById('pedagogy-mobile-menu-btn');
        if (!menuBody) return;

        menuBody.classList.remove('mobile-open');
        if (icon) icon.textContent = '▼';
        if (btn) btn.classList.remove('active');
    },

    /**
     * Filtrage rapide par domaine / chapitre
     */
    setFilter: function(filterId) {
        this.activeFilter = filterId;
        const pills = document.querySelectorAll('.pedagogy-filter-pill');
        pills.forEach(p => p.classList.remove('active'));

        const targetPill = Array.from(pills).find(p => p.dataset.filter === filterId);
        if (targetPill) targetPill.classList.add('active');

        this.chapters.forEach(ch => {
            const group = document.getElementById(`chapter-group-${ch.id}`);
            if (group) {
                if (filterId === 'ALL' || filterId === ch.id) {
                    group.classList.remove('hidden');
                } else {
                    group.classList.add('hidden');
                }
            }
        });
    },

    /**
     * Dépliage / repliage d'un chapitre (effet accordéon fluide)
     */
    toggleChapter: function(chapterId) {
        const targetGroup = document.getElementById(`chapter-group-${chapterId}`);
        if (!targetGroup) return;

        const isCurrentlyCollapsed = targetGroup.classList.contains('collapsed');

        // Sur mobile : mode accordéon pour préserver l'espace vertical
        if (isCurrentlyCollapsed && this.isMobile()) {
            this.chapters.forEach(ch => {
                if (ch.id !== chapterId) {
                    const otherGroup = document.getElementById(`chapter-group-${ch.id}`);
                    if (otherGroup) {
                        otherGroup.classList.add('collapsed');
                        const header = otherGroup.querySelector('.pedagogy-chapter-header');
                        if (header) header.setAttribute('aria-expanded', 'false');
                    }
                }
            });
        }

        const willBeCollapsed = !isCurrentlyCollapsed;
        targetGroup.classList.toggle('collapsed', willBeCollapsed);
        const header = targetGroup.querySelector('.pedagogy-chapter-header');
        if (header) header.setAttribute('aria-expanded', willBeCollapsed ? 'false' : 'true');
    },

    /**
     * Charge un cours par son index numérique ou son identifiant textuel
     */
    loadCourse: function(target) {
        let index = -1;
        if (typeof target === 'number') {
            if (target >= 0 && target < this.courses.length) {
                index = target;
            } else if (this.legacyIndexMap[target]) {
                const mappedId = this.legacyIndexMap[target];
                index = this.courses.findIndex(c => c.id === mappedId);
            }
        } else if (typeof target === 'string') {
            index = this.courses.findIndex(c => c.id === target);
        }

        if (index < 0) index = 0;
        this.currentCourseIndex = index;
        const course = this.courses[index];
        const display = document.getElementById('pedagogy-content');
        if (!display) return;

        // Mise à jour de la classe active sur les boutons
        this.courses.forEach(c => {
            if (c.btnElement) c.btnElement.classList.remove('active');
        });
        if (course.btnElement) {
            course.btnElement.classList.add('active');
        }

        // Dépliage automatique du chapitre parent et mise en surbrillance
        if (course.domainId) {
            if (this.activeFilter !== 'ALL' && this.activeFilter !== course.domainId) {
                this.setFilter('ALL');
            }
            this.chapters.forEach(ch => {
                const group = document.getElementById(`chapter-group-${ch.id}`);
                if (group) {
                    if (ch.id === course.domainId) {
                        group.classList.remove('collapsed');
                        group.classList.add('active-group');
                        const header = group.querySelector('.pedagogy-chapter-header');
                        if (header) header.setAttribute('aria-expanded', 'true');
                    } else if (this.isMobile()) {
                        group.classList.add('collapsed');
                        group.classList.remove('active-group');
                        const header = group.querySelector('.pedagogy-chapter-header');
                        if (header) header.setAttribute('aria-expanded', 'false');
                    } else {
                        group.classList.remove('active-group');
                    }
                }
            });
        }

        // Mise à jour de l'indicateur mobile du cours courant
        const mobileTitle = document.getElementById('mobile-current-title');
        if (mobileTitle) {
            mobileTitle.textContent = course.title;
        }

        // Si on est sur mobile, replier le menu pour laisser 100% de place au texte et scroller en haut
        if (this.isMobile()) {
            this.closeMobileMenu();
            const viewer = document.querySelector('.pedagogy-viewer');
            if (viewer) {
                viewer.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }

        this.currentSlideIndex = 0;
        const readMins = this.estimateReadMinutes(course.content);
        const pdfHref = (window.I18n && typeof window.I18n.bookPdfUrl === 'function')
            ? window.I18n.bookPdfUrl()
            : 'books/iaops-manuel-fr.pdf';
        let htmlContent = `
            <div class="edu-course-meta-bar">
                <span class="edu-meta-pill">${course.chapterNum || 'CH'}</span>
                <span class="edu-meta-pill">~${readMins} min</span>
                <button type="button" class="edu-meta-share-btn" onclick="Educational.shareCourse('${course.id}')" title="Copier le lien de ce cours">Partager ↗</button>
                <a href="${pdfHref}" data-book-pdf="true" target="_blank" rel="noopener noreferrer" class="edu-meta-pdf-btn">Manuel PDF (82 p.)</a>
            </div>
        ` + course.content;

        // Slideshow si présent
        if (course.slides && course.slides.length > 0) {
            htmlContent += `
                <div class="slideshow-container">
                    <div class="slides-wrapper">
                        ${course.slides.map((src, i) => `
                            <img src="${src}" 
                                 class="slide-img ${i === 0 ? 'active' : ''}" 
                                 alt="Slide ${i+1}"
                                 loading="${i === 0 ? 'eager' : 'lazy'}"
                                 decoding="async"
                                 onclick="Educational.openModal(${i})"
                                 style="cursor: zoom-in;">
                        `).join('')}
                    </div>
                    ${course.slides.length > 1 ? `
                        <button class="slide-nav prev-btn" onclick="Educational.changeSlide(-1)">❮</button>
                        <button class="slide-nav next-btn" onclick="Educational.changeSlide(1)">❯</button>
                        <div class="slide-counter">SCAN: 1 / ${course.slides.length}</div>
                    ` : ''}
                </div>
            `;
        }

        // Colab si présent
        if (course.colabLink) {
            htmlContent += `
                <div class="colab-card">
                    <div class="colab-icon"></div>
                    <div class="colab-info"><h4>ENVIRONNEMENT PYTHON DÉTECTÉ</h4><p>Exécuter la simulation interactive.</p></div>
                    <a href="${course.colabLink}" target="_blank" rel="noopener noreferrer" class="colab-btn">INITIALISER NOTEBOOK_</a>
                </div>
            `;
        }

        // Ponts contextuels vers les labos / benchmarks réels
        htmlContent += this.getPracticeBridge(course.id);

        // Navigation Précédent / Suivant
        const prevCourse = index > 0 ? this.courses[index - 1] : null;
        const nextCourse = index < this.courses.length - 1 ? this.courses[index + 1] : null;
        htmlContent += `
            <nav class="edu-prev-next" aria-label="Navigation entre cours">
                ${prevCourse ? `<button type="button" class="edu-pn-btn" onclick="Educational.loadCourse(${index - 1})">← ${prevCourse.title}</button>` : '<span></span>'}
                ${nextCourse ? `<button type="button" class="edu-pn-btn next" onclick="Educational.loadCourse(${index + 1})">${nextCourse.title} →</button>` : '<span></span>'}
            </nav>
        `;

        // Permalien SEO vers la fiche de lecture statique dédiée
        if (course.id) {
            htmlContent += `
                <p><a class="edu-permalink" href="cours/${encodeURIComponent(course.id)}.html">Fiche de lecture &amp; lien permanent →</a></p>
            `;
            // Synchroniser l'URL hash sans recharger la page
            try {
                if (window.location.hash.startsWith('#educational')) {
                    window.history.replaceState(null, '', `#educational/${encodeURIComponent(course.id)}`);
                }
            } catch (_) {}
        }

        // Enregistrer la progression de lecture
        this.markCourseRead(course.id);

        // Injection et animation
        display.style.opacity = 0;
        setTimeout(() => {
            display.innerHTML = htmlContent;
            display.style.opacity = 1;
            display.scrollTop = 0;

            // Liaison interactive des figures et schémas SVG (zoom modal)
            this.bindSchemaModals(display);

            // Rendu des formules mathématiques KaTeX
            this.renderMath(display);

            // Bouton "Copier" sur chaque bloc <pre><code>
            this.attachCopyButtons(display);

            // Micro-quiz First-Principles Check du chapitre
            this.loadQuizzes().then(() => this.renderChapterQuiz(display, course.domainId));

            // Montage des simulations interactives Canvas
            if (window.PedagogyInteractive) {
                window.PedagogyInteractive.initForCourse(course.id);
            }
        }, 150);
    },

    shareCourse: function(courseId) {
        const url = `${window.location.origin}${window.location.pathname}#educational/${encodeURIComponent(courseId)}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(() => this.showToast('Lien copié !')).catch(() => {});
        } else {
            this.showToast(url);
        }
    },

    showToast: function(message) {
        let el = document.getElementById('iaops-toast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'iaops-toast';
            el.className = 'iaops-toast';
            document.body.appendChild(el);
        }
        el.textContent = message;
        el.classList.add('visible');
        clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => el.classList.remove('visible'), 2200);
    },

    attachCopyButtons: function(container) {
        if (!container) return;
        container.querySelectorAll('pre').forEach(pre => {
            if (pre.querySelector('.code-copy-btn')) return;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'code-copy-btn';
            btn.textContent = 'Copier';
            btn.addEventListener('click', () => {
                const code = pre.querySelector('code');
                const txt = (code ? code.textContent : pre.textContent) || '';
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(txt).then(() => {
                        btn.textContent = 'Copié !';
                        setTimeout(() => { btn.textContent = 'Copier'; }, 1600);
                    }).catch(() => {});
                }
            });
            pre.style.position = 'relative';
            pre.appendChild(btn);
        });
    },

    /**
     * Attache les gestionnaires d'agrandissement modal sur les figures et schémas
     */
    bindSchemaModals: function(container) {
        if (!container) return;
        const figures = container.querySelectorAll('.edu-figure, .edu-svg-wrap');
        figures.forEach(fig => {
            const hasSvgOrImg = fig.querySelector('svg, img');
            if (!hasSvgOrImg) return;

            fig.style.cursor = 'zoom-in';
            fig.setAttribute('role', 'button');
            fig.setAttribute('tabindex', '0');
            fig.setAttribute('title', 'Cliquer pour agrandir le schéma');
            fig.setAttribute('aria-label', 'Agrandir le schéma pédagogique');

            // Ajout du bouton d'agrandissement en haut a gauche s'il n'existe pas encore
            if (!fig.querySelector('.edu-figure-zoom-badge')) {
                const badge = document.createElement('div');
                badge.className = 'edu-figure-zoom-badge';
                badge.setAttribute('aria-hidden', 'true');
                badge.innerHTML = `<svg class="edu-zoom-svg-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>`;
                fig.appendChild(badge);
            }

            fig.onclick = (e) => {
                if (e.target.closest('a, button, input, select')) return;
                this._lastModalTrigger = fig;
                this.openSchemaModal(fig);
            };
            fig.onkeydown = (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    if (e.target.closest('a, button, input, select')) return;
                    e.preventDefault();
                    this._lastModalTrigger = fig;
                    this.openSchemaModal(fig);
                }
            };
        });
    },

    /**
     * Ouvre la modale pour un schéma SVG ou une image de cours
     */
    openSchemaModal: function(figureEl) {
        const modal = document.getElementById('slide-modal');
        const modalImg = document.getElementById('modal-img');
        const schemaContainer = document.getElementById('modal-schema-container');
        const captionText = document.getElementById('modal-caption');
        const prevBtn = document.getElementById('modal-prev-btn');
        const nextBtn = document.getElementById('modal-next-btn');
        if (!modal || !schemaContainer) return;

        if (modalImg) modalImg.style.display = 'none';
        if (prevBtn) prevBtn.style.display = 'none';
        if (nextBtn) nextBtn.style.display = 'none';

        const svgEl = figureEl.querySelector('svg:not(.edu-zoom-svg-icon)');
        const imgEl = figureEl.querySelector('img');
        const figcaptionEl = figureEl.querySelector('figcaption');

        schemaContainer.innerHTML = '';
        schemaContainer.classList.add('edu-figure');
        if (svgEl) {
            const clone = svgEl.cloneNode(true);
            clone.setAttribute('width', '100%');
            clone.removeAttribute('height');
            clone.style.maxWidth = '100%';
            clone.style.height = 'auto';
            schemaContainer.appendChild(clone);
        } else if (imgEl) {
            const cloneImg = document.createElement('img');
            cloneImg.src = imgEl.src;
            cloneImg.alt = imgEl.alt || 'Schéma agrandi';
            schemaContainer.appendChild(cloneImg);
        } else {
            return;
        }

        schemaContainer.style.display = 'flex';
        if (captionText) {
            captionText.innerHTML = figcaptionEl ? figcaptionEl.innerHTML : 'SCHÉMA PÉDAGOGIQUE DÉTAILLÉ';
        }

        modal.style.display = 'block';
        document.body.style.overflow = 'hidden';
    },

    changeSlide: function(direction) {
        const slides = document.querySelectorAll('.slide-img');
        const total = slides.length;
        if (total === 0) return;

        this.currentSlideIndex += direction;
        if (this.currentSlideIndex >= total) this.currentSlideIndex = 0;
        if (this.currentSlideIndex < 0) this.currentSlideIndex = total - 1;

        slides.forEach(s => s.classList.remove('active'));
        slides[this.currentSlideIndex].classList.add('active');

        const counter = document.querySelector('.slide-counter');
        if (counter) counter.textContent = `SCAN: ${this.currentSlideIndex + 1} / ${total}`;
    },

    openModal: function(slideIndex) {
        const modal = document.getElementById('slide-modal');
        const modalImg = document.getElementById('modal-img');
        const schemaContainer = document.getElementById('modal-schema-container');
        const captionText = document.getElementById('modal-caption');
        const prevBtn = document.getElementById('modal-prev-btn');
        const nextBtn = document.getElementById('modal-next-btn');

        const currentSlides = this.courses[this.currentCourseIndex].slides;
        if (!currentSlides) return;

        this.currentSlideIndex = slideIndex;
        if (schemaContainer) {
            schemaContainer.innerHTML = '';
            schemaContainer.style.display = 'none';
        }
        if (modalImg) {
            modalImg.style.display = 'block';
            modalImg.src = currentSlides[this.currentSlideIndex];
        }
        if (prevBtn) prevBtn.style.display = currentSlides.length > 1 ? 'block' : 'none';
        if (nextBtn) nextBtn.style.display = currentSlides.length > 1 ? 'block' : 'none';
        if (captionText) {
            captionText.innerHTML = `DATA_VISUALIZATION: ${this.currentSlideIndex + 1} / ${currentSlides.length}`;
        }
        modal.style.display = 'block';
        document.body.style.overflow = 'hidden';
        const closeBtn = document.getElementById('modal-close-btn');
        if (closeBtn) closeBtn.focus();
    },

    closeModal: function() {
        const modal = document.getElementById('slide-modal');
        const modalImg = document.getElementById('modal-img');
        const schemaContainer = document.getElementById('modal-schema-container');
        if (modal) modal.style.display = 'none';
        if (modalImg) modalImg.style.display = 'none';
        if (schemaContainer) {
            schemaContainer.innerHTML = '';
            schemaContainer.style.display = 'none';
        }
        document.body.style.overflow = '';
        if (this._lastModalTrigger && typeof this._lastModalTrigger.focus === 'function') {
            this._lastModalTrigger.focus();
            this._lastModalTrigger = null;
        }
    },

    changeModalSlide: function(n) {
        const modal = document.getElementById('slide-modal');
        if (!modal || modal.style.display !== 'block') return;

        const currentSlides = this.courses[this.currentCourseIndex].slides;
        if (!currentSlides || currentSlides.length === 0) return;
        const total = currentSlides.length;

        this.currentSlideIndex += n;
        if (this.currentSlideIndex >= total) this.currentSlideIndex = 0;
        if (this.currentSlideIndex < 0) this.currentSlideIndex = total - 1;

        const modalImg = document.getElementById('modal-img');
        if (modalImg) modalImg.src = currentSlides[this.currentSlideIndex];
        const caption = document.getElementById('modal-caption');
        if (caption) caption.innerHTML = `DATA_VISUALIZATION: ${this.currentSlideIndex + 1} / ${total}`;
    },

    initModalListeners: function() {
        const modal = document.getElementById('slide-modal');
        if (!modal || this._modalListenersBound) return;
        this._modalListenersBound = true;

        // Fermeture par clic sur l'arrière-plan sombre
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                this.closeModal();
            }
        });

        // Raccourcis clavier (Échap + flèches) en un seul écouteur
        document.addEventListener('keydown', (e) => {
            if (modal.style.display !== 'block') return;
            if (e.key === 'Escape') this.closeModal();
            else if (e.key === 'ArrowRight') this.changeModalSlide(1);
            else if (e.key === 'ArrowLeft') this.changeModalSlide(-1);
        });
    },

    /**
     * Rendu des formules mathématiques au format LaTeX via KaTeX
     */
    renderMath: function(container) {
        if (!container) return;
        const mathElements = container.querySelectorAll('.math-tex');
        if (mathElements.length === 0) return;

        const renderAll = () => {
            if (!window.katex) return;
            mathElements.forEach(el => {
                const tex = el.getAttribute('data-tex') || el.textContent;
                const isDisplay = el.classList.contains('math-display') || el.tagName === 'DIV';
                try {
                    window.katex.render(tex, el, {
                        displayMode: isDisplay,
                        throwOnError: false
                    });
                } catch (err) {
                    console.warn('Erreur rendu KaTeX:', err);
                }
            });
        };

        if (window.katex) {
            renderAll();
        } else {
            let attempts = 0;
            const timer = setInterval(() => {
                attempts++;
                if (window.katex) {
                    clearInterval(timer);
                    renderAll();
                } else if (attempts > 30) {
                    clearInterval(timer);
                }
            }, 100);
        }
    }
};

window.Educational = Educational;
