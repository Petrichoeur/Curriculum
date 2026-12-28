/* Bootstrap léger pour les fiches statiques pré-rendues (cours/*.html). */
(function () {
    'use strict';

    function renderMath() {
        const nodes = document.querySelectorAll('.math-tex');
        if (!nodes.length) return;
        const run = () => {
            if (!window.katex) return false;
            nodes.forEach((el) => {
                const tex = el.getAttribute('data-tex') || el.textContent;
                const isDisplay = el.classList.contains('math-display') || el.tagName === 'DIV';
                try {
                    window.katex.render(tex, el, {
                        displayMode: isDisplay,
                        throwOnError: false
                    });
                } catch (_) {}
            });
            return true;
        };
        if (!run()) {
            let tries = 0;
            const timer = setInterval(() => {
                tries++;
                if (run() || tries > 30) clearInterval(timer);
            }, 100);
        }
    }

    function initInteractive() {
        const courseId = document.body?.dataset?.courseId;
        if (courseId && window.PedagogyInteractive && typeof window.PedagogyInteractive.initForCourse === 'function') {
            window.PedagogyInteractive.initForCourse(courseId);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            renderMath();
            initInteractive();
        });
    } else {
        renderMath();
        initInteractive();
    }
})();
