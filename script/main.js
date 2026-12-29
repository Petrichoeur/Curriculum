/* ==========================================
   MAIN ORCHESTRATOR & VISUAL CORE
   ========================================== */

let globalConfig = {};

document.addEventListener("DOMContentLoaded", async () => {
    // 1. Activer KaTeX CSS en non-bloquant (respecte la CSP sans onload inline)
    const katexCss = document.getElementById('katex-css');
    if (katexCss) katexCss.media = 'all';

    // 1b. Initialiser le visuel (Canvas Aurora)
    initNeuralNetwork();

    // 2. Attendre le dictionnaire i18n avant de charger les contenus
    //    localisés (évite un mélange français / langue choisie).
    if (window.I18n && window.I18n.ready) {
        try { await window.I18n.ready; } catch (_) {}
    }

    // 3. Charger la configuration
    await loadGlobalConfig();

    // 4. Gérer le menu déroulant Labos, le tiroir mobile, les skills mobiles & le routing
    initNavDropdown();
    initMobileNav();
    initMobileSkillsToggle();
    handleRouting();
    window.addEventListener('hashchange', handleRouting);
});

function initMobileSkillsToggle() {
    const btn = document.getElementById('mobile-skills-toggle');
    const sidebar = document.querySelector('.sidebar');
    if (!btn || !sidebar) return;
    btn.addEventListener('click', () => {
        const open = sidebar.classList.toggle('mobile-skills-open');
        btn.setAttribute('aria-expanded', String(open));
    });
}

let closeLabsMenu = () => {};
let closeMobileNav = () => {};

function initMobileNav() {
    const labsBtn = document.getElementById('mbn-labs-btn');
    const sheet = document.getElementById('mobile-labs-sheet');
    const backdrop = document.getElementById('mobile-labs-backdrop');
    const closeBtn = document.getElementById('mls-close-btn');
    if (!labsBtn || !sheet || !backdrop) return;

    const close = () => {
        sheet.hidden = true;
        backdrop.hidden = true;
        labsBtn.setAttribute('aria-expanded', 'false');
    };
    closeMobileNav = close;

    labsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = sheet.hidden;
        if (willOpen) {
            closeLabsMenu();
            sheet.hidden = false;
            backdrop.hidden = false;
            labsBtn.setAttribute('aria-expanded', 'true');
        } else {
            close();
        }
    });

    backdrop.addEventListener('click', close);
    if (closeBtn) closeBtn.addEventListener('click', close);
    sheet.querySelectorAll('a').forEach(a => a.addEventListener('click', close));
    document.querySelectorAll('#mobile-bottom-nav a.mbn-item').forEach(a => a.addEventListener('click', close));
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') close();
    });
    window.addEventListener('resize', () => {
        if (window.innerWidth > 900 && !sheet.hidden) close();
    });
}

function initNavDropdown() {
    const trigger = document.getElementById('nav-labs-trigger');
    const menu = document.getElementById('nav-labs-menu');
    if (!trigger || !menu) return;

    const close = () => {
        menu.classList.remove('open', 'align-right');
        trigger.setAttribute('aria-expanded', 'false');
    };
    closeLabsMenu = close;

    trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !menu.classList.contains('open');
        if (willOpen) {
            menu.classList.remove('align-right');
            menu.classList.add('open');
            trigger.setAttribute('aria-expanded', 'true');
            const rect = menu.getBoundingClientRect();
            if (rect.right > window.innerWidth - 12) {
                menu.classList.add('align-right');
            }
        } else {
            close();
        }
    });

    document.addEventListener('click', (e) => {
        if (!menu.contains(e.target) && e.target !== trigger) close();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') close();
    });
    window.addEventListener('resize', () => {
        if (menu.classList.contains('open')) close();
    });
    menu.querySelectorAll('a').forEach(a => a.addEventListener('click', close));
}

async function loadGlobalConfig() {
    try {
        const url = window.I18n ? window.I18n.dataUrl() : 'config/data.json';
        const fallback = window.I18n ? window.I18n.dataFallbackUrl : 'config/data.json';
        let response = await fetch(url);
        if (!response.ok && fallback !== url) response = await fetch(fallback);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        globalConfig = await response.json();

        if (window.DigitalTwin) {
            window.DigitalTwin.init(globalConfig);
        }
    } catch (e) {
        console.error("Erreur chargement config:", e);
        // On marque le chargement en échec pour éviter que handleRouting
        // n'appelle init() avec un objet vide (TypeError sur identity.name).
        globalConfig = null;
        const bio = document.getElementById('bio-text');
        if (bio) {
            bio.innerHTML = '<div class="bio-line" style="color:#ff003c;">'
                + 'Configuration indisponible.</div>';
        }
    }
}

function handleRouting() {
    const rawHashFull = window.location.hash.substring(1) || 'home';
    const qIdx = rawHashFull.indexOf('?');
    const rawHash = qIdx === -1 ? rawHashFull : rawHashFull.slice(0, qIdx);
    const slashIdx = rawHash.indexOf('/');
    let hash = slashIdx === -1 ? rawHash : rawHash.slice(0, slashIdx);
    const subId = slashIdx === -1 ? '' : decodeURIComponent(rawHash.slice(slashIdx + 1));

    const targetSection = document.getElementById(hash);
    if (!targetSection) hash = 'home';

    document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
    document.getElementById(hash).classList.add('active');

    // Empêche la navigation par ancre (#hash) de décaler la racine/sidebar hors écran
    window.scrollTo(0, 0);
    requestAnimationFrame(() => window.scrollTo(0, 0));
    const cw = document.querySelector('.content-wrapper');
    if (cw) cw.scrollTop = 0;

    document.querySelectorAll('.nav-link').forEach(el => {
        el.classList.remove('active');
        el.removeAttribute('aria-current');
    });
    const activeLink = document.querySelector(`.nav-link[href="#${hash}"]`);
    const labsTrigger = document.getElementById('nav-labs-trigger');
    const labsMenu = document.getElementById('nav-labs-menu');
    closeLabsMenu();
    closeMobileNav();
    if (labsTrigger && labsMenu) {
        labsTrigger.classList.toggle('active', Boolean(activeLink && labsMenu.contains(activeLink)));
    }
    const labsSet = new Set(['llm-calculator', 'mlp-studio', 'hardware-lab', 'moe-on-premise', 'about']);
    document.querySelectorAll('#mobile-bottom-nav .mbn-item[data-mbn-tab]').forEach(el => {
        el.classList.toggle('active', el.getAttribute('data-mbn-tab') === hash);
    });
    const mbnLabsBtn = document.getElementById('mbn-labs-btn');
    if (mbnLabsBtn) mbnLabsBtn.classList.toggle('active', labsSet.has(hash));
    document.querySelectorAll('#mobile-labs-sheet .mls-tile[data-mls-tab]').forEach(el => {
        el.classList.toggle('active', el.getAttribute('data-mls-tab') === hash);
    });

    if (activeLink) {
        activeLink.classList.add('active');
        activeLink.setAttribute('aria-current', 'page');
        const moduleName = activeLink.getAttribute('data-module');
        if (moduleName === 'DigitalTwin' && window.DigitalTwin && typeof window.DigitalTwin.onActivate === 'function') {
            window.DigitalTwin.onActivate();
            return;
        }
        if (!moduleName) return;

        const mod = window[moduleName];
        if (!mod || typeof mod.init !== 'function') return;

        // Les modules lazy-load ont besoin de la config partagée.
        // MLPStudio est autonome et ne prend pas de config.
        if (mod.needsConfig && !globalConfig) return;

        const afterInit = () => {
            if (hash === 'educational' && subId && window.Educational && typeof window.Educational.loadCourse === 'function') {
                window.Educational.loadCourse(subId);
            }
        };

        // init() est async sur Projects/Educational : sans ce garde-fou,
        // deux navigations rapides initialisent deux fois (DOM dupliqué,
        // listeners clavier dupliqués).
        if (mod.initPromise) {
            mod.initPromise.then(() => {
                if (!mod.isInitialized) return mod.init(globalConfig);
            }).then(afterInit);
            return;
        }
        if (!mod.isInitialized) {
            Promise.resolve(mod.init(globalConfig)).then(afterInit);
        } else {
            afterInit();
        }
    }
}

/* ==========================================
   VISUAL FX: AURORA NEURAL NETWORK (INTERACTIVE)
   ========================================= */
function initNeuralNetwork() {
    const canvas = document.getElementById('neural-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    
    let width, height;
    let particles = [];
    let globalHue = 0; // Pour la rotation des couleurs
    let mouse = { x: null, y: null };
    let rafId = null;   // ID de la frame en cours, pour pouvoir la suspendre

    // Configuration
    const config = {
        count: window.innerWidth < 1200 ? 80 : 130, // Adaptatif mobile/desktop
        connectionDist: 140,
        mouseRadius: 300,    // Rayon d'interaction souris
        baseAlpha: 0.10,     // Opacité au repos (fond discret)
        activeAlpha: 0.45,   // Opacité quand activé
        speed: 0.15,
        hueSpeed: 0          // Palette fixe teal / violet (pas d'arc-en-ciel)
    };

    function resize() {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
        config.count = width < 768 ? 24 : (width < 1200 ? 55 : 110);
        initParticles();
    }

    // Tracking Souris
    window.addEventListener('mousemove', (e) => {
        mouse.x = e.x; mouse.y = e.y;
    });
    window.addEventListener('mouseout', () => {
        mouse.x = null; mouse.y = null;
    });

    class Particle {
        constructor() {
            this.x = Math.random() * width;
            this.y = Math.random() * height;
            this.vx = (Math.random() - 0.5) * config.speed;
            this.vy = (Math.random() - 0.5) * config.speed;
            this.size = Math.random() * 2 + 1;
            // Palette du site : teal (~190) ou violet (~250), légère variation
            this.baseHue = (Math.random() < 0.6 ? 190 : 250) + (Math.random() * 16 - 8);
            this.energy = 0; // Energie liée à la souris
        }

        update() {
            this.x += this.vx; 
            this.y += this.vy;

            // Rebond bords
            if (this.x < 0 || this.x > width) this.vx *= -1;
            if (this.y < 0 || this.y > height) this.vy *= -1;

            // Interaction Souris
            if (mouse.x != null) {
                let dx = mouse.x - this.x;
                let dy = mouse.y - this.y;
                let distance = Math.sqrt(dx*dx + dy*dy);
                
                if (distance < config.mouseRadius) {
                    // L'énergie augmente si proche de la souris
                    this.energy = Math.min(this.energy + 0.05, 1);
                } else {
                    this.energy = Math.max(this.energy - 0.02, 0);
                }
            } else {
                this.energy = Math.max(this.energy - 0.02, 0);
            }
        }

        draw() {
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
            
            // Calcul Couleur Dynamique
            // Hue = teinte base + rotation globale
            const currentHue = (this.baseHue + globalHue) % 360;
            // Luminosité : plus y'a d'énergie, plus c'est blanc/lumineux
            const lightness = 45 + (this.energy * 25);
            // Opacité
            const alpha = config.baseAlpha + (this.energy * (config.activeAlpha - config.baseAlpha));

            ctx.fillStyle = `hsla(${currentHue}, 45%, ${lightness}%, ${alpha})`;
            
            // Effet Glow si proche souris
            if (this.energy > 0.1) {
                ctx.shadowBlur = 6 * this.energy;
                ctx.shadowColor = `hsla(${currentHue}, 45%, 60%, 0.5)`;
            } else {
                ctx.shadowBlur = 0;
            }
            
            ctx.fill();
            ctx.shadowBlur = 0; // Reset pour les lignes
        }
    }

    function initParticles() {
        particles = [];
        for (let i = 0; i < config.count; i++) {
            particles.push(new Particle());
        }
    }

    function animate() {
        const isMobile = window.innerWidth < 768;
        const activeTab = document.querySelector('.tab-content.active');
        if (isMobile && activeTab && (activeTab.id === 'hardware-lab' || activeTab.id === 'mlp-studio' || activeTab.id === 'moe-on-premise')) {
            ctx.clearRect(0, 0, width, height);
            rafId = requestAnimationFrame(animate);
            return;
        }

        ctx.clearRect(0, 0, width, height);
        
        globalHue += config.hueSpeed; // Rotation couleur globale

        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            p.update();
            p.draw();

            // Dessin des connexions
            // On ne vérifie que les particules suivantes pour éviter doublons (opti perf)
            for (let j = i + 1; j < particles.length; j++) {
                const p2 = particles[j];
                const dx = p.x - p2.x;
                const dy = p.y - p2.y;
                const distSq = dx * dx + dy * dy; // Distance au carré (plus rapide)

                if (distSq < config.connectionDist * config.connectionDist) {
                    // L'opacité du lien dépend de l'énergie moyenne des 2 particules
                    const combinedEnergy = (p.energy + p2.energy) / 2;
                    
                    // Si on est loin de la souris, on dessine très peu ou pas les traits
                    if (combinedEnergy > 0.01 || distSq < 50*50) {
                        ctx.beginPath();
                        
                        // Couleur moyenne
                        const avgHue = ((p.baseHue + p2.baseHue) / 2 + globalHue) % 360;
                        const opacity = (1 - distSq / (config.connectionDist**2)) * (config.baseAlpha + combinedEnergy);

                        ctx.strokeStyle = `hsla(${avgHue}, 40%, 55%, ${opacity})`;
                        ctx.lineWidth = 0.5 + combinedEnergy; // Trait plus épais si énergie
                        
                        ctx.moveTo(p.x, p.y);
                        ctx.lineTo(p2.x, p2.y);
                        ctx.stroke();
                    }
                }
            }
        }
        rafId = requestAnimationFrame(animate);
    }

    const reducedMotionMq = window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    function drawStatic() {
        ctx.clearRect(0, 0, width, height);
        for (let i = 0; i < particles.length; i++) {
            particles[i].draw();
        }
    }

    function start() {
        // Mobile : fond statique (batterie + lisibilité)
        if ((reducedMotionMq && reducedMotionMq.matches) || window.innerWidth < 900) {
            drawStatic();
            return;
        }
        if (rafId) return;
        rafId = requestAnimationFrame(animate);
    }

    function stop() {
        if (!rafId) return;
        cancelAnimationFrame(rafId);
        rafId = null;
    }

    // rAF est déjà throttlé par le navigateur quand l'onglet est caché, mais on
    // libère réellement le CPU (O(n²) sur ~110 particules) en arrière-plan.
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) stop(); else start();
    });
    if (reducedMotionMq && typeof reducedMotionMq.addEventListener === 'function') {
        reducedMotionMq.addEventListener('change', () => {
            if (reducedMotionMq.matches) {
                stop();
                drawStatic();
            } else if (!document.hidden) {
                start();
            }
        });
    }

    window.addEventListener('resize', () => {
        resize();
        if ((reducedMotionMq && reducedMotionMq.matches) || window.innerWidth < 900) {
            stop();
            drawStatic();
        } else if (!document.hidden) {
            start();
        }
    });
    resize();
    start();
}
