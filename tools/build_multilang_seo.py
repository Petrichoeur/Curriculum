#!/usr/bin/env python3
"""
Génère la couche de scaling SEO / AI-Discovery pour iaops.fr :
  - {en,es,de,zh,ja,it,pt}/courses/index.html + {lang}/courses/<id>.html (189 pages)
    avec balises hreflang croisées sur les 8 langues et cartes /api/og dynamiques
  - llms.txt & llms-full.txt (indexation LLM / Perplexity / ChatGPT Search)
  - feed.xml (flux RSS 2.0)
  - sitemap.xml complet (FR + 7 langues + Field Notes + 8 PDFs)

Usage : python3 tools/build_multilang_seo.py
"""
from __future__ import annotations

import html
import json
import re
from email.utils import formatdate
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
BASE_URL = "https://www.iaops.fr"
ALL_LANGS = ["fr", "en", "es", "de", "zh", "ja", "it", "pt"]
OTHER_LANGS = ["en", "es", "de", "zh", "ja", "it", "pt"]

UI_LABELS = {
    "en": ("Home", "Courses (26)", "Field Notes", "Sizing & TCO", "PDF Manual", "Open interactive version", "Course catalog", "Back to catalog", "Prev", "Next"),
    "es": ("Inicio", "Cursos (26)", "Field Notes", "Sizing & TCO", "Manual PDF", "Abrir versión interactiva", "Catálogo de cursos", "Volver al catálogo", "Anterior", "Siguiente"),
    "de": ("Start", "Kurse (26)", "Field Notes", "Sizing & TCO", "PDF-Handbuch", "Interaktive Version öffnen", "Kurskatalog", "Zurück zum Katalog", "Zurück", "Weiter"),
    "zh": ("首页", "课程 (26)", "Field Notes", "Sizing & TCO", "PDF 手册", "打开交互版本", "课程目录", "返回目录", "上一课", "下一课"),
    "ja": ("ホーム", "コース (26)", "Field Notes", "Sizing & TCO", "PDF マニュアル", "インタラクティブ版を開く", "コース一覧", "一覧へ戻る", "前へ", "次へ"),
    "it": ("Home", "Corsi (26)", "Field Notes", "Sizing & TCO", "Manuale PDF", "Apri versione interattiva", "Catalogo corsi", "Torna al catalogo", "Prec.", "Succ."),
    "pt": ("Início", "Cursos (26)", "Field Notes", "Sizing & TCO", "Manual PDF", "Abrir versão interativa", "Catálogo de cursos", "Voltar ao catálogo", "Anterior", "Próximo"),
}


def strip_tags(raw: str) -> str:
    txt = re.sub(r"<(script|style|svg)[^>]*>.*?</\1>", " ", raw, flags=re.S | re.I)
    txt = re.sub(r"<[^>]+>", " ", txt)
    txt = html.unescape(txt)
    return re.sub(r"\s+", " ", txt).strip()


def make_excerpt(raw: str, max_len: int = 158) -> str:
    m = re.search(r"<p\b[^>]*>(.*?)</p>", raw, flags=re.S | re.I)
    t = strip_tags(m.group(1)) if m else strip_tags(raw)
    if len(t) <= max_len:
        return t
    return t[: max_len - 1].rsplit(" ", 1)[0].rstrip(".,;:!?") + "…"


def course_url(lang: str, cid: str | None = None) -> str:
    if lang == "fr":
        return f"{BASE_URL}/cours/{cid}.html" if cid else f"{BASE_URL}/cours/index.html"
    return f"{BASE_URL}/{lang}/courses/{cid}.html" if cid else f"{BASE_URL}/{lang}/courses/index.html"


def hreflang_block(cid: str | None = None) -> str:
    lines = []
    for code in ALL_LANGS:
        lines.append(f'    <link rel="alternate" hreflang="{code}" href="{course_url(code, cid)}">')
    lines.append(f'    <link rel="alternate" hreflang="x-default" href="{course_url("fr", cid)}">')
    return "\n".join(lines)


def rewrite_links(content: str, valid_ids: set[str], prefix: str) -> str:
    def repl(m: re.Match) -> str:
        attrs = m.group(1)
        mid = re.search(r"""Educational\.loadCourse\(\s*['"]([^'"]+)['"]\s*\)""", attrs)
        if not mid or mid.group(1) not in valid_ids:
            return m.group(0)
        cleaned = re.sub(r"""\s*href=['"][^'"]*['"]""", "", attrs)
        cleaned = re.sub(r"""\s*onclick=['"][^'"]*['"]""", "", cleaned)
        return f'<a href="{quote(mid.group(1))}.html"{cleaned}>'

    out = re.sub(r"<a\b([^>]*Educational\.loadCourse\([^>]+)>", repl, content, flags=re.I)
    out = out.replace('href="#mlp-studio"', f'href="{prefix}#mlp-studio"')
    out = out.replace('href="#hardware-lab"', f'href="{prefix}#hardware-lab"')
    out = out.replace('href="#digital-twin"', f'href="{prefix}#digital-twin"')
    out = out.replace('href="#projects"', f'href="{prefix}#projects"')
    out = out.replace('href="#moe-on-premise"', f'href="{prefix}moe-on-premise.html"')
    out = re.sub(r'src="data/', f'src="{prefix}data/', out)
    out = re.sub(r'href="data/', f'href="{prefix}data/', out)
    return out


def build_lang_pages() -> list[str]:
    urls: list[str] = []
    prefix = "../../"
    for lang in OTHER_LANGS:
        courses = json.loads((ROOT / "config" / "i18n" / f"educational.{lang}.json").read_text(encoding="utf-8"))
        out_dir = ROOT / lang / "courses"
        out_dir.mkdir(parents=True, exist_ok=True)
        valid_ids = {c["id"] for c in courses}
        home_lbl, courses_lbl, notes_lbl, calc_lbl, pdf_lbl, open_int, cat_lbl, back_lbl, prev_lbl, next_lbl = UI_LABELS[lang]

        lang_switch = " · ".join(
            f'<a href="{course_url(code)}" style="{"color:#6fc3d4;font-weight:700;" if code == lang else ""}">{code.upper()}</a>'
            for code in ALL_LANGS
        )

        # Individual course pages
        for i, c in enumerate(courses):
            cid = c["id"]
            title = c["title"]
            ch_num = c.get("chapterNum", "CH")
            excerpt = make_excerpt(c.get("content", ""))
            canonical = course_url(lang, cid)
            urls.append(canonical)
            og_img = f"{BASE_URL}/api/og?title={quote(title)}&tag={quote(lang.upper() + ' · ' + ch_num)}&metric=iaops.fr"
            body = rewrite_links(c.get("content", ""), valid_ids, prefix)
            prev_c = courses[i - 1] if i > 0 else None
            next_c = courses[i + 1] if i + 1 < len(courses) else None
            nav_pn = (
                (f'<a class="seo-pn-link" href="{prev_c["id"]}.html">← {html.escape(prev_lbl)}: {html.escape(prev_c["title"])}</a>' if prev_c else "<span></span>")
                + (f'<a class="seo-pn-link" href="{next_c["id"]}.html">{html.escape(next_lbl)}: {html.escape(next_c["title"])} →</a>' if next_c else "<span></span>")
            )
            ld = {
                "@context": "https://schema.org",
                "@type": "TechArticle",
                "headline": title,
                "description": excerpt,
                "inLanguage": lang,
                "author": {"@type": "Person", "name": "Florian Bobo", "url": BASE_URL},
                "mainEntityOfPage": canonical,
            }
            doc = f"""<!DOCTYPE html>
<html lang="{lang}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{html.escape(title)} | IAOps ({lang.upper()})</title>
    <meta name="description" content="{html.escape(excerpt, quote=True)}">
    <link rel="icon" type="image/svg+xml" href="{prefix}favicon.svg">
    <link rel="canonical" href="{canonical}">
{hreflang_block(cid)}
    <meta property="og:type" content="article">
    <meta property="og:title" content="{html.escape(title, quote=True)}">
    <meta property="og:description" content="{html.escape(excerpt, quote=True)}">
    <meta property="og:image" content="{og_img}">
    <script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
    <script defer src="/_vercel/insights/script.js"></script>
    <link rel="stylesheet" href="{prefix}style/core.css?v=8.4">
    <link rel="stylesheet" href="{prefix}style/pedagogy-labs.css?v=8.3">
    <link rel="stylesheet" href="{prefix}style/theme.css?v=9.1">
    <link rel="stylesheet" href="{prefix}style/seo-page.css?v=8.6">
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" crossorigin="anonymous">
    <script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js" crossorigin="anonymous"></script>
</head>
<body class="seo-page">
    <header class="seo-topbar">
        <a href="{prefix}?lang={lang}" class="seo-brand">iaops<span>.fr</span></a>
        <nav class="seo-topbar-links" aria-label="Navigation">
            <a href="{prefix}?lang={lang}">{html.escape(home_lbl)}</a>
            <a href="index.html" class="active">{html.escape(courses_lbl)}</a>
            <a href="{prefix}notes/index.html">{html.escape(notes_lbl)}</a>
            <a href="{prefix}?lang={lang}#llm-calculator">{html.escape(calc_lbl)}</a>
            <a href="{prefix}books/iaops-manuel-{lang}.pdf" target="_blank" rel="noopener noreferrer">{html.escape(pdf_lbl)}</a>
        </nav>
    </header>
    <nav class="seo-bottom-nav" aria-label="Mobile navigation">
        <a href="{prefix}?lang={lang}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg><span>{html.escape(home_lbl)}</span></a>
        <a href="index.html" class="active"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z"/><path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z"/></svg><span>{html.escape(courses_lbl)}</span></a>
        <a href="{prefix}notes/index.html"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg><span>{html.escape(notes_lbl)}</span></a>
        <a href="{prefix}?lang={lang}#llm-calculator"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><line x1="8" y1="7" x2="16" y2="7"/><line x1="8" y1="12" x2="16" y2="12"/></svg><span>{html.escape(calc_lbl)}</span></a>
        <a href="{prefix}?lang={lang}#digital-twin"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span>AI</span></a>
    </nav>
    <main class="seo-container">
        <nav class="seo-breadcrumb"><a href="{prefix}?lang={lang}">{html.escape(home_lbl)}</a><span>/</span><a href="index.html">{html.escape(cat_lbl)}</a><span>/</span><span>{html.escape(title)}</span></nav>
        <article class="seo-article glass-panel">
            <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px;font-size:0.78rem;color:#94a3b8;">
                <span>{html.escape(ch_num)} · {html.escape(c.get("chapterTitle", ""))}</span>
                <span><a href="{prefix}?lang={lang}#educational/{quote(cid)}" style="color:#6fc3d4;">{html.escape(open_int)} →</a></span>
            </div>
            <h1>{html.escape(title)}</h1>
            {body}
            <div class="edu-prev-next">{nav_pn}</div>
        </article>
        <footer class="seo-footer">
            <p><a href="index.html">← {html.escape(back_lbl)}</a> · {lang_switch}</p>
        </footer>
    </main>
    <script>
    document.addEventListener('DOMContentLoaded', function() {{
        if (!window.katex) return;
        document.querySelectorAll('.math-tex').forEach(function(el) {{
            try {{ katex.render(el.getAttribute('data-tex') || el.textContent, el, {{ displayMode: el.classList.contains('math-display'), throwOnError: false }}); }} catch (_) {{}}
        }});
    }});
    </script>
</body>
</html>
"""
            (out_dir / f"{cid}.html").write_text(doc, encoding="utf-8")

        # Catalog index page
        idx_canonical = course_url(lang)
        urls.append(idx_canonical)
        list_items = "".join(
            f'<li style="margin:6px 0;"><a href="{c["id"]}.html" style="color:#e2e8f0;text-decoration:none;"><strong>{html.escape(c["title"])}</strong></a> <span style="color:#64748b;font-size:0.82rem;">· {html.escape(c.get("chapterNum", ""))}</span></li>'
            for c in courses
        )
        idx_doc = f"""<!DOCTYPE html>
<html lang="{lang}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{html.escape(cat_lbl)} — IAOps ({lang.upper()})</title>
    <meta name="description" content="26 AI &amp; MLOps technical courses by Florian Bobo ({lang.upper()}).">
    <link rel="icon" type="image/svg+xml" href="{prefix}favicon.svg">
    <link rel="canonical" href="{idx_canonical}">
{hreflang_block(None)}
    <link rel="stylesheet" href="{prefix}style/core.css?v=8.4">
    <link rel="stylesheet" href="{prefix}style/theme.css?v=9.1">
    <link rel="stylesheet" href="{prefix}style/seo-page.css?v=8.6">
    <script defer src="/_vercel/insights/script.js"></script>
</head>
<body class="seo-page">
    <header class="seo-topbar">
        <a href="{prefix}?lang={lang}" class="seo-brand">iaops<span>.fr</span></a>
        <nav class="seo-topbar-links" aria-label="Navigation">
            <a href="{prefix}?lang={lang}">{html.escape(home_lbl)}</a>
            <a href="{prefix}notes/index.html">{html.escape(notes_lbl)}</a>
            <a href="{prefix}?lang={lang}#llm-calculator">{html.escape(calc_lbl)}</a>
            <a href="{prefix}books/iaops-manuel-{lang}.pdf" target="_blank" rel="noopener noreferrer">{html.escape(pdf_lbl)}</a>
        </nav>
    </header>
    <nav class="seo-bottom-nav" aria-label="Mobile navigation">
        <a href="{prefix}?lang={lang}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg><span>{html.escape(home_lbl)}</span></a>
        <a href="index.html" class="active"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z"/><path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z"/></svg><span>{html.escape(courses_lbl)}</span></a>
        <a href="{prefix}notes/index.html"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg><span>{html.escape(notes_lbl)}</span></a>
        <a href="{prefix}?lang={lang}#llm-calculator"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><line x1="8" y1="7" x2="16" y2="7"/><line x1="8" y1="12" x2="16" y2="12"/></svg><span>{html.escape(calc_lbl)}</span></a>
        <a href="{prefix}?lang={lang}#digital-twin"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span>AI</span></a>
    </nav>
    <main class="seo-container">
        <div class="seo-catalog-header">
            <h1>{html.escape(cat_lbl)} ({lang.upper()})</h1>
            <p>{lang_switch}</p>
        </div>
        <div class="glass-panel"><ul style="list-style:none;padding:0;margin:0;columns:1;">{list_items}</ul></div>
        <div class="seo-cta-bar"><a class="seo-cta-btn" href="{prefix}books/iaops-manuel-{lang}.pdf" target="_blank" rel="noopener noreferrer">{html.escape(pdf_lbl)} →</a></div>
    </main>
</body>
</html>
"""
        (out_dir / "index.html").write_text(idx_doc, encoding="utf-8")

    print(f"Generated {len(urls)} translated static course/catalog pages across {len(OTHER_LANGS)} languages")
    return urls


def build_llms_files(fr_courses: list[dict], notes: list[dict]) -> None:
    graph = json.loads((ROOT / "data" / "knowledge-graph.json").read_text(encoding="utf-8"))
    lines = [
        "# IAOps.fr — Florian Bobo (Tech Lead IA & MLOps)",
        "",
        "> Technical portal focused on first-principles AI, MLOps, LLM inference optimization, CPU/GPU architecture, and local agentic systems. Available in 8 languages (FR, EN, ES, DE, ZH, JA, IT, PT).",
        "",
        "## Core Tools & Benchmarks",
        f"- [Digital Twin + GraphRAG Chat]({BASE_URL}/#digital-twin): Real-time GraphRAG (69 nodes, 88 edges) + live IAOps telemetry (TTFT, decode tok/s, mWh estimate).",
        f"- [LLM Sizing, Roofline & FinOps Calculator]({BASE_URL}/#llm-calculator): Shareable VRAM (weights + GQA KV-cache), log-log Roofline chart, and Cloud vs On-Prem break-even.",
        f"- [MoE On Premise Benchmark]({BASE_URL}/moe-on-premise.html): Mistral 5 Nano (95.2B MoE, 6.7B active) running at 31.7 tok/s on 8 GB VRAM + 64 GB RAM.",
        f"- [MLP Studio]({BASE_URL}/#mlp-studio): From-scratch neural network simulator (Swish, Adam, L1 pruning, weight heatmap).",
        f"- [CPU vs GPU Hardware Lab]({BASE_URL}/#hardware-lab): Visual comparison of SIMT parallelism, GEMM, shaders, and warp divergence.",
        f"- [Field Notes & Benchmarks]({BASE_URL}/notes/index.html): Measured engineering write-ups.",
        f"- [Knowledge Graph JSON]({BASE_URL}/data/knowledge-graph.json): Static GraphRAG schema ({len(graph['nodes'])} nodes, {len(graph['edges'])} edges).",
        f"- [PDF Reference Manual (8 languages)]({BASE_URL}/books/iaops-manuel-en.pdf): 80-page typeset manual with vector diagrams & KaTeX math.",
        "",
        "## Field Notes",
    ]
    for n in notes:
        lines.append(f"- [{n['title']}]({BASE_URL}/notes/{n['slug']}.html): {n['summary']}")
    lines.extend(["", "## 26 Courses (FR & EN)"])
    for c in fr_courses:
        lines.append(f"- [{c['title']}]({BASE_URL}/cours/{c['id']}.html) · [EN]({BASE_URL}/en/courses/{c['id']}.html)")
    (ROOT / "llms.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")

    # llms-full.txt (dense summary of all courses + notes + graph concepts)
    full = list(lines)
    full.extend(["", "## GraphRAG Node Summaries"])
    for node in graph["nodes"]:
        full.append(f"- [{node['type']}] {node.get('label_en', node['label'])} (`{node['id']}`): {node.get('summary_en', node['summary'])}")
    full.extend(["", "## Course Excerpts"])
    for c in fr_courses:
        full.append(f"### {c['title']} ({c['id']})")
        full.append(strip_tags(c.get("content", ""))[:600])
        full.append("")
    (ROOT / "llms-full.txt").write_text("\n".join(full) + "\n", encoding="utf-8")
    print("Generated llms.txt and llms-full.txt")


def build_rss(notes: list[dict], fr_courses: list[dict]) -> None:
    items = []
    for n in notes:
        items.append(f"""  <item>
    <title>{html.escape(n['title'])}</title>
    <link>{BASE_URL}/notes/{n['slug']}.html</link>
    <guid>{BASE_URL}/notes/{n['slug']}.html</guid>
    <description>{html.escape(n['summary'])}</description>
    <pubDate>{formatdate(usegmt=True)}</pubDate>
  </item>""")
    for c in fr_courses[:8]:
        excerpt = make_excerpt(c.get("content", ""), 200)
        items.append(f"""  <item>
    <title>{html.escape(c['title'])}</title>
    <link>{BASE_URL}/cours/{c['id']}.html</link>
    <guid>{BASE_URL}/cours/{c['id']}.html</guid>
    <description>{html.escape(excerpt)}</description>
    <pubDate>{formatdate(usegmt=True)}</pubDate>
  </item>""")
    rss = f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>IAOps.fr — Florian Bobo</title>
  <link>{BASE_URL}/</link>
  <description>Engineering Field Notes, LLM benchmarks, Roofline calculator, and 26 AI/MLOps courses.</description>
  <language>fr</language>
{chr(10).join(items)}
</channel>
</rss>
"""
    (ROOT / "feed.xml").write_text(rss, encoding="utf-8")
    print("Generated feed.xml")


def build_sitemap(extra_urls: list[str], note_slugs: list[str], fr_courses: list[dict]) -> None:
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
        "  <url>",
        f"    <loc>{BASE_URL}/</loc>",
        "    <changefreq>weekly</changefreq>",
        "    <priority>1.0</priority>",
    ]
    for code in ALL_LANGS:
        href = f"{BASE_URL}/" if code == "fr" else f"{BASE_URL}/?lang={code}"
        lines.append(f'    <xhtml:link rel="alternate" hreflang="{code}" href="{href}"/>')
    lines.append(f'    <xhtml:link rel="alternate" hreflang="x-default" href="{BASE_URL}/"/>')
    lines.append("  </url>")

    fixed = [
        (f"{BASE_URL}/moe-on-premise.html", "monthly", "0.9"),
        (f"{BASE_URL}/cours/index.html", "weekly", "0.9"),
        (f"{BASE_URL}/notes/index.html", "weekly", "0.9"),
        *[(f"{BASE_URL}/notes/{s}.html", "monthly", "0.85") for s in note_slugs],
        *[(f"{BASE_URL}/books/iaops-manuel-{code}.pdf", "monthly", "0.6") for code in ALL_LANGS],
        *[(f"{BASE_URL}/cours/{c['id']}.html", "monthly", "0.8") for c in fr_courses],
        *[(u, "monthly", "0.75") for u in extra_urls],
    ]
    for loc, freq, prio in fixed:
        lines.extend([
            "  <url>",
            f"    <loc>{loc}</loc>",
            f"    <changefreq>{freq}</changefreq>",
            f"    <priority>{prio}</priority>",
            "  </url>",
        ])
    lines.append("</urlset>")
    (ROOT / "sitemap.xml").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Generated sitemap.xml ({len(fixed) + 1} URLs)")


def main() -> None:
    fr_courses = json.loads((ROOT / "config" / "educational.json").read_text(encoding="utf-8"))
    notes = [json.loads(p.read_text(encoding="utf-8")) for p in sorted((ROOT / "content" / "notes").glob("*.json"))]
    extra_urls = build_lang_pages()
    build_llms_files(fr_courses, notes)
    build_rss(notes, fr_courses)
    build_sitemap(extra_urls, [n["slug"] for n in notes], fr_courses)


if __name__ == "__main__":
    main()
