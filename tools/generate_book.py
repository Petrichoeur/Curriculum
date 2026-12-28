#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Générateur multilingue du Manuel de Référence IA & IAOps (8 langues).
Produit un HTML typographié pour l'impression A4, puis le compile en PDF
vectoriel via Chrome/Chromium headless.

Usage :
    python3 tools/generate_book.py                          # génère les 8 langues
    python3 tools/generate_book.py --langs fr,en            # sous-ensemble
    python3 tools/generate_book.py --langs fr --html-only   # debug HTML uniquement
"""

import argparse
import html as html_mod
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
BOOK_I18N_FILE = REPO_ROOT / "tools" / "book_i18n.json"
OUTPUT_DIR = REPO_ROOT / "books"
KATEX_DIR = REPO_ROOT / "tools" / "katex"
KATEX_CDN_FONTS = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/"

ALL_LANGS = ["fr", "en", "es", "de", "zh", "ja", "it", "pt"]


def find_chrome() -> str:
    candidates = [
        "google-chrome",
        "google-chrome-stable",
        "chromium",
        "chromium-browser",
    ]
    for name in candidates:
        path = shutil.which(name)
        if path:
            return path
    mac_path = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    if os.path.exists(mac_path):
        return mac_path
    raise RuntimeError("Chrome/Chromium headless introuvable sur cette machine.")


# ---------------------------------------------------------------------------
# 3 schémas vectoriels inédits pour les cours sans <svg> (proba, normale, weibull)
# ---------------------------------------------------------------------------
EXTRA_SVGS = {
    "proba_fondamentales": """
<svg viewBox="0 0 640 210" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Convergence du Théorème Central Limite">
  <!-- Panneau 1 : N = 1 -->
  <g transform="translate(15, 16)">
    <rect x="0" y="0" width="185" height="150" rx="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2"/>
    <text x="92" y="20" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">N = 1 (Uniforme)</text>
    <line x1="20" y1="126" x2="165" y2="126" stroke="#475569" stroke-width="1.3"/>
    <rect x="38" y="64" width="108" height="62" fill="#bae6fd" stroke="#0284c7" stroke-width="1.6"/>
    <line x1="92" y1="54" x2="92" y2="132" stroke="#dc2626" stroke-width="1.2" stroke-dasharray="3,3"/>
    <text x="38" y="140" text-anchor="middle" font-size="9.5" fill="#64748b">0</text>
    <text x="92" y="140" text-anchor="middle" font-size="9.5" fill="#dc2626" font-weight="700">0.5</text>
    <text x="146" y="140" text-anchor="middle" font-size="9.5" fill="#64748b">1</text>
  </g>
  <!-- Flèche 1 -->
  <path d="M 205 90 L 222 90" stroke="#0284c7" stroke-width="2" fill="none"/>
  <polygon points="222,86 229,90 222,94" fill="#0284c7"/>
  <!-- Panneau 2 : N = 5 -->
  <g transform="translate(230, 16)">
    <rect x="0" y="0" width="185" height="150" rx="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2"/>
    <text x="92" y="20" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">N = 5 (Pré-gaussienne)</text>
    <line x1="20" y1="126" x2="165" y2="126" stroke="#475569" stroke-width="1.3"/>
    <path d="M 32 126 C 55 124, 72 62, 92 56 C 112 62, 129 124, 152 126 Z" fill="#e9d5ff" stroke="#7e22ce" stroke-width="1.8"/>
    <line x1="92" y1="44" x2="92" y2="132" stroke="#dc2626" stroke-width="1.2" stroke-dasharray="3,3"/>
    <text x="38" y="140" text-anchor="middle" font-size="9.5" fill="#64748b">0</text>
    <text x="92" y="140" text-anchor="middle" font-size="9.5" fill="#dc2626" font-weight="700">0.5</text>
    <text x="146" y="140" text-anchor="middle" font-size="9.5" fill="#64748b">1</text>
  </g>
  <!-- Flèche 2 -->
  <path d="M 420 90 L 437 90" stroke="#0284c7" stroke-width="2" fill="none"/>
  <polygon points="437,86 444,90 437,94" fill="#0284c7"/>
  <!-- Panneau 3 : N = 30 -->
  <g transform="translate(445, 16)">
    <rect x="0" y="0" width="180" height="150" rx="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2"/>
    <text x="90" y="20" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">N = 30 (Gaussienne)</text>
    <line x1="18" y1="126" x2="162" y2="126" stroke="#475569" stroke-width="1.3"/>
    <path d="M 28 126 C 62 126, 74 42, 90 36 C 106 42, 118 126, 152 126 Z" fill="#bbf7d0" stroke="#15803d" stroke-width="1.8"/>
    <line x1="90" y1="30" x2="90" y2="132" stroke="#dc2626" stroke-width="1.2" stroke-dasharray="3,3"/>
    <text x="36" y="140" text-anchor="middle" font-size="9.5" fill="#64748b">0</text>
    <text x="90" y="140" text-anchor="middle" font-size="9.5" fill="#dc2626" font-weight="700">μ=0.5</text>
    <text x="144" y="140" text-anchor="middle" font-size="9.5" fill="#64748b">1</text>
  </g>
  <text x="320" y="192" text-anchor="middle" font-size="10.5" fill="#475569" font-style="italic">σ / √N : 0.289 → 0.129 → 0.053</text>
</svg>
""",
    "loi_normale": """
<svg viewBox="0 0 640 225" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Courbe de Gauss 68-95-99.7">
  <rect x="10" y="8" width="620" height="209" rx="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2"/>
  <!-- Zone ±3σ -->
  <path d="M 55 170 L 80 170 C 130 168, 170 156, 200 120 C 235 76, 275 34, 320 34 C 365 34, 405 76, 440 120 C 470 156, 510 168, 560 170 L 585 170 L 585 170 Z" fill="#e0f2fe" stroke="none"/>
  <!-- Zone ±2σ -->
  <path d="M 160 170 L 160 152 C 175 144, 188 134, 200 120 C 235 76, 275 34, 320 34 C 365 34, 405 76, 440 120 C 452 134, 465 144, 480 152 L 480 170 Z" fill="#bae6fd" stroke="none"/>
  <!-- Zone ±1σ -->
  <path d="M 240 170 L 240 76 C 268 48, 294 34, 320 34 C 346 34, 372 48, 400 76 L 400 170 Z" fill="#7dd3fc" stroke="none"/>
  <!-- Courbe principale -->
  <path d="M 55 170 C 110 170, 155 162, 200 120 C 238 76, 276 34, 320 34 C 364 34, 402 76, 440 120 C 485 162, 530 170, 585 170" fill="none" stroke="#0369a1" stroke-width="2.2"/>
  <!-- Axe X et repères -->
  <line x1="40" y1="170" x2="600" y2="170" stroke="#334155" stroke-width="1.4"/>
  <line x1="320" y1="28" x2="320" y2="176" stroke="#dc2626" stroke-width="1.3" stroke-dasharray="4,3"/>
  <line x1="240" y1="76" x2="240" y2="174" stroke="#0369a1" stroke-width="1" stroke-dasharray="2,2"/>
  <line x1="400" y1="76" x2="400" y2="174" stroke="#0369a1" stroke-width="1" stroke-dasharray="2,2"/>
  <line x1="160" y1="150" x2="160" y2="174" stroke="#0369a1" stroke-width="1" stroke-dasharray="2,2"/>
  <line x1="480" y1="150" x2="480" y2="174" stroke="#0369a1" stroke-width="1" stroke-dasharray="2,2"/>
  <line x1="80" y1="166" x2="80" y2="174" stroke="#0369a1" stroke-width="1"/>
  <line x1="560" y1="166" x2="560" y2="174" stroke="#0369a1" stroke-width="1"/>
  <!-- Pourcentages -->
  <text x="320" y="114" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a">68.27%</text>
  <text x="320" y="130" text-anchor="middle" font-size="9.5" fill="#1e293b">±1σ</text>
  <text x="200" y="156" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0369a1">13.6%</text>
  <text x="440" y="156" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0369a1">13.6%</text>
  <text x="120" y="162" text-anchor="middle" font-size="8.8" fill="#0369a1">2.1%</text>
  <text x="520" y="162" text-anchor="middle" font-size="8.8" fill="#0369a1">2.1%</text>
  <!-- Labels axe -->
  <text x="80" y="188" text-anchor="middle" font-size="10" fill="#475569">μ−3σ</text>
  <text x="160" y="188" text-anchor="middle" font-size="10" fill="#475569">μ−2σ</text>
  <text x="240" y="188" text-anchor="middle" font-size="10" fill="#475569">μ−1σ</text>
  <text x="320" y="188" text-anchor="middle" font-size="10.5" font-weight="700" fill="#dc2626">μ</text>
  <text x="400" y="188" text-anchor="middle" font-size="10" fill="#475569">μ+1σ</text>
  <text x="480" y="188" text-anchor="middle" font-size="10" fill="#475569">μ+2σ</text>
  <text x="560" y="188" text-anchor="middle" font-size="10" fill="#475569">μ+3σ</text>
  <text x="320" y="207" text-anchor="middle" font-size="10" fill="#475569">95.45% ∈ [μ−2σ, μ+2σ]  ·  99.73% ∈ [μ−3σ, μ+3σ]</text>
</svg>
""",
    "loi_weibull": """
<svg viewBox="0 0 640 220" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Courbe en baignoire de Weibull">
  <rect x="10" y="8" width="620" height="204" rx="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2"/>
  <!-- Zones colorées -->
  <rect x="64" y="28" width="170" height="148" fill="#fef3c7" opacity="0.55"/>
  <rect x="234" y="28" width="190" height="148" fill="#dcfce7" opacity="0.55"/>
  <rect x="424" y="28" width="176" height="148" fill="#fee2e2" opacity="0.55"/>
  <!-- Axes -->
  <line x1="64" y1="176" x2="604" y2="176" stroke="#334155" stroke-width="1.5"/>
  <line x1="64" y1="176" x2="64" y2="24" stroke="#334155" stroke-width="1.5"/>
  <!-- Séparateurs -->
  <line x1="234" y1="28" x2="234" y2="176" stroke="#94a3b8" stroke-width="1" stroke-dasharray="4,3"/>
  <line x1="424" y1="28" x2="424" y2="176" stroke="#94a3b8" stroke-width="1" stroke-dasharray="4,3"/>
  <!-- Courbe en baignoire -->
  <path d="M 72 42 C 92 108, 140 132, 234 134 L 424 134 C 500 132, 545 102, 588 38" fill="none" stroke="#0f172a" stroke-width="2.6"/>
  <!-- Points repères -->
  <path d="M 72 42 C 110 92, 160 124, 234 134" fill="none" stroke="#d97706" stroke-width="2.4"/>
  <path d="M 234 134 L 424 134" fill="none" stroke="#15803d" stroke-width="2.4"/>
  <path d="M 424 134 C 500 132, 545 102, 588 38" fill="none" stroke="#dc2626" stroke-width="2.4"/>
  <!-- Textes -->
  <text x="149" y="50" text-anchor="middle" font-size="11.5" font-weight="700" fill="#b45309">β &lt; 1</text>
  <text x="149" y="66" text-anchor="middle" font-size="9.5" fill="#78350f">λ(t) ↘</text>
  <text x="329" y="50" text-anchor="middle" font-size="11.5" font-weight="700" fill="#15803d">β = 1</text>
  <text x="329" y="66" text-anchor="middle" font-size="9.5" fill="#14532d">λ(t) = 1/η</text>
  <text x="512" y="50" text-anchor="middle" font-size="11.5" font-weight="700" fill="#dc2626">β &gt; 1</text>
  <text x="512" y="66" text-anchor="middle" font-size="9.5" fill="#7f1d1d">λ(t) ↗</text>
  <!-- Labels axes -->
  <text x="34" y="102" text-anchor="middle" font-size="11" font-weight="600" fill="#334155" transform="rotate(-90 34 102)">λ(t)</text>
  <text x="334" y="198" text-anchor="middle" font-size="11" font-weight="600" fill="#334155">t</text>
</svg>
""",
}


# ---------------------------------------------------------------------------
# Helpers HTML / SVG / LaTeX
# ---------------------------------------------------------------------------
def replace_div_by_class(html: str, class_name: str, replacement: str) -> str:
    """Remplace chaque <div ... class="...class_name..." ...>...</div> en équilibrant les balises div."""
    pattern = re.compile(
        rf'<div\b[^>]*\bclass="[^"]*\b{re.escape(class_name)}\b[^"]*"[^>]*>',
        re.IGNORECASE,
    )
    div_tag_re = re.compile(r'<div\b[^>]*>|</div>', re.IGNORECASE)

    out = []
    pos = 0
    while True:
        m = pattern.search(html, pos)
        if not m:
            out.append(html[pos:])
            break
        out.append(html[pos:m.start()])
        depth = 1
        scan = m.end()
        end_pos = len(html)
        while depth > 0:
            tm = div_tag_re.search(html, scan)
            if not tm:
                end_pos = len(html)
                break
            if tm.group(0).lower().startswith("</div"):
                depth -= 1
            else:
                depth += 1
            scan = tm.end()
            if depth == 0:
                end_pos = scan
                break
        out.append(replacement)
        pos = end_pos
    return "".join(out)


def render_experiment_box(course_id: str, spec: dict) -> str:
    headers_html = "".join(f"<th>{h}</th>" for h in spec["headers"])
    rows_html = []
    for row in spec["rows"]:
        cells = "".join(f"<td>{cell}</td>" for cell in row)
        rows_html.append(f"<tr>{cells}</tr>")
    tbody_html = "\n".join(rows_html)

    svg_block = ""
    if course_id in EXTRA_SVGS:
        cap = spec.get("svg_caption", "")
        svg_block = f"""
    <figure class="edu-figure book-extra-fig">
        {EXTRA_SVGS[course_id].strip()}
        <figcaption>{cap}</figcaption>
    </figure>"""

    return f"""
<div class="book-experiment-box">
    <div class="exp-header">
        <span class="exp-badge">{spec["badge"]}</span>
        <h4>{spec["title"]}</h4>
    </div>
    <p>{spec["intro"]}</p>{svg_block}
    <table class="book-table">
        <thead><tr>{headers_html}</tr></thead>
        <tbody>{tbody_html}</tbody>
    </table>
    <p class="exp-conclusion">{spec["conclusion"]}</p>
</div>
"""


def render_studio_note(studio_note: dict) -> str:
    return f"""
<div class="book-experiment-box book-studio-note">
    <div class="exp-header">
        <span class="exp-badge">{studio_note["badge"]}</span>
        <h4>{studio_note["title"]}</h4>
    </div>
    <p style="margin-bottom:0;">{studio_note["text"]}</p>
</div>
"""


def adapt_svg_for_print(svg_html: str, svg_idx: int) -> str:
    """
    1. Préfixe tous les id="..." et références url(#...) / href="#..." pour éviter
       les collisions entre chapitres (ex. marker id="ah-c" répété 20 fois).
    2. Adapte les couleurs néon vers une palette imprimable contrastée sur fond blanc,
       SAUF si le SVG possède déjà un fond sombre explicite (ex. llm_harness).
    """
    prefix = f"s{svg_idx}_"
    ids = re.findall(r'\bid="([^"]+)"', svg_html)
    # Remplacer du plus long au plus court pour éviter les collisions de préfixes
    for old_id in sorted(set(ids), key=len, reverse=True):
        new_id = prefix + old_id
        svg_html = re.sub(rf'\bid="{re.escape(old_id)}"', f'id="{new_id}"', svg_html)
        svg_html = re.sub(rf'url\(#{re.escape(old_id)}\)', f'url(#{new_id})', svg_html)
        svg_html = re.sub(rf'(xlink:href|href)="#{re.escape(old_id)}"', rf'\1="#{new_id}"', svg_html)

    opening_tag = re.match(r'<svg[^>]*>', svg_html, re.DOTALL)
    is_dark_panel = bool(
        opening_tag and re.search(r'background\s*:\s*#0', opening_tag.group(0), re.I)
    )

    if is_dark_panel:
        # Conserver un panneau sombre propre et net pour les schémas à texte clair intégré
        svg_html = re.sub(r'background\s*:\s*#[0-9a-fA-F]{3,6}', 'background: #0f172a', svg_html)
        return svg_html

    # Conversion des couleurs néon vers encre d'impression haute lisibilité
    replacements = [
        (r'#00f3ff', '#0284c7'),
        (r'#e879f9', '#7e22ce'),
        (r'#00ffaa', '#15803d'),
        (r'#ffaa00', '#b45309'),
        (r'#bbbbbb', '#64748b'),
        (r'#f1f5f9', '#1e293b'),
        (r'fill="rgba\(0,\s*243,\s*255,\s*0\.08\)"', 'fill="#f0f9ff"'),
        (r'fill="rgba\(232,\s*121,\s*249,\s*0\.12\)"', 'fill="#faf5ff"'),
        (r'fill="rgba\(0,\s*255,\s*170,\s*0\.18\)"', 'fill="#f0fdf4"'),
        (r'fill="rgba\(255,\s*170,\s*0,\s*0\.12\)"', 'fill="#fffbeb"'),
        (r'fill="rgba\(255,\s*255,\s*255,\s*0\.05\)"', 'fill="#ffffff"'),
    ]
    for old, new in replacements:
        svg_html = re.sub(old, new, svg_html, flags=re.IGNORECASE)
    return svg_html


def convert_latex_delimiters(html_text: str) -> str:
    """
    Convertit $$...$$ et $...$ en balises <div/span class="math-tex">
    uniquement dans le texte hors balises HTML et hors <svg>/<code>/<pre>/<script>/<style>.
    """
    protected_tag_re = re.compile(
        r'(<svg\b[\s\S]*?</svg>|<script\b[\s\S]*?</script>|<style\b[\s\S]*?</style>|<code\b[\s\S]*?</code>|<pre\b[\s\S]*?</pre>|<[^>]+>)',
        re.IGNORECASE,
    )
    display_re = re.compile(r'\$\$([\s\S]+?)\$\$')
    inline_re = re.compile(r'(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)(?<!\\)\$')

    parts = protected_tag_re.split(html_text)
    for i in range(0, len(parts), 2):
        seg = parts[i]
        if "$" not in seg:
            continue
        seg = display_re.sub(
            lambda m: f'<div class="math-tex math-display" data-tex="{html_mod.escape(m.group(1).strip(), quote=True)}">{html_mod.escape(m.group(1).strip())}</div>',
            seg,
        )
        seg = inline_re.sub(
            lambda m: f'<span class="math-tex" data-tex="{html_mod.escape(m.group(1).strip(), quote=True)}">{html_mod.escape(m.group(1).strip())}</span>',
            seg,
        )
        parts[i] = seg
    return "".join(parts)


def clean_and_format_course_html(
    course_id: str,
    content: str,
    course_titles: dict,
    book_data: dict,
    svg_counter: list,
) -> str:
    # 1. Remplacer les simulateurs interactifs par des encadrés de synthèse propres
    sim_reps = book_data["simulator_replacements"]
    if course_id in sim_reps:
        rep = render_experiment_box(course_id, sim_reps[course_id])
        content = replace_div_by_class(content, "interactive-sim-card", rep)
    else:
        content = replace_div_by_class(content, "interactive-sim-card", "")

    # 2. Remplacer les cartes MLP Studio
    studio_html = render_studio_note(book_data["studio_note"])
    content = replace_div_by_class(content, "studio-card", studio_html)

    # 3. Résoudre les liens internes Educational.loadCourse('id')
    cf_label = book_data["meta"].get("cf_label", "cf.")

    def link_repl(m):
        target_id = m.group(1)
        label = m.group(2)
        target_title = course_titles.get(target_id, target_id)
        return f'<span class="book-ref">{label} <em>({cf_label} {target_title})</em></span>'

    content = re.sub(
        r'<a\b[^>]*onclick="Educational\.loadCourse\(\'([^\']+)\'\)"[^>]*>([\s\S]*?)</a>',
        link_repl,
        content,
    )
    content = re.sub(r'<a\b[^>]*class="[^"]*studio-btn[^"]*"[^>]*>[\s\S]*?</a>', "", content)
    # Nettoyer tout attribut onclick résiduel éventuel
    content = re.sub(r'\s+onclick="[^"]*"', "", content)

    # 4. Adapter tous les SVG pour l'impression et préfixer leurs IDs
    def svg_sub(m):
        svg_counter[0] += 1
        return adapt_svg_for_print(m.group(0), svg_counter[0])

    content = re.sub(r'<svg\b[\s\S]*?</svg>', svg_sub, content, flags=re.IGNORECASE)

    # 5. Convertir les délimiteurs LaTeX $...$ / $$...$$ restants en .math-tex
    content = convert_latex_delimiters(content)

    # 6. Normaliser les tableaux .edu-table pour l'impression
    return content


def font_stack_for_lang(lang: str) -> tuple[str, str]:
    if lang == "zh":
        serif = '"Noto Serif CJK SC", "Noto Serif CJK TC", "Georgia", serif'
        sans = '"Noto Sans CJK SC", "Noto Serif CJK SC", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    elif lang == "ja":
        serif = '"Noto Serif CJK JP", "Georgia", serif'
        sans = '"Noto Sans CJK JP", "Noto Serif CJK JP", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    else:
        serif = '"Charter", "Bitstream Charter", "Liberation Serif", "Georgia", serif'
        sans = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Liberation Sans", Roboto, Helvetica, Arial, sans-serif'
    return serif, sans


def load_katex_assets() -> tuple[str, str]:
    katex_css = (KATEX_DIR / "katex.min.css").read_text(encoding="utf-8")
    katex_css = katex_css.replace("url(fonts/", f"url({KATEX_CDN_FONTS}")
    katex_js = (KATEX_DIR / "katex.min.js").read_text(encoding="utf-8")
    return katex_css, katex_js


def load_courses(lang: str) -> list:
    if lang == "fr":
        path = REPO_ROOT / "config" / "educational.json"
    else:
        path = REPO_ROOT / "config" / "i18n" / f"educational.{lang}.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(data, list):
        return data
    return data.get("courses", [])


def build_full_html(lang: str, courses: list, book_data: dict, katex_css: str, katex_js: str) -> str:
    meta = book_data["meta"]
    preface = book_data["preface"]
    part_intros = book_data["part_intros"]
    epilogue = book_data["epilogue"]
    glossary = book_data["glossary"]
    serif_font, sans_font = font_stack_for_lang(lang)

    # Regroupement par chapitres en respectant l'ordre de educational.json
    chapters = []
    chapter_map = {}
    course_titles = {c["id"]: c["title"] for c in courses}
    for c in courses:
        ch_id = c.get("domainId", "ch1_stats")
        if ch_id not in chapter_map:
            chapter_map[ch_id] = {
                "id": ch_id,
                "num": c.get("chapterNum", "CH"),
                "title": c.get("chapterTitle", ch_id),
                "courses": [],
            }
            chapters.append(chapter_map[ch_id])
        chapter_map[ch_id]["courses"].append(c)

    running_header_escaped = meta["running_header"].replace('"', '\\"')
    cover_title_html = "<br>".join(
        html_mod.escape(line) for line in meta["cover_title"].split("\n")
    )

    css = f"""
        @page {{
            size: A4;
            margin: 22mm 18mm 22mm 18mm;
            @top-left {{
                content: "{running_header_escaped}";
                font-family: {sans_font};
                font-size: 7.5pt;
                letter-spacing: 0.6px;
                color: #94a3b8;
            }}
            @bottom-right {{
                content: counter(page);
                font-family: {sans_font};
                font-size: 8.5pt;
                color: #64748b;
            }}
        }}
        @page:first {{
            margin: 0;
            @top-left {{ content: none; }}
            @bottom-right {{ content: none; }}
        }}

        * {{
            box-sizing: border-box;
        }}
        body {{
            font-family: {serif_font};
            font-size: 10.2pt;
            line-height: 1.62;
            color: #1e293b;
            background: #ffffff;
            margin: 0;
            padding: 0;
            text-rendering: optimizeLegibility;
        }}

        /* --- Couverture pleine page (A4 exact, sans débordement) --- */
        .cover-page {{
            width: 210mm;
            height: 296mm;
            padding: 48mm 24mm 26mm 24mm;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            background: linear-gradient(150deg, #090614 0%, #17112c 55%, #0d0a1a 100%);
            color: #ffffff;
            font-family: {sans_font};
            overflow: hidden;
            break-after: page;
            page-break-after: always;
        }}
        .cover-header-tag {{
            font-size: 10.5pt;
            font-weight: 700;
            letter-spacing: 2.8px;
            color: #38bdf8;
            text-transform: uppercase;
            margin-bottom: 20px;
        }}
        .cover-title {{
            font-size: 32pt;
            line-height: 1.18;
            font-weight: 900;
            letter-spacing: -0.3px;
            color: #ffffff;
            margin: 0 0 22px 0;
            text-align: left;
        }}
        .cover-subtitle {{
            font-size: 14pt;
            line-height: 1.5;
            font-weight: 400;
            color: #cbd5e1;
            margin: 0 0 32px 0;
            max-width: 92%;
            text-align: left;
        }}
        .cover-divider {{
            width: 84px;
            height: 4px;
            background: linear-gradient(90deg, #0ea5e9, #a855f7);
        }}
        .cover-footer {{
            border-top: 1px solid rgba(255, 255, 255, 0.22);
            padding-top: 18px;
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
            gap: 16px;
            font-size: 9.5pt;
            color: #cbd5e1;
        }}
        .cover-mention {{
            line-height: 1.55;
            text-align: left;
        }}
        .cover-mention strong {{
            color: #38bdf8;
            font-size: 10.5pt;
            display: block;
            margin-bottom: 2px;
        }}
        .cover-site {{
            white-space: nowrap;
            font-weight: 600;
            color: #e2e8f0;
        }}

        /* --- Page de préface (zéro page blanche : pas de height: 85vh) --- */
        .editorial-page {{
            padding: 6mm 4mm 4mm 4mm;
            font-family: {sans_font};
            break-after: page;
            page-break-after: always;
        }}
        .editorial-page h2 {{
            border-bottom: 2px solid #0f172a;
            padding-bottom: 8px;
            margin-top: 0;
            font-size: 18pt;
            color: #0f172a;
        }}
        .editorial-box {{
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-left: 4px solid #0284c7;
            padding: 16px 20px;
            border-radius: 0 6px 6px 0;
            margin: 22px 0;
        }}
        .editorial-box h3 {{
            margin: 0 0 8px 0;
            font-size: 11.5pt;
            color: #0f172a;
            text-transform: uppercase;
            letter-spacing: 0.4px;
        }}
        .editorial-box p {{
            margin: 0 0 8px 0;
            font-size: 9.6pt;
            line-height: 1.6;
            color: #334155;
            text-align: left;
        }}
        .editorial-box p:last-child {{
            margin-bottom: 0;
        }}
        .editorial-note {{
            font-size: 9pt;
            color: #475569;
            background: #f0f9ff;
            border: 1px solid #bae6fd;
            border-radius: 6px;
            padding: 10px 14px;
            margin-top: 18px;
            line-height: 1.5;
            text-align: left;
        }}
        .editorial-footer {{
            font-size: 8.5pt;
            color: #64748b;
            border-top: 1px solid #e2e8f0;
            padding-top: 10px;
            margin-top: 26px;
            text-align: left;
        }}

        /* --- Sommaire --- */
        .toc-page {{
            break-after: page;
            page-break-after: always;
            padding-top: 0;
            font-family: {sans_font};
        }}
        .toc-title {{
            font-size: 19pt;
            font-weight: 800;
            color: #0f172a;
            border-bottom: 2px solid #0f172a;
            padding-bottom: 6px;
            margin: 0 0 10px 0;
        }}
        .toc-part-item {{
            margin-top: 9px;
            break-inside: avoid;
            page-break-inside: avoid;
        }}
        .toc-part-num {{
            font-size: 7pt;
            font-weight: 700;
            letter-spacing: 1.4px;
            color: #0369a1;
            text-transform: uppercase;
        }}
        .toc-part-title {{
            font-size: 9.8pt;
            font-weight: 700;
            color: #0f172a;
            margin: 0.5px 0 2.5px 0;
        }}
        .toc-course-list {{
            list-style: none;
            padding-left: 10px;
            margin: 0;
        }}
        .toc-course-item {{
            display: flex;
            justify-content: space-between;
            align-items: baseline;
            gap: 10px;
            font-size: 8.2pt;
            line-height: 1.3;
            color: #334155;
            border-bottom: 1px dotted #cbd5e1;
            padding: 1px 0;
        }}
        .toc-course-item .mod-id {{
            color: #94a3b8;
            font-size: 7.5pt;
            white-space: nowrap;
        }}

        /* --- Intercalaire de Partie (calibré exactement dans la zone A4 utile) --- */
        .part-divider-page {{
            height: 232mm;
            display: flex;
            flex-direction: column;
            justify-content: center;
            padding: 0 16mm;
            background: #f8fafc;
            border-left: 7px solid #0f172a;
            overflow: hidden;
            break-after: page;
            page-break-after: always;
        }}
        .part-num-tag {{
            font-family: {sans_font};
            font-size: 10pt;
            font-weight: 800;
            letter-spacing: 2.5px;
            color: #0284c7;
            text-transform: uppercase;
            margin-bottom: 12px;
        }}
        .part-main-title {{
            font-family: {sans_font};
            font-size: 24pt;
            font-weight: 900;
            line-height: 1.22;
            color: #0f172a;
            margin: 0 0 22px 0;
            text-align: left;
        }}
        .part-intro-text p {{
            font-size: 10.8pt;
            line-height: 1.7;
            color: #334155;
            max-width: 94%;
            text-align: left;
            margin: 0 0 12px 0;
        }}

        /* --- Chapitre / Cours (UN SEUL break-after, jamais double break) --- */
        .chapter-container {{
            break-after: page;
            page-break-after: always;
            padding-top: 2mm;
        }}
        .chapter-container.last-section {{
            break-after: auto;
            page-break-after: auto;
        }}
        .chapter-header {{
            margin-bottom: 20px;
            border-bottom: 2px solid #0f172a;
            padding-bottom: 12px;
            break-after: avoid;
            page-break-after: avoid;
        }}
        .chapter-badge {{
            font-family: {sans_font};
            font-size: 8pt;
            font-weight: 700;
            letter-spacing: 1.4px;
            color: #0284c7;
            text-transform: uppercase;
            display: block;
            margin-bottom: 5px;
        }}
        .chapter-title {{
            font-family: {sans_font};
            font-size: 19pt;
            font-weight: 800;
            line-height: 1.25;
            color: #0f172a;
            margin: 0 0 6px 0;
            text-align: left;
        }}
        .chapter-desc {{
            font-family: {sans_font};
            font-size: 9.8pt;
            line-height: 1.48;
            color: #475569;
            font-style: italic;
            margin: 0;
            text-align: left;
        }}

        /* Corps de texte */
        h2 {{
            font-family: {sans_font};
            font-size: 13.2pt;
            font-weight: 700;
            color: #0f172a;
            margin: 22px 0 10px 0;
            border-bottom: 1px solid #e2e8f0;
            padding-bottom: 4px;
            break-after: avoid;
            page-break-after: avoid;
        }}
        h3 {{
            font-family: {sans_font};
            font-size: 11.2pt;
            font-weight: 600;
            color: #1e293b;
            margin: 16px 0 8px 0;
            break-after: avoid;
            page-break-after: avoid;
        }}
        h4 {{
            break-after: avoid;
            page-break-after: avoid;
        }}
        p {{
            margin: 0 0 10px 0;
            text-align: left;
            orphans: 3;
            widows: 3;
        }}
        ul, ol {{
            margin: 0 0 12px 0;
            padding-left: 20px;
        }}
        li {{
            margin-bottom: 4.5px;
            line-height: 1.55;
        }}
        strong {{
            color: #0f172a;
            font-weight: 700;
        }}
        code {{
            font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
            font-size: 8.8pt;
            background: #f1f5f9;
            padding: 1px 4px;
            border-radius: 3px;
        }}

        /* Formules mathématiques */
        .edu-formula {{
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-left: 3px solid #0284c7;
            padding: 10px 14px;
            margin: 14px 0;
            border-radius: 0 5px 5px 0;
            break-inside: avoid;
            page-break-inside: avoid;
            overflow: visible;
        }}
        .edu-formula .formula-note {{
            font-family: {sans_font};
            font-size: 8.7pt;
            color: #475569;
            margin-top: 6px;
        }}
        .math-tex {{
            font-size: 9.8pt;
            overflow: visible;
        }}
        .math-display {{
            display: block;
            margin: 6px 0;
            text-align: center;
            overflow: visible;
        }}
        .katex-display {{
            margin: 0.3em 0 !important;
            overflow: visible !important;
        }}
        .katex-display > .katex {{
            overflow: visible !important;
        }}
        .glossary-table td {{
            overflow: visible !important;
        }}

        /* Callouts (corrige le bug <strong> en bloc au milieu des phrases) */
        .edu-callout {{
            background: #f8fafc;
            border: 1px solid #cbd5e1;
            border-left: 4px solid #0284c7;
            border-radius: 6px;
            padding: 11px 15px;
            margin: 14px 0;
            font-size: 9.5pt;
            line-height: 1.55;
            break-inside: avoid;
            page-break-inside: avoid;
        }}
        .edu-callout.edu-a {{
            border-left-color: #d97706;
            background: #fffbeb;
        }}
        .edu-callout.edu-g {{
            border-left-color: #16a34a;
            background: #f0fdf4;
        }}
        .edu-callout.edu-c {{
            border-left-color: #0284c7;
            background: #f0f9ff;
        }}
        .edu-callout > strong:first-child {{
            display: block;
            margin-bottom: 4px;
            font-family: {sans_font};
            font-size: 9pt;
            letter-spacing: 0.35px;
            text-transform: uppercase;
            color: #0f172a;
        }}
        .edu-callout p {{
            margin: 0 0 6px 0;
        }}
        .edu-callout p:last-child {{
            margin-bottom: 0;
        }}
        .edu-callout p strong,
        .edu-callout li strong {{
            display: inline !important;
            text-transform: none !important;
            font-size: inherit !important;
            letter-spacing: normal !important;
        }}

        /* Schémas SVG imprimés */
        .edu-figure {{
            background: #ffffff;
            border: 1px solid #cbd5e1;
            border-radius: 6px;
            padding: 12px 12px 9px 12px;
            margin: 16px 0;
            break-inside: avoid;
            page-break-inside: avoid;
            text-align: center;
        }}
        .edu-figure svg {{
            width: 100%;
            max-width: 164mm;
            max-height: 112mm;
            height: auto;
            display: block;
            margin: 0 auto;
        }}
        .edu-figure figcaption {{
            font-family: {sans_font};
            font-size: 8.3pt;
            line-height: 1.4;
            color: #475569;
            font-style: italic;
            margin-top: 8px;
            text-align: center;
        }}
        .edu-figure text {{
            font-family: {sans_font};
        }}
        .edu-figure .ts {{ font-size: 11px; fill: #475569; font-weight: 400; }}
        .edu-figure .tc {{ fill: #0369a1; font-weight: 700; font-size: 13px; }}
        .edu-figure .tp {{ fill: #7e22ce; font-weight: 700; font-size: 13px; }}
        .edu-figure .tg {{ fill: #15803d; font-weight: 700; font-size: 13px; }}
        .edu-figure .ta {{ fill: #b45309; font-weight: 700; font-size: 13px; }}
        .edu-figure .t  {{ fill: #1e293b; font-size: 12.5px; }}
        .edu-figure .b-c {{ fill: #f0f9ff; stroke: #0284c7; stroke-width: 1.4; }}
        .edu-figure .b-p {{ fill: #faf5ff; stroke: #9333ea; stroke-width: 1.4; }}
        .edu-figure .b-g {{ fill: #f0fdf4; stroke: #16a34a; stroke-width: 1.4; }}
        .edu-figure .b-a {{ fill: #fffbeb; stroke: #d97706; stroke-width: 1.4; }}
        .edu-figure .b-w {{ fill: #f8fafc; stroke: #94a3b8; stroke-width: 1.4; }}
        .edu-figure .l-c {{ stroke: #0284c7; stroke-width: 1.8; }}
        .edu-figure .l-p {{ stroke: #9333ea; stroke-width: 1.8; }}
        .edu-figure .l-g {{ stroke: #16a34a; stroke-width: 1.8; }}
        .edu-figure .l-a {{ stroke: #d97706; stroke-width: 1.8; }}
        .edu-figure .l-w {{ stroke: #64748b; stroke-width: 1.6; }}
        .edu-figure .d-c {{ fill: #0284c7; }}
        .edu-figure .d-p {{ fill: #9333ea; }}
        .edu-figure .d-g {{ fill: #16a34a; }}
        .edu-figure .d-a {{ fill: #d97706; }}

        /* Tableaux */
        .edu-table, .book-table {{
            width: 100%;
            border-collapse: collapse;
            margin: 12px 0;
            font-size: 8.6pt;
            line-height: 1.42;
            font-family: {sans_font};
            table-layout: auto;
            overflow-wrap: anywhere;
        }}
        .edu-table thead, .book-table thead {{
            display: table-header-group;
        }}
        .edu-table tr, .book-table tr {{
            break-inside: avoid;
            page-break-inside: avoid;
        }}
        .edu-table th, .book-table th {{
            background: #0f172a;
            color: #ffffff;
            font-weight: 600;
            padding: 6px 8px;
            text-align: left;
            border: 1px solid #0f172a;
        }}
        .edu-table td, .book-table td {{
            padding: 6px 8px;
            border: 1px solid #cbd5e1;
            vertical-align: top;
            color: #334155;
        }}
        .edu-table tbody tr:nth-child(even),
        .book-table tbody tr:nth-child(even) {{
            background: #f8fafc;
        }}

        /* Encadrés de synthèse (remplacent les simulateurs) */
        .book-experiment-box {{
            background: #f8fafc;
            border: 1px solid #0284c7;
            border-radius: 7px;
            padding: 13px 16px;
            margin: 16px 0;
            break-inside: avoid;
            page-break-inside: avoid;
        }}
        .book-studio-note {{
            border-color: #7e22ce;
            background: #faf5ff;
        }}
        .book-studio-note .exp-badge {{
            background: #7e22ce !important;
        }}
        .book-experiment-box .exp-header {{
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 8px;
            margin-bottom: 9px;
            border-bottom: 1px solid #e2e8f0;
            padding-bottom: 6px;
        }}
        .book-experiment-box .exp-badge {{
            font-family: {sans_font};
            background: #0284c7;
            color: #ffffff;
            font-size: 7.2pt;
            font-weight: 700;
            letter-spacing: 0.7px;
            padding: 2.5px 7px;
            border-radius: 3px;
            text-transform: uppercase;
        }}
        .book-experiment-box h4 {{
            margin: 0;
            font-family: {sans_font};
            font-size: 10.2pt;
            color: #0f172a;
        }}
        .book-experiment-box p {{
            font-size: 9pt;
            line-height: 1.5;
            color: #334155;
            margin: 0 0 8px 0;
        }}
        .book-experiment-box .exp-conclusion {{
            background: #ffffff;
            border-left: 3px solid #16a34a;
            padding: 6px 10px;
            margin: 8px 0 0 0;
            font-size: 8.6pt;
            color: #14532d;
        }}
        .book-extra-fig {{
            margin: 10px 0 !important;
            padding: 8px !important;
        }}
        .book-extra-fig svg {{
            max-height: 62mm !important;
        }}

        /* Synthèse de fin de chapitre */
        .chapter-recap {{
            background: #f1f5f9;
            border-top: 2.5px solid #0f172a;
            padding: 11px 15px;
            margin-top: 20px;
            break-inside: avoid;
            page-break-inside: avoid;
            font-family: {sans_font};
        }}
        .chapter-recap h4 {{
            margin: 0 0 6px 0;
            font-size: 9.2pt;
            letter-spacing: 0.4px;
            color: #0f172a;
            text-transform: uppercase;
        }}
        .chapter-recap ul {{
            margin: 0;
            padding-left: 16px;
            font-size: 8.8pt;
            color: #334155;
        }}
        .chapter-recap li {{
            margin-bottom: 3px;
        }}

        .book-ref {{
            color: #0369a1;
            font-weight: 600;
        }}
        .glossary-table td:first-child {{
            font-weight: 700;
            color: #0f172a;
        }}
    """

    html_parts = [
        f"""<!DOCTYPE html>
<html lang="{lang}">
<head>
    <meta charset="UTF-8">
    <title>{html_mod.escape(meta["doc_title"])}</title>
    <style>{katex_css}</style>
    <style>{css}</style>
</head>
<body>
"""
    ]

    # 1. Couverture
    html_parts.append(f"""
    <div class="cover-page">
        <div>
            <div class="cover-header-tag">{html_mod.escape(meta["cover_tag"])}</div>
            <h1 class="cover-title">{cover_title_html}</h1>
            <p class="cover-subtitle">{html_mod.escape(meta["cover_subtitle"])}</p>
            <div class="cover-divider"></div>
        </div>
        <div class="cover-footer">
            <div class="cover-mention">
                <strong>{html_mod.escape(meta["cover_author"])}</strong>
                {html_mod.escape(meta["cover_modules_label"])}
            </div>
            <div class="cover-site">{html_mod.escape(meta["cover_site"])}</div>
        </div>
    </div>
""")

    # 2. Préface publique (aucune mention d'auto-édition)
    structure_lis = "".join(
        f"<li><strong>{html_mod.escape(part_intros[ch['id']]['num'])} :</strong> {html_mod.escape(part_intros[ch['id']]['short'])}</li>"
        for ch in chapters
        if ch["id"] in part_intros
    )
    html_parts.append(f"""
    <div class="editorial-page">
        <h2>{html_mod.escape(preface["title"])}</h2>
        <p>{preface["lead"]}</p>
        <div class="editorial-box">
            <h3>{html_mod.escape(preface["box_title"])}</h3>
            <p>{preface["box_p1"]}</p>
            <p>{preface["box_p2"]}</p>
        </div>
        <h3 style="margin-top:20px;">{html_mod.escape(preface["structure_title"])}</h3>
        <ul style="font-size:9.5pt; color:#334155;">{structure_lis}</ul>
        <div class="editorial-note">{preface["interactive_note"]}</div>
        <div class="editorial-footer">{preface["footer_note"]}</div>
    </div>
""")

    # 3. Sommaire
    html_parts.append(f"""
    <div class="toc-page">
        <h2 class="toc-title">{html_mod.escape(meta["toc_title"])}</h2>
""")
    for ch in chapters:
        ch_meta = part_intros.get(ch["id"], {"num": ch["num"], "title": ch["title"]})
        items_html = "".join(
            f'<li class="toc-course-item"><span class="title">{html_mod.escape(c["title"])}</span><span class="mod-id">{html_mod.escape(meta["module_label"])} {html_mod.escape(c["id"])}</span></li>'
            for c in ch["courses"]
        )
        html_parts.append(f"""
        <div class="toc-part-item">
            <span class="toc-part-num">{html_mod.escape(ch_meta["num"])}</span>
            <div class="toc-part-title">{html_mod.escape(ch_meta["title"])}</div>
            <ul class="toc-course-list">{items_html}</ul>
        </div>
""")
    html_parts.append("    </div>\n")

    # 4. Corps : intercalaires de parties + 26 cours
    svg_counter = [0]
    recap_lis = "".join(f"<li>{item}</li>" for item in meta["recap_items"])
    for ch in chapters:
        ch_id = ch["id"]
        ch_meta = part_intros.get(ch_id, {
            "num": ch["num"],
            "title": ch["title"],
            "intro": [],
        })
        intro_paras = "".join(f"<p>{p}</p>" for p in ch_meta["intro"])
        html_parts.append(f"""
    <div class="part-divider-page">
        <div class="part-num-tag">{html_mod.escape(ch_meta["num"])}</div>
        <h1 class="part-main-title">{html_mod.escape(ch_meta["title"])}</h1>
        <div class="part-intro-text">{intro_paras}</div>
    </div>
""")
        for c in ch["courses"]:
            cid = c["id"]
            cleaned = clean_and_format_course_html(
                cid, c.get("content", ""), course_titles, book_data, svg_counter
            )
            html_parts.append(f"""
    <article class="chapter-container" id="module-{html_mod.escape(cid)}">
        <header class="chapter-header">
            <span class="chapter-badge">{html_mod.escape(ch_meta["num"])} &middot; {html_mod.escape(meta["module_label"].upper())} {html_mod.escape(cid.upper())}</span>
            <h1 class="chapter-title">{html_mod.escape(c["title"])}</h1>
            <p class="chapter-desc">{html_mod.escape(c.get("desc", ""))}</p>
        </header>
        <div class="chapter-body">
            {cleaned}
        </div>
        <div class="chapter-recap">
            <h4>{html_mod.escape(meta["recap_title"])}</h4>
            <ul>{recap_lis}</ul>
        </div>
    </article>
""")

    # 5. Conclusion générale
    laws_lis = "".join(f"<li>{law}</li>" for law in epilogue["laws"])
    html_parts.append(f"""
    <article class="chapter-container">
        <header class="chapter-header">
            <span class="chapter-badge">{html_mod.escape(epilogue["badge"])}</span>
            <h1 class="chapter-title">{html_mod.escape(epilogue["title"])}</h1>
            <p class="chapter-desc">{html_mod.escape(epilogue["subtitle"])}</p>
        </header>
        <div class="chapter-body">
            <p>{epilogue["lead"]}</p>
            <h2>{html_mod.escape(epilogue["laws_title"])}</h2>
            <ol>{laws_lis}</ol>
            <div class="edu-callout edu-g">
                <strong>{html_mod.escape(epilogue["callout_title"])}</strong>
                <p>{epilogue["callout_text"]}</p>
            </div>
        </div>
    </article>
""")

    # 6. Glossaire technique (avec conversion KaTeX automatique des $...$ / $$...$$)
    g_headers = "".join(f"<th>{html_mod.escape(h)}</th>" for h in glossary["headers"])
    g_rows = []
    for term, formula, role in glossary["entries"]:
        formula_html = convert_latex_delimiters(formula)
        role_html = convert_latex_delimiters(role)
        g_rows.append(
            f"<tr><td>{html_mod.escape(term)}</td><td>{formula_html}</td><td>{role_html}</td></tr>"
        )
    html_parts.append(f"""
    <article class="chapter-container last-section">
        <header class="chapter-header">
            <span class="chapter-badge">{html_mod.escape(glossary["badge"])}</span>
            <h1 class="chapter-title">{html_mod.escape(glossary["title"])}</h1>
            <p class="chapter-desc">{html_mod.escape(glossary["subtitle"])}</p>
        </header>
        <div class="chapter-body">
            <table class="book-table glossary-table">
                <thead><tr>{g_headers}</tr></thead>
                <tbody>{"".join(g_rows)}</tbody>
            </table>
        </div>
    </article>
""")

    # Script KaTeX synchrone
    render_script = """
    (function() {
        var els = document.querySelectorAll('.math-tex');
        for (var i = 0; i < els.length; i++) {
            var el = els[i];
            var tex = el.getAttribute('data-tex') || el.textContent;
            var isDisplay = el.classList.contains('math-display') || el.tagName === 'DIV';
            try {
                katex.render(tex, el, { displayMode: isDisplay, throwOnError: false });
            } catch (e) {}
        }
    })();
    """
    html_parts.append(f"<script>\n{katex_js}\n{render_script}\n</script>\n</body>\n</html>\n")
    return "".join(html_parts)


def generate_for_lang(lang: str, book_i18n: dict, katex_css: str, katex_js: str, chrome: str, html_only: bool):
    courses = load_courses(lang)
    book_data = book_i18n[lang]
    full_html = build_full_html(lang, courses, book_data, katex_css, katex_js)

    tmp_html = Path(tempfile.gettempdir()) / f"iaops_book_{lang}.html"
    tmp_html.write_text(full_html, encoding="utf-8")

    # Vérification rapide : zéro reste de simulateur / onclick
    leftovers = [
        k for k in ["sim-canvas", "sim-slider", "harness-terminal", "studio-card", "<canvas", "onclick="]
        if k in full_html
    ]
    if leftovers:
        print(f"[WARN] {lang}: résidus détectés dans HTML : {leftovers}")

    if html_only:
        print(f"[OK] HTML écrit ({lang}) : {tmp_html} ({len(full_html):,} octets)")
        return

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    out_pdf = OUTPUT_DIR / f"iaops-manuel-{lang}.pdf"
    cmd = [
        chrome,
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--no-pdf-header-footer",
        "--run-all-compositor-stages-before-draw",
        "--virtual-time-budget=15000",
        f"--print-to-pdf={out_pdf}",
        tmp_html.as_uri(),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0 or not out_pdf.exists():
        print(f"[ERR] Chrome failed ({lang}): {res.stderr[-500:]}")
        sys.exit(1)

    size_mb = out_pdf.stat().st_size / (1024 * 1024)
    print(f"[OK] {out_pdf.relative_to(REPO_ROOT)} ({size_mb:.2f} Mo)")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--langs", default=",".join(ALL_LANGS))
    parser.add_argument("--html-only", action="store_true")
    args = parser.parse_args()

    langs = [x.strip() for x in args.langs.split(",") if x.strip()]
    if not BOOK_I18N_FILE.exists():
        print(f"[ERR] {BOOK_I18N_FILE} manquant. Lancez d'abord python3 tools/build_book_i18n.py")
        sys.exit(1)

    book_i18n = json.loads(BOOK_I18N_FILE.read_text(encoding="utf-8"))
    katex_css, katex_js = load_katex_assets()
    chrome = "" if args.html_only else find_chrome()
    if chrome:
        print(f"Chrome détecté : {chrome}")

    for lang in langs:
        if lang not in book_i18n:
            print(f"[ERR] Langue inconnue dans book_i18n.json : {lang}")
            sys.exit(1)
        generate_for_lang(lang, book_i18n, katex_css, katex_js, chrome, args.html_only)


if __name__ == "__main__":
    main()
