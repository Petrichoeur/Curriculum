export class NetworkRenderer {
    constructor(canvasId, tooltipId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.tooltip = document.getElementById(tooltipId);
        this.weightCanvas = document.getElementById('mlp-weight-canvas');
        this.weightCtx = this.weightCanvas ? this.weightCanvas.getContext('2d') : null;
        this.weightTooltip = document.getElementById('mlp-weight-tooltip');
        this._prevW = null;
        this._weightHit = [];
        this._lastHeatmapAt = 0;
        
        this._particles = [];
        this._renderedEdges = [];
        this._renderedNodes = [];
        this._lastWaveAt = 0;
        this._waveLayer = 0;
        
        this.setupTooltip();
        this.setupWeightTooltip();
    }

    setupWeightTooltip() {
        if (!this.weightCanvas) return;
        this.weightCanvas.addEventListener('mousemove', (e) => this.handleWeightHover(e));
        this.weightCanvas.addEventListener('mouseleave', () => this.hideWeightTooltip());
    }

    handleWeightHover(e) {
        if (!this.weightTooltip || !this._weightHit.length) return;
        const rect = this.weightCanvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const hit = this._weightHit.find(c =>
            x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h
        );
        if (!hit) {
            this.hideWeightTooltip();
            return;
        }

        this._hoveredWeight = hit;
        const value = this.nn.W[hit.l][hit.i][hit.j];
        this.weightTooltip.textContent =
            `W${hit.l + 1} · ${hit.i + 1} → ${hit.j + 1} : ${value.toFixed(3)}`;
        this.weightTooltip.classList.add('visible');

        const strip = this.weightTooltip.parentElement;
        const stripRect = strip.getBoundingClientRect();
        const tw = this.weightTooltip.offsetWidth;
        const th = this.weightTooltip.offsetHeight;
        let left = e.clientX - stripRect.left + 12;
        let top = e.clientY - stripRect.top + 12;
        left = Math.max(4, Math.min(left, stripRect.width - tw - 4));
        top = Math.max(4, Math.min(top, stripRect.height - th - 4));
        this.weightTooltip.style.left = `${left}px`;
        this.weightTooltip.style.top = `${top}px`;
    }

    hideWeightTooltip() {
        this._hoveredWeight = null;
        if (this.weightTooltip) this.weightTooltip.classList.remove('visible');
    }

    setDependencies(nn, dataGen) {
        this.nn = nn;
        this.dataGen = dataGen;
    }

    setupTooltip() {
        if (!this.canvas || !this.tooltip) return;

        const handleInteraction = (e) => {
            if (!this.nn || !this.dataGen) return;

            const rect = this.canvas.getBoundingClientRect();
            const cx = e.clientX - rect.left;
            const cy = e.clientY - rect.top;

            let closestEdge = null;
            let closestNode = null;
            let minDistEdge = 25; 
            let minDistNode = 18; 

            // 1. Raycasting Nodes
            for (let node of this._renderedNodes) {
                let d = Math.hypot(node.x - cx, node.y - cy);
                if (d < minDistNode) {
                    minDistNode = d;
                    closestNode = node;
                }
            }

            // 2. Raycasting Edges
            if (!closestNode) {
                for (let edge of this._renderedEdges) {
                    let minX = Math.min(edge.a.x, edge.b.x) - 20;
                    let maxX = Math.max(edge.a.x, edge.b.x) + 20;
                    let minY = Math.min(edge.a.y, edge.b.y) - 20;
                    let maxY = Math.max(edge.a.y, edge.b.y) + 20;

                    if (cx < minX || cx > maxX || cy < minY || cy > maxY) continue;

                    let cpx = (edge.a.x + edge.b.x) / 2;
                    for (let t = 0.1; t < 1; t += 0.1) {
                        let mt = 1 - t;
                        let px = mt*mt*mt*edge.a.x + 3*mt*mt*t*cpx + 3*mt*t*t*cpx + t*t*t*edge.b.x;
                        let py = mt*mt*mt*edge.a.y + 3*mt*mt*t*edge.a.y + 3*mt*t*t*edge.b.y + t*t*t*edge.b.y;
                        
                        let d = Math.hypot(px - cx, py - cy);
                        if (d < minDistEdge) {
                            minDistEdge = d;
                            closestEdge = edge;
                        }
                    }
                }
            }

            let testNormX = this.dataGen.normX(5);
            let A = this.nn.forward(testNormX).A;

            if (closestNode) {
                let activationResult = A[closestNode.l][closestNode.i];
                this.tooltip.innerHTML = `
                    <h4>Neurone <span>H${closestNode.l}-${closestNode.i}</span></h4>
                    <p>Biais : <span class="val">${closestNode.bias.toFixed(4)}</span></p>
                    <hr style="border:0; border-top:1px solid rgba(255,255,255,0.1); margin: 6px 0;">
                    <p>Activation : <code>Swish (SiLU)</code></p>
                    <p>Sortie actuelle (x=5) : <span class="val">${activationResult.toFixed(4)}</span></p>
                `;
                this.tooltip.style.left = (e.clientX - rect.left + 20) + 'px';
                this.tooltip.style.top = (e.clientY - rect.top + 20) + 'px';
                this.tooltip.classList.add('visible');
                this.canvas.style.cursor = 'pointer';
            } else if (closestEdge) {
                let activationResult = A[closestEdge.l + 1][closestEdge.i];
                this.tooltip.innerHTML = `
                    <h4>Synapse <span>${closestEdge.w > 0 ? '(Excitatrice)' : '(Inhibitrice)'}</span></h4>
                    <p>Poids : <span class="val">${closestEdge.w.toFixed(4)}</span></p>
                    <hr style="border:0; border-top:1px solid rgba(255,255,255,0.1); margin: 6px 0;">
                    <p style="color:#7fc7d4">Cible : H${closestEdge.l+1}-${closestEdge.i}</p>
                    <p>Sortie cible (x=5) : <span class="val">${activationResult.toFixed(4)}</span></p>
                `;
                this.tooltip.style.left = (e.clientX - rect.left + 20) + 'px';
                this.tooltip.style.top = (e.clientY - rect.top + 20) + 'px';
                this.tooltip.classList.add('visible');
                this.canvas.style.cursor = 'pointer';
            } else {
                this.tooltip.classList.remove('visible');
                this.canvas.style.cursor = 'default';
            }
        };

        this.canvas.addEventListener('click', handleInteraction);
        this.canvas.addEventListener('mousemove', handleInteraction);
        this.canvas.addEventListener('mouseleave', () => this.tooltip.classList.remove('visible'));
    }

    draw(isTraining, progress = 0) {
        if (!this.nn) return;
        const now = performance.now();
        const rect = this.canvas.getBoundingClientRect();
        const w = Math.round(rect.width) || 500;
        const h = Math.round(rect.height) || 380;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const physicalW = Math.round(w * dpr);
        const physicalH = Math.round(h * dpr);
        if (this.canvas.width !== physicalW || this.canvas.height !== physicalH) {
            this.canvas.width = physicalW;
            this.canvas.height = physicalH;
        }
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        
        this.ctx.globalCompositeOperation = 'source-over';
        this.ctx.clearRect(0, 0, w, h);

        let nL = this.nn.L.length;
        let mx = 55, my = 25;
        // Les libellés sont dérivés de l'architecture réelle : les écrire en
        // dur désynchronisait l'affichage et les tooltips dès que [1,8,6,8,1]
        // changeait.
        let layerLabels = this.nn.L.map((size, l) =>
            l === 0 ? 'In' : l === nL - 1 ? 'Out' : `H${l} (${size})`
        );

        let lx = [];
        for (let l = 0; l < nL; l++) lx.push(mx + l * ((w - 2 * mx) / (nL - 1)));

        let nodes = [];
        for (let l = 0; l < nL; l++) {
            let n = this.nn.L[l], pos = [];
            if (n === 1) {
                pos.push({ x: lx[l], y: h / 2 });
            } else {
                let sp = (h - 2 * my - 20) / (n - 1);
                let startY = my + 10;
                for (let i = 0; i < n; i++) pos.push({ x: lx[l], y: startY + i * sp });
            }
            nodes.push(pos);
        }

        // Balayage visuel pendant l'entraînement : rend la progression lisible.
        if (isTraining) {
            const bandX = mx + Math.min(1, Math.max(0, progress)) * (w - 2 * mx);
            const bandW = Math.max(70, w * 0.14);
            const grad = this.ctx.createLinearGradient(bandX - bandW / 2, 0, bandX + bandW / 2, 0);
            grad.addColorStop(0, 'rgba(111, 195, 212, 0)');
            grad.addColorStop(0.5, 'rgba(111, 195, 212, 0.10)');
            grad.addColorStop(1, 'rgba(111, 195, 212, 0)');
            this.ctx.fillStyle = grad;
            this.ctx.fillRect(bandX - bandW / 2, 0, bandW, h);
            this.ctx.strokeStyle = 'rgba(111, 195, 212, 0.22)';
            this.ctx.lineWidth = 1;
            this.ctx.beginPath();
            this.ctx.moveTo(bandX, 0);
            this.ctx.lineTo(bandX, h);
            this.ctx.stroke();
        }

        this.ctx.globalCompositeOperation = 'lighter';

        this.ctx.fillStyle = 'rgba(255,255,255,0.25)';
        this.ctx.font = '8px monospace';
        this.ctx.textAlign = 'center';
        for (let l = 0; l < nL; l++) this.ctx.fillText(layerLabels[l] || '', lx[l], 12);

        // Reachability analysis
        let reachIn = Array.from({length: nL}, (_, l) => new Array(this.nn.L[l]).fill(false));
        let reachOut = Array.from({length: nL}, (_, l) => new Array(this.nn.L[l]).fill(false));
        
        reachIn[0][0] = true;
        for (let l = 0; l < nL - 1; l++) {
            for (let i = 0; i < this.nn.L[l + 1]; i++) {
                for (let j = 0; j < this.nn.L[l]; j++) {
                    if (this.nn.W[l][i][j] !== 0 && reachIn[l][j]) {
                        reachIn[l+1][i] = true;
                    }
                }
            }
        }

        reachOut[nL-1][0] = true;
        for (let l = nL - 1; l >= 1; l--) {
            for (let j = 0; j < this.nn.L[l - 1]; j++) {
                for (let i = 0; i < this.nn.L[l]; i++) {
                    if (this.nn.W[l-1][i][j] !== 0 && reachOut[l][i]) {
                        reachOut[l-1][j] = true;
                    }
                }
            }
        }
        
        let isNodeAlive = Array.from({length: nL}, (_, l) => new Array(this.nn.L[l]).fill(false));
        for (let l = 0; l < nL; l++) {
            for (let i = 0; i < this.nn.L[l]; i++) {
                isNodeAlive[l][i] = reachIn[l][i] && reachOut[l][i];
            }
        }

        // Échelle par couche : les variations relatives de poids restent visibles.
        const layerMax = [];
        for (let l = 0; l < nL - 1; l++) {
            let maxAbs = 1e-6;
            for (let i = 0; i < this.nn.L[l + 1]; i++) {
                for (let j = 0; j < this.nn.L[l]; j++) {
                    maxAbs = Math.max(maxAbs, Math.abs(this.nn.W[l][i][j]));
                }
            }
            layerMax.push(maxAbs);
        }

        this._renderedEdges = []; 
        for (let l = 0; l < nL - 1; l++) {
            for (let i = 0; i < this.nn.L[l + 1]; i++) {
                let bias = this.nn.B[l][i];
                for (let j = 0; j < this.nn.L[l]; j++) {
                    let wVal = this.nn.W[l][i][j];
                    if (wVal !== 0 && isNodeAlive[l][j] && isNodeAlive[l + 1][i]) {
                        const prevW = this._prevW?.[l]?.[i]?.[j];
                        const delta = prevW == null ? 0 : Math.abs(wVal - prevW);
                        this.drawEdge(nodes[l][j], nodes[l + 1][i], wVal, layerMax[l], delta);
                        this._renderedEdges.push({
                            a: nodes[l][j], b: nodes[l + 1][i], w: wVal, l, i, j, bias
                        });
                    }
                }
            }
        }

        // Vagues régulières : plus lisibles que des particules purement aléatoires.
        const waveInterval = isTraining ? 760 : 2600;
        if (!this._lastWaveAt) this._lastWaveAt = now - waveInterval;
        if (now - this._lastWaveAt >= waveInterval && this._particles.length < 140) {
            this._lastWaveAt = now;
            this._spawnWave(isTraining);
        }

        for (let p = this._particles.length - 1; p >= 0; p--) {
            let pt = this._particles[p];
            pt.t += pt.speed;
            
            if (pt.t >= 1 || this.nn.W[pt.l][pt.i][pt.j] === 0) {
                this._particles.splice(p, 1);
                continue;
            }

            let a = nodes[pt.l][pt.j];
            let b = nodes[pt.l + 1][pt.i];
            let cpx = (a.x + b.x) / 2;
            
            let mt = 1 - pt.t;
            let px = mt*mt*mt*a.x + 3*mt*mt*pt.t*cpx + 3*mt*pt.t*pt.t*cpx + pt.t*pt.t*pt.t*b.x;
            let py = mt*mt*mt*a.y + 3*mt*mt*pt.t*a.y + 3*mt*pt.t*pt.t*b.y + pt.t*pt.t*pt.t*b.y;

            pt.trail.push({x: px, y: py});
            if (pt.trail.length > 8) pt.trail.shift(); 

            if (pt.trail.length > 1) {
                this.ctx.beginPath();
                this.ctx.moveTo(pt.trail[0].x, pt.trail[0].y);
                for(let k = 1; k < pt.trail.length; k++) {
                    this.ctx.lineTo(pt.trail[k].x, pt.trail[k].y);
                }
                this.ctx.strokeStyle = pt.wVal > 0 ? '#7fc7d4' : '#e07a7a';
                this.ctx.lineWidth = 2 + Math.abs(pt.wVal) * 1.2;
                this.ctx.shadowColor = this.ctx.strokeStyle;
                this.ctx.shadowBlur = 0;
                this.ctx.stroke();
                this.ctx.shadowBlur = 0;
            }

            this.ctx.beginPath();
            this.ctx.arc(px, py, 2 + Math.abs(pt.wVal)*1.5, 0, Math.PI * 2);
            this.ctx.fillStyle = '#ffffff'; 
            this.ctx.shadowColor = pt.wVal > 0 ? '#7fc7d4' : '#e07a7a';
            this.ctx.shadowBlur = 0;
            this.ctx.fill();
            this.ctx.shadowBlur = 0;
        }

        this.ctx.globalCompositeOperation = 'source-over';
        this._renderedNodes = []; 

        this.drawNode(nodes[0][0], 'x', null, 16, true);
        this._renderedNodes.push({x: nodes[0][0].x, y: nodes[0][0].y, l: 0, i: 0, bias: 0});

        for (let l = 1; l < nL - 1; l++) {
            for (let i = 0; i < this.nn.L[l]; i++) {
                if (isNodeAlive[l][i]) {
                    let b = this.nn.B[l - 1][i];
                    this.drawNode(nodes[l][i], b.toFixed(1), b, 10, false);
                    this._renderedNodes.push({x: nodes[l][i].x, y: nodes[l][i].y, l, i, bias: b});
                }
            }
        }
        this.drawNode(nodes[nL - 1][0], 'ŷ', null, 16, true);
        this._renderedNodes.push({x: nodes[nL - 1][0].x, y: nodes[nL - 1][0].y, l: nL - 1, i: 0, bias: this.nn.B[nL - 2][0]});

        this._drawWeightHeatmap(now);
    }

    _drawWeightHeatmap(now) {
        if (!this.weightCanvas || !this.weightCtx) return;
        if (now - this._lastHeatmapAt < 90) return;
        this._lastHeatmapAt = now;

        const canvas = this.weightCanvas;
        const ctx = this.weightCtx;
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(1, Math.round(rect.width || 500));
        const h = Math.max(1, Math.round(rect.height || 64));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const physicalW = Math.round(w * dpr);
        const physicalH = Math.round(h * dpr);
        if (canvas.width !== physicalW || canvas.height !== physicalH) {
            canvas.width = physicalW;
            canvas.height = physicalH;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(10, 12, 17, 0.65)';
        ctx.fillRect(0, 0, w, h);

        const nL = this.nn.L.length;
        const groups = nL - 1;
        const gap = 10;
        const labelH = 14;
        this._weightHit = [];
        const groupW = (w - gap * (groups - 1)) / groups;
        const maxAbs = [];

        for (let l = 0; l < groups; l++) {
            let m = 1e-6;
            for (let i = 0; i < this.nn.L[l + 1]; i++) {
                for (let j = 0; j < this.nn.L[l]; j++) {
                    m = Math.max(m, Math.abs(this.nn.W[l][i][j]));
                }
            }
            maxAbs.push(m);
        }

        ctx.font = '7.5px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';

        for (let l = 0; l < groups; l++) {
            const rows = this.nn.L[l + 1];
            const cols = this.nn.L[l];
            const availW = Math.max(4, groupW - 4);
            const availH = Math.max(4, h - labelH - 4);
            const cell = Math.max(1, Math.min(availW / cols, availH / rows));
            const matrixW = cell * cols;
            const matrixH = cell * rows;
            const x0 = l * (groupW + gap) + (groupW - matrixW) / 2;
            const y0 = labelH + (availH - matrixH) / 2;

            ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
            ctx.fillText(`W${l + 1} · ${cols}→${rows}`, x0 + matrixW / 2, 1);

            for (let i = 0; i < rows; i++) {
                for (let j = 0; j < cols; j++) {
                    const val = this.nn.W[l][i][j];
                    const rel = Math.min(1, Math.abs(val) / maxAbs[l]);
                    const prev = this._prevW?.[l]?.[i]?.[j];
                    const change = prev == null ? 0 : Math.min(1, Math.abs(val - prev) * 26);
                    const alpha = Math.min(0.95, 0.10 + rel * 0.72 + change * 0.14);
                    ctx.fillStyle = val === 0
                        ? 'rgba(148, 163, 184, 0.08)'
                        : val > 0
                            ? `rgba(111, 195, 212, ${alpha})`
                            : `rgba(224, 122, 122, ${alpha})`;
                    const cx = x0 + j * cell;
                    const cy = y0 + i * cell;
                    const cw = Math.max(1, cell - 1);
                    const ch = Math.max(1, cell - 1);
                    ctx.fillRect(cx, cy, cw, ch);

                    // Contour lumineux : le poids vient de bouger.
                    if (change > 0.06) {
                        ctx.strokeStyle = `rgba(240, 238, 255, ${Math.min(0.6, change * 0.55)})`;
                        ctx.lineWidth = 1;
                        ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
                    }

                    this._weightHit.push({ x: cx, y: cy, w: cw, h: ch, l, i, j });
                }
            }
        }

        // Met à jour la valeur survolée en direct pendant l'entraînement.
        if (this._hoveredWeight && this.weightTooltip?.classList.contains('visible')) {
            const hit = this._hoveredWeight;
            const value = this.nn.W[hit.l]?.[hit.i]?.[hit.j];
            if (value != null) {
                this.weightTooltip.textContent =
                    `W${hit.l + 1} · ${hit.i + 1} → ${hit.j + 1} : ${value.toFixed(3)}`;
            }
        }

        // Snapshot pour calculer les variations au prochain rafraîchissement.
        this._prevW = this.nn.W.map(layer => layer.map(row => row.slice()));
    }

    _spawnWave(isTraining) {
        if (!this._renderedEdges || this._renderedEdges.length === 0) return;

        const layers = [...new Set(this._renderedEdges.map(e => e.l))];
        if (layers.length === 0) return;
        const layer = layers[this._waveLayer % layers.length];
        this._waveLayer = (this._waveLayer + 1) % layers.length;

        const edges = this._renderedEdges.filter(e => e.l === layer);
        if (edges.length === 0) return;

        const maxParticles = isTraining ? 22 : 12;
        const step = Math.max(1, Math.floor(edges.length / maxParticles));
        for (let k = 0; k < edges.length; k += step) {
            const e = edges[k];
            this._particles.push({
                l: e.l,
                i: e.i,
                j: e.j,
                t: Math.random() * 0.08,
                speed: (isTraining ? 0.010 : 0.006) + Math.random() * 0.006,
                wVal: e.w,
                trail: []
            });
        }
    }

    drawEdge(a, b, weight, maxAbs = 1, delta = 0) {
        const absW = Math.abs(weight);
        const rel = Math.min(1, absW / Math.max(1e-6, maxAbs));
        this.ctx.beginPath();
        this.ctx.moveTo(a.x, a.y);
        const cpx = (a.x + b.x) / 2;
        this.ctx.bezierCurveTo(cpx, a.y, cpx, b.y, b.x, b.y);

        const lineWidth = Math.max(0.45, 0.45 + Math.pow(rel, 0.7) * 3.6);
        const alpha = Math.min(0.78, 0.05 + Math.pow(rel, 0.8) * 0.64 + Math.min(0.16, delta * 14));

        this.ctx.lineWidth = lineWidth;
        this.ctx.strokeStyle = weight > 0
            ? `rgba(127,199,212,${alpha})`
            : `rgba(224,122,122,${alpha})`;
        this.ctx.stroke();

        // Fine impulsion animée sur les connexions dont le poids vient de bouger.
        if (delta > 0.003) {
            this.ctx.save();
            this.ctx.setLineDash([2, 7]);
            this.ctx.lineDashOffset = -(performance.now() / 55) % 9;
            this.ctx.lineWidth = lineWidth + 0.7;
            this.ctx.strokeStyle = `rgba(236, 232, 255, ${Math.min(0.30, delta * 10)})`;
            this.ctx.stroke();
            this.ctx.restore();
        }
    }

    drawNode(pos, label, bias, r, isIO) {
        let color;
        if (isIO) {
            color = label === 'x' ? '#7fc7d4' : '#86c79a';
        } else {
            let t = bias !== null ? Math.min(Math.abs(bias), 2) / 2 : 0;
            color = bias >= 0
                ? `rgba(${Math.round(100 + 27*t)},${Math.round(180 + 19*t)},${Math.round(195 + 17*t)},1)`
                : `rgba(${Math.round(200 + 24*t)},${Math.round(110 + 40*(1-t))},${Math.round(122 + 30*(1-t))},1)`;
        }

        this.ctx.beginPath();
        this.ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
        this.ctx.fillStyle = 'rgba(8,8,15,0.9)';
        this.ctx.fill();
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = isIO ? 2 : 1;
        this.ctx.shadowColor = color;
        this.ctx.shadowBlur = isIO ? 12 : 5;
        this.ctx.stroke();
        this.ctx.shadowBlur = 0;

        this.ctx.fillStyle = isIO ? '#fff' : 'rgba(255,255,255,0.85)';
        this.ctx.font = isIO ? 'bold 11px monospace' : '7.5px monospace';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText(String(label), pos.x, pos.y);
    }
}
