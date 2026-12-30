/**
 * Home Pixel-Art Dance Animator (72-frame seamless video-to-sprite loop)
 * Plays the 72 temporally coherent frames (9×8 grid, 256×288 per cell)
 * extracted from Google Flow onto #home-dance-canvas at native 12 FPS,
 * with a subtle pulsing radial floor glow and floating music notes.
 */
(() => {
    const canvas = document.getElementById('home-dance-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const SPRITE_SRC = 'assets/florian-dance-sprite.webp?v=5';
    const COLS = 9;
    const TOTAL_FRAMES = 72;
    const CELL_W = 256;
    const CELL_H = 288;
    const FRAME_MS = 1000 / 12; // Natural 12 FPS (6-second seamless loop)

    const STATIC_FRAME = 0;
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let isPlaying = !reducedMotionQuery.matches;
    let imgLoaded = false;
    let frameIndex = 0;
    let frameElapsed = 0;
    let totalTime = 0;
    let lastTs = 0;
    let rafId = null;

    // Subtle floating pixel music notes
    const notes = [];
    let noteCooldown = 550;
    const NOTE_GLYPHS = ['♪', '♫'];

    const img = new Image();
    img.src = SPRITE_SRC;
    img.onload = () => {
        imgLoaded = true;
        renderFrame(isPlaying ? frameIndex : STATIC_FRAME, 0);
        syncLoop();
    };

    function isHomeVisible() {
        const home = document.getElementById('home');
        return Boolean(home && home.classList.contains('active') && !document.hidden);
    }

    function spawnNote() {
        if (notes.length >= 6) return;
        const fromLeft = Math.random() < 0.5;
        notes.push({
            x: fromLeft ? 28 + Math.random() * 44 : canvas.width - 28 - Math.random() * 44,
            y: 120 + Math.random() * 75,
            vx: (fromLeft ? -1 : 1) * (0.011 + Math.random() * 0.012),
            vy: -(0.024 + Math.random() * 0.014),
            alpha: 0.78,
            size: Math.random() < 0.5 ? 13 : 16,
            glyph: NOTE_GLYPHS[Math.random() < 0.5 ? 0 : 1],
            color: Math.random() < 0.5 ? '#22d3ee' : '#a78bfa'
        });
    }

    function renderFrame(idx, dt) {
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        // Subtle cyan/dark radial floor glow pulsing gently
        const beat = Math.abs(Math.sin(totalTime * 0.0055));
        const shadowW = 68 + beat * 7;
        const shadowH = 11 + beat * 2;
        const shadowY = h - 20;

        const grad = ctx.createRadialGradient(w / 2, shadowY, 4, w / 2, shadowY, shadowW);
        grad.addColorStop(0, `rgba(34, 211, 238, ${0.22 + beat * 0.08})`);
        grad.addColorStop(0.55, `rgba(10, 14, 24, ${0.42 + beat * 0.06})`);
        grad.addColorStop(1, 'rgba(10, 14, 24, 0)');
        ctx.save();
        ctx.translate(w / 2, shadowY);
        ctx.scale(1, shadowH / shadowW);
        ctx.beginPath();
        ctx.arc(0, 0, shadowW, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();

        // Update and draw floating music notes behind sprite
        if (isPlaying && dt > 0) {
            noteCooldown -= dt;
            if (noteCooldown <= 0) {
                spawnNote();
                noteCooldown = 620 + Math.random() * 520;
            }
        }
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = notes.length - 1; i >= 0; i--) {
            const n = notes[i];
            if (isPlaying && dt > 0) {
                n.x += n.vx * dt;
                n.y += n.vy * dt;
                n.alpha -= dt * 0.00038;
            }
            if (n.alpha <= 0.02 || n.y < 14) {
                notes.splice(i, 1);
                continue;
            }
            ctx.globalAlpha = n.alpha;
            ctx.font = `700 ${n.size}px "Space Mono", monospace`;
            ctx.fillStyle = n.color;
            ctx.fillText(n.glyph, Math.round(n.x), Math.round(n.y));
        }
        ctx.restore();

        if (!imgLoaded) return;

        // Draw crisp sprite frame natively (temporally coherent video loop)
        const col = idx % COLS;
        const row = Math.floor(idx / COLS);
        const drawW = 248;
        const drawH = Math.round(drawW * (CELL_H / CELL_W));
        const dx = Math.round((w - drawW) / 2);
        const dy = h - drawH - 12;

        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(img, col * CELL_W, row * CELL_H, CELL_W, CELL_H, dx, dy, drawW, drawH);
    }

    function tick(ts) {
        if (!isPlaying || !isHomeVisible()) {
            rafId = null;
            lastTs = 0;
            return;
        }
        if (!lastTs) lastTs = ts;
        const dt = Math.min(ts - lastTs, 100);
        lastTs = ts;
        totalTime += dt;
        frameElapsed += dt;

        if (frameElapsed >= FRAME_MS) {
            const steps = Math.floor(frameElapsed / FRAME_MS);
            frameElapsed -= steps * FRAME_MS;
            frameIndex = (frameIndex + steps) % TOTAL_FRAMES;
        }
        renderFrame(frameIndex, dt);
        rafId = requestAnimationFrame(tick);
    }

    function syncLoop() {
        if (isPlaying && isHomeVisible() && imgLoaded) {
            if (!rafId) {
                lastTs = 0;
                rafId = requestAnimationFrame(tick);
            }
        } else if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
            lastTs = 0;
        }
    }

    // Toggle play/pause on click
    canvas.style.cursor = 'pointer';
    canvas.addEventListener('click', () => {
        isPlaying = !isPlaying;
        canvas.setAttribute('aria-pressed', String(!isPlaying));
        if (!isPlaying) {
            renderFrame(frameIndex, 0);
        }
        syncLoop();
    });

    // Pause automatically when tab is hidden or #home loses .active
    document.addEventListener('visibilitychange', syncLoop);
    const homeEl = document.getElementById('home');
    if (homeEl && typeof MutationObserver !== 'undefined') {
        const observer = new MutationObserver(syncLoop);
        observer.observe(homeEl, { attributes: true, attributeFilter: ['class'] });
    }
    if (typeof reducedMotionQuery.addEventListener === 'function') {
        reducedMotionQuery.addEventListener('change', (e) => {
            isPlaying = !e.matches;
            if (!isPlaying) renderFrame(STATIC_FRAME, 0);
            syncLoop();
        });
    }
})();
