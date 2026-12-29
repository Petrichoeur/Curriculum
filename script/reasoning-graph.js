/* =========================================================================
   MODULE: REASONING GRAPH (GraphRAG interactif en Vanilla JS + SVG natif)
   - Sous-graphe activé animé par layout force-directed (~1.5 s puis stop rAF)
   - Forme/couleur distincte par type de nœud
   - Tooltip au survol / tap + navigation directe sur Module / Simulator
   - Modale explorateur "Voir tout le graphe" avec filtre mot-clé / type
   ========================================================================= */

(function () {
    'use strict';

    const TYPE_META = {
        Module:       { color: '#6fc3d4', bg: 'rgba(111,195,212,0.16)', shape: 'rect',    label: 'Module' },
        Simulator:    { color: '#34d399', bg: 'rgba(52,211,153,0.16)',  shape: 'rect',    label: 'Simulateur' },
        Concept:      { color: '#8b7cf6', bg: 'rgba(139,124,246,0.18)', shape: 'circle',  label: 'Concept' },
        Hardware:     { color: '#fbbf24', bg: 'rgba(251,191,36,0.16)',  shape: 'diamond', label: 'Hardware' },
        Bottleneck:   { color: '#f87171', bg: 'rgba(248,113,113,0.16)', shape: 'diamond', label: 'Goulot' },
        Metric:       { color: '#38bdf8', bg: 'rgba(56,189,248,0.16)',  shape: 'circle',  label: 'Métrique' },
        Optimization: { color: '#c084fc', bg: 'rgba(192,132,252,0.16)', shape: 'circle',  label: 'Optim.' },
    };

    const ReasoningGraph = {
        _fullGraph: null,
        _rafId: null,
        _lastSubgraph: null,
        _activeTooltipEl: null,

        isEnglish: function () {
            return Boolean(window.I18n && window.I18n.lang === 'en');
        },

        nodeLabel: function (n) {
            if (!n) return '';
            if (this.isEnglish() && (n.label_en || n.label)) return n.label_en || n.label;
            return n.label_fr || n.label || n.id;
        },

        nodeSummary: function (n) {
            if (!n) return '';
            if (this.isEnglish() && (n.summary_en || n.summary)) return n.summary_en || n.summary;
            return n.summary_fr || n.summary || '';
        },

        navigateToNode: function (node) {
            const target = node && node.navTarget;
            if (!target || !target.tab) return;
            if (target.tab === 'educational' && target.courseId) {
                window.location.hash = `#educational/${encodeURIComponent(target.courseId)}`;
            } else {
                window.location.hash = `#${target.tab}`;
            }
            this.closeExplorer();
        },

        esc: function (s) {
            return String(s ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        },

        init: function () {
            const exploreBtn = document.getElementById('rg-explore-btn');
            if (exploreBtn && !exploreBtn._bound) {
                exploreBtn._bound = true;
                exploreBtn.addEventListener('click', () => this.openExplorer());
            }
            const toggleBtn = document.getElementById('rg-mobile-toggle');
            const panel = document.getElementById('reasoning-graph-panel');
            if (toggleBtn && panel && !toggleBtn._bound) {
                toggleBtn._bound = true;
                toggleBtn.addEventListener('click', () => {
                    const collapsed = panel.classList.toggle('collapsed');
                    toggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
                });
            }
            this.bindModalClose();
            if (!this._lastSubgraph) {
                this.renderEmptyState();
            }
        },

        renderEmptyState: function () {
            const canvas = document.getElementById('rg-svg-host');
            const count = document.getElementById('rg-meta-count');
            if (count) count.textContent = this.isEnglish() ? 'Idle' : 'En veille';
            if (!canvas) return;
            const txt = this.isEnglish()
                ? 'Ask a question to visualize the activated GraphRAG subgraph in real time.'
                : 'Posez une question pour visualiser le sous-graphe GraphRAG activé en temps réel.';
            canvas.innerHTML = `<div class="rg-empty">${this.esc(txt)}</div>`;
        },

        updateSubgraph: function (graph, retrievalMs) {
            const host = document.getElementById('rg-svg-host');
            const countEl = document.getElementById('rg-meta-count');
            if (!host) return;

            const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
            const edges = Array.isArray(graph?.edges) ? graph.edges : [];
            this._lastSubgraph = { nodes, edges };

            if (nodes.length === 0) {
                if (countEl) countEl.textContent = this.isEnglish() ? '0 nodes' : '0 nœud';
                host.innerHTML = `<div class="rg-empty">${this.isEnglish() ? 'No specific GraphRAG match for this query.' : 'Aucun concept spécifique activé pour cette question.'}</div>`;
                return;
            }

            const msTxt = Number.isFinite(retrievalMs) ? ` · ${retrievalMs} ms` : '';
            if (countEl) {
                countEl.textContent = `${nodes.length} ${this.isEnglish() ? 'nodes' : 'nœuds'} · ${edges.length} rel.${msTxt}`;
            }

            this.renderForceSvg(host, nodes, edges);
        },

        renderForceSvg: function (host, rawNodes, rawEdges) {
            if (this._rafId) {
                cancelAnimationFrame(this._rafId);
                this._rafId = null;
            }

            const W = 440;
            const H = 340;
            const cx = W / 2;
            const cy = H / 2;

            // Cloner les positions initiales en cercle
            const nodes = rawNodes.map((n, idx) => {
                const angle = (idx / Math.max(1, rawNodes.length)) * Math.PI * 2;
                const r = n.isSeed ? 42 : 124;
                return {
                    ...n,
                    x: cx + Math.cos(angle) * r,
                    y: cy + Math.sin(angle) * r,
                    vx: 0,
                    vy: 0,
                };
            });
            const byId = new Map(nodes.map(n => [n.id, n]));
            const edges = rawEdges.filter(e => byId.has(e.source) && byId.has(e.target));

            host.innerHTML = `
                <svg class="rg-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Reasoning Graph">
                    <defs>
                        <marker id="rg-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
                            <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(148,163,184,0.65)"/>
                        </marker>
                    </defs>
                    <g class="rg-edges"></g>
                    <g class="rg-nodes"></g>
                </svg>
                <div class="rg-tooltip" id="rg-tooltip" role="status"></div>
            `;

            const edgesLayer = host.querySelector('.rg-edges');
            const nodesLayer = host.querySelector('.rg-nodes');
            const tooltip = host.querySelector('#rg-tooltip');

            // Création DOM SVG une seule fois
            const edgeEls = edges.map(e => {
                const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
                const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                line.setAttribute('class', 'rg-edge-line');
                line.setAttribute('marker-end', 'url(#rg-arrow)');
                const lbl = document.createElementNS('http://www.w3.org/2000/svg', 'text');
                lbl.setAttribute('class', 'rg-edge-label');
                lbl.textContent = e.type;
                g.appendChild(line);
                g.appendChild(lbl);
                edgesLayer.appendChild(g);
                return { e, line, lbl };
            });

            const nodeEls = nodes.map(n => {
                const meta = TYPE_META[n.type] || TYPE_META.Concept;
                const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
                g.setAttribute('class', `rg-node ${n.navTarget ? 'clickable' : ''} ${n.isSeed ? 'seed' : ''}`);
                g.setAttribute('tabindex', '0');
                g.setAttribute('role', n.navTarget ? 'button' : 'img');
                g.setAttribute('aria-label', `${this.nodeLabel(n)} (${meta.label})`);

                let shapeEl;
                if (meta.shape === 'rect') {
                    shapeEl = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
                    shapeEl.setAttribute('x', -14);
                    shapeEl.setAttribute('y', -10);
                    shapeEl.setAttribute('width', 28);
                    shapeEl.setAttribute('height', 20);
                    shapeEl.setAttribute('rx', 4);
                } else if (meta.shape === 'diamond') {
                    shapeEl = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
                    shapeEl.setAttribute('points', '0,-13 13,0 0,13 -13,0');
                } else {
                    shapeEl = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                    shapeEl.setAttribute('r', n.isSeed ? 12 : 10);
                }
                shapeEl.setAttribute('fill', meta.bg);
                shapeEl.setAttribute('stroke', meta.color);
                shapeEl.setAttribute('stroke-width', n.isSeed ? '2.2' : '1.5');
                g.appendChild(shapeEl);

                const txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
                txt.setAttribute('class', 'rg-node-label');
                txt.setAttribute('y', meta.shape === 'rect' ? 21 : 22);
                txt.setAttribute('text-anchor', 'middle');
                const shortLabel = this.nodeLabel(n);
                txt.textContent = shortLabel.length > 20 ? shortLabel.slice(0, 18) + '…' : shortLabel;
                g.appendChild(txt);

                const showTip = () => {
                    if (!tooltip) return;
                    const navBadge = n.navTarget
                        ? `<span class="rg-tip-nav">${this.isEnglish() ? 'Click to open →' : 'Cliquer pour ouvrir →'}</span>`
                        : '';
                    tooltip.innerHTML = `
                        <div class="rg-tip-head">
                            <span class="rg-tip-type" style="color:${meta.color}">${this.esc(meta.label)}</span>
                            ${navBadge}
                        </div>
                        <strong>${this.esc(this.nodeLabel(n))}</strong>
                        <p>${this.esc(this.nodeSummary(n))}</p>
                    `;
                    tooltip.classList.add('visible');
                };
                const hideTip = () => {
                    if (tooltip) tooltip.classList.remove('visible');
                };

                g.addEventListener('mouseenter', showTip);
                g.addEventListener('focus', showTip);
                g.addEventListener('mouseleave', hideTip);
                g.addEventListener('blur', hideTip);
                g.addEventListener('click', () => {
                    showTip();
                    if (n.navTarget) this.navigateToNode(n);
                });
                g.addEventListener('keydown', (ev) => {
                    if ((ev.key === 'Enter' || ev.key === ' ') && n.navTarget) {
                        ev.preventDefault();
                        this.navigateToNode(n);
                    }
                });

                nodesLayer.appendChild(g);
                return { n, g };
            });

            const drawPositions = () => {
                for (const { e, line, lbl } of edgeEls) {
                    const a = byId.get(e.source);
                    const b = byId.get(e.target);
                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const dist = Math.hypot(dx, dy) || 1;
                    const pad = 16;
                    line.setAttribute('x1', a.x + (dx / dist) * pad);
                    line.setAttribute('y1', a.y + (dy / dist) * pad);
                    line.setAttribute('x2', b.x - (dx / dist) * pad);
                    line.setAttribute('y2', b.y - (dy / dist) * pad);
                    lbl.setAttribute('x', (a.x + b.x) / 2);
                    lbl.setAttribute('y', (a.y + b.y) / 2 - 3);
                }
                for (const { n, g } of nodeEls) {
                    g.setAttribute('transform', `translate(${n.x.toFixed(1)}, ${n.y.toFixed(1)})`);
                }
            };

            const reduced = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
            const stepPhysics = () => {
                // Répulsion entre paires
                for (let i = 0; i < nodes.length; i++) {
                    for (let j = i + 1; j < nodes.length; j++) {
                        const a = nodes[i];
                        const b = nodes[j];
                        let dx = b.x - a.x;
                        let dy = b.y - a.y;
                        let d2 = dx * dx + dy * dy + 0.01;
                        const d = Math.sqrt(d2);
                        const rep = 3200 / d2;
                        const fx = (dx / d) * rep;
                        const fy = (dy / d) * rep;
                        a.vx -= fx; a.vy -= fy;
                        b.vx += fx; b.vy += fy;
                    }
                }
                // Ressorts sur arêtes
                for (const e of edges) {
                    const a = byId.get(e.source);
                    const b = byId.get(e.target);
                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const d = Math.hypot(dx, dy) || 1;
                    const targetLen = 112;
                    const force = (d - targetLen) * 0.045;
                    const fx = (dx / d) * force;
                    const fy = (dy / d) * force;
                    a.vx += fx; a.vy += fy;
                    b.vx -= fx; b.vy -= fy;
                }
                // Gravité douce vers le centre + amortissement
                for (const n of nodes) {
                    n.vx += (cx - n.x) * 0.012;
                    n.vy += (cy - n.y) * 0.012;
                    n.vx *= 0.78;
                    n.vy *= 0.78;
                    n.x = Math.max(40, Math.min(W - 40, n.x + n.vx));
                    n.y = Math.max(30, Math.min(H - 36, n.y + n.vy));
                }
            };

            if (reduced) {
                for (let k = 0; k < 65; k++) stepPhysics();
                drawPositions();
                return;
            }

            // Convergence fluide limitée à ~1.5 seconde (90 frames max puis arrêt rAF)
            const startedAt = performance.now();
            const tick = () => {
                stepPhysics();
                drawPositions();
                if (performance.now() - startedAt < 1500) {
                    this._rafId = requestAnimationFrame(tick);
                } else {
                    this._rafId = null;
                }
            };
            this._rafId = requestAnimationFrame(tick);
        },

        loadFullGraph: async function () {
            if (this._fullGraph) return this._fullGraph;
            const res = await fetch('data/knowledge-graph.json');
            if (!res.ok) throw new Error('HTTP ' + res.status);
            this._fullGraph = await res.json();
            return this._fullGraph;
        },

        bindModalClose: function () {
            const modal = document.getElementById('graph-explorer-modal');
            const closeBtn = document.getElementById('graph-explorer-close');
            if (closeBtn && !closeBtn._bound) {
                closeBtn._bound = true;
                closeBtn.addEventListener('click', () => this.closeExplorer());
            }
            if (modal && !modal._bound) {
                modal._bound = true;
                modal.addEventListener('click', (e) => {
                    if (e.target === modal) this.closeExplorer();
                });
            }
            if (!this._escBound) {
                this._escBound = true;
                document.addEventListener('keydown', (e) => {
                    if (e.key === 'Escape') this.closeExplorer();
                });
            }
        },

        openExplorer: async function () {
            const modal = document.getElementById('graph-explorer-modal');
            const list = document.getElementById('graph-explorer-list');
            const input = document.getElementById('graph-explorer-search');
            const stats = document.getElementById('graph-explorer-stats');
            if (!modal || !list) return;

            modal.style.display = 'flex';
            list.innerHTML = '<div class="rg-empty">Chargement...</div>';

            let graph;
            try {
                graph = await this.loadFullGraph();
            } catch (_) {
                list.innerHTML = '<div class="rg-empty">Erreur de chargement du graphe.</div>';
                return;
            }

            if (stats) {
                stats.textContent = `${graph.nodes.length} ${this.isEnglish() ? 'nodes' : 'nœuds'} · ${graph.edges.length} ${this.isEnglish() ? 'edges' : 'arêtes'}`;
            }

            const degreeMap = new Map(graph.nodes.map(n => [n.id, 0]));
            graph.edges.forEach(e => {
                degreeMap.set(e.source, (degreeMap.get(e.source) || 0) + 1);
                degreeMap.set(e.target, (degreeMap.get(e.target) || 0) + 1);
            });

            const renderFiltered = (query) => {
                const q = String(query || '').trim().toLowerCase();
                const filtered = graph.nodes.filter(n => {
                    if (!q) return true;
                    const blob = `${n.id} ${n.label} ${n.label_en || ''} ${n.type} ${n.summary} ${n.summary_en || ''} ${(n.aliases || []).join(' ')}`.toLowerCase();
                    return blob.includes(q);
                });
                if (filtered.length === 0) {
                    list.innerHTML = `<div class="rg-empty">${this.isEnglish() ? 'No matching nodes.' : 'Aucun nœud correspondant.'}</div>`;
                    return;
                }
                list.innerHTML = filtered.map(n => {
                    const meta = TYPE_META[n.type] || TYPE_META.Concept;
                    const deg = degreeMap.get(n.id) || 0;
                    const navBtn = n.navTarget
                        ? `<button type="button" class="rg-exp-open" data-node-id="${this.esc(n.id)}">${this.isEnglish() ? 'Open →' : 'Ouvrir →'}</button>`
                        : '';
                    return `
                        <article class="rg-exp-card" style="border-left-color:${meta.color}">
                            <div class="rg-exp-top">
                                <span class="rg-tip-type" style="color:${meta.color}">${this.esc(meta.label)}</span>
                                <span class="rg-exp-deg">${deg} rel.</span>
                            </div>
                            <h4>${this.esc(this.nodeLabel(n))}</h4>
                            <p>${this.esc(this.nodeSummary(n))}</p>
                            ${navBtn}
                        </article>`;
                }).join('');

                list.querySelectorAll('.rg-exp-open').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const targetNode = graph.nodes.find(x => x.id === btn.dataset.nodeId);
                        if (targetNode) this.navigateToNode(targetNode);
                    });
                });
            };

            renderFiltered(input ? input.value : '');
            if (input) {
                input.oninput = () => renderFiltered(input.value);
                setTimeout(() => input.focus(), 60);
            }
        },

        closeExplorer: function () {
            const modal = document.getElementById('graph-explorer-modal');
            if (modal) modal.style.display = 'none';
        },
    };

    window.ReasoningGraph = ReasoningGraph;
})();
