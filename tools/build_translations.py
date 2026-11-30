#!/usr/bin/env python3
"""
Génère les traductions du site (UI + data + projets + cours).

Source : français. Cibles : en, es, de, zh, ja, it, pt.
Moteur : endpoint public Google Translate (clients5), avec cache local,
découpage en lots, reprises et repli sur MyMemory.

Usage:
  python3 tools/build_translations.py                 # toutes les langues
  python3 tools/build_translations.py --targets en,de # sélection
  python3 tools/build_translations.py --skip-educational
  python3 tools/build_translations.py --force
"""
from __future__ import annotations

import argparse
import html
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
I18N_DIR = ROOT / 'config' / 'i18n'
CACHE_PATH = ROOT / 'tools' / 'i18n_cache.json'
SOURCE_PATH = ROOT / 'tools' / 'i18n_clean.json'

TARGETS = {
    'en': 'en',
    'es': 'es',
    'de': 'de',
    'zh': 'zh-CN',
    'ja': 'ja',
    'it': 'it',
    'pt': 'pt',
}

# Termes à ne jamais traduire (identiques dans toutes les langues).
NO_TRANSLATE = {
    'CPU', 'GPU', 'RAM', 'VRAM', 'HBM3', 'DDR5', 'SRAM', 'ALU', 'SIMT',
    'WARP', 'PCIe', 'MLP Studio', 'LinkedIn', 'CV', 'MIRZA', 'HARNESS',
    'SANDBOX', 'HITL', 'LLM', 'LLMs', 'MLOps', 'AIOps', 'NVIDIA', 'OpenRouter',
    'Python', 'Rust', 'Go', 'C', 'C++', 'Jupyter', 'Numpy', 'Docker',
    'Kubernetes', 'SYSTEM:', 'SCAN:', 'DATA_VISUALIZATION:', 'FLORIAN (AI)',
}

# Ajouts manuels : fragments séparés par des balises HTML, unités dynamiques,
# infobulles Canvas, etc.
EXTRA_STRINGS = [
    ': 4 cœurs @ 4.5 GHz · Accès direct RAM 80 Go/s',
    ': 256 cœurs @ 1.8 GHz · VRAM interne 3000 Go/s',
    ": Tout calcul GPU exige de copier d'abord les données de la RAM vers la VRAM",
    'LANCER', 'RESET', 'RELANCER', 'REPRENDRE', 'PAUSE', 'ATTENTE', 'ACTIF',
    'DÉCODE', 'TERMINÉ', 'TOUS', 'CŒUR', 'CŒURS', 'Micro-cœurs',
    'TRANSFERT PCIe 5.0 (32 Go/s)',
    'Copie mémoire RAM vers VRAM en cours. Le CPU calcule déjà à 4.5 GHz...',
    'Le GPU est pénalisé par la Warp Divergence (moitié des cœurs masqués)...',
    'Les 256 cœurs SIMT ont liquidé le lot, le CPU vide sa file 4 par 4...',
    'Les 256 cœurs SIMT ont calculé les tenseurs en parallèle sur bus HBM3 3000 Go/s, tandis que le CPU a empilé des boucles séquentielles 4 par 4.',
    'Pixels mappés directement sur les 256 cœurs sans dépendance de données, surpassant le streaming séquentiel du CPU.',
    "Le Branch Predictor CPU (96% succès) n'a subi aucune bulle de pipeline, tandis que le GPU a divisé son débit par deux (Warp Divergence : 50% de cœurs gelés).",
    'RAM DDR5', 'Bus 64-bit', 'Débit :',
    'Mémoire centrale optimisée pour les flux séquentiels et accès scalaires rapides.',
    'Cache L3 & Spéculation', 'Latence :', 'Précision Predictor :',
    'Anticipation spéculative : exécute le if/else sans aucune bulle de pipeline à 4.5 GHz.',
    'Tampon haute vitesse évitant les allers-retours vers la RAM DDR5.',
    'Cœur CPU', 'Superscalaire 64-bit', 'Fréquence :', 'Architecture :',
    'Out-of-Order + Caches L1/L2', 'État :', 'Calcul ALU actif (4.5 GHz)',
    'Attente file',
    'Conçu pour maximiser la vitesse unitaire de chaque instruction grâce à une fréquence très haute.',
    'VRAM HBM3', 'Bus 4096-bit', 'Bande passante :',
    'Bus ultra-large alimentant simultanément les 256 cœurs SIMT en coefficients matriciels.',
    'Warp Scheduler', 'SIMT Hub', 'Granularité :',
    "Distribue les instructions identiques en lockstep sur l'ensemble des 16 multiprocesseurs.",
    'Streaming Multiprocessor', 'Micro-cœurs :',
    '16 ALUs SIMT (Total GPU : 256 cœurs)', 'Statut :',
    'Exécute la branche active sans interruption.',
    "Warp Divergence : 16 cœurs suspendus par le masque d'exécution (sérialisation forcée).",
    "16 micro-cœurs exécutant l'instruction matricielle en parallèle synchrone.",
    'Bus PCIe 5.0', 'Host-to-Device (H2D)', '32 Go/s (vs 3000 Go/s VRAM)',
    'Rôle :', 'Transfert cudaMemcpy (RAM vers VRAM)',
    "Goulot d'étranglement : Avant de pouvoir calculer, le GPU doit impérativement copier matrices ou données depuis la RAM centrale via le bus PCIe. Sans un lot de calcul suffisant (batch), cette copie neutralise le gain du GPU.",
    'Neurone', 'Biais :', 'Activation :', 'Sortie actuelle (x=5) :',
    'Synapse', '(Excitatrice)', '(Inhibitrice)', 'Poids :', 'Cible :',
    'Sortie cible (x=5) :', '0', '10',
    'MicroVM jetable (Non-root, sans reseau)',
    'Flux en direct', 'PROD', 'TRAIN', 'ENVOYER',
    'Poids synaptiques',
    'Chaque case = un poids. Bleu : positif · Rose : négatif · Intensité : force.',
    'Générateur de Fonction (6 termes)',
    'Générer (100 train + 50 val)',
    'Fonction aléatoire',
    'Validation (50 pts)',

    'PRÊT',
    'PASSE AVANT',
    "CALCUL DE L'ERREUR",
    'RÉTROPROPAGATION',
    'MISE À JOUR',

    'Le CPU = quelques experts rapides. Le GPU = une armée de petits ouvriers.',
    'Quelques experts polyvalents, très rapides.',
    "Des centaines d'ouvriers simples, qui travaillent ensemble.",
    'Choisissez une tâche, puis lancez la simulation pour voir qui termine en premier.',
    'Détails techniques',
    'La barre montre la progression. Le premier à 100 % a gagné.',
    'Des milliers de petits calculs indépendants peuvent être lancés en même temps : le GPU est fait pour ça.',
    'Chaque pixel est indépendant : le GPU peut les traiter tous en parallèle.',
    'Les décisions imprévisibles favorisent le CPU, qui anticipe beaucoup mieux que le GPU.',

    '— Les 256 cœurs SIMT ont calculé les tenseurs en parallèle sur bus HBM3 3000 Go/s, tandis que le CPU a empilé des boucles séquentielles 4 par 4.',
    '— Pixels mappés directement sur les 256 cœurs sans dépendance de données, surpassant le streaming séquentiel du CPU.',
    "— Le Branch Predictor CPU (96% succès) n'a subi aucune bulle de pipeline, tandis que le GPU a divisé son débit par deux (Warp Divergence : 50% de cœurs gelés).",
    '— Copie mémoire RAM vers VRAM en cours. Le CPU calcule déjà à 4.5 GHz...',
    '4.5 GHz (Latence minimale)', '32 threads / warp', 'Reduire',

    '50 train + 25 val', 'Train', 'Val', 'NN',
]

EXTRA_PATTERNS = [
    'Localisation : {0}',
    'Âge : {0} ans',
    '{0} tâches',
    '{0} / unité',
    'SCAN: {0} / {1}',
    'DATA_VISUALIZATION: {0} / {1}',
    'Slide {0}',
    'VAINQUEUR : GPU ({0}x plus rapide)',
    'VAINQUEUR : CPU ({0}x plus rapide)',
    '− {0} $ / an',
    '~ {0} Vols A/R Paris-NY',
    'Cœur CPU {0}',
    'Cible : H{0}-{1}',
    'Neurone H{0}-{1}',
    'Micro-cœurs : {0}',
    'Erreur serveur HTTP {0}',
    'CŒUR {0}',
]

# Corrections terminologiques après traduction automatique.
TERM_FIXES = {
    'en': [
        ('CTL', 'CLT'),
        ('Architecture Transform', 'Transformer Architecture'),
        ('(CTL)', '(CLT)'),
        ('MATERIAL & ECO-DESIGN', 'HARDWARE & ECO-DESIGN'),
        ('M.L.', 'ML'),
        ('HEART', 'CORE'), ('Heart', 'Core'), ('heart', 'core'),
        ('HEARTS', 'CORES'), ('Hearts', 'Cores'), ('hearts', 'cores'),
        ('CŒUR', 'CORE'), ('CŒURS', 'CORES'), ('cœurs', 'cores'), ('cœur', 'core'),
    ],
    'de': [
        ('Digital Twin', 'Digitaler Zwilling'),
        ('Digital twin', 'Digitaler Zwilling'),
        ('256 CORES', '256 KERNE'),
        ('256 CORE', '256 KERNE'),
        ('CORES', 'KERNE'),
        ('CORE', 'KERN'),
        ('Cores', 'Kerne'),
        ('Core', 'Kern'),
        ('cores', 'Kerne'),
        ('core', 'Kern'),
        ('CTL', 'ZGWS'),
        ('HEART', 'KERN'),
        ('HEARTS', 'KERNE'),
        ('Heart', 'Kern'),
        ('Hearts', 'Kerne'),
        ('Architekturtransformation', 'Transformer-Architektur'),
        ('Normalgesetz', 'Normalverteilung'),
        ('(Gaussian & AI)', '(Gauß & KI)'),
        ('MATERIAL & ECO-DESIGN', 'HARDWARE & ECO-DESIGN'),
        ('M.L.', 'ML'),
        ('HERZ', 'KERN'), ('Herz', 'Kern'), ('herz', 'kern'),
        ('HERZEN', 'KERNE'), ('Herzen', 'Kerne'), ('Herz', 'Kern'),
        ('CŒUR', 'KERN'), ('CŒURS', 'KERNE'), ('cœurs', 'Kerne'), ('cœur', 'Kern'),
    ],
    'es': [
        ('Digital Twin', 'Gemelo Digital'),
        ('Digital twin', 'Gemelo digital'),
        ('256 CORES', '256 NÚCLEOS'),
        ('256 CORE', '256 NÚCLEOS'),
        ('CORES', 'NÚCLEOS'),
        ('CORE', 'NÚCLEO'),
        ('Cores', 'Núcleos'),
        ('Core', 'Núcleo'),
        ('cores', 'núcleos'),
        ('core', 'núcleo'),
        ('CTL', 'TCL'),
        ('HEART', 'NÚCLEO'),
        ('HEARTS', 'NÚCLEOS'),
        ('Heart', 'Núcleo'),
        ('Hearts', 'Núcleos'),
        ('Arquitectura Transform', 'Arquitectura Transformer'),
        ('M.L.', 'ML'),
        ('CORAZÓN', 'NÚCLEO'), ('Corazón', 'Núcleo'), ('corazón', 'núcleo'),
        ('CORAZONES', 'NÚCLEOS'), ('Corazones', 'Núcleos'),
        ('CŒUR', 'NÚCLEO'), ('CŒURS', 'NÚCLEOS'), ('cœurs', 'núcleos'), ('cœur', 'núcleo'),
    ],
    'it': [
        ('Digital Twin', 'Gemello Digitale'),
        ('256 CORES', '256 NUCLEI'),
        ('256 CORE', '256 NUCLEI'),
        ('CORES', 'NUCLEI'),
        ('CORE', 'NUCLEO'),
        ('Cores', 'Nuclei'),
        ('Core', 'Nucleo'),
        ('cores', 'nuclei'),
        ('core', 'nucleo'),
        ('CTL', 'TLC'),
        ('HEART', 'NUCLEO'),
        ('HEARTS', 'NUCLEI'),
        ('Heart', 'Nucleo'),
        ('Hearts', 'Nuclei'),
        ('Architettura Transform', 'Architettura Transformer'),
        ('M.L.', 'ML'),
        ('CUORE', 'NUCLEO'), ('Cuore', 'Nucleo'), ('cuore', 'nucleo'),
        ('CUORI', 'NUCLEI'), ('Cuori', 'Nuclei'), ('cuori', 'nuclei'),
        ('CŒUR', 'NUCLEO'), ('CŒURS', 'NUCLEI'), ('cœurs', 'nuclei'), ('cœur', 'nucleo'),
    ],
    'pt': [
        ('Digital Twin', 'Gémeo Digital'),
        ('256 CORES', '256 NÚCLEOS'),
        ('256 CORE', '256 NÚCLEOS'),
        ('CORES', 'NÚCLEOS'),
        ('CORE', 'NÚCLEO'),
        ('Cores', 'Núcleos'),
        ('Core', 'Núcleo'),
        ('cores', 'núcleos'),
        ('core', 'núcleo'),
        ('CTL', 'TLC'),
        ('HEART', 'NÚCLEO'),
        ('HEARTS', 'NÚCLEOS'),
        ('Heart', 'Núcleo'),
        ('Hearts', 'Núcleos'),
        ('Arquitetura Transform', 'Arquitetura Transformer'),
        ('M.L.', 'ML'),
        ('CORAÇÃO', 'NÚCLEO'), ('Coração', 'Núcleo'), ('coração', 'núcleo'),
        ('CORAÇÕES', 'NÚCLEOS'), ('Corações', 'Núcleos'),
        ('CŒUR', 'NÚCLEO'), ('CŒURS', 'NÚCLEOS'), ('cœurs', 'núcleos'), ('cœur', 'núcleo'),
    ],
    'zh': [
        ('Digital Twin', '数字孪生'),
        ('CPU核核心', 'CPU核心'),
        ('核核心', '核心'),
        ('心脏', '核心'),
        ('CŒUR', '核心'),
        ('CŒURS', '核心'),
        ('CORE', '核心'),
        ('CORES', '核心'),
        ('Core', '核心'),
        ('cores', '核心'),
        ('(CTL)', ''),
        ('CTL', ''),
        ('HEART', '核心'),
        ('HEARTS', '核心'),
        ('心{0}', '核心 {0}'),
    ],
    'ja': [
        ('Digital Twin', 'デジタルツイン'),
        ('CORE', 'コア'),
        ('CORES', 'コア'),
        ('Core', 'コア'),
        ('cores', 'コア'),
        ('(CTL)', ''),
        ('CTL', ''),
        ('HEART', 'コア'),
        ('HEARTS', 'コア'),
        ('ハート{0}', 'コア {0}'), ('ハート', 'コア'),
    ],
}

# Quelques traductions critiques que l'on préfère fixer à la main.
MANUAL_OVERRIDES = {
    'en': {
        'God Tier': 'God Tier',
        'Mirza connecte. Posez votre question par ecrit, je vous reponds de maniere concise.': "Mirza is connected. Ask your question in writing, I'll answer concisely.",
        'ENVOYER': 'SEND',
        'Accueil': 'Home',
        'Jumeau Numérique': 'Digital Twin',
        'JUMEAU NUMÉRIQUE': 'DIGITAL TWIN',
        'Projets': 'Projects',
        'Pédagogie': 'Education',
        'Mes Projets': 'My Projects',
        'Projets open source': 'Open-source projects',
        'Intérêts / Passions': 'Interests / Passions',
        'Notions & Hobbies': 'Basics & Hobbies',
        'Expert / Data': 'Expert / Data',
        'God Tier': 'God Tier',
        'Envoyer': 'Send',
        'Chargement...': 'Loading...',
        'Coming soon...': 'Coming soon...',
        'Tous': 'All',
        'TOUS': 'ALL',
        'MODULES PAR CHAPITRE': 'MODULES BY CHAPTER',
        'COURS ACTIF': 'ACTIVE COURSE',
        'Chapitre': 'Chapter',
        'ans': 'years',
        'ACTIF': 'ACTIVE',
        'ATTENTE': 'WAITING',
        'DÉCODE': 'DECODE',
        'TERMINÉ': 'DONE',
        'RELANCER': 'RESTART',
        'REPRENDRE': 'RESUME',
        'LANCER': 'START',
        'RESET': 'RESET',
        'VAINQUEUR : GPU': 'WINNER: GPU',
        'VAINQUEUR : CPU': 'WINNER: CPU',
        'ACCEDER AUX ENSEIGNEMENTS_': 'ACCESS THE COURSES_',
        'ACCEDER AU JUMEAU NUMÉRIQUE_': 'ACCESS THE DIGITAL TWIN_',
        'CPU TERMINE 1ER !': 'CPU FINISHES FIRST!',
        'GPU TERMINE 1ER !': 'GPU FINISHES FIRST!',
        'Pourquoi ?': 'Why?',
        'Architecture :': 'Architecture:',
        'Charge de calcul': 'Workload',
        'Télémétrie': 'Telemetry',
        'Comparatif': 'Comparison',
        'Prêt à lancer.': 'Ready to start.',
        'Calcul en cours...': 'Computing...',
        'Prêt à lancer la simulation.': 'Ready to start the simulation.',
    },
    'es': {
        'PASSE AVANT': 'PROPAGACIÓN HACIA ADELANTE',
        'MISE À JOUR': 'ACTUALIZACIÓN',
        "CALCUL DE L'ERREUR": 'CÁLCULO DEL ERROR',
        'Connexion au Jumeau Numérique établie.': 'Conexión con el Gemelo Digital establecida.',
        'ACCEDER AUX ENSEIGNEMENTS_': 'ACCEDER A LAS LECCIONES_',
        'DÉCOUVRIR_': 'DESCUBRIR_',
        'VOIR LA DÉMO_': 'VER LA DEMO_',
        'Expert IA & MLOps': 'Experto en IA y MLOps',
        'God Tier': 'Nivel Dios',
        'Mirza connecte. Posez votre question par ecrit, je vous reponds de maniere concise.': "Mirza conectado. Escribe tu pregunta y te responderé de forma concisa.",
        'ENVOYER': 'ENVIAR',
        'Accueil': 'Inicio', 'Jumeau Numérique': 'Gemelo Digital',
        'JUMEAU NUMÉRIQUE': 'GEMELO DIGITAL', 'Projets': 'Proyectos',
        'Pédagogie': 'Pedagogía', 'Mes Projets': 'Mis Proyectos',
        'Envoyer': 'Enviar', 'Chargement...': 'Cargando...',
        'TOUS': 'TODOS', 'Chapitre': 'Capítulo', 'ans': 'años',
        'ACTIF': 'ACTIVO', 'ATTENTE': 'ESPERA', 'DÉCODE': 'DECODIFICAR',
        'TERMINÉ': 'TERMINADO', 'LANCER': 'INICIAR', 'RESET': 'REINICIAR',
        'RELANCER': 'REINICIAR', 'REPRENDRE': 'REANUDAR',
        'VAINQUEUR : GPU': 'GANADOR: GPU', 'VAINQUEUR : CPU': 'GANADOR: CPU',
        'CPU TERMINE 1ER !': '¡LA CPU TERMINA PRIMERO!',
        'GPU TERMINE 1ER !': '¡LA GPU TERMINA PRIMERO!',
        'Pourquoi ?': '¿Por qué?', 'Architecture :': 'Arquitectura:',
        'Charge de calcul': 'Carga de trabajo', 'Télémétrie': 'Telemetría',
        'Comparatif': 'Comparativa', 'Prêt à lancer.': 'Listo para iniciar.',
        'Calcul en cours...': 'Calculando...',
        'Prêt à lancer la simulation.': 'Listo para iniciar la simulación.',
    },
    'de': {
        'Connexion au Jumeau Numérique établie.': 'Verbindung zum digitalen Zwilling hergestellt.',
        'God Tier': 'God Tier',
        'Mirza connecte. Posez votre question par ecrit, je vous reponds de maniere concise.': "Mirza ist verbunden. Stelle deine Frage schriftlich, ich antworte dir kurz.",
        'ENVOYER': 'SENDEN',
        'Accueil': 'Startseite', 'Jumeau Numérique': 'Digitaler Zwilling',
        'JUMEAU NUMÉRIQUE': 'DIGITALER ZWILLING', 'Projets': 'Projekte',
        'Pédagogie': 'Didaktik', 'Mes Projets': 'Meine Projekte',
        'Envoyer': 'Senden', 'Chargement...': 'Lädt...',
        'TOUS': 'ALLE', 'Chapitre': 'Kapitel', 'ans': 'Jahre',
        'ACTIF': 'AKTIV', 'ATTENTE': 'WARTEN', 'DÉCODE': 'DEKODIEREN',
        'TERMINÉ': 'FERTIG', 'LANCER': 'STARTEN', 'RESET': 'ZURÜCKSETZEN',
        'RELANCER': 'NEU STARTEN', 'REPRENDRE': 'FORTSETZEN',
        'VAINQUEUR : GPU': 'GEWINNER: GPU', 'VAINQUEUR : CPU': 'GEWINNER: CPU',
        'CPU TERMINE 1ER !': 'CPU FINISHES FIRST!'.replace('FINISHES FIRST', 'ZIEHT ZUERST EIN'),
        'GPU TERMINE 1ER !': 'GPU FINISHES FIRST!'.replace('FINISHES FIRST', 'ZIEHT ZUERST EIN'),
        'Pourquoi ?': 'Warum?', 'Architecture :': 'Architektur:',
        'Charge de calcul': 'Rechenlast', 'Télémétrie': 'Telemetrie',
        'Comparatif': 'Vergleich', 'Prêt à lancer.': 'Bereit zum Start.',
        'Calcul en cours...': 'Berechnung läuft...',
        'Prêt à lancer la simulation.': 'Bereit, die Simulation zu starten.',
    },
    'it': {
        'Connexion au Jumeau Numérique établie.': 'Connessione al Gemello Digitale stabilita.',
        'ACCEDER AU JUMEAU NUMÉRIQUE_': 'ACCEDI AL GEMELLO DIGITALE_',
        'ACCEDER AUX ENSEIGNEMENTS_': 'ACCEDI ALLE LEZIONI_',
        'Expert IA & MLOps': 'Esperto di IA e MLOps',
        'God Tier': 'Livello Dio',
        'Mirza connecte. Posez votre question par ecrit, je vous reponds de maniere concise.': "Mirza è connesso. Scrivi la tua domanda, ti risponderò in modo conciso.",
        'ENVOYER': 'INVIA',
        'Accueil': 'Home', 'Jumeau Numérique': 'Gemello Digitale',
        'JUMEAU NUMÉRIQUE': 'GEMMELLO DIGITALE', 'Projets': 'Progetti',
        'Pédagogie': 'Didattica', 'Mes Projets': 'I Miei Progetti',
        'Envoyer': 'Invia', 'Chargement...': 'Caricamento...',
        'TOUS': 'TUTTI', 'Chapitre': 'Capitolo', 'ans': 'anni',
        'ACTIF': 'ATTIVO', 'ATTENTE': 'IN ATTESA', 'DÉCODE': 'DECODIFICA',
        'TERMINÉ': 'COMPLETATO', 'LANCER': 'AVVIA', 'RESET': 'RESET',
        'RELANCER': 'RIAVVIA', 'REPRENDRE': 'RIPRENDI',
        'VAINQUEUR : GPU': 'VINCITORE: GPU', 'VAINQUEUR : CPU': 'VINCITORE: CPU',
        'CPU TERMINE 1ER !': 'LA CPU TERMINA PER PRIMA!',
        'GPU TERMINE 1ER !': 'LA GPU TERMINA PER PRIMA!',
        'Pourquoi ?': 'Perché?', 'Architecture :': 'Architettura:',
        'Charge de calcul': 'Carico di calcolo', 'Télémétrie': 'Telemetria',
        'Comparatif': 'Confronto', 'Prêt à lancer.': 'Pronto a partire.',
        'Calcul en cours...': 'Calcolo in corso...',
        'Prêt à lancer la simulation.': 'Pronto ad avviare la simulazione.',
    },
    'pt': {
        'PRÊT': 'PRONTO',
        'PASSE AVANT': 'PROPAGAÇÃO DIRETA',
        'MISE À JOUR': 'ATUALIZAÇÃO',
        "CALCUL DE L'ERREUR": 'CÁLCULO DO ERRO',
        'Connexion au Jumeau Numérique établie.': 'Ligação ao Gémeo Digital estabelecida.',
        'ACCEDER AU JUMEAU NUMÉRIQUE_': 'ACEDER AO GÉMEO DIGITAL_',
        'ACCEDER AUX ENSEIGNEMENTS_': 'ACEDER ÀS AULAS_',
        'DÉCOUVRIR_': 'DESCOBRIR_',
        'VOIR LA DÉMO_': 'VER A DEMO_',
        'Expert IA & MLOps': 'Especialista em IA e MLOps',
        'God Tier': 'Nível Deus',
        'Mirza connecte. Posez votre question par ecrit, je vous reponds de maniere concise.': "O Mirza está ligado. Escreve a tua pergunta, respondo de forma concisa.",
        'ENVOYER': 'ENVIAR',
        'Accueil': 'Início', 'Jumeau Numérique': 'Gémeo Digital',
        'JUMEAU NUMÉRIQUE': 'GÉMEO DIGITAL', 'Projets': 'Projetos',
        'Pédagogie': 'Pedagogia', 'Mes Projets': 'Meus Projetos',
        'Envoyer': 'Enviar', 'Chargement...': 'Carregando...',
        'TOUS': 'TODOS', 'Chapitre': 'Capítulo', 'ans': 'anos',
        'ACTIF': 'ATIVO', 'ATTENTE': 'EM ESPERA', 'DÉCODE': 'DECODIFICAR',
        'TERMINÉ': 'CONCLUÍDO', 'LANCER': 'INICIAR', 'RESET': 'REINICIAR',
        'RELANCER': 'REINICIAR', 'REPRENDRE': 'RETOMAR',
        'VAINQUEUR : GPU': 'VENCEDOR: GPU', 'VAINQUEUR : CPU': 'VENCEDOR: CPU',
        'CPU TERMINE 1ER !': 'A CPU TERMINA PRIMEIRO!',
        'GPU TERMINE 1ER !': 'A GPU TERMINA PRIMEIRO!',
        'Pourquoi ?': 'Porquê?', 'Architecture :': 'Arquitetura:',
        'Charge de calcul': 'Carga de cálculo', 'Télémétrie': 'Telemetria',
        'Comparatif': 'Comparação', 'Prêt à lancer.': 'Pronto para iniciar.',
        'Calcul en cours...': 'Calculando...',
        'Prêt à lancer la simulation.': 'Pronto para iniciar a simulação.',
    },
    'zh': {
        'Chaque case = un poids. Bleu : positif · Rose : négatif · Intensité : force.': '每个方格 = 一个权重。蓝色：正值 · 粉色：负值 · 亮度：权重强度。',
        'Générateur de Fonction (6 termes)': '函数生成器（6 项）',
        'Validation (50 pts)': '验证（50 个点）',
        'PRÊT': '准备就绪',
        'PASSE AVANT': '前向传播',
        'MISE À JOUR': '权重更新',
        "CALCUL DE L'ERREUR": '误差计算',
        'Connexion au Jumeau Numérique établie.': '已与数字孪生建立连接。',
        'MODÈLE :': '模型：',
        'Profil chargé :': '个人资料已加载：',
        'Expert IA & MLOps': 'AI 与 MLOps 专家',
        'God Tier': '神级',
        'Notions & Hobbies': '基础与爱好',
        'Expert / Data': '专家 / 数据',
        'Intérêts / Passions': '兴趣 / 爱好',
        'Mirza connecte. Posez votre question par ecrit, je vous reponds de maniere concise.': "Mirza 已连接。请输入你的问题，我会简洁地回答。",
        'ENVOYER': '发送',
        'Accueil': '首页', 'Jumeau Numérique': '数字孪生', 'JUMEAU NUMÉRIQUE': '数字孪生',
        'Projets': '项目', 'Pédagogie': '教学', 'Mes Projets': '我的项目',
        'Envoyer': '发送', 'Chargement...': '加载中...', 'TOUS': '全部',
        'Chapitre': '章节', 'ans': '岁', 'ACTIF': '运行中', 'ATTENTE': '等待',
        'DÉCODE': '解码', 'TERMINÉ': '完成', 'LANCER': '启动', 'RESET': '重置',
        'RELANCER': '重新启动', 'REPRENDRE': '继续', 'VAINQUEUR : GPU': '获胜者：GPU',
        'VAINQUEUR : CPU': '获胜者：CPU', 'CPU TERMINE 1ER !': 'CPU 率先完成！',
        'GPU TERMINE 1ER !': 'GPU 率先完成！', 'Pourquoi ?': '为什么？',
        'Architecture :': '架构：', 'Charge de calcul': '计算负载',
        'Télémétrie': '遥测', 'Comparatif': '对比', 'Prêt à lancer.': '准备启动。',
        'Calcul en cours...': '计算中...', 'Prêt à lancer la simulation.': '准备启动模拟。',
    },
    'ja': {
        'Chaque case = un poids. Bleu : positif · Rose : négatif · Intensité : force.': '各マス = 1つの重み。青：正 · ピンク：負 · 明るさ：重みの強さ。',
        'Générateur de Fonction (6 termes)': '関数ジェネレーター（6項）',
        'Validation (50 pts)': '検証（50点）',
        'PRÊT': '準備完了',
        'PASSE AVANT': '順伝播',
        'MISE À JOUR': '更新',
        "CALCUL DE L'ERREUR": '誤差の計算',
        'Connexion au Jumeau Numérique établie.': 'デジタルツインへの接続が確立されました。',
        'VOIR LA DÉMO_': 'デモを見る_',
        'Expert IA & MLOps': 'AI・MLOps エキスパート',
        'God Tier': '神レベル',
        'Notions & Hobbies': '基礎と趣味',
        'Expert / Data': 'エキスパート / データ',
        'Intérêts / Passions': '興味 / 趣味',
        'Mirza connecte. Posez votre question par ecrit, je vous reponds de maniere concise.': "Mirza に接続しました。質問を入力してください。簡潔にお答えします。",
        'ENVOYER': '送信',
        'Accueil': 'ホーム', 'Jumeau Numérique': 'デジタルツイン', 'JUMEAU NUMÉRIQUE': 'デジタルツイン',
        'Projets': 'プロジェクト', 'Pédagogie': '教育', 'Mes Projets': '私のプロジェクト',
        'Envoyer': '送信', 'Chargement...': '読み込み中...', 'TOUS': 'すべて',
        'Chapitre': '章', 'ans': '歳', 'ACTIF': '稼働中', 'ATTENTE': '待機',
        'DÉCODE': 'デコード', 'TERMINÉ': '完了', 'LANCER': '開始', 'RESET': 'リセット',
        'RELANCER': '再開始', 'REPRENDRE': '再開', 'VAINQUEUR : GPU': '勝者：GPU',
        'VAINQUEUR : CPU': '勝者：CPU', 'CPU TERMINE 1ER !': 'CPU が最初に完了！',
        'GPU TERMINE 1ER !': 'GPU が最初に完了！', 'Pourquoi ?': 'なぜ？',
        'Architecture :': 'アーキテクチャ：', 'Charge de calcul': '計算負荷',
        'Télémétrie': 'テレメトリ', 'Comparatif': '比較', 'Prêt à lancer.': '開始準備完了。',
        'Calcul en cours...': '計算中...', 'Prêt à lancer la simulation.': 'シミュレーションを開始する準備ができました。',
    },
}


def split_long_text(text: str, limit: int = 1500) -> list[str]:
    """Découpe un texte long en morceaux <= limit, aux frontières de phrases."""
    if len(text) <= limit:
        return [text]
    chunks = []
    remaining = text
    while len(remaining) > limit:
        window = remaining[:limit]
        cut = max(
            window.rfind('. '), window.rfind('! '), window.rfind('? '),
            window.rfind('; '), window.rfind('\n'), window.rfind(' ')
        )
        if cut < limit * 0.4:
            cut = limit
        else:
            cut += 1
        chunks.append(remaining[:cut])
        remaining = remaining[cut:]
    if remaining:
        chunks.append(remaining)
    return chunks


class Translator:
    def __init__(self, target: str, cache: dict, force: bool = False, batch_chars: int = 1600):
        self.target = target
        self.google_code = TARGETS[target]
        self.cache = cache
        self.force = force
        self.requests = 0
        self.batch_chars = batch_chars

    def _cache_key(self, text: str) -> str:
        return f'{self.target}\x00{text}'

    def _fetch(self, q: str) -> str:
        url = (
            'https://clients5.google.com/translate_a/t?client=dict-chrome-ex'
            f'&sl=fr&tl={urllib.parse.quote(self.google_code)}&q={urllib.parse.quote(q)}'
        )
        req = urllib.request.Request(url, headers={
            'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 '
                          '(KHTML, like Gecko) Chrome/124.0 Safari/537.36',
            'Accept-Language': 'fr,en;q=0.8',
        })
        with urllib.request.urlopen(req, timeout=35) as resp:
            raw = resp.read().decode('utf-8', errors='replace')
        data = json.loads(raw)
        if isinstance(data, list):
            if data and isinstance(data[0], list):
                return ''.join(part[0] for part in data if part and part[0])
            return ''.join(str(x) for x in data)
        if isinstance(data, dict):
            return data.get('translation') or data.get('translatedText') or ''
        return str(data)

    def _fetch_multi(self, texts: list[str]) -> list[str]:
        """Traduit plusieurs textes en un appel via des paramètres q répétés."""
        parts = [f'q={urllib.parse.quote(t)}' for t in texts]
        url = (
            'https://clients5.google.com/translate_a/t?client=dict-chrome-ex'
            f'&sl=fr&tl={urllib.parse.quote(self.google_code)}&' + '&'.join(parts)
        )
        req = urllib.request.Request(url, headers={
            'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 '
                          '(KHTML, like Gecko) Chrome/124.0 Safari/537.36',
            'Accept-Language': 'fr,en;q=0.8',
        })
        with urllib.request.urlopen(req, timeout=40) as resp:
            raw = resp.read().decode('utf-8', errors='replace')
        data = json.loads(raw)
        if not isinstance(data, list):
            raise ValueError('réponse multi-q inattendue')
        out = []
        for item in data:
            if isinstance(item, list):
                out.append(''.join(str(x) for x in item if isinstance(x, str)))
            else:
                out.append(str(item))
        return out

    def _mymemory(self, text: str) -> str:
        pair = f'fr|{self.google_code.split("-")[0]}'
        url = ('https://api.mymemory.translated.net/get?q='
               + urllib.parse.quote(text[:500]) + '&langpair=' + urllib.parse.quote(pair))
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = json.loads(resp.read().decode('utf-8', errors='replace'))
        return (data.get('responseData') or {}).get('translatedText') or text

    def translate_one(self, text: str, retries: int = 6) -> str:
        key = self._cache_key(text)
        if not self.force and key in self.cache:
            return self.cache[key]
        if not text.strip():
            return text
        last_err = None
        for attempt in range(retries):
            try:
                out = self._fetch(text)
                if out:
                    self.cache[key] = out
                    return out
            except Exception as err:  # noqa: BLE001
                last_err = err
                time.sleep(min(20, 1.5 * (attempt + 1) + attempt * 1.5))
        try:
            out = self._mymemory(text)
            if out:
                self.cache[key] = out
                return out
        except Exception:  # noqa: BLE001
            pass
        print(f'  [!] échec {self.target}: {text[:60]!r} ({last_err})', file=sys.stderr)
        return text

    def translate_many(self, texts, max_chars: int | None = None) -> dict[str, str]:
        max_chars = max_chars or self.batch_chars
        unique = list(dict.fromkeys(t for t in texts if t and t.strip()))
        results: dict[str, str] = {}
        todo = []
        for text in unique:
            key = self._cache_key(text)
            if not self.force and key in self.cache:
                results[text] = self.cache[key]
            elif len(text) > 1800:
                # Découpe les paragraphes trop longs pour l'URL du moteur.
                chunks = split_long_text(text, 1500)
                translated_chunks = [self.translate_one(chunk) for chunk in chunks]
                results[text] = ''.join(translated_chunks)
                self.cache[key] = results[text]
            else:
                todo.append(text)

        # Découpe en lots en respectant la taille maximale.
        batches, current, size = [], [], 0
        for text in todo:
            cost = len(text) + 12
            if current and size + cost > max_chars:
                batches.append(current)
                current, size = [], 0
            current.append(text)
            size += cost
        if current:
            batches.append(current)

        for batch in batches:
            results.update(self._translate_batch(batch))
            time.sleep(0.5)
        return results

    def _translate_batch(self, batch: list[str]) -> dict[str, str]:
        if not batch:
            return {}
        if len(batch) == 1:
            text = batch[0]
            return {text: self.translate_one(text)}

        # L'API accepte plusieurs paramètres q et renvoie un tableau ordonné.
        # On limite la taille de l'URL pour rester sous les limites du service.
        estimated = sum(len(urllib.parse.quote(t)) + 3 for t in batch)
        if estimated > 6500 and len(batch) > 1:
            mid = max(1, len(batch) // 2)
            left = self._translate_batch(batch[:mid])
            right = self._translate_batch(batch[mid:])
            left.update(right)
            return left

        try:
            outs = self._fetch_multi(batch)
            if len(outs) == len(batch):
                translated = {}
                for text, value in zip(batch, outs):
                    value = value.strip()
                    translated[text] = value
                    self.cache[self._cache_key(text)] = value
                self.requests += 1
                return translated
            print(f'  [!] réponse multi-q {len(outs)}/{len(batch)}, découpage...', file=sys.stderr)
        except Exception as err:  # noqa: BLE001
            print(f'  [!] lot multi-q échoué ({err}), découpage...', file=sys.stderr)

        mid = max(1, len(batch) // 2)
        left = self._translate_batch(batch[:mid])
        right = self._translate_batch(batch[mid:])
        left.update(right)
        return left


# ---------------------------------------------------------------------------
# Traduction des structures JSON
# ---------------------------------------------------------------------------
KEEP_KEYS = {
    'name', 'email', 'linkedin', 'website', 'cv_link', 'url', 'demoVideo',
    'birth', 'birth_date', 'id', 'domainId', 'chapterNum', 'slides',
    'colabLink', 'tags',
}
TRANSLATE_KEYS = {
    'title', 'description', 'role', 'tagline', 'location', 'company',
    'period', 'details', 'desc', 'breed', 'personality', 'job', 'note',
    'cognitive_style', 'coding_habits', 'temperament', 'values',
    'domainTitle', 'chapterTitle', 'chapterShort', 'content',
}
URL_RE = re.compile(r'^(https?://|mailto:|www\.)', re.I)
DATE_RE = re.compile(r'^\d{4}-\d{2}-\d{2}$')


def translate_scalar(translator: Translator, key: str, value: str) -> str:
    if not isinstance(value, str) or not value.strip():
        return value
    if key in ('url', 'demoVideo', 'email', 'linkedin', 'website', 'cv_link',
               'birth', 'birth_date', 'id', 'domainId', 'chapterNum'):
        return value
    if URL_RE.match(value) or DATE_RE.match(value):
        return value
    if key == 'name':
        return value
    if key == 'tags':
        return value
    if key in ('company', 'location') and not re.search(r'[À-ÿ]', value):
        # Les noms de villes / entreprises restent inchangés.
        return value
    if key == 'company':
        return value
    return translator.translate_one(value)


def translate_json_value(translator: Translator, value, key=''):
    if isinstance(value, dict):
        return {k: translate_json_value(translator, v, k) for k, v in value.items()}
    if isinstance(value, list):
        # Les tableaux de chaînes (compétences, intérêts, tags...) sont traduits.
        return [translate_json_value(translator, v, key) for v in value]
    if isinstance(value, str):
        if key in ('name', 'email', 'linkedin', 'website', 'cv_link', 'url',
                   'demoVideo', 'birth', 'birth_date', 'id', 'domainId',
                   'chapterNum', 'tags'):
            return value
        if URL_RE.match(value) or DATE_RE.match(value):
            return value
        if key in ('company', 'location') and not re.search(r'[À-ÿ]', value):
            return value
        return translator.translate_one(value)
    return value


# ---------------------------------------------------------------------------
# Traduction HTML (cours)
# ---------------------------------------------------------------------------
TAG_RE = re.compile(r'(<[^>]+>)')
SKIP_TAGS = {'code', 'pre', 'script', 'style', 'kbd', 'samp', 'textarea'}
ATTR_TEXT_RE = re.compile(r'''\b(alt|title|aria-label)\s*=\s*("([^"]*)"|'([^']*)')''', re.I)


def translate_html(translator: Translator, content: str) -> str:
    if not content or '<' not in content:
        return translator.translate_one(content) if content else content

    tokens = TAG_RE.split(content)
    stack = []
    text_jobs = []  # (token_index, leading, core, trailing)
    attr_jobs = []  # (token_index, attr_name, quote, value)

    for i, token in enumerate(tokens):
        if not token:
            continue
        if token.startswith('<'):
            m = re.match(r'<\s*(/?)\s*([a-zA-Z0-9:-]+)([^>]*)>', token)
            if not m:
                continue
            closing, tag, rest = m.group(1), m.group(2).lower(), m.group(3)
            self_closing = rest.rstrip().endswith('/') or tag in {
                'br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'path',
                'circle', 'rect', 'line', 'polyline', 'polygon', 'stop',
                'use', 'ellipse',
            }
            classes = re.search(r'class\s*=\s*["\']([^"\']*)["\']', rest, re.I)
            class_list = classes.group(1) if classes else ''
            if closing:
                if stack:
                    stack.pop()
            elif not self_closing:
                stack.append((tag, class_list))
            # Attributs textuels (alt, aria-label, title)
            for am in ATTR_TEXT_RE.finditer(token):
                name = am.group(1)
                quote = '"' if am.group(2).startswith('"') else "'"
                value = am.group(3) if am.group(3) is not None else am.group(4)
                if value and value.strip() and re.search(r'[A-Za-zÀ-ÿ]', value):
                    attr_jobs.append((i, name, quote, value))
            continue

        # Nœud texte
        if any(tag in SKIP_TAGS for tag, _ in stack):
            continue
        if any('math-tex' in cls or 'katex' in cls for _, cls in stack):
            continue
        raw = token
        if not raw.strip():
            continue
        decoded = html.unescape(raw)
        if not re.search(r'[A-Za-zÀ-ÿ\u4e00-\u9fff]', decoded):
            continue
        # Ignore les étiquettes purement techniques d'une ou deux lettres
        core = decoded.strip()
        if len(core) <= 2 and core.isupper():
            continue
        leading = decoded[:len(decoded) - len(decoded.lstrip())]
        trailing = decoded[len(decoded.rstrip()):]
        text_jobs.append((i, leading, core, trailing))

    # Traduit tous les textes du document en un minimum de requêtes.
    texts = [job[2] for job in text_jobs]
    values = [job[3] for job in attr_jobs]
    translated = translator.translate_many(texts + values)

    for i, leading, core, trailing in text_jobs:
        out = fix_terms(translator.target, translated.get(core, core))
        tokens[i] = leading + html.escape(out, quote=False) + trailing

    for i, name, quote, value in attr_jobs:
        out = fix_terms(translator.target, translated.get(value, value))
        escaped = html.escape(out, quote=True).replace('&#x27;', "'")
        tokens[i] = re.sub(
            rf'(\b{re.escape(name)}\s*=\s*){quote}[^{quote}]*{quote}',
            lambda m: m.group(1) + quote + escaped + quote,
            tokens[i], count=1, flags=re.I
        )

    return ''.join(tokens)


# ---------------------------------------------------------------------------
# Génération des fichiers
# ---------------------------------------------------------------------------
def fix_terms(target: str, text: str) -> str:
    # Les formes plurielles doivent être remplacées avant les singulières
    # (ex. HERZEN avant HERZ), sinon on obtient des mots tronqués.
    fixes = sorted(TERM_FIXES.get(target, []), key=lambda pair: -len(pair[0]))
    for src, dst in fixes:
        text = text.replace(src, dst)
    text = text.replace('\\/', '/')
    # Les langues cibles n'utilisent pas l'espace française avant la ponctuation.
    if target in ('en', 'es', 'de', 'it', 'pt'):
        import re as _re
        text = _re.sub(r'\s+([:;!?])', r'\1', text)
        text = text.replace('\u00a0', ' ')
    return text


def apply_overrides(target: str, mapping: dict[str, str]) -> dict[str, str]:
    overrides = MANUAL_OVERRIDES.get(target, {})
    for key, value in overrides.items():
        if key in mapping:
            mapping[key] = value
    core_words = {
        'en': ('CORES', 'CORE'), 'es': ('NÚCLEOS', 'NÚCLEO'),
        'de': ('KERNE', 'KERN'), 'it': ('NUCLEI', 'NUCLEO'),
        'pt': ('NÚCLEOS', 'NÚCLEO'), 'zh': ('核心', '核心'),
        'ja': ('コア', 'コア'),
    }
    if target in core_words:
        plural, singular = core_words[target]
        if 'CŒURS' in mapping:
            mapping['CŒURS'] = plural
        if 'CŒUR' in mapping:
            mapping['CŒUR'] = singular
    return {k: fix_terms(target, v) for k, v in mapping.items()}


def load_source():
    data = json.loads(SOURCE_PATH.read_text(encoding='utf-8'))
    strings = list(dict.fromkeys(data.get('strings', []) + EXTRA_STRINGS))
    patterns = list(dict.fromkeys(data.get('patterns', []) + EXTRA_PATTERNS))
    return strings, patterns


def translate_ui(translator: Translator, strings, patterns, target):
    # Ne traduit pas les termes purement techniques.
    to_translate = [s for s in strings if s not in NO_TRANSLATE]
    translated = translator.translate_many(to_translate)
    result = {s: (s if s in NO_TRANSLATE else translated.get(s, s)) for s in strings}

    # Les motifs sont traduits séparément, en conservant {0}, {1}...
    translated_patterns = translator.translate_many(patterns)
    pattern_entries = []
    for fr in patterns:
        tr = translated_patterns.get(fr, fr)
        # sécurité : rétablit les marqueurs si le moteur les a abîmés
        expected = re.findall(r'\{\d+\}', fr)
        for marker in expected:
            if marker not in tr:
                # tente une réparation simple en réinsérant à la fin
                tr = tr.rstrip() + ' ' + marker
        pattern_entries.append({'fr': fr, 'tr': fix_terms(target, tr)})

    result = apply_overrides(target, result)
    return {'strings': result, 'patterns': pattern_entries}


TAG_TRANSLATIONS = {
    'en': {'Pédagogie': 'Pedagogy', 'Quantification': 'Quantization', 'IA': 'AI',
           'OpenSource': 'Open Source', 'Green IT': 'Green IT'},
    'es': {'Pédagogie': 'Pedagogía', 'Quantification': 'Cuantización', 'IA': 'IA',
           'OpenSource': 'Open Source', 'Green IT': 'Green IT'},
    'de': {'Pédagogie': 'Pädagogik', 'Quantification': 'Quantisierung', 'IA': 'KI',
           'OpenSource': 'Open Source', 'Green IT': 'Green IT'},
    'zh': {'Pédagogie': '教学法', 'Quantification': '量化', 'IA': '人工智能',
           'OpenSource': '开源', 'Green IT': '绿色IT'},
    'ja': {'Pédagogie': '教育学', 'Quantification': '量子化', 'IA': 'AI',
           'OpenSource': 'オープンソース', 'Green IT': 'グリーンIT'},
    'it': {'Pédagogie': 'Pedagogia', 'Quantification': 'Quantizzazione', 'IA': 'IA',
           'OpenSource': 'Open Source', 'Green IT': 'Green IT'},
    'pt': {'Pédagogie': 'Pedagogia', 'Quantification': 'Quantização', 'IA': 'IA',
           'OpenSource': 'Open Source', 'Green IT': 'Green IT'},
}


def localize_tags(translator: Translator, data):
    mapping = TAG_TRANSLATIONS.get(translator.target, {})
    if not isinstance(data, list):
        return data
    for item in data:
        if isinstance(item, dict) and isinstance(item.get('tags'), list):
            item['tags'] = [mapping.get(tag, tag) for tag in item['tags']]
    return data


def translate_data_file(translator: Translator, src: Path, dst: Path, kind: str):
    data = json.loads(src.read_text(encoding='utf-8'))
    if kind == 'educational':
        out = []
        for course in data:
            item = dict(course)
            for field in ('title', 'domainTitle', 'chapterTitle', 'chapterShort'):
                if isinstance(item.get(field), str):
                    item[field] = fix_terms(translator.target, translator.translate_one(item[field]))
            if isinstance(item.get('content'), str):
                item['content'] = translate_html(translator, item['content'])
            out.append(item)
    else:
        out = translate_json_value(translator, data)
        if kind == 'projects':
            out = localize_tags(translator, out)
        # Post-corrections terminologiques sur les chaînes.
        def walk(v):
            if isinstance(v, dict):
                return {k: walk(x) for k, x in v.items()}
            if isinstance(v, list):
                return [walk(x) for x in v]
            if isinstance(v, str):
                return fix_terms(translator.target, v)
            return v
        out = walk(out)
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'  -> {dst.relative_to(ROOT)}')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--targets', default=','.join(TARGETS.keys()))
    parser.add_argument('--skip-educational', action='store_true')
    parser.add_argument('--skip-ui', action='store_true')
    parser.add_argument('--force', action='store_true')
    parser.add_argument('--jobs', type=int, default=1,
                        help='Nombre de langues traitées en parallèle (1 = prudent).')
    parser.add_argument('--cache', default='tools/i18n_cache.json',
                        help='Fichier de cache (un par processus pour le parallélisme).')
    parser.add_argument('--batch-chars', type=int, default=1600,
                        help='Taille maximale d\'un lot de traduction.')
    args = parser.parse_args()

    targets = [t.strip() for t in args.targets.split(',') if t.strip() in TARGETS]
    if not targets:
        print('Aucune cible valide.', file=sys.stderr)
        return 1

    strings, patterns = load_source()
    strings = [s for s in strings if s not in NO_TRANSLATE or s in MANUAL_OVERRIDES.get('en', {})]
    print(f'UI : {len(strings)} chaînes, {len(patterns)} motifs.')
    print(f'Cibles : {", ".join(targets)}')

    cache_path = ROOT / args.cache
    cache = {}
    if cache_path.exists():
        try:
            cache = json.loads(cache_path.read_text(encoding='utf-8'))
        except Exception:  # noqa: BLE001
            cache = {}

    I18N_DIR.mkdir(parents=True, exist_ok=True)

    def run_target(target: str):
        translator = Translator(target, cache, force=args.force, batch_chars=args.batch_chars)
        print(f'\n=== {target} ({translator.google_code}) ===')
        if not args.skip_ui:
            ui = translate_ui(translator, strings, patterns, target)
            ui_path = I18N_DIR / f'ui.{target}.json'
            ui_path.write_text(json.dumps(ui, ensure_ascii=False, indent=2), encoding='utf-8')
            print(f'  -> {ui_path.relative_to(ROOT)}')
        print('  data.json...')
        translate_data_file(translator, ROOT / 'config' / 'data.json',
                            I18N_DIR / f'data.{target}.json', 'data')
        print('  projects.json...')
        translate_data_file(translator, ROOT / 'config' / 'projects.json',
                            I18N_DIR / f'projects.{target}.json', 'projects')
        if not args.skip_educational:
            print('  educational.json (contenu long)...')
            translate_data_file(translator, ROOT / 'config' / 'educational.json',
                                I18N_DIR / f'educational.{target}.json', 'educational')
        # Sauvegarde du cache après chaque langue.
        cache_path.write_text(json.dumps(cache, ensure_ascii=False), encoding='utf-8')
        print(f'  cache : {len(cache)} entrées')

    if args.jobs <= 1:
        for target in targets:
            run_target(target)
    else:
        with ThreadPoolExecutor(max_workers=args.jobs) as pool:
            futures = {pool.submit(run_target, t): t for t in targets}
            for future in as_completed(futures):
                target = futures[future]
                try:
                    future.result()
                except Exception as err:  # noqa: BLE001
                    print(f'[!] échec {target}: {err}', file=sys.stderr)

    print('\nTerminé.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
