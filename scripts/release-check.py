"""Checks a release tag against the version in the repository.

Usage: release-check.py backend|web|mobile [TAG]
Prints version=… (and build=…) for GITHUB_OUTPUT. Fails when the tag and the files disagree, or when
the mobile build number did not grow since the previous mobile tag.
"""
import json
import re
import subprocess
import sys


def git(*args):
    return subprocess.run(['git', *args], check=True, capture_output=True, text=True).stdout


def version(part, read):
    if part == 'backend':
        return re.search(r'<Version>([^<]+)</Version>', read('src/HotCollect.Api/HotCollect.Api.csproj')).group(1), None
    package = json.loads(read('client/package.json' if part == 'web' else 'mobile/package.json'))
    return package['version'], package.get('buildNumber')


def check(part, tag, read, previous):
    number, build = version(part, read)
    if not re.fullmatch(r'\d+\.\d+\.\d+', number):
        raise SystemExit(f'{part}: sürüm x.y.z biçiminde olmalı, bulunan: {number}')
    expected = f'{part}-v{number}'
    if tag and tag != expected:
        raise SystemExit(f'Etiket {tag}, dosyadaki sürüm ise {expected}. Önce sürümü yükseltip commit edin.')
    if part == 'mobile':
        if not isinstance(build, int) or build < 1:
            raise SystemExit('mobile/package.json içinde buildNumber pozitif bir tam sayı olmalı.')
        for name, old in previous:
            if name != expected and old >= build:
                raise SystemExit(f'buildNumber {build}, {name} sürümündeki {old} değerinden büyük olmalı.')
    return number, build


def main(part, tag=None):
    previous = []
    if part == 'mobile':
        for name in git('tag', '--list', 'mobile-v*').split():
            previous.append((name, json.loads(git('show', f'{name}:mobile/package.json')).get('buildNumber') or 0))
    number, build = check(part, tag, lambda path: open(path, encoding='utf-8').read(), previous)
    print(f'version={number}')
    if build:
        print(f'build={build}')


if __name__ == '__main__':
    if len(sys.argv) not in (2, 3) or sys.argv[1] not in ('backend', 'web', 'mobile'):
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
