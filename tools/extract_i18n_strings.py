#!/usr/bin/env python3
"""
Extrait les chaînes UI françaises du site (HTML + JS) pour construire les
dictionnaires i18n. Ce script est volontairement heuristique : il collecte
large, puis le fichier source est relu/filtré.

Usage: python3 tools/extract_i18n_strings.py
Sortie: tools/i18n_source.json
"""
import html
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP_FILES = {
    'script/i18n.js',
    'script/mlp/core/NeuralNetwork.js',
    'script/mlp/core/DataGenerator.js',
    'script/mlp/viz/NetworkRenderer.js',
    'script/mlp/viz/ChartRenderer.js',
}


class TextExtractor(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.in_skip = 0
        self.parts = []
        self.attrs = []

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style', 'noscript'):
            self.in_skip += 1
        for name, value in attrs:
            if name in ('placeholder', 'title', 'aria-label', 'alt'):
                if value and value.strip():
                    self.attrs.append(value.strip())
            if tag == 'meta' and name == 'content' and value:
                self.attrs.append(value.strip())

    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'noscript') and self.in_skip:
            self.in_skip -= 1

    def handle_data(self, data):
        if self.in_skip:
            return
        if data and data.strip():
            self.parts.append(data)


def strip_js_comments(src: str) -> str:
    """Retire commentaires // et /* */ en préservant les chaînes."""
    out = []
    i = 0
    n = len(src)
    quote = None
    while i < n:
        ch = src[i]
        nxt = src[i + 1] if i + 1 < n else ''
        if quote:
            out.append(ch)
            if ch == '\\':
                if i + 1 < n:
                    out.append(src[i + 1])
                    i += 2
                    continue
            elif ch == quote:
                quote = None
            i += 1
            continue
        if ch in ('"', "'", '`'):
            quote = ch
            out.append(ch)
            i += 1
            continue
        if ch == '/' and nxt == '/':
            while i < n and src[i] != '\n':
                i += 1
            continue
        if ch == '/' and nxt == '*':
            i += 2
            while i + 1 < n and not (src[i] == '*' and src[i + 1] == '/'):
                i += 1
            i += 2
            continue
        out.append(ch)
        i += 1
    return ''.join(out)


def js_string_literals(src: str):
    """Extrait les littéraux chaînes (', ", `) avec leur type."""
    src = strip_js_comments(src)
    i = 0
    n = len(src)
    while i < n:
        ch = src[i]
        if ch not in ('"', "'", '`'):
            i += 1
            continue
        quote = ch
        i += 1
        buf = []
        while i < n:
            c = src[i]
            if c == '\\' and i + 1 < n:
                buf.append(c)
                buf.append(src[i + 1])
                i += 2
                continue
            if c == quote:
                i += 1
                break
            buf.append(c)
            i += 1
        yield quote, ''.join(buf)


def unescape_js(s: str) -> str:
    try:
        # Les séquences JS les plus courantes.
        return (s.replace('\\n', '\n')
                 .replace('\\t', '\t')
                 .replace('\\r', '\r')
                 .replace('\\"', '"')
                 .replace("\\'", "'")
                 .replace('\\`', '`')
                 .replace('\\\\', '\\'))
    except Exception:
        return s


CSS_MARKERS = (
    'px ', 'px,', 'px;', 'monospace', 'sans-serif', 'serif', 'rgba(', 'rgb(',
    'var(--', 'linear-gradient', 'radial-gradient', 'cubic-bezier', '@media',
    'display:', 'margin', 'padding', 'font-', 'border-', 'border:', 'background',
    'color:', 'width:', 'height:', 'opacity', 'grid-', 'flex-', 'position:',
    'z-index', 'box-shadow', 'text-align', 'letter-spacing', 'transform',
    'transition', 'cursor:', 'overflow', 'inset', 'url(',
)
CODE_MARKERS = (
    '=>', 'function', 'return ', 'const ', 'let ', 'var ', 'document.',
    'window.', 'this.', 'querySelector', 'addEventListener', 'getElementById',
    'innerHTML', 'textContent', 'className', 'dataset', 'localStorage',
    'JSON.', 'Math.', 'fetch(', 'new ', 'Error(', 'console.', 'ctx.',
    'requestAnimationFrame', 'setTimeout', 'setInterval', 'clearInterval',
    'clearTimeout', 'if (', 'else', 'for (', 'while (', 'switch', 'case ',
    'typeof', 'instanceof', 'undefined', 'null', 'NaN', 'Infinity', '=>',
    'document', 'window', 'prototype', 'constructor', 'return', 'break',
    'continue', 'throw ', 'catch', 'try {', 'async ', 'await ',
)
EXACT_SKIP = {
    'none', 'block', 'flex', 'grid', 'absolute', 'relative', 'fixed', 'sticky',
    'auto', 'hidden', 'visible', 'pointer', 'default', 'inherit', 'initial',
    'transparent', 'bold', 'italic', 'normal', 'center', 'left', 'right',
    'top', 'bottom', 'button', 'submit', 'click', 'input', 'change', 'keydown',
    'mousemove', 'mouseleave', 'resize', 'scroll', 'wheel', 'touchstart',
    'touchmove', 'touchend', 'hashchange', 'popstate', 'visibilitychange',
    'DOMContentLoaded', 'load', 'GET', 'POST', 'PUT', 'DELETE', 'utf-8',
    'application/json', 'text/event-stream', 'content-type', 'no-cache',
    'keep-alive', 'text', 'html', 'body', 'head', 'div', 'span', 'canvas',
    'image', 'video', 'audio', 'true', 'false', 'user', 'assistant', 'system',
    'message', 'messages', 'error', 'model', 'choices', 'delta', 'content',
    'role', 'id', 'url', 'title', 'description', 'tags', 'slides', 'colabLink',
    'projects', 'data', 'config', 'script', 'style', 'width', 'height',
    'workspace', 'start', 'end', 'value', 'name', 'type', 'target', 'current',
    'previous', 'next', 'first', 'last', 'index', 'length', 'size', 'count',
    'min', 'max', 'step', 'number', 'string', 'object', 'array', 'json',
    'user-msg', 'bot-msg', 'system-msg', 'active', 'small', 'secondary',
    'success', 'warning', 'critical', 'defense', 'danger', 'info', 'primary',
    'GPU', 'CPU', 'RAM', 'VRAM', 'ALU', 'SIMT', 'SMs', 'SM', 'PCIe', 'HBM3',
    'DDR5', 'SRAM', 'L1', 'L2', 'L3', 'WARP', 'HITL', 'LLM', 'LLMs', 'RAG',
    'MCP', 'MLOps', 'AIOps', 'API', 'APIs', 'URL', 'URLs', 'HTML', 'CSS',
    'JavaScript', 'Python', 'Rust', 'Go', 'C', 'C++', 'Numpy', 'Jupyter',
}


def js_candidate(s: str) -> bool:
    if not s or len(s) < 2 or len(s) > 6000:
        return False
    if s in EXACT_SKIP:
        return False
    if not re.search(r'[A-Za-zÀ-ÿ\u4e00-\u9fff]', s):
        return False
    low = s.lower()
    if low.startswith(('http://', 'https://', 'www.', 'data:', 'mailto:')):
        return False
    if re.match(r'^[\w./-]+\.(js|css|json|png|jpe?g|svg|mp4|webm|woff2?|ttf)$', s, re.I):
        return False
    if re.match(r'^[\w-]+$', s) and not re.search(r'[A-ZÀ-Ý]', s) and ' ' not in s:
        # identifiants / classes / clés techniques en minuscules
        return False
    if s.startswith(('/', '#', '.', '[')) and ' ' not in s:
        return False
    if any(m in s for m in CSS_MARKERS):
        return False
    if any(m in s for m in CODE_MARKERS):
        return False
    if s.startswith('<') or '</' in s or '/>' in s:
        return False
    if re.match(r'^[a-z]+[A-Z][A-Za-z0-9]*$', s):
        return False
    if re.match(r'^[a-z]+(_[a-z]+)+$', s):
        return False
    if re.match(r'^\d+(\.\d+)?$', s):
        return False
    if '://' in s:
        return False
    if s.count('{') and s.count('}') and '${' not in s:
        return False
    if len(s) > 120 and not re.search(r'[.!?»]', s):
        return False
    return True


def collect_html(path: Path):
    parser = TextExtractor()
    parser.feed(path.read_text(encoding='utf-8'))
    parts = [p.strip() for p in parser.parts if p.strip()]
    attrs = [a.strip() for a in parser.attrs if a.strip()]
    return parts, attrs


def main():
    strings = set()
    patterns = {}

    html_parts, html_attrs = collect_html(ROOT / 'index.html')
    for s in html_parts + html_attrs:
        s = html.unescape(s).replace('\xa0', ' ')
        s = re.sub(r'\s+', ' ', s).strip()
        if s and re.search(r'[A-Za-zÀ-ÿ]', s):
            strings.add(s)

    for path in sorted((ROOT / 'script').rglob('*.js')):
        rel = path.relative_to(ROOT).as_posix()
        if rel in SKIP_FILES:
            continue
        src = path.read_text(encoding='utf-8')
        for quote, raw in js_string_literals(src):
            s = unescape_js(raw)
            s = html.unescape(s)
            s = s.replace('\xa0', ' ')
            s = re.sub(r'[ \t]+', ' ', s).strip()
            if not js_candidate(s):
                continue
            if quote == '`' and '${' in s:
                # Motif dynamique : ${...} -> {0}, {1}, ...
                idx = 0
                pattern = re.sub(r'\$\{[^}]*\}', lambda m: '{' + str(idx) + '}', s)
                # évite les motifs trop génériques
                literals = re.sub(r'\{\d+\}', '', pattern).strip()
                if len(re.sub(r'[^A-Za-zÀ-ÿ]', '', literals)) < 3:
                    continue
                patterns.setdefault(pattern, 0)
                patterns[pattern] += 1
            else:
                strings.add(s)

    # Ajouts manuels incontournables (titres, méta, unités dynamiques).
    manual = [
        'Florian Bobo - IA & MLOps | Jumeau Numérique, Labo Hardware & Pédagogie',
        'Portail interactif IA & MLOps de Florian Bobo : Jumeau Numérique, simulateurs MLP Studio et CPU vs GPU, projets open source et 25 cours de vulgarisation IA.',
        'Portail interactif IA & MLOps : Jumeau Numérique en temps réel, simulateurs CPU vs GPU et MLP Studio, projets open source et 25 modules de vulgarisation technique.',
        'Aperçu du portail IA & MLOps de Florian Bobo (iaops.fr)',
        'LANG', 'Language / Langue', 'FR · Français', 'EN · English', 'ES · Español',
        'DE · Deutsch', '中文', '日本語', 'IT · Italiano', 'PT · Português',
        'Chargement...', 'Coming soon...', 'TOUS',
        'Accueil', 'Jumeau Numérique', 'Projets', 'Pédagogie', 'MLP Studio', 'CPU vs GPU',
        'God Tier', 'Expert / Data', 'Notions & Hobbies', 'Intérêts / Passions',
        'Mes Projets', 'MODÈLE :', 'Envoyer', 'Parlez avec mon IA...',
        'Expert IA & MLOps', 'FLORIAN BOBO',
        "Passionné par la convergence entre l'ingénierie logicielle et les mathématiques, je bidouille des systèmes intelligents robustes et scalables.",
        '// Pour en savoir plus, initiez le protocole :',
        'ACCEDER AU JUMEAU NUMÉRIQUE_', 'ACCEDER AUX ENSEIGNEMENTS_',
        'Réseau de neurones profond écrit from scratch (3 couches cachées · 22 neurones · Swish/SiLU · Adam + L1 + élagage) — approximation de fonctions en temps réel.',
        'From Scratch', 'Générateur de Fonction (4 termes)', 'Générer (50 train + 25 val)',
        'Hyperparamètres', 'Epochs', 'Learning Rate', 'ENTRAÎNER LE RÉSEAU_',
        'Validation (25 pts)', 'NMAE', 'R²', 'Max Error', 'Topologie du Réseau',
        'Approximation de Fonction', 'Train', 'Val', 'NN',
        'Hardware Lab', 'Latence séquentielle (CPU) vs Parallélisme massif SIMT (GPU).',
        'CPU (Sprinter)', 'GPU (Armée)', 'Goulot PCIe 5.0 (32 Go/s)',
        '4 cœurs @ 4.5 GHz · Accès direct RAM 80 Go/s',
        '256 cœurs @ 1.8 GHz · VRAM interne 3000 Go/s',
        'Tout calcul GPU exige de copier d\'abord les données de la RAM vers la VRAM',
        'Charge de calcul', 'Matrices IA (GEMM)', 'Pixels 2D (Shaders)', 'Logique if / else',
        'Atout GPU', 'Atout CPU', 'Vainqueur : GPU (Parallélisme massif SIMT)',
        'Vainqueur : GPU (Indépendance spatiale)', 'Vainqueur : CPU (Latence & Spéculation)',
        '~8x à 10x plus rapide', '~6x à 8x plus rapide', '~3x à 4x plus rapide',
        'Pourquoi ?', 'Architecture :', 'Tâches :', 'Vitesse :', 'LANCER', 'RESET',
        'RELANCER', 'REPRENDRE', 'PAUSE', 'Télémétrie', 'CPU (4 cœurs)', 'GPU (256 cœurs)',
        'Prêt à lancer.', 'Architecture & Flux', 'Comparatif', 'CPU', 'GPU',
        '● CPU (Séquentiel)', '● GPU (Parallèle)',
        'Calcul en cours...', 'Prêt à lancer la simulation.',
        'CPU TERMINE 1ER !', 'GPU TERMINE 1ER !',
        'VAINQUEUR : GPU', 'VAINQUEUR : CPU',
        'COURS ACTIF', 'CHAPITRES (25)', 'MODULES PAR CHAPITRE', '25 COURS',
        'Afficher ou masquer la liste des chapitres', 'Agrandir le schéma',
        'Cliquer pour agrandir le schéma', 'Fermer la vue (Échap)',
        'SCHÉMA PÉDAGOGIQUE DÉTAILLÉ', 'Slide Fullscreen', 'Schéma agrandi',
        'ENVIRONNEMENT PYTHON DÉTECTÉ', 'Exécuter la simulation interactive.',
        'INITIALISER NOTEBOOK_', 'DATA_VISUALIZATION:', 'SCAN:',
        'Mirza connecte. Posez votre question par ecrit, je vous reponds de maniere concise.',
        'Ouvrir le copilote Mirza', 'Réduire', 'Fermer le chat', 'Envoyer',
        'Posez votre question par ecrit...', 'COPILOTE IA', 'MIRZA // CHATBOT',
        'STANDBY // PRET', 'REFLEXION EN COURS...', 'MIRZA // SYSTEM',
        'UTILISATEUR', 'MIRZA // NEMOTRON ULTRA', 'MIRZA // TRAITEMENT',
        'ACQUISITION NEURONALE', 'Transmission sans contenu.',
        'Erreur de communication :', 'Erreur serveur HTTP',
        'Récupération des données bio-numériques...',
        'Initialisation du jumeau numérique...', 'Connexion neurale à Florian...',
        'Reverse-proxy sur Bio-FireWall interne...',
        'Difficulté à récupérer donnée Génétique...', 'Synchronisation des souvenirs...',
        'Déchiffrement de la syntaxe mnémotechnique...', 'Analyse des schémas cognitifs...',
        'Recompilation des fragments de personnalité...',
        'SYSTEM:', 'Connexion au Jumeau Numérique établie.', 'Profil chargé :',
        'Statut :', 'En ligne et prêt à discuter.',
        '(Posez-moi une question sur mon parcours, mes compétences ou mes projets...)',
        'FLORIAN (AI)', 'Modèle utilisé pour cette réponse',
        'Erreur critique du système Bio-Numérique.', 'ERREUR SYSTEME :',
        'Données corrompues (Réponse vide).', 'Échec de connexion au réseau neural.',
        'Configuration indisponible.', 'Localisation :', 'Âge :', 'ans',
        'Impossible de charger les projets', 'Erreur de chargement des projets.',
        'DÉCOUVRIR_', 'VOIR LA DÉMO_', 'Votre navigateur ne supporte pas la lecture de vidéos.',
        'Impossible de charger les cours', 'Erreur de chargement des cours.',
        'ENTRAÎNEMENT EN COURS...',
        'Projets', 'Pédagogie', 'MLP Studio', 'Projets open source',
    ]
    for s in manual:
        strings.add(s)

    out = {
        'strings': sorted(strings, key=lambda x: (len(x), x)),
        'patterns': sorted(patterns.keys(), key=lambda x: (len(x), x)),
    }
    dest = ROOT / 'tools' / 'i18n_source.json'
    dest.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'{len(out["strings"])} chaînes, {len(out["patterns"])} motifs -> {dest}')
    print('\n--- Échantillon (200) ---')
    for s in out['strings'][:200]:
        print(repr(s))


if __name__ == '__main__':
    main()
