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

NAV_SCRIPT = """<nav class="seo-bottom-nav" aria-label="Navigation mobile">
    <a href="../">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>
        <span>Accueil</span>
    </a>
    <a href="../#educational">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z"/><path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z"/></svg>
        <span>Cours</span>
    </a>
    <a href="../notes/index.html" class="active" aria-current="page">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>
        <span>Notes</span>
    </a>
    <a href="../#llm-calculator">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><line x1="8" y1="7" x2="16" y2="7"/><line x1="8" y1="12" x2="10" y2="12"/><line x1="14" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="10" y2="16"/><line x1="14" y1="16" x2="16" y2="16"/></svg>
        <span>Sizing</span>
    </a>
    <a href="../#digital-twin">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        <span>Jumeau IA</span>
    </a>
</nav>"""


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
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <title>{html.escape(title)} | iaops.fr</title>
    <meta name="description" content="{html.escape(description, quote=True)}">
    <meta name="author" content="Florian Bobo">
    <meta name="theme-color" content="#090b10">
    <link rel="icon" type="image/svg+xml" href="../favicon.svg">
    <link rel="canonical" href="{canonical}">
    <link rel="alternate" type="application/rss+xml" title="iaops.fr RSS" href="../feed.xml">
    <meta property="og:type" content="article">
    <meta property="og:site_name" content="iaops.fr">
    <meta property="og:url" content="{canonical}">
    <meta property="og:title" content="{html.escape(title, quote=True)}">
    <meta property="og:description" content="{html.escape(description, quote=True)}">
    <meta property="og:image" content="{og_img}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:image" content="{og_img}">
    <script type="application/ld+json">{json.dumps(json_ld, ensure_ascii=False)}</script>
    <script defer src="/_vercel/insights/script.js"></script>
    <link rel="stylesheet" href="../style/core.css?v=8.4">
    <link rel="stylesheet" href="../style/theme.css?v=9.2">
    <link rel="stylesheet" href="../style/seo-page.css?v=8.7">
</head>"""


def topbar() -> str:
    return """<header class="seo-topbar">
    <a href="../" class="seo-brand">iaops<span>.fr</span></a>
    <nav class="seo-topbar-links" aria-label="Navigation principale">
        <a href="../">Accueil</a>
        <a href="../#educational">Cours</a>
        <a href="../notes/index.html" class="active" aria-current="page">Field Notes</a>
        <a href="../#llm-calculator">Labos</a>
        <a href="../#projects">Projets</a>
        <a href="../#about">À propos</a>
        <a href="../#digital-twin">Jumeau IA</a>
    </nav>
</header>"""


def build() -> list[str]:
    NOTES_OUT.mkdir(parents=True, exist_ok=True)
    notes = load_notes()
    urls: list[str] = []

    for idx, note in enumerate(notes):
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
                tbl = f'<div class="fn-table-wrap"><table class="fn-table"><thead><tr>{th}</tr></thead><tbody>{rows}</tbody></table></div>'
            sec_html.append(f'<section class="fn-section"><h2>{html.escape(s["heading"])}</h2>{paras}{tbl}</section>')

        tags = "".join(f'<span class="fn-tag">{html.escape(t)}</span>' for t in note.get("tags", []))
        metric = note.get("metric", "")
        metric_html = f'<span class="fn-metric-pill">{html.escape(metric)}</span>' if metric else ""

        cta = ""
        if note.get("ctaLink"):
            cta = f'<div class="seo-cta-bar"><p>Explorer la démonstration interactive associée.</p><a class="seo-cta-btn" href="{html.escape(note["ctaLink"])}">{html.escape(note.get("ctaLabel", "Ouvrir →"))}</a></div>'

        prev_note = notes[idx - 1] if idx > 0 else None
        next_note = notes[idx + 1] if idx + 1 < len(notes) else None
        pager_html = ""
        if prev_note or next_note:
            p_link = (
                f'<a href="{prev_note["slug"]}.html"><span class="pager-dir">← Précédent</span><span class="pager-title">{html.escape(prev_note["title"])}</span></a>'
                if prev_note else '<span></span>'
            )
            n_link = (
                f'<a href="{next_note["slug"]}.html" class="pager-next"><span class="pager-dir">Suivant →</span><span class="pager-title">{html.escape(next_note["title"])}</span></a>'
                if next_note else '<span></span>'
            )
            pager_html = f'<nav class="seo-pager" aria-label="Navigation entre notes">{p_link}{n_link}</nav>'

        doc = f"""{render_page_head(note['title'], note['summary'], canonical, note.get('eyebrow', 'FIELD NOTE'), metric, ld)}
<body class="seo-page">
    {topbar()}
    <main class="seo-container">
        <nav class="seo-breadcrumb" aria-label="Fil d'Ariane"><a href="../">Accueil</a><span>/</span><a href="index.html">Field Notes</a><span>/</span><span>{html.escape(slug)}</span></nav>
        <article class="fn-article">
            <span class="fn-eyebrow">{html.escape(note.get('eyebrow', 'FIELD NOTE'))} · {html.escape(note['date'])} · {html.escape(note.get('readTime', '5 min'))}</span>
            <h1>{html.escape(note['title'])}</h1>
            <p class="fn-article-summary">{html.escape(note['summary'])}</p>
            <div class="fn-article-meta-bar">{metric_html}{tags}</div>
            {''.join(sec_html)}
            {cta}
        </article>
        {pager_html}
        <footer class="seo-footer"><p><a href="../">iaops.fr</a> · <a href="index.html">Field Notes</a> · <a href="../feed.xml">RSS</a> · <a href="../#educational">Cours (26)</a></p></footer>
    </main>
    {NAV_SCRIPT}
</body>
</html>
"""
        (NOTES_OUT / f"{slug}.html").write_text(doc, encoding="utf-8")

    # Index page
    idx_canonical = f"{BASE_URL}/notes/index.html"
    urls.insert(0, idx_canonical)
    cards = "".join(
        f"""<a href="{n['slug']}.html" class="fn-item">
            <div class="fn-item-meta">
                <span><strong class="fn-code">FN-{len(notes) - i:02d}</strong> · {html.escape(n.get('eyebrow', 'FIELD NOTE'))} · {html.escape(n['date'])}</span>
                <span class="fn-metric-pill">{html.escape(n.get('metric', ''))}</span>
            </div>
            <h2>{html.escape(n['title'])}</h2>
            <p>{html.escape(n['summary'])}</p>
            <div class="fn-item-foot">
                <div class="fn-tags">{"".join(f'<span class="fn-tag">{html.escape(t)}</span>' for t in n.get('tags', [])[:4])}</div>
                <span class="fn-read-link">Ouvrir le dossier ({html.escape(n.get('readTime', '5 min'))}) →</span>
            </div>
        </a>"""
        for i, n in enumerate(notes)
    )
    idx_ld = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": "Field Notes & Benchmarks — iaops.fr",
        "url": idx_canonical,
    }
    idx_doc = f"""{render_page_head("Field Notes & Benchmarks", "Retours d'expérience chiffrés : MoE sur 8 Go VRAM, latence Voice Agent local Mirza, GPU-as-a-Service multi-tenant.", idx_canonical, "FIELD NOTES", f"{len(notes)} dossiers techniques", idx_ld)}
<body class="seo-page">
    {topbar()}
    <main class="seo-container">
        <nav class="seo-breadcrumb" aria-label="Fil d'Ariane"><a href="../">Accueil</a><span>/</span><span>Field Notes</span></nav>
        <header class="fn-header">
            <span class="fn-eyebrow">iaops.fr · Retours terrain &amp; mesures</span>
            <h1>Field Notes &amp; Benchmarks</h1>
            <p class="fn-lead">Notes techniques, tests et benchmarks locaux : inférence, latence et partage GPU.</p>
        </header>
        <div class="fn-list">{cards}</div>
        <footer class="seo-footer"><p><a href="../">iaops.fr</a> · <a href="../feed.xml">Flux RSS</a> · <a href="../#educational">Cours (26)</a> · <a href="../#llm-calculator">Sizing &amp; TCO</a></p></footer>
    </main>
    {NAV_SCRIPT}
</body>
</html>
"""
    (NOTES_OUT / "index.html").write_text(idx_doc, encoding="utf-8")
    print(f"Generated {len(notes)} Field Notes + notes/index.html")
    return urls


if __name__ == "__main__":
    build()
