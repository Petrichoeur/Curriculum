#!/usr/bin/env python3
"""Valide la structure des fichiers de traduction générés."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LANGS = ['en', 'es', 'de', 'zh', 'ja', 'it', 'pt']
TAG_RE = re.compile(r'</?([a-zA-Z0-9:-]+)')


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def same_shape(a, b, path='root', errors=None):
    if errors is None:
        errors = []
    if type(a) is not type(b):
        errors.append(f'{path}: type {type(a).__name__} != {type(b).__name__}')
        return errors
    if isinstance(a, dict):
        if set(a) != set(b):
            missing = set(a) - set(b)
            extra = set(b) - set(a)
            errors.append(f'{path}: clés manquantes={sorted(missing)} extra={sorted(extra)}')
        for k in set(a) & set(b):
            same_shape(a[k], b[k], f'{path}.{k}', errors)
    elif isinstance(a, list):
        if len(a) != len(b):
            errors.append(f'{path}: longueur {len(a)} != {len(b)}')
        for i, (x, y) in enumerate(zip(a, b)):
            same_shape(x, y, f'{path}[{i}]', errors)
    return errors


def main():
    source_data = load(ROOT / 'config' / 'data.json')
    source_projects = load(ROOT / 'config' / 'projects.json')
    source_edu = load(ROOT / 'config' / 'educational.json')
    failures = 0

    for lang in LANGS:
        print(f'\n=== {lang} ===')
        ui_path = ROOT / 'config' / 'i18n' / f'ui.{lang}.json'
        if ui_path.exists():
            ui = load(ui_path)
            bad = 0
            for p in ui.get('patterns', []):
                if sorted(re.findall(r'\{\d+\}', p['fr'])) != sorted(re.findall(r'\{\d+\}', p['tr'])):
                    print(f'  [!] motif altéré : {p["fr"]!r} -> {p["tr"]!r}')
                    bad += 1
            print(f'  ui: {len(ui.get("strings", {}))} chaînes, {len(ui.get("patterns", []))} motifs, {bad} motifs invalides')
        else:
            print('  ui: MANQUANT'); failures += 1

        data_path = ROOT / 'config' / 'i18n' / f'data.{lang}.json'
        if data_path.exists():
            errs = same_shape(source_data, load(data_path))
            print(f'  data: {"OK" if not errs else errs[:3]}')
            failures += len(errs)
        else:
            print('  data: MANQUANT'); failures += 1

        proj_path = ROOT / 'config' / 'i18n' / f'projects.{lang}.json'
        if proj_path.exists():
            errs = same_shape(source_projects, load(proj_path))
            print(f'  projects: {"OK" if not errs else errs[:3]}')
            failures += len(errs)
        else:
            print('  projects: MANQUANT'); failures += 1

        edu_path = ROOT / 'config' / 'i18n' / f'educational.{lang}.json'
        if edu_path.exists():
            edu = load(edu_path)
            if len(edu) != len(source_edu):
                print(f'  educational: longueur {len(edu)} != {len(source_edu)}'); failures += 1
            else:
                bad_tags = 0
                for src, dst in zip(source_edu, edu):
                    if src.get('id') != dst.get('id'):
                        print(f'  educational: id différent {src.get("id")} != {dst.get("id")}')
                        bad_tags += 1
                        continue
                    if TAG_RE.findall(src.get('content', '')) != TAG_RE.findall(dst.get('content', '')):
                        print(f'  educational: balises modifiées pour {src.get("id")}')
                        bad_tags += 1
                print(f'  educational: {len(edu)} cours, {bad_tags} problèmes de structure')
                failures += bad_tags
        else:
            print('  educational: MANQUANT')
            failures += 1

    print(f'\n{failures} problème(s).')
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
