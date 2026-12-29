/* =========================================================================
   I18N // Internationalisation du portail IA & MLOps
   -------------------------------------------------------------------------
   Approche sans framework, adaptée à un site statique déployé sur Vercel :
   - Dictionnaires JSON par langue (config/i18n/ui.<lang>.json)
   - Traduction automatique des textes du DOM (statiques et générés par JS)
   - Traduction des attributs (placeholder, title, aria-label, alt...)
   - Traduction des libellés dessinés dans les Canvas (fillText/strokeText)
   - Contenus structurés localisés (data, projects, educational)
   - Sélecteur de langue persistant (localStorage + ?lang=xx)

   Le français est la langue source. Les dictionnaires contiennent des
   correspondances "texte français" -> "texte traduit", ainsi que des motifs
   pour les chaînes dynamiques (ex: "12 tâches" -> "12 tasks").
   ========================================================================= */

(function () {
    'use strict';

    const SUPPORTED = [
        { code: 'fr', label: 'Français', short: 'FR', htmlLang: 'fr', google: 'fr', ogLocale: 'fr_FR', name: 'français' },
        { code: 'en', label: 'English', short: 'EN', htmlLang: 'en', google: 'en', ogLocale: 'en_US', name: 'English' },
        { code: 'es', label: 'Español', short: 'ES', htmlLang: 'es', google: 'es', ogLocale: 'es_ES', name: 'español' },
        { code: 'de', label: 'Deutsch', short: 'DE', htmlLang: 'de', google: 'de', ogLocale: 'de_DE', name: 'Deutsch' },
        { code: 'zh', label: '中文', short: '中文', htmlLang: 'zh', google: 'zh-CN', ogLocale: 'zh_CN', name: '中文（普通话）' },
        { code: 'ja', label: '日本語', short: '日本語', htmlLang: 'ja', google: 'ja', ogLocale: 'ja_JP', name: '日本語' },
        { code: 'it', label: 'Italiano', short: 'IT', htmlLang: 'it', google: 'it', ogLocale: 'it_IT', name: 'italiano' },
        { code: 'pt', label: 'Português', short: 'PT', htmlLang: 'pt', google: 'pt', ogLocale: 'pt_PT', name: 'português' }
    ];

    const STORAGE_KEY = 'iaops.lang';

    // Zones dont le contenu ne doit jamais être traduit automatiquement
    // (code, formules, messages utilisateur / IA, widget Mirza, sélecteur...)
    const SKIP_SELECTOR = [
        'script', 'style', 'noscript', 'pre', 'code', 'kbd', 'samp', 'textarea',
        '.math-tex', '.katex', '.katex-display',
        '#chat-window .user-msg', '#chat-window .bot-msg', '#chat-window .msg-body',
        '#mirza-chat-messages', '#mirza-chat-messages *',
        '[data-no-i18n]', '.no-i18n', '.lang-switcher', '.lang-switcher *'
    ].join(',');

    const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'data-tooltip', 'data-label'];
    const META_SELECTOR = 'meta[name="description"], meta[property^="og:"], meta[name^="twitter:"]';

    const I18n = {
        supported: SUPPORTED,
        lang: 'fr',
        meta: SUPPORTED[0],
        strings: Object.create(null),
        patterns: [],
        _cache: new Map(),
        ready: null,
        _observer: null,
        _appliedOnce: false,

        /* ------------------------------------------------------------------
           Initialisation
           ------------------------------------------------------------------ */
        init: async function () {
            this.lang = this.detectLanguage();
            this.meta = this.getMeta(this.lang);

            // Le français n'a pas besoin de dictionnaire : le site est écrit en FR.
            if (this.lang !== 'fr') {
                try {
                    const res = await fetch(`config/i18n/ui.${this.lang}.json?v=3.2`);
                    if (res.ok) {
                        const dict = await res.json();
                        this.strings = dict.strings || Object.create(null);
                        this.patterns = (dict.patterns || []).map(p => this.compilePattern(p));
                        this._cache.clear();
                    } else {
                        console.warn(`[i18n] Dictionnaire ${this.lang} introuvable (HTTP ${res.status}).`);
                    }
                } catch (err) {
                    console.warn(`[i18n] Impossible de charger le dictionnaire ${this.lang}.`, err);
                }
            }

            this.applyDocumentMeta();
            this.patchCanvas();
            this.apply(document.body);
            this.observe();
            this.wireSelector();
            this._appliedOnce = true;

            document.documentElement.setAttribute('data-i18n-ready', 'true');
            window.dispatchEvent(new CustomEvent('i18n:ready', { detail: { lang: this.lang } }));
        },

        detectLanguage: function () {
            // 1. Paramètre d'URL (?lang=en) prioritaire, utile pour partager un lien.
            try {
                const params = new URLSearchParams(window.location.search);
                const fromUrl = (params.get('lang') || '').toLowerCase().split('-')[0];
                if (this.isSupported(fromUrl)) {
                    try { localStorage.setItem(STORAGE_KEY, fromUrl); } catch (_) {}
                    return fromUrl;
                }
            } catch (_) {}

            // 2. Préférence enregistrée.
            try {
                const stored = (localStorage.getItem(STORAGE_KEY) || '').toLowerCase().split('-')[0];
                if (this.isSupported(stored)) return stored;
            } catch (_) {}

            // 3. Langue du navigateur.
            const candidates = Array.isArray(navigator.languages) && navigator.languages.length
                ? navigator.languages
                : [navigator.language || 'fr'];
            for (const candidate of candidates) {
                const code = String(candidate || '').toLowerCase().split('-')[0];
                if (this.isSupported(code)) return code;
            }
            return 'fr';
        },

        isSupported: function (code) {
            return SUPPORTED.some(l => l.code === code);
        },

        getMeta: function (code) {
            return SUPPORTED.find(l => l.code === code) || SUPPORTED[0];
        },

        /* ------------------------------------------------------------------
           Dictionnaire & motifs
           ------------------------------------------------------------------ */
        compilePattern: function (entry) {
            const fr = String(entry.fr || '');
            const tr = String(entry.tr || '');
            const parts = fr.split(/\{\d+\}/);
            const escaped = parts.map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
            const regex = new RegExp('^' + escaped.join('(.+?)') + '$', 'u');
            return { fr, tr, regex };
        },

        normalize: function (text) {
            return String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
        },

        translateText: function (text) {
            if (text == null || this.lang === 'fr') return text;
            if (typeof text !== 'string') return text;

            const normalized = this.normalize(text);
            if (!normalized) return text;

            if (this._cache.has(normalized)) {
                return this._cache.get(normalized);
            }

            // Correspondance exacte.
            const exact = this.strings[normalized];
            let result = text;
            if (typeof exact === 'string') {
                result = exact;
            } else {
                // Motifs dynamiques (plus longs d'abord pour éviter les collisions).
                for (const pattern of this.patterns) {
                    const match = normalized.match(pattern.regex);
                    if (!match) continue;
                    result = pattern.tr.replace(/\{(\d+)\}/g, (_, idx) => {
                        const value = match[Number(idx) + 1];
                        return value == null ? '' : value;
                    });
                    break;
                }
            }

            if (this._cache.size > 3000) this._cache.clear();
            this._cache.set(normalized, result);
            return result;
        },

        // Alias public, pratique dans les modules JS.
        t: function (text, params) {
            let out = this.translateText(text);
            if (params && typeof params === 'object') {
                out = String(out).replace(/\{(\w+)\}/g, (m, key) =>
                    Object.prototype.hasOwnProperty.call(params, key) ? params[key] : m
                );
            }
            return out;
        },

        /* ------------------------------------------------------------------
           Application au DOM
           ------------------------------------------------------------------ */
        shouldSkip: function (node) {
            let el = node && (node.nodeType === 1 ? node : node.parentElement);
            while (el && el !== document.documentElement) {
                if (el.matches && el.matches(SKIP_SELECTOR)) return true;
                el = el.parentElement;
            }
            return false;
        },

        apply: function (root) {
            if (!root || this.lang === 'fr') return;

            if (root.nodeType === 3) {
                this.applyTextNode(root);
                return;
            }

            if (root.nodeType !== 1 && root.nodeType !== 9) return;
            if (this.shouldSkip(root)) return;

            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
                acceptNode: (node) => {
                    if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
                    if (this.shouldSkip(node)) return NodeFilter.FILTER_REJECT;
                    return NodeFilter.FILTER_ACCEPT;
                }
            });

            const textNodes = [];
            while (walker.nextNode()) textNodes.push(walker.currentNode);
            textNodes.forEach(node => this.applyTextNode(node));

            if (root.nodeType === 1) this.applyAttributes(root);
            if (root.querySelectorAll) {
                root.querySelectorAll('*').forEach(el => this.applyAttributes(el));
            }
        },

        applyTextNode: function (node) {
            if (!node || node.nodeType !== 3 || this.shouldSkip(node)) return;
            const raw = node.nodeValue;
            if (!raw || !raw.trim()) return;

            // Préserve les espaces de début / fin.
            const leading = (raw.match(/^\s*/) || [''])[0];
            const trailing = (raw.match(/\s*$/) || [''])[0];
            const core = this.normalize(raw);
            const translated = this.translateText(core);
            if (translated !== core) {
                node.nodeValue = leading + translated + trailing;
            }
        },

        applyAttributes: function (el) {
            if (!el || el.nodeType !== 1 || this.shouldSkip(el)) return;

            for (const attr of TRANSLATABLE_ATTRS) {
                if (!el.hasAttribute(attr)) continue;
                const value = el.getAttribute(attr);
                const translated = this.translateText(value);
                if (translated !== value) el.setAttribute(attr, translated);
            }

            if (el.tagName === 'INPUT' && el.hasAttribute('value')) {
                const type = (el.getAttribute('type') || '').toLowerCase();
                if (type === 'button' || type === 'submit' || type === 'reset') {
                    const value = el.getAttribute('value');
                    const translated = this.translateText(value);
                    if (translated !== value) el.setAttribute('value', translated);
                }
            }

            if (el.tagName === 'META' && el.hasAttribute('content')) {
                const key = (el.getAttribute('name') || el.getAttribute('property') || '').toLowerCase();
                if (key === 'description' || key.startsWith('og:') || key.startsWith('twitter:')) {
                    const value = el.getAttribute('content');
                    const translated = this.translateText(value);
                    if (translated !== value) el.setAttribute('content', translated);
                }
            }
        },

        applyDocumentMeta: function () {
            document.documentElement.lang = this.meta.htmlLang;
            document.documentElement.dir = 'ltr';

            const title = document.querySelector('title');
            if (title) {
                const translated = this.translateText(title.textContent);
                if (translated && translated !== title.textContent) title.textContent = translated;
            }

            const ogLocale = document.querySelector('meta[property="og:locale"]');
            if (ogLocale) ogLocale.setAttribute('content', this.meta.ogLocale);

            document.querySelectorAll(META_SELECTOR).forEach(meta => {
                const value = meta.getAttribute('content');
                const translated = this.translateText(value);
                if (translated !== value) meta.setAttribute('content', translated);
            });

            // Met à jour les liens canoniques/hreflang si présents.
            const canonical = document.querySelector('link[rel="canonical"]');
            if (canonical) {
                const base = 'https://www.iaops.fr/';
                canonical.setAttribute('href', this.lang === 'fr' ? base : `${base}?lang=${this.lang}`);
            }

            // Met à jour les liens vers le manuel PDF dans la langue active.
            const pdfHref = this.bookPdfUrl();
            document.querySelectorAll('a[data-book-pdf]').forEach(link => {
                link.setAttribute('href', pdfHref);
            });
        },

        observe: function () {
            if (this._observer || !window.MutationObserver) return;

            this._observer = new MutationObserver((mutations) => {
                if (this.lang === 'fr') return;
                for (const mutation of mutations) {
                    if (mutation.type === 'characterData') {
                        this.applyTextNode(mutation.target);
                    } else if (mutation.type === 'attributes') {
                        this.applyAttributes(mutation.target);
                    } else if (mutation.type === 'childList') {
                        mutation.addedNodes.forEach(node => {
                            if (node.nodeType === 1 || node.nodeType === 3) this.apply(node);
                        });
                    }
                }
            });

            this._observer.observe(document.body, {
                childList: true,
                subtree: true,
                characterData: true,
                attributes: true,
                attributeFilter: TRANSLATABLE_ATTRS.concat(['value', 'content'])
            });
        },

        /* ------------------------------------------------------------------
           Canvas : interception des libellés dessinés
           ------------------------------------------------------------------ */
        patchCanvas: function () {
            if (!window.CanvasRenderingContext2D || window.CanvasRenderingContext2D.prototype.__i18nPatched) return;
            const proto = window.CanvasRenderingContext2D.prototype;
            const methods = ['fillText', 'strokeText'];

            methods.forEach(method => {
                const original = proto[method];
                if (typeof original !== 'function') return;
                proto[method] = function (text, ...args) {
                    if (typeof text === 'string' && text.trim()) {
                        text = I18n.translateText(text);
                    }
                    return original.call(this, text, ...args);
                };
            });
            proto.__i18nPatched = true;
        },

        /* ------------------------------------------------------------------
           Sélecteur de langue
           ------------------------------------------------------------------ */
        wireSelector: function () {
            const select = document.getElementById('language-select');
            if (!select) return;
            select.value = this.lang;
            select.addEventListener('change', (e) => {
                const value = e.target.value;
                if (this.isSupported(value) && value !== this.lang) this.setLanguage(value);
            });
        },

        setLanguage: function (code) {
            if (!this.isSupported(code)) return;
            try { localStorage.setItem(STORAGE_KEY, code); } catch (_) {}
            const url = new URL(window.location.href);
            if (code === 'fr') url.searchParams.delete('lang');
            else url.searchParams.set('lang', code);
            // Rechargement volontaire : garantit que tous les modules
            // (canvas, simulations, cours, chat) repartent dans la bonne langue.
            window.location.replace(url.toString());
        },

        /* ------------------------------------------------------------------
           URLs des contenus localisés
           ------------------------------------------------------------------ */
        dataUrl: function () {
            return this.lang === 'fr' ? 'config/data.json' : `config/i18n/data.${this.lang}.json`;
        },

        dataFallbackUrl: 'config/data.json',

        projectsUrl: function () {
            return this.lang === 'fr' ? 'config/projects.json' : `config/i18n/projects.${this.lang}.json`;
        },

        projectsFallbackUrl: 'config/projects.json',

        educationalUrl: function () {
            return this.lang === 'fr' ? 'config/educational.json' : `config/i18n/educational.${this.lang}.json`;
        },

        educationalFallbackUrl: 'config/educational.json',

        bookPdfUrl: function () {
            const code = this.isSupported(this.lang) ? this.lang : 'fr';
            return `books/iaops-manuel-${code}.pdf`;
        },

        fetchJSON: async function (url, fallbackUrl) {
            try {
                const res = await fetch(url);
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return await res.json();
            } catch (err) {
                if (fallbackUrl && fallbackUrl !== url) {
                    const res = await fetch(fallbackUrl);
                    if (!res.ok) throw err;
                    return await res.json();
                }
                throw err;
            }
        }
    };

    window.I18n = I18n;

    // Démarre immédiatement le chargement du dictionnaire. Les modules qui
    // dessinent tôt (Canvas, widgets) peuvent attendre `I18n.ready`.
    if (document.readyState === 'loading') {
        I18n.ready = I18n.init();
    } else {
        I18n.ready = I18n.init();
    }
})();
