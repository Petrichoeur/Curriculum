#!/usr/bin/env python3
"""
Génère les pages HTML statiques pré-rendues pour le SEO longue traîne :
  - cours/index.html        : catalogue complet des 26 cours par chapitre
  - cours/<id>.html         : 1 page dédiée par cours avec maillage interne
  - moe-on-premise.html     : article dédié + simulateur Mistral 5 Nano MoE
  - sitemap.xml             : sitemap complet (31 URLs)

Usage : python3 tools/build_seo_pages.py
"""
from __future__ import annotations

import html
import json
import re
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
BASE_URL = "https://www.iaops.fr"
COURS_DIR = ROOT / "cours"

KATEX_CSS_SRI = "sha384-nB0miv6/jRmo5UMMR1wu3Gz6NLsoTkbqJghGIsx//Rlm+ZU03BU6SQNC66uf4l5+"
KATEX_JS_SRI = "sha384-7zkQWkzuo3B5mTepMUcHkMB5jZaolc2xDwL6VFqjFALcbeS9Ggm/Yr2r3Dy4lfFg"

INTERACTIVE_COURSES = {
    "proba_fondamentales",
    "loi_normale",
    "loi_weibull",
    "vc_dimension",
    "DataShift",
    "GreenAI",
    "llm_harness",
}


def strip_tags(raw_html: str) -> str:
    txt = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", raw_html, flags=re.S | re.I)
    txt = re.sub(r"<[^>]+>", " ", txt)
    txt = html.unescape(txt)
    return re.sub(r"\s+", " ", txt).strip()


def make_excerpt(raw_html: str, max_len: int = 158) -> str:
    m = re.search(r"<p\b[^>]*>(.*?)</p>", raw_html, flags=re.S | re.I)
    text = strip_tags(m.group(1)) if m else strip_tags(raw_html)
    if len(text) <= max_len:
        return text
    cut = text[: max_len - 1].rsplit(" ", 1)[0]
    return cut.rstrip(".,;:!?") + "…"


def rewrite_course_html(content: str, valid_ids: set[str]) -> str:
    """Convertit les appels JS inline Educational.loadCourse('id') en vrais liens HTML."""
    def replace_anchor(match: re.Match) -> str:
        attrs = match.group(1)
        m_id = re.search(r"""Educational\.loadCourse\(\s*['"]([^'"]+)['"]\s*\)""", attrs)
        if not m_id:
            return match.group(0)
        target_id = m_id.group(1)
        if target_id not in valid_ids:
            return match.group(0)
        # Clean href & onclick from attrs
        attrs_clean = re.sub(r"""\s*href=['"][^'"]*['"]""", "", attrs)
        attrs_clean = re.sub(r"""\s*onclick=['"][^'"]*['"]""", "", attrs_clean)
        return f'<a href="{quote(target_id)}.html"{attrs_clean}>'

    out = re.sub(r"<a\b([^>]*Educational\.loadCourse\([^>]+)>", replace_anchor, content, flags=re.I)
    # Rewrite hash links to interactive labs on the home portal
    out = out.replace('href="#mlp-studio"', 'href="../#mlp-studio"')
    out = out.replace('href="#hardware-lab"', 'href="../#hardware-lab"')
    out = out.replace('href="#digital-twin"', 'href="../#digital-twin"')
    out = out.replace('href="#projects"', 'href="../#projects"')
    out = out.replace('href="#moe-on-premise"', 'href="../moe-on-premise.html"')
    # Fix relative data/ paths
    out = re.sub(r'src="data/', 'src="../data/', out)
    out = re.sub(r'href="data/', 'href="../data/', out)
    return out


def head_common(title: str, description: str, canonical: str, prefix: str, css_files: list[str], og_type: str, json_ld: dict, include_katex: bool = True, og_tag: str = "IAOPS.FR · COURS", og_metric: str = "26 cours · First-Principles") -> str:
    css_links = "\n    ".join(f'<link rel="stylesheet" href="{prefix}style/{f}?v=9.2">' for f in css_files)
    og_img = f"{BASE_URL}/api/og?title={quote(title)}&tag={quote(og_tag)}&metric={quote(og_metric)}"
    katex_block = ""
    if include_katex:
        katex_block = f"""
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" integrity="{KATEX_CSS_SRI}" crossorigin="anonymous">
    <script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js" integrity="{KATEX_JS_SRI}" crossorigin="anonymous"></script>"""
    ld_str = json.dumps(json_ld, ensure_ascii=False, indent=2)
    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <title>{html.escape(title)}</title>
    <meta name="description" content="{html.escape(description, quote=True)}">
    <meta name="author" content="Florian Bobo">
    <meta name="theme-color" content="#07020a">
    <link rel="icon" type="image/svg+xml" href="{prefix}favicon.svg">
    <link rel="manifest" href="{prefix}manifest.webmanifest">
    <link rel="canonical" href="{canonical}">

    <meta property="og:type" content="{og_type}">
    <meta property="og:site_name" content="IAOps - Florian Bobo">
    <meta property="og:url" content="{canonical}">
    <meta property="og:locale" content="fr_FR">
    <meta property="og:title" content="{html.escape(title, quote=True)}">
    <meta property="og:description" content="{html.escape(description, quote=True)}">
    <meta property="og:image" content="{og_img}">
    <meta property="og:image:type" content="image/svg+xml">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">

    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="{html.escape(title, quote=True)}">
    <meta name="twitter:description" content="{html.escape(description, quote=True)}">
    <meta name="twitter:image" content="{og_img}">

    <script type="application/ld+json">
{ld_str}
    </script>
    <script defer src="/_vercel/insights/script.js"></script>

    {css_links}{katex_block}
</head>"""


def topbar_html(prefix: str) -> str:
    return f"""<header class="seo-topbar">
    <a href="{prefix}" class="seo-brand">iaops<span>.fr</span></a>
    <nav class="seo-topbar-links" aria-label="Navigation principale">
        <a href="{prefix}">Accueil</a>
        <a href="{prefix}#educational">Cours</a>
        <a href="{prefix}notes/index.html">Field Notes</a>
        <a href="{prefix}#llm-calculator">Labos</a>
        <a href="{prefix}#projects">Projets</a>
        <a href="{prefix}#about">À propos</a>
        <a href="{prefix}#digital-twin">Jumeau IA</a>
    </nav>
</header>
<nav class="seo-bottom-nav" aria-label="Navigation mobile">
    <a href="{prefix}">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>
        <span>Accueil</span>
    </a>
    <a href="{prefix}#educational" class="active" aria-current="page">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z"/><path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z"/></svg>
        <span>Cours</span>
    </a>
    <a href="{prefix}notes/index.html">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>
        <span>Notes</span>
    </a>
    <a href="{prefix}#llm-calculator">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><line x1="8" y1="7" x2="16" y2="7"/><line x1="8" y1="12" x2="10" y2="12"/><line x1="14" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="10" y2="16"/><line x1="14" y1="16" x2="16" y2="16"/></svg>
        <span>Sizing</span>
    </a>
    <a href="{prefix}#digital-twin">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        <span>Jumeau IA</span>
    </a>
</nav>"""


def footer_html(prefix: str) -> str:
    return f"""<footer class="seo-footer">
    <p><a href="{prefix}">iaops.fr</a> · <a href="{prefix}notes/index.html">Field Notes</a> · <a href="{prefix}cours/index.html">Cours (26)</a> · <a href="{prefix}books/iaops-manuel-fr.pdf" target="_blank" rel="noopener noreferrer">Manuel PDF</a> · <a href="https://github.com/Petrichoeur" target="_blank" rel="noopener noreferrer">GitHub</a></p>
</footer>"""


def build_course_pages(courses: list[dict]) -> list[str]:
    COURS_DIR.mkdir(parents=True, exist_ok=True)
    valid_ids = {c["id"] for c in courses}
    urls: list[str] = []

    for i, course in enumerate(courses):
        cid = course["id"]
        title = course["title"]
        ch_num = course.get("chapterNum", "CH")
        ch_title = course.get("chapterTitle", "Cours IA & MLOps")
        excerpt = make_excerpt(course.get("content", ""))
        canonical = f"{BASE_URL}/cours/{cid}.html"

        body_html = rewrite_course_html(course.get("content", ""), valid_ids)
        colab_html = ""
        if course.get("colabLink"):
            colab_html = f"""
            <div class="colab-card">
                <div class="colab-icon"></div>
                <div class="colab-info"><h4>ENVIRONNEMENT PYTHON DÉTECTÉ</h4><p>Exécuter la simulation interactive.</p></div>
                <a href="{html.escape(course['colabLink'], quote=True)}" target="_blank" rel="noopener noreferrer" class="colab-btn">INITIALISER NOTEBOOK_</a>
            </div>"""

        prev_link = ""
        if i > 0:
            p = courses[i - 1]
            prev_link = f'<a href="{quote(p["id"])}.html" class="pager-prev"><span class="pager-dir">← Cours précédent</span><span class="pager-title">{html.escape(p["title"])}</span></a>'
        else:
            prev_link = '<a href="index.html" class="pager-prev"><span class="pager-dir">← Catalogue</span><span class="pager-title">Tous les cours</span></a>'

        next_link = ""
        if i + 1 < len(courses):
            n = courses[i + 1]
            next_link = f'<a href="{quote(n["id"])}.html" class="pager-next"><span class="pager-dir">Cours suivant →</span><span class="pager-title">{html.escape(n["title"])}</span></a>'
        else:
            next_link = '<a href="../moe-on-premise.html" class="pager-next"><span class="pager-dir">Dossier spécial →</span><span class="pager-title">Mistral 5 Nano MoE sur 8 Go VRAM</span></a>'

        json_ld = {
            "@context": "https://schema.org",
            "@graph": [
                {
                    "@type": "LearningResource",
                    "name": title,
                    "description": excerpt,
                    "inLanguage": "fr",
                    "url": canonical,
                    "isAccessibleForFree": True,
                    "educationalLevel": "Intermediate",
                    "author": {"@type": "Person", "name": "Florian Bobo", "url": f"{BASE_URL}/"},
                    "isPartOf": {"@type": "Course", "name": ch_title, "url": f"{BASE_URL}/cours/index.html"},
                },
                {
                    "@type": "BreadcrumbList",
                    "itemListElement": [
                        {"@type": "ListItem", "position": 1, "name": "Accueil", "item": f"{BASE_URL}/"},
                        {"@type": "ListItem", "position": 2, "name": "Cours IA & MLOps", "item": f"{BASE_URL}/cours/index.html"},
                        {"@type": "ListItem", "position": 3, "name": title, "item": canonical},
                    ],
                },
            ],
        }

        scripts = []
        if cid in INTERACTIVE_COURSES:
            scripts.append('<script defer src="../script/pedagogy-interactive.js?v=3.0"></script>')
        scripts.append('<script defer src="../script/seo-page.js?v=1.0"></script>')
        scripts_html = "\n    ".join(scripts)

        page_html = f"""{head_common(
            title=f"{title} — Cours IA & MLOps | Florian Bobo",
            description=excerpt,
            canonical=canonical,
            prefix="../",
            css_files=["core.css", "pedagogy-labs.css", "theme.css", "seo-page.css"],
            og_type="article",
            json_ld=json_ld,
            include_katex=True,
        )}
<body class="seo-page" data-course-id="{html.escape(cid, quote=True)}">
    <a href="#main-content" class="skip-link">Aller au contenu principal</a>
    {topbar_html("../")}
    <main id="main-content" class="seo-container">
        <nav class="seo-breadcrumb" aria-label="Fil d'Ariane">
            <a href="../">Accueil</a><span>/</span>
            <a href="index.html">Cours IA &amp; MLOps</a><span>/</span>
            <span>{html.escape(ch_num)}</span>
        </nav>

        <article class="seo-article pedagogy-viewer">
            <div class="seo-article-meta">
                <span class="seo-badge">{html.escape(ch_num)} · {html.escape(ch_title)}</span>
            </div>
            {body_html}
            {colab_html}
            <div class="seo-cta-bar">
                <p>Envie d'explorer ce cours avec la navigation par chapitres et les autres labos interactifs ?</p>
                <a class="seo-cta-btn" href="../#educational/{quote(cid)}">Ouvrir dans le portail →</a>
            </div>
        </article>

        <nav class="seo-pager" aria-label="Navigation entre cours">
            {prev_link}
            {next_link}
        </nav>

        {footer_html("../")}
    </main>
    {scripts_html}
</body>
</html>
"""
        (COURS_DIR / f"{cid}.html").write_text(page_html, encoding="utf-8")
        urls.append(canonical)

    return urls


def build_catalog_page(courses: list[dict]) -> str:
    chapters: dict[str, dict] = {}
    for c in courses:
        did = c.get("domainId", "ch1_stats")
        if did not in chapters:
            chapters[did] = {
                "num": c.get("chapterNum", "CH"),
                "title": c.get("chapterTitle", "Chapitre"),
                "courses": [],
            }
        chapters[did]["courses"].append(c)

    blocks = []
    item_list = []
    pos = 1
    for ch in chapters.values():
        cards = []
        for c in ch["courses"]:
            cid = c["id"]
            exc = make_excerpt(c.get("content", ""), 120)
            cards.append(f"""
                <a class="seo-course-card" href="{quote(cid)}.html">
                    <h3>{html.escape(c['title'])}</h3>
                    <p>{html.escape(exc)}</p>
                    <span class="card-link">Lire le cours →</span>
                </a>""")
            item_list.append({
                "@type": "ListItem",
                "position": pos,
                "name": c["title"],
                "url": f"{BASE_URL}/cours/{cid}.html",
            })
            pos += 1
        blocks.append(f"""
        <section class="seo-chapter-block">
            <h2>{html.escape(ch['num'])} — {html.escape(ch['title'])}</h2>
            <div class="seo-course-grid">{''.join(cards)}</div>
        </section>""")

    canonical = f"{BASE_URL}/cours/index.html"
    json_ld = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": f"Catalogue des {len(courses)} cours IA & MLOps — Florian Bobo",
        "url": canonical,
        "inLanguage": "fr",
        "mainEntity": {
            "@type": "ItemList",
            "itemListElement": item_list,
        },
    }

    page_html = f"""{head_common(
        title=f"Catalogue des {len(courses)} cours IA & MLOps — Florian Bobo",
        description=f"Index complet des {len(courses)} cours de vulgarisation IA, statistiques, deep learning, LLM, agents et Green AI avec simulateurs interactifs.",
        canonical=canonical,
        prefix="../",
        css_files=["core.css", "theme.css", "seo-page.css"],
        og_type="website",
        json_ld=json_ld,
        include_katex=False,
    )}
<body class="seo-page">
    <a href="#main-content" class="skip-link">Aller au contenu principal</a>
    {topbar_html("../")}
    <main id="main-content" class="seo-container">
        <nav class="seo-breadcrumb" aria-label="Fil d'Ariane">
            <a href="../">Accueil</a><span>/</span>
            <span>Catalogue des {len(courses)} cours</span>
        </nav>

        <div class="seo-catalog-header">
            <h1>Catalogue des {len(courses)} cours IA &amp; MLOps</h1>
            <p>Du théorème central limite aux serveurs d'inférence LLM, en passant par le perceptron, les Transformers, le KV cache, les architectures agentiques et l'éco-conception : chaque module possède sa fiche dédiée et ses schémas/simulateurs interactifs.</p>
        </div>

        {''.join(blocks)}

        <div class="seo-cta-bar">
            <p>Téléchargez le manuel de référence IA &amp; IAOps au format PDF (8 langues) :</p>
            <div style="display:flex; flex-wrap:wrap; gap:8px; justify-content:center;">
                <a class="seo-cta-btn" href="../books/iaops-manuel-fr.pdf" target="_blank" rel="noopener noreferrer">FR</a>
                <a class="seo-cta-btn" href="../books/iaops-manuel-en.pdf" target="_blank" rel="noopener noreferrer">EN</a>
                <a class="seo-cta-btn" href="../books/iaops-manuel-es.pdf" target="_blank" rel="noopener noreferrer">ES</a>
                <a class="seo-cta-btn" href="../books/iaops-manuel-de.pdf" target="_blank" rel="noopener noreferrer">DE</a>
                <a class="seo-cta-btn" href="../books/iaops-manuel-zh.pdf" target="_blank" rel="noopener noreferrer">ZH</a>
                <a class="seo-cta-btn" href="../books/iaops-manuel-ja.pdf" target="_blank" rel="noopener noreferrer">JA</a>
                <a class="seo-cta-btn" href="../books/iaops-manuel-it.pdf" target="_blank" rel="noopener noreferrer">IT</a>
                <a class="seo-cta-btn" href="../books/iaops-manuel-pt.pdf" target="_blank" rel="noopener noreferrer">PT</a>
            </div>
        </div>

        {footer_html("../")}
    </main>
</body>
</html>
"""
    (COURS_DIR / "index.html").write_text(page_html, encoding="utf-8")
    return canonical


def build_moe_page() -> str:
    index_html = (ROOT / "index.html").read_text(encoding="utf-8")
    m = re.search(r'<section id="moe-on-premise"[^>]*>(.*?)</section>', index_html, re.S)
    if not m:
        raise RuntimeError("Section #moe-on-premise introuvable dans index.html")
    moe_inner = m.group(1)
    # Remove the SPA permalink pointing to itself
    moe_inner = re.sub(r'\s*<a href="moe-on-premise\.html"[^>]*>.*?</a>', "", moe_inner, flags=re.S)

    canonical = f"{BASE_URL}/moe-on-premise.html"
    title = "Mistral 5 Nano (95B MoE) sur 8 Go de VRAM : Benchmark & Simulateur — Florian Bobo"
    desc = "Retour d'expérience hors ligne : faire tourner Mistral 5 Nano (95,2B paramètres MoE) à 31,7 tok/s sur un laptop RTX A4000 8 Go avec PolyStrata. Simulateur et commandes d'installation."

    json_ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "TechArticle",
                "headline": "Mistral 5 Nano sur un laptop de 2021 : 95B MoE à 32 tok/s sur 8 Go VRAM",
                "description": desc,
                "url": canonical,
                "inLanguage": "fr",
                "author": {"@type": "Person", "name": "Florian Bobo", "url": f"{BASE_URL}/"},
                "about": ["Mixture of Experts", "Mistral 5 Nano", "Local LLM Inference", "PolyStrata"],
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Accueil", "item": f"{BASE_URL}/"},
                    {"@type": "ListItem", "position": 2, "name": "MoE On Premise", "item": canonical},
                ],
            },
        ],
    }

    page_html = f"""{head_common(
        title=title,
        description=desc,
        canonical=canonical,
        prefix="",
        css_files=["core.css", "theme.css", "moe.css", "seo-page.css"],
        og_type="article",
        json_ld=json_ld,
        include_katex=False,
    )}
<body class="seo-page">
    <a href="#main-content" class="skip-link">Aller au contenu principal</a>
    {topbar_html("")}
    <main id="main-content" class="seo-container">
        <nav class="seo-breadcrumb" aria-label="Fil d'Ariane">
            <a href="./">Accueil</a><span>/</span>
            <span>MoE On Premise</span>
        </nav>

        <section id="moe-on-premise" class="active" style="display:flex; justify-content:center;">
            {moe_inner}
        </section>

        <div class="seo-cta-bar">
            <p>Découvrez les 26 cours IA &amp; MLOps et les simulateurs CPU vs GPU / MLP Studio.</p>
            <a class="seo-cta-btn" href="cours/index.html">Explorer les cours →</a>
        </div>

        {footer_html("")}
    </main>
    <script defer src="script/moe-on-premise.js?v=5.2"></script>
    <script defer>
        document.addEventListener('DOMContentLoaded', function () {{
            if (window.MoeOnPremise && typeof window.MoeOnPremise.init === 'function') {{
                window.MoeOnPremise.init();
            }}
        }});
    </script>
</body>
</html>
"""
    (ROOT / "moe-on-premise.html").write_text(page_html, encoding="utf-8")
    return canonical


def build_sitemap(catalog_url: str, moe_url: str, course_urls: list[str]) -> None:
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
        '        xmlns:xhtml="http://www.w3.org/1999/xhtml">',
        "  <url>",
        f"    <loc>{BASE_URL}/</loc>",
        "    <changefreq>weekly</changefreq>",
        "    <priority>1.0</priority>",
    ]
    for code in ["fr", "en", "es", "de", "zh", "ja", "it", "pt"]:
        href = f"{BASE_URL}/" if code == "fr" else f"{BASE_URL}/?lang={code}"
        lines.append(f'    <xhtml:link rel="alternate" hreflang="{code}" href="{href}"/>')
    lines.append(f'    <xhtml:link rel="alternate" hreflang="x-default" href="{BASE_URL}/"/>')
    lines.append("  </url>")

    for url, freq, prio in [
        (moe_url, "monthly", "0.9"),
        (catalog_url, "weekly", "0.9"),
        *[(f"{BASE_URL}/books/iaops-manuel-{code}.pdf", "monthly", "0.6") for code in ["fr", "en", "es", "de", "zh", "ja", "it", "pt"]],
    ]:
        lines.extend([
            "  <url>",
            f"    <loc>{url}</loc>",
            f"    <changefreq>{freq}</changefreq>",
            f"    <priority>{prio}</priority>",
            "  </url>",
        ])

    for url in course_urls:
        lines.extend([
            "  <url>",
            f"    <loc>{url}</loc>",
            "    <changefreq>monthly</changefreq>",
            "    <priority>0.8</priority>",
            "  </url>",
        ])

    lines.append("</urlset>")
    (ROOT / "sitemap.xml").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    courses = json.loads((ROOT / "config" / "educational.json").read_text(encoding="utf-8"))
    course_urls = build_course_pages(courses)
    catalog_url = build_catalog_page(courses)
    moe_url = build_moe_page()
    build_sitemap(catalog_url, moe_url, course_urls)
    print(f"Generated: {len(course_urls)} course pages + cours/index.html + moe-on-premise.html + sitemap.xml ({len(course_urls) + 5} URLs)")


if __name__ == "__main__":
    main()
