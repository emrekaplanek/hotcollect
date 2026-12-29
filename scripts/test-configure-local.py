import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('configure_local', Path(__file__).with_name('configure-local.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def values(text):
    return dict(line.split('=', 1) for line in text.splitlines() if '=' in line)


class HardenTests(unittest.TestCase):
    original = 'A=1\nConnectionStrings__Catalog=\'Host=h;Port=5;Database=d;Username=owner;Password="p;w""x"\'\n\nB=2\n'

    def test_moves_owner_connection_and_keeps_other_lines(self):
        result = module.harden(self.original)
        v = values(result)
        self.assertEqual(v['ConnectionStrings__Migrations'], values(self.original)['ConnectionStrings__Catalog'])
        self.assertRegex(v['ConnectionStrings__Catalog'], r"^'Host=h;Port=5;Database=d;Username=hotcollect_app;Password=[0-9a-f]{64}'$")
        self.assertGreater(len(v['DataProtection__KeySecret']), 60)
        self.assertEqual((v['A'], v['B']), ('1', '2'))

    def test_second_run_changes_nothing(self):
        once = module.harden(self.original)
        self.assertEqual(module.harden(once), once)


if __name__ == '__main__':
    unittest.main()
