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

NAV_SCRIPT = """<script>
(function(){
  var btn=document.getElementById('seo-menu-toggle'),nav=document.getElementById('seo-mobile-nav');
  if(!btn||!nav)return;
  function close(){nav.hidden=true;btn.classList.remove('is-open');btn.setAttribute('aria-expanded','false');}
  btn.addEventListener('click',function(){
    var open=nav.hidden;
    nav.hidden=!open;
    btn.classList.toggle('is-open',open);
    btn.setAttribute('aria-expanded',String(open));
  });
  nav.querySelectorAll('a').forEach(function(a){a.addEventListener('click',close);});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')close();});
})();
</script>"""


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
    <link rel="stylesheet" href="../style/core.css?v=8.4">
    <link rel="stylesheet" href="../style/theme.css?v=8.8">
    <link rel="stylesheet" href="../style/seo-page.css?v=8.5">
</head>"""


def topbar() -> str:
    return """<header class="seo-topbar">
    <a href="../" class="seo-brand">iaops<span>.fr</span></a>
    <nav class="seo-topbar-links" aria-label="Navigation principale">
        <a href="../">Accueil</a>
        <a href="../cours/index.html">Cours</a>
        <a href="../notes/index.html" class="active" aria-current="page">Field Notes</a>
        <a href="../#llm-calculator">Sizing &amp; TCO</a>
        <a href="../#projects">Projets</a>
        <a href="../#digital-twin">Jumeau IA</a>
    </nav>
    <button type="button" id="seo-menu-toggle" class="seo-menu-toggle" aria-expanded="false" aria-controls="seo-mobile-nav" aria-label="Ouvrir le menu">
        <span></span><span></span><span></span>
    </button>
</header>
<nav id="seo-mobile-nav" class="seo-mobile-nav" aria-label="Menu mobile" hidden>
    <a href="../">Accueil</a>
    <a href="../cours/index.html">Cours (26)</a>
    <a href="../notes/index.html" class="active" aria-current="page">Field Notes</a>
    <a href="../#llm-calculator">Sizing, Roofline &amp; TCO</a>
    <a href="../#mlp-studio">MLP Studio</a>
    <a href="../#hardware-lab">CPU vs GPU</a>
    <a href="../moe-on-premise.html">MoE On Premise</a>
    <a href="../#projects">Projets</a>
    <a href="../#digital-twin">Jumeau IA</a>
</nav>"""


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
        <footer class="seo-footer"><p>Avis personnels, tests et benchmarks indépendants — aucun lien avec mon activité professionnelle.</p><p style="margin-top:6px;"><a href="../">iaops.fr</a> · <a href="index.html">Field Notes</a> · <a href="../feed.xml">RSS</a> · <a href="../cours/index.html">Cours (26)</a></p></footer>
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
                <span>{html.escape(n.get('eyebrow', 'FIELD NOTE'))} · {html.escape(n['date'])}</span>
                <span class="fn-metric-pill">{html.escape(n.get('metric', ''))}</span>
            </div>
            <h2>{html.escape(n['title'])}</h2>
            <p>{html.escape(n['summary'])}</p>
            <div class="fn-item-foot">
                <div class="fn-tags">{"".join(f'<span class="fn-tag">{html.escape(t)}</span>' for t in n.get('tags', [])[:4])}</div>
                <span class="fn-read-link">Lire le dossier ({html.escape(n.get('readTime', '5 min'))}) →</span>
            </div>
        </a>"""
        for n in notes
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
            <p class="fn-lead">Avis personnels, tests et benchmarks indépendants réalisés sur matériel personnel — aucun lien avec mon activité professionnelle.</p>
        </header>
        <div class="fn-list">{cards}</div>
        <footer class="seo-footer"><p><a href="../">iaops.fr</a> · <a href="../feed.xml">Flux RSS</a> · <a href="../cours/index.html">Cours (26)</a> · <a href="../#llm-calculator">Sizing &amp; TCO</a></p></footer>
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
