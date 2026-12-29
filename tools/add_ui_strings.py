#!/usr/bin/env python3
"""
Ajoute (ou met à jour) les chaînes de la nouvelle interface (accueil éditorial,
navigation, tiroir mobile, calculateur Sizing & TCO, télémétrie) dans les
dictionnaires config/i18n/ui.<lang>.json.

Les termes du glossaire verrouillé (KV-cache, TTFT, MoE, roofline, memory-bound,
compute-bound...) sont volontairement conservés tels quels.

Usage : python3 tools/add_ui_strings.py
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LANGS = ["en", "es", "de", "zh", "ja", "it", "pt"]

# FR -> (en, es, de, zh, ja, it, pt)
T: dict[str, tuple[str, str, str, str, str, str, str]] = {
    # --- Navigation & tiroir mobile ---
    "Navigation principale": ("Main navigation", "Navegación principal", "Hauptnavigation", "主导航", "メインナビゲーション", "Navigazione principale", "Navegação principal"),
    "Cours": ("Courses", "Cursos", "Kurse", "课程", "講座", "Corsi", "Cursos"),
    "Labos": ("Labs", "Labs", "Labs", "实验室", "ラボ", "Lab", "Labs"),
    "Jumeau IA": ("AI Twin", "Gemelo IA", "KI-Zwilling", "AI 数字分身", "AIツイン", "Gemello IA", "Gémeo IA"),
    "VRAM, multi-GPU, KV-cache & FinOps": ("VRAM, multi-GPU, KV-cache & FinOps", "VRAM, multi-GPU, KV-cache y FinOps", "VRAM, Multi-GPU, KV-cache & FinOps", "VRAM、多 GPU、KV-cache 与 FinOps", "VRAM・マルチGPU・KV-cache・FinOps", "VRAM, multi-GPU, KV-cache e FinOps", "VRAM, multi-GPU, KV-cache e FinOps"),
    "Réseau de neurones from scratch": ("Neural network from scratch", "Red neuronal desde cero", "Neuronales Netz von Grund auf", "从零实现的神经网络", "ゼロから作るニューラルネット", "Rete neurale da zero", "Rede neural do zero"),
    "Parallélisme SIMT vs séquentiel": ("SIMT parallelism vs sequential", "Paralelismo SIMT vs secuencial", "SIMT-Parallelität vs. sequenziell", "SIMT 并行 vs 串行", "SIMT並列 vs 逐次処理", "Parallelismo SIMT vs sequenziale", "Paralelismo SIMT vs sequencial"),
    "Mistral 5 Nano 95B sur 8 Go VRAM": ("Mistral 5 Nano 95B on 8 GB VRAM", "Mistral 5 Nano 95B con 8 GB de VRAM", "Mistral 5 Nano 95B auf 8 GB VRAM", "在 8 GB 显存上运行 Mistral 5 Nano 95B", "8 GB VRAMで動くMistral 5 Nano 95B", "Mistral 5 Nano 95B su 8 GB di VRAM", "Mistral 5 Nano 95B em 8 GB de VRAM"),
    "Palette de commande (Ctrl+K)": ("Command palette (Ctrl+K)", "Paleta de comandos (Ctrl+K)", "Befehlspalette (Strg+K)", "命令面板 (Ctrl+K)", "コマンドパレット (Ctrl+K)", "Palette comandi (Ctrl+K)", "Paleta de comandos (Ctrl+K)"),
    "Ouvrir la palette de commande rapide": ("Open the quick command palette", "Abrir la paleta de comandos", "Befehlspalette öffnen", "打开快捷命令面板", "クイックコマンドパレットを開く", "Apri la palette comandi", "Abrir a paleta de comandos"),
    "Ouvrir le menu": ("Open menu", "Abrir el menú", "Menü öffnen", "打开菜单", "メニューを開く", "Apri il menu", "Abrir o menu"),
    "Fermer le menu": ("Close menu", "Cerrar el menú", "Menü schließen", "关闭菜单", "メニューを閉じる", "Chiudi il menu", "Fechar o menu"),
    "Menu de navigation": ("Navigation menu", "Menú de navegación", "Navigationsmenü", "导航菜单", "ナビゲーションメニュー", "Menu di navigazione", "Menu de navegação"),
    "Cours (26)": ("Courses (26)", "Cursos (26)", "Kurse (26)", "课程 (26)", "講座 (26)", "Corsi (26)", "Cursos (26)"),
    "Labos & Outils": ("Labs & Tools", "Labs y herramientas", "Labs & Tools", "实验室与工具", "ラボ & ツール", "Lab e strumenti", "Labs e ferramentas"),
    "Manuel PDF ↗": ("PDF handbook ↗", "Manual PDF ↗", "PDF-Handbuch ↗", "PDF 手册 ↗", "PDFマニュアル ↗", "Manuale PDF ↗", "Manual PDF ↗"),

    # --- Accueil éditorial ---
    "iaops.fr · Ingénierie IA, GPU & MLOps": ("iaops.fr · AI, GPU & MLOps engineering", "iaops.fr · Ingeniería IA, GPU y MLOps", "iaops.fr · KI-, GPU- & MLOps-Engineering", "iaops.fr · AI、GPU 与 MLOps 工程", "iaops.fr · AI・GPU・MLOpsエンジニアリング", "iaops.fr · Ingegneria IA, GPU e MLOps", "iaops.fr · Engenharia de IA, GPU e MLOps"),
    "IA appliquée, de la physique GPU à la production.": ("Applied AI, from GPU physics to production.", "IA aplicada, de la física de la GPU a la producción.", "Angewandte KI – von der GPU-Physik bis zur Produktion.", "应用 AI：从 GPU 物理到生产环境。", "応用AI：GPUの物理から本番運用まで。", "IA applicata, dalla fisica della GPU alla produzione.", "IA aplicada, da física da GPU à produção."),
    "Laboratoire technique indépendant : calculateurs de dimensionnement matériel, simulateurs temps réel, benchmarks d'inférence locale et 26 cours first-principles traduits en 8 langues.": (
        "Independent technical lab: hardware sizing calculators, real-time simulators, local inference benchmarks and 26 first-principles courses translated into 8 languages.",
        "Laboratorio técnico independiente: calculadoras de dimensionamiento de hardware, simuladores en tiempo real, benchmarks de inferencia local y 26 cursos first-principles traducidos a 8 idiomas.",
        "Unabhängiges Technik-Labor: Rechner zur Hardware-Dimensionierung, Echtzeit-Simulatoren, Benchmarks lokaler Inferenz und 26 First-Principles-Kurse in 8 Sprachen.",
        "独立技术实验室：硬件容量计算器、实时模拟器、本地推理基准测试，以及翻译成 8 种语言的 26 门第一性原理课程。",
        "独立した技術ラボ：ハードウェアのサイジング計算機、リアルタイムシミュレーター、ローカル推論ベンチマーク、8言語に翻訳された第一原理の講座26本。",
        "Laboratorio tecnico indipendente: calcolatori di dimensionamento hardware, simulatori in tempo reale, benchmark di inferenza locale e 26 corsi first-principles tradotti in 8 lingue.",
        "Laboratório técnico independente: calculadoras de dimensionamento de hardware, simuladores em tempo real, benchmarks de inferência local e 26 cursos first-principles traduzidos em 8 idiomas."),
    "Calculateur Sizing & TCO": ("Sizing & TCO calculator", "Calculadora de sizing y TCO", "Sizing- & TCO-Rechner", "Sizing 与 TCO 计算器", "サイジング & TCO計算機", "Calcolatore sizing e TCO", "Calculadora de sizing e TCO"),
    "26 cours": ("26 courses", "26 cursos", "26 Kurse", "26 门课程", "26講座", "26 corsi", "26 cursos"),
    "Systèmes & Benchmarks": ("Systems & Benchmarks", "Sistemas y benchmarks", "Systeme & Benchmarks", "系统与基准测试", "システム & ベンチマーク", "Sistemi e benchmark", "Sistemas e benchmarks"),
    "Assistant vocal agentique 100 % local (< 200 ms ASR) et station d'inférence headless.": (
        "100% local agentic voice assistant (< 200 ms ASR) and headless inference station.",
        "Asistente de voz agéntico 100 % local (< 200 ms ASR) y estación de inferencia headless.",
        "100 % lokaler agentischer Sprachassistent (< 200 ms ASR) und Headless-Inferenzstation.",
        "100% 本地运行的智能体语音助手（ASR < 200 ms）与无头推理工作站。",
        "100%ローカルのエージェント型音声アシスタント（ASR < 200 ms）とヘッドレス推論ステーション。",
        "Assistente vocale agentico 100% locale (< 200 ms ASR) e stazione di inferenza headless.",
        "Assistente de voz agêntico 100% local (< 200 ms ASR) e estação de inferência headless."),
    "MoE 95B sur 8 Go VRAM": ("95B MoE on 8 GB VRAM", "MoE de 95B con 8 GB de VRAM", "95B-MoE auf 8 GB VRAM", "8 GB 显存运行 95B MoE", "8 GB VRAMで95B MoE", "MoE 95B su 8 GB di VRAM", "MoE 95B em 8 GB de VRAM"),
    "Mistral 5 Nano exécuté hors ligne par offload d'experts froids sur RAM.": (
        "Mistral 5 Nano running offline by offloading cold experts to RAM.",
        "Mistral 5 Nano ejecutado sin conexión descargando los expertos fríos a la RAM.",
        "Mistral 5 Nano offline, kalte Experten werden in den RAM ausgelagert.",
        "通过将冷专家卸载到内存，离线运行 Mistral 5 Nano。",
        "コールドなエキスパートをRAMへオフロードしてMistral 5 Nanoをオフライン実行。",
        "Mistral 5 Nano eseguito offline scaricando gli esperti freddi sulla RAM.",
        "Mistral 5 Nano executado offline descarregando os especialistas frios para a RAM."),
    "Partager un GPU sur Kubernetes": ("Sharing a GPU on Kubernetes", "Compartir una GPU en Kubernetes", "Eine GPU auf Kubernetes teilen", "在 Kubernetes 上共享 GPU", "KubernetesでGPUを共有する", "Condividere una GPU su Kubernetes", "Compartilhar uma GPU no Kubernetes"),
    "Arbitrage MIG vs time-slicing vs MPS et métriques DCGM/Prometheus.": (
        "MIG vs time-slicing vs MPS trade-offs and DCGM/Prometheus metrics.",
        "Compromisos MIG vs time-slicing vs MPS y métricas DCGM/Prometheus.",
        "Abwägung MIG vs. Time-Slicing vs. MPS und DCGM/Prometheus-Metriken.",
        "MIG、time-slicing 与 MPS 的取舍，以及 DCGM/Prometheus 指标。",
        "MIG・time-slicing・MPSの使い分けとDCGM/Prometheusメトリクス。",
        "Compromessi MIG vs time-slicing vs MPS e metriche DCGM/Prometheus.",
        "Trade-offs MIG vs time-slicing vs MPS e métricas DCGM/Prometheus."),
    "Calculateur LLM, Roofline & FinOps": ("LLM, roofline & FinOps calculator", "Calculadora LLM, roofline y FinOps", "LLM-, Roofline- & FinOps-Rechner", "LLM、roofline 与 FinOps 计算器", "LLM・roofline・FinOps計算機", "Calcolatore LLM, roofline e FinOps", "Calculadora LLM, roofline e FinOps"),
    "19 modèles + custom, 18 GPUs composables (1× à 16×), KV-cache FP16/FP8 et TCO 3 voies.": (
        "19 models + custom, 18 composable GPUs (1× to 16×), FP16/FP8 KV-cache and 3-way TCO.",
        "19 modelos + personalizado, 18 GPUs combinables (1× a 16×), KV-cache FP16/FP8 y TCO a 3 vías.",
        "19 Modelle + Custom, 18 kombinierbare GPUs (1× bis 16×), KV-cache FP16/FP8 und 3-Wege-TCO.",
        "19 个模型 + 自定义，18 款可组合 GPU（1× 到 16×），FP16/FP8 KV-cache 与三方 TCO 对比。",
        "19モデル＋カスタム、組み合わせ可能な18種のGPU（1×〜16×）、FP16/FP8のKV-cache、3通りのTCO比較。",
        "19 modelli + custom, 18 GPU componibili (da 1× a 16×), KV-cache FP16/FP8 e TCO a 3 vie.",
        "19 modelos + personalizado, 18 GPUs combináveis (1× a 16×), KV-cache FP16/FP8 e TCO em 3 vias."),
    "SIMULATEUR": ("SIMULATOR", "SIMULADOR", "SIMULATOR", "模拟器", "シミュレーター", "SIMULATORE", "SIMULADOR"),
    "Réseau de neurones interactif écrit from scratch avec rétropropagation en direct.": (
        "Interactive neural network written from scratch with live backpropagation.",
        "Red neuronal interactiva escrita desde cero con retropropagación en directo.",
        "Interaktives neuronales Netz, von Grund auf geschrieben, mit Live-Backpropagation.",
        "从零编写的交互式神经网络，实时反向传播。",
        "ゼロから書いたインタラクティブなニューラルネット。誤差逆伝播をリアルタイム表示。",
        "Rete neurale interattiva scritta da zero con retropropagazione in tempo reale.",
        "Rede neural interativa escrita do zero com retropropagação ao vivo."),
    "Comparaison visuelle entre parallélisme SIMT massif et logique séquentielle.": (
        "Visual comparison between massive SIMT parallelism and sequential logic.",
        "Comparación visual entre paralelismo SIMT masivo y lógica secuencial.",
        "Visueller Vergleich zwischen massiver SIMT-Parallelität und sequenzieller Logik.",
        "大规模 SIMT 并行与串行逻辑的可视化对比。",
        "大規模なSIMT並列と逐次ロジックの視覚的な比較。",
        "Confronto visivo tra parallelismo SIMT massivo e logica sequenziale.",
        "Comparação visual entre paralelismo SIMT massivo e lógica sequencial."),
    "Écrits & Référentiel": ("Writing & Reference", "Escritos y referencia", "Texte & Referenz", "文章与参考资料", "記事 & リファレンス", "Scritti e riferimenti", "Textos e referência"),
    "26 COURS · 8 LANG": ("26 COURSES · 8 LANG", "26 CURSOS · 8 IDIOMAS", "26 KURSE · 8 SPRACHEN", "26 门课程 · 8 种语言", "26講座 · 8言語", "26 CORSI · 8 LINGUE", "26 CURSOS · 8 IDIOMAS"),
    "Référentiel IA & MLOps": ("AI & MLOps reference", "Referencia IA y MLOps", "KI- & MLOps-Referenz", "AI 与 MLOps 知识库", "AI & MLOpsリファレンス", "Riferimento IA e MLOps", "Referência de IA e MLOps"),
    "Des probabilités et de la théorie VC jusqu'au KV-cache, aux agents et à la physique GPU.": (
        "From probability and VC theory to KV-cache, agents and GPU physics.",
        "De la probabilidad y la teoría VC al KV-cache, los agentes y la física de la GPU.",
        "Von Wahrscheinlichkeit und VC-Theorie bis zu KV-cache, Agenten und GPU-Physik.",
        "从概率论与 VC 理论，到 KV-cache、智能体与 GPU 物理。",
        "確率とVC理論から、KV-cache、エージェント、GPUの物理まで。",
        "Dalla probabilità e dalla teoria VC al KV-cache, agli agenti e alla fisica della GPU.",
        "Da probabilidade e da teoria VC ao KV-cache, agentes e física da GPU."),
    "3 DOSSIERS": ("3 NOTES", "3 NOTAS", "3 NOTIZEN", "3 篇笔记", "3本のノート", "3 NOTE", "3 NOTAS"),
    "Notes techniques concises : benchmarks locaux, latence vocale et partage GPU sur Kubernetes.": (
        "Concise technical notes: local benchmarks, voice latency and GPU sharing on Kubernetes.",
        "Notas técnicas concisas: benchmarks locales, latencia de voz y GPU compartida en Kubernetes.",
        "Kompakte technische Notizen: lokale Benchmarks, Sprachlatenz und GPU-Sharing auf Kubernetes.",
        "简明技术笔记：本地基准测试、语音延迟与 Kubernetes 上的 GPU 共享。",
        "簡潔な技術ノート：ローカルベンチマーク、音声レイテンシ、KubernetesでのGPU共有。",
        "Note tecniche concise: benchmark locali, latenza vocale e condivisione GPU su Kubernetes.",
        "Notas técnicas concisas: benchmarks locais, latência de voz e compartilhamento de GPU no Kubernetes."),

    # --- Jumeau IA : sélecteur, télémétrie, graphe ---
    "Sélection du modèle gratuit OpenRouter (:free)": ("Free OpenRouter model selection (:free)", "Selección del modelo gratuito de OpenRouter (:free)", "Auswahl des kostenlosen OpenRouter-Modells (:free)", "选择 OpenRouter 免费模型 (:free)", "OpenRouter無料モデルの選択 (:free)", "Selezione del modello gratuito OpenRouter (:free)", "Seleção do modelo gratuito OpenRouter (:free)"),
    "Choisir le modèle gratuit": ("Choose the free model", "Elegir el modelo gratuito", "Kostenloses Modell wählen", "选择免费模型", "無料モデルを選択", "Scegli il modello gratuito", "Escolher o modelo gratuito"),
    "Énergie": ("Energy", "Energía", "Energie", "能耗", "エネルギー", "Energia", "Energia"),
    "Coût": ("Cost", "Coste", "Kosten", "成本", "コスト", "Costo", "Custo"),
    "Session (moy.)": ("Session (avg.)", "Sesión (media)", "Sitzung (Ø)", "会话（平均）", "セッション（平均）", "Sessione (media)", "Sessão (média)"),
    "Mode local": ("Local mode", "Modo local", "Lokaler Modus", "本地模式", "ローカルモード", "Modalità locale", "Modo local"),
    "Le TTFT et le débit (tok/s) sont mesurés via": ("TTFT and throughput (tok/s) are measured with", "El TTFT y el rendimiento (tok/s) se miden con", "TTFT und Durchsatz (tok/s) werden gemessen mit", "TTFT 与吞吐量 (tok/s) 通过", "TTFTとスループット (tok/s) は次で計測：", "Il TTFT e il throughput (tok/s) sono misurati con", "O TTFT e a vazão (tok/s) são medidos com"),
    "sur le flux SSE. L'énergie (mWh) est une estimation physique transparente proportionnelle aux": ("on the SSE stream. Energy (mWh) is a transparent physical estimate proportional to the", "sobre el flujo SSE. La energía (mWh) es una estimación física transparente proporcional a los", "auf dem SSE-Stream. Die Energie (mWh) ist eine transparente physikalische Schätzung, proportional zu den", "在 SSE 流上测量。能耗 (mWh) 是透明的物理估算，与", "（SSEストリーム上）。エネルギー (mWh) は透明な物理推定値で、次に比例します：", "sul flusso SSE. L'energia (mWh) è una stima fisica trasparente proporzionale ai", "no fluxo SSE. A energia (mWh) é uma estimativa física transparente proporcional aos"),
    "paramètres actifs par token": ("active parameters per token", "parámetros activos por token", "aktiven Parametern pro Token", "每个 token 的激活参数", "トークンあたりのアクティブパラメータ", "parametri attivi per token", "parâmetros ativos por token"),
    "(MoE vs Dense) et au PUE datacenter (1,25).": ("(MoE vs Dense) and to the datacenter PUE (1.25).", "(MoE vs Dense) y al PUE del datacenter (1,25).", "(MoE vs. Dense) und zum Rechenzentrums-PUE (1,25).", "（MoE vs Dense）及数据中心 PUE (1.25) 成正比。", "（MoE vs Dense）とデータセンターのPUE (1.25)。", "(MoE vs Dense) e al PUE del datacenter (1,25).", "(MoE vs Dense) e ao PUE do datacenter (1,25)."),
    "Visualiseur GraphRAG": ("GraphRAG viewer", "Visor GraphRAG", "GraphRAG-Ansicht", "GraphRAG 可视化", "GraphRAGビューア", "Visualizzatore GraphRAG", "Visualizador GraphRAG"),
    "En veille": ("Idle", "En espera", "Bereit", "待机", "待機中", "In attesa", "Em espera"),
    "Voir tout le graphe": ("View full graph", "Ver todo el grafo", "Gesamten Graphen anzeigen", "查看完整图谱", "グラフ全体を表示", "Vedi tutto il grafo", "Ver o grafo completo"),
    "Replier le graphe": ("Collapse graph", "Contraer el grafo", "Graph einklappen", "折叠图谱", "グラフを折りたたむ", "Comprimi il grafo", "Recolher o grafo"),
    "Goulot": ("Bottleneck", "Cuello de botella", "Engpass", "瓶颈", "ボトルネック", "Collo di bottiglia", "Gargalo"),
    "Copier le lien de partage": ("Copy share link", "Copiar el enlace", "Freigabelink kopieren", "复制分享链接", "共有リンクをコピー", "Copia il link di condivisione", "Copiar o link de compartilhamento"),
    "Partager ↗": ("Share ↗", "Compartir ↗", "Teilen ↗", "分享 ↗", "共有 ↗", "Condividi ↗", "Compartilhar ↗"),
    "Télécharger le manuel PDF": ("Download the PDF handbook", "Descargar el manual PDF", "PDF-Handbuch herunterladen", "下载 PDF 手册", "PDFマニュアルをダウンロード", "Scarica il manuale PDF", "Baixar o manual PDF"),
    "Explorateur du graphe de connaissances": ("Knowledge graph explorer", "Explorador del grafo de conocimiento", "Wissensgraph-Explorer", "知识图谱浏览器", "ナレッジグラフ・エクスプローラー", "Esploratore del grafo di conoscenza", "Explorador do grafo de conhecimento"),
    "Explorateur GraphRAG IA & MLOps": ("AI & MLOps GraphRAG explorer", "Explorador GraphRAG IA y MLOps", "KI- & MLOps-GraphRAG-Explorer", "AI 与 MLOps GraphRAG 浏览器", "AI & MLOps GraphRAGエクスプローラー", "Esploratore GraphRAG IA e MLOps", "Explorador GraphRAG de IA e MLOps"),
    "Fermer": ("Close", "Cerrar", "Schließen", "关闭", "閉じる", "Chiudi", "Fechar"),
    "Filtrer par mot-clé (KV-cache, HBM, LoRA, Weibull...)": ("Filter by keyword (KV-cache, HBM, LoRA, Weibull...)", "Filtrar por palabra clave (KV-cache, HBM, LoRA, Weibull...)", "Nach Stichwort filtern (KV-cache, HBM, LoRA, Weibull...)", "按关键词筛选（KV-cache、HBM、LoRA、Weibull...）", "キーワードで絞り込み（KV-cache、HBM、LoRA、Weibull...）", "Filtra per parola chiave (KV-cache, HBM, LoRA, Weibull...)", "Filtrar por palavra-chave (KV-cache, HBM, LoRA, Weibull...)"),

    # --- Calculateur Sizing & TCO ---
    "INGÉNIERIE SYSTÈME · URL PARTAGEABLE": ("SYSTEMS ENGINEERING · SHAREABLE URL", "INGENIERÍA DE SISTEMAS · URL COMPARTIBLE", "SYSTEM-ENGINEERING · TEILBARE URL", "系统工程 · 可分享链接", "システムエンジニアリング · 共有可能なURL", "INGEGNERIA DI SISTEMA · URL CONDIVISIBILE", "ENGENHARIA DE SISTEMAS · URL COMPARTILHÁVEL"),
    "Dimensionnement universel (20+ modèles Dense/MoE ou custom, 18+ GPUs composables 1× à 16×, KV-cache séparé), régime Roofline et comparatif TCO 3 voies : API Cloud, GPU Cloud et On-Prem.": (
        "Universal sizing (20+ Dense/MoE or custom models, 18+ composable GPUs from 1× to 16×, separate KV-cache), roofline regime and 3-way TCO: Cloud API, Cloud GPU and On-Prem.",
        "Dimensionamiento universal (20+ modelos Dense/MoE o personalizados, 18+ GPUs combinables de 1× a 16×, KV-cache separado), régimen roofline y TCO a 3 vías: API Cloud, GPU Cloud y On-Prem.",
        "Universelle Dimensionierung (20+ Dense/MoE- oder Custom-Modelle, 18+ kombinierbare GPUs von 1× bis 16×, separater KV-cache), Roofline-Regime und 3-Wege-TCO: Cloud-API, Cloud-GPU und On-Prem.",
        "通用容量规划（20+ 个 Dense/MoE 或自定义模型，18+ 款可组合 GPU，1× 到 16×，独立 KV-cache），roofline 区间与三方 TCO：云 API、云 GPU 与本地部署。",
        "汎用サイジング（Dense/MoEまたはカスタムの20以上のモデル、1×〜16×で組み合わせ可能な18以上のGPU、独立したKV-cache）、roofline領域、3通りのTCO：クラウドAPI・クラウドGPU・オンプレミス。",
        "Dimensionamento universale (20+ modelli Dense/MoE o custom, 18+ GPU componibili da 1× a 16×, KV-cache separato), regime roofline e TCO a 3 vie: API Cloud, GPU Cloud e On-Prem.",
        "Dimensionamento universal (20+ modelos Dense/MoE ou personalizados, 18+ GPUs combináveis de 1× a 16×, KV-cache separado), regime roofline e TCO em 3 vias: API Cloud, GPU Cloud e On-Prem."),
    "Partager cette config ↗": ("Share this config ↗", "Compartir esta configuración ↗", "Diese Konfiguration teilen ↗", "分享此配置 ↗", "この構成を共有 ↗", "Condividi questa configurazione ↗", "Compartilhar esta configuração ↗"),
    "Carte OG": ("OG card", "Tarjeta OG", "OG-Karte", "OG 卡片", "OGカード", "Scheda OG", "Cartão OG"),
    "01 · Modèle & Quantification": ("01 · Model & Quantization", "01 · Modelo y cuantización", "01 · Modell & Quantisierung", "01 · 模型与量化", "01 · モデル & 量子化", "01 · Modello e quantizzazione", "01 · Modelo e quantização"),
    "02 · Infrastructure & Charge": ("02 · Infrastructure & Load", "02 · Infraestructura y carga", "02 · Infrastruktur & Last", "02 · 基础设施与负载", "02 · インフラ & 負荷", "02 · Infrastruttura e carico", "02 · Infraestrutura e carga"),
    "Modèle cible": ("Target model", "Modelo objetivo", "Zielmodell", "目标模型", "対象モデル", "Modello target", "Modelo alvo"),
    "Modèle personnalisé…": ("Custom model…", "Modelo personalizado…", "Eigenes Modell…", "自定义模型…", "カスタムモデル…", "Modello personalizzato…", "Modelo personalizado…"),
    "Quantification Poids": ("Weight quantization", "Cuantización de pesos", "Gewichtsquantisierung", "权重量化", "重みの量子化", "Quantizzazione dei pesi", "Quantização dos pesos"),
    "Quantification KV-cache": ("KV-cache quantization", "Cuantización del KV-cache", "KV-cache-Quantisierung", "KV-cache 量化", "KV-cacheの量子化", "Quantizzazione del KV-cache", "Quantização do KV-cache"),
    "Accélérateur / Machine": ("Accelerator / Machine", "Acelerador / Máquina", "Beschleuniger / Maschine", "加速器 / 机器", "アクセラレータ / マシン", "Acceleratore / Macchina", "Acelerador / Máquina"),
    "GPU personnalisé…": ("Custom GPU…", "GPU personalizada…", "Eigene GPU…", "自定义 GPU…", "カスタムGPU…", "GPU personalizzata…", "GPU personalizada…"),
    "Nombre de GPUs": ("Number of GPUs", "Número de GPUs", "Anzahl GPUs", "GPU 数量", "GPU数", "Numero di GPU", "Número de GPUs"),
    "Concurrence (batch)": ("Concurrency (batch)", "Concurrencia (batch)", "Parallelität (Batch)", "并发（batch）", "同時実行数（バッチ）", "Concorrenza (batch)", "Concorrência (batch)"),
    "Volume mensuel": ("Monthly volume", "Volumen mensual", "Monatsvolumen", "月度用量", "月間ボリューム", "Volume mensile", "Volume mensal"),
    "Hypothèses FinOps (éditables)": ("FinOps assumptions (editable)", "Supuestos FinOps (editables)", "FinOps-Annahmen (editierbar)", "FinOps 假设（可编辑）", "FinOpsの前提（編集可）", "Ipotesi FinOps (modificabili)", "Premissas FinOps (editáveis)"),
    "Amort. (mois)": ("Amort. (months)", "Amort. (meses)", "Abschr. (Monate)", "摊销（月）", "償却（月）", "Ammort. (mesi)", "Amort. (meses)"),
    "Couches": ("Layers", "Capas", "Schichten", "层数", "レイヤー数", "Layer", "Camadas"),
    "Actifs (B)": ("Active (B)", "Activos (B)", "Aktiv (B)", "激活 (B)", "アクティブ (B)", "Attivi (B)", "Ativos (B)"),
    "VRAM (Go)": ("VRAM (GB)", "VRAM (GB)", "VRAM (GB)", "显存 (GB)", "VRAM (GB)", "VRAM (GB)", "VRAM (GB)"),
    "Débit decode": ("Decode throughput", "Rendimiento de decode", "Decode-Durchsatz", "解码吞吐量", "デコード速度", "Throughput di decode", "Vazão de decode"),
    "API Cloud / mois": ("Cloud API / month", "API Cloud / mes", "Cloud-API / Monat", "云 API / 月", "クラウドAPI / 月", "API Cloud / mese", "API Cloud / mês"),
    "Comparatif TCO Mensuel (3 voies)": ("Monthly TCO comparison (3 ways)", "Comparativa TCO mensual (3 vías)", "Monatlicher TCO-Vergleich (3 Wege)", "月度 TCO 对比（三方）", "月間TCO比較（3通り）", "Confronto TCO mensile (3 vie)", "Comparativo de TCO mensal (3 vias)"),
    "Action requise :": ("Action required:", "Acción necesaria:", "Handlung erforderlich:", "需要处理：", "対応が必要：", "Azione richiesta:", "Ação necessária:"),
    "Intensité arithmétique (FLOP / Byte)": ("Arithmetic intensity (FLOP / Byte)", "Intensidad aritmética (FLOP / Byte)", "Arithmetische Intensität (FLOP / Byte)", "算术强度 (FLOP / Byte)", "演算強度 (FLOP / Byte)", "Intensità aritmetica (FLOP / Byte)", "Intensidade aritmética (FLOP / Byte)"),

    # --- Compétences mobiles & À propos ---
    "Stack & compétences": ("Stack & skills", "Stack y competencias", "Stack & Skills", "技术栈与技能", "技術スタック & スキル", "Stack e competenze", "Stack e competências"),
    "À propos": ("About", "Acerca de", "Über mich", "关于", "概要", "Chi sono", "Sobre"),
    "iaops.fr · À propos": ("iaops.fr · About", "iaops.fr · Acerca de", "iaops.fr · Über mich", "iaops.fr · 关于", "iaops.fr · 概要", "iaops.fr · Chi sono", "iaops.fr · Sobre"),
    "Approche & Contact": ("Approach & Contact", "Enfoque y contacto", "Ansatz & Kontakt", "方法与联系", "アプローチ & 連絡先", "Approccio e contatti", "Abordagem e contato"),
    "Ingénieur IA & MLOps basé à Montpellier, ancien enseignant de mathématiques. Ce site rassemble mes expérimentations personnelles, mes outils d'ingénierie et des cours écrits à partir des fondamentaux.": (
        "AI & MLOps engineer based in Montpellier, former mathematics teacher. This site gathers my personal experiments, engineering tools and courses written from first principles.",
        "Ingeniero IA y MLOps afincado en Montpellier, exprofesor de matemáticas. Este sitio reúne mis experimentos personales, herramientas de ingeniería y cursos escritos desde los fundamentos.",
        "KI- & MLOps-Ingenieur aus Montpellier, ehemaliger Mathematiklehrer. Diese Seite bündelt meine persönlichen Experimente, Engineering-Tools und Kurse aus ersten Prinzipien.",
        "常驻蒙彼利埃的 AI 与 MLOps 工程师，曾任数学教师。本站汇总了我的个人实验、工程工具以及从第一性原理出发编写的课程。",
        "モンペリエ在住のAI・MLOpsエンジニア（元数学教師）。このサイトは個人の実験、エンジニアリングツール、第一原理から書いた講座をまとめています。",
        "Ingegnere IA e MLOps con base a Montpellier, ex insegnante di matematica. Questo sito raccoglie i miei esperimenti personali, strumenti di ingegneria e corsi scritti dai fondamentali.",
        "Engenheiro de IA e MLOps baseado em Montpellier, ex-professor de matemática. Este site reúne meus experimentos pessoais, ferramentas de engenharia e cursos escritos a partir dos fundamentos."),
    "Comment je travaille": ("How I work", "Cómo trabajo", "Wie ich arbeite", "我的工作方式", "仕事の進め方", "Come lavoro", "Como trabalho"),
    "Avant d'empiler des abstractions, je regarde les contraintes physiques : bande passante mémoire, taille du KV-cache, latence p95 et coût par million de tokens. Je préfère un script Python typé, testé et mesuré à une stack surdimensionnée.": (
        "Before stacking abstractions, I look at physical constraints: memory bandwidth, KV-cache size, p95 latency and cost per million tokens. I prefer a typed, tested, measured Python script over an oversized stack.",
        "Antes de apilar abstracciones, miro las restricciones físicas: ancho de banda de memoria, tamaño del KV-cache, latencia p95 y coste por millón de tokens. Prefiero un script Python tipado, probado y medido a un stack sobredimensionado.",
        "Bevor ich Abstraktionen stapele, schaue ich auf die physikalischen Grenzen: Speicherbandbreite, KV-cache-Größe, p95-Latenz und Kosten pro Million Tokens. Ein typisiertes, getestetes, gemessenes Python-Skript ist mir lieber als ein überdimensionierter Stack.",
        "在堆砌抽象之前，我先看物理约束：显存带宽、KV-cache 大小、p95 延迟与每百万 token 成本。比起过度设计的架构栈，我更偏好有类型标注、有测试、有实测数据的 Python 脚本。",
        "抽象を重ねる前に、メモリ帯域、KV-cacheサイズ、p95レイテンシ、100万トークンあたりのコストといった物理的制約を確認します。過剰なスタックより、型付きでテスト・計測されたPythonスクリプトを選びます。",
        "Prima di accumulare astrazioni, guardo i vincoli fisici: banda di memoria, dimensione del KV-cache, latenza p95 e costo per milione di token. Preferisco uno script Python tipizzato, testato e misurato a uno stack sovradimensionato.",
        "Antes de empilhar abstrações, olho para as restrições físicas: largura de banda de memória, tamanho do KV-cache, latência p95 e custo por milhão de tokens. Prefiro um script Python tipado, testado e medido a uma stack superdimensionada."),
    "Ce que j'explore ici": ("What I explore here", "Qué exploro aquí", "Woran ich hier forsche", "我在这里探索的内容", "ここで探求していること", "Cosa esploro qui", "O que exploro aqui"),
    "Inférence LLM locale et architectures MoE sous contrainte VRAM, assistants vocaux temps réel sur silicium unifié, calcul de dimensionnement matériel (Roofline & TCO) et vulgarisation rigoureuse — 26 cours traduits en 8 langues.": (
        "Local LLM inference and MoE architectures under tight VRAM, real-time voice assistants on unified silicon, hardware sizing (roofline & TCO) and rigorous teaching — 26 courses translated into 8 languages.",
        "Inferencia LLM local y arquitecturas MoE con VRAM limitada, asistentes de voz en tiempo real sobre silicio unificado, dimensionamiento de hardware (roofline y TCO) y divulgación rigurosa: 26 cursos traducidos a 8 idiomas.",
        "Lokale LLM-Inferenz und MoE-Architekturen unter knappen VRAM-Grenzen, Echtzeit-Sprachassistenten auf Unified-Memory-Silizium, Hardware-Sizing (Roofline & TCO) und fundierte Lehre – 26 Kurse in 8 Sprachen.",
        "受限显存下的本地 LLM 推理与 MoE 架构、统一内存芯片上的实时语音助手、硬件容量规划（roofline 与 TCO）以及严谨的技术科普——26 门课程，8 种语言。",
        "VRAM制約下でのローカルLLM推論とMoEアーキテクチャ、ユニファイドメモリ上でのリアルタイム音声アシスタント、ハードウェアサイジング（roofline・TCO）、そして厳密な解説——8言語・26講座。",
        "Inferenza LLM locale e architetture MoE con VRAM limitata, assistenti vocali in tempo reale su silicio unificato, dimensionamento hardware (roofline e TCO) e divulgazione rigorosa: 26 corsi tradotti in 8 lingue.",
        "Inferência LLM local e arquiteturas MoE sob VRAM limitada, assistentes de voz em tempo real em silício unificado, dimensionamento de hardware (roofline e TCO) e divulgação rigorosa — 26 cursos traduzidos em 8 idiomas."),
    "Contact & échanges": ("Contact", "Contacto", "Kontakt", "联系与交流", "連絡先", "Contatti", "Contato"),
    "Pour discuter d'architecture IA, d'inférence locale, de MLOps ou d'un projet open source, vous pouvez passer par LinkedIn, explorer le code sur GitHub ou interroger le Jumeau IA.": (
        "To discuss AI architecture, local inference, MLOps or an open-source project, reach out on LinkedIn, browse the code on GitHub or ask the AI Twin.",
        "Para hablar de arquitectura IA, inferencia local, MLOps o un proyecto open source, puedes escribirme por LinkedIn, explorar el código en GitHub o preguntar al Gemelo IA.",
        "Für Gespräche über KI-Architektur, lokale Inferenz, MLOps oder Open-Source-Projekte erreichst du mich über LinkedIn, findest den Code auf GitHub oder kannst den KI-Zwilling fragen.",
        "如需探讨 AI 架构、本地推理、MLOps 或开源项目，可以通过 LinkedIn 联系我、在 GitHub 浏览代码，或直接向 AI 数字分身提问。",
        "AIアーキテクチャ、ローカル推論、MLOps、オープンソースプロジェクトについての連絡はLinkedInから。コードはGitHubで、質問はAIツインへどうぞ。",
        "Per discutere di architettura IA, inferenza locale, MLOps o progetti open source, contattami su LinkedIn, esplora il codice su GitHub o chiedi al Gemello IA.",
        "Para conversar sobre arquitetura de IA, inferência local, MLOps ou um projeto open source, fale pelo LinkedIn, explore o código no GitHub ou pergunte ao Gémeo IA."),
    "À propos & Contact": ("About & Contact", "Acerca de y contacto", "Über mich & Kontakt", "关于与联系", "概要 & 連絡先", "Chi sono e contatti", "Sobre e contato"),

    # --- Accueil & À propos (Cockpit technique V5) ---
    "iaops.fr · Laboratoire IA, GPU & MLOps": ("iaops.fr · AI, GPU & MLOps Lab", "iaops.fr · Laboratorio IA, GPU y MLOps", "iaops.fr · KI-, GPU- & MLOps-Labor", "iaops.fr · AI、GPU 与 MLOps 实验室", "iaops.fr · AI・GPU・MLOpsラボ", "iaops.fr · Laboratorio IA, GPU e MLOps", "iaops.fr · Laboratório de IA, GPU e MLOps"),
    "Comprendre, dimensionner et exécuter l'IA en local.": ("Understand, size and run AI locally.", "Comprender, dimensionar y ejecutar la IA en local.", "KI verstehen, dimensionieren und lokal betreiben.", "理解、规划并在本地运行 AI。", "AIを理解し、設計し、ローカルで動かす。", "Capire, dimensionare ed eseguire l'IA in locale.", "Entender, dimensionar e executar IA localmente."),
    "Un portail technique interactif : simulez votre VRAM et votre TCO, testez des architectures neuronales et GPU en temps réel, parcourez 26 cours d'ingénierie ou interrogez le Jumeau IA.": (
        "An interactive technical portal: size your VRAM and TCO, test neural and GPU architectures in real time, browse 26 engineering courses or ask the AI Twin.",
        "Un portal técnico interactivo: simula tu VRAM y TCO, prueba arquitecturas neuronales y GPU en tiempo real, recorre 26 cursos de ingeniería o pregunta al Gemelo IA.",
        "Ein interaktives Technikportal: VRAM und TCO berechnen, neuronale und GPU-Architekturen in Echtzeit testen, 26 Engineering-Kurse erkunden oder den KI-Zwilling fragen.",
        "交互式技术门户：规划显存与 TCO、实时测试神经网络与 GPU 架构、浏览 26 门工程课程或向 AI 数字分身提问。",
        "インタラクティブな技術ポータル：VRAMとTCOを計算し、ニューラルネットやGPU構造をリアルタイムで試し、26の工学講座を読み、AIツインに質問できます。",
        "Un portale tecnico interattivo: simula VRAM e TCO, testa architetture neurali e GPU in tempo reale, esplora 26 corsi di ingegneria o chiedi al Gemello IA.",
        "Um portal técnico interativo: simule VRAM e TCO, teste arquiteturas neurais e GPU em tempo real, explore 26 cursos de engenharia ou pergunte ao Gémeo IA."),
    "Ouvrir le Sizing & TCO": ("Open Sizing & TCO", "Abrir Sizing y TCO", "Sizing & TCO öffnen", "打开 Sizing 与 TCO", "Sizing & TCOを開く", "Apri Sizing e TCO", "Abrir Sizing e TCO"),
    "Interroger le Jumeau IA": ("Ask the AI Twin", "Preguntar al Gemelo IA", "KI-Zwilling fragen", "向 AI 分身提问", "AIツインに質問", "Chiedi al Gemello IA", "Perguntar ao Gémeo IA"),
    "LABOS TEMPS RÉEL": ("LIVE LABS", "LABS EN DIRECTO", "LIVE-LABS", "实时实验室", "リアルタイムラボ", "LAB IN TEMPO REALE", "LABS AO VIVO"),
    "4 outils": ("4 tools", "4 herramientas", "4 Tools", "4 个工具", "4ツール", "4 strumenti", "4 ferramentas"),
    "RÉFÉRENTIEL": ("REFERENCE", "REFERENCIA", "REFERENZ", "课程库", "リファレンス", "RIFERIMENTO", "REFERÊNCIA"),
    "26 cours · 8 lang": ("26 courses · 8 lang", "26 cursos · 8 idiomas", "26 Kurse · 8 Spr.", "26 门课 · 8 语言", "26講座 · 8言語", "26 corsi · 8 lingue", "26 cursos · 8 idiomas"),
    "72 nœuds · 100 liens": ("72 nodes · 100 edges", "72 nodos · 100 enlaces", "72 Knoten · 100 Kanten", "72 节点 · 100 关系", "72ノード · 100エッジ", "72 nodi · 100 archi", "72 nós · 100 arestas"),
    "BENCHMARK LOCAL": ("LOCAL BENCHMARK", "BENCHMARK LOCAL", "LOKALER BENCHMARK", "本地基准测试", "ローカル計測", "BENCHMARK LOCALE", "BENCHMARK LOCAL"),
    "01 · Labos & Simulateurs interactifs": ("01 · Interactive Labs & Simulators", "01 · Labs y simuladores interactivos", "01 · Interaktive Labs & Simulatoren", "01 · 交互式实验室与模拟器", "01 · インタラクティブラボ & シミュレーター", "01 · Lab e simulatori interattivi", "01 · Labs e simuladores interativos"),
    "Exécution directe dans le navigateur": ("Running directly in the browser", "Ejecución directa en el navegador", "Direkt im Browser ausführbar", "直接在浏览器中运行", "ブラウザ上で直接実行", "Esecuzione diretta nel browser", "Execução direta no navegador"),
    "02 · Jumeau IA, Cours, Projets & Notes": ("02 · AI Twin, Courses, Projects & Notes", "02 · Gemelo IA, cursos, proyectos y notas", "02 · KI-Zwilling, Kurse, Projekte & Notizen", "02 · AI 分身、课程、项目与笔记", "02 · AIツイン・講座・プロジェクト・ノート", "02 · Gemello IA, corsi, progetti e note", "02 · Gémeo IA, cursos, projetos e notas"),
    "Connaissances structurées et code open source": ("Structured knowledge and open-source code", "Conocimiento estructurado y código abierto", "Strukturiertes Wissen und Open-Source-Code", "结构化知识与开源代码", "構造化された知識とオープンソースコード", "Conoscenza strutturata e codice open source", "Conhecimento estruturado e código open source"),
    "Lancer le calculateur →": ("Launch calculator →", "Abrir calculadora →", "Rechner starten →", "启动计算器 →", "計算機を開く →", "Avvia il calcolatore →", "Abrir calculadora →"),
    "Explorer les mesures →": ("Explore benchmarks →", "Ver mediciones →", "Messwerte ansehen →", "查看实测数据 →", "計測結果を見る →", "Esplora le misure →", "Explorar medições →"),
    "Ouvrir le labo →": ("Open lab →", "Abrir laboratorio →", "Labor öffnen →", "打开实验室 →", "ラボを開く →", "Apri il lab →", "Abrir laboratório →"),
    "Entraîner un modèle →": ("Train a model →", "Entrenar un modelo →", "Modell trainieren →", "训练模型 →", "モデルを学習 →", "Addestra un modello →", "Treinar um modelo →"),
    "Ouvrir le chat →": ("Open chat →", "Abrir chat →", "Chat öffnen →", "打开对话 →", "チャットを開く →", "Apri la chat →", "Abrir chat →"),
    "Parcourir les cours →": ("Browse courses →", "Explorar cursos →", "Kurse durchsuchen →", "浏览课程 →", "講座を見る →", "Esplora i corsi →", "Explorar cursos →"),
    "Voir les projets →": ("View projects →", "Ver proyectos →", "Projekte ansehen →", "查看项目 →", "プロジェクトを見る →", "Vedi i progetti →", "Ver projetos →"),
    "Lire les notes →": ("Read notes →", "Leer notas →", "Notizen lesen →", "阅读笔记 →", "ノートを読む →", "Leggi le note →", "Ler notas →"),
    "iaops.fr · À propos & Méthode": ("iaops.fr · About & Method", "iaops.fr · Acerca de y método", "iaops.fr · Über mich & Methode", "iaops.fr · 关于与方法", "iaops.fr · 概要 & アプローチ", "iaops.fr · Chi sono e metodo", "iaops.fr · Sobre e método"),
    "Ingénierie IA orientée contraintes physiques.": ("Hardware-aware AI engineering.", "Ingeniería IA guiada por las restricciones físicas.", "Hardware-bewusstes KI-Engineering.", "面向物理约束的 AI 工程。", "物理的制約に向き合うAIエンジニアリング。", "Ingegneria IA guidata dai vincoli fisici.", "Engenharia de IA guiada por restrições físicas."),
}


def main() -> None:
    for i, lang in enumerate(LANGS):
        path = ROOT / "config" / "i18n" / f"ui.{lang}.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        strings = data.setdefault("strings", {})
        # Retire l'ancien starter lié à un employeur
        strings.pop("Comment tu as conçu la plateforme GPU-as-a-Service chez CA-GIP ?", None)
        for fr, trs in T.items():
            strings[fr] = trs[i]
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"ui.{lang}.json : {len(T)} chaînes ajoutées/mises à jour")


if __name__ == "__main__":
    main()
