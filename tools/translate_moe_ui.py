#!/usr/bin/env python3
"""
Extrait et traduit toutes les chaînes statiques et dynamiques de MoE On Premise
(HTML, SVG, data-label, aria-label, title et script/moe-on-premise.js) ainsi que
les nouveaux libellés UI vers config/i18n/ui.<lang>.json (7 langues cibles).
"""
from __future__ import annotations

import html as html_mod
import json
import re
import time
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
I18N_DIR = ROOT / "config" / "i18n"
CACHE_PATH = ROOT / "tools" / "i18n_cache_moe.json"

TARGETS = {
    "en": "en",
    "es": "es",
    "de": "de",
    "zh": "zh-CN",
    "ja": "ja",
    "it": "it",
    "pt": "pt",
}

SKIP_TAGS = {"script", "style", "noscript", "pre", "code", "kbd", "samp", "textarea"}
TRANSLATABLE_ATTRS = {"placeholder", "title", "aria-label", "alt", "data-tooltip", "data-label"}


class MoeTextExtractor(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skip_depth = 0
        self.strings: set[str] = set()

    def handle_starttag(self, tag, attrs):
        if tag in SKIP_TAGS:
            self.skip_depth += 1
            return
        if self.skip_depth > 0:
            return
        for name, value in attrs:
            if name in TRANSLATABLE_ATTRS and value:
                s = normalize(value)
                if needs_translation(s):
                    self.strings.add(s)

    def handle_endtag(self, tag):
        if tag in SKIP_TAGS and self.skip_depth > 0:
            self.skip_depth -= 1

    def handle_data(self, data):
        if self.skip_depth > 0:
            return
        s = normalize(data)
        if needs_translation(s):
            self.strings.add(s)


def normalize(s: str) -> str:
    return re.sub(r"\s+", " ", html_mod.unescape(s).replace("\xa0", " ")).strip()


def needs_translation(s: str) -> bool:
    if not s:
        return False
    if not re.search(r"[A-Za-zÀ-ÿ]", s):
        return False
    # Ignore pure technical codes/names/units with no prose words
    if s in {
        "UD-IQ2_XXS", "UD-Q4_K_XL", "UD-Q8_K_XL", "VRAM", "RAM", "MoE", "MTP",
        "DDR4", "DDR5", "M Pro", "M Max", "M Ultra", "bash", "32K", "64K", "128K",
        "tok/s", "PC Linux", "Mac Apple Silicon", "RTX A4000 8 Go", "i9-11950H",
        "PolyStrata v0.2.20", "Mac Silicon",
    }:
        return False
    if re.fullmatch(r"[\d\s.,:%+/×−~·→()\-]+(tok/s|Go|GB|K|ms|s|min|M|B)?", s):
        return False
    return True


EXTRA_STRINGS = [
    # New UI labels from P2 / SEO
    "INDEX",
    "Catalogue complet indexable des 26 cours",
    "Version article (lien permanent) →",
    "Fiche de lecture & lien permanent →",
    "Chargement des projets...",
    "Coefficient du terme",
    "Fonction du terme",
    "Afficher ou masquer la liste des cours",
    "Télécharger le livre condensé (PDF)",
    # Static strings from script/moe-on-premise.js
    "2 bits : tient dans 32 Go de RAM, qualité en retrait.",
    "4 bits : la version que j'ai testée.",
    "Couches denses en BF16 : demande au moins 12 Go de VRAM.",
    "Ne démarre pas",
    "Tourne, mais lentement",
    "Tourne, marge serrée",
    "Tourne confortablement",
    "Le modèle tient entièrement en mémoire unifiée.",
    "Attendu :",
    "10 à 15 min (1re fois)",
    "20 à 30 min (1re fois)",
    "15 à 25 min",
    "20 à 30 min",
    "1 à 3 min",
    "2 min",
    "10 s",
    "Installer les outils de compilation Apple",
    "À faire une seule fois (Xcode complet n'est pas nécessaire).",
    "Outils en ligne de commande installés.",
    "Cloner PolyStrata",
    "Récupère le dépôt officiel dans un dossier local.",
    "Compiler le moteur Metal et télécharger le modèle",
    "Démarrer le serveur local",
    "Le premier chargement prend une à trois minutes. Les suivants ne prennent que quelques secondes.",
    "Vérifier que l'API répond",
    "Le serveur expose une API compatible OpenAI sur le port 8080 et une interface web sur http://127.0.0.1:8080/.",
    "Une réponse JSON contenant le texte généré.",
    "Je n'ai pas testé sur Mac : les commandes suivent la documentation de PolyStrata.",
    "Ajouter un swap de 16 Go (filet de sécurité)",
    "Évite que Linux coupe le processus si la RAM sature pendant le chargement initial. Passez cette étape si vous en avez déjà un (swapon --show).",
    "16G actifs dans la sortie de swapon --show.",
    "Installer, télécharger et configurer",
    "STRATA_UV=1 utilise uv pour éviter d'installer python3-venv. Si vous relancez setup.sh plus tard, relancez aussi la commande python3.",
    "Le premier chargement prend une à trois minutes et peut figer le bureau le temps de lire le modèle. Les suivants prennent quelques secondes.",
    "Ouvrez http://127.0.0.1:8080/ dans votre navigateur pour suivre l'état, ou testez directement l'API compatible OpenAI :",
    "Mémoire unifiée",
    "Disque SSD",
    "VRAM (GPU)",
    "Cache disque",
    "RAM",
    "RAM (libre)",
    "Copier",
    "Copié",
    "Erreur",
]

EXTRA_PATTERNS = [
    "Il manque de la mémoire unifiée pour cette version ({0} Go). Essayez UD-IQ2_XXS.",
    "Il manque de la mémoire unifiée pour cette version ({0} Go).",
    "Le cœur du modèle et le cache KV demandent environ {0} Go de VRAM ; la carte en a {1}. Essayez UD-IQ2_XXS.",
    "Le cœur du modèle et le cache KV demandent environ {0} Go de VRAM ; la carte en a {1}.",
    "Environ {0} Go d'experts seraient relus depuis le disque à chaque appel. Avec UD-IQ2_XXS (25 Go), tout tiendrait en mémoire.",
    "Environ {0} Go d'experts seraient relus depuis le disque à chaque appel.",
    "Seuls {0} % des experts tiennent en VRAM ; le reste est calculé par le CPU. La vitesse dépend surtout de la bande passante de votre RAM.",
    "{0} % des experts en VRAM, le reste en RAM.",
    "Compile le moteur pour Apple Silicon puis télécharge les {0} Go du modèle (reprise automatique si coupure).",
    "Compile le moteur CUDA pour votre GPU (~5 min), télécharge {0} Go (reprise auto), puis ajoute le plafond de {1} Go de RAM et le cache KV q8_0 au JSON généré.",
    "Compile le moteur CUDA pour votre GPU (~5 min), télécharge {0} Go (reprise auto), puis active le cache KV q8_0 (aucun plafond RAM requis avec {1} Go).",
    "All set. Script généré : {0}",
    "All set. + options ajoutées dans {0}",
    "Mac · {0} Go unifiés · {1} · {2}",
    "PC Linux · {0} Go VRAM · {1} Go RAM · {2} · {3}",
    "~{0} Go libres (NVMe)",
    "~{0} Go sur {1}",
    "{0} Go sur {1}",
    "RAM (plafond {0} Go)",
    "{0} à {1} tok/s",
    "{0} min {1} s",
    "{0} min",
    "{0} s",
]

# Post-translation technical term fixes
TERM_FIXES = {
    "en": [("heart", "core"), ("Heart", "Core"), ("trunk", "backbone")],
    "es": [("corazón", "núcleo"), ("Corazón", "Núcleo")],
    "de": [("Herz", "Kern"), ("herz", "kern")],
    "it": [("cuore", "nucleo"), ("Cuore", "Nucleo")],
    "pt": [("coração", "núcleo"), ("Coração", "Núcleo")],
}


def gt_translate(text: str, target: str) -> str:
    # Protect placeholders {0}, {1}... with __PH0__, __PH1__
    protected = re.sub(r"\{(\d+)\}", lambda m: f"__PH{m.group(1)}__", text)
    url = (
        "https://translate.googleapis.com/translate_a/single"
        f"?client=gtx&sl=fr&tl={urllib.parse.quote(target)}&dt=t&q={urllib.parse.quote(protected)}"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
                out = "".join(part[0] for part in payload[0] if part and part[0])
                out = re.sub(r"__\s*PH\s*(\d+)\s*__", lambda m: "{" + m.group(1) + "}", out, flags=re.I)
                return out.strip()
        except Exception:
            if attempt == 2:
                raise
            time.sleep(0.8 * (attempt + 1))
    return text


def translate_batch(items: list[str], lang_code: str, gt_code: str, cache: dict) -> dict[str, str]:
    results: dict[str, str] = {}
    todo: list[str] = []
    for s in items:
        ck = f"{lang_code}\x00{s}"
        if ck in cache:
            results[s] = cache[ck]
        else:
            todo.append(s)

    if not todo:
        return results

    # Pack into batches joined by a delimiter line unlikely to be altered
    sep = "\n###SEP###\n"
    batch: list[str] = []
    batch_len = 0
    batches: list[list[str]] = []
    for s in todo:
        if batch and batch_len + len(s) + len(sep) > 1400:
            batches.append(batch)
            batch = []
            batch_len = 0
        batch.append(s)
        batch_len += len(s) + len(sep)
    if batch:
        batches.append(batch)

    for b in batches:
        joined = sep.join(b)
        translated = gt_translate(joined, gt_code)
        parts = re.split(r"\s*###\s*SEP\s*###\s*", translated)
        if len(parts) == len(b):
            for src, tr in zip(b, parts):
                tr_clean = tr.strip()
                for a, r in TERM_FIXES.get(lang_code, []):
                    tr_clean = tr_clean.replace(a, r)
                results[src] = tr_clean
                cache[f"{lang_code}\x00{src}"] = tr_clean
        else:
            # Fallback one by one
            for src in b:
                tr_clean = gt_translate(src, gt_code)
                for a, r in TERM_FIXES.get(lang_code, []):
                    tr_clean = tr_clean.replace(a, r)
                results[src] = tr_clean
                cache[f"{lang_code}\x00{src}"] = tr_clean
                time.sleep(0.05)
        time.sleep(0.12)

    return results


def main():
    index_html = (ROOT / "index.html").read_text(encoding="utf-8")
    m = re.search(r'(<section id="moe-on-premise".*?</section>)', index_html, re.S)
    if not m:
        raise RuntimeError("Section #moe-on-premise introuvable dans index.html")

    extractor = MoeTextExtractor()
    extractor.feed(m.group(1))
    all_strings = sorted(extractor.strings | set(EXTRA_STRINGS))
    print(f"MoE + UI strings collected: {len(all_strings)}, patterns: {len(EXTRA_PATTERNS)}")

    cache = json.loads(CACHE_PATH.read_text(encoding="utf-8")) if CACHE_PATH.exists() else {}

    for lang, gt_code in TARGETS.items():
        ui_path = I18N_DIR / f"ui.{lang}.json"
        ui = json.loads(ui_path.read_text(encoding="utf-8"))
        strings_map = ui.setdefault("strings", {})
        patterns_list = ui.setdefault("patterns", [])
        existing_patterns = {p["fr"] for p in patterns_list}

        missing_s = [s for s in all_strings if s not in strings_map]
        missing_p = [p for p in EXTRA_PATTERNS if p not in existing_patterns]
        print(f"  [{lang}] translating {len(missing_s)} strings + {len(missing_p)} patterns...")

        if missing_s:
            tr_s = translate_batch(missing_s, lang, gt_code, cache)
            strings_map.update(tr_s)

        if missing_p:
            tr_p = translate_batch(missing_p, lang, gt_code, cache)
            for p_fr in missing_p:
                p_tr = tr_p[p_fr]
                exp = sorted(re.findall(r"\{\d+\}", p_fr))
                got = sorted(re.findall(r"\{\d+\}", p_tr))
                if exp != got:
                    print(f"    [!] Placeholder mismatch ({lang}): {p_fr!r} -> {p_tr!r} (retrying single)")
                    p_tr = gt_translate(p_fr, gt_code)
                    got = sorted(re.findall(r"\{\d+\}", p_tr))
                if exp == got:
                    patterns_list.append({"fr": p_fr, "tr": p_tr})
                else:
                    print(f"    [SKIP] Could not preserve placeholders for {lang}: {p_fr!r}")

        # Sort patterns longest literal first to prevent greedy regex collisions
        patterns_list.sort(key=lambda item: -len(re.sub(r"\{\d+\}", "", item["fr"])))

        ui_path.write_text(json.dumps(ui, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        CACHE_PATH.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
        print(f"  [{lang}] saved -> {len(strings_map)} strings, {len(patterns_list)} patterns")


if __name__ == "__main__":
    main()
