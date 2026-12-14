"""Create a private Compose env file from an existing local PostgreSQL secret.
Never prints credentials and never edits HotMigrator. Existing .env is preserved.
"""
import os
from pathlib import Path
import argparse

parser = argparse.ArgumentParser()
parser.add_argument('--source', type=Path, default=Path('../hotmigrator/.env'))
args = parser.parse_args()
target = Path('.env')
if target.exists():
    raise SystemExit('.env mevcut; üzerine yazılmadı.')
values = {}
for line in args.source.read_text().splitlines():
    if line.strip() and not line.lstrip().startswith('#') and '=' in line:
        key, value = line.split('=', 1)
        values[key.strip()] = value.strip().strip('"\'')
password = values.get('POSTGRES_PASSWORD')
if not password:
    raise SystemExit('POSTGRES_PASSWORD bulunamadı.')
# Npgsql double-quoted value escaping; Compose single quotes prevent interpolation.
escaped = password.replace('"', '""')
connection = f'Host=host.docker.internal;Port=54329;Database=hotmigrator;Username=hotmigrator;Password="{escaped}"'
if "'" in connection or '\n' in connection:
    raise SystemExit('Parola için .env dosyasını güvenli biçimde elle yapılandırın.')
fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, 'w') as output:
    output.write("ConnectionStrings__Catalog='" + connection + "'\n")
print('Özel .env oluşturuldu; parola gösterilmedi.')
