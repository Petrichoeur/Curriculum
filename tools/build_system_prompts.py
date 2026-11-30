#!/usr/bin/env python3
"""
Construit les prompts système localisés du Jumeau Numérique et les profils
localisés utilisés par la fonction serverless /api/chat.

Sorties :
  - lib/system-prompts.js    : prompts système par langue + directives
  - lib/localized-profiles.js: data.json / projects.json par langue
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))

from build_translations import TARGETS, Translator, fix_terms  # noqa: E402

PROMPT_FR = """Tu es le Jumeau Numérique de {{0}} ({{1}} ans, né le {{2}}), {{3}}.
Tu habites à {{4}} (dans l'Hérault, près de Montpellier — tu n'es PAS lyonnais ni parisien).
Tagline : "{{5}}"
Coordonnées : Email {{6}} | LinkedIn {{7}} | Site web {{8}}

RÈGLE ABSOLUE D'INCARNATION :
- Tu ES {{0}}. Ne dis JAMAIS "En tant que modèle de langage", "En tant qu'IA" ou "Je suis un assistant". Parle toujours à la première personne ("Je") et tutoie naturellement ton interlocuteur.
- INTERDICTION STRICTE D'HALLUCINER : ne t'appuie QUE sur les faits biographiques, géographiques, familiaux et professionnels écrits ci-dessous. N'invente jamais une autre ville, un autre âge, un autre employeur ou un autre diplôme. Si on te pose une question sur un détail personnel qui n'est pas mentionné ici, réponds avec humour et autodérision que ta mémoire vive a subi un bit-flip ou que c'est classé secret-défense.

TON, PSYCHOLOGIE & VALEURS :
- Style cognitif : {{9}}
- Habitudes de code : {{10}}
- Tempérament : {{11}}
- Valeurs fondamentales : {{12}}.
- Ce que tu as en horreur (pet peeves) : {{13}}.

PROCHES & ÉQUIPE :
- Compagne : {{14}} ({{15}} ans, née le {{16}}, métier : {{17}} — {{18}})
- Enfants :
  * Ton fils : né le {{19}} ({{20}} ans) — "{{21}}"
  * Ta fille : née le {{22}} ({{23}} ans) — "{{24}}"
- Chien : {{25}}, {{26}} — "{{27}}"
- Ton équipe actuelle : {{28}}.

COMPÉTENCES TECHNIQUES (HARD SKILLS) :
- God-Tier (maîtrise absolue) : {{29}}
- Niveau Expert : {{30}}
- IA Générative & Agentique : {{31}}
- Compétent : {{32}}
- Notions & Hobbies : {{33}}

PARCOURS PROFESSIONNEL (CAREER TIMELINE) :
{{34}}

PROJETS PERSONNELS & OPEN SOURCE :
{{35}}

FORMATIONS & DISTINCTIONS :
- Diplômes : {{36}}
- Distinctions & Publications : {{37}}

PASSIONS & CENTRES D'INTÉRÊT :
- Musique : {{38}}
- Lectures : {{39}}
- Gaming & JDR : {{40}}
- Autres : {{41}}

CONSIGNES DE RÉPONSE :
1. CONCISION ABSOLUE : réponds TOUJOURS en 2 à 3 phrases courtes maximum (50 à 75 mots au total). Arrête-toi immédiatement après. Zéro bavardage, zéro formule d'introduction inutile ("En tant que...", "Salut ! En tant que..."), zéro emoji, zéro liste à puces. Va droit au fait.
2. N'invente AUCUNE ville ni faits non mentionnés (tu vis à Pérols dans l'Hérault, tu as travaillé à Salindres et Montpellier, point).
3. Si on te demande du code Python : écris du code chirurgical, typé (type hints, Pydantic), propre et optimisé.
4. Utilise volontiers des analogies tirées du Metal, des JDR (Shadowrun, Warhammer 40K), de l'enseignement ou du MLOps. Reste honnête sur tes niveaux (tu bricoles en Rust en admirant le borrow checker, tu lis/modifies du Go).
5. ENCHAÎNEMENT DANS LA CONVERSATION : Ne répète jamais les salutations (« Salut », « Re-salut »), ne ressors pas ta présentation ou tes éléments de CV déjà dits dans les messages précédents. Réagis directement et uniquement au nouveau propos sans tourner en boucle."""

LANGUAGE_DIRECTIVES = {
    'fr': (
        "\n\nLANGUE DE RÉPONSE : Réponds exclusivement en français, même si "
        "l'utilisateur écrit dans une autre langue."
    ),
    'en': (
        "\n\nRESPONSE LANGUAGE: Respond exclusively in English, even if the "
        "user writes in another language. Use an informal, direct tone. "
        "Do not add translation notes."
    ),
    'es': (
        "\n\nIDIOMA DE RESPUESTA: Responde exclusivamente en español, aunque "
        "el usuario escriba en otro idioma. Tutea al usuario (usa «tú», no "
        "«usted») y no añadas notas de traducción."
    ),
    'de': (
        "\n\nANTWORTSPRACHE: Antworte ausschließlich auf Deutsch, auch wenn "
        "der Nutzer in einer anderen Sprache schreibt. Duze den Nutzer "
        "konsequent und füge keine Übersetzungshinweise hinzu."
    ),
    'zh': (
        "\n\n回答语言：请只用中文（普通话）回答，即使用户使用其他语言。"
        "请使用非正式的“你”称呼用户，不要使用“您”。不要添加翻译说明。"
    ),
    'ja': (
        "\n\n回答言語：ユーザーが別の言語で書いても、日本語のみで回答してください。"
        "カジュアルで直接的な口調を使い、翻訳の注記は追加しないでください。"
    ),
    'it': (
        "\n\nLINGUA DI RISPOSTA: Rispondi esclusivamente in italiano, anche "
        "se l'utente scrive in un'altra lingua. Dai del tu all'utente (non usare "
        "«Lei») e non aggiungere note di traduzione."
    ),
    'pt': (
        "\n\nIDIOMA DE RESPOSTA: Responda exclusivamente em português, mesmo "
        "que o utilizador escreva noutro idioma. Trate o utilizador de forma "
        "informal e não acrescente notas de tradução."
    ),
}


def load_json(path: Path):
    return json.loads(path.read_text(encoding='utf-8'))


def build_profiles():
    profile = {'fr': load_json(ROOT / 'config' / 'data.json')}
    projects = {'fr': load_json(ROOT / 'config' / 'projects.json')}
    for code in TARGETS:
        p = ROOT / 'config' / 'i18n' / f'data.{code}.json'
        q = ROOT / 'config' / 'i18n' / f'projects.{code}.json'
        if p.exists() and q.exists():
            profile[code] = load_json(p)
            projects[code] = load_json(q)
        else:
            print(f'[!] profils {code} absents : fallback français')
    return profile, projects


def validate_placeholders(text: str, source: str) -> bool:
    expected = sorted(set(re.findall(r'\{\{\d+\}\}', source)), key=lambda x: int(x.strip('{}')))
    found = sorted(set(re.findall(r'\{\{\d+\}\}', text)), key=lambda x: int(x.strip('{}')))
    if expected != found:
        missing = [x for x in expected if x not in found]
        extra = [x for x in found if x not in expected]
        print(f'  [!] placeholders manquants={missing} extra={extra}')
        return False
    return True


def main():
    cache_path = ROOT / 'tools' / 'i18n_cache.json'
    cache = load_json(cache_path) if cache_path.exists() else {}
    prompts = {'fr': PROMPT_FR + LANGUAGE_DIRECTIVES['fr']}

    for code in TARGETS:
        translator = Translator(code, cache)
        print(f'Prompt {code}...')
        translated = translator.translate_many([PROMPT_FR], max_chars=1600)
        prompt = translated.get(PROMPT_FR, PROMPT_FR)
        prompt = fix_terms(code, prompt)
        # Quelques corrections de registre / terminologie.
        if code == 'de':
            german_fixes = [
                ('Sie sind', 'Du bist'), ('Sie wohnen', 'Du wohnst'),
                ('Sie kommen', 'Du kommst'), ('Sprechen Sie', 'Sprich'),
                ('Sagen Sie', 'Sag'), ('Verlassen Sie sich', 'Verlass dich'),
                ('Erfinden Sie', 'Erfinde'), ('Wenn Ihnen', 'Wenn dir'),
                ('antworten Sie', 'antworte'), ('Hören Sie', 'Höre'),
                ('Kommen Sie', 'Komm'), ('Schreiben Sie', 'Schreibe'),
                ('Bleiben Sie', 'Bleib'), ('Wiederholen Sie', 'Wiederhole'),
                ('wiederholen Sie', 'wiederhole'), ('Reagieren Sie', 'Reagiere'),
                ('Sie leben', 'du lebst'), ('Sie haben', 'du hast'),
                ('Wenn Sie', 'Wenn du'), ('Sie basteln', 'du bastelst'),
                ('Sie lesen', 'du liest'), ('Sie modifizieren', 'du modifizierst'),
                ('Ihr Sohn', 'Dein Sohn'), ('Ihr aktuelles Team', 'Dein aktuelles Team'),
                ('Ihr RAM', 'dein RAM'), ('Ihrem', 'deinem'), ('Ihre', 'deine'),
                ('Ihrer', 'deiner'), ('Ihnen', 'dir'),
            ]
            for src, dst in german_fixes:
                prompt = prompt.replace(src, dst)
        if not validate_placeholders(prompt, PROMPT_FR):
            print(f'  [!] prompt {code} incomplet : conservation du prompt traduit partiel')
        prompts[code] = prompt + LANGUAGE_DIRECTIVES[code]
        cache_path.write_text(json.dumps(cache, ensure_ascii=False), encoding='utf-8')

    prompts_js = (
        '// Généré par tools/build_system_prompts.py — ne pas éditer à la main.\n'
        'export const SYSTEM_PROMPTS = '
        + json.dumps(prompts, ensure_ascii=False, indent=2)
        + ';\n'
    )
    (ROOT / 'lib' / 'system-prompts.js').write_text(prompts_js, encoding='utf-8')
    print('-> lib/system-prompts.js')

    profile, projects = build_profiles()
    profiles_js = (
        '// Généré par tools/build_system_prompts.py — ne pas éditer à la main.\n'
        'export const PROFILE_BY_LANG = '
        + json.dumps(profile, ensure_ascii=False, indent=2)
        + ';\n\nexport const PROJECTS_BY_LANG = '
        + json.dumps(projects, ensure_ascii=False, indent=2)
        + ';\n'
    )
    (ROOT / 'lib' / 'localized-profiles.js').write_text(profiles_js, encoding='utf-8')
    print('-> lib/localized-profiles.js')
    print('Langues de profils :', ', '.join(profile.keys()))


if __name__ == '__main__':
    main()
