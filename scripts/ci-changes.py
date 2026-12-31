"""Decides which CI parts a change needs. Prints name=true/false lines for GITHUB_OUTPUT.

Usage: ci-changes.py --all | ci-changes.py BASE HEAD | ci-changes.py --files a b c
"""
import re
import subprocess
import sys

# First match wins for documentation; every other rule adds its parts.
DOCS = r'(docs/|.*\.md$|LICENSE)'
RULES = [
    (r'localization/', {"backend", "web", "image", "mobile", "native"}),
    (r'scripts/i18n/', {"web"}),
    (r'(src/|tests/|migrations/|HotCollect\.slnx$|global\.json$|nuget\.config$|Directory\.)', {'backend'}),
    (r'client/', {'web'}),
    # Everything that ends up in, or describes, the shared web+backend image.
    (r'(src/|migrations/|client/(?!tests/)|Dockerfile$|\.dockerignore$|compose.*\.ya?ml$|tests/fixtures/|scripts/check-image\.sh$)', {'image'}),
    (r'mobile/', {'mobile'}),
    # The trial packages carry the screens and logic too, so every change of the app gives new ones.
    (r'mobile/(?!__tests__/)', {'native'}),
    # The contract is shared: the backend must still honour it and the app must stay inside it.
    (r'contracts/', {'backend', 'mobile'}),
    (r'\.github/workflows/backend\.yml$', {'backend'}),
    (r'\.github/workflows/web\.yml$', {'web'}),
    (r'\.github/workflows/image\.yml$', {'image'}),
    (r'\.github/workflows/mobile\.yml$', {'mobile', 'native'}),
    (r'(\.github/workflows/ci\.yml$|scripts/ci-changes\.py$)', {'backend', 'web', 'image', 'mobile', 'native'}),
]
PARTS = ['backend', 'web', 'image', 'mobile', 'native']


def parts(files):
    needed = set()
    for file in files:
        if re.match(DOCS, file):
            continue
        for pattern, names in RULES:
            if re.match(pattern, file):
                needed |= names
    return needed


def main(args):
    if args == ['--all']:
        needed = set(PARTS)
    elif args and args[0] == '--files':
        needed = parts(args[1:])
    else:
        base, head = args
        diff = subprocess.run(['git', 'diff', '--name-only', '--no-renames', '-z', f'{base}...{head}'], check=True, capture_output=True, text=True).stdout
        needed = parts(filter(None, diff.split('\0')))
    for name in PARTS:
        print(f'{name}={str(name in needed).lower()}')


if __name__ == '__main__':
    main(sys.argv[1:])
