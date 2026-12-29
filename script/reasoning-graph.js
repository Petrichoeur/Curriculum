/* =========================================================================
   MODULE: REASONING GRAPH (GraphRAG interactif — style Engineering Lab)
   - Nœuds en cartes-pilules arrondies avec icône typée et lien ↗
   - Layout radial anti-croisement + résolution collisions AABB + viewBox auto-fit
   - Arêtes courbes Bézier, labels affichés uniquement au focus
   - Carte inspecteur ancrée sous le graphe (zéro masquage sur mobile)
   - Stoppe requestAnimationFrame après convergence (~1.2 s)
   ========================================================================= */

(function () {
    'use strict';

    const TYPE_META = {
        Module:       { color: '#6fc3d4', bg: 'rgba(111,195,212,0.12)', stroke: 'rgba(111,195,212,0.58)', shape: 'rect',    label: 'Module',      openLabel: 'Ouvrir le module →',      openLabelEn: 'Open module →' },
        Simulator:    { color: '#34d399', bg: 'rgba(52,211,153,0.12)',  stroke: 'rgba(52,211,153,0.58)',  shape: 'rect',    label: 'Simulateur',  openLabel: 'Ouvrir le simulateur →',  openLabelEn: 'Open simulator →' },
        Concept:      { color: '#a78bfa', bg: 'rgba(139,124,246,0.14)', stroke: 'rgba(167,139,250,0.65)', shape: 'circle',  label: 'Concept',     openLabel: 'Explorer →',              openLabelEn: 'Explore →' },
        Hardware:     { color: '#fbbf24', bg: 'rgba(251,191,36,0.12)',  stroke: 'rgba(251,191,36,0.58)',  shape: 'diamond', label: 'Hardware',    openLabel: 'Voir le labo →',          openLabelEn: 'Open lab →' },
        Bottleneck:   { color: '#f87171', bg: 'rgba(248,113,113,0.12)', stroke: 'rgba(248,113,113,0.62)', shape: 'diamond', label: 'Goulot',      openLabel: 'Voir le détail →',        openLabelEn: 'See details →' },
        Metric:       { color: '#38bdf8', bg: 'rgba(56,189,248,0.12)',  stroke: 'rgba(56,189,248,0.58)',  shape: 'circle',  label: 'Métrique',    openLabel: 'Voir la métrique →',      openLabelEn: 'See metric →' },
        Optimization: { color: '#e879f9', bg: 'rgba(232,121,249,0.12)', stroke: 'rgba(232,121,249,0.58)', shape: 'circle',  label: 'Optim.',      openLabel: 'Voir la technique →',     openLabelEn: 'See technique →' },
    };

    const ReasoningGraph = {
        _fullGraph: null,
        _rafId: null,
        _lastSubgraph: null,
        _selectedNodeId: null,

        isEnglish: function () {
            return Boolean(window.I18n && window.I18n.lang === 'en');
        },

        nodeLabel: function (n) {
            if (!n) return '';
            if (this.isEnglish() && (n.label_en || n.label)) return n.label_en || n.label;
            return n.label_fr || n.label || n.id;
        },

        shortLabel: function (n, maxLen = 19) {
            const full = this.nodeLabel(n).replace(/^\d+\.\d+\s+/, '');
            return full.length > maxLen ? full.slice(0, maxLen - 1).trimEnd() + '…' : full;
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
            const host = document.getElementById('rg-svg-host');
            const count = document.getElementById('rg-meta-count');
            if (count) count.textContent = this.isEnglish() ? 'Idle' : 'En veille';
            if (!host) return;
            const txt = this.isEnglish()
                ? 'Ask a question to visualize the activated GraphRAG subgraph in real time.'
                : 'Posez une question pour visualiser le sous-graphe GraphRAG activé en temps réel.';
            host.innerHTML = `<div class="rg-empty">${this.esc(txt)}</div>`;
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

            const msTxt = Number.isFinite(retrievalMs) ? ` · ${retrievalMs}ms` : '';
            if (countEl) {
                countEl.textContent = `${nodes.length} ${this.isEnglish() ? 'nodes' : 'nœuds'} · ${edges.length} rel.${msTxt}`;
            }

            this.renderPillGraph(host, nodes, edges);
        },

        renderPillGraph: function (host, rawNodes, rawEdges) {
            if (this._rafId) {
                cancelAnimationFrame(this._rafId);
                this._rafId = null;
            }

            const SVG_NS = 'http://www.w3.org/2000/svg';
            const el = (tag, attrs = {}) => {
                const node = document.createElementNS(SVG_NS, tag);
                for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
                return node;
            };

            // 1. Calculer les dimensions exactes de chaque pilule
            const prepared = rawNodes.map(n => {
                const disp = this.shortLabel(n, n.isSeed ? 21 : 17);
                const hasNav = Boolean(n.navTarget && n.navTarget.tab);
                const w = Math.max(96, Math.min(212, Math.round(disp.length * 6.9 + 38 + (hasNav ? 14 : 0))));
                const h = n.isSeed ? 32 : 28;
                return { ...n, disp, hasNav, w, h, x: 0, y: 0, vx: 0, vy: 0 };
            });

            const byId = new Map(prepared.map(n => [n.id, n]));
            const edges = rawEdges.filter(e => byId.has(e.source) && byId.has(e.target));

            // Adjacence pour ordonner l'anneau externe et réduire les croisements
            const adj = new Map(prepared.map(n => [n.id, new Set()]));
            for (const e of edges) {
                adj.get(e.source).add(e.target);
                adj.get(e.target).add(e.source);
            }

            // 2. Placement initial radial (graines au centre, voisins groupés autour)
            const seeds = prepared.filter(n => n.isSeed);
            const others = prepared.filter(n => !n.isSeed);
            if (seeds.length === 0 && prepared.length > 0) {
                seeds.push(prepared[0]);
                others.splice(0, 1);
            }

            if (seeds.length === 1) {
                seeds[0].x = 0;
                seeds[0].y = 0;
            } else {
                const seedR = Math.max(58, seeds.length * 22);
                seeds.forEach((s, i) => {
                    const a = (i / seeds.length) * Math.PI * 2 - Math.PI / 2;
                    s.x = Math.cos(a) * seedR;
                    s.y = Math.sin(a) * seedR;
                });
            }

            // Trier les non-graines selon l'index de leur graine parente
            others.sort((a, b) => {
                const sa = seeds.findIndex(s => adj.get(s.id).has(a.id));
                const sb = seeds.findIndex(s => adj.get(s.id).has(b.id));
                return (sa < 0 ? 99 : sa) - (sb < 0 ? 99 : sb);
            });

            const outerRx = Math.max(175, others.length * 19);
            const outerRy = Math.max(122, others.length * 13);
            others.forEach((n, i) => {
                const a = (i / Math.max(1, others.length)) * Math.PI * 2 - Math.PI / 2;
                n.x = Math.cos(a) * outerRx;
                n.y = Math.sin(a) * outerRy;
            });

            // 3. Structure DOM : zone SVG + carte inspecteur ancrée sous le graphe
            host.innerHTML = `
                <div class="rg-canvas-wrap">
                    <svg class="rg-svg" xmlns="${SVG_NS}" role="img" aria-label="Reasoning Graph"></svg>
                </div>
                <div class="rg-inspector" id="rg-inspector" role="region" aria-live="polite"></div>
            `;
            const svg = host.querySelector('.rg-svg');
            const inspector = host.querySelector('#rg-inspector');

            const defs = el('defs');
            const dotPattern = el('pattern', { id: 'rg-dotgrid', width: 20, height: 20, patternUnits: 'userSpaceOnUse' });
            dotPattern.appendChild(el('circle', { cx: 1, cy: 1, r: 0.9, fill: 'rgba(148,163,184,0.16)' }));
            defs.appendChild(dotPattern);

            const glow = el('filter', { id: 'rg-glow', x: '-35%', y: '-35%', width: '170%', height: '170%' });
            glow.appendChild(el('feGaussianBlur', { stdDeviation: '3.2', result: 'blur' }));
            const merge = el('feMerge');
            merge.appendChild(el('feMergeNode', { in: 'blur' }));
            merge.appendChild(el('feMergeNode', { in: 'SourceGraphic' }));
            glow.appendChild(merge);
            defs.appendChild(glow);

            const arrow = el('marker', { id: 'rg-arrow', viewBox: '0 0 10 10', refX: 8.5, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto' });
            arrow.appendChild(el('path', { d: 'M 0 1.2 L 9 5 L 0 8.8 z', fill: 'rgba(148,163,184,0.55)' }));
            defs.appendChild(arrow);

            const arrowActive = el('marker', { id: 'rg-arrow-active', viewBox: '0 0 10 10', refX: 8.5, refY: 5, markerWidth: 5.5, markerHeight: 5.5, orient: 'auto' });
            arrowActive.appendChild(el('path', { d: 'M 0 1.2 L 9 5 L 0 8.8 z', fill: '#6fc3d4' }));
            defs.appendChild(arrowActive);

            svg.appendChild(defs);

            const bgRect = el('rect', { fill: 'url(#rg-dotgrid)' });
            svg.appendChild(bgRect);

            const edgesLayer = el('g', { class: 'rg-edges' });
            const nodesLayer = el('g', { class: 'rg-nodes' });
            svg.appendChild(edgesLayer);
            svg.appendChild(nodesLayer);

            // Créer arêtes courbes Bézier (les labels détaillés sont dans l'inspecteur, zéro chevauchement)
            const edgeEls = edges.map(e => {
                const path = el('path', { class: 'rg-edge-path', fill: 'none', 'marker-end': 'url(#rg-arrow)' });
                edgesLayer.appendChild(path);
                return { e, path };
            });

            // Rendu de la carte inspecteur ancrée
            const renderInspector = (node) => {
                if (!inspector || !node) return;
                const meta = TYPE_META[node.type] || TYPE_META.Concept;
                const rels = edges
                    .filter(e => e.source === node.id || e.target === node.id)
                    .slice(0, 4)
                    .map(e => {
                        const isOut = e.source === node.id;
                        const other = byId.get(isOut ? e.target : e.source);
                        if (!other) return '';
                        return `<span class="rg-rel-tag">${isOut ? '→' : '←'} <em>${this.esc(e.type)}</em> ${this.esc(this.shortLabel(other, 16))}</span>`;
                    })
                    .filter(Boolean)
                    .join('');

                const navBtn = node.hasNav
                    ? `<button type="button" class="rg-insp-btn" data-open-id="${this.esc(node.id)}">${this.esc(this.isEnglish() ? meta.openLabelEn : meta.openLabel)}</button>`
                    : '';

                inspector.innerHTML = `
                    <div class="rg-insp-top">
                        <span class="rg-insp-badge" style="color:${meta.color}; border-color:${meta.stroke}; background:${meta.bg}">${this.esc(meta.label)}</span>
                        ${navBtn}
                    </div>
                    <strong class="rg-insp-title">${this.esc(this.nodeLabel(node))}</strong>
                    <p class="rg-insp-desc">${this.esc(this.nodeSummary(node))}</p>
                    ${rels ? `<div class="rg-insp-rels">${rels}</div>` : ''}
                `;
                const btn = inspector.querySelector('.rg-insp-btn');
                if (btn) {
                    btn.addEventListener('click', () => this.navigateToNode(node));
                }
            };

            const applyHighlight = (activeId) => {
                const connected = activeId ? new Set([activeId, ...(adj.get(activeId) || [])]) : null;
                for (const { n, g } of nodeEls) {
                    const isActive = n.id === activeId;
                    const isDim = connected && !connected.has(n.id);
                    g.classList.toggle('is-active', isActive);
                    g.classList.toggle('is-dimmed', Boolean(isDim));
                }
                for (const { e, path } of edgeEls) {
                    const isHit = activeId && (e.source === activeId || e.target === activeId);
                    path.classList.toggle('is-active', Boolean(isHit));
                    path.classList.toggle('is-dimmed', Boolean(activeId && !isHit));
                    path.setAttribute('marker-end', isHit ? 'url(#rg-arrow-active)' : 'url(#rg-arrow)');
                }
            };

            // Créer les pilules de nœuds
            const nodeEls = prepared.map(n => {
                const meta = TYPE_META[n.type] || TYPE_META.Concept;
                const g = el('g', {
                    class: `rg-node-pill ${n.hasNav ? 'clickable' : ''} ${n.isSeed ? 'seed' : ''}`,
                    tabindex: '0',
                    role: 'button',
                    'aria-label': `${this.nodeLabel(n)} (${meta.label})`,
                });

                const rect = el('rect', {
                    class: 'rg-pill-bg',
                    x: -n.w / 2,
                    y: -n.h / 2,
                    width: n.w,
                    height: n.h,
                    rx: n.isSeed ? 10 : 8,
                    fill: n.isSeed ? '#131927' : '#0f1420',
                    stroke: n.isSeed ? meta.color : meta.stroke,
                    'stroke-width': n.isSeed ? 1.8 : 1.15,
                });
                if (n.isSeed) rect.setAttribute('filter', 'url(#rg-glow)');
                g.appendChild(rect);

                // Icône géométrique compacte à gauche
                const ix = -n.w / 2 + 13;
                let icon;
                if (meta.shape === 'rect') {
                    icon = el('rect', { x: ix - 4, y: -4, width: 8, height: 8, rx: 2, fill: meta.color });
                } else if (meta.shape === 'diamond') {
                    icon = el('polygon', { points: `${ix},-5 ${ix + 5},0 ${ix},5 ${ix - 5},0`, fill: meta.color });
                } else {
                    icon = el('circle', { cx: ix, cy: 0, r: 4, fill: meta.color });
                }
                g.appendChild(icon);

                const txt = el('text', {
                    class: 'rg-pill-text',
                    x: ix + 10,
                    y: 3.5,
                    'text-anchor': 'start',
                });
                txt.textContent = n.disp;
                g.appendChild(txt);

                if (n.hasNav) {
                    const ext = el('text', {
                        class: 'rg-pill-nav',
                        x: n.w / 2 - 11,
                        y: 3.2,
                        'text-anchor': 'middle',
                    });
                    ext.textContent = '↗';
                    g.appendChild(ext);
                }

                const focusNode = () => {
                    this._selectedNodeId = n.id;
                    applyHighlight(n.id);
                    renderInspector(n);
                };

                g.addEventListener('mouseenter', focusNode);
                g.addEventListener('focus', focusNode);
                g.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    focusNode();
                });
                g.addEventListener('dblclick', () => {
                    if (n.hasNav) this.navigateToNode(n);
                });
                g.addEventListener('keydown', (ev) => {
                    if (ev.key === 'Enter' || ev.key === ' ') {
                        ev.preventDefault();
                        if (this._selectedNodeId === n.id && n.hasNav) this.navigateToNode(n);
                        else focusNode();
                    }
                });

                nodesLayer.appendChild(g);
                return { n, g };
            });

            // 4. Physique avec résolution de collisions AABB (boîte à boîte) + ressorts
            const stepPhysics = () => {
                // Ressorts doux sur les arêtes
                for (const e of edges) {
                    const a = byId.get(e.source);
                    const b = byId.get(e.target);
                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const dist = Math.hypot(dx, dy) || 1;
                    const ideal = (a.w + b.w) * 0.44 + 66;
                    const f = (dist - ideal) * 0.025;
                    const fx = (dx / dist) * f;
                    const fy = (dy / dist) * f;
                    a.vx += fx * (a.isSeed ? 0.35 : 1);
                    a.vy += fy * (a.isSeed ? 0.35 : 1);
                    b.vx -= fx * (b.isSeed ? 0.35 : 1);
                    b.vy -= fy * (b.isSeed ? 0.35 : 1);
                }

                // Gravité très douce vers l'origine (maintient le graphe compact)
                for (const n of prepared) {
                    const pull = n.isSeed ? 0.035 : 0.012;
                    n.vx -= n.x * pull;
                    n.vy -= n.y * pull;
                    n.vx *= 0.72;
                    n.vy *= 0.72;
                    n.x += n.vx;
                    n.y += n.vy;
                }

                // Résolution stricte des collisions AABB (zéro chevauchement !)
                const padX = 20;
                const padY = 20;
                for (let iter = 0; iter < 3; iter++) {
                    for (let i = 0; i < prepared.length; i++) {
                        for (let j = i + 1; j < prepared.length; j++) {
                            const a = prepared[i];
                            const b = prepared[j];
                            const dx = b.x - a.x;
                            const dy = b.y - a.y;
                            const overlapX = (a.w + b.w) / 2 + padX - Math.abs(dx);
                            const overlapY = (a.h + b.h) / 2 + padY - Math.abs(dy);
                            if (overlapX > 0 && overlapY > 0) {
                                if (overlapX < overlapY) {
                                    const sign = dx >= 0 ? 1 : -1;
                                    const shift = overlapX * 0.5;
                                    a.x -= sign * shift;
                                    b.x += sign * shift;
                                } else {
                                    const sign = dy >= 0 ? 1 : -1;
                                    const shift = overlapY * 0.5;
                                    a.y -= sign * shift;
                                    b.y += sign * shift;
                                }
                            }
                        }
                    }
                }
            };

            const drawAll = () => {
                // Bounding box dynamique -> zéro nœud coupé !
                let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                for (const n of prepared) {
                    minX = Math.min(minX, n.x - n.w / 2);
                    maxX = Math.max(maxX, n.x + n.w / 2);
                    minY = Math.min(minY, n.y - n.h / 2);
                    maxY = Math.max(maxY, n.y + n.h / 2);
                }
                const margin = 26;
                const vx = minX - margin;
                const vy = minY - margin;
                const vw = Math.max(300, maxX - minX + margin * 2);
                const vh = Math.max(220, maxY - minY + margin * 2);
                svg.setAttribute('viewBox', `${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`);
                bgRect.setAttribute('x', vx);
                bgRect.setAttribute('y', vy);
                bgRect.setAttribute('width', vw);
                bgRect.setAttribute('height', vh);

                // Courbes Bézier quadratiques entre centres des pilules
                for (const { e, path } of edgeEls) {
                    const a = byId.get(e.source);
                    const b = byId.get(e.target);
                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const len = Math.hypot(dx, dy) || 1;
                    const curve = Math.min(20, len * 0.1);
                    const nx = -dy / len;
                    const ny = dx / len;
                    const mx = (a.x + b.x) / 2 + nx * curve;
                    const my = (a.y + b.y) / 2 + ny * curve;
                    path.setAttribute('d', `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
                }

                for (const { n, g } of nodeEls) {
                    g.setAttribute('transform', `translate(${n.x.toFixed(1)}, ${n.y.toFixed(1)})`);
                }
            };

            // Pré-sélectionner la graine principale dans l'inspecteur
            const primarySeed = seeds[0] || prepared[0];
            if (primarySeed) {
                this._selectedNodeId = primarySeed.id;
                renderInspector(primarySeed);
            }

            // Pré-stabilisation rapide + animation courte (~1.2 s) puis arrêt rAF
            const reduced = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
            for (let k = 0; k < 55; k++) stepPhysics();
            drawAll();
            applyHighlight(primarySeed ? primarySeed.id : null);

            if (reduced) return;

            const startedAt = performance.now();
            const tick = () => {
                stepPhysics();
                drawAll();
                if (performance.now() - startedAt < 900) {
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
