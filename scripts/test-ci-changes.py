"""Checks the CI trigger rules: python3 scripts/test-ci-changes.py"""
import importlib.util
from pathlib import Path
spec = importlib.util.spec_from_file_location('ci', Path(__file__).with_name('ci-changes.py'))
ci = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ci)
CASES = [
    (["localization/en-US/common.json"],set(ci.PARTS)),
    (["scripts/i18n/check.cjs"],{"web"}),
    (['mobile/src/app/help.tsx'], {'mobile', 'native'}),
    (['mobile/__tests__/rules.test.ts'], {'mobile'}),
    (['mobile/package-lock.json'], {'mobile', 'native'}),
    (['mobile/modules/card-ocr/ios/CardOcrModule.swift'], {'mobile', 'native'}),
    (['client/src/App.jsx'], {'web', 'image'}),
    (['client/tests/garage.spec.js'], {'web'}),
    (['src/HotCollect.Api/Program.cs'], {'backend', 'image'}),
    (['migrations/019_account_deletion.sql'], {'backend', 'image'}),
    (['tests/HotCollect.Tests/MvpTests.cs'], {'backend'}),
    (['contracts/mobile-1.0.0.json'], {'backend', 'mobile'}),
    (['Dockerfile'], {'image'}),
    (['README.md', 'docs/API.md', 'mobile/README.md', 'AGENTS.md'], set()),
    (['.env.example', 'scripts/configure-local.py'], set()),
    (['.github/workflows/ci.yml'], set(ci.PARTS)),
    (['mobile/src/a.ts', 'client/src/b.js'], {'mobile', 'native', 'web', 'image'}),
]
for files, expected in CASES:
    assert ci.parts(files) == expected, (files, ci.parts(files), expected)
print(len(CASES), 'rules ok')
