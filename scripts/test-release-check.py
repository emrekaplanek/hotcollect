"""Checks the release rules: python3 scripts/test-release-check.py"""
import importlib.util
from pathlib import Path
spec = importlib.util.spec_from_file_location('release', Path(__file__).with_name('release-check.py'))
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)
FILES = {
    'src/HotCollect.Api/HotCollect.Api.csproj': '<Version>1.4.0</Version>',
    'client/package.json': '{"version":"1.2.0"}',
    'mobile/package.json': '{"version":"1.1.0","buildNumber":7}',
}


def refused(*args):
    try:
        release.check(*args)
    except SystemExit:
        return True
    return False


read = FILES.__getitem__
assert release.check('backend', 'backend-v1.4.0', read, []) == ('1.4.0', None)
assert release.check('web', None, read, []) == ('1.2.0', None)
assert release.check('mobile', 'mobile-v1.1.0', read, [('mobile-v1.0.0', 6), ('mobile-v1.1.0', 7)]) == ('1.1.0', 7)
assert refused('web', 'web-v1.3.0', read, [])
assert refused('mobile', 'mobile-v1.1.0', read, [('mobile-v1.0.0', 7)])
print('release rules ok')
