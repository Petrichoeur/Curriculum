import { NeuralNetwork } from './core/NeuralNetwork.js?v=4.0';
import { DataGenerator } from './core/DataGenerator.js?v=4.0';
import { NetworkRenderer } from './viz/NetworkRenderer.js?v=4.0';
import { ChartRenderer } from './viz/ChartRenderer.js?v=4.0';

class MLPStudioApp {
    constructor() {
        this.dataGen = new DataGenerator();
        // Architecture: 1 → 8 → 6 → 8 → 1
        this.nn = new NeuralNetwork([1, 8, 6, 8, 1]);
        
        this.networkViz = new NetworkRenderer('mlp-canvas', 'mlp-tooltip');
        this.chartViz = new ChartRenderer('mlp-chart-canvas');
        
        this.networkViz.setDependencies(this.nn, this.dataGen);
        this.chartViz.setDependencies(this.nn, this.dataGen);

        this.trainingProgress = 0;
        this.isInitialized = false;
    }

    init() {
        if (this.isInitialized) return;
        this.buildTermUI();
        this.setupUI();
        // generateData() réinitialise déjà le réseau et dessine le graphe.
        this.generateData();
        this.startAnimLoop();

        // Le canvas est dimensionné au premier frame : sinon on dessine dans
        // une zone de 0x0 et le chart reste vide jusqu'au resize suivant.
        requestAnimationFrame(() => this.chartViz.draw());

        let resizeTimeout;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimeout);
            resizeTimeout = setTimeout(() => this.chartViz.draw(), 150);
        });

        // Au retour sur l'onglet ou changement de section, on synchronise la boucle d'animation.
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) this.chartViz.draw();
            this.syncAnimLoop();
        });
        window.addEventListener('hashchange', () => {
            if (this.isSectionVisible()) this.chartViz.draw();
            this.syncAnimLoop();
        });

        this.isInitialized = true;
    }

    buildTermUI() {
        const container = document.getElementById('mlp-terms-container');
        if (!container) return;
        container.innerHTML = '';

        const funcs = [
            { val: 'x', label: 'x' },
            { val: 'x2', label: 'x²' },
            { val: 'x3', label: 'x³' },
            { val: 'x4', label: 'x⁴' },
            { val: 'sqrt', label: '√x' },
            { val: 'sin', label: 'sin(x)' },
            { val: 'cos', label: 'cos(x)' },
            { val: 'sin2', label: 'sin(2x)' },
            { val: 'sin3', label: 'sin(3x)' },
            { val: 'cos2', label: 'cos(2x)' },
            { val: 'exp', label: 'e^(-(x-5)²/4)' },
            { val: 'abs', label: '|x-5|' },
            { val: 'tanh', label: 'tanh(x-5)' },
            { val: 'log', label: 'log(1+x)' },
            { val: 'inv', label: '1/(x+1)' },
            { val: 'sigmoid', label: 'σ(x-5)' },
            { val: 'const', label: '1 (const)' }
        ];

        const defaults = [
            { c: 2, f: 'sin' },
            { c: 0.1, f: 'x2' },
            { c: 0, f: 'x' },
            { c: 0, f: 'x' },
            { c: 0, f: 'x' },
            { c: 0, f: 'x' }
        ];

        for (let i = 0; i < defaults.length; i++) {
            const div = document.createElement('div');
            div.className = 'mlp-term';
            let opts = funcs.map(f =>
                `<option value="${f.val}" ${defaults[i].f === f.val ? 'selected' : ''}>${f.label}</option>`
            ).join('');
            div.innerHTML = `
                <input type="number" class="term-coef" value="${defaults[i].c}" step="0.1" aria-label="Coefficient du terme ${i + 1}">
                <span class="term-mul" aria-hidden="true">×</span>
                <select class="term-func" aria-label="Fonction du terme ${i + 1}">${opts}</select>
            `;
            container.appendChild(div);
        }
    }

    randomizeTerms() {
        const terms = Array.from(document.querySelectorAll('.mlp-term'));
        if (terms.length === 0) return;
        const funcs = ['x', 'x2', 'x3', 'x4', 'sqrt', 'sin', 'cos', 'sin2', 'sin3', 'cos2', 'exp', 'abs', 'tanh', 'log', 'inv', 'sigmoid', 'const'];
        const available = [...funcs];
        const maxActive = Math.min(terms.length, 6);
        const activeCount = Math.min(maxActive, 3 + Math.floor(Math.random() * 4));

        terms.forEach((el, i) => {
            const coef = el.querySelector('.term-coef');
            const select = el.querySelector('.term-func');
            if (i < activeCount && available.length > 0) {
                let c = (Math.random() * 3.2) - 1.6;
                if (Math.abs(c) < 0.25) c = 0.5;
                coef.value = Math.round(c * 10) / 10;
                const idx = Math.floor(Math.random() * available.length);
                select.value = available.splice(idx, 1)[0];
            } else {
                coef.value = 0;
                select.value = 'x';
            }
        });

        this.generateData();
    }

    setupUI() {
        document.getElementById('mlp-generate-btn').addEventListener('click', () => this.generateData());
        document.getElementById('mlp-random-btn')?.addEventListener('click', () => this.randomizeTerms());
        document.getElementById('mlp-train-btn').addEventListener('click', () => {
            if (!this.isTraining) this.startTraining();
        });
    }

    generateData() {
        this.cancelTraining();
        this.dataGen.generateData();
        this.nn.initNetwork();
        this.trainingProgress = 0;
        if (this.networkViz) {
            this.networkViz._particles = [];
            this.networkViz._lastWaveAt = 0;
            this.networkViz._waveLayer = 0;
            this.networkViz._prevW = null;
        }
        this.resetTrainingHud();
        this.updateMetrics();
        this.chartViz.draw();
    }

    cancelTraining() {
        if (this._trainRaf) cancelAnimationFrame(this._trainRaf);
        this._trainRaf = null;
        if (this.isTraining) {
            this.isTraining = false;
            const btn = document.getElementById('mlp-train-btn');
            if (btn) {
                btn.textContent = 'ENTRAÎNER LE RÉSEAU_';
                btn.classList.remove('active');
            }
        }
        const hud = document.getElementById('mlp-training-hud');
        if (hud) hud.classList.remove('active');
    }

    updateTrainingHud(done, total, phase) {
        const safeTotal = Math.max(1, total);
        const ratio = Math.min(1, Math.max(0, done / safeTotal));
        const fill = document.getElementById('mlp-progress-fill');
        const text = document.getElementById('mlp-progress-text');
        const pct = document.getElementById('mlp-progress-pct');
        const label = document.getElementById('mlp-phase-label');
        if (fill) fill.style.width = `${(ratio * 100).toFixed(2)}%`;
        if (text) text.textContent = `${done} / ${safeTotal}`;
        if (pct) pct.textContent = `${Math.round(ratio * 100)} %`;
        if (label) label.textContent = phase;
    }

    resetTrainingHud() {
        const input = document.getElementById('mlp-epochs');
        const epochs = Math.max(50, parseInt(input?.value, 10) || 3000);
        this.updateTrainingHud(0, epochs, 'PRÊT');
        const hud = document.getElementById('mlp-training-hud');
        if (hud) hud.classList.remove('active');
    }

    updateStatus() {
        let ed = document.getElementById('mlp-epoch-display');
        let ld = document.getElementById('mlp-loss-display');
        if (ed) ed.textContent = this.nn.totalEpochs;
        if (ld) ld.textContent = this.nn.currentLoss.toFixed(6);
    }

    updateMetrics() {
        if (this.dataGen.valData.length === 0) return;

        let n = this.dataGen.valData.length;
        let sumAbsErr = 0;
        let maxErr = 0;
        let sumSqRes = 0;
        let sumY = 0;

        for (let i = 0; i < n; i++) sumY += this.dataGen.valData[i].y;
        let meanY = sumY / n;

        let sumSqTot = 0;
        for (let i = 0; i < n; i++) {
            let x = this.dataGen.valData[i].x;
            let normX = this.dataGen.normX(x);
            let predNorm = this.nn.forward(normX).A[this.nn.L.length - 1][0];
            let pred = this.dataGen.denormY(predNorm);
            
            let err = Math.abs(pred - this.dataGen.valData[i].y);
            sumAbsErr += err;
            if (err > maxErr) maxErr = err;
            sumSqRes += (pred - this.dataGen.valData[i].y) ** 2;
            sumSqTot += (this.dataGen.valData[i].y - meanY) ** 2;
        }

        let yRange = this.dataGen.sy.max - this.dataGen.sy.min;
        if (yRange < 1e-9) yRange = 1;

        let nmae = (sumAbsErr / n) / yRange;
        let r2 = sumSqTot > 0 ? 1 - sumSqRes / sumSqTot : 0;

        let el_nmae = document.getElementById('mlp-nmae');
        let el_r2 = document.getElementById('mlp-r2');
        let el_max = document.getElementById('mlp-maxerr');
        if (el_nmae) el_nmae.textContent = (nmae * 100).toFixed(2) + ' %';
        if (el_r2) el_r2.textContent = r2.toFixed(4);
        if (el_max) el_max.textContent = maxErr.toFixed(4);
    }

    startTraining() {
        if (this.dataGen.normTrain.length === 0 || this.isTraining) return;

        const epochsInput = document.getElementById('mlp-epochs');
        const epochsToRun = Math.max(50, parseInt(epochsInput?.value, 10) || 3000);
        const lr = parseFloat(document.getElementById('mlp-lr')?.value) || 0.05;

        this.isTraining = true;
        this.trainingProgress = 0;
        this.trainingEpochs = epochsToRun;
        const btn = document.getElementById('mlp-train-btn');
        if (btn) {
            btn.textContent = 'ENTRAÎNEMENT EN COURS...';
            btn.classList.add('active');
        }
        const hud = document.getElementById('mlp-training-hud');
        if (hud) hud.classList.add('active');
        this.updateTrainingHud(0, epochsToRun, 'PASSE AVANT');

        let done = 0;
        let lastMetricsAt = 0;
        let lastChartAt = 0;
        const startTime = performance.now();
        // 3000 epochs -> ~12 s ; 1000 -> ~9 s ; 6000 -> ~20 s.
        const durationMs = Math.min(20000, Math.max(5000, epochsToRun * 4));
        const phases = ['PASSE AVANT', "CALCUL DE L'ERREUR", 'RÉTROPROPAGATION', 'MISE À JOUR'];

        const loop = (now) => {
            const elapsed = now - startTime;
            const targetDone = Math.min(epochsToRun, Math.floor((elapsed / durationMs) * epochsToRun));
            let remaining = targetDone - done;
            // Budget par frame : évite de bloquer le thread principal.
            let budget = 60;
            while (remaining > 0 && budget > 0) {
                const chunk = Math.min(remaining, 12, budget);
                for (let i = 0; i < chunk; i++) {
                    this.nn.currentLoss = this.nn.trainStep(this.dataGen.normTrain, lr);
                    this.nn.totalEpochs++;
                }
                done += chunk;
                remaining -= chunk;
                budget -= chunk;
            }

            this.trainingProgress = done / epochsToRun;
            const phase = done >= epochsToRun
                ? 'TERMINÉ'
                : phases[Math.floor(elapsed / 1100) % phases.length];
            this.updateTrainingHud(done, epochsToRun, phase);
            this.updateStatus();

            if (now - lastMetricsAt > 120) {
                lastMetricsAt = now;
                this.updateMetrics();
            }
            if (now - lastChartAt > 50) {
                lastChartAt = now;
                this.chartViz.draw();
            }

            if (done < epochsToRun) {
                this._trainRaf = requestAnimationFrame(loop);
            } else {
                this.isTraining = false;
                this._trainRaf = null;
                this.trainingProgress = 1;
                if (hud) hud.classList.remove('active');
                if (btn) {
                    btn.textContent = "ENTRAÎNER LE RÉSEAU_";
                    btn.classList.remove('active');
                }
                this.updateMetrics();
                this.chartViz.draw();
            }
        };
        this._trainRaf = requestAnimationFrame(loop);
    }

    startAnimLoop() {
        this._animRaf = null;
        this.syncAnimLoop();
    }

    syncAnimLoop() {
        const reduced = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        const shouldRun = !document.hidden && this.isSectionVisible() && (!reduced || this.isTraining);
        if (!shouldRun) {
            if (this._animRaf) {
                cancelAnimationFrame(this._animRaf);
                this._animRaf = null;
            }
            if (this.isSectionVisible()) {
                this.networkViz.draw(this.isTraining, this.trainingProgress || 0);
            }
            return;
        }
        if (this._animRaf) return;
        const loop = () => {
            this._animRaf = null;
            if (document.hidden || !this.isSectionVisible()) return;
            this.networkViz.draw(this.isTraining, this.trainingProgress || 0);
            const isReducedNow = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
            if (!isReducedNow || this.isTraining) {
                this._animRaf = requestAnimationFrame(loop);
            }
        };
        this._animRaf = requestAnimationFrame(loop);
    }

    isSectionVisible() {
        const section = document.getElementById('mlp-studio');
        if (!section) return true;
        return section.classList.contains('active');
    }
}

// Bootstrap : attendre le dictionnaire i18n avant de créer l'UI.
window.addEventListener('DOMContentLoaded', () => {
    const boot = () => { window.MLPStudio = new MLPStudioApp(); };
    if (window.I18n && window.I18n.ready) window.I18n.ready.then(boot).catch(boot);
    else boot();
});
