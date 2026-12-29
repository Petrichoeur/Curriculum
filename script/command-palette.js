/* =========================================================================
   MODULE: COMMAND PALETTE (Ctrl+K / Cmd+K)
   Navigation rapide vers les 7 onglets, 26 cours, projets, PDF et GraphRAG.
   ========================================================================= */

(function () {
    'use strict';

    const STATIC_ITEMS = [
        { group: 'Navigation', label: 'Accueil', hint: 'Bento Grid & Parcours', action: () => { window.location.hash = '#home'; } },
        { group: 'Navigation', label: 'Jumeau Numérique', hint: 'Chat + GraphRAG + Télémétrie', action: () => { window.location.hash = '#digital-twin'; } },
        { group: 'Navigation', label: 'Projets', hint: 'Mirza, Mirza.local, Flop-o-Matic', action: () => { window.location.hash = '#projects'; } },
        { group: 'Navigation', label: 'À propos & Contact', hint: 'Approche, LinkedIn, GitHub', action: () => { window.location.hash = '#about'; } },
        { group: 'Navigation', label: 'Pédagogie (26 cours)', hint: 'Catalogue complet', action: () => { window.location.hash = '#educational'; } },
        { group: 'Labos', label: 'MLP Studio', hint: 'Réseau de neurones from scratch', action: () => { window.location.hash = '#mlp-studio'; } },
        { group: 'Labos', label: 'Hardware Lab (CPU vs GPU)', hint: 'GEMM, Shaders, Divergence Warp', action: () => { window.location.hash = '#hardware-lab'; } },
        { group: 'Labos', label: 'LLM Sizing, Roofline & TCO', hint: 'Calculateur VRAM & Break-even', action: () => { window.location.hash = '#llm-calculator'; } },
        { group: 'Labos', label: 'MoE On Premise', hint: 'Mistral 5 Nano 95B sur 8 Go VRAM', action: () => { window.location.hash = '#moe-on-premise'; } },
        { group: 'Outils', label: 'Field Notes & Benchmarks', hint: '3 dossiers techniques mesurés', action: () => { window.location.href = 'notes/index.html'; } },
        { group: 'Outils', label: 'Explorer le GraphRAG complet', hint: '68 nœuds · 83 relations', action: () => { if (window.ReasoningGraph) window.ReasoningGraph.openExplorer(); } },
        { group: 'Outils', label: 'Ouvrir le Manuel PDF', hint: '8 langues disponibles', action: () => {
            const url = (window.I18n && window.I18n.bookPdfUrl) ? window.I18n.bookPdfUrl() : 'books/iaops-manuel-fr.pdf';
            window.open(url, '_blank', 'noopener,noreferrer');
        }},
    ];

    let allItems = null;
    let activeIdx = 0;

    async function loadItems() {
        if (allItems) return allItems;
        const items = [...STATIC_ITEMS];
        try {
            const url = (window.I18n && window.I18n.educationalUrl) ? window.I18n.educationalUrl() : 'config/educational.json';
            const res = await fetch(url);
            if (res.ok) {
                const courses = await res.json();
                courses.forEach(c => {
                    items.push({
                        group: 'Cours',
                        label: c.title,
                        hint: c.chapterNum || c.id,
                        keywords: `${c.id} ${c.desc || ''}`,
                        action: () => { window.location.hash = `#educational/${encodeURIComponent(c.id)}`; }
                    });
                });
            }
        } catch (_) {}
        allItems = items;
        return allItems;
    }

    function esc(s) {
        return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function ensureModal() {
        let modal = document.getElementById('cmd-palette-modal');
        if (modal) return modal;
        modal = document.createElement('div');
        modal.id = 'cmd-palette-modal';
        modal.className = 'cmd-palette-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-label', 'Palette de commande rapide');
        modal.innerHTML = `
            <div class="cmd-palette-box">
                <div class="cmd-palette-head">
                    <input type="search" id="cmd-palette-input" class="cmd-palette-input" placeholder="Aller vers un cours, un simulateur, un outil..." autocomplete="off">
                    <span class="cmd-palette-kbd">ESC</span>
                </div>
                <div id="cmd-palette-results" class="cmd-palette-results"></div>
            </div>
        `;
        document.body.appendChild(modal);
        modal.addEventListener('click', (e) => {
            if (e.target === modal) close();
        });
        return modal;
    }

    let currentFiltered = [];

    function renderResults(items, query) {
        const host = document.getElementById('cmd-palette-results');
        if (!host) return;
        const q = String(query || '').trim().toLowerCase();
        currentFiltered = items.filter(it => {
            if (!q) return true;
            return `${it.group} ${it.label} ${it.hint} ${it.keywords || ''}`.toLowerCase().includes(q);
        }).slice(0, 14);
        activeIdx = 0;

        if (currentFiltered.length === 0) {
            host.innerHTML = '<div class="cmd-palette-empty">Aucun résultat.</div>';
            return;
        }
        host.innerHTML = currentFiltered.map((it, idx) => `
            <button type="button" class="cmd-palette-item ${idx === 0 ? 'active' : ''}" data-idx="${idx}">
                <span class="cmd-item-group">${esc(it.group)}</span>
                <span class="cmd-item-label">${esc(it.label)}</span>
                <span class="cmd-item-hint">${esc(it.hint)}</span>
            </button>
        `).join('');

        host.querySelectorAll('.cmd-palette-item').forEach(btn => {
            btn.addEventListener('click', () => {
                const it = currentFiltered[Number(btn.dataset.idx)];
                close();
                if (it && it.action) it.action();
            });
        });
    }

    async function open() {
        const modal = ensureModal();
        const input = document.getElementById('cmd-palette-input');
        modal.style.display = 'flex';
        const items = await loadItems();
        if (input) {
            input.value = '';
            renderResults(items, '');
            input.oninput = () => renderResults(items, input.value);
            input.onkeydown = (e) => {
                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    activeIdx = Math.min(currentFiltered.length - 1, activeIdx + 1);
                    highlight();
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    activeIdx = Math.max(0, activeIdx - 1);
                    highlight();
                } else if (e.key === 'Enter' && currentFiltered[activeIdx]) {
                    e.preventDefault();
                    const it = currentFiltered[activeIdx];
                    close();
                    it.action();
                } else if (e.key === 'Escape') {
                    close();
                }
            };
            setTimeout(() => input.focus(), 30);
        }
    }

    function highlight() {
        const els = document.querySelectorAll('#cmd-palette-results .cmd-palette-item');
        els.forEach((el, i) => el.classList.toggle('active', i === activeIdx));
    }

    function close() {
        const modal = document.getElementById('cmd-palette-modal');
        if (modal) modal.style.display = 'none';
    }

    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            const modal = document.getElementById('cmd-palette-modal');
            if (modal && modal.style.display === 'flex') close();
            else open();
        } else if (e.key === 'Escape') {
            close();
        }
    });

    document.addEventListener('DOMContentLoaded', () => {
        const btn = document.getElementById('cmd-palette-trigger');
        if (btn) btn.addEventListener('click', open);

        const hwShare = document.getElementById('hw-share-btn');
        if (hwShare) {
            hwShare.addEventListener('click', () => {
                const url = `${window.location.origin}${window.location.pathname}#hardware-lab`;
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(url).then(() => {
                        const old = hwShare.textContent;
                        hwShare.textContent = 'Lien copié !';
                        setTimeout(() => { hwShare.textContent = old; }, 1600);
                    }).catch(() => {});
                }
            });
        }

        // Marquer le bouton rapide FR/EN actif
        const lang = (window.I18n && window.I18n.lang) ? window.I18n.lang : 'fr';
        document.querySelectorAll('.lang-quick-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.langSwitch === lang);
        });
    });

    window.CommandPalette = { open, close };
})();
