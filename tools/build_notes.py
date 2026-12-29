#!/usr/bin/env python3
"""
Génère les pages HTML statiques autonomes des Field Notes & Benchmarks :
  - notes/index.html
  - notes/<slug>.html

Source unique : content/notes/*.json
Usage : python3 tools/build_notes.py
"""
from __future__ import annotations

import html
import json
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
BASE_URL = "https://www.iaops.fr"
NOTES_SRC = ROOT / "content" / "notes"
NOTES_OUT = ROOT / "notes"


def load_notes() -> list[dict]:
    items = []
    for p in sorted(NOTES_SRC.glob("*.json")):
        items.append(json.loads(p.read_text(encoding="utf-8")))
    items.sort(key=lambda x: x.get("date", ""), reverse=True)
    return items


def render_page_head(title: str, description: str, canonical: str, tag: str, metric: str, json_ld: dict) -> str:
    og_img = f"{BASE_URL}/api/og?title={quote(title)}&tag={quote(tag)}&metric={quote(metric)}"
    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{html.escape(title)} | IAOps</title>
    <meta name="description" content="{html.escape(description, quote=True)}">
    <meta name="author" content="Florian Bobo">
    <meta name="theme-color" content="#070a10">
    <link rel="icon" type="image/svg+xml" href="../favicon.svg">
    <link rel="canonical" href="{canonical}">
    <link rel="alternate" type="application/rss+xml" title="IAOps.fr RSS" href="../feed.xml">
    <meta property="og:type" content="article">
    <meta property="og:site_name" content="IAOps - Florian Bobo">
    <meta property="og:url" content="{canonical}">
    <meta property="og:title" content="{html.escape(title, quote=True)}">
    <meta property="og:description" content="{html.escape(description, quote=True)}">
    <meta property="og:image" content="{og_img}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:image" content="{og_img}">
    <script type="application/ld+json">{json.dumps(json_ld, ensure_ascii=False)}</script>
    <link rel="stylesheet" href="../style/core.css?v=8.4">
    <link rel="stylesheet" href="../style/theme.css?v=8.5">
    <link rel="stylesheet" href="../style/seo-page.css?v=8.4">
</head>"""


def topbar() -> str:
    return """<header class="seo-topbar">
    <a href="../" class="seo-brand">IAOPS.FR // FLORIAN BOBO</a>
    <nav class="seo-topbar-links" aria-label="Navigation principale">
        <a href="../">Accueil</a>
        <a href="../notes/index.html">Field Notes</a>
        <a href="../cours/index.html">Cours (26)</a>
        <a href="../#llm-calculator">Sizing &amp; TCO</a>
        <a href="../moe-on-premise.html">MoE On Premise</a>
    </nav>
</header>"""


def build() -> list[str]:
    NOTES_OUT.mkdir(parents=True, exist_ok=True)
    notes = load_notes()
    urls: list[str] = []

    for note in notes:
        slug = note["slug"]
        canonical = f"{BASE_URL}/notes/{slug}.html"
        urls.append(canonical)
        ld = {
            "@context": "https://schema.org",
            "@type": "TechArticle",
            "headline": note["title"],
            "description": note["summary"],
            "datePublished": note["date"],
            "author": {"@type": "Person", "name": "Florian Bobo", "url": BASE_URL},
            "mainEntityOfPage": canonical,
        }
        sec_html = []
        for s in note.get("sections", []):
            paras = "".join(f"<p>{html.escape(p)}</p>" for p in s.get("paragraphs", []))
            tbl = ""
            if "table" in s:
                th = "".join(f"<th>{html.escape(h)}</th>" for h in s["table"]["headers"])
                rows = "".join(
                    "<tr>" + "".join(f"<td>{html.escape(c)}</td>" for c in r) + "</tr>"
                    for r in s["table"]["rows"]
                )
                tbl = f'<div style="overflow-x:auto;"><table class="edu-table"><thead><tr>{th}</tr></thead><tbody>{rows}</tbody></table></div>'
            sec_html.append(f"<section style='margin:24px 0;'><h2>{html.escape(s['heading'])}</h2>{paras}{tbl}</section>")

        tags = "".join(f'<span class="tag">{html.escape(t)}</span>' for t in note.get("tags", []))
        cta = ""
        if note.get("ctaLink"):
            cta = f'<div class="seo-cta-bar"><a class="seo-cta-btn" href="{html.escape(note["ctaLink"])}">{html.escape(note.get("ctaLabel", "Ouvrir →"))}</a></div>'

        doc = f"""{render_page_head(note['title'], note['summary'], canonical, note.get('eyebrow', 'FIELD NOTE'), note.get('metric', ''), ld)}
<body class="seo-page">
    {topbar()}
    <main class="seo-container">
        <nav class="seo-breadcrumb"><a href="../">Accueil</a><span>/</span><a href="index.html">Field Notes</a><span>/</span><span>{html.escape(slug)}</span></nav>
        <article class="seo-article glass-panel">
            <span class="home-eyebrow">{html.escape(note.get('eyebrow', 'FIELD NOTE'))} · {html.escape(note['date'])} · {html.escape(note.get('readTime', '5 min'))}</span>
            <h1>{html.escape(note['title'])}</h1>
            <p class="home-lead" style="margin-top:10px;">{html.escape(note['summary'])}</p>
            <div class="project-metrics" style="margin:12px 0 18px;"><span class="project-metric-pill">{html.escape(note.get('metric', ''))}</span>{tags}</div>
            {''.join(sec_html)}
            {cta}
        </article>
        <footer class="seo-footer"><p>Florian Bobo — Tech Lead IA &amp; MLOps · <a href="../">iaops.fr</a> · <a href="index.html">Toutes les Field Notes</a></p></footer>
    </main>
</body>
</html>
"""
        (NOTES_OUT / f"{slug}.html").write_text(doc, encoding="utf-8")

    # Index page
    idx_canonical = f"{BASE_URL}/notes/index.html"
    urls.insert(0, idx_canonical)
    cards = "".join(
        f"""<a href="{n['slug']}.html" class="bento-card bento-accent-teal" style="text-decoration:none;">
            <span class="bento-badge">{html.escape(n.get('eyebrow', 'FIELD NOTE'))} · {html.escape(n['date'])}</span>
            <div class="bento-metric" style="font-size:1.15rem;">{html.escape(n.get('metric', ''))}</div>
            <h3>{html.escape(n['title'])}</h3>
            <p>{html.escape(n['summary'])}</p>
            <span class="bento-link">Lire le dossier ({html.escape(n.get('readTime', '5 min'))}) →</span>
        </a>"""
        for n in notes
    )
    idx_ld = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": "Field Notes & Benchmarks — IAOps",
        "url": idx_canonical,
    }
    idx_doc = f"""{render_page_head("Field Notes & Benchmarks IA / MLOps", "Retours d'expérience chiffrés : MoE sur 8 Go VRAM, latence Voice Agent local Mirza, GPU-as-a-Service multi-tenant.", idx_canonical, "FIELD NOTES", f"{len(notes)} dossiers techniques", idx_ld)}
<body class="seo-page">
    {topbar()}
    <main class="seo-container">
        <nav class="seo-breadcrumb"><a href="../">Accueil</a><span>/</span><span>Field Notes &amp; Benchmarks</span></nav>
        <div class="seo-catalog-header">
            <h1>Field Notes &amp; Benchmarks</h1>
            <p>Dossiers techniques chiffrés issus de mesures réelles : inférence locale, budgets latence et architectures MLOps de production.</p>
        </div>
        <div class="home-bento-grid">{cards}</div>
        <footer class="seo-footer"><p>Florian Bobo — Tech Lead IA &amp; MLOps · <a href="../">iaops.fr</a> · <a href="../feed.xml">Flux RSS</a></p></footer>
    </main>
</body>
</html>
"""
    (NOTES_OUT / "index.html").write_text(idx_doc, encoding="utf-8")
    print(f"Generated {len(notes)} Field Notes + notes/index.html")
    return urls


if __name__ == "__main__":
    build()
