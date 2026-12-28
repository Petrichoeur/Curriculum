#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Génère tools/book_i18n.json contenant l'habillage multilingue (8 langues)
du Manuel de Référence IA & IAOps : couverture, préface, sommaire,
intercalaires de parties, encadrés de synthèse (remplaçant les simulateurs),
note MLP Studio, conclusion et glossaire.

Protège automatiquement les balises HTML et les formules LaTeX ($...$, $$...$$)
avant traduction pour garantir 0 formule corrompue.
"""

import concurrent.futures
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_FILE = REPO_ROOT / "tools" / "book_i18n.json"
LANGS = ["fr", "en", "es", "de", "zh", "ja", "it", "pt"]
GT_LANG = {
    "en": "en",
    "es": "es",
    "de": "de",
    "zh": "zh-CN",
    "ja": "ja",
    "it": "it",
    "pt": "pt",
}

FR_BOOK = {
    "meta": {
        "doc_title": "Manuel de Référence IA & IAOps",
        "running_header": "MANUEL DE RÉFÉRENCE IA & IAOPS · IAOPS.FR",
        "cover_tag": "GUIDE TECHNIQUE & INGÉNIERIE SYSTÈMES",
        "cover_title": "MANUEL DE RÉFÉRENCE\nIA & IAOPS",
        "cover_subtitle": "Des probabilités fondamentales et la théorie VC aux systèmes agentiques et à la physique du silicium",
        "cover_author": "Florian Bobo · Tech Lead IA & MLOps",
        "cover_modules_label": "Synthèse des 26 modules techniques illustrés",
        "cover_site": "iaops.fr · Édition 2026",
        "cf_label": "cf.",
        "module_label": "Module",
        "toc_title": "Sommaire",
        "recap_title": "Points essentiels pour l'ingénieur",
        "recap_items": [
            "<strong>Fondement :</strong> comprendre le mécanisme causal sous-jacent plutôt que d'appliquer une heuristique.",
            "<strong>Goulot d'étranglement :</strong> identifier si la limite vient du calcul (compute-bound), de la mémoire (memory-bound) ou des données.",
            "<strong>Validation terrain :</strong> vérifier chaque hypothèse avec des métriques reproductibles et des tests hors distribution.",
        ],
    },
    "preface": {
        "title": "À propos de ce manuel",
        "lead": "Ce guide rassemble l'intégralité des 26 modules techniques du référentiel IA & IAOps publié sur iaops.fr. Il est conçu comme un support de référence autonome, imprimable et structuré, allant des fondations mathématiques jusqu'à l'architecture des systèmes agentiques et du matériel GPU.",
        "box_title": "Fil conducteur",
        "box_p1": "Beaucoup de ressources sur l'intelligence artificielle tombent dans l'un de deux excès : un formalisme théorique déconnecté des contraintes d'exécution, ou des tutoriels d'API vite obsolètes.",
        "box_p2": "L'objectif de ce manuel est de maintenir la <strong>continuité physique et causale</strong> entre les couches : comment une loi statistique (théorème central limite, dimension VC) encadre la généralisation, comment la bande passante mémoire HBM dimensionne un KV Cache, et pourquoi la fiabilité d'un agent autonome repose sur une sandbox déterministe plutôt que sur le seul prompt engineering.",
        "structure_title": "Organisation du manuel",
        "interactive_note": "Les simulateurs interactifs évoqués dans certains chapitres sont accessibles en ligne sur iaops.fr. Dans cette édition PDF, ils sont remplacés par des schémas vectoriels et des tableaux de synthèse prêts pour la consultation hors ligne.",
        "footer_note": "Florian Bobo — Tech Lead IA & MLOps · iaops.fr · Édition 2026. Tous droits réservés.",
    },
    "part_intros": {
        "ch1_stats": {
            "num": "PARTIE I",
            "title": "Fondations Statistiques, Probabilités & Complexité",
            "short": "Lois de probabilité, TCL, Weibull et théorie VC (4 modules)",
            "intro": [
                "L'apprentissage automatique repose sur trois siècles de probabilités, de statistique inférentielle et d'analyse du risque. Avant d'entraîner un modèle ou d'exploiter un LLM en production, il est indispensable de comprendre les lois qui gouvernent l'incertitude et la dispersion du signal.",
                "Cette première partie pose les bases : le Théorème Central Limite, la géométrie de la loi normale pour la détection d'anomalies, la loi de Weibull pour la fiabilité matérielle (AIOps), et la théorie de Vapnik-Chervonenkis (dimension VC) qui formalise la différence entre généralisation et mémorisation.",
            ],
        },
        "ch2_ml": {
            "num": "PARTIE II",
            "title": "Machine Learning Classique & Deep Learning",
            "short": "Perceptron, MLP, méthodes ensemblistes, Data Shift et entraînement (6 modules)",
            "intro": [
                "Passer de la programmation par règles explicites à l'apprentissage automatique consiste à laisser l'algorithme ajuster ses paramètres à partir d'exemples. Cette approche impose toutefois de maîtriser la capacité du modèle, le biais, la variance et la dérive des données dans le temps.",
                "Cette deuxième partie couvre l'apprentissage supervisé dans son ensemble : du Perceptron et ses limites linéaires jusqu'aux réseaux multicouches (MLP), aux forêts aléatoires, au gradient boosting, aux algorithmes évolutionnaires, à la surveillance du Data Shift et au cycle Forward-Loss-Backpropagation.",
            ],
        },
        "ch3_archi": {
            "num": "PARTIE III",
            "title": "Représentations Vectorielles & Architectures Séquentielles",
            "short": "RNN/LSTM, Embeddings et architecture Transformer (3 modules)",
            "intro": [
                "Le langage naturel, le code source, les séries temporelles et la télémétrie serveur sont des séquences où l'ordre des éléments porte une grande partie du sens. Les traiter efficacement exige de conserver le contexte sans subir la disparition du gradient.",
                "Cette troisième partie retrace l'évolution des architectures séquentielles : des réseaux récurrents (RNN/LSTM) aux espaces vectoriels continus (Embeddings), jusqu'à la rupture du Transformer fondée sur l'attention multi-têtes et la parallélisation complète.",
            ],
        },
        "ch4_llm": {
            "num": "PARTIE IV",
            "title": "Grands Modèles de Langage (LLM) & Ingénierie d'Inférence",
            "short": "LLM, KV Cache, serveurs d'inférence, distillation et limites cognitives (5 modules)",
            "intro": [
                "À l'échelle de milliards de paramètres, l'enjeu industriel se déplace rapidement vers l'inférence : latence par token, bande passante mémoire (VRAM/HBM), débit concurrent et coût énergétique par requête.",
                "Cette quatrième partie détaille le fonctionnement interne des LLM : prédiction autorégressive, optimisation par KV Cache, serveurs modernes (Continuous Batching, PagedAttention), distillation de modèles et analyse rigoureuse de l'illusion de conscience algorithmique.",
            ],
        },
        "ch5_agents": {
            "num": "PARTIE V",
            "title": "Systèmes Agentiques, Protocoles & Nouvelles Architectures",
            "short": "LLM Router, agents, Harness de sécurité, MCP, JEPA et System One (6 modules)",
            "intro": [
                "Un LLM isolé reste limité à sa fenêtre de contexte statique. Pour agir de manière utile et sûre dans un système d'information, il doit être routé, outillé, isolé dans une sandbox et supervisé par des mécanismes déterministes.",
                "Cette cinquième partie aborde le routage multi-modèles (LLM Router), l'orchestration agentique, le Harness de sécurité et la validation humaine (HITL), le protocole MCP (Model Context Protocol), ainsi que les approches post-LLM comme JEPA et les modèles System One.",
            ],
        },
        "ch6_hardware": {
            "num": "PARTIE VI",
            "title": "Physique du Silicium, Accélérateurs & Éco-conception",
            "short": "Architectures CPU vs GPU et sobriété numérique Green AI (2 modules)",
            "intro": [
                "Tout modèle d'intelligence artificielle s'exécute sur du silicium réel soumis aux limites de bande passante mémoire, de dissipation thermique et de consommation électrique.",
                "Cette dernière partie relie le logiciel au matériel : comparaison architecturale CPU/GPU (latence vs parallélisme massif SIMT), hiérarchie mémoire et leviers concrets de sobriété (quantification INT8/INT4, dimensionnement adapté et empreinte carbone).",
            ],
        },
    },
    "studio_note": {
        "badge": "OUTIL INTERACTIF EN LIGNE",
        "title": "Expérimenter avec le MLP Studio",
        "text": "Le studio interactif permettant de manipuler les couches cachées, le taux d'apprentissage, la régularisation et les frontières de décision en temps réel est disponible sur iaops.fr.",
    },
    "simulator_replacements": {
        "proba_fondamentales": {
            "badge": "SYNTHÈSE EXPÉRIMENTALE",
            "title": "Convergence empirique du Théorème Central Limite",
            "intro": "On tire des variables indépendantes issues d'une loi uniforme continue $X \\sim \\mathcal{U}(0, 1)$ (moyenne $\\mu = 0.5$, variance $\\sigma^2 = \\frac{1}{12} \\approx 0.0833$). La moyenne empirique $\\bar{X}_N = \\frac{1}{N}\\sum_{i=1}^N X_i$ se concentre rapidement vers une loi normale lorsque $N$ augmente.",
            "headers": ["Taille $N$", "Forme de la distribution", "Écart-type $\\sigma / \\sqrt{N}$", "Observation"],
            "rows": [
                ["$N = 1$", "Uniforme plate sur $[0, 1]$", "$0.2887$", "Aucune concentration centrale ; toutes les valeurs sont équiprobables."],
                ["$N = 5$", "Triangulaire / pré-gaussienne", "$0.1291$", "Formation d'un pic central et amincissement des queues."],
                ["$N = 30$", "Quasi-gaussienne symétrique", "$0.0527$", "Approximation normale fiable pour l'inférence usuelle."],
                ["$N = 500$", "Gaussienne très étroite", "$0.0129$", "Concentration marquée autour de la moyenne réelle $\\mu = 0.5$."],
            ],
            "conclusion": "À retenir : dès $N \\ge 30$, la moyenne de tirages indépendants suit de près une loi normale, ce qui autorise le calcul d'intervalles de confiance robustes.",
            "svg_caption": "Illustration de la convergence du Théorème Central Limite pour une loi uniforme sur [0, 1].",
        },
        "loi_normale": {
            "badge": "RÈGLE D'INGÉNIERIE",
            "title": "Intervalles de confiance et détection d'anomalies (68 – 95 – 99.7)",
            "intro": "En surveillance de production (AIOps), la loi normale $\\mathcal{N}(\\mu, \\sigma^2)$ sert de repère pour qualifier les écarts via le score standardisé $Z = \\frac{x - \\mu}{\\sigma}$.",
            "headers": ["Intervalle autour de $\\mu$", "Population couverte", "Taux hors intervalle", "Usage opérationnel"],
            "rows": [
                ["$[\\mu - 1\\sigma, \\mu + 1\\sigma]$", "$68.27\\%$", "$31.73\\%$ (1 sur 3)", "Fluctuation normale au quotidien."],
                ["$[\\mu - 2\\sigma, \\mu + 2\\sigma]$", "$95.45\\%$", "$4.55\\%$ (1 sur 22)", "Seuil d'avertissement (warning)."],
                ["$[\\mu - 3\\sigma, \\mu + 3\\sigma]$", "$99.73\\%$", "$0.27\\%$ (1 sur 370)", "Seuil d'alerte critique."],
                ["$[\\mu - 6\\sigma, \\mu + 6\\sigma]$", "$99.9999998\\%$", "$3.4$ par million", "Exigence Six Sigma (systèmes critiques)."],
            ],
            "conclusion": "Limite méthodologique : sur des signaux à queues épaisses (pannes en cascade, rafales réseau), compléter le Z-score par des méthodes non paramétriques (IQR, Isolation Forest).",
            "svg_caption": "Courbe de Gauss standardisée et répartition des probabilités selon l'écart-type σ.",
        },
        "loi_weibull": {
            "badge": "GRILLE FIABILISTE",
            "title": "Diagnostic des défaillances matérielles selon le paramètre $\\beta$",
            "intro": "La fonction de risque de Weibull $\\lambda(t) = \\frac{\\beta}{\\eta} \\left(\\frac{t}{\\eta}\\right)^{\\beta - 1}$ distingue la phase de vie d'un parc serveur ou d'un cluster GPU.",
            "headers": ["Paramètre $\\beta$", "Évolution du risque $\\lambda(t)$", "Phase de la courbe en baignoire", "Action recommandée"],
            "rows": [
                ["$\\beta < 1$ ($\\approx 0.5$)", "Décroissant", "Mortalité infantile (défauts initiaux)", "Renforcer le burn-in test avant mise en production."],
                ["$\\beta = 1$", "Constant ($1/\\eta$)", "Vie utile (chocs aléatoires sans mémoire)", "Pas de remplacement préventif basé sur l'âge ; prévoir la redondance."],
                ["$\\beta > 1$ ($\\approx 2.5 - 4$)", "Croissant", "Usure thermique ou mécanique", "Planifier la maintenance prédictive avant la hausse rapide du risque."],
            ],
            "conclusion": "Indicateur clé : le temps moyen avant panne s'exprime par $\\text{MTTF} = \\eta \\cdot \\Gamma\\left(1 + \\frac{1}{\\beta}\\right)$.",
            "svg_caption": "Les trois régimes de la fonction de risque de Weibull (courbe en baignoire).",
        },
        "vc_dimension": {
            "badge": "SYNTHÈSE GÉOMÉTRIQUE",
            "title": "Capacité de pulvérisation et séparabilité linéaire",
            "intro": "La dimension VC d'une famille d'hypothèses $\\mathcal{H}$ est le nombre maximal $N$ de points qu'elle peut étiqueter selon toutes les $2^N$ combinaisons possibles.",
            "headers": ["Modèle", "Points testés $N$", "Combinaisons", "Résultat"],
            "rows": [
                ["Droite en 2D", "$N = 3$ non alignés", "$2^3 = 8$", "Pulvérisation réussie pour toute bipartition."],
                ["Droite en 2D", "$N = 4$ points", "$2^4 = 16$", "Échec sur la configuration XOR : donc $d_{\\text{VC}} = 3$."],
                ["Hyperplan dans $\\mathbb{R}^d$", "$N = d + 1$ points", "$2^{d+1}$", "Théorème général : $d_{\\text{VC}} = d + 1$."],
            ],
            "conclusion": "Borne de Vapnik : lorsque la capacité $d_{\\text{VC}}$ croît sans données suffisantes, le terme de pénalité augmente et le risque de surapprentissage s'aggrave.",
        },
        "DataShift": {
            "badge": "PILOTAGE MLOPS",
            "title": "Typologie des dérives et seuils d'alerte PSI",
            "intro": "La stabilité entre la distribution d'entraînement $P$ et celle de production $Q$ est couramment suivie via l'indice PSI : $\\text{PSI} = \\sum_{b=1}^B (Q(b) - P(b))\\ln\\left(\\frac{Q(b)}{P(b)}\\right)$.",
            "headers": ["Valeur PSI", "Diagnostic", "Impact", "Action MLOps"],
            "rows": [
                ["$\\text{PSI} < 0.10$", "Stable", "Dégradation négligeable", "Surveillance de routine."],
                ["$0.10 \\le \\text{PSI} < 0.20$", "Dérive modérée", "Calibration en baisse", "Audit des données et réentraînement planifié."],
                ["$\\text{PSI} \\ge 0.20$", "Dérive critique", "Chute de performance", "Alerte et déclenchement du pipeline de réentraînement ou fallback."],
            ],
            "conclusion": "À distinguer : Covariate Shift ($P(X)$ change), Prior Shift ($P(Y)$ change) et Concept Drift ($P(Y|X)$ change).",
        },
        "llm_harness": {
            "badge": "SÉCURITÉ SYSTÈME",
            "title": "Matrice de défense en profondeur pour un agent LLM",
            "intro": "Le Harness place une barrière déterministe entre les sorties probabilistes d'un LLM et les ressources du système hôte.",
            "headers": ["Barrière", "Menace couverte", "Mécanisme technique", "Risque si absente"],
            "rows": [
                ["Validation de schéma", "Paramètres hallucinés ou injections", "Typage strict (Pydantic / JSON Schema)", "Erreurs backend ou exécution non contrôlée."],
                ["Filtrage d'injections", "Prompt injection indirecte", "Contrôle des entrées et séparation instructions/données", "Détournement des actions de l'agent."],
                ["Sandbox isolée", "Compromission de l'hôte", "Conteneur durci (gVisor / Firecracker), FS lecture seule", "Accès non autorisé ou persistance."],
                ["Egress Firewall", "Exfiltration de secrets", "Liste blanche stricte des domaines sortants", "Fuite de clés API ou données internes."],
                ["Human-in-the-Loop", "Actions irréversibles", "Pause asynchrone et validation humaine explicite", "Suppressions ou opérations critiques non souhaitées."],
            ],
            "conclusion": "Règle d'or : traiter toute sortie d'un modèle de langage comme une entrée non fiable avant tout appel privilégié.",
        },
        "GreenAI": {
            "badge": "SOBRIÉTÉ NUMÉRIQUE",
            "title": "Empreinte énergétique et gains de la quantification",
            "intro": "L'empreinte carbone d'un calcul d'IA suit la relation : $E = P_{\\text{serveur}} \\times t \\times \\text{PUE} \\times \\text{CI}$, où $\\text{PUE}$ mesure l'efficacité du datacenter et $\\text{CI}$ l'intensité carbone du réseau électrique ($\\text{gCO}_2/\\text{kWh}$).",
            "headers": ["Format", "Mémoire (modèle 70B)", "Débit relatif", "Gain énergétique", "Écart de perplexité"],
            "rows": [
                ["FP16 / BF16", "$140\\text{ Go}$ (2× GPU 80 Go)", "$1.0\\times$", "Référence ($0\\%$)", "$0.00$"],
                ["INT8", "$70\\text{ Go}$ (1× GPU 80 Go)", "$1.8\\times$", "$\\approx 45 - 50\\%$", "$< 0.05$"],
                ["INT4 (AWQ / GPTQ)", "$35\\text{ Go}$ (1× GPU 48 Go)", "$3.2\\times$", "$\\approx 70 - 78\\%$", "$\\approx 0.10 - 0.20$"],
            ],
            "conclusion": "La quantification INT4 réduit fortement le nombre de GPU requis, la latence mémoire et la consommation électrique globale.",
        },
    },
    "epilogue": {
        "badge": "CONCLUSION",
        "title": "Conclusion & Principes directeurs",
        "subtitle": "De la théorie mathématique à l'ingénierie fiable en production",
        "lead": "À travers ces 26 modules, une idée centrale ressort : <strong>l'IA appliquée n'est ni magique ni purement logicielle</strong>. Elle relie les probabilités, l'architecture des modèles, la sécurité des systèmes et la physique du matériel.",
        "laws_title": "Trois principes essentiels en IAOps",
        "laws": [
            "<strong>La physique prime sur le modèle :</strong> la latence et le débit réels dépendent avant tout de la bande passante mémoire (HBM/VRAM), des transferts PCIe et du parallélisme GPU.",
            "<strong>L'incertitude ne disparaît jamais :</strong> tout modèle entraîné sur des données finies reste exposé à l'erreur de généralisation et au Data Shift. Les garde-fous déterministes (validation de schéma, sandbox, HITL) sont indispensables.",
            "<strong>La sobriété est un avantage technique :</strong> distillation, quantification INT4/INT8 et routage multi-modèles permettent souvent d'obtenir une meilleure latence et un coût réduit à qualité équivalente.",
        ],
        "callout_title": "Pour aller plus loin",
        "callout_text": "Retrouvez les simulateurs interactifs, le catalogue complet des cours et le démonstrateur MoE On Premise sur <strong>iaops.fr</strong>.",
    },
    "glossary": {
        "badge": "RÉFÉRENTIEL",
        "title": "Glossaire technique",
        "subtitle": "Définitions compactes et formules clés de A à Z",
        "headers": ["Terme", "Formalisme / Définition", "Rôle en production"],
        "entries": [
            ["Attention (Scaled Dot-Product)", "$$\\text{Softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V$$", "Pondère dynamiquement les relations entre tokens sans récurrence séquentielle."],
            ["Backpropagation", "$$\\frac{\\partial \\mathcal{L}}{\\partial w_{ij}} = \\frac{\\partial \\mathcal{L}}{\\partial z_j}\\cdot\\frac{\\partial z_j}{\\partial w_{ij}}$$", "Propage l'erreur par dérivation en chaîne pour mettre à jour les poids du réseau."],
            ["Continuous Batching", "Ordonnancement dynamique à l'itération", "Maximise l'utilisation GPU sur les serveurs d'inférence (vLLM, TGI)."],
            ["Covariate Shift", "$P_{\\text{train}}(X) \\neq P_{\\text{prod}}(X)$", "Dérive des données d'entrée en production, suivie via l'indice PSI."],
            ["Distillation", "$$\\mathcal{L}=\\alpha\\mathcal{L}_{CE}+(1-\\alpha)D_{KL}(P_T\\parallel P_S)$$", "Transfère le comportement d'un grand modèle vers un modèle compact."],
            ["Embedding", "$x \\mapsto \\mathbf{e} \\in \\mathbb{R}^D$", "Représentation vectorielle continue où la proximité traduit la similarité sémantique."],
            ["FlashAttention", "Calcul par blocs en SRAM GPU", "Évite de matérialiser la matrice $N\\times N$ en HBM et réduit l'usage mémoire."],
            ["GEMM", "$C = \\alpha AB + \\beta C$", "Multiplication matricielle accélérée nativement par les Tensor Cores."],
            ["GQA (Grouped-Query Attention)", "$H_Q$ têtes Q partagées sur $H_{KV}$ têtes K/V", "Réduit fortement la taille du KV Cache en VRAM."],
            ["Harness d'exécution", "Sandbox, validation de schéma et HITL", "Isole l'agent LLM et bloque toute action privilégiée non autorisée."],
            ["JEPA", "$\\mathcal{S}_y = g(\\mathcal{S}_x)$", "Prédiction dans l'espace latent plutôt que pixel par pixel ou token par token."],
            ["KV Cache", "Mise en cache des tenseurs $\\mathbf{K}, \\mathbf{V}$", "Évite de recalculer le préfixe à chaque token généré."],
            ["LoRA", "$$W = W_0 + \\frac{\\alpha}{r}(B\\cdot A)$$", "Fine-tuning léger via des matrices de rang faible $r \\ll d$."],
            ["MCP (Model Context Protocol)", "Standard JSON-RPC client-serveur", "Unifie la connexion d'outils et de sources de contexte aux LLM."],
            ["MLP", "$$f(x)=\\sigma(W_2\\sigma(W_1 x+b_1)+b_2)$$", "Réseau multicouche dense, approximateur universel de fonctions."],
            ["PagedAttention", "Allocation mémoire non contiguë", "Élimine la fragmentation de la VRAM du KV Cache."],
            ["Perceptron", "$y = \\text{sign}(w\\cdot x + b)$", "Classifieur linéaire de base, limité aux problèmes linéairement séparables."],
            ["PSI", "$$\\sum_b (Q(b)-P(b))\\ln\\left(\\frac{Q(b)}{P(b)}\\right)$$", "Mesure de dérive de distribution (alerte critique dès $\\text{PSI} \\ge 0.20$)."],
            ["Quantification", "$\\mathbb{R} \\to [-2^{b-1}, 2^{b-1}-1]$", "Conversion FP16 vers INT8/INT4 pour réduire mémoire et énergie."],
            ["SIMT", "Exécution par warps de 32 threads", "Modèle d'exécution massivement parallèle des GPU."],
            ["Théorème Central Limite", "$$\\sqrt{n}\\left(\\frac{\\bar{X}_n-\\mu}{\\sigma}\\right)\\xrightarrow{\\mathcal{D}}\\mathcal{N}(0,1)$$", "Explique l'émergence de la loi normale sur les moyennes empiriques."],
            ["Dimension VC", "Capacité maximale $d_{\\text{VC}}$", "Borne théorique de l'erreur de généralisation hors échantillon."],
            ["Loi de Weibull", "$$\\lambda(t)=\\frac{\\beta}{\\eta}\\left(\\frac{t}{\\eta}\\right)^{\\beta-1}$$", "Modélise la mortalité infantile, les pannes aléatoires et l'usure matérielle."],
        ],
    },
}

# Cache simple pour éviter de retraduire les mêmes chaînes
_TRANSLATION_CACHE = {}

MASK_RE = re.compile(
    r'(\$\$[\s\S]*?\$\$|\$(?!\s)[^$\n]+?(?<!\s)\$|<[^>]+>)'
)

def gt_translate(text: str, target_lang: str) -> str:
    if not text or not text.strip():
        return text
    cache_key = (target_lang, text)
    if cache_key in _TRANSLATION_CACHE:
        return _TRANSLATION_CACHE[cache_key]

    tokens = []
    def repl(m):
        idx = len(tokens)
        tokens.append(m.group(0))
        return f"[[T{idx}]]"

    masked = MASK_RE.sub(repl, text)
    # Si la chaîne ne contient que des tokens/chiffres/ponctuation
    stripped = re.sub(r'\[\[T\d+\]\]', '', masked).strip()
    if not stripped or not any(ch.isalpha() for ch in stripped):
        return text

    gl = GT_LANG[target_lang]
    url = (
        "https://translate.googleapis.com/translate_a/single"
        f"?client=gtx&sl=fr&tl={gl}&dt=t&q={urllib.parse.quote(masked)}"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    result = text
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            translated = "".join(seg[0] for seg in data[0] if seg and seg[0])
            # Restaurer les jetons [[T0]] (gérer les espaces éventuels ajoutés par GT)
            for idx, orig in enumerate(tokens):
                translated = re.sub(rf'\[\[\s*T\s*{idx}\s*\]\]', lambda _, o=orig: o, translated)
            result = translated
            break
        except Exception as e:
            if attempt == 2:
                print(f"[WARN] Translation failed ({target_lang}): {e} | {text[:60]}")
                result = text
            time.sleep(0.8 * (attempt + 1))

    _TRANSLATION_CACHE[cache_key] = result
    time.sleep(0.05)
    return result

def translate_node(node, target_lang: str, key: str = ""):
    # Ne jamais traduire les identifiants fixes ou le nom d'auteur / URL
    if key in ("cover_author", "cover_site") and "2026" not in str(node):
        return node
    if key == "cover_author":
        return "Florian Bobo · AI & MLOps Tech Lead"
    if isinstance(node, str):
        if "\n" in node and key == "cover_title":
            return "\n".join(gt_translate(line, target_lang) for line in node.split("\n"))
        return gt_translate(node, target_lang)
    if isinstance(node, list):
        return [translate_node(item, target_lang, key) for item in node]
    if isinstance(node, dict):
        return {k: translate_node(v, target_lang, k) for k, v in node.items()}
    return node

def collect_strings(node, out: set, key: str = ""):
    if key == "cover_author":
        return
    if isinstance(node, str):
        if "\n" in node and key == "cover_title":
            for line in node.split("\n"):
                out.add(line)
        else:
            out.add(node)
    elif isinstance(node, list):
        for item in node:
            collect_strings(item, out, key)
    elif isinstance(node, dict):
        for k, v in node.items():
            collect_strings(v, out, k)


def main():
    unique_strings = set()
    collect_strings(FR_BOOK, unique_strings)
    unique_list = sorted(unique_strings)
    print(f"Chaînes uniques à traduire : {len(unique_list)} × {len(LANGS)-1} langues")

    result = {"fr": FR_BOOK}
    for lang in LANGS:
        if lang == "fr":
            continue
        t0 = time.time()
        print(f"Traduction parallèle vers {lang}...", flush=True)
        with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
            list(ex.map(lambda s: gt_translate(s, lang), unique_list))
        translated = translate_node(FR_BOOK, lang)
        if lang == "en":
            translated["meta"]["cover_author"] = "Florian Bobo · Tech Lead AI & MLOps"
            translated["meta"]["cover_site"] = "iaops.fr · 2026 Edition"
            translated["meta"]["cf_label"] = "see"
        elif lang in ("de", "es", "it", "pt"):
            translated["meta"]["cover_author"] = "Florian Bobo · Tech Lead IA & MLOps"
        else:
            translated["meta"]["cover_author"] = "Florian Bobo · AI & MLOps Tech Lead"
        result[lang] = translated
        print(f"  {lang} terminé en {time.time() - t0:.1f}s", flush=True)

    OUT_FILE.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Écrit : {OUT_FILE} ({OUT_FILE.stat().st_size} octets)")

if __name__ == "__main__":
    main()
