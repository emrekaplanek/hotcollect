import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('configure_google', Path(__file__).with_name('configure-google.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class GoogleConfigurationTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        self.target = self.root / '.env'
        self.original = 'ConnectionStrings__Catalog=preserve-this\nGemini__MockEnabled=true\n'
        self.target.write_text(self.original)
        self.credentials = self.root / 'web-client.json'
        self.web = {'client_id': '123-test.apps.googleusercontent.com', 'client_secret': 'synthetic-test-secret', 'redirect_uris': ['http://localhost:3000/signin-google']}

    def write_credentials(self, data):
        self.credentials.write_text(json.dumps(data))

    def test_import_preserves_database_and_is_idempotent(self):
        self.write_credentials({'web': self.web})
        module.configure(self.credentials, self.target, self.web['redirect_uris'][0])
        first = self.target.read_text()
        module.configure(self.credentials, self.target, self.web['redirect_uris'][0])
        self.assertEqual(first, self.target.read_text())
        self.assertTrue(first.startswith(self.original))
        self.assertIn("Authentication__Google__Enabled='true'", first)
        self.assertEqual(0o600, self.target.stat().st_mode & 0o777)

    def test_wrong_callback_does_not_modify_env(self):
        self.write_credentials({'web': self.web})
        with self.assertRaises(SystemExit):
            module.configure(self.credentials, self.target, 'https://different.invalid/signin-google')
        self.assertEqual(self.original, self.target.read_text())

    def test_desktop_client_is_rejected(self):
        self.write_credentials({'installed': self.web})
        with self.assertRaises(SystemExit):
            module.configure(self.credentials, self.target, self.web['redirect_uris'][0])
        self.assertEqual(self.original, self.target.read_text())

if __name__ == '__main__':
    unittest.main()
