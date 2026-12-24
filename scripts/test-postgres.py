"""Run integration tests against the separate test database; never echo secrets."""
import os
import subprocess
from pathlib import Path
values = {}
for line in Path('.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        k, v = line.split('=', 1)
        values[k] = v.strip().strip("'")
# Tests migrate and clean up their own rows, so they need the owner connection.
connection = (values.get('ConnectionStrings__Migrations') or values['ConnectionStrings__Catalog']).replace('Host=host.docker.internal;', 'Host=localhost;').replace('Database=hotmigrator;', 'Database=hotmigrator_test;')
if 'Database=hotmigrator_test;' not in connection:
    raise SystemExit('Test veritabanı doğrulanamadı; çalıştırılmadı.')
env = dict(os.environ, HOTCOLLECT_TEST_CONNECTION=connection)
dotnet = os.environ.get('DOTNET_CMD', 'dotnet')
raise SystemExit(subprocess.call([dotnet, 'test', 'HotCollect.slnx', '--logger', 'trx;LogFileName=hotcollect.trx', '--results-directory', 'artifacts/tests'], env=env))
